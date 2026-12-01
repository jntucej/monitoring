"use client";

// SessionLocationModal — "from where is this login?" inspector.
//
// One click on Locate resolves the session IP through
// GET /api/admin/sessions/geo?ip=... (server-side, cached) and shows a small
// map plus one-click Google Maps / OpenStreetMap / Apple Maps links.

import { useCallback, useEffect, useState } from "react";
import {
  Copy,
  ExternalLink,
  Globe2,
  Loader2,
  MapPin,
  Navigation,
  X,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { GeoMap } from "@/components/sysadmin/kit/viz";
import type { ActiveSession, SessionGeo } from "@/components/sysadmin/session-types";

interface Props {
  session: ActiveSession;
  onClose: () => void;
}

function mapLinks(session: ActiveSession, geo: SessionGeo | null) {
  const ip = session.ipAddress;
  const hasCoords = geo?.resolved && geo.lat != null && geo.lng != null;
  const query = hasCoords ? `${geo!.lat},${geo!.lng}` : ip ?? "";
  const label = [geo?.city, geo?.region, geo?.country].filter(Boolean).join(", ");
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
    osm: hasCoords
      ? `https://www.openstreetmap.org/?mlat=${geo!.lat}&mlon=${geo!.lng}#map=15/${geo!.lat}/${geo!.lng}`
      : `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}`,
    apple: hasCoords
      ? `https://maps.apple.com/?ll=${geo!.lat},${geo!.lng}&q=${encodeURIComponent(label || ip || "Session location")}`
      : `https://maps.apple.com/?q=${encodeURIComponent(query)}`,
  };
}

export function SessionLocationModal({ session, onClose }: Props) {
  const addToast = useUIStore((s) => s.addToast);
  const [geo, setGeo] = useState<SessionGeo | null>(session.location ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolve = useCallback(async () => {
    if (!session.ipAddress) {
      setError("This session has no captured IP address. The location is unknown.");
      return;
    }
    if (session.ipAddress === "unknown") {
      setError("The server could not determine a client IP for this session.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/sessions/geo?ip=${encodeURIComponent(session.ipAddress)}`,
        { headers: getAuthHeaders(), credentials: "include", cache: "no-store" },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
      }
      const next = (json.data ?? null) as SessionGeo | null;
      setGeo(next);
      if (next && !next.resolved) {
        setError(
          next.private
            ? "This is a private / campus-network IP. Reverse geolocation only works for public IPs."
            : "No geolocation provider could resolve this IP. The IP and maps search link are still shown.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Location lookup failed.");
    } finally {
      setLoading(false);
    }
  }, [session.ipAddress]);

  // Resolve automatically when the drawer opens and the IP is not cached.
  // Deferred a tick so the modal paints its "resolving" state before the
  // fetch starts (also keeps setState out of the effect body).
  useEffect(() => {
    if (session.location?.resolved) return;
    const timer = window.setTimeout(() => void resolve(), 0);
    return () => window.clearTimeout(timer);
  }, [resolve, session.location]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const links = mapLinks(session, geo);
  const place = [geo?.city, geo?.region, geo?.country].filter(Boolean).join(", ");
  const hasCoords = !!(geo?.resolved && geo.lat != null && geo.lng != null);

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      addToast({ message: `${label} copied`, variant: "success" });
    } catch {
      addToast({ message: "Clipboard unavailable.", variant: "error" });
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-3 backdrop-blur-xs" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Location details for ${session.name}`}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#101014] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <MapPin className="size-4 text-sky-400" /> Session location
            </h3>
            <p className="truncate text-[11px] text-zinc-500">
              {session.name} · {session.role} · {session.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location details"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-zinc-500/30 text-zinc-300 hover:bg-zinc-500/10"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="max-h-[80vh] space-y-3 overflow-y-auto p-4">
          {/* Coordinates / reverse-geo result */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            {loading ? (
              <div className="flex items-center gap-2 py-6 text-xs text-zinc-400">
                <Loader2 className="size-4 animate-spin" /> Resolving {session.ipAddress}…
              </div>
            ) : (
              <>
                <div className="flex items-start gap-2">
                  <Globe2 className="mt-0.5 size-4 shrink-0 text-sky-400" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">
                      {place || (geo?.private ? "Private network" : "Unknown location")}
                    </div>
                    <div className="font-mono text-[11px] text-zinc-400">{session.ipAddress ?? "IP not captured"}</div>
                    {geo?.isp ? <div className="text-[11px] text-zinc-500">ISP: {geo.isp}</div> : null}
                    {hasCoords ? (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                        <span className="font-mono">
                          {geo!.lat!.toFixed(5)}, {geo!.lng!.toFixed(5)}
                        </span>
                        <button
                          type="button"
                          onClick={() => copy(`${geo!.lat},${geo!.lng}`, "Coordinates")}
                          className="inline-flex items-center gap-1 rounded border border-white/15 px-1.5 py-0.5 hover:bg-white/5"
                        >
                          <Copy className="size-3" /> Copy
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>

                {hasCoords ? (
                  <div className="mt-3 overflow-hidden rounded-lg border border-white/10">
                    <GeoMap
                      gates={[
                        {
                          id: session.sessionId,
                          name: place || session.ipAddress || "Session",
                          lat: geo!.lat!,
                          lng: geo!.lng!,
                          radiusMeters: 600,
                          status: "info",
                        },
                      ]}
                      height={190}
                    />
                  </div>
                ) : (
                  <p className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                    {geo?.private
                      ? "Private / campus-network IP — reverse geolocation is not available. Open the IP search to see the network owner."
                      : "No coordinates resolved. You can still open the IP in a map provider."}
                  </p>
                )}
              </>
            )}
            {error && !loading ? (
              <p className="mt-2 text-[11px] text-amber-300/80">{error}</p>
            ) : null}
          </div>

          {/* One-click maps */}
          <div className="grid gap-2 sm:grid-cols-3">
            <a
              href={links.google}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <Navigation className="size-3.5" /> Google Maps
            </a>
            <a
              href={links.osm}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10"
            >
              <ExternalLink className="size-3.5" /> OpenStreetMap
            </a>
            <a
              href={links.apple}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-zinc-500/40 text-xs font-semibold text-zinc-200 hover:bg-zinc-500/10"
            >
              <ExternalLink className="size-3.5" /> Apple Maps
            </a>
          </div>

          {/* Session metadata */}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-[11px]">
            <Meta label="Session ID" value={session.sessionId} mono />
            <Meta label="Role" value={session.role} />
            <Meta label="Device" value={`${session.device} · ${session.os}`} />
            <Meta label="Browser" value={session.browser} />
            <Meta label="Created" value={session.createdAt ? new Date(session.createdAt).toLocaleString() : "—"} />
            <Meta label="Last seen" value={new Date(session.lastActive).toLocaleString()} />
            <Meta label="Expires" value={new Date(session.expiresAt).toLocaleString()} />
            <Meta
              label="Session age"
              value={session.ageMinutes >= 60 ? `${Math.round(session.ageMinutes / 60)}h` : `${session.ageMinutes}m`}
            />
            <div className="col-span-2">
              <dt className="mb-0.5 text-zinc-500">User agent</dt>
              <dd className="break-words font-mono text-[10px] text-zinc-400">{session.userAgent ?? "Not captured"}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-zinc-500">{label}</dt>
      <dd className={`truncate text-zinc-200 ${mono ? "font-mono text-[10px]" : ""}`} title={value}>
        {value}
      </dd>
    </div>
  );
}
