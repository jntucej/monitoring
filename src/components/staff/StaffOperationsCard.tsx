"use client";

/**
 * StaffOperationsCard — Staff & Lab / Desk operations view.
 *
 * For non-teaching and technical staff the workbench collapses to two
 * execution-only lanes. STAFF has zero policy-editing power, and the
 * 5-group taxonomy lives in the catalog (staffCategories) — no category,
 * desk list, or rule is hardcoded here.
 *
 *   1. Technical & Lab — open lab batches, practical sessions, and
 *      equipment tickets pulled live from /api/staff/my-day. Each row links
 *      into the real task board; there is no fake "1-tap" form because the
 *      lab-swap / maintenance mutation endpoint does not exist yet (tracked
 *      in .agent/gap-filler/GAP_ANALYSIS.md).
 *
 *   2. Administrative / Desk — counter queues from /api/admin/staff/state
 *      grouped by the live ticket `category` each ticket actually carries.
 *      The queue is read/route-only; acting on a ticket happens in the
 *      request workflow, so rows link to /staff/requests rather than
 *      pretending a local form submits.
 *
 * Every value is live; empty / loading / error are explicit.
 */

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useCatalog } from "@/hooks/useCatalog";
import { useApiResource } from "@/hooks/useApiResource";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { WidgetLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/stores/authStore";
import {
  Wrench,
  ClipboardList,
  FlaskConical,
  ArrowRight,
  AlertTriangle,
  Loader2,
  CheckCircle2,
} from "lucide-react";

interface DeskTicketRow {
  id: string;
  ticketNumber: string | null;
  userName: string | null;
  category: string;
  priority: string;
  subject: string | null;
  status: string;
  createdAt: string;
}
interface StaffStateResp {
  success: boolean;
  data: {
    kpi: {
      openCounterQueue: number;
      verifiedToday: number;
      pendingSpotAdmission: number;
      slaWarnings: number;
      desk: string;
    };
    counterTickets: DeskTicketRow[];
  };
}
interface MyDayResp {
  success: boolean;
  data: {
    myDaySummary: { movementsToday: number; openRequestsCount: number; rosterOnShift: number };
    openRequests: Array<{
      id: string;
      ticket_number: string | null;
      workflow_type: string;
      status: string;
      current_stage: string | null;
    }>;
  };
}

function humanize(v: string): string {
  return v.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function StaffOpsInner() {
  const user = useAuthStore((s) => s.user);
  const { catalog } = useCatalog();

  // Catalogue-driven role lanes — no hardcoded desk or category lists.
  const labCategory = catalog?.staffCategories?.find((c) => c.key === "technical_lab");
  const deskCategory = catalog?.staffCategories?.find((c) => c.key === "admin_desk");
  const isLabRole = (labCategory?.roles ?? []).includes(user?.role ?? "");
  const isDeskRole = (deskCategory?.roles ?? []).includes(user?.role ?? "");

  const myDay = useApiResource<MyDayResp>("/api/staff/my-day", { ttlMs: 30_000 });
  // The counter-queue endpoint is scoped to the `staff` role; admins viewing
  // /staff/my-day get an explanatory note instead of a 403 noise.
  const canReadDeskQueue = isDeskRole && user?.role === "staff";
  const desk = useApiResource<StaffStateResp>(
    canReadDeskQueue ? "/api/admin/staff/state?desk=ALL" : null,
    { ttlMs: 30_000 },
  );

  const labSessions = useMemo(
    () =>
      (myDay.data?.data?.openRequests ?? []).filter((r) =>
        /lab|practical|equipment/i.test(r.workflow_type),
      ),
    [myDay.data],
  );

  const tickets = useMemo(() => desk.data?.data?.counterTickets ?? [], [desk.data]);
  const kpi = desk.data?.data?.kpi;

  // Group by the ticket's own live category — the DB is the taxonomy.
  const byCategory = useMemo(() => {
    const m = new Map<string, DeskTicketRow[]>();
    for (const t of tickets) {
      const list = m.get(t.category) ?? [];
      list.push(t);
      m.set(t.category, list);
    }
    return Array.from(m.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [tickets]);

  const error = myDay.error ?? desk.error;

  return (
    <WidgetBoundary title="Staff & Lab / Desk Operations">
      {!isLabRole && !isDeskRole ? (
        <EmptyState
          title="No operations lane"
          reason="restricted"
          description="Your role has no lab or desk operations lane in the catalog staff taxonomy."
        />
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-500/10 p-2.5 text-xs text-action-warning">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span className="min-w-0 truncate">Operations data unavailable: {error}</span>
            </div>
          )}

          {/* ── 1 · Technical & Lab lane ── */}
          {isLabRole && (
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                  <FlaskConical className="size-3.5" /> {labCategory?.label ?? "Technical & Lab"}
                </h3>
                <Link
                  href="/staff/assigned-tasks"
                  className="inline-flex items-center gap-1 text-[11px] text-action-primary hover:underline"
                >
                  Task board <ArrowRight className="size-3" />
                </Link>
              </div>
              {myDay.loading && !myDay.data ? (
                <p className="flex items-center gap-2 py-3 text-xs text-text-muted">
                  <Loader2 className="size-3.5 animate-spin" /> Loading lab batches…
                </p>
              ) : labSessions.length === 0 ? (
                <div className="rounded-lg border border-border bg-bg-surface px-3 py-2.5 text-xs text-text-muted">
                  No open lab batches, practical sessions, or equipment tickets.
                  <span className="ml-1">
                    Need a swap or maintenance job?{" "}
                    <Link href="/staff/requests" className="text-action-primary hover:underline">
                      Raise a request
                    </Link>
                    .
                  </span>
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {labSessions.map((s) => (
                    <li
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg-surface px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-text-primary">
                            {humanize(s.workflow_type)}
                          </span>
                          <Badge
                            variant={s.status === "OPEN" || s.status === "open" ? "dayout" : "success"}
                            className="text-[10px]"
                          >
                            {s.status}
                          </Badge>
                          {s.current_stage && (
                            <span className="text-text-muted">· {humanize(s.current_stage)}</span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-text-muted">
                          {s.ticket_number ? `Ticket ${s.ticket_number}` : "Internal request"}
                        </div>
                      </div>
                      <Link
                        href="/staff/assigned-tasks"
                        className="inline-flex items-center gap-1 text-[11px] text-action-primary hover:underline"
                      >
                        <Wrench className="size-3" /> Open
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* ── 2 · Administrative / Desk lane ── */}
          {isDeskRole && (
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                  <ClipboardList className="size-3.5" />{" "}
                  {deskCategory?.label ?? "Administrative, Office & Counter"}
                </h3>
                <Link
                  href="/staff/requests"
                  className="inline-flex items-center gap-1 text-[11px] text-action-primary hover:underline"
                >
                  Request queue <ArrowRight className="size-3" />
                </Link>
              </div>

              {kpi && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { label: "Open queue", value: kpi.openCounterQueue, tone: "text-action-warning" },
                    { label: "Verified today", value: kpi.verifiedToday, tone: "text-action-success" },
                    { label: "Spot admission", value: kpi.pendingSpotAdmission, tone: "text-text-primary" },
                    { label: "SLA warnings", value: kpi.slaWarnings, tone: "text-action-danger" },
                  ].map((k) => (
                    <div key={k.label} className="rounded-lg border border-border bg-bg-surface px-2.5 py-2">
                      <p className="text-[10px] uppercase tracking-wide text-text-muted">{k.label}</p>
                      <p className={`mt-0.5 text-lg font-bold tabular-nums ${k.tone}`}>{k.value}</p>
                    </div>
                  ))}
                </div>
              )}

              {!canReadDeskQueue ? (
                <div className="rounded-lg border border-border bg-bg-surface px-3 py-2.5 text-xs text-text-muted">
                  Counter queues are scoped to counter staff. Administrators manage
                  them from <Link href="/admin/staff" className="text-action-primary hover:underline">Staff administration</Link>.
                </div>
              ) : desk.loading && !desk.data ? (
                <p className="flex items-center gap-2 py-3 text-xs text-text-muted">
                  <Loader2 className="size-3.5 animate-spin" /> Loading counter queues…
                </p>
              ) : tickets.length === 0 ? (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-bg-surface px-3 py-2.5 text-xs text-text-muted">
                  <CheckCircle2 className="size-3.5 text-action-success" /> Counter queue is clear across all desks.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {byCategory.map(([category, rows]) => (
                    <div key={category} className="rounded-lg border border-border bg-bg-surface p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-text-secondary">
                          {humanize(category)}
                        </span>
                        <Badge variant="dayout" className="text-[10px]">
                          {rows.length} open
                        </Badge>
                      </div>
                      <ul className="mt-1.5 space-y-1">
                        {rows.map((t) => (
                          <li
                            key={t.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded bg-bg-elevated/40 px-2 py-1.5 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-text-primary">
                                {t.userName ?? "—"}
                              </span>
                              <span className="text-text-muted"> · {t.subject ?? humanize(t.category)}</span>
                              <div className="text-[10px] text-text-muted">
                                {t.ticketNumber ? `#${t.ticketNumber}` : "no ticket no."} ·{" "}
                                {t.priority} priority · {t.status}
                              </div>
                            </div>
                            <Link
                              href="/staff/requests"
                              className="inline-flex items-center gap-1 text-[11px] text-action-primary hover:underline"
                            >
                              Process <ArrowRight className="size-3" />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </WidgetBoundary>
  );
}

export function StaffOperationsCard() {
  return (
    <Suspense fallback={<WidgetLoading />}>
      <StaffOpsInner />
    </Suspense>
  );
}

export default StaffOperationsCard;
