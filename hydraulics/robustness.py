"""Two extra checks on the shutoff results. Run it from this folder or the repo root.

First, travel time: instead of the tanks emptying straight into the junction, each building
gets its own pipe, so a release takes a while to arrive. Second, a bigger catchment: we grow
the area draining to Maitighar and add more roofs and tanks to match.
"""
import copy
import csv
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory

import generate as model
import shutoff_study as fresh

STORMS = {**{k: model.STORMS[k] for k in ("two", "long")}, **fresh.STORMS}
LATERALS = (.45, .60)        # pipe sizes in metres. Anything smaller backs up so badly in the big storms that
                             # SWMM's water balance goes past our 2% limit.
SCALES = (1, 2, 3.45)        # 3.45 x 2.9 ha is roughly 10 ha


def main():
    rows = []
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)
        for diameter, (storm, rain), river in product(LATERALS, STORMS.items(), model.TIMINGS):
            floods = [model.run(storm, 48, river, case, folder, rain=rain, laterals=diameter)["flood"] for case in model.CASES]
            rows.append(("laterals", diameter, storm, river, 2.9, *floods))
        sites = copy.deepcopy(model.SITES)
        try:
            for scale, storm in product(SCALES, ("two", "long")):
                model.BACKGROUND_HECTARES = 2.9 * scale
                model.SITES[:] = [dict(s, area=s["area"]*scale, capacity=s["capacity"]*scale, reserve=s["reserve"]*scale,
                                       diameter=s["diameter"]*scale**.5) for s in sites]
                floods = [model.run(storm, 48, 0, case, folder)["flood"] for case in model.CASES]
                rows.append(("scale", scale, storm, 0, round(2.9*scale, 2), *floods))
        finally:
            model.SITES[:] = sites
            model.BACKGROUND_HECTARES = 2.9
    with Path(__file__).with_name("robustness.csv").open("w", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(("check", "setting", "storm", "river_shift_min", "background_ha",
                         "ordinary_m3", "passive_m3", "off_m3", "on_m3"))
        writer.writerows(rows)
    for check in ("laterals", "scale"):
        for setting in sorted({r[1] for r in rows if r[0] == check}):
            group = [r for r in rows if r[0] == check and r[1] == setting]
            a, b, n, i = (sum(r[k] for r in group) for k in range(5, 9))
            print(f"{check} {setting}: ordinary {a:.1f}  passive {b:.1f}  off {n:.1f}  on {i:.1f} m3 "
                  f"| on vs passive -{100*(1-i/b):.0f}%  on vs ordinary -{100*(1-i/a):.0f}%")


if __name__ == "__main__":
    main()
