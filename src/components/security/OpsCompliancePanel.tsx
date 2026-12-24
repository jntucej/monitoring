"use client";

import { useCallback, useEffect, useState } from "react";
import { displayId, getAuthHeaders } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

interface GateHeadcount {
  location_id: string;
  location_name: string;
  in_today: number;
  out_today: number;
  net_inside: number;
}

interface DeviceHealth {
  id: string;
  serial: string;
  station_type: string;
  location_name: string | null;
  health_state: string;
}

interface ProtocolRow {
  id: string;
  code: string;
  title: string;
  severity: string;
  steps: string[];
}

interface AccessReqRow {
  id: string;
  requester_name?: string;
  requested_role: string;
  reason: string;
  status: string;
}

export function OpsCompliancePanel() {
  const { addToast } = useToast();
  const [headcount, setHeadcount] = useState<GateHeadcount[]>([]);
  const [devices, setDevices] = useState<DeviceHealth[]>([]);
  const [protocols, setProtocols] = useState<ProtocolRow[]>([]);
  const [accessReqs, setAccessReqs] = useState<AccessReqRow[]>([]);
  const [framework, setFramework] = useState("JNTUH");
  const [report, setReport] = useState<Record<string, number> | null>(null);
  const [drillMsg, setDrillMsg] = useState<string | null>(null);
  const [drillErr, setDrillErr] = useState<string | null>(null);

  const load = useCallback(() => {
    const headers = getAuthHeaders();
    const safeGet = async (url: string) => {
      try {
        const r = await fetch(url, { headers, cache: "no-store" });
        if (!r.ok) return null;
        return await r.json();
      } catch {
        return null;
      }
    };
    // Each panel fetch is independent and role-gated: send the session
    // headers and check r.ok, so an auth failure surfaces as an empty panel
    // instead of a silently-swallowed 401 that reads as "no data".
    void safeGet("/api/supervisor/gates/headcount").then((j) => {
      if (j?.data?.gates) setHeadcount(j.data.gates);
    });
    void safeGet("/api/supervisor/gates/hardware-health").then((j) => {
      if (j?.data?.devices) setDevices(j.data.devices);
    });
    void safeGet("/api/security/protocols").then((j) => {
      if (j?.data?.protocols) setProtocols(j.data.protocols);
    });
    void safeGet("/api/access-requests").then((j) => {
      if (j?.data?.requests) setAccessReqs(j.data.requests);
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function runDrill() {
    setDrillMsg(null);
    setDrillErr(null);
    const r = await fetch("/api/admin/lockdown/drill", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ scenario: "campus_lockdown_drill" }),
    }).catch(() => null);
    if (!r) {
      setDrillErr("Network error — drill did not run.");
      return;
    }
    const j = await r.json().catch(() => null);
    if (r.ok && j?.success && j?.data?.drill_id) {
      setDrillMsg(`Drill completed (${displayId(j.data.drill_id, "unknown")})`);
    } else {
      setDrillErr(j?.error?.message ?? `Drill failed (HTTP ${r.status})`);
    }
  }

  async function loadReport(fw: string) {
    setFramework(fw);
    const r = await fetch(`/api/admin/compliance/report?framework=${fw}`, {
      headers: getAuthHeaders(),
      cache: "no-store",
    });
    const j = await r.json();
    if (j?.data?.metrics) setReport(j.data.metrics);
  }

  async function decideAccess(id: string, decision: "approved" | "rejected") {
    const r = await fetch(`/api/access-requests/${id}/decide`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ decision }),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => null);
      addToast({
        variant: "error",
        title: `Could not ${decision} request`,
        message: j?.error?.message ?? `Failed to ${decision} access request (${r.status})`,
      });
      return;
    }
    addToast({ variant: "success", title: `Request ${decision}`, message: "Decision recorded." });
    load();
  }

  async function replaceDevice(oldDeviceId: string) {
    const newSerial = window.prompt("Enter new device serial number:");
    if (!newSerial) return;
    const reason = window.prompt("Reason (optional):") || "Hardware replacement";
    const r = await fetch("/api/supervisor/gates/devices/replace", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ old_device_id: oldDeviceId, new_serial: newSerial, reason }),
    });
    if (r.ok) {
      addToast({ variant: "success", title: "Device replaced", message: "New serial registered." });
      load();
    } else {
      const j = await r.json().catch(() => null);
      addToast({
        variant: "error",
        title: "Device replace failed",
        message: j?.error?.message ?? `HTTP ${r.status}`,
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-text-primary">Multi-Gate Live Headcount</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={runDrill}
            className="bg-destructive px-3 py-1 text-xs font-semibold text-destructive-foreground"
          >
            Run Lockdown Drill
          </button>
          {drillMsg && <span className="text-xs text-emerald-600 dark:text-emerald-400">{drillMsg}</span>}
          {drillErr && <span className="text-xs text-rose-600 dark:text-rose-400">{drillErr}</span>}
        </div>
      </div>

      <div className="divide-y divide-border">
        {headcount.map((g) => (
          <div key={g.location_id} className="flex justify-between py-1.5 text-xs text-text-primary">
            <span>{g.location_name}</span>
            <span className="font-mono">
              IN: {g.in_today} • OUT: {g.out_today} • Net: {g.net_inside}
            </span>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-text-primary">Gate Hardware Health ({devices.length})</h2>
        <div className="divide-y divide-border">
          {devices.map((d) => (
            <div key={d.id} className="flex justify-between py-1.5 text-xs text-text-primary">
              <span>
                {d.serial} ({d.station_type}) — {d.location_name ?? "Unassigned"}
              </span>
              <span className="flex items-center gap-2">
                <span className="uppercase text-primary">{d.health_state}</span>
                <button
                  type="button"
                  onClick={() => replaceDevice(d.id)}
                  className="text-primary underline"
                >
                  Replace
                </button>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-text-primary">Emergency Response Protocols</h2>
        <div className="divide-y divide-border">
          {protocols.map((p) => (
            <div key={p.id} className="py-2 text-xs text-text-primary">
              <strong>
                [{p.code}] {p.title}
              </strong>{" "}
              ({p.severity}) — {Array.isArray(p.steps) ? p.steps.join(" → ") : ""}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-text-primary">Compliance Report</h2>
          {(["JNTUH", "AICTE", "NBA"] as const).map((fw) => (
            <button
              key={fw}
              type="button"
              onClick={() => loadReport(fw)}
              className={`px-2 py-1 text-xs ${
                framework === fw && report ? "bg-action-primary text-white" : "bg-bg-surface text-text-primary"
              }`}
            >
              {fw}
            </button>
          ))}
        </div>
        {report && (
          <div className="text-xs text-text-primary">
            Students: {report.active_students} • Faculty: {report.active_faculty} • 30d Movements:{" "}
            {report.gate_movements_30d} • Circulars: {report.circulars_published}/{report.circulars_total} • SOS
            Resolved: {report.sos_resolved}/{report.sos_total} • Drills: {report.lockdown_drills_completed}
          </div>
        )}
      </div>

      {accessReqs.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-text-primary">Self-Service Access Requests</h2>
          <div className="divide-y divide-border">
            {accessReqs.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-1.5 text-xs text-text-primary">
                <span>
                  {r.requester_name ?? "User"} → <strong>{r.requested_role}</strong> ({r.status}) — {r.reason}
                </span>
                {r.status === "pending" && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => decideAccess(r.id, "approved")} className="text-primary underline">
                      Approve
                    </button>
                    <button type="button" onClick={() => decideAccess(r.id, "rejected")} className="text-destructive underline">
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
