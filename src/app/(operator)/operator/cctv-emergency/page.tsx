"use client";

import { useCallback, useEffect, useState } from "react";
import { Shield, ShieldAlert, ShieldCheck } from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import {
  OPERATOR_PAGE_CLASS,
  OPERATOR_TABLE_WRAPPER,
  OPERATOR_TD_CLASS,
  OPERATOR_TH_CLASS,
  OperatorAlert,
  OperatorCard,
  OperatorInlineLoading,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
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
  location_id: string | null;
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

function postKindTone(kind: string): string {
  if (kind === "gate" || kind === "main_gate") {
    return "border-action-success/25 bg-action-success/10 text-action-success";
  }
  if (kind === "camera" || kind === "cctv") {
    return "border-action-info/25 bg-action-info/10 text-action-info";
  }
  if (kind === "patrol") {
    return "border-action-warning/25 bg-action-warning/10 text-action-warning";
  }
  return "border-border bg-bg-elevated text-text-muted";
}

export default function CctvEmergencyPage() {
  const user = useAuthStore((s) => s.user);
  const [posts, setPosts] = useState<SecurityPost[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Operator-scoped security presence: live posts (security/posts is
      // open to operators) + open emergency alerts (authorities-only; a plain
      // operator gets 403 and we fall through to an empty list, which the UI
      // already treats as "no active alerts").
      const [postsRes, alertsRes] = await Promise.all([
        fetch("/api/security/posts", { headers: getAuthHeaders() }).catch(() => null),
        fetch("/api/emergency/alerts", { headers: getAuthHeaders() }).catch(() => null),
      ]);
      if (!postsRes?.ok) {
        throw new Error(
          postsRes ? `Could not load security posts (HTTP ${postsRes.status}).` : "Network error loading security posts."
        );
      }
      const j = await postsRes.json().catch(() => ({ data: { posts: [] } }));
      setPosts(Array.isArray(j?.data?.posts) ? j.data.posts : []);
      if (alertsRes?.ok) {
        const ja = await alertsRes.json().catch(() => ({ data: { alerts: [] } }));
        setAlerts(Array.isArray(ja?.data?.alerts) ? ja.data.alerts : []);
      } else {
        setAlerts([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load security posts.");
      setPosts([]);
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="CCTV & Emergency Handoffs"
        subtitle="Security posts on duty and open emergency alerts"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
        onRefresh={() => void load()}
        refreshing={loading}
      />

      <ContextSituationBar
        roleLabel="Gate Operator / Security"
        purpose="Monitor live CCTV feeds, raise fault tickets, review evidence clips, and track emergency alert delivery."
        why="Clean operational handoffs between CCTV control room, maintenance engineers, and emergency responders — no siloed logs."
        contextLabel="Security & Emergency"
        statusSummary={`${posts.length} posts · ${alerts.length} open alerts`}
        primaryAction={{ label: "Gate Records", href: "/operator/gate-records" }}
        secondaryAction={{ label: "Emergency", href: "/operator/exceptions" }}
      />

      {error && (
        <OperatorAlert
          tone="warning"
          action={
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex min-h-9 items-center justify-center rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-elevated"
            >
              Retry
            </button>
          }
        >
          {error}
        </OperatorAlert>
      )}

      {loading ? (
        <OperatorCard>
          <OperatorInlineLoading label="Loading security posts and alerts…" />
        </OperatorCard>
      ) : (
        <>
          {/* ── Security Posts (live operator-scoped coverage) ── */}
          <OperatorCard
            title="Security posts on duty"
            description="Posts configured by the campus security administrator"
            icon={Shield}
            flush
          >
            {posts.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm text-text-muted">
                  No security posts registered. Posts are configured by the campus security
                  administrator.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
                {posts.map((p) => (
                  <div
                    key={p.id}
                    className="min-w-0 space-y-2 rounded-xl border border-border bg-bg-elevated p-4"
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Shield
                          className="size-4 shrink-0 text-action-info"
                          aria-hidden="true"
                        />
                        <span className="truncate text-sm font-semibold text-text-primary">
                          {p.name}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${postKindTone(
                          p.kind
                        )}`}
                      >
                        {p.kind}
                      </span>
                    </div>
                    <dl className="space-y-1 text-xs text-text-muted">
                      <div className="flex gap-1.5">
                        <dt>Code:</dt>
                        <dd className="font-mono text-text-secondary">{p.code}</dd>
                      </div>
                      <div className="flex gap-1.5">
                        <dt>Location:</dt>
                        <dd className="min-w-0 break-words text-text-secondary">
                          {p.location_name ?? p.location_code ?? "—"}
                        </dd>
                      </div>
                      <div className="flex gap-1.5">
                        <dt>Coverage:</dt>
                        <dd className="text-text-secondary">
                          {p.min_guards}–{p.max_guards} guards
                        </dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            )}
          </OperatorCard>

          {/* ── Open emergency alerts (authorities-scoped) ── */}
          <OperatorCard
            title="Open emergency alerts"
            description="Visible when you hold authority clearance"
            icon={ShieldAlert}
            flush
          >
            {alerts.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm text-text-muted">
                  No open emergency alerts. A plain operator can view live posts; open alerts
                  appear here when you hold authority clearance.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile: stacked alert cards */}
                <ul className="divide-y divide-border sm:hidden">
                  {alerts.map((a) => (
                    <li key={a.id} className="min-w-0 space-y-1.5 px-4 py-3">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-text-primary">
                          {a.name ?? a.uniqueId ?? "—"}
                        </p>
                        <span className="shrink-0 rounded-full border border-action-danger/25 bg-action-danger/10 px-2 py-0.5 text-[10px] font-bold uppercase text-action-danger">
                          {a.alertType ?? "ALERT"}
                        </span>
                      </div>
                      <p className="break-words text-xs text-text-muted">
                        {a.location ?? "—"} · {new Date(a.createdAt).toLocaleString()}
                      </p>
                      {a.message && (
                        <p className="break-words text-xs text-text-secondary">{a.message}</p>
                      )}
                      <div>
                        {a.acknowledgedBy ? (
                          <span className="inline-flex items-center gap-1 text-xs text-action-success">
                            <ShieldCheck className="size-3.5" aria-hidden="true" /> Acked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-action-danger">
                            <ShieldAlert className="size-3.5" aria-hidden="true" /> Open
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Desktop: table */}
                <div className={`hidden sm:block ${OPERATOR_TABLE_WRAPPER} rounded-none border-0`}>
                  <table className="w-full min-w-[720px] text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className={OPERATOR_TH_CLASS}>Student</th>
                        <th className={OPERATOR_TH_CLASS}>Alert</th>
                        <th className={OPERATOR_TH_CLASS}>Location</th>
                        <th className={OPERATOR_TH_CLASS}>Message</th>
                        <th className={OPERATOR_TH_CLASS}>Created</th>
                        <th className={OPERATOR_TH_CLASS}>Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {alerts.map((a) => (
                        <tr key={a.id} className="transition-colors hover:bg-bg-elevated">
                          <td className={`${OPERATOR_TD_CLASS} font-medium`}>
                            {a.name ?? a.uniqueId ?? "—"}
                          </td>
                          <td className={OPERATOR_TD_CLASS}>
                            <span className="rounded-full border border-action-danger/25 bg-action-danger/10 px-2 py-0.5 text-[10px] font-bold uppercase text-action-danger">
                              {a.alertType ?? "ALERT"}
                            </span>
                          </td>
                          <td className={`${OPERATOR_TD_CLASS} text-text-muted`}>
                            {a.location ?? "—"}
                          </td>
                          <td className={`${OPERATOR_TD_CLASS} max-w-[260px] text-xs text-text-muted`}>
                            {a.message ?? "—"}
                          </td>
                          <td className={`${OPERATOR_TD_CLASS} whitespace-nowrap text-xs text-text-muted`}>
                            {new Date(a.createdAt).toLocaleString()}
                          </td>
                          <td className={OPERATOR_TD_CLASS}>
                            {a.acknowledgedBy ? (
                              <span className="inline-flex items-center gap-1 text-xs text-action-success">
                                <ShieldCheck className="size-3.5" aria-hidden="true" /> Acked
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-action-danger">
                                <ShieldAlert className="size-3.5" aria-hidden="true" /> Open
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </OperatorCard>
        </>
      )}

      <DrillDownNav
        links={[
          { href: "/operator/gate-records", label: "Gate Records" },
          { href: "/operator", label: "Gate Desk" },
          { href: "/operator/exceptions", label: "Exceptions" },
        ]}
      />
    </div>
  );
}
