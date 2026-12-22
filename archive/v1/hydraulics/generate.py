"""Run the EPA SWMM dynamic-wave grid and bundle it for offline browser playback."""
import argparse
import csv
import json
import math
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from swmm.toolkit import solver as swmm
from swmm.toolkit.shared_enum import LinkResult, NodeResult, ObjectType, SubcatchResult

ROOT = Path(__file__).resolve().parents[1]
SITES = json.loads((ROOT / "maitighar.js").read_text(encoding="utf-8").removeprefix("const Maitighar = ").rstrip().removesuffix(";"))["sites"]
STORMS = {
    "two": [(0,0),(5,0),(9,.32),(14,1.03),(20,.23),(25,0),(40,.08),(48,.63),(54,.85),(64,.32),(73,0)],
    "long": [(0,0),(7,.1),(18,.52),(44,.72),(65,.56),(77,.28),(86,0)],
    "light": [(0,0),(8,.06),(17,.22),(27,.16),(36,0)],
}
STAGE = [(0,.15),(19,.20),(30,.37),(46,.80),(57,1.40),(69,.94),(82,.34),(105,.15)]
FILLS, TIMINGS = (20,48,80), (-12,0,12)
FORECAST_LAGS, DEFAULT_LAG = (0, 2, 4), 2
PREVIOUS_SHARED = "C-prev"
DURATION = 120
INVERT, MAX_DEPTH, TANK_INVERT, TANK_DEPTH = .55, 1.20, 1.30, 2
BACKGROUND_HECTARES, AVAILABLE_STORAGE_AREA = 2.9, 8
CONTROL_MINUTES, DRAWDOWN_SECONDS = 30, 240
TARGET_FREEBOARD, SHUTOFF_FREEBOARD = .15, .13
APPROACH_DIAMETER, SURCHARGED_FREEBOARD = .90, .18
HEAD_LOOKAHEAD_MINUTES = .25
REOPEN_FRACTION, MIN_RECOVERY_DROP = .95, .01
MIN_COMPETING_LPS = 1


def interpolate(points, x):
    for (start, lower), (end, upper) in zip(points, points[1:]):
        if x <= end:
            return lower + (upper-lower) * max(0, x-start) / (end-start)
    return points[-1][1]


def model_input(storm, fill, timing, case, seconds=2):
    path = "JUNCTION" if case == "A" else "T"
    roofs = []
    subareas = ["OTHER 0.018 0.20 0.75 4 20 OUTLET"]
    infiltration = ["OTHER 75 5 4 7 0"]
    storage, outlets, spills, shapes = [], [], [], []
    for i, site in enumerate(SITES, 1):
        target = path if case == "A" else f"T{i}"
        roofs.append(f"ROOF{i} GAUGE {target} {site['area']/10000:.6f} 100 {math.sqrt(site['area']):.3f} 2 0")
        subareas.append(f"ROOF{i} 0.015 0.20 0.55 4 25 OUTLET")
        infiltration.append(f"ROOF{i} 75 5 4 7 0")
        if case != "A":
            surface = site["capacity"] / 1000 / TANK_DEPTH
            offset = site["reserve"] / 1000 / surface
            storage.append(f"T{i} {TANK_INVERT} 2.65 {TANK_DEPTH*fill/100:.3f} FUNCTIONAL 0 0 {surface} 0 0")
            outlets.append(f"V{i} T{i} JUNCTION SIDE {offset:.6f} 0.62 YES 0")
            spills.append(f"S{i} T{i} JUNCTION TRANSVERSE {TANK_DEPTH} 1.83 YES 0 0 YES")
            shapes.extend([f"V{i} CIRCULAR {site['diameter']} 0 0 0 1", f"S{i} RECT_OPEN .60 2.5 0 0 1"])
    series = []
    for minute in range(DURATION+1):
        clock = f"{minute//60:02d}:{minute%60:02d}"
        series.append(f"RAIN {clock} {60*interpolate(STORMS[storm], minute):.6f}")
        series.append(f"STAGE {clock} {interpolate(STAGE, minute-timing):.6f}")
    sections = {
        "RAINGAGES": ["GAUGE INTENSITY 0:01 1.0 TIMESERIES RAIN"],
        "SUBCATCHMENTS": [f"OTHER GAUGE UPSTREAM {BACKGROUND_HECTARES} 78 205 1.5 0", *roofs],
        "SUBAREAS": subareas, "INFILTRATION": infiltration,
        "JUNCTIONS": [f"UPSTREAM .72 2.4 0 0 0", f"JUNCTION {INVERT} {MAX_DEPTH} 0 0 0", "LOWER .26 2.4 0 0 0"],
        "OUTFALLS": ["TUKUCHA .05 TIMESERIES STAGE NO"],
        "STORAGE": storage,
        "CONDUITS": [
            "APPROACH UPSTREAM JUNCTION 130 .013 0 0 0 0",
            "PINCH JUNCTION LOWER 190 .013 0 0 0 0",
            "TAIL LOWER TUKUCHA 190 .013 0 0 0 0",
        ],
        "ORIFICES": outlets, "WEIRS": spills,
        "XSECTIONS": ["APPROACH CIRCULAR .90 0 0 0 1", "PINCH CIRCULAR .60 0 0 0 1", "TAIL CIRCULAR .90 0 0 0 1", *shapes],
        "LOSSES": ["PINCH .35 .20 0 NO 0"],
        "TIMESERIES": series,
        "REPORT": ["INPUT NO", "CONTROLS NO", "SUBCATCHMENTS ALL", "NODES ALL", "LINKS ALL"],
    }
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

""" + "\n\n".join("[" + name + "]\n" + "\n".join(rows) for name, rows in sections.items() if rows) + "\n"


def run(storm, fill, timing, case, folder, seconds=2, forecast_lag=DEFAULT_LAG, *, forecast_rain=None):
    inp, rpt, out = (folder / f"model.{ext}" for ext in ("inp", "rpt", "out"))
    inp.write_text(model_input(storm, fill, timing, case[0], seconds), encoding="ascii")
    swmm.swmm_open(str(inp), str(rpt), str(out))
    try:
        swmm.swmm_start(1)
        node = lambda name: swmm.project_get_index(ObjectType.NODE, name)
        link = lambda name: swmm.project_get_index(ObjectType.LINK, name)
        j, downstream, outfall = (node(name) for name in ("JUNCTION", "LOWER", "TUKUCHA"))
        other_node = node("UPSTREAM")
        pinch = link("PINCH")
        other = swmm.project_get_index(ObjectType.SUBCATCH, "OTHER")
        roofs = [swmm.project_get_index(ObjectType.SUBCATCH, f"ROOF{i}") for i in range(1, len(SITES)+1)]
        tanks = [
            (site, node(f"T{i}"), link(f"V{i}"), link(f"S{i}")) for i, site in enumerate(SITES, 1)
        ] if case != "A" else []
        trace, cumulative, total_other_flood, reverse = [], 0, 0, 0
        rain_end = STORMS[storm][-1][0]
        get_node, get_link = swmm.node_get_result, swmm.link_get_result
        get_runoff = lambda: swmm.subcatch_get_result(other, SubcatchResult.RUNOFF)
        previous_head = INVERT
        for minute in range(DURATION):
            head = get_node(j, NodeResult.HEAD)
            rim = INVERT + MAX_DEPTH
            shutoff_head = rim - SHUTOFF_FREEBOARD
            closed = head >= shutoff_head
            was_closed = previous_head >= shutoff_head
            head_change = head - previous_head
            previous_head = head
            if forecast_rain is None:
                forecast = sum(interpolate(STORMS[storm], minute+i-forecast_lag) for i in range(CONTROL_MINUTES)) * .96
            else:
                forecast = sum(forecast_rain(minute+i) for i in range(CONTROL_MINUTES))
            decisions = []
            for site, tank, _, _ in tanks:
                volume = site["capacity"] * get_node(tank, NodeResult.DEPTH) / TANK_DEPTH
                room = max(0, site["capacity"] - volume)
                free = max(0, volume - site["reserve"])
                sill = TANK_INVERT + site["reserve"] / site["capacity"] * TANK_DEPTH
                delta_head = get_node(tank, NodeResult.HEAD) - max(head, sill + site["diameter"]/2)
                # Approximate grant-to-opening conversion. SWMM determines actual orifice flow.
                qmax = .62 * math.pi * site["diameter"]**2 / 4 * math.sqrt(2*9.81*max(0, delta_head)) * 1000
                incoming = forecast * site["area"] * .9
                recover = minute >= rain_end
                need = (free if recover else max(0, incoming-room)) / DRAWDOWN_SECONDS
                request = min(qmax, free/60, need) if not closed else 0
                reason = 1 if recover else 0
                if case == "B":
                    request, reason = qmax*.26, 7
                elif closed:
                    reason = 2
                elif free <= 1:
                    reason = 3
                elif qmax <= .05:
                    reason = 8
                elif need <= .05:
                    reason = 4
                decisions.append([volume, request, request, 0, 0, reason, qmax, room/incoming if incoming else math.inf])
            budget = 0
            if case in ("C", PREVIOUS_SHARED) and not closed:
                # Correct the current collective release against the junction level.
                # SWMM accounts for transient backwater in the measured head.
                running = sum(max(0, get_link(valve, LinkResult.FLOW)) for _,_,valve,_ in tanks)
                target = rim - TARGET_FREEBOARD
                projected_head = head
                if head >= INVERT + APPROACH_DIAMETER:
                    # Once the approach is full, give rising head room for the next valve response.
                    target = rim - SURCHARGED_FREEBOARD
                    projected_head += HEAD_LOOKAHEAD_MINUTES * max(0, head_change)
                correction = (target - projected_head) * AVAILABLE_STORAGE_AREA * 1000 / 60
                budget = max(0, running + correction)
                if case == "C":
                    requested = [d[1] for d in decisions]
                    demand = sum(requested)
                    if demand - max(requested) <= MIN_COMPETING_LPS:
                        # One dominant request can use the matched independent rule.
                        budget = max(budget, demand)
                    if (was_closed and head_change <= -MIN_RECOVERY_DROP
                            and get_link(pinch, LinkResult.FLOW) > get_node(j, NodeResult.TOTAL_INFLOW)):
                        # Restart from requests when the junction is draining, even with stopped valves.
                        budget = max(budget, REOPEN_FRACTION * demand)
                spare = budget
                for d in sorted(decisions, key=lambda row: row[7]):
                    d[2] = min(d[1], spare)
                    spare -= d[2]
                    if d[2] < d[1] - .01:
                        d[5] = 5 if d[2] > .05 else 6
            for (_,_,valve,_), d in zip(tanks, decisions):
                opening = .26 if case == "B" else d[2]/d[6] if d[6] else 0
                swmm.link_set_target_setting(valve, min(1, opening))
            flood, inflow, discharge = 0, 0, 0
            for _ in range(60//seconds):
                swmm.swmm_step()
                flood += get_node(j, NodeResult.FLOOD) * seconds / 1000
                inflow += get_node(j, NodeResult.TOTAL_INFLOW) * seconds / 60
                discharge += get_link(pinch, LinkResult.FLOW) * seconds / 60
                reverse += max(0, -get_link(pinch, LinkResult.FLOW)) * seconds / 1000
                total_other_flood += (get_node(downstream, NodeResult.FLOOD) + get_node(other_node, NodeResult.FLOOD)) * seconds / 1000
                for (_,_,valve,spill), d in zip(tanks, decisions):
                    d[3] += get_link(valve, LinkResult.FLOW) * seconds / 60
                    d[4] += max(0, get_link(spill, LinkResult.FLOW)) * seconds
            cumulative += flood
            trace.append([
                round(get_node(outfall, NodeResult.HEAD), 4), round(get_node(j, NodeResult.DEPTH), 4),
                round(flood, 4), round(cumulative, 4), round(inflow, 2), round(discharge, 2), round(budget, 2),
                round(get_runoff(), 2),
                [[round(n, 2) for n in d[:6]] for d in decisions],
                [round(swmm.subcatch_get_result(roof, SubcatchResult.RUNOFF),2) for roof in roofs],
            ])
            if minute == rain_end-1:
                rain_storage = sum(site["capacity"]*get_node(tank, NodeResult.DEPTH)/TANK_DEPTH for site,tank,_,_ in tanks)
        end_volumes = [site["capacity"]*get_node(tank, NodeResult.DEPTH)/TANK_DEPTH for site,tank,_,_ in tanks]
        swmm.swmm_end()
        mass = swmm.swmm_get_mass_balance()
        swmm.swmm_report()
    finally:
        swmm.swmm_close()
    report = rpt.read_text(encoding="ascii", errors="replace")
    if re.search(r"\b(?:ERROR|WARNING)\s+\d+", report):
        raise ValueError(f"SWMM diagnostics in {storm}/{fill}/{timing}/{case}: {rpt}")
    if max(abs(n) for n in mass[:2]) > 2:
        raise ValueError(f"Excess SWMM continuity error in {storm}/{fill}/{timing}/{case}: {mass}")
    return dict(trace=trace, flood=round(cumulative,4), retained=round(sum(end_volumes),2),
                reserve=round(sum(min(volume,site["reserve"]) for volume,(site,*_) in zip(end_volumes,tanks)),2),
                rainEndStorage=round(rain_storage,2), mass=[round(n,4) for n in mass[:2]],
                otherFlood=round(total_other_flood,4), reversal=round(reverse,4))


def main(only_reference=False, seconds=2):
    grid = {}
    comparisons = {}
    rows = []
    version = swmm.swmm_get_version()
    with TemporaryDirectory() as temp:
        folder = Path(temp)
        combinations = [("two",48,0)] if only_reference else [
            (storm, fill, timing) for storm in STORMS for fill in FILLS for timing in TIMINGS
        ]
        for storm, fill, timing in combinations:
            key = f"{storm}/{fill}/{timing}"
            fixed = {case: run(storm, fill, timing, case, folder, seconds) for case in ("A", "B")}
            lag_scores = []
            for lag in FORECAST_LAGS:
                coordinated = run(storm, fill, timing, "C", folder, seconds, lag)
                if key == "two/48/0" and lag == DEFAULT_LAG and seconds == 2:
                    (ROOT / "hydraulics" / "reference.inp").write_bytes((folder / "model.inp").read_bytes())
                    (ROOT / "hydraulics" / "reference.rpt").write_bytes((folder / "model.rpt").read_bytes())
                independent = run(storm, fill, timing, "I", folder, seconds, lag)
                old = run(storm, fill, timing, PREVIOUS_SHARED, folder, seconds, lag)
                score = [lag, old["flood"], coordinated["flood"], independent["flood"]]
                lag_scores.append(score)
                if lag == DEFAULT_LAG:
                    grid[key] = {**fixed, "C": coordinated, "I": independent}
                rows.append((storm, fill, timing, seconds, lag, fixed["A"]["flood"], fixed["B"]["flood"],
                             *score[1:], round(independent["flood"] - coordinated["flood"], 4),
                             coordinated["otherFlood"], independent["otherFlood"]))
            comparisons[key] = {"lags": lag_scores}
            print(key, lag_scores, flush=True)
    if not only_reference:
        data = dict(version=version, seconds=seconds, fills=FILLS, timings=TIMINGS, storms=STORMS,
                    grid=grid, comparisons=comparisons)
        if seconds == 2:
            (ROOT / "hydraulics.js").write_text(
                "const HydraulicRuns = " + json.dumps(data, separators=(",",":"), allow_nan=False) + ";\n", encoding="ascii")
        filename = "benchmark.csv" if seconds == 2 else f"benchmark-{seconds}s.csv"
        with (ROOT / "hydraulics" / filename).open("w", newline="", encoding="ascii") as output:
            writer = csv.writer(output)
            writer.writerow(("storm", "fill_pct", "river_shift_min", "routing_step_s", "forecast_lag_min", "ordinary_m3", "passive_m3",
                             "previous_shared_m3", "revised_shared_m3", "matched_independent_m3",
                             "avoided_vs_matched_independent_m3", "other_junctions_shared_m3", "other_junctions_independent_m3"))
            writer.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", action="store_true")
    parser.add_argument("--step", type=int, choices=(1,2,3,5,6), default=2)
    args = parser.parse_args()
    main(args.reference, args.step)
