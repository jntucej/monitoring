"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import {
  Shield, ShieldAlert, ShieldCheck,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";

// Security posts come from GET /api/security/posts (operator-scoped).
interface SecurityPost {
  id: string;
  code: string;
  name: string;
  kind: string;
  capabilities: string[];
  min_guards: number;
  max_guards: number;
  location_name: string | null;
  location_code: string | null;
  gate_id: string | null;
}

// Open emergency alerts come from GET /api/emergency/alerts.
interface EmergencyAlert {
  id: string;
  studentId: string | null;
  name: string | null;
  uniqueId: string | null;
  alertType: string | null;
  location: string | null;
  message: string | null;
  acknowledgedBy: string | null;
  createdAt: string;
}

export default function CctvEmergencyPage() {
  const user = useAuthStore((s) => s.user);
  const [posts, setPosts] = useState<SecurityPost[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Operator-scoped security presence: live posts (security/posts is
      // open to operators) + open emergency alerts (authorities-only; a plain
      // operator gets 403 and we fall through to an empty list, which the UI
      // already treats as "no active alerts").
      const [postsRes, alertsRes] = await Promise.all([
        fetch("/api/security/posts", { headers: getAuthHeaders() }).catch(() => null),
        fetch("/api/emergency/alerts", { headers: getAuthHeaders() }).catch(() => null),
      ]);
      if (postsRes?.ok) {
        const j = await postsRes.json().catch(() => ({ data: { posts: [] } }));
        setPosts(Array.isArray(j?.data?.posts) ? j.data.posts : []);
      }
      if (alertsRes?.ok) {
        const j = await alertsRes.json().catch(() => ({ data: { alerts: [] } }));
        setAlerts(Array.isArray(j?.data?.alerts) ? j.data.alerts : []);
      }
    } catch (e) {
      console.error("cctv-emergency load", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const postKindColor = (kind: string) => {
    if (kind === "gate" || kind === "main_gate") return "bg-emerald-500/15 text-action-success";
    if (kind === "camera" || kind === "cctv") return "bg-indigo-500/15 text-indigo-400";
    if (kind === "patrol") return "bg-amber-500/15 text-action-warning";
    return "bg-bg-elevated/20 text-text-muted";
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 py-4 md:py-6">
      <PageHeader title="CCTV & Emergency Notification Handoffs" subtitle="Live feeds, fault tickets, evidence storage, and emergency alert delivery" onRefresh={load} />

      <ContextSituationBar
        roleLabel="Gate Operator / Security"
        purpose="Monitor live CCTV feeds, raise fault tickets, review evidence clips, and track emergency alert delivery."
        why="Clean operational handoffs between CCTV control room, maintenance engineers, and emergency responders — no siloed logs."
        contextLabel="Security & Emergency"
        statusSummary={`${posts.length} posts · ${alerts.length} open alerts`}
        primaryAction={{ label: "Gate Records", href: "/operator/gate-records" }}
        secondaryAction={{ label: "Emergency", href: "/operator/exceptions" }}
      />

      {loading ? (
        <div className="space-y-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div>
      ) : (
        <>
          {/* ── Security Posts (live operator-scoped coverage) ── */}
          <WidgetBoundary title="Security Posts on Duty">
            <div className="max-h-64 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {posts.length === 0 && (
                <p className="text-sm text-text-muted py-4 col-span-full text-center">No security posts registered. Posts are configured by the campus security administrator.</p>
              )}
              {posts.map((p) => (
                <div key={p.id} className="surface-card p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-indigo-400" />
                      <span className="text-sm font-semibold text-text-primary">{p.name}</span>
                    </div>
                    <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${postKindColor(p.kind)}`}>
                      {p.kind}
                    </span>
                  </div>
                  <div className="text-xs text-text-muted space-y-1">
                    <div>Code: {p.code}</div>
                    <div>Location: {p.location_name ?? p.location_code ?? "—"}</div>
                    <div>Coverage: {p.min_guards}–{p.max_guards} guards</div>
                  </div>
                </div>
              ))}
            </div>
            </div>
          </WidgetBoundary>

          {/* ── Open emergency alerts (authorities-scoped) ── */}
          <WidgetBoundary title="Open Emergency Alerts">
            <div className="max-h-64 overflow-y-auto overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-text-muted border-b border-border">
                    <th className="p-3 text-left">Student</th>
                    <th className="p-3 text-left">Alert</th>
                    <th className="p-3 text-left">Location</th>
                    <th className="p-3 text-left">Message</th>
                    <th className="p-3 text-left">Created</th>
                    <th className="p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {alerts.length === 0 && (
                    <tr><td colSpan={6} className="p-6 text-center text-text-muted">No open emergency alerts. A plain operator can view live posts; open alerts appear here when you hold authority clearance.</td></tr>
                  )}
                  {alerts.map((a) => (
                    <tr key={a.id} className="hover:bg-bg-elevated/40">
                      <td className="p-3 text-text-primary font-medium">{a.name ?? a.uniqueId ?? "—"}</td>
                      <td className="p-3">
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/15 text-action-danger">{a.alertType ?? "ALERT"}</span>
                      </td>
                      <td className="p-3 text-text-muted">{a.location ?? "—"}</td>
                      <td className="p-3 text-text-muted text-xs">{a.message ?? "—"}</td>
                      <td className="p-3 text-text-muted text-xs">{new Date(a.createdAt).toLocaleString()}</td>
                      <td className="p-3">
                        {a.acknowledgedBy ? (
                          <span className="inline-flex items-center gap-1 text-action-success text-xs"><ShieldCheck className="w-3.5 h-3.5" /> Acked</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-action-danger text-xs"><ShieldAlert className="w-3.5 h-3.5" /> Open</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </WidgetBoundary>

          <DrillDownNav links={[
            { href: "/operator/gate-records", label: "Gate Records" },
            { href: "/operator/gate", label: "Gate Console" },
            { href: "/operator/exceptions", label: "Exceptions" },
            
          ]} />
        </>
      )}
    </div>
  );
}