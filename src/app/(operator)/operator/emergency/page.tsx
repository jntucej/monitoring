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
import { AlertCircle, MapPin, ScanLine, ShieldCheck, XCircle } from "lucide-react";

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

export default function OperatorEmergencyPage() {
  const user = useAuthStore((s) => s.user);
  const gateId = user?.gateId ?? null;
  const [pings, setPings] = useState<EmergencyPing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/operator/security-presence", {
          headers: getAuthHeaders(),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Failed to load pings");
        setPings((data.data ?? []).map((p: any) => ({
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
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load emergency pings");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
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

  const router = useRouter();

  const openGateScanner = () => {
    if (!gateId) return;
    router.push(`/gate/${gateId}`);
  };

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
      ) : pings.length === 0 ? (
        <OperatorCard title="No Emergency Pings" description="No nearby students or staff have requested assistance right now.">
          <div className="flex flex-col items-center gap-2">
            <AlertCircle className="size-12 text-text-muted" aria-hidden="true" />
            <p className="text-sm text-text-muted">Pings will appear here when someone requests emergency assistance.</p>
          </div>
        </OperatorCard>
      ) : (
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
      )}
    </div>
  );
}
