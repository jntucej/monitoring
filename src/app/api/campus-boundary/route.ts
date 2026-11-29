import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

const GPKG_FILES = [
  "/private/geo/campus/campus-boundary.geojson",
  "/private/geo/campus/campus-boundary-2.geojson",
];

export const dynamic = "force-static";

export async function GET() {
  const base = process.cwd();
  for (const rel of GPKG_FILES) {
    const p = path.resolve(base, rel.replace("/private", "private"));
    try {
      const raw = fs.readFileSync(p, "utf-8");
      const data = JSON.parse(raw);
      return NextResponse.json(data);
    } catch {}
  }
  // Fallback: serve a minimal valid boundary
  return NextResponse.json(
    {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { name: "campus", description: "campus", "feature type": "perrimeter" },
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [78.91455, 18.65329],
                [78.91697, 18.65069],
                [78.91793, 18.65103],
                [78.92314, 18.64997],
                [78.92369, 18.64933],
                [78.92520, 18.65125],
                [78.92560, 18.65547],
                [78.91980, 18.65890],
                [78.91455, 18.65329],
              ],
            ],
          },
        },
      ],
    },
    { status: 200 },
  );
}
