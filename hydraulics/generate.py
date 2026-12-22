"""Runs the Maitighar storms through EPA SWMM and saves the results for the offline demo.

Every scenario is run four ways so we can compare them side by side:
  A  ordinary drainage, roofs go straight into the drain
  B  passive tanks with a fixed opening
  N  tanks emptied ahead of the rain warning, no shutoff
  I  same as N, but the valves close when the drain gets close to the road
"""
import csv
import json
import math
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from swmm.toolkit import solver as swmm
from swmm.toolkit.shared_enum import LinkResult, NodeResult, ObjectType, SubcatchResult

try:  # imported as hydraulics.generate by server.py
    from .bundle import write_bundle
except ImportError:  # run as a script from hydraulics/
    from bundle import write_bundle

ROOT = Path(__file__).resolve().parents[1]
MAP = json.loads((ROOT / "maitighar.js").read_text(encoding="utf-8").removeprefix("const Maitighar = ").rstrip().removesuffix(";"))
SITES = MAP["sites"]

# Storms and the river.
# Rain is (minute, mm/min) points and we interpolate in between.
STORMS = {
    "two": [(0,0),(5,0),(9,.32),(14,1.03),(20,.23),(25,0),(40,.08),(48,.63),(54,.85),(64,.32),(73,0)],
    "long": [(0,0),(7,.1),(18,.52),(44,.72),(65,.56),(77,.28),(86,0)],
    "light": [(0,0),(8,.06),(17,.22),(27,.16),(36,0)],
}
# Tukucha level at the outfall (minute, m). Shifting the river moves this whole curve earlier or later.
STAGE = [(0,.15),(19,.20),(30,.37),(46,.80),(57,1.40),(69,.94),(82,.34),(105,.15)]
FILLS, TIMINGS = (20,48,80), (-12,0,12)
CASES = ("A", "B", "N", "I")
DURATION = 120                 # two hours: the storm plus time for the tanks to drain back down

# The drain.
# We don't have survey drawings yet, so this is our best guess at the line through Maitighar:
# 900 mm pipe, the reported 600 mm narrowing, then 900 mm again down to the Tukucha.
INVERT, MAX_DEPTH = .55, 1.20  # floor of the Maitighar junction, and how deep it gets before water hits the road (m)
JUNCTIONS = {                  # floor level and depth to the road, both in metres
    "UPSTREAM": (.72, 2.4),
    "JUNCTION": (INVERT, MAX_DEPTH),
    "LOWER": (.26, 2.4),
}
OUTFALL_ELEVATION = .05        # floor of the outfall at the Tukucha (m)
PIPES = {                      # from, to, length (m), diameter (m)
    "APPROACH": ("UPSTREAM", "JUNCTION", 130, .90),
    "PINCH": ("JUNCTION", "LOWER", 190, .60),
    "TAIL": ("LOWER", "TUKUCHA", 190, .90),
}
PIPE_ROUGHNESS = .013          # Manning's n, normal concrete pipe
PINCH_LOSSES = (.35, .20)      # extra losses going into and out of the narrow section

# Where the rain lands.
BACKGROUND_HECTARES = 2.9      # roads and every other roof that drains into the same pipe
BACKGROUND_IMPERVIOUS_PCT, BACKGROUND_WIDTH_M, BACKGROUND_SLOPE_PCT = 78, 205, 1.5
ROOF_SLOPE_PCT = 2
# For each surface: Manning's n for the paved and unpaved parts, how many mm sit in puddles before
# anything runs off (paved, unpaved), and what % of the paved part runs off straight away.
BACKGROUND_SURFACE = (.018, .20, .75, 4, 20)
ROOF_SURFACE = (.015, .20, .55, 4, 25)
# Horton infiltration for unpaved ground: starting and final rate (mm/h), how fast it drops (1/h),
# days to dry out, and max volume (0 means no cap).
HORTON = (75, 5, 4, 7, 0)

# The tanks.
TANK_INVERT, TANK_DEPTH = 1.30, 2   # tank floor level, and depth up to the overflow (m)
TANK_HEADROOM_DEPTH = 2.65          # a bit of extra height so SWMM can handle water going over the top
VALVE_COEFFICIENT = .62             # the usual value for a round orifice
SPILL_COEFFICIENT = 1.83            # the usual value for a sharp-edged overflow
SPILL_HEIGHT, SPILL_WIDTH = .60, 2.5
GRAVITY = 9.81

# The controller.
# The tanks never get to see the actual future rain. All they get is one warning at the start,
# something like "about 23 mm in the next 90 minutes", with no idea when it'll fall.
WARNING_MINUTES = 90
CONTROL_MINUTES = 30           # each decision looks half an hour ahead
DRAWDOWN_SECONDS = 240         # make room over about four minutes instead of dumping it all at once
ROOF_CAPTURE = .9              # we assume about 90% of the roof rain actually makes it into the tank
SHUTOFF_FREEBOARD = .13        # close the valves 13 cm before the road, i.e. at 1.07 m depth
TIE_M3 = .10                   # anything closer than 100 L counts as a tie in the studies

# Why a valve did what it did. model.js turns these into the text in the Evidence table.
MAKING_ROOM, RECOVERING, SHUTOFF, AT_RESERVE, ENOUGH_ROOM, PASSIVE, NO_HEAD = 0, 1, 2, 3, 4, 7, 8

# Every minute of a trace is a plain list in this order, which keeps hydraulics.js small.
# model.js reads it by position, so if you change the order, change it there too.
TRACE_FIELDS = ("river_stage_m", "junction_depth_m", "flood_m3", "cumulative_flood_m3", "junction_inflow_lps",
                "pinch_flow_lps", "decision_depth_m", "background_runoff_lps", "tank_decisions", "roof_runoff_lps")
DECISION_FIELDS = ("volume_l", "requested_lps", "actual_lps", "spill_l", "reason")

# Only robustness.py uses these. Each building gets its own pipe to the junction so releases take
# time to arrive. The length is 1.3x the straight line to allow for the streets.
LATERAL_DETOUR, LATERAL_INVERT, LATERAL_DEPTH = 1.3, 1.0, 3.0


def recovery_allowed(seen_rain, last_observed, forecast_mm):
    """Only drain back down once it has actually rained, the rain has stopped, and the warning isn't expecting more."""
    return seen_rain and last_observed <= .01 and forecast_mm <= .5


def interpolate(points, x):
    for (start, lower), (end, upper) in zip(points, points[1:]):
        if x <= end:
            return lower + (upper-lower) * max(0, x-start) / (end-start)
    return points[-1][1]


def storm_depth(rain):
    """Total rain for the storm in mm."""
    return sum(max(0., interpolate(rain, minute)) for minute in range(rain[-1][0] + 1))


def warning_forecast(rain, factor=1.0, window=WARNING_MINUTES):
    """What the warning tells the tanks: the storm total (off by `factor` if we want) spread evenly over the window."""
    rate = factor * storm_depth(rain) / window
    return lambda at: rate if at <= window else 0.


def row(*values):
    return " ".join(str(v) for v in values)


def model_input(storm, fill, timing, case, seconds=2, *, rain=None, laterals=None):
    """Build the SWMM input for one scenario.

    I put SWMM's column names above every section so the .inp file makes sense on its own.
    """
    rain = STORMS[storm] if rain is None else rain
    subcatchments = [row("OTHER", "GAUGE", "UPSTREAM", BACKGROUND_HECTARES,
                         BACKGROUND_IMPERVIOUS_PCT, BACKGROUND_WIDTH_M, BACKGROUND_SLOPE_PCT, 0)]
    subareas = [row("OTHER", *BACKGROUND_SURFACE, "OUTLET")]
    infiltration = [row("OTHER", *HORTON)]
    junctions = [row(name, elevation, depth, 0, 0, 0) for name, (elevation, depth) in JUNCTIONS.items()]
    pipes = [row(name, start, end, length, PIPE_ROUGHNESS, 0, 0, 0, 0) for name, (start, end, length, _) in PIPES.items()]
    shapes = [row(name, "CIRCULAR", diameter, 0, 0, 0, 1) for name, (*_, diameter) in PIPES.items()]
    storage, valves, spills = [], [], []

    for i, site in enumerate(SITES, 1):
        receiver = f"P{i}" if laterals else "JUNCTION"
        if laterals:
            length = LATERAL_DETOUR * math.dist(site["anchor"], MAP["junction"])
            junctions.insert(i-1, row(f"P{i}", LATERAL_INVERT, LATERAL_DEPTH, 0, 0, 0))
            pipes.append(row(f"L{i}", f"P{i}", "JUNCTION", f"{length:.1f}", PIPE_ROUGHNESS, 0, 0, 0, 0))
            shapes.append(row(f"L{i}", "CIRCULAR", laterals, 0, 0, 0, 1))
        roof_outlet = receiver if case == "A" else f"T{i}"
        subcatchments.append(row(f"ROOF{i}", "GAUGE", roof_outlet, f"{site['area']/10000:.6f}",
                                 100, f"{math.sqrt(site['area']):.3f}", ROOF_SLOPE_PCT, 0))
        subareas.append(row(f"ROOF{i}", *ROOF_SURFACE, "OUTLET"))
        infiltration.append(row(f"ROOF{i}", *HORTON))
        if case != "A":
            surface = site["capacity"] / 1000 / TANK_DEPTH          # floor area of the tank in m2, straight sides
            sill = site["reserve"] / 1000 / surface                  # valve sits right on top of the host's reserve,
                                                                     # so that water can't leave even if the valve sticks open
            storage.append(row(f"T{i}", TANK_INVERT, TANK_HEADROOM_DEPTH, f"{TANK_DEPTH*fill/100:.3f}",
                               "FUNCTIONAL", 0, 0, surface, 0, 0))
            valves.append(row(f"V{i}", f"T{i}", receiver, "SIDE", f"{sill:.6f}", VALVE_COEFFICIENT, "YES", 0))
            spills.append(row(f"S{i}", f"T{i}", receiver, "TRANSVERSE", TANK_DEPTH, SPILL_COEFFICIENT, "YES", 0, 0, "YES"))
            shapes += [row(f"V{i}", "CIRCULAR", site["diameter"], 0, 0, 0, 1),
                       row(f"S{i}", "RECT_OPEN", SPILL_HEIGHT, SPILL_WIDTH, 0, 0, 1)]

    series = []
    for minute in range(DURATION+1):
        clock = f"{minute//60:02d}:{minute%60:02d}"
        series.append(f"RAIN {clock} {60*max(0.0, interpolate(rain, minute)):.6f}")
        series.append(f"STAGE {clock} {interpolate(STAGE, minute-timing):.6f}")

    sections = {
        "RAINGAGES": (";;Name Format Interval SCF Source", ["GAUGE INTENSITY 0:01 1.0 TIMESERIES RAIN"]),
        "SUBCATCHMENTS": (";;Name Raingage Outlet Area_ha Imperv_pct Width_m Slope_pct CurbLength", subcatchments),
        "SUBAREAS": (";;Subcatchment N_Imperv N_Perv Store_Imperv_mm Store_Perv_mm Zero_pct RouteTo", subareas),
        "INFILTRATION": (";;Subcatchment MaxRate MinRate Decay DryTime MaxInfil", infiltration),
        "JUNCTIONS": (";;Name Elevation MaxDepth InitDepth SurDepth Aponded", junctions),
        "OUTFALLS": (";;Name Elevation Type StageSeries Gated", [row("TUKUCHA", OUTFALL_ELEVATION, "TIMESERIES STAGE NO")]),
        "STORAGE": (";;Name Elevation MaxDepth InitDepth Shape Coefficient Exponent Area SurDepth Fevap", storage),
        "CONDUITS": (";;Name From To Length Roughness InOffset OutOffset InitFlow MaxFlow", pipes),
        "ORIFICES": (";;Name From To Type Offset Qcoeff Gated CloseTime", valves),
        "WEIRS": (";;Name From To Type CrestHeight Qcoeff Gated EndContractions EndCoeff Surcharge", spills),
        "XSECTIONS": (";;Link Shape Geom1 Geom2 Geom3 Geom4 Barrels", shapes),
        "LOSSES": (";;Link Kentry Kexit Kavg FlapGate Seepage", [row("PINCH", *PINCH_LOSSES, 0, "NO", 0)]),
        "TIMESERIES": (";;Name Time Value", series),
        "REPORT": ("", ["INPUT NO", "CONTROLS NO", "SUBCATCHMENTS ALL", "NODES ALL", "LINKS ALL"]),
    }
    body = "\n\n".join("\n".join([f"[{name}]", *([header] if header else []), *rows])
                       for name, (header, rows) in sections.items() if rows)
    return f"""[TITLE]
Ghost Pond | Maitighar reference geometry | {storm} {fill}% {timing:+d} min {case}
Projected roof areas EPSG:32645. Lengths, levels, connections, rain and stage are scenario assumptions.

[OPTIONS]
FLOW_UNITS LPS
INFILTRATION HORTON
FLOW_ROUTING DYNWAVE
LINK_OFFSETS DEPTH
ALLOW_PONDING NO
START_DATE 11/24/2026
START_TIME 00:00:00
REPORT_START_DATE 11/24/2026
REPORT_START_TIME 00:00:00
END_DATE 11/24/2026
END_TIME 02:00:00
REPORT_STEP 00:01:00
WET_STEP 00:00:15
DRY_STEP 00:01:00
ROUTING_STEP 00:00:{seconds:02d}
VARIABLE_STEP 0
MIN_SURFAREA 1.167

""" + body + "\n"


def decide_valve(site, volume, tank_head, receiver_head, warned_mm, recover, closed, case, passive_opening):
    """Work out what one tank should do for the next minute.

    Gives back the flow we'd like (L/s), the reason, and how far to open the valve (0 to 1).
    SWMM then works out what actually comes out.
    """
    room = max(0, site["capacity"] - volume)
    free = max(0, volume - site["reserve"])                        # only water above the reserve can be released
    sill = TANK_INVERT + site["reserve"] / site["capacity"] * TANK_DEPTH
    head = tank_head - max(receiver_head, sill + site["diameter"]/2)
    # Flow with the valve wide open at the current water levels. We use it to turn a target flow into an opening.
    full_flow = VALVE_COEFFICIENT * math.pi * site["diameter"]**2 / 4 * math.sqrt(2*GRAVITY*max(0, head)) * 1000
    incoming = warned_mm * site["area"] * ROOF_CAPTURE
    need = (free if recover else max(0, incoming-room)) / DRAWDOWN_SECONDS
    request = min(full_flow, free/60, need) if not closed else 0

    reason = RECOVERING if recover else MAKING_ROOM
    if case == "B":
        request, reason = full_flow*passive_opening, PASSIVE
    elif closed:
        reason = SHUTOFF
    elif free <= 1:
        reason = AT_RESERVE
    elif full_flow <= .05:
        reason = NO_HEAD
    elif need <= .05:
        reason = ENOUGH_ROOM
    opening = passive_opening if case == "B" else request / full_flow if full_flow else 0
    return request, reason, min(1, opening)


class Network:
    """Looks up where each node, pipe and roof sits in the open SWMM model."""

    def __init__(self, case, laterals):
        node = lambda name: swmm.project_get_index(ObjectType.NODE, name)
        link = lambda name: swmm.project_get_index(ObjectType.LINK, name)
        catchment = lambda name: swmm.project_get_index(ObjectType.SUBCATCH, name)
        self.junction, self.lower, self.outfall, self.upstream = (node(n) for n in ("JUNCTION", "LOWER", "TUKUCHA", "UPSTREAM"))
        self.pinch = link("PINCH")
        self.background = catchment("OTHER")
        self.roofs = [catchment(f"ROOF{i}") for i in range(1, len(SITES)+1)]
        self.laterals = laterals
        self.receivers = [node(f"P{i}") if laterals else self.junction for i in range(1, len(SITES)+1)]
        self.tanks = [(site, node(f"T{i}"), link(f"V{i}"), link(f"S{i}"))
                      for i, site in enumerate(SITES, 1)] if case != "A" else []


def node_value(index, result):
    return swmm.node_get_result(index, result)


def link_value(index, result):
    return swmm.link_get_result(index, result)


def tank_volume(site, tank):
    return site["capacity"] * node_value(tank, NodeResult.DEPTH) / TANK_DEPTH


class Totals:
    """Keeps running totals for the whole storm."""

    def __init__(self, tanks, fill):
        self.flood = 0
        self.other_flood = 0
        self.reverse = 0
        self.reserve_shortfall = 0.0
        # How much of its reserve each tank has held so far. This should never go down.
        self.protected = [min(site["reserve"], site["capacity"] * fill / 100) for site, *_ in tanks]


def advance_one_minute(net, decisions, seconds, totals):
    """Run SWMM forward one minute and add up what happened.

    Returns the flooding (m3), and the average inflow and flow through the narrowing (L/s).
    """
    flood, inflow, discharge = 0, 0, 0
    for _ in range(60//seconds):
        swmm.swmm_step()
        flood += node_value(net.junction, NodeResult.FLOOD) * seconds / 1000
        inflow += node_value(net.junction, NodeResult.TOTAL_INFLOW) * seconds / 60
        discharge += link_value(net.pinch, LinkResult.FLOW) * seconds / 60
        totals.reverse += max(0, -link_value(net.pinch, LinkResult.FLOW)) * seconds / 1000
        totals.other_flood += (node_value(net.lower, NodeResult.FLOOD) + node_value(net.upstream, NodeResult.FLOOD) +
                               (sum(node_value(r, NodeResult.FLOOD) for r in net.receivers) if net.laterals else 0)) * seconds / 1000
        for i, ((site, tank, valve, spill), decision) in enumerate(zip(net.tanks, decisions)):
            decision[2] += link_value(valve, LinkResult.FLOW) * seconds / 60
            decision[3] += max(0, link_value(spill, LinkResult.FLOW)) * seconds
            volume = tank_volume(site, tank)
            totals.reserve_shortfall = max(totals.reserve_shortfall, totals.protected[i] - volume)
            totals.protected[i] = max(totals.protected[i], min(volume, site["reserve"]))
    return flood, inflow, discharge


def check_report(rpt, mass, label):
    report = rpt.read_text(encoding="ascii", errors="replace")
    if re.search(r"\b(?:ERROR|WARNING)\s+\d+", report):
        raise ValueError(f"SWMM diagnostics in {label}: {rpt}")
    if max(abs(n) for n in mass[:2]) >= 2:
        raise ValueError(f"Excess SWMM continuity error in {label}: {mass}")


def run(storm, fill, timing, case, folder, seconds=2, *, rain=None, forecast_rain=None, passive_opening=.26, laterals=None):
    """Simulate one case. Before every minute the controller checks the drain and the warning and sets the valves."""
    if case not in CASES:
        raise ValueError(f"Unknown policy {case}")
    rain = STORMS[storm] if rain is None else rain
    if rain[-1][0] >= DURATION:
        raise ValueError(f"Rain must end before minute {DURATION}")
    if forecast_rain is None:
        forecast_rain = warning_forecast(rain)
    inp, rpt, out = (folder / f"model.{ext}" for ext in ("inp", "rpt", "out"))
    inp.write_text(model_input(storm, fill, timing, case, seconds, rain=rain, laterals=laterals), encoding="ascii")
    rain_end = rain[-1][0]
    shutoff_head = INVERT + MAX_DEPTH - SHUTOFF_FREEBOARD

    swmm.swmm_open(str(inp), str(rpt), str(out))
    try:
        swmm.swmm_start(1)
        net = Network(case, laterals)
        totals = Totals(net.tanks, fill)
        trace, seen_rain = [], False
        for minute in range(DURATION):
            # Only what the controller could really know right now: the drain level, the rain gauge and the warning.
            junction_head = node_value(net.junction, NodeResult.HEAD)
            decision_depth = node_value(net.junction, NodeResult.DEPTH)
            closed = case == "I" and junction_head >= shutoff_head
            last_observed = max(0., interpolate(rain, minute - 1)) if minute else 0.
            seen_rain = seen_rain or last_observed > .01
            warned_mm = sum(max(0., forecast_rain(minute+i)) for i in range(CONTROL_MINUTES))
            recover = recovery_allowed(seen_rain, last_observed, warned_mm)

            decisions = []
            for (site, tank, valve, _), receiver in zip(net.tanks, net.receivers):
                volume = tank_volume(site, tank)
                request, reason, opening = decide_valve(
                    site, volume, node_value(tank, NodeResult.HEAD), node_value(receiver, NodeResult.HEAD),
                    warned_mm, recover, closed, case, passive_opening)
                decisions.append([volume, request, 0., 0., reason])
                swmm.link_set_target_setting(valve, opening)

            flood, inflow, discharge = advance_one_minute(net, decisions, seconds, totals)
            totals.flood += flood
            trace.append([
                round(node_value(net.outfall, NodeResult.HEAD), 4), round(node_value(net.junction, NodeResult.DEPTH), 4),
                round(flood, 4), round(totals.flood, 4), round(inflow, 2), round(discharge, 2), round(decision_depth, 5),
                round(swmm.subcatch_get_result(net.background, SubcatchResult.RUNOFF), 2),
                [[round(n, 2) for n in decision] for decision in decisions],
                [round(swmm.subcatch_get_result(roof, SubcatchResult.RUNOFF), 2) for roof in net.roofs],
            ])
            if minute == rain_end-1:
                rain_end_storage = sum(tank_volume(site, tank) for site, tank, *_ in net.tanks)
        end_volumes = [tank_volume(site, tank) for site, tank, *_ in net.tanks]
        swmm.swmm_end()
        mass = swmm.swmm_get_mass_balance()
        swmm.swmm_report()
    finally:
        swmm.swmm_close()

    check_report(rpt, mass, f"{storm}/{fill}/{timing}/{case}")
    return dict(trace=trace, flood=round(totals.flood, 4), retained=round(sum(end_volumes), 2),
                reserve=round(sum(min(volume, site["reserve"]) for volume, (site, *_) in zip(end_volumes, net.tanks)), 2),
                rainEndStorage=round(rain_end_storage, 2), mass=[round(n, 4) for n in mass[:2]],
                reserveDrawdownL=round(totals.reserve_shortfall, 4), otherFlood=round(totals.other_flood, 4),
                reversal=round(totals.reverse, 4))


def experiment(storm, fill, river, folder, seconds=2, *, warning=1.0, laterals=None):
    """All four cases for one scenario. `warning` scales the warned rain (0.7 = 30% low), `laterals` adds site pipes."""
    forecast = None if warning == 1 else warning_forecast(STORMS[storm], warning)
    return {case: run(storm, fill, river, case, folder, seconds, forecast_rain=forecast, laterals=laterals) for case in CASES}


def main():
    grid, rows = {}, []
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)
        for storm in STORMS:
            for fill in FILLS:
                for river in TIMINGS:
                    for step in (2, 1):
                        cases = experiment(storm, fill, river, folder, step)
                        if step == 2:
                            grid[f"{storm}/{fill}/{river}"] = cases
                            if (storm, fill, river) == ("two", 48, 0):
                                for ext in ("inp", "rpt"):
                                    (ROOT / "hydraulics" / f"shutoff-reference.{ext}").write_bytes((folder / f"model.{ext}").read_bytes())
                        rows.append((storm, fill, river, step, *(cases[k]["flood"] for k in CASES)))
    data = dict(version=swmm.swmm_get_version(), seconds=2, fills=FILLS, timings=TIMINGS,
                storms=STORMS, tieM3=TIE_M3, warningMinutes=WARNING_MINUTES,
                warningMm={k: round(storm_depth(v), 1) for k, v in STORMS.items()}, grid=grid)
    # One storm scenario, policy and simulated minute per line.
    write_bundle(ROOT / "hydraulics.js", "HydraulicRuns", data, levels=5, encoding="ascii", allow_nan=False)
    with (ROOT / "hydraulics/shutoff-grid.csv").open("w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(("storm","fill_pct","river_shift_min","routing_step_s","ordinary_m3","passive_m3","off_m3","on_m3"))
        writer.writerows(rows)


if __name__ == "__main__":
    main()
