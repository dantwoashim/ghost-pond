"""Compare frozen control policies across predeclared tank sizes and fresh storms."""

import csv
from concurrent.futures import ProcessPoolExecutor
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory

import generate as model

# Freeze rain (minute, mm/min), layouts, and forecast treatments before running.
STORMS = {
    "front-loaded-tail": [(0,0),(10,.22),(18,1.04),(24,.90),(32,.45),(57,.33),(78,.18),(92,0)],
    "four-burst-train": [(0,0),(14,.73),(20,.11),(34,.92),(42,.16),(51,1.09),(61,.15),(72,.75),(84,0)],
    "late-narrow-spike": [(0,0),(25,.04),(42,.21),(56,.24),(61,1.42),(65,1.02),(72,.13),(82,0)],
    "ramp-with-lull": [(0,0),(17,.17),(34,.48),(48,.84),(54,.29),(60,.25),(72,.92),(83,.51),(97,0)],
    "sustained-break": [(0,0),(13,.26),(24,.71),(47,.66),(57,.16),(66,.36),(79,.72),(89,.65),(100,0)],
}
FORECASTS = {
    "exact": (0, 1),
    "6-min-early": (-6, 1),
    "9-min-late": (9, 1),
    "30%-low": (0, .7),
}
TIE_BAND_M3 = .05
BASE_SITES = tuple(model.SITES)


def layouts():
    current = tuple(site["capacity"] for site in BASE_SITES)
    total = sum(current)
    reserve = sum(site["reserve"] for site in BASE_SITES)
    area = sum(site["area"] for site in BASE_SITES)

    def roof_proportional(volume):
        # Allocate detention space above each site's fixed owner reserve.
        sizes = [round(site["reserve"] + (volume-reserve) * site["area"] / area) for site in BASE_SITES]
        sizes[-1] = volume - sum(sizes[:-1])
        return tuple(sizes)

    return {
        "current": current,
        "equal-87": (total//3,) * 3,
        "roof-proportional-87": roof_proportional(total),
        "scaled-130.5": tuple(capacity * 3 // 2 for capacity in current),
        "roof-proportional-130.5": roof_proportional(total * 3 // 2),
    }


def evaluate(job):
    layout, sizes, storm, step = job
    model.SITES = [{**site, "capacity": size} for site, size in zip(BASE_SITES, sizes, strict=True)]
    rain = STORMS[storm]
    model.STORMS[storm] = rain
    rows = []
    with TemporaryDirectory() as scratch:
        folder = Path(scratch)
        for forecast_name, fill, timing in product(FORECASTS, model.FILLS, model.TIMINGS):
            lag, scale = FORECASTS[forecast_name]

            def forecast(minute):
                return model.interpolate(rain, minute - lag) * scale

            independent, shared = (
                model.run(storm, fill, timing, policy, folder, step, forecast_rain=forecast)
                for policy in ("I", "C")
            )
            avoided = round(independent["flood"] - shared["flood"], 4)
            rows.append(dict(
                layout=layout, thapathali_l=sizes[0], xaviers_l=sizes[1], trade_tower_l=sizes[2],
                storm=storm, forecast=forecast_name, fill_pct=fill, river_shift_min=timing, routing_step_s=step,
                independent_m3=independent["flood"], shared_m3=shared["flood"], avoided_m3=avoided,
                outcome="win" if avoided > TIE_BAND_M3 else "loss" if avoided < -TIE_BAND_M3 else "tie",
                independent_other_m3=independent["otherFlood"], shared_other_m3=shared["otherFlood"],
                independent_reserve_l=independent["reserve"], shared_reserve_l=shared["reserve"],
                max_abs_continuity_pct=max(abs(value) for result in (independent, shared) for value in result["mass"]),
            ))
    return job, rows


if __name__ == "__main__":
    jobs = (
        (name, sizes, storm, step)
        for (name, sizes), storm, step in product(layouts().items(), STORMS, (2, 1))
    )
    rows = []
    with ProcessPoolExecutor(max_workers=4) as pool:
        for (name, _, storm, step), results in pool.map(evaluate, jobs):
            rows.extend(results)
            print(f"{name}, {storm}, {step}s: {len(results)} comparisons", flush=True)
    with Path(__file__).with_name("sizing.csv").open("w", newline="", encoding="ascii") as output:
        writer = csv.DictWriter(output, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
