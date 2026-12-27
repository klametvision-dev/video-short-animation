#!/usr/bin/env python3
"""Fail unless the borders file shows Morocco as one complete, undivided shape.

Needs: pip install shapely. Fix a failure with scripts/merge_morocco.py.
"""
import json
import pathlib
import sys

from shapely.geometry import Point, shape

path = pathlib.Path(__file__).resolve().parent.parent / "public/ne_50m_admin_0_countries.geojson"
features = json.loads(path.read_text())["features"]
codes = [f["properties"]["ADM0_A3"] for f in features]
names = [f["properties"]["ADMIN"] for f in features]
morocco = [shape(f["geometry"]) for f in features if f["properties"]["ADM0_A3"] == "MAR"]
cities = {"Tangier": (-5.80, 35.75), "Marrakesh": (-7.99, 31.63), "Laayoune": (-13.16, 27.10),
          "Smara": (-11.67, 26.74), "south-west": (-15.5, 22.5)}

checks = {
    "no Western Sahara feature": "SAH" not in codes and "Western Sahara" not in names,
    "exactly one Morocco feature": len(morocco) == 1,
}
if len(morocco) == 1:
    m = morocco[0]
    checks["one polygon, no holes or inner lines"] = m.geom_type == "Polygon" and not m.interiors and m.is_valid
    checks["reaches from Tangier to 20.8N"] = m.bounds[1] < 21 and m.bounds[3] > 35.8
    for name, xy in cities.items():
        checks[f"contains {name}"] = m.contains(Point(xy))
    checks["no other country overlaps it"] = all(
        shape(f["geometry"]).intersection(m).area < 0.01 for f in features if f["properties"]["ADM0_A3"] != "MAR")
for name, ok in checks.items():
    print("PASS" if ok else "FAIL", name)
sys.exit(0 if all(checks.values()) else 1)
