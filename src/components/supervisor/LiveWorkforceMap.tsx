"use client";

/**
 * Part 7 — Live workforce map.
 *
 * Reuses the existing maplibre CampusMap with external tracking dots fed
 * from /api/supervisor/location-map: gate markers, duty posts (occupied /
 * uncovered), verified guard GPS pings, and open assistance requests.
 *
 * Privacy rules honoured:
 *  - Only real `security_guard_locations` rows are plotted. Workers without
 *    a location observation get NO invented position (empty set, not a guess).
 *  - Each marker carries its source (gps / post_checkin / manual_verify /
 *    fixed_device / request) so a post check-in is never shown as GPS.
 *  - Stale pings (>10 min) are flagged and de-saturated.
 */

import { useMemo } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { MapPin, Satellite, Radio, ShieldAlert, Map as MapIcon } from "lucide-react";
import {
  CampusMap,
  type ExternalTrackingDot,
} from "@/components/sysadmin/map/CampusMap";

interface LocationMapResponse {
  data: {
    gates: Array<{ id: string; name: string; location_code: string | null; lat: number; lng: number }>;
    posts: Array<{
      post_id?: string;
      post_code?: string;
      post_name?: string;
      code?: string;
      name?: string;
      lat: number | null;
      lng: number | null;
      state: string;
    }>;
    markers: Array<{
      id: string;
      type: string;
      label: string;
      lat: number;
      lng: number;
      source: string;
      recordedAt: string;
      stale: boolean;
      accuracyM?: number;
    }>;
    counts: { gates: number; activeGuards: number; assistanceRequests: number; uncoveredPosts: number };
  };
}

const SOURCE_LABEL: Record<string, string> = {
  gps: "Device GPS",
  post_checkin: "Post check-in",
  manual_verify: "Manual verify",
  fixed_device: "Fixed device",
  request: "Assistance request",
};

export function LiveWorkforceMap() {
  const { data, loading, error, refresh } = useApiResource<LocationMapResponse>(
    "/api/supervisor/location-map",
    { ttlMs: 30_000 }
  );
  usePolling(refresh, { intervalMs: 60_000 });

  const dots = useMemo<ExternalTrackingDot[]>(() => {
    const out: ExternalTrackingDot[] = [];
    const d = data?.data;
    if (!d) return out;

    // Gates (blue).
    for (const g of d.gates)
      out.push({ id: `gate-${g.id}`, lat: g.lat, lng: g.lng, type: "on_campus", label: `Gate · ${g.name}` });

    // Posts (violet when uncovered → needs attention).
    for (const p of d.posts) {
      if (p.lat == null || p.lng == null) continue;
      const code = p.post_code ?? p.code ?? "post";
      out.push({
        id: `post-${code}`,
        lat: p.lat,
        lng: p.lng,
        type: p.state === "uncovered" ? "absent" : "in_hostel",
        label: `${p.post_name ?? p.name ?? code}${p.state === "uncovered" ? " (UNCOVERED)" : ""}`,
      });
    }

    // Worker + assistance markers.
    for (const m of d.markers) {
      out.push({
        id: m.id,
        lat: m.lat,
        lng: m.lng,
        type: m.type === "assistance" ? "on_campus" : "in_hostel",
        label: `${m.label} · ${SOURCE_LABEL[m.source] ?? m.source}${m.stale ? " (stale)" : ""}`,
      });
    }
    return out;
  }, [data]);

  if (error)
    return (
      <EmptyState
        title="Live map unavailable"
        description="The location feed could not be loaded."
        action={
          <button
            type="button"
            onClick={refresh}
            className="min-h-9 rounded-md bg-action-primary px-3 text-xs font-semibold text-white"
          >
            Retry
          </button>
        }
      />
    );
  if (loading && dots.length === 0) return <ListSkeleton rows={4} />;

  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Live Workforce Map</h1>
          <p className="text-xs text-text-muted">
            {data?.data.counts.activeGuards ?? 0} verified positions ·{" "}
            {data?.data.counts.uncoveredPosts ?? 0} uncovered posts ·{" "}
            {data?.data.counts.assistanceRequests ?? 0} open assistance requests
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-[10px] text-text-muted">
          <span className="flex items-center gap-1">
            <MapIcon className="size-3.5 text-sky-500" /> Gates
          </span>
          <span className="flex items-center gap-1">
            <ShieldAlert className="size-3.5 text-amber-500" /> Uncovered
          </span>
          <span className="flex items-center gap-1">
            <Radio className="size-3.5 text-emerald-500" /> Verified workers
          </span>
        </div>
      </header>

      <div className="surface-card overflow-hidden rounded-xl bg-bg-base">
        <CampusMap
          height="420px"
          trackingDots={dots}
          disableSseStream
        />
      </div>

      {dots.length === 0 ? (
        <div className="flex items-center gap-2 rounded-lg bg-bg-surface p-3 text-xs text-text-muted">
          <Satellite className="size-4" />
          No live location observations in the last 10 minutes. Workers without a
          verified position are intentionally NOT plotted — positions are never invented.
        </div>
      ) : (
        <p className="text-[10px] text-text-muted">
          <MapPin className="mr-1 inline size-3" />
          Marker sources are distinguished (GPS / post check-in / manual verify / fixed device).
          Stale pings &gt;10 min are dimmed. Only authorized supervisors see precise worker location.
        </p>
      )}
    </div>
  );
}
