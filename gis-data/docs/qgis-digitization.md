# Campus building digitization workflow

## Authoritative boundary

Use one of these equivalent files as the campus perimeter:

- `/Users/akarsh/campus-boundary.geojson`
- `/Users/akarsh/campus-boundary-2.geojson`
- `/Users/akarsh/a.geojson.gpkg`
- `/Users/akarsh/campus.gpkg`

Verified CRS: `CRS84` / `EPSG:4326`.

Verified bounds:

- west `78.91455031021663`
- south `18.64933381013271`
- east `78.92560018928445`
- north `18.65889937039703`

Do not edit the authoritative boundary.

## QGIS setup

1. Open QGIS.
2. Set the project CRS to `EPSG:4326 - WGS 84`.
3. Add `campus-boundary.geojson` or `campus.gpkg`.
4. Add a satellite/reference layer only if its provider terms permit the intended use and attribution is visible.
5. Create or open `gis-data/working/campus-buildings-draft.geojson` as a vector layer.
6. Digitize one building footprint per feature inside the perimeter.
7. Use `Polygon` geometry and close every ring.
8. Populate `building_id` with a stable unique ID such as `DRAFT-BLDG-001`.
9. Set `verification_status` to `pending` for every newly traced building.
10. Keep `height_m` and `height_source` blank/null until backed by a real record or measurement.
11. Store floor count only in `levels`; never convert levels into a height.
12. Save and export as GeoJSON with longitude/latitude coordinates.

## Attribute schema

| Field | Type | Rule |
|---|---|---|
| `building_id` | text | Required, unique, stable |
| `name` | text | Official name if known; otherwise blank or `Unnamed building` |
| `levels` | integer | Optional floor count only |
| `height_m` | real | Null until verified |
| `min_height_m` | real | `0` unless a verified raised base exists |
| `height_source` | text | Null until verified |
| `verification_status` | text | `pending` or `verified` |
| `verified_at` | date/text | Null until verified |

## Validation

From the repository root:

```bash
python3 gis-data/scripts/validate_campus_buildings.py
```

Validate a specific file:

```bash
python3 gis-data/scripts/validate_campus_buildings.py gis-data/working/campus-buildings-draft.geojson
```

A `verified` building must have `height_m`, `height_source`, and `verified_at`. A `pending` building must have `height_m: null`.

## Overpass retry

When an Overpass endpoint is available, query only for candidate footprints. Treat all imported heights as unverified metadata. Merge manually only after checking geometry and identity; never overwrite verified campus records with OSM tags.

## Output policy

- Draft footprints may render in 2D.
- Only `verification_status: verified` with a documented `height_m` may render as authoritative 3D extrusion.
- Missing OSM coverage is a data gap, not permission to invent buildings or heights.
