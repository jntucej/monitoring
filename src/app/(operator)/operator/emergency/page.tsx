"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";
import { AlertCircle, ExternalLink, MapPin, ScanLine, ShieldCheck, XCircle } from "lucide-react";

interface EmergencyPing {
  id: string;
  requester_name: string | null;
  req_lat: string | null;
  req_lng: string | null;
  radius_m: number;
  status: string;
  created_at: string;
  assigned_guard_id: string | null;
  guard_lat: string | null;
  guard_lng: string | null;
  distance_m: number | null;
  bearing: string | null;
}

interface SosAlert {
  id: string;
  studentId: string;
  name: string | null;
  uniqueId: string | null;
  alertType: string;
  location: string | null;
  latitude: string | null;
  longitude: string | null;
  message: string | null;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export default function OperatorEmergencyPage() {
  const user = useAuthStore((s) => s.user);
  const gateId = user?.gateId ?? null;
  const [pings, setPings] = useState<EmergencyPing[]>([]);
  const [sosAlerts, setSosAlerts] = useState<SosAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Campus locations (live DB) for the map / navigation reference.
  const [locations, setLocations] = useState<Array<{
    id: string; code: string; name: string; kind: string;
    lat: number | null; lng: number | null; occupant_type: string | null;
  }>>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        // Two streams: nearby security-presence pings (operator lane) and the
        // campus-wide SOS alerts (authority lane, includes the student's GPS).
        const [pingRes, sosRes, locRes] = await Promise.all([
          fetch("/api/operator/security-presence", { headers: getAuthHeaders() }),
          fetch("/api/emergency/alerts", { headers: getAuthHeaders() }).catch(() => null),
          fetch("/api/security/locations", { headers: getAuthHeaders() }).catch(() => null),
        ]);
        const pingData = await pingRes.json();
        if (!pingRes.ok || !pingData.success) throw new Error(pingData.error || "Failed to load pings");
        setPings((pingData.data ?? []).map((p: any) => ({
          id: p.id,
          requester_name: p.requester_name ?? "Unknown",
          req_lat: p.req_lat,
          req_lng: p.req_lng,
          radius_m: p.radius_m,
          status: p.status,
          created_at: p.created_at,
          assigned_guard_id: p.assigned_guard_id,
          guard_lat: p.guard_lat,
          guard_lng: p.guard_lng,
          distance_m: p.distance_m,
          bearing: p.bearing,
        })));
        // SOS alerts are authority-gated; a non-authority operator still sees
        // the ping lane, so tolerate a 403 on this stream.
        if (sosRes) {
          const sosData = await sosRes.json();
          if (sosRes.ok && sosData.success) setSosAlerts(sosData.data?.alerts ?? []);
        }
        // Campus locations: the live DB reference layer (kind + GPS).
        if (locRes) {
          const locData = await locRes.json();
          if (locRes.ok && locData.success) {
            setLocations((locData.data?.locations ?? []).map((l: any) => ({
              id: l.id, code: l.code, name: l.name, kind: l.kind,
              lat: l.lat != null ? Number(l.lat) : null,
              lng: l.lng != null ? Number(l.lng) : null,
              occupant_type: l.occupant_type ?? null,
            })));
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load emergency pings");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    const iv = setInterval(() => { void load(); }, 30_000);
    return () => { cancelled = true; clearInterval(iv); };
  }, []);

  const claimPing = async (ping: EmergencyPing) => {
    try {
      const res = await fetch("/api/operator/emergency-dispatch", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: ping.id, action: "claim" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to claim");
      setPings((prev) => prev.map((p) => (p.id === ping.id ? { ...p, assigned_guard_id: user?.id ?? null, status: "assigned" } : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to claim ping");
    }
  };

  const resolvePing = async (ping: EmergencyPing) => {
    try {
      const res = await fetch("/api/operator/emergency-dispatch", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: ping.id, action: "resolve" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to resolve");
      setPings((prev) => prev.filter((p) => p.id !== ping.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resolve ping");
    }
  };

  const ackSos = async (alert: SosAlert) => {
    try {
      const res = await fetch(`/api/emergency/alerts/${alert.id}/acknowledge`, {
        method: "PATCH",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to acknowledge");
      setSosAlerts((prev) => prev.map((a) => a.id === alert.id ? { ...a, acknowledgedBy: user?.id ?? null, acknowledgedAt: new Date().toISOString() } : a));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to acknowledge SOS");
    }
  };

  const resolveSos = async (alert: SosAlert) => {
    try {
      const res = await fetch(`/api/emergency/alerts/${alert.id}/resolve`, {
        method: "PATCH",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to resolve");
      setSosAlerts((prev) => prev.filter((a) => a.id !== alert.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resolve SOS");
    }
  };

  const router = useRouter();

  const openGateScanner = () => {
    if (!gateId) return;
    router.push(`/gate/${gateId}`);
  };

  const mapLinkFor = (alert: SosAlert) =>
    alert.latitude && alert.longitude
      ? `https://www.google.com/maps?q=${alert.latitude},${alert.longitude}`
      : null;

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Emergency Response"
        subtitle={
          gateId
            ? `Assigned gate: ${String(gateId).slice(-4).toUpperCase()} · respond to nearby emergency pings`
            : "No gate assigned — emergency response requires gate assignment"
        }
        actions={
          <>
            {gateId ? (
              <button
                type="button"
                onClick={openGateScanner}
                className={operatorButtonClass("primary", "md")}
              >
                <ScanLine className="size-4" aria-hidden="true" />
                Open Gate Scanner
              </button>
            ) : (
              <Link href="/operator/claim" className={operatorButtonClass("primary", "md")}>
                <MapPin className="size-4" aria-hidden="true" />
                Request Gate Assignment
              </Link>
            )}
          </>
        }
      />

      <ContextSituationBar
        contextLabel="Security Emergency Dispatch"
        roleLabel="Operator / Guard"
        purpose="View and respond to emergency presence requests from students and staff"
        statusSummary="Pings show the requester's location, distance to you, and whether a guard has been assigned."
        why="When a student pings for help, the nearest available security operator is assigned. Claim the ping to respond, then resolve it once help has been provided."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
      />

      {!gateId && (
        <OperatorAlert tone="warning">
          Gate assignment required — you need to be assigned to a gate before you can respond to emergency pings.
        </OperatorAlert>
      )}

      {loading ? (
        <OperatorPageLoading />
      ) : error ? (
        <OperatorAlert tone="danger">Failed to load emergency pings: {error}</OperatorAlert>
      ) : (
        <>
          {/* Campus-wide SOS alerts (student GPS + authority acknowledge/resolve) */}
          {sosAlerts.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">Campus SOS alerts</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sosAlerts.map((alert) => (
                  <OperatorCard
                    key={alert.id}
                    title={`SOS · ${alert.name ?? alert.uniqueId ?? "Student"}`}
                    description={`${alert.alertType} · ${new Date(alert.createdAt).toLocaleTimeString()}`}
                  >
                    <div className="space-y-2">
                      {alert.message && <p className="text-xs text-text-primary whitespace-pre-wrap">{alert.message}</p>}
                      {alert.location && (
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted">Location</span>
                          <span className="font-semibold text-text-secondary">{alert.location}</span>
                        </div>
                      )}
                      {alert.latitude && alert.longitude && (
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted">GPS</span>
                          <span className="font-mono text-text-secondary">
                            {Number(alert.latitude).toFixed(4)}, {Number(alert.longitude).toFixed(4)}
                          </span>
                        </div>
                      )}
                      {alert.acknowledgedBy ? (
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted">Acknowledged</span>
                          <span className="font-semibold text-action-success">Yes</span>
                        </div>
                      ) : null}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {mapLinkFor(alert) && (
                          <a
                            href={mapLinkFor(alert)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={operatorButtonClass("ghost", "sm")}
                          >
                            <ExternalLink className="size-3.5" aria-hidden="true" /> Open in Maps
                          </a>
                        )}
                        {!alert.acknowledgedBy && (
                          <button type="button" onClick={() => void ackSos(alert)} className={operatorButtonClass("primary", "sm")}>
                            <ShieldCheck className="size-3.5" aria-hidden="true" /> Acknowledge
                          </button>
                        )}
                        <button type="button" onClick={() => void resolveSos(alert)} className={operatorButtonClass("secondary", "sm")}>
                          <XCircle className="size-3.5" aria-hidden="true" /> Resolve
                        </button>
                      </div>
                    </div>
                  </OperatorCard>
                ))}
              </div>
            </section>
          )}

          {/* Nearby security-presence pings (operator lane) */}
          {pings.length === 0 ? (
            <OperatorCard title="No Emergency Pings" description="No nearby students or staff have requested assistance right now.">
              <div className="flex flex-col items-center gap-2">
                <AlertCircle className="size-12 text-text-muted" aria-hidden="true" />
                <p className="text-sm text-text-muted">Pings will appear here when someone requests emergency assistance.</p>
              </div>
            </OperatorCard>
          ) : (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">Nearby pings</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pings.map((ping) => (
                  <OperatorCard key={ping.id} title={`Ping from ${ping.requester_name}`} description={new Date(ping.created_at).toLocaleTimeString()}>
                    <div className="space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-text-muted">Distance</span>
                        <span className={`font-semibold ${ping.distance_m != null ? "text-action-success" : "text-text-muted"}`}>
                          {ping.distance_m != null ? `${ping.distance_m}m` : "—"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-text-muted">Status</span>
                        <span
                          className={`font-semibold ${
                            ping.status === "assigned" ? "text-action-success" : ping.status === "open" ? "text-action-warning" : "text-action-secondary"
                          }`}
                        >
                          {ping.status === "assigned" ? "Assigned" : ping.status === "open" ? "Open" : "Resolved"}
                        </span>
                      </div>
                      {ping.distance_m != null && (
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted">Bearing</span>
                          <span className="font-semibold text-text-secondary">{ping.bearing ?? "—"}</span>
                        </div>
                      )}
                      {ping.assigned_guard_id && (
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted">Assigned to</span>
                          <span className="font-semibold text-action-success">You</span>
                        </div>
                      )}
                      {!ping.assigned_guard_id && ping.status === "open" && (
                        <button
                          type="button"
                          onClick={() => claimPing(ping)}
                          className={operatorButtonClass("primary", "md")}
                          disabled={loading}
                        >
                          <ShieldCheck className="size-4" aria-hidden="true" />
                          Claim this ping
                        </button>
                      )}
                      {ping.assigned_guard_id && ping.status === "assigned" && (
                        <button
                          type="button"
                          onClick={() => resolvePing(ping)}
                          className={operatorButtonClass("secondary", "md")}
                          disabled={loading}
                        >
                          <XCircle className="size-4" aria-hidden="true" />
                          Resolve
                        </button>
                      )}
                    </div>
                  </OperatorCard>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Campus locations reference (live DB map / navigation layer) */}
      {locations.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">Campus locations</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {locations.map((loc) => (
              <div key={loc.id} className="rounded-lg border border-border bg-bg-base p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-medium text-text-primary">{loc.name}</span>
                  <span className="rounded bg-bg-elevated px-1.5 py-0.5 text-[9px] uppercase text-text-muted">{loc.kind}</span>
                </div>
                <p className="mt-0.5 font-mono text-[10px] text-text-muted">{loc.code}</p>
                {loc.lat != null && loc.lng != null ? (
                  <a
                    href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[10px] text-action-primary hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" /> Open in Maps
                  </a>
                ) : (
                  <p className="mt-1 text-[10px] text-text-muted">No coordinates set</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
