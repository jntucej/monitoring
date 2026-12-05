"use client";

/**
 * /alerts/[id] — one alert/incident in full.
 *
 * The alert consoles (admin, supervisor, principal, HOD incident feed) are
 * dense lists of many incidents. This page is the "specific event" surface
 * they drill into: severity, the full message, when it fired, the gate or
 * student it is about, and whether it has been resolved — with the resolve
 * action for roles that can take it.
 */
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  DoorOpen,
  Loader2,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { GuardedPage } from "@/components/shared/GuardedPage";
import { AppLoadingScreen } from "@/components/shared/AppLoadingScreen";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";

interface AlertDetail {
  id: string;
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  message: string;
  gateId?: string;
  studentRoll?: string;
  timestamp: string;
  resolved: boolean;
}

const SEVERITY_TONE: Record<
  AlertDetail["severity"],
  { label: string; className: string; icon: string }
> = {
  critical: { label: "Critical", className: "bg-rose-500/15 text-rose-400", icon: "🚨" },
  high: { label: "High", className: "bg-orange-500/15 text-orange-400", icon: "⚠️" },
  medium: { label: "Medium", className: "bg-amber-500/15 text-amber-400", icon: "•" },
  low: { label: "Low", className: "bg-sky-500/15 text-sky-400", icon: "•" },
};

function fmt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function homeFor(role: string | undefined): { label: string; href: string } {
  switch (role) {
    case "admin":
      return { label: "Alert console", href: "/admin/alerts" };
    case "sysadmin":
      return { label: "Alert console", href: "/admin/alerts" };
    case "supervisor":
      return { label: "Incidents", href: "/supervisor" };
    case "principal":
    case "vice_principal":
      return { label: "Incidents", href: "/principal" };
    case "hod":
      return { label: "Department pulse", href: "/hod/os" };
    default:
      return { label: "Home", href: "/" };
  }
}

function AlertDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const alertId = decodeURIComponent(String(params?.id ?? ""));

  const [alert, setAlert] = useState<AlertDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!alertId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/alerts/${encodeURIComponent(alertId)}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(
          (json?.error as { message?: string } | undefined)?.message ??
            `Could not load this alert (${res.status})`,
        );
      }
      setAlert(json.data as AlertDetail);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this alert");
    } finally {
      setLoading(false);
    }
  }, [alertId]);

  useEffect(() => {
    void load();
  }, [load]);

  const canResolve =
    !!user &&
    ["admin", "sysadmin", "principal"].includes(user.role) &&
    !!alert &&
    !alert.resolved;

  async function resolve() {
    if (!alert || resolving) return;
    setResolving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/alerts", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ alertId: alert.id }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(
          (typeof json?.error === "string" ? json.error : json?.error?.message) ||
            "Failed to resolve alert",
        );
      }
      setAlert((a) => (a ? { ...a, resolved: true } : a));
      setNotice("Alert marked as resolved.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Failed to resolve alert");
    } finally {
      setResolving(false);
    }
  }

  const home = homeFor(user?.role);
  const tone = alert ? SEVERITY_TONE[alert.severity] ?? SEVERITY_TONE.medium : SEVERITY_TONE.medium;

  return (
    <GuardedPage
      allowedRoles={[
        "admin",
        "sysadmin",
        "supervisor",
        "principal",
        "vice_principal",
        "dean",
        "hod",
      ]}
    >
      <div className="mx-auto max-w-4xl space-y-4 px-4 pb-10 pt-4 sm:px-6">
        <ContextSituationBar
          roleLabel="Alert Detail"
          purpose="Inspect one incident in full and decide whether it needs action."
          why="Dense alert lists hide context; opening the incident shows the full message, scope, and resolution state."
          contextLabel="Incident"
          statusTone={
            alert
              ? alert.resolved
                ? "ok"
                : alert.severity === "critical"
                  ? "critical"
                  : "warn"
              : "info"
          }
          statusPill={alert ? (alert.resolved ? "Resolved" : "Active") : "Loading"}
          statusSummary={
            alert ? `${tone.label} · ${alert.title}` : "Loading incident…"
          }
          primaryAction={{ label: home.label, href: home.href }}
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back
          </button>
          <Link
            href={home.href}
            className="text-xs font-semibold text-action-primary hover:underline"
          >
            {home.label}
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-surface p-6 text-sm text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
            Loading incident…
          </div>
        ) : error || !alert ? (
          <div className="rounded-xl border border-border bg-bg-surface p-6">
            <p className="text-sm font-semibold text-action-danger">
              {error ?? "Alert not found"}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              It may have been resolved and archived, or it is outside your visibility.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <header
              className={`rounded-xl border p-5 ${
                alert.resolved
                  ? "border-border bg-bg-surface"
                  : alert.severity === "critical"
                    ? "border-rose-500/40 bg-rose-500/5"
                    : "border-amber-500/30 bg-amber-500/5"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${tone.className}`}
                >
                  <ShieldAlert className="h-3 w-3" aria-hidden /> {tone.label}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    alert.resolved
                      ? "bg-emerald-500/15 text-action-success"
                      : "bg-[var(--bg-raised)] text-text-muted"
                  }`}
                >
                  {alert.resolved ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" aria-hidden /> Resolved
                    </>
                  ) : (
                    "Active"
                  )}
                </span>
              </div>
              <h1 className="mt-2 text-xl font-bold text-text-primary sm:text-2xl">
                {alert.title}
              </h1>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-text-secondary">
                {alert.message || "No further details were recorded for this alert."}
              </p>
            </header>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden /> Raised at
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {fmt(alert.timestamp)}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Status
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {alert.resolved ? "Resolved" : "Open — awaiting action"}
                </p>
              </div>
              {alert.gateId && (
                <div className="rounded-xl border border-border bg-bg-surface p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                    <DoorOpen className="h-3.5 w-3.5" aria-hidden /> Gate
                  </div>
                  <Link
                    href={`/admin/gates/${encodeURIComponent(alert.gateId)}`}
                    className="mt-1 inline-block text-sm font-medium text-action-primary hover:underline"
                  >
                    Open gate detail
                  </Link>
                </div>
              )}
              {alert.studentRoll && (
                <div className="rounded-xl border border-border bg-bg-surface p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                    <UserRound className="h-3.5 w-3.5" aria-hidden /> Student
                  </div>
                  <p className="mt-1 text-sm font-medium text-text-primary">
                    {alert.studentRoll}
                  </p>
                </div>
              )}
            </div>

            {!alert.resolved && (
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                      Resolution
                    </p>
                    <p className="mt-1 text-sm text-text-secondary">
                      {canResolve
                        ? "Confirm the incident is handled, then mark it resolved."
                        : "This alert can be resolved by an admin, sysadmin, or the principal."}
                    </p>
                  </div>
                  {canResolve && (
                    <button
                      type="button"
                      onClick={() => void resolve()}
                      disabled={resolving}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-action-success hover:bg-emerald-500/30 disabled:opacity-60"
                    >
                      {resolving ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
                          Resolving…
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" aria-hidden /> Mark resolved
                        </>
                      )}
                    </button>
                  )}
                </div>
                {notice && (
                  <p className="mt-2 text-xs text-text-secondary" role="status">
                    {notice}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </GuardedPage>
  );
}

export default function AlertDetailPage() {
  return (
    <Suspense fallback={<AppLoadingScreen />}>
      <AlertDetailInner />
    </Suspense>
  );
}
