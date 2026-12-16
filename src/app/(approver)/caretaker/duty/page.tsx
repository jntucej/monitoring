"use client";

import { Suspense, useMemo, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading, TableSkeleton } from "@/components/shared/LoadingStates";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import {
  CalendarClock,
  Clock,
  ShieldCheck,
  Building2,
  AlertTriangle,
  Check,
  X,
} from "lucide-react";

/* ── types ─────────────────────────────────────────────────────────────── */

interface RecurringShift {
  id: string;
  user_id: string;
  building_code: string;
  weekday: number;
  shift_type: string;
  start_time: string;
  end_time: string;
  enabled: boolean;
  notes: string | null;
}

interface DutyInstance {
  id: string;
  building_code: string;
  shift_date: string;
  shift_type: string;
  starts_at: string;
  ends_at: string;
  status: string;
  duty_hours: string | number;
  swapped_from: string | null;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
}

interface Stats {
  hours_by_caretaker: Array<{ user_name: string; total_hours: string | number }>;
  coverage_gaps: Array<{ building_code: string; shift_date: string }>;
  total_hours: number;
}

interface DutyResponse {
  building_scope: string | null;
  recurring: RecurringShift[];
  instances: DutyInstance[];
  stats: Stats | null;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
function addDaysISO(base: string, days: number) {
  const d = new Date(base + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function startOfMonthISO() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}
function fmtTime(t: string) {
  return t ? t.slice(0, 5) : "";
}
function fmtHours(h: string | number) {
  const n = typeof h === "number" ? h : Number(h) || 0;
  return `${n.toFixed(1)}h`;
}

function isOnDutyNow(inst: DutyInstance): boolean {
  const now = new Date();
  const start = new Date(inst.starts_at);
  const end = new Date(inst.ends_at);
  return now >= start && now <= end && (inst.status === "scheduled" || inst.status === "in_progress");
}

/* ── main page ─────────────────────────────────────────────────────────── */

function CaretakerDutyInner() {
  const { addToast } = useToast();
  const today = todayISO();

  // Today's shifts + next 14 days + month stats in one scoped fetch.
  const { data, loading, error, refresh } = useApiResource<DutyResponse>(
    `/api/duty-schedule?from=${today}&to=${addDaysISO(today, 14)}`,
    { enabled: true },
  );

  const recurring = data?.recurring ?? [];
  const instances = data?.instances ?? [];
  const stats = data?.stats ?? null;

  const todayShifts = useMemo(() => instances.filter((i) => i.shift_date === today), [instances, today]);
  const onDutyNow = useMemo(() => todayShifts.filter((i) => isOnDutyNow(i)), [todayShifts]);

  // My own recurring weekday pattern (this caretaker = caller; API already scoped).
  const myWeekPattern = useMemo(() => {
    const byDay = new Map<number, RecurringShift[]>();
    for (const s of recurring) {
      if (!s.enabled) continue;
      byDay.set(s.weekday, [...(byDay.get(s.weekday) ?? []), s]);
    }
    return byDay;
  }, [recurring]);

  async function setStatus(id: string, status: "completed" | "missed") {
    const res = await fetch("/api/duty-schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "complete", instance_id: id, status }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
      addToast({ message: json.error?.message ?? "Could not update", variant: "error" });
      return;
    }
    addToast({ message: `Marked ${status}`, variant: "success" });
    invalidateApiCache("/api/duty-schedule");
    refresh();
  }

  async function checkInOut(id: string, kind: "checkin" | "checkout") {
    const res = await fetch("/api/duty-schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, instance_id: id }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
      addToast({ message: json.error?.message ?? `Could not ${kind}`, variant: "error" });
      return;
    }
    addToast({ message: kind === "checkin" ? "Checked in" : "Checked out", variant: "success" });
    invalidateApiCache("/api/duty-schedule");
    refresh();
  }

  return (
    <WidgetBoundary title="My Duty">
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 min-w-0">
        <ContextSituationBar
          roleLabel="Caretaker"
          purpose="Your duty schedule for your hostel — today's shift, upcoming weeks, and your hours on duty."
          why="Read-only schedule set by admin. You can only mark your own shifts completed or missed."
          contextLabel="Hostel Duty"
          statusSummary={`${todayShifts.length} shift${todayShifts.length === 1 ? "" : "s"} today · ${onDutyNow.length} on duty now`}
          severity="info"
        />

        {error && (
          <div className="surface-card p-3 text-xs text-action-danger bg-rose-500/10 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={refresh} className="font-medium hover:underline">Retry</button>
          </div>
        )}

        {loading && !data && <TableSkeleton rows={3} />}

        {data && !loading && (
          <>
            {/* on-duty-now banner */}
            {onDutyNow.length > 0 ? (
              <div className="surface-card p-3 flex items-center gap-3 border-l-2 border-action-success">
                <ShieldCheck className="w-5 h-5 text-action-success shrink-0" />
                <div className="text-xs">
                  <div className="font-semibold text-text-primary">You are on duty now</div>
                  <div className="text-text-muted">
                    {onDutyNow[0].shift_type} · {fmtTime(onDutyNow[0].starts_at.slice(11))}–
                    {fmtTime(onDutyNow[0].ends_at.slice(11))} · {onDutyNow[0].building_code}
                  </div>
                </div>
              </div>
            ) : todayShifts.length === 0 ? (
              <div className="surface-card p-3 flex items-center gap-3">
                <CalendarClock className="w-5 h-5 text-text-muted shrink-0" />
                <div className="text-xs text-text-muted">No shifts scheduled for today.</div>
              </div>
            ) : (
              <div className="surface-card p-3 flex items-center gap-3">
                <CalendarClock className="w-5 h-5 text-text-muted shrink-0" />
                <div className="text-xs text-text-muted">Not on duty right now. Next shift: {todayShifts[0].shift_date} {fmtTime(todayShifts[0].starts_at.slice(11))}</div>
              </div>
            )}

            {/* month hours */}
            {stats && (
              <div className="grid grid-cols-3 gap-3">
                <StatTile icon={Clock} label="Hours this month" value={fmtHours(stats.total_hours)} />
                <StatTile icon={Check} label="Completed" value={instances.filter((i) => i.status === "completed").length} />
                <StatTile
                  icon={AlertTriangle}
                  label="Missed"
                  value={instances.filter((i) => i.status === "missed").length}
                  tone={instances.some((i) => i.status === "missed") ? "danger" : "default"}
                />
              </div>
            )}

            {/* today's shifts */}
            <div>
              <h2 className="text-sm font-semibold text-text-primary mb-2">Today</h2>
              {todayShifts.length === 0 ? (
                <div className="surface-card p-4 text-center text-xs text-text-muted">Nothing scheduled today.</div>
              ) : (
                <div className="space-y-2">
                  {todayShifts.map((i) => (
                    <div key={i.id} className="surface-card p-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <Building2 className="w-3.5 h-3.5 text-text-muted" />
                        <span className="text-text-primary font-medium">{i.building_code}</span>
                        <span className="text-text-muted">{i.shift_type}</span>
                        <span className="text-text-muted">{fmtTime(i.starts_at.slice(11))}–{fmtTime(i.ends_at.slice(11))}</span>
                        {i.swapped_from && <span className="text-[10px] text-text-muted">swapped in</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-[11px] font-medium ${
                          i.status === "completed" ? "text-action-success"
                          : i.status === "missed" ? "text-action-danger"
                          : "text-text-muted"
                        }`}>{i.status}</span>
                        {!i.checked_in_at && i.status !== "completed" && i.status !== "missed" && (
                          <button
                            type="button"
                            onClick={() => checkInOut(i.id, "checkin")}
                            className="text-[11px] text-action-primary hover:underline flex items-center gap-0.5"
                          >
                            <Check className="w-3 h-3" /> check in
                          </button>
                        )}
                        {i.checked_in_at && !i.checked_out_at && (
                          <button
                            type="button"
                            onClick={() => checkInOut(i.id, "checkout")}
                            className="text-[11px] text-action-primary hover:underline flex items-center gap-0.5"
                          >
                            <Check className="w-3 h-3" /> check out
                          </button>
                        )}
                        {i.status !== "completed" && (
                          <button
                            type="button"
                            onClick={() => setStatus(i.id, "completed")}
                            className="text-[11px] text-action-success hover:underline flex items-center gap-0.5"
                          >
                            <Check className="w-3 h-3" /> complete
                          </button>
                        )}
                        {i.status !== "missed" && (
                          <button
                            type="button"
                            onClick={() => setStatus(i.id, "missed")}
                            className="text-[11px] text-action-danger hover:underline flex items-center gap-0.5"
                          >
                            <X className="w-3 h-3" /> missed
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* my recurring week pattern */}
            <div>
              <h2 className="text-sm font-semibold text-text-primary mb-2">My standing schedule</h2>
              <div className="surface-card p-3">
                <div className="grid grid-cols-7 gap-1">
                  {WEEKDAYS.map((d, i) => {
                    const on = myWeekPattern.get(i) ?? [];
                    return (
                      <div
                        key={d}
                        className={`rounded-md px-1 py-2 text-center text-[10px] ${
                          on.length ? "bg-bg-elevated/70 text-text-primary" : "bg-bg-elevated/30 text-text-muted/50"
                        }`}
                      >
                        <div className="font-semibold">{d}</div>
                        <div>{on.length ? on.map((s) => s.shift_type).join("+") : "off"}</div>
                        {on.length > 0 && (
                          <div className="text-[9px] text-text-muted mt-0.5">
                            {fmtTime(on[0].start_time)}–{fmtTime(on[0].end_time)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {myWeekPattern.size === 0 && (
                  <p className="text-[11px] text-text-muted mt-2">No standing pattern yet — your admin hasn't set recurring shifts.</p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </WidgetBoundary>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  tone?: "default" | "success" | "danger";
}) {
  const toneCls: Record<string, string> = {
    default: "text-text-primary",
    success: "text-action-success",
    danger: "text-action-danger",
  };
  return (
    <div className="surface-card p-3 flex flex-col gap-1 min-w-0">
      <div className="flex items-center gap-1.5 text-text-muted text-[10px] uppercase tracking-wide">
        <Icon className="w-3 h-3" />
        {label}
      </div>
      <div className={`text-lg font-semibold ${toneCls[tone]}`}>{value}</div>
    </div>
  );
}

export default function CaretakerDutyPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<PageLoading />}>
        <CaretakerDutyInner />
      </Suspense>
    </AuthGuard>
  );
}
