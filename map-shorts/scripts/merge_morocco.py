#!/usr/bin/env python3
"""Channel map rule: Morocco is one undivided shape, with no Western Sahara.

Merges feature SAH into MAR in the Natural Earth file. Re-run after any fresh
download of the file; running it twice is harmless. Needs: pip install shapely
"""
import json
import pathlib

from shapely.geometry import Polygon, mapping, shape
from shapely.ops import unary_union

path = pathlib.Path(__file__).resolve().parent.parent / "public/ne_50m_admin_0_countries.geojson"
data = json.loads(path.read_text())
by_code = {f["properties"]["ADM0_A3"]: f for f in data["features"]}
if "SAH" not in by_code:
    raise SystemExit("already merged")

morocco = by_code["MAR"]
# A tiny grow-and-shrink closes hairline gaps along the shared line.
merged = unary_union([shape(by_code[c]["geometry"]).buffer(1e-4, join_style="mitre") for c in ("MAR", "SAH")])
merged = merged.buffer(-1e-4, join_style="mitre")
if merged.geom_type != "Polygon":
    raise SystemExit(f"expected one shape, got {merged.geom_type}")
merged = Polygon(merged.exterior)  # no leftover holes on the old line
morocco["geometry"] = json.loads(json.dumps(mapping(merged)))
morocco["bbox"] = list(merged.bounds)
data["features"].remove(by_code["SAH"])
path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
print(f"merged: {len(data['features'])} countries, Morocco spans {merged.bounds[1]:.1f}N to {merged.bounds[3]:.1f}N")
