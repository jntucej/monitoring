"""Validate the draft campus building GeoJSON without changing it."""
from __future__ import annotations

import json
import sys
from pathlib import Path

REQUIRED = {
    "building_id", "name", "levels", "height_m", "min_height_m",
    "height_source", "verification_status", "verified_at",
}
VALID_STATUSES = {"pending", "verified"}

def fail(message: str) -> None:
    print(f"ERROR: {message}")
    raise SystemExit(1)

path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parents[1] / "working/campus-buildings-draft.geojson"
try:
    data = json.loads(path.read_text(encoding="utf-8"))
except Exception as exc:
    fail(f"cannot read GeoJSON: {exc}")

if data.get("type") != "FeatureCollection": fail("root must be FeatureCollection")
crs_name = data.get("crs", {}).get("properties", {}).get("name")
if crs_name not in {"urn:ogc:def:crs:OGC:1.3:CRS84", "EPSG:4326"}:
    fail(f"expected CRS84/EPSG:4326, got {crs_name!r}")

ids: set[str] = set()
for index, feature in enumerate(data.get("features", [])):
    if feature.get("type") != "Feature": fail(f"feature {index}: not a Feature")
    geometry = feature.get("geometry") or {}
    if geometry.get("type") not in {"Polygon", "MultiPolygon"}:
        fail(f"feature {index}: geometry must be Polygon or MultiPolygon")
    properties = feature.get("properties") or {}
    missing = REQUIRED - properties.keys()
    if missing: fail(f"feature {index}: missing fields {sorted(missing)}")
    building_id = properties["building_id"]
    if not isinstance(building_id, str) or not building_id.strip(): fail(f"feature {index}: invalid building_id")
    if building_id in ids: fail(f"duplicate building_id: {building_id}")
    ids.add(building_id)
    status = properties["verification_status"]
    if status not in VALID_STATUSES: fail(f"feature {index}: invalid verification_status")
    if status == "verified" and (properties["height_m"] is None or not properties["height_source"] or not properties["verified_at"]):
        fail(f"feature {index}: verified buildings require height_m, height_source and verified_at")
    if status == "pending" and properties["height_m"] is not None:
        fail(f"feature {index}: pending building cannot have height_m")

print(f"VALID: {path}")
print(f"Features: {len(data.get('features', []))}")
print(f"Pending: {sum(f.get('properties', {}).get('verification_status') == 'pending' for f in data.get('features', []))}")
print(f"Verified: {sum(f.get('properties', {}).get('verification_status') == 'verified' for f in data.get('features', []))}")
