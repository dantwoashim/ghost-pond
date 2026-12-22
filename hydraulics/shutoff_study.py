"""Fresh, predeclared matched-pair study. Run with Python from this directory or the repo root."""
import csv
from concurrent.futures import ProcessPoolExecutor
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory

import generate as model

# (minute, mm/min). Each shape is distinct from the demo, holdout and sizing libraries.
STORMS = {
    "early-shelf": [(0,0),(4,.24),(9,.93),(21,.96),(29,.29),(46,.12),(61,0)],
    "quiet-return": [(0,0),(8,.31),(15,.88),(22,0),(46,0),(51,.37),(58,1.14),(67,.31),(80,0)],
    "late-staircase": [(0,0),(13,.07),(29,.22),(40,.24),(45,.62),(57,.64),(62,1.02),(72,.74),(88,0)],
    "short-shower": [(0,0),(11,.04),(19,.32),(24,.41),(30,.16),(40,0)],
}
# How wrong the warning is: total rain 30% too low, about right, or 30% too high. It never says when
# the rain will come. Both tank cases always get the same warning so the comparison is fair.
FORECASTS = {"warning-low": .7, "warning": 1.0, "warning-high": 1.3}


def evaluate(item):
    storm, rain = item
    rows = []
    with TemporaryDirectory() as tmp:
        for error, fill, river, step in product(FORECASTS, model.FILLS, model.TIMINGS, (1,2)):
            forecast = model.warning_forecast(rain, FORECASTS[error])
            off, on = (model.run(storm, fill, river, policy, Path(tmp), step, rain=rain,
                                 forecast_rain=forecast) for policy in ("N","I"))
            passive = model.run(storm, fill, river, "B", Path(tmp), step, rain=rain)
            delta = round(off["flood"] - on["flood"], 4)
            outcome = "win" if delta > model.TIE_M3 else "loss" if delta < -model.TIE_M3 else "tie"
            rows.append((storm,error,fill,river,step,passive["flood"],off["flood"],on["flood"],delta,outcome,
                         off["otherFlood"],on["otherFlood"],off["retained"],on["retained"],
                         max(off["reserveDrawdownL"],on["reserveDrawdownL"]),
                         max(abs(e) for run in (off,on) for e in run["mass"])))
    return rows


if __name__ == "__main__":
    with ProcessPoolExecutor(max_workers=len(STORMS)) as pool:
        rows = [row for group in pool.map(evaluate, STORMS.items()) for row in group]
    with Path(__file__).with_name("shutoff-fresh.csv").open("w", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(("storm","forecast","fill_pct","river_shift_min","routing_step_s","passive_m3","off_m3","on_m3",
                         "avoided_m3","outcome","off_other_m3","on_other_m3","off_retained_l","on_retained_l",
                         "max_reserve_drawdown_l","max_continuity_pct"))
        writer.writerows(rows)

