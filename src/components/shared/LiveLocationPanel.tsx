"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { getAuthHeaders } from "@/lib/utils";

// MapLibre is a heavy client-only dep — never SSR it.
const CampusMap = dynamic(
  () => import("@/components/sysadmin/map/CampusMap"),
  { ssr: false }
);

/**
 * LiveLocationPanel — role-scoped 2D live-location panel.
 *
 * Reads /api/live-location/pings (server-authorised scope: campus / department /
 * self) and renders the scoped pings over the existing 2D MapLibre campus map,
 * with a roster + count strip. The map component accepts an `externalDots`
 * override so we can feed it scoped pings instead of its own SSE stream.
 *
 * Self-only roles (student / guardian / parent / operator / visitor) see
 * only their own dot — the API enforces that, not the client.
 */

export interface LivePing {
  user_id: string;
  name: string | null;
  roll: string | null;
  role: string;
  presence_state: string | null;
  location_code: string | null;
  location_name: string | null;
  last_seen_at: string;
}

export interface LiveLocationPanelProps {
  /** Override the panel height. Default 380px (dashboard-embeddable). */
  height?: string;
  /** Refresh interval in ms. Default 30s. */
  refreshMs?: number;
  /** Hide the roster list, map only. */
  compact?: boolean;
  /**
   * When set, fetch pings from the public /api/live-location/share endpoint
   * (no auth) using this share token instead of the authenticated /pings
   * endpoint. Used by the /live-location/share page.
   */
  shareToken?: string;
  /** Show a "Copy share link" button (requires an authenticated caller). */
  showShare?: boolean;
}

const STATE_COLORS: Record<string, string> = {
  on_campus: "#22c55e",
  in_hostel: "#3b82f6",
  off_campus: "#6b7280",
  absent: "#ef4444",
};

// campus_locations has real lat/lng for 4 zones (2 hostels, 2 gates).
// Pings whose location_code matches one of these get placed on the map at
// that zone's coordinates; everyone else clusters at the campus center.
const ZONE_COORDS: Record<string, { lat: number; lng: number }> = {
  "HOSTEL-M": { lat: 17.9781, lng: 79.594 },
  "HOSTEL-F": { lat: 17.9787, lng: 79.5944 },
  "GATE-B":   { lat: 17.9779, lng: 79.5938 },
  "GATE-A":   { lat: 17.9784, lng: 79.5942 },
};
const CAMPUS_CENTER = { lat: 17.9784, lng: 79.5942 };

export function LiveLocationPanel({
  height = "380px",
  refreshMs = 30_000,
  compact = false,
  shareToken,
  showShare = false,
}: LiveLocationPanelProps) {
  const [pings, setPings] = useState<LivePing[]>([]);
  const [scope, setScope] = useState<"campus" | "department" | "self">("self");
  const [dept, setDept] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchPings = async () => {
    try {
      // Share-token mode: public endpoint, no auth headers needed.
      const endpoint = shareToken
        ? `/api/live-location/share?token=${encodeURIComponent(shareToken)}`
        : "/api/live-location/pings";
      const headers = shareToken ? {} : getAuthHeaders();
      const res = await fetch(endpoint, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json?.success) {
        setPings(json.data.pings ?? []);
        setScope(json.data.scope ?? "self");
        setDept(json.data.department_code ?? null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPings();
    timerRef.current = setInterval(fetchPings, refreshMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshMs]);

  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Mint (or re-mint) a scoped share link.
  const getShareLink = async (): Promise<string | null> => {
    if (shareUrl) return shareUrl;
    try {
      const res = await fetch("/api/live-location/share-link", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ ttlMinutes: 60 }),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const url = json?.success ? json.data.url : null;
      if (url) setShareUrl(url);
      return url;
    } catch {
      return null;
    }
  };

  // Native "Share" button — opens the OS share sheet (WhatsApp, Telegram,
  // iMessage, email, SMS, copy-link) when available; falls back to
  // copy-to-clipboard on desktop where navigator.share is undefined.
  const nativeShare = async () => {
    setSharing(true);
    try {
      const url = await getShareLink();
      if (!url) return;
      const shareData = {
        title: "Live Location",
        text: "Live campus location view",
        url,
      };
      if (typeof navigator.share === "function") {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(url);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2000);
      }
    } catch (e) {
      // User dismissed the share sheet → abort is thrown; ignore.
      if ((e as DOMException)?.name !== "AbortError") {
        /* non-fatal */
      }
    } finally {
      setSharing(false);
    }
  };

  const copyShareLink = async () => {
    setSharing(true);
    try {
      const url = await getShareLink();
      if (url) {
        await navigator.clipboard.writeText(url);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2000);
      }
    } catch {
      /* non-fatal */
    } finally {
      setSharing(false);
    }
  };

  const scopeLabel =
    scope === "campus"
      ? "Campus-wide"
      : scope === "department"
        ? `Department ${dept ?? ""}`.trim()
        : "Self only";

  const counts = useMemo(() => {
    const onCampus = pings.filter(
      (p) => p.presence_state === "on_campus" || p.presence_state === "in_hostel"
    ).length;
    return { onCampus, total: pings.length };
  }, [pings]);

  // Map each ping to map coordinates: zone code → ZONE_COORDS, else campus center.
  // Color by presence state so on-campus vs hostel vs off-campus read at a glance.
  const mapDots = useMemo(
    () =>
      pings
        .filter((p) => p.presence_state !== "off_campus")
        .map((p, i) => {
          const z = ZONE_COORDS[p.location_code ?? ""];
          const base = z ?? CAMPUS_CENTER;
          // Spread same-zone pings in a small ring so they don't fully overlap.
          const sameZone = pings.filter(
            (q) => q.location_code === p.location_code && q.presence_state !== "off_campus"
          ).length;
          const angle = (i / Math.max(1, sameZone)) * Math.PI * 2;
          const r = 0.0004 * Math.min(sameZone, 12);
          return {
            id: p.user_id,
            lat: base.lat + Math.cos(angle) * r,
            lng: base.lng + Math.sin(angle) * r,
            type: p.presence_state ?? "on_campus",
            label: `${p.name ?? p.roll ?? p.user_id} (${p.role}) — ${p.presence_state}`,
          };
        }),
    [pings]
  );

  return (
    <section
      aria-label={`Live location — ${scopeLabel}`}
      className="surface-card bg-bg-surface overflow-hidden"
    >
      <header className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Live Location
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {scopeLabel} · {counts.onCampus} on campus · {counts.total} total
          </p>
        </div>
        <span className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
          {showShare && (
            <>
              <button
                onClick={nativeShare}
                disabled={sharing}
                className="rounded bg-[var(--action-primary)] px-2.5 py-1 text-white transition-colors hover:opacity-90 disabled:opacity-50"
                aria-label="Share live location to any app (WhatsApp, Telegram, email)"
              >
                Share
              </button>
              <button
                onClick={copyShareLink}
                disabled={sharing}
                className="rounded bg-bg-elevated px-2.5 py-1 text-[var(--text-primary)] transition-colors hover:bg-bg-surface disabled:opacity-50"
              >
                {shareCopied ? "Copied!" : "Copy link"}
              </button>
            </>
          )}
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              loading ? "bg-[var(--text-muted)] animate-pulse" : "bg-green-400"
            }`}
          />
          {loading ? "loading" : `updated ${new Date().toLocaleTimeString()}`}
        </span>
      </header>

      {shareUrl && (
        <div className="border-b border-[var(--border)] px-4 py-2 text-xs">
          <span className="text-[var(--text-muted)]">Share link (expires in 60 min): </span>
          <code className="break-all text-[var(--text-primary)]">{shareUrl}</code>
        </div>
      )}

      {error ? (
        <div className="p-4 text-sm text-red-400">
          Could not load live pings: {error}
        </div>
      ) : (
        <>
          <div className="relative w-full" style={{ height }}>
            <CampusMap
              height={height}
              trackingDots={mapDots}
              disableSseStream={mapDots.length > 0}
            />
          </div>

          {!compact && pings.length > 0 && (
            <div className="max-h-40 overflow-auto border-t border-[var(--border)]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-bg-surface text-left text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-2">Person</th>
                    <th className="px-4 py-2">Role</th>
                    <th className="px-4 py-2">Location</th>
                    <th className="px-4 py-2">Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {pings.slice(0, 100).map((p) => (
                    <tr
                      key={p.user_id}
                      className="border-t border-[var(--border)] text-[var(--text-primary)]"
                    >
                      <td className="px-4 py-2">
                        <span
                          className="mr-2 inline-block h-2 w-2 rounded-full"
                          style={{
                            background:
                              STATE_COLORS[p.presence_state ?? ""] ?? "#6b7280",
                          }}
                        />
                        {p.name ?? p.roll ?? p.user_id}
                      </td>
                      <td className="px-4 py-2 text-[var(--text-muted)]">
                        {p.role}
                      </td>
                      <td className="px-4 py-2">{p.location_name}</td>
                      <td className="px-4 py-2 text-[var(--text-muted)]">
                        {new Date(p.last_seen_at).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
