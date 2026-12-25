"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BellOff,
  Check,
  CheckCircle,
  Clock,
  Flag,
  Loader2,
  Lock,
  User,
} from "lucide-react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { PageLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { KVPairs, Timeline } from "@/components/shared/EntityInspector";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/admin/shared/ConfirmDialog";
import { getAuthHeaders } from "@/lib/utils";
import { fmtRelative } from "@/lib/formatters";
import type { Alert } from "@/lib/types";

interface AlertDetailPayload {
  alert: Alert;
  location?: { location_code?: string; name?: string } | null;
  subject?: { unique_id?: string; name?: string; role?: string } | null;
  assignee?: { id?: string; name?: string; role?: string } | null;
}

const STATUS_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  open: { bg: "bg-rose-500/10 border-rose-500/30", text: "text-action-danger", label: "Open" },
  acknowledged: { bg: "bg-amber-500/10 border-amber-500/30", text: "text-action-warning", label: "Acknowledged" },
  assigned: { bg: "bg-blue-500/10 border-blue-500/30", text: "text-action-primary", label: "Assigned" },
  investigating: { bg: "bg-blue-500/10 border-blue-500/30", text: "text-action-primary", label: "Investigating" },
  resolved: { bg: "bg-emerald-500/10 border-emerald-500/30", text: "text-action-success", label: "Resolved" },
  closed: { bg: "bg-bg-elevated border-border", text: "text-text-muted", label: "Closed" },
  dismissed: { bg: "bg-bg-elevated border-border", text: "text-text-muted", label: "Dismissed" },
};

const timeAgo = fmtRelative;

function AdminAlertDetailInner() {
  const params = useParams<{ id: string }>();
  const id = String(params?.id ?? "");
  const [payload, setPayload] = useState<AlertDetailPayload | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [dismissOpen, setDismissOpen] = useState(false);
  const [dismissReason, setDismissReason] = useState("");
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolutionNote, setResolutionNote] = useState("");
  const { addToast } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(`/api/admin/alerts/${encodeURIComponent(id)}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (res.status === 404 || json?.error?.code === "NOT_FOUND") {
        setNotFound(true);
      } else if (json?.success && json.data) {
        setPayload(json.data as AlertDetailPayload);
      } else {
        addToast({
          variant: "error",
          title: "Failed to load alert",
          message: (typeof json?.error === "string" ? json.error : json?.error?.message) || "Unknown error",
        });
      }
    } catch (err) {
      addToast({ variant: "error", title: "Failed to load alert", message: err instanceof Error ? err.message : "Network error" });
    } finally {
      setLoading(false);
    }
  }, [id, addToast]);

  useEffect(() => {
    load();
  }, [load]);

  const doAction = async (
    action: "acknowledge" | "escalate" | "dismiss" | "close",
    extra?: { userId?: string; note?: string },
  ) => {
    setBusy(action);
    try {
      const res = await fetch(`/api/admin/alerts/${encodeURIComponent(id)}/actions`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const json = await res.json().catch(() => null);
      if (json?.success) {
        const changed = json.data?.changed !== false;
        addToast({
          variant: "success",
          title: changed ? `${action[0].toUpperCase() + action.slice(1)} recorded` : "No state change",
          message: changed ? "The alert lifecycle was updated and the action was audit-logged." : "The alert was already in this state.",
        });
        await load();
      } else {
        addToast({
          variant: "error",
          title: `${action} failed`,
          message:
            (typeof json?.error === "string" ? json.error : json?.error?.message) ||
            "Failed to update alert state",
        });
      }
    } catch {
      addToast({ variant: "error", title: `${action} failed`, message: "Network error while updating the alert" });
    } finally {
      setBusy(null);
    }
  };

  const doResolve = async () => {
    setBusy("resolve");
    try {
      const res = await fetch("/api/admin/alerts", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ alertId: id, resolution: resolutionNote || undefined }),
      });
      const json = await res.json().catch(() => null);
      if (json?.success) {
        addToast({ variant: "success", title: "Alert resolved", message: "The alert was marked as resolved." });
        await load();
      } else {
        addToast({
          variant: "error",
          title: "Resolve failed",
          message: (typeof json?.error === "string" ? json.error : json?.error?.message) || "Failed to resolve alert",
        });
      }
    } catch {
      addToast({ variant: "error", title: "Resolve failed", message: "Network error while resolving the alert" });
    } finally {
      setBusy(null);
      setResolveOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <PageHeader title="Alert" subtitle="Loading alert detail…" />
        <div className="surface-card bg-bg-surface p-8 text-center text-sm text-text-muted">
          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-text-muted" />
          Loading alert…
        </div>
      </div>
    );
  }

  if (notFound || !payload) {
    return (
      <div className="space-y-4">
        <PageHeader title="Alert not found" subtitle="No alert exists at this identifier." />
        <EmptyState
          title="Alert not found"
          description="The alert may have been removed, or the link is stale."
        />
        <div className="flex justify-center">
          <Link
            href="/admin/alerts"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated"
          >
            <ArrowLeft className="size-3.5" /> Back to Alert Center
          </Link>
        </div>
      </div>
    );
  }

  const alert = payload.alert;
  const status = alert.status ?? (alert.resolved ? "resolved" : "open");
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.open;
  const isOpenish = ["open", "acknowledged", "assigned", "investigating"].includes(status);
  const isTerminal = status === "closed" || status === "dismissed";

  const timeline: Array<{ label: string; time?: string; detail?: string; tone: "danger" | "warn" | "ok" | "neutral" }> = [
    { label: "Alert raised", time: alert.timestamp ? new Date(alert.timestamp).toLocaleString("en-IN") : undefined, tone: "danger" },
    ...(alert.acknowledgedAt
      ? [{
          label: "Acknowledged",
          time: new Date(alert.acknowledgedAt).toLocaleString("en-IN"),
          detail: "First responder confirmed the alert",
          tone: "warn" as const,
        }]
      : []),
    ...(alert.assignedAt
      ? [
          {
            label: "Assigned",
            time: new Date(alert.assignedAt).toLocaleString("en-IN"),
            detail: payload.assignee ? `to ${payload.assignee.name ?? "assignee"}` : undefined,
            tone: "neutral" as const,
          },
        ]
      : []),
    ...(status === "investigating"
      ? [{ label: "Escalated to investigation", detail: `Escalation level ${alert.escalationLevel ?? 0}`, tone: "warn" as const }]
      : []),
    ...(alert.dismissedAt
      ? [
          {
            label: "Dismissed",
            time: new Date(alert.dismissedAt).toLocaleString("en-IN"),
            detail: alert.resolutionNote || "No reason recorded",
            tone: "neutral" as const,
          },
        ]
      : []),
    ...(alert.resolvedAt
      ? [
          {
            label: "Resolved",
            time: new Date(alert.resolvedAt).toLocaleString("en-IN"),
            detail: alert.resolutionNote || undefined,
            tone: "ok" as const,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <PageHeader
          title={alert.title}
          subtitle={`Alert ${alert.id.slice(0, 8)} · severity ${alert.severity}`}
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-xs font-semibold uppercase px-2.5 py-1 rounded-lg border ${style.bg} ${style.text}`}>
            {style.label}
          </span>
          {isOpenish && (
            <div className="flex flex-wrap gap-2">
              {(status === "open" || status === "assigned") && (
                <button
                  type="button"
                  onClick={() => doAction("acknowledge")}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-50"
                >
                  <Clock className="size-3.5" /> {busy === "acknowledge" ? "Acknowledging…" : "Acknowledge"}
                </button>
              )}
              <button
                type="button"
                onClick={() => doAction("escalate")}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-50"
              >
                <Flag className="size-3.5" /> {busy === "escalate" ? "Escalating…" : "Escalate"}
              </button>
              <button
                type="button"
                onClick={() => setDismissOpen(true)}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-muted hover:bg-bg-elevated disabled:opacity-50"
              >
                <BellOff className="size-3.5" /> Dismiss
              </button>
              {!alert.resolved && (
                <button
                  type="button"
                  onClick={() => setResolveOpen(true)}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Check className="size-3.5" /> {busy === "resolve" ? "Resolving…" : "Resolve"}
                </button>
              )}
            </div>
          )}
          {status === "resolved" && (
            <button
              type="button"
              onClick={() => doAction("close")}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-50"
            >
              <Lock className="size-3.5" /> {busy === "close" ? "Closing…" : "Close"}
            </button>
          )}
          {isTerminal && (
            <span className="text-xs text-text-muted inline-flex items-center gap-1">
              <CheckCircle className="size-3.5 text-action-success" /> Terminal state — no further transitions
            </span>
          )}
          <Link
            href="/admin/alerts"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-muted hover:bg-bg-elevated"
          >
            <ArrowLeft className="size-3.5" /> All alerts
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Overview */}
        <section className="surface-card bg-bg-surface p-4 sm:p-5 space-y-4" aria-label="Alert overview">
          <h2 className="text-xs font-bold uppercase tracking-widest text-text-muted">Overview</h2>
          <p className="text-sm text-text-secondary whitespace-pre-wrap">{alert.message}</p>
          <KVPairs
            items={[
              { label: "Severity", value: <span className="uppercase font-semibold">{alert.severity}</span> },
              {
                label: "Raised",
                value: alert.timestamp ? new Date(alert.timestamp).toLocaleString("en-IN") : "—",
              },
              {
                label: "Gate / Location",
                value: payload.location ? (
                  <Link href="/admin/gates" className="text-action-primary hover:underline">
                    {payload.location.name ?? payload.location.location_code ?? alert.gateId}
                  </Link>
                ) : alert.gateId ? (
                  <code className="font-mono text-xs">{alert.gateId}</code>
                ) : (
                  "—"
                ),
              },
              {
                label: "Affected person",
                value: payload.subject ? (
                  <Link
                    href={payload.subject.role === "student" ? `/admin/students/${payload.subject.unique_id}` : "/admin/users"}
                    className="text-action-primary hover:underline"
                  >
                    {payload.subject.name ?? alert.studentRoll}
                  </Link>
                ) : alert.studentRoll ? (
                  <code className="font-mono text-xs">{alert.studentRoll}</code>
                ) : (
                  "—"
                ),
              },
              {
                label: "Assignee",
                value: payload.assignee ? (
                  <span className="inline-flex items-center gap-1">
                    <User className="size-3.5 text-text-muted" />
                    {payload.assignee.name}
                  </span>
                ) : (
                  "Unassigned"
                ),
              },
              { label: "Escalation level", value: String(alert.escalationLevel ?? 0) },
            ]}
          />
        </section>

        {/* Timeline */}
        <section className="surface-card bg-bg-surface p-4 sm:p-5 space-y-4" aria-label="Alert timeline">
          <h2 className="text-xs font-bold uppercase tracking-widest text-text-muted">Lifecycle timeline</h2>
          <Timeline items={timeline} />
          {alert.resolutionNote && (
            <div className="rounded-lg bg-bg-elevated/60 p-3">
              <p className="text-xs font-semibold text-text-primary mb-1">Resolution note</p>
              <p className="text-xs text-text-muted whitespace-pre-wrap">{alert.resolutionNote}</p>
            </div>
          )}
          <Link
            href="/admin/audit-logs"
            className="inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:underline"
          >
            <AlertTriangle className="size-3.5" /> Full audit trail
          </Link>
        </section>
      </div>

      {/* Dismiss dialog */}
      <ConfirmDialog
        open={dismissOpen}
        onClose={() => { setDismissOpen(false); setDismissReason(""); }}
        title="Dismiss alert?"
        body={
          <div className="space-y-3">
            <p>
              Dismissing marks this alert <strong>dismissed</strong> (terminal). A reason is required and the
              decision is audit-logged. Use this only when the alert is a false positive or out of policy scope.
            </p>
            <textarea
              value={dismissReason}
              onChange={(e) => setDismissReason(e.target.value)}
              rows={3}
              placeholder="Reason for dismissal (required)"
              className="w-full rounded-lg border border-border bg-bg-base p-2.5 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
            />
          </div>
        }
        confirmText="Dismiss"
        onConfirm={() => {
          if (!dismissReason.trim()) return;
          setDismissOpen(false);
          void doAction("dismiss", { note: dismissReason.trim() });
        }}
        variant="danger"
      />

      {/* Resolve dialog */}
      <ConfirmDialog
        open={resolveOpen}
        onClose={() => setResolveOpen(false)}
        title="Resolve alert?"
        body={
          <div className="space-y-3">
            <p>
              Resolving records you as the resolver and writes an <code>ALERT_RESOLVED</code> audit entry.
            </p>
            <textarea
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              rows={3}
              placeholder="Resolution details (optional)"
              className="w-full rounded-lg border border-border bg-bg-base p-2.5 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
            />
          </div>
        }
        confirmText="Resolve"
        onConfirm={doResolve}
        variant="primary"
      />
    </div>
  );
}

export default function AdminAlertDetailPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <AdminAlertDetailInner />
      <DrillDownNav
        links={[
          { href: "/admin/alerts", label: "Alerts" },
          { href: "/admin/exceptions", label: "Exceptions" },
          { href: "/admin/audit-logs", label: "Audit Logs" },
        ]}
      />
    </Suspense>
  );
}
