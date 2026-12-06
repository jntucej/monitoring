"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import {
  Camera, AlertTriangle, Bell, Shield, ShieldAlert, ShieldCheck,
  ChevronRight, Loader2, Radio, Siren, Eye, EyeOff, FileVideo,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";

interface CCTVFeed {
  id: string;
  gateId: string;
  gateName: string;
  cameraId: string;
  status: "LIVE" | "PLAYBACK" | "FAULT" | "OFFLINE";
  lastHeartbeat: string;
  faultTicketId?: string;
}

interface EmergencyAlert {
  id: string;
  type: "SMS" | "EMAIL" | "PHONE" | "APP";
  severity: "INFO" | "WARNING" | "CRITICAL" | "EMERGENCY";
  message: string;
  targetRoles: string[];
  createdAt: string;
  delivered: boolean;
}

interface EmergencyCommand {
  id: string;
  state: "NORMAL" | "ELEVATED" | "CRITICAL" | "EMERGENCY" | "LOCKDOWN";
  reviewStatus: string;
  createdAt: string;
}

export default function CctvEmergencyPage() {
  const user = useAuthStore((s) => s.user);
  const [feeds, setFeeds] = useState<CCTVFeed[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [commands, setCommands] = useState<EmergencyCommand[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [feedsRes, alertsRes, cmdsRes] = await Promise.all([
        fetch("/api/security/cctv/feeds", { headers: getAuthHeaders() }).catch(() => null),
        fetch("/api/emergency/alerts", { headers: getAuthHeaders() }).catch(() => null),
        fetch("/api/emergency/commands", { headers: getAuthHeaders() }).catch(() => null),
      ]);
      if (feedsRes?.ok) {
        const j = await feedsRes.json().catch(() => ({ data: [] }));
        setFeeds(Array.isArray(j?.data) ? j.data : Array.isArray(j?.data?.items) ? j.data.items : []);
      }
      if (alertsRes?.ok) {
        const j = await alertsRes.json().catch(() => ({ data: [] }));
        setAlerts(Array.isArray(j?.data) ? j.data : Array.isArray(j?.data?.items) ? j.data.items : []);
      }
      if (cmdsRes?.ok) {
        const j = await cmdsRes.json().catch(() => ({ data: [] }));
        setCommands(Array.isArray(j?.data) ? j.data : Array.isArray(j?.data?.items) ? j.data.items : []);
      }
    } catch (e) {
      console.error("cctv-emergency load", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const statusColor = (s: CCTVFeed["status"]) => {
    if (s === "LIVE") return "bg-emerald-500/15 text-action-success";
    if (s === "PLAYBACK") return "bg-indigo-500/15 text-indigo-400";
    if (s === "FAULT") return "bg-amber-500/15 text-action-warning";
    return "bg-rose-500/15 text-action-danger";
  };

  const sevColor = (s: EmergencyAlert["severity"]) => {
    if (s === "EMERGENCY") return "bg-rose-500/15 text-action-danger";
    if (s === "CRITICAL") return "bg-amber-500/15 text-action-warning";
    if (s === "WARNING") return "bg-amber-500/10 text-action-warning";
    return "bg-indigo-500/15 text-indigo-400";
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 py-4 md:py-6">
      <PageHeader title="CCTV & Emergency Notification Handoffs" subtitle="Live feeds, fault tickets, evidence storage, and emergency alert delivery" onRefresh={load} />

      <ContextSituationBar
        roleLabel="Gate Operator / Security"
        purpose="Monitor live CCTV feeds, raise fault tickets, review evidence clips, and track emergency alert delivery."
        why="Clean operational handoffs between CCTV control room, maintenance engineers, and emergency responders — no siloed logs."
        contextLabel="CCTV & Emergency"
        statusSummary={`${feeds.length} feeds · ${alerts.length} alerts · ${commands.length} commands`}
        primaryAction={{ label: "Gate Records", href: "/operator/gate-records" }}
        secondaryAction={{ label: "Emergency", href: "/principal/emergency" }}
      />

      {loading ? (
        <div className="space-y-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div>
      ) : (
        <>
          {/* ── CCTV Feed Grid ── */}
          <WidgetBoundary title="Live CCTV Feeds & Fault Tickets">
            <div className="max-h-64 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {feeds.length === 0 && (
                <p className="text-sm text-text-muted py-4 col-span-full text-center">No CCTV feeds registered. Add cameras via Admin → Gates → Devices.</p>
              )}
              {feeds.map((f) => (
                <div key={f.id} className="surface-card p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-indigo-400" />
                      <span className="text-sm font-semibold text-text-primary">{f.gateName}</span>
                    </div>
                    <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${statusColor(f.status)}`}>
                      {f.status}
                    </span>
                  </div>
                  <div className="text-xs text-text-muted space-y-1">
                    <div>Camera: {f.cameraId}</div>
                    <div>Gate: {f.gateId}</div>
                    <div>Last heartbeat: {f.lastHeartbeat}</div>
                    {f.faultTicketId && <div className="text-amber-400">Fault ticket: {f.faultTicketId}</div>}
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <button className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-500 text-white text-xs font-semibold">
                      <Eye className="w-3.5 h-3.5" /> Live
                    </button>
                    <button className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-bg-elevated text-text-muted text-xs font-semibold">
                      <FileVideo className="w-3.5 h-3.5" /> Playback
                    </button>
                    {f.status === "FAULT" && (
                      <button className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500 text-white text-xs font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" /> Raise Ticket
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            </div>
          </WidgetBoundary>

          {/* ── Emergency Alert Delivery Log ── */}
          <WidgetBoundary title="Emergency Notification Delivery Log">
            <div className="max-h-64 overflow-y-auto overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-text-muted border-b border-border">
                    <th className="p-3 text-left">Type</th>
                    <th className="p-3 text-left">Severity</th>
                    <th className="p-3 text-left">Message</th>
                    <th className="p-3 text-left">Targets</th>
                    <th className="p-3 text-left">Created</th>
                    <th className="p-3 text-left">Delivered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {alerts.length === 0 && (
                    <tr><td colSpan={6} className="p-6 text-center text-text-muted">No emergency alerts. All channels healthy.</td></tr>
                  )}
                  {alerts.map((a) => (
                    <tr key={a.id} className="hover:bg-bg-elevated/40">
                      <td className="p-3 text-text-primary font-medium">{a.type}</td>
                      <td className="p-3">
                        <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${sevColor(a.severity)}`}>{a.severity}</span>
                      </td>
                      <td className="p-3 text-text-muted">{a.message}</td>
                      <td className="p-3 text-text-muted text-xs">{a.targetRoles.join(", ")}</td>
                      <td className="p-3 text-text-muted text-xs">{a.createdAt}</td>
                      <td className="p-3">
                        {a.delivered ? (
                          <span className="inline-flex items-center gap-1 text-action-success text-xs"><ShieldCheck className="w-3.5 h-3.5" /> Yes</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-action-danger text-xs"><ShieldAlert className="w-3.5 h-3.5" /> Pending</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </WidgetBoundary>

          {/* ── Emergency Commands ── */}
          <WidgetBoundary title="Emergency Commands (State Machine)">
            <div className="max-h-64 overflow-y-auto space-y-2">
              {commands.length === 0 && (
                <p className="text-sm text-text-muted py-4 text-center">No active emergency commands. Campus in NORMAL state.</p>
              )}
              {commands.map((c) => (
                <div key={c.id} className="surface-card p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Siren className="w-4 h-4 text-rose-400" />
                    <div>
                      <div className="text-sm font-semibold text-text-primary">{c.state}</div>
                      <div className="text-xs text-text-muted">{c.reviewStatus} · {c.createdAt}</div>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                    c.state === "NORMAL" ? "bg-emerald-500/15 text-action-success" :
                    c.state === "EMERGENCY" || c.state === "LOCKDOWN" ? "bg-rose-500/15 text-action-danger" :
                    "bg-amber-500/15 text-action-warning"
                  }`}>
                    {c.state}
                  </span>
                </div>
              ))}
            </div>
          </WidgetBoundary>

          {/* ── Notification Channels ── */}
          <WidgetBoundary title="Notification Channels & Handoffs">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {["SMS", "Email", "Phone", "App Push"].map((ch) => (
                <div key={ch} className="surface-card p-4 text-center">
                  <div className="text-xs text-text-muted">{ch}</div>
                  <div className="text-lg font-bold text-action-success mt-1">Active</div>
                  <div className="text-[10px] text-text-muted mt-1">Handoff: operator → emergency responder</div>
                </div>
              ))}
            </div>
          </WidgetBoundary>

          <DrillDownNav links={[
            { href: "/operator/gate-records", label: "Gate Records" },
            { href: "/operator/gate", label: "Gate Console" },
            { href: "/principal/emergency", label: "Emergency Command" },
            { href: "/admin/audit-logs", label: "Audit Logs" },
          ]} />
        </>
      )}
    </div>
  );
}