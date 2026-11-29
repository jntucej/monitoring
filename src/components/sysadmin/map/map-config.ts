export const MAP_TILE_CONFIG = {
  // Free satellite raster tiles (no API key)
  satellite: {
    type: "raster" as const,
    tiles: [
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    ],
    tileSize: 256,
    attribution: "Esri, Maxar, Earthstar Geographics",
  },
  // OSM vector tiles for street/place labels (free, no key)
  labels: {
    url: "https://tiles.openfreemap.org/styles/osm-liberty",
  },
  // OSM building data source (vector tiles, free)
  buildings: {
    url: "https://tiles.openfreemap.org/planet",
  },
} as const;

export const CAMPUS_EXTENT = {
  center: [78.9200, 18.6541] as [number, number],
  minZoom: 14,
  maxZoom: 20,
} as const;

export const DEFAULT_CAMERA = {
  pitch: 55,
  bearing: 0,
  zoom: 16.5,
} as const;
