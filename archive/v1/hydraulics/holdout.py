"""Evaluate the frozen controller on unseen rain and forecast errors."""

import csv
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory

import generate as model

# Freeze these synthetic hyetographs before evaluation. Knots are (minute, mm/min).
STORMS = {
    "early-cloudburst": [(0,0),(5,.08),(10,1.35),(14,1.18),(20,.22),(27,0)],
    "late-cloudburst": [(0,0),(32,.03),(41,.10),(49,1.32),(56,1.17),(63,.12),(71,0)],
    "close-doublet": [(0,0),(14,.17),(22,1.08),(27,.23),(31,.16),(36,1.18),(44,.42),(57,0)],
    "three-bursts": [(0,0),(10,.62),(17,.11),(26,.96),(34,.13),(43,1.15),(52,.52),(68,0)],
    "rising-rain": [(0,0),(14,.10),(31,.32),(49,.58),(64,.88),(71,.79),(83,.25),(96,0)],
    "broad-plateau": [(0,0),(12,.18),(23,.64),(34,.72),(54,.74),(67,.67),(80,.37),(93,0)],
}
ERRORS = {
    "exact": (0,1),
    "5-min-early": (-5,1),
    "7-min-late": (7,1),
    "35%-low": (0,.65),
    "35%-high": (0,1.35),
    "missed-peak": (0,1),
}
TIE_BAND_M3 = .05


def forecast_for(rain, error):
    lag, scale = ERRORS[error]
    peak_minute = max(rain, key=lambda knot: knot[1])[0]

    def forecast(minute):
        forecast_minute = minute - lag
        depth = model.interpolate(rain, forecast_minute) * scale
        if error == "missed-peak":
            # Remove 90% of the peak with a linear taper out to +/- 9 minutes.
            depth *= 1 - .9 * max(0, 1 - abs(forecast_minute - peak_minute) / 9)
        return depth

    return forecast


def assess():
    # model_input reads actual rain from STORMS. The forecast is injected only
    # into the existing local request rule and shared by both active policies.
    model.STORMS.update(STORMS)
    rows = []
    with TemporaryDirectory() as tmp:
        for storm, rain in STORMS.items():
            for error, fill, timing, step in product(ERRORS, model.FILLS, model.TIMINGS, (1,2)):
                forecast = forecast_for(rain, error)
                results = [
                    model.run(storm, fill, timing, case, Path(tmp), step, forecast_rain=forecast)
                    for case in ("I", "C")
                ]
                independent, shared = results
                delta = round(independent["flood"] - shared["flood"], 4)
                rows.append(dict(
                    storm=storm, error=error, fill_pct=fill, river_shift_min=timing, routing_step_s=step,
                    independent_m3=independent["flood"], shared_m3=shared["flood"], avoided_m3=delta,
                    outcome="win" if delta > TIE_BAND_M3 else "loss" if delta < -TIE_BAND_M3 else "tie",
                    independent_other_m3=independent["otherFlood"], shared_other_m3=shared["otherFlood"],
                    independent_reserve_l=independent["reserve"], shared_reserve_l=shared["reserve"],
                    max_abs_continuity_pct=max(abs(error) for result in results for error in result["mass"]),
                ))
            print(f"{storm}: {len(ERRORS) * len(model.FILLS) * len(model.TIMINGS)} comparisons per step", flush=True)
    return rows


if __name__ == "__main__":
    rows = assess()
    with Path(__file__).with_name("holdout.csv").open("w", newline="", encoding="ascii") as output:
        writer = csv.DictWriter(output, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
