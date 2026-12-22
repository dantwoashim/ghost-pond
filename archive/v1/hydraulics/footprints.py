"""Build the offline Maitighar layers from an OpenStreetMap API XML extract."""
import json
import sys
from pathlib import Path
from xml.etree import ElementTree

from pyproj import Transformer
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
SITES = [
    ("Thapathali Campus", 215390882, 36, 10.4, .19),
    ("St. Xavier’s College", 84035026, 29, 8.3, .16),
    ("Trade Tower", 512547750, 22, 6.2, .13),
]
# EPSG:32645. Use local offsets to keep the bundled coordinates compact.
project = Transformer.from_crs(4326, 32645, always_xy=True).transform
ORIGIN = (333500, 3063700)
extent = box(*[a-b for a,b in zip(project(85.31525, 27.69138), ORIGIN)],
             *[a-b for a,b in zip(project(85.32260, 27.69603), ORIGIN)])


def point(lon, lat):
    return tuple(a-b for a,b in zip(project(lon, lat), ORIGIN))


def simplified(coords):
    return [[round(x, 1), round(y, 1)] for x, y in coords]


def main(source):
    osm = ElementTree.parse(source).getroot()
    coords = {n.attrib["id"]: point(float(n.attrib["lon"]), float(n.attrib["lat"])) for n in osm.findall("node")}
    ways = {
        int(way.attrib["id"]): (
            {tag.attrib["k"]: tag.attrib["v"] for tag in way.findall("tag")},
            [coords[node.attrib["ref"]] for node in way.findall("nd")],
        )
        for way in osm.findall("way")
    }
    buildings = {}
    roads, river = [], []
    for osm_id, (tag, ring) in ways.items():
        if tag.get("building") not in (None, "no") and len(ring) > 3 and ring[0] == ring[-1]:
            shape = Polygon(ring)
            if shape.is_valid and extent.intersects(shape):
                buildings[osm_id] = shape
        if len(ring) < 2:
            continue
        is_river = tag.get("name") == "Tukucha Khola" and tag.get("waterway") == "river"
        is_road = tag.get("highway") in ("primary", "secondary", "tertiary", "residential", "service", "unclassified")
        if not (is_river or is_road):
            continue
        clipped = LineString(ring).intersection(extent)
        for part in getattr(clipped, "geoms", [clipped]):
            if part.geom_type == "LineString" and not part.is_empty:
                line = simplified(part.coords)
                if is_river:
                    river.append([osm_id, tag.get("tunnel") not in (None, "no"), line])
                else:
                    roads.append([osm_id, tag["highway"], line])

    sites = []
    for name, osm_id, tank_m3, reserve_m3, diameter in SITES:
        boundary = Polygon(ways[osm_id][1])
        ids = [osm_id] if osm_id in buildings else [
            key for key, roof in buildings.items() if boundary.covers(roof.representative_point())
        ]
        if not ids:
            raise ValueError(f"No mapped building footprints for {name}")
        roof_union = unary_union([buildings[key] for key in ids])
        sites.append({
            "name": name, "osm": osm_id, "roofs": ids, "area": round(roof_union.area, 2),
            "anchor": simplified(roof_union.representative_point().coords)[0],
            "capacity": tank_m3 * 1000, "reserve": reserve_m3 * 1000, "diameter": diameter,
        })

    data = {
        "source": "https://www.openstreetmap.org/copyright",
        "bounds": list(extent.bounds), "crs": "EPSG:32645", "origin": list(ORIGIN),
        "sites": sites, "buildings": [[key, simplified(shape.exterior.coords)] for key, shape in buildings.items()],
        "roads": roads, "river": river, "junction": list(point(85.32035, 27.69450)),
        "outfall": list(point(85.3161634, 27.6918928)),
    }
    (ROOT / "maitighar.js").write_text(
        "const Maitighar = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print([(site["name"], site["area"], len(site["roofs"])) for site in sites])


if __name__ == "__main__":
    main(sys.argv[1])
