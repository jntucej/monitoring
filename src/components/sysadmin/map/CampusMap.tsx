"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_TILE_CONFIG, CAMPUS_EXTENT, DEFAULT_CAMERA } from "./map-config";
import { Button } from "@/components/ui/button";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Compass,
  Layers,
  Box,
  Map,
  Eye,
  EyeOff,
  Loader,
  AlertTriangle,
} from "lucide-react";

type ViewMode = "2d" | "3d";

interface BuildingInfo {
  id: string | number;
  name?: string;
  height?: number;
  minHeight?: number;
  levels?: number;
  buildingSource?: string;
}

interface CampusMapProps {
  campusBoundaryUrl?: string;
  className?: string;
  height?: string;
  /**
   * Feed the map's live tracking dots from outside instead of the
   * component's own /api/occupancy/stream SSE. Used by LiveLocationPanel
   * to render scoped pings (campus / department / self) over the map.
   */
  trackingDots?: ExternalTrackingDot[];
  /** Disable the internal SSE occupancy stream (set when trackingDots is provided). */
  disableSseStream?: boolean;
}

export interface ExternalTrackingDot {
  id: string;
  lat: number;
  lng: number;
  type: string;
  label: string;
}

interface OccupancySnapshot {
  total: number;
  totalOut: number;
  averagePresencePct: number;
  byType: { student: number; faculty: number; staff: number; worker: number; visitor: number; parent: number };
  byTypeOut: { student: number; faculty: number; staff: number; worker: number; visitor: number; parent: number };
  byDepartment: Record<string, number>;
  zones: Array<{ id: string; name: string; type: string; capacity: number }>;
  capacity: number;
  lastUpdated: string;
}

const TYPE_COLORS: Record<string, string> = {
  student: "#2563eb",
  faculty: "#059669",
  staff: "#dc2626",
  worker: "#d97706",
  visitor: "#7c3aed",
  parent: "#0891b2",
  // presence-state dot types used by LiveLocationPanel
  on_campus: "#22c55e",
  in_hostel: "#3b82f6",
  off_campus: "#6b7280",
  absent: "#ef4444",
};

export function CampusMap({
  campusBoundaryUrl = "/api/campus-boundary",
  className,
  height = "100vh",
  trackingDots: externalDots,
  disableSseStream = false,
}: CampusMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("3d");
  const [showBoundary, setShowBoundary] = useState(true);
  const [showBuildings, setShowBuildings] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBuilding, setSelectedBuilding] =
    useState<BuildingInfo | null>(null);
  const [boundaryLoaded, setBoundaryLoaded] = useState(false);
  const [occupancy, setOccupancy] = useState<OccupancySnapshot | null>(null);
  const [trackingDots, setTrackingDots] = useState<Array<{ id: string; lat: number; lng: number; type: string; label: string }>>([]);
  const eventSourceRef = useRef<EventSource | null>(null);

  // Initialize map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          satellite: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            attribution: "Esri, Maxar, Earthstar Geographics",
          },
        },
        layers: [
          {
            id: "background",
            type: "background",
            paint: { "background-color": "#0a0e1a" },
          },
          {
            id: "satellite",
            type: "raster",
            source: "satellite",
            paint: {
              "raster-opacity": 0.9,
              "raster-saturation": -0.3,
              "raster-contrast": 0.1,
            },
          },
        ],
      },
      center: CAMPUS_EXTENT.center,
      zoom: DEFAULT_CAMERA.zoom,
      pitch: DEFAULT_CAMERA.pitch,
      bearing: DEFAULT_CAMERA.bearing,
      minZoom: CAMPUS_EXTENT.minZoom,
      maxZoom: CAMPUS_EXTENT.maxZoom,
    });

    mapRef.current = map;

    map.on("load", () => {
      setLoading(false);
      setMapLoaded(true);

      // Add OSM labels as a vector source
      map.addSource("labels", {
        type: "vector",
        url: MAP_TILE_CONFIG.labels.url,
      });

      // Street name labels
      map.addLayer({
        id: "road-labels",
        type: "symbol",
        source: "labels",
        "source-layer": "transportation_names",
        filter: ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "residential"]]],
        paint: {
          "text-color": "rgba(255,255,255,0.85)",
          "text-halo-color": "rgba(10,14,26,0.7)",
          "text-halo-width": 1.2,
        },
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 13, 11, 17, 13],
        },
      }, "satellite");

      // Place labels
      map.addLayer({
        id: "place-labels",
        type: "symbol",
        source: "labels",
        "source-layer": "place_label",
        filter: ["in", ["get", "kind"], ["literal", ["locality", "neighbourhood", "suburb", "village"]]],
        paint: {
          "text-color": "#ffffff",
          "text-halo-color": "rgba(0,0,0,0.8)",
          "text-halo-width": 1.5,
        },
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 13, 12, 17, 16],
        },
      }, "road-labels");

      // Building data source from OpenFreeMap
      map.addSource("buildings", {
        type: "vector",
        url: MAP_TILE_CONFIG.buildings.url,
      });

      // Building extrusion (3D)
      map.addLayer({
        id: "buildings-3d",
        type: "fill-extrusion",
        source: "buildings",
        "source-layer": "building",
        filter: ["==", ["get", "building"], "yes"],
        paint: {
          "fill-extrusion-color": "#4a90d9",
          "fill-extrusion-opacity": 0.85,
          "fill-extrusion-height": [
            "coalesce",
            ["get", "height"],
            ["get", "building:height"],
            10,
          ],
          "fill-extrusion-base": [
            "coalesce",
            ["get", "min_height"],
            ["get", "building:min_height"],
            0,
          ],
        },
      });

      // Building outline
      map.addLayer({
        id: "buildings-outline",
        type: "fill",
        source: "buildings",
        "source-layer": "building",
        filter: ["==", ["get", "building"], "yes"],
        paint: {
          "fill-color": "#7ab8f5",
          "fill-opacity": 0.3,
        },
      });

      // Building click handler
      map.on("click", "buildings-3d", (e: any) => {
        if (!e.features || e.features.length === 0) return;
        const feature = e.features[0];
        const props = feature.properties || {};
        setSelectedBuilding({
          id: props.id ?? props.fid,
          name: props.name ?? props.building ?? "Unnamed building",
          height: props.height ?? props["building:height"],
          minHeight: props.min_height,
          levels: props.levels,
          buildingSource: "OSM",
        });
      });

      map.on("mouseenter", "buildings-3d", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "buildings-3d", () => {
        map.getCanvas().style.cursor = "";
      });
    });

    map.on("error", (e) => {
      if (e.error) setError(String(e.error));
    });

    // Cleanup
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Load campus boundary GeoJSON
  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return;
    const map = mapRef.current;

    fetch(campusBoundaryUrl)
      .then((res) => res.json())
      .then((geojson) => {
        map.addSource("campus-boundary", {
          type: "geojson",
          data: geojson,
        });

        // Translucent fill
        map.addLayer({
          id: "boundary-fill",
          type: "fill",
          source: "campus-boundary",
          filter: ["==", ["get", "feature type"], "perrimeter"],
          paint: {
            "fill-color": "#38bdf8",
            "fill-opacity": 0.12,
          },
        });

        // Perimeter line
        map.addLayer({
          id: "boundary-line",
          type: "line",
          source: "campus-boundary",
          filter: ["==", ["get", "feature type"], "perrimeter"],
          paint: {
            "line-color": "#38bdf8",
            "line-width": 2.5,
            "line-opacity": 0.9,
          },
        });

        // Boundary label
        map.addLayer({
          id: "boundary-label",
          type: "symbol",
          source: "campus-boundary",
          filter: ["==", ["get", "feature type"], "perrimeter"],
          paint: {
            "text-color": "#38bdf8",
            "text-halo-color": "rgba(10,14,26,0.8)",
            "text-halo-width": 1.5,
          },
          layout: {
            "text-field": ["get", "name"],
            "text-font": ["Open Sans Bold"],
            "text-size": 13,
            "text-optional": true,
          },
        });

        setBoundaryLoaded(true);

        // Fit camera to boundary
        const coords: Array<[number, number]> = [];
        (geojson as any).features?.forEach((f: any) => {
          if (f.geometry?.type === "Polygon") {
            (f.geometry.coordinates as number[][][]).forEach((ring: number[][]) =>
              ring.forEach((pt: number[]) => coords.push([pt[0], pt[1]])),
            );
          } else if (f.geometry?.type === "MultiPolygon") {
            (f.geometry.coordinates as number[][][][]).forEach((poly: number[][][]) =>
              poly.forEach((ring: number[][]) =>
                ring.forEach((pt: number[]) => coords.push([pt[0], pt[1]])),
              ),
            );
          }
        });
        if (coords.length > 0) {
          const bounds = new maplibregl.LngLatBounds(coords[0], coords[0]);
          coords.forEach((c) => bounds.extend(c));
          map.fitBounds(bounds, {
            padding: 60,
            duration: 0,
            pitch: DEFAULT_CAMERA.pitch,
            bearing: DEFAULT_CAMERA.bearing,
          });
        }
      })
      .catch(() => {
        setBoundaryLoaded(false);
      });
  }, [mapLoaded, campusBoundaryUrl]);

  // Toggle boundary visibility
  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;
    for (const layerId of ["boundary-fill", "boundary-line", "boundary-label"]) {
      try {
        map.setLayoutProperty(layerId, "visibility", showBoundary ? "visible" : "none");
      } catch {}
    }
  }, [showBoundary]);

  // Toggle buildings visibility
  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;
    for (const layerId of ["buildings-3d", "buildings-outline"]) {
      try {
        map.setLayoutProperty(layerId, "visibility", showBuildings ? "visible" : "none");
      } catch {}
    }
  }, [showBuildings]);

  // Live occupancy tracking via SSE — renders dots on the map.
  // Skipped when externalDots is provided (LiveLocationPanel feeds scoped pings).
  useEffect(() => {
    if (disableSseStream && externalDots !== undefined) return;
    const es = new EventSource("/api/occupancy/stream");
    eventSourceRef.current = es;

    es.onmessage = (e) => {
      try {
        const data: OccupancySnapshot = JSON.parse(e.data);
        setOccupancy(data);

        // Build tracking dots around campus center, one per type with count > 0
        const [clat, clng] = CAMPUS_EXTENT.center;
        const dots: Array<{ id: string; lat: number; lng: number; type: string; label: string }> = [];
        let offset = 0;
        const entries: Array<[string, number]> = [
          ["student", data.byType.student],
          ["faculty", data.byType.faculty],
          ["staff", data.byType.staff],
          ["worker", data.byType.worker],
          ["visitor", data.byType.visitor],
          ["parent", data.byType.parent],
        ];
        for (const [type, count] of entries) {
          if ((count ?? 0) <= 0) continue;
          // Spread dots in a circle around campus center
          const angle = (offset / entries.length) * Math.PI * 2;
          const r = 0.0015 + (count / 500) * 0.0005; // offset distance in degrees
          dots.push({
            id: `live-${type}`,
            lat: clat + Math.cos(angle) * r,
            lng: clng + Math.sin(angle) * r,
            type,
            label: `${type}: ${count}`,
          });
          offset++;
        }
        // Apparatus/devices tracking dots (devices per zone capacity)
        for (const z of (data.zones ?? [])) {
          const usage = Math.floor((z.capacity * 0.6) / 3); // mock apparatus count
          if (usage <= 0) continue;
          dots.push({
            id: `apparatus-${z.id}`,
            lat: clat + (Math.random() - 0.5) * 0.003,
            lng: clng + (Math.random() - 0.5) * 0.003,
            type: "apparatus",
            label: `${z.name}: ${usage} apparatus`,
          });
        }
        setTrackingDots(dots);
      } catch {
        // ignore parse errors
      }
    };

    es.onerror = () => {
      // SSE will auto-reconnect; no-op
    };

    return () => {
      try { es.close(); } catch {}
      eventSourceRef.current = null;
    };
  }, [disableSseStream, externalDots]);

  // When external tracking dots are provided (LiveLocationPanel), use them
  // directly instead of the internal SSE-derived state.
  const activeDots = externalDots !== undefined ? externalDots : trackingDots;

  // 2D/3D toggle
  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;
    if (viewMode === "3d") {
      map.easeTo({
        pitch: DEFAULT_CAMERA.pitch,
        bearing: DEFAULT_CAMERA.bearing,
        duration: 600,
      });
    } else {
      map.easeTo({
        pitch: 0,
        bearing: 0,
        duration: 600,
      });
    }
  }, [viewMode]);

  // Render live tracking dots as MapLibre markers
  const markersRef = useRef<maplibregl.Marker[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // Remove previous markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const dot of activeDots) {
      const color = TYPE_COLORS[dot.type] ?? "#6b7280";
      const el = document.createElement("div");
      el.style.width = "10px";
      el.style.height = "10px";
      el.style.background = color;
      el.style.border = "2px solid #fff";
      el.style.borderRadius = "50%";
      el.style.boxShadow = "0 1px 4px rgba(0,0,0,0.3)";
      el.title = dot.label;
      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([dot.lng, dot.lat])
        .addTo(map);
      marker.setPopup(new maplibregl.Popup({ offset: 8 }).setText(dot.label));
      markersRef.current.push(marker);
    }
  }, [activeDots]);

  const zoomIn = useCallback(() => {
    mapRef.current?.zoomIn();
  }, []);

  const zoomOut = useCallback(() => {
    mapRef.current?.zoomOut();
  }, []);

  const resetCamera = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (boundaryLoaded) {
      // Re-fit to campus
      const src = map.getSource("campus-boundary") as maplibregl.GeoJSONSource;
      if (src) {
        const data = src.getData() as any;
        const coords: Array<[number, number]> = [];
        data.features?.forEach((f: any) => {
          if (f.geometry?.type === "Polygon") {
            (f.geometry.coordinates as number[][][]).forEach((ring: number[][]) =>
              ring.forEach((pt: number[]) => coords.push([pt[0], pt[1]])),
            );
          }
        });
        if (coords.length > 0) {
          const bounds = new maplibregl.LngLatBounds(coords[0], coords[0]);
          coords.forEach((c) => bounds.extend(c));
          map.fitBounds(bounds, {
            padding: 60,
            duration: 800,
            pitch: viewMode === "3d" ? DEFAULT_CAMERA.pitch : 0,
            bearing: 0,
          });
        }
      }
    }
    if (viewMode === "3d") {
      map.easeTo({ pitch: DEFAULT_CAMERA.pitch, bearing: DEFAULT_CAMERA.bearing, duration: 0 });
    }
  }, [boundaryLoaded, viewMode]);

  const toggleCompass = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    // Reset bearing to north
    map.easeTo({ bearing: 0, duration: 600 });
  }, []);

  const loadingLabel = loading ? "Loading map tiles…" : boundaryLoaded ? "Map ready" : "Loading campus boundary…";
  const isError = error !== null;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-border/50 bg-bg-base ${className ?? ""}`}
      style={{ height }}
    >
      {/* Map container */}
      <div ref={containerRef} className="absolute inset-0 z-0" />

      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-bg-base/80 backdrop-blur-sm">
          <Loader className="size-6 animate-spin text-action-primary" />
          <p className="text-xs text-text-muted">{loadingLabel}</p>
        </div>
      )}

      {/* Error overlay */}
      {isError && !loading && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-bg-base/90 backdrop-blur-sm p-4">
          <AlertTriangle className="size-8 text-action-warning" />
          <p className="text-sm font-medium text-text-primary">Map failed to load</p>
          <p className="text-xs text-text-muted max-w-sm text-center break-all">{error}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setError(null);
              setLoading(true);
              window.location.reload();
            }}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Map controls — top right */}
      <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
        <div className="flex flex-col rounded-lg bg-bg-surface/90 backdrop-blur-sm border border-border/60 shadow-md">
          <button
            onClick={zoomIn}
            className="flex items-center justify-center size-9 text-text-primary hover:bg-bg-elevated transition-colors cursor-pointer"
            aria-label="Zoom in"
          >
            <ZoomIn className="size-4" />
          </button>
          <div className="h-px bg-border/50" />
          <button
            onClick={zoomOut}
            className="flex items-center justify-center size-9 text-text-primary hover:bg-bg-elevated transition-colors cursor-pointer"
            aria-label="Zoom out"
          >
            <ZoomOut className="size-4" />
          </button>
          <div className="h-px bg-border/50" />
          <button
            onClick={resetCamera}
            className="flex items-center justify-center size-9 text-text-primary hover:bg-bg-elevated transition-colors cursor-pointer"
            aria-label="Reset camera"
          >
            <RotateCcw className="size-4" />
          </button>
        </div>

        {/* 2D/3D toggle */}
        <div className="mt-1.5 flex rounded-lg bg-bg-surface/90 backdrop-blur-sm border border-border/60 shadow-md overflow-hidden">
          <button
            onClick={() => setViewMode("2d")}
            className={`flex items-center gap-1 px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              viewMode === "2d"
                ? "bg-action-primary text-white"
                : "text-text-secondary hover:bg-bg-elevated"
            }`}
            aria-label="2D view"
          >
            <Map className="size-3.5" /> 2D
          </button>
          <button
            onClick={() => setViewMode("3d")}
            className={`flex items-center gap-1 px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              viewMode === "3d"
                ? "bg-action-primary text-white"
                : "text-text-secondary hover:bg-bg-elevated"
            }`}
            aria-label="3D view"
          >
            <Box className="size-3.5" /> 3D
          </button>
        </div>

        {/* Layer toggles */}
        <div className="mt-1.5 flex flex-col rounded-lg bg-bg-surface/90 backdrop-blur-sm border border-border/60 shadow-md">
          <button
            onClick={() => setShowBoundary((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs transition-colors cursor-pointer ${
              showBoundary ? "text-text-primary" : "text-text-muted line-through"
            }`}
            aria-label="Toggle boundary"
          >
            <Layers className="size-3.5" />
            Boundary
          </button>
          <button
            onClick={() => setShowBuildings((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs transition-colors cursor-pointer ${
              showBuildings ? "text-text-primary" : "text-text-muted line-through"
            }`}
            aria-label="Toggle buildings"
          >
            <Box className="size-3.5" />
            Buildings
          </button>
        </div>
      </div>

      {/* Live occupancy tracking legend — bottom left */}
      <div className="absolute bottom-3 left-3 z-20 w-64 rounded-xl bg-bg-surface/95 backdrop-blur-sm border border-border/60 shadow-lg overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-bg-elevated border-b border-border/60">
          <div className="flex items-center gap-1.5">
            <span className="relative flex h-2 w-2">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${occupancy ? "bg-action-success" : "bg-text-muted"}`} />
              <span className={`relative inline-flex rounded-full h-2 w-2 ${occupancy ? "bg-action-success" : "bg-text-muted"}`} />
            </span>
            <span className="text-xs font-semibold text-text-primary">Live Occupancy</span>
          </div>
          {occupancy && (
            <span className="text-[10px] text-text-muted">
              avg {occupancy.averagePresencePct}%
            </span>
          )}
        </div>

        {occupancy ? (
          <div className="p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-text-muted">Inside</span>
              <span className="font-semibold text-text-primary tabular-nums">
                {occupancy.total.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-text-muted">Outside</span>
              <span className="font-semibold text-text-primary tabular-nums">
                {occupancy.totalOut.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-text-muted">Capacity</span>
              <span className="font-semibold text-text-primary tabular-nums">
                {occupancy.capacity.toLocaleString()}
              </span>
            </div>
            <div className="pt-1.5 border-t border-border/60 space-y-1">
              {Object.entries(occupancy.byType).map(([type, count]) => (
                <div key={type} className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-text-muted">
                    <span className="size-2 rounded-full" style={{ background: TYPE_COLORS[type] ?? "#6b7280" }} />
                    {type}
                  </span>
                  <span className="font-medium text-text-primary tabular-nums">
                    {(count ?? 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-3">
            <div className="animate-pulse h-4 bg-bg-surface rounded" />
            <div className="animate-pulse h-3 bg-bg-surface rounded mt-1.5" />
          </div>
        )}
      </div>

      {/* Building detail panel — bottom right */}
      {selectedBuilding && (
        <div className="absolute bottom-3 right-3 z-20 w-64 rounded-xl bg-bg-surface/95 backdrop-blur-sm border border-border/60 shadow-lg p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-text-primary truncate">
                {selectedBuilding.name}
              </p>
              <p className="text-[10px] text-text-muted mt-0.5">
                {selectedBuilding.buildingSource === "OSM" ? "OpenStreetMap" : "Custom"}
              </p>
            </div>
            <button
              onClick={() => setSelectedBuilding(null)}
              className="text-text-muted hover:text-text-primary text-xs cursor-pointer"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
            {selectedBuilding.height !== undefined && (
              <div>
                <dt className="text-text-muted">Height</dt>
                <dd className="font-medium text-text-primary">
                  {selectedBuilding.height}m
                </dd>
              </div>
            )}
            {selectedBuilding.levels !== undefined && (
              <div>
                <dt className="text-text-muted">Levels</dt>
                <dd className="font-medium text-text-primary">
                  {selectedBuilding.levels}
                </dd>
              </div>
            )}
            {selectedBuilding.minHeight !== undefined && (
              <div>
                <dt className="text-text-muted">Min height</dt>
                <dd className="font-medium text-text-primary">
                  {selectedBuilding.minHeight}m
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {/* Attribution — bottom left */}
      <div className="absolute bottom-2 left-3 z-10 text-[9px] text-text-muted/60 pointer-events-none">
        © Esri, OpenStreetMap contributors · OpenFreeMap
      </div>
    </div>
  );
}

export default CampusMap;
