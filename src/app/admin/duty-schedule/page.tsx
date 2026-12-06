"use client";

import { Suspense, useMemo, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading, TableSkeleton } from "@/components/shared/LoadingStates";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CalendarClock,
  Users,
  Clock,
  AlertTriangle,
  Save,
  Loader2,
  Plus,
  X,
  Layers,
  Building2,
  User,
  Check,
  ArrowRightLeft,
} from "lucide-react";

/* ── types ─────────────────────────────────────────────────────────────── */

interface RecurringShift {
  id: string;
  user_id: string;
  user_name: string;
  building_code: string;
  building_name: string;
  weekday: number; // 0=Sun..6=Sat
  shift_type: string;
  start_time: string;
  end_time: string;
  enabled: boolean;
  notes: string | null;
}

interface DutyInstance {
  id: string;
  shift_id: string | null;
  user_id: string;
  building_code: string;
  user_name: string;
  shift_date: string;
  shift_type: string;
  starts_at: string;
  ends_at: string;
  status: string;
  duty_hours: string | number;
  swapped_from: string | null;
}

interface Stats {
  hours_by_caretaker: Array<{ user_name: string; total_hours: string | number }>;
  hours_by_weekday: Array<{ weekday: number; total_hours: string | number }>;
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
const SHIFT_TYPES = ["morning", "evening", "night", "full"] as const;
const STATUS_TONE: Record<string, string> = {
  scheduled: "text-text-muted",
  in_progress: "text-action-warning",
  completed: "text-action-success",
  missed: "text-action-danger",
};

/* ── helpers ───────────────────────────────────────────────────────────── */

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
function addDaysISO(base: string, days: number) {
  const d = new Date(base + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function startOfWeekISO() {
  const d = new Date();
  const day = d.getUTCDay(); // 0=Sun
  const mondayOffset = day === 0 ? -6 : 1 - day;
  return addDaysISO(d.toISOString().slice(0, 10), mondayOffset);
}
function fmtTime(t: string) {
  return t ? t.slice(0, 5) : "";
}
function fmtHours(h: string | number) {
  const n = typeof h === "number" ? h : Number(h) || 0;
  return `${n.toFixed(1)}h`;
}

/* ── recurring shift form ──────────────────────────────────────────────── */

function ShiftForm({
  defaultBuilding,
  onDone,
  onCancel,
  editing,
}: {
  defaultBuilding?: string;
  onDone: () => void;
  onCancel: () => void;
  editing?: RecurringShift;
}) {
  const { addToast } = useToast();
  const [userId, setUserId] = useState(editing?.user_id ?? "");
  const [userName, setUserName] = useState(editing?.user_name ?? "");
  const [building, setBuilding] = useState(editing?.building_code ?? defaultBuilding ?? "");
  const [weekday, setWeekday] = useState(editing?.weekday ?? 1);
  const [shiftType, setShiftType] = useState(editing?.shift_type ?? "full");
  const [startTime, setStartTime] = useState(fmtTime(editing?.start_time ?? "08:00:00"));
  const [endTime, setEndTime] = useState(fmtTime(editing?.end_time ?? "16:00:00"));
  const [enabled, setEnabled] = useState(editing?.enabled ?? true);
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!userId.trim() || !building.trim()) {
      addToast({ message: "Caretaker ID and building are required", variant: "error" });
      return;
    }
    setSubmitting(true);
    const res = await fetch("/api/duty-schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "shift",
        id: editing?.id,
        user_id: userId.trim(),
        user_name: userName.trim() || undefined,
        building_code: building.trim(),
        weekday,
        shift_type: shiftType,
        start_time: `${startTime}:00`,
        end_time: `${endTime}:00`,
        enabled,
        notes: notes || null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (!res.ok || json.success === false) {
      addToast({ message: json.error?.message ?? "Failed to save shift", variant: "error" });
      return;
    }
    addToast({ message: editing ? "Shift updated" : "Shift created", variant: "success" });
    onDone();
  }

  return (
    <div className="surface-card p-4 space-y-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-text-muted flex items-center gap-1.5">
        <CalendarClock className="w-3.5 h-3.5" /> {editing ? "Edit recurring shift" : "New recurring shift"}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <label className="text-[11px] text-text-muted space-y-1">
          Caretaker user ID
          <Input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="uuid" />
        </label>
        <label className="text-[11px] text-text-muted space-y-1">
          Name
          <Input value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="Display name" />
        </label>
        <label className="text-[11px] text-text-muted space-y-1">
          Building (code)
          <Input value={building} onChange={(e) => setBuilding(e.target.value.toUpperCase())} placeholder="BOYS_HOSTEL" />
        </label>
        <label className="text-[11px] text-text-muted space-y-1">
          Weekday
          <select
            value={weekday}
            onChange={(e) => setWeekday(Number(e.target.value))}
            className="w-full h-8 rounded-md border border-border bg-bg-elevated text-xs px-2 text-text-primary"
          >
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={i}>{d}</option>
            ))}
          </select>
        </label>
        <label className="text-[11px] text-text-muted space-y-1">
          Shift type
          <select
            value={shiftType}
            onChange={(e) => setShiftType(e.target.value)}
            className="w-full h-8 rounded-md border border-border bg-bg-elevated text-xs px-2 text-text-primary"
          >
            {SHIFT_TYPES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2 text-[11px] text-text-muted space-y-1">
          <div>
            Start
            <Input value={startTime} onChange={(e) => setStartTime(e.target.value)} placeholder="08:00" />
          </div>
          <div>
            End
            <Input value={endTime} onChange={(e) => setEndTime(e.target.value)} placeholder="16:00" />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-4 text-xs">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Enabled
        </label>
        <label className="text-text-muted space-y-1 flex-1">
          Notes
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. fire watch" />
        </label>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={submit} disabled={submitting}>
          {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} Save
        </Button>
        <Button size="sm" variant="secondary" onClick={onCancel}>
          <X className="w-3 h-3" /> Cancel
        </Button>
      </div>
    </div>
  );
}

/* ── one-off / swap form ───────────────────────────────────────────────── */

function InstanceForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { addToast } = useToast();
  const [userId, setUserId] = useState("");
  const [building, setBuilding] = useState("");
  const [shiftDate, setShiftDate] = useState(todayISO());
  const [shiftType, setShiftType] = useState("full");
  const [startsAt, setStartsAt] = useState(`${shiftDate}T08:00:00`);
  const [endsAt, setEndsAt] = useState(`${shiftDate}T16:00:00`);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!userId.trim() || !building.trim()) {
      addToast({ message: "Caretaker and building required", variant: "error" });
      return;
    }
    setSubmitting(true);
    const res = await fetch("/api/duty-schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "instance",
        user_id: userId.trim(),
        building_code: building.trim(),
        shift_date: shiftDate,
        shift_type: shiftType,
        starts_at: startsAt,
        ends_at: endsAt,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (!res.ok || json.success === false) {
      addToast({ message: json.error?.message ?? "Failed to add shift", variant: "error" });
      return;
    }
    addToast({ message: "One-off shift added", variant: "success" });
    onDone();
  }

  return (
    <div className="surface-card p-4 space-y-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-text-muted flex items-center gap-1.5">
        <Plus className="w-3.5 h-3.5" /> One-off / override shift
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-text-muted space-y-1">
        <label>
          Caretaker ID
          <Input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="uuid" />
        </label>
        <label>
          Building
          <Input value={building} onChange={(e) => setBuilding(e.target.value.toUpperCase())} placeholder="BOYS_HOSTEL" />
        </label>
        <label>
          Date
          <Input type="date" value={shiftDate} onChange={(e) => setShiftDate(e.target.value)} />
        </label>
        <label>
          Starts
          <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        </label>
        <label>
          Ends
          <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        </label>
        <label>
          Type
          <select
            value={shiftType}
            onChange={(e) => setShiftType(e.target.value)}
            className="w-full h-8 rounded-md border border-border bg-bg-elevated text-xs px-2 text-text-primary"
          >
            {SHIFT_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={submit} disabled={submitting}>
          {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />} Add
        </Button>
        <Button size="sm" variant="secondary" onClick={onCancel}>
          <X className="w-3 h-3" /> Cancel
        </Button>
      </div>
    </div>
  );
}

/* ── main page ─────────────────────────────────────────────────────────── */

function DutyScheduleInner() {
  const { addToast } = useToast();
  const [from, setFrom] = useState(startOfWeekISO());
  const [to, setTo] = useState(addDaysISO(startOfWeekISO(), 6));
  const [showShiftForm, setShowShiftForm] = useState(false);
  const [showInstanceForm, setShowInstanceForm] = useState(false);
  const [editingShift, setEditingShift] = useState<RecurringShift | null>(null);
  const [publishing, setPublishing] = useState(false);

  const { data, loading, error, refresh } = useApiResource<DutyResponse>(
    `/api/duty-schedule?from=${from}&to=${to}`,
    { enabled: true },
  );

  const recurring = useMemo(() => data?.recurring ?? [], [data]);
  const instances = useMemo(() => data?.instances ?? [], [data]);
  const stats = data?.stats ?? null;

  // Group recurring shifts by building + caretaker for a compact matrix.
  const recurringByCare = useMemo(() => {
    const map = new Map<string, RecurringShift[]>();
    for (const s of recurring) {
      const k = `${s.user_name || s.user_id}`;
      map.set(k, [...(map.get(k) ?? []), s]);
    }
    return [...map.entries()];
  }, [recurring]);

  async function publishWeek() {
    setPublishing(true);
    const res = await fetch("/api/duty-schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "publish", from, to }),
    });
    const json = await res.json().catch(() => ({}));
    setPublishing(false);
    if (!res.ok || json.success === false) {
      addToast({ message: json.error?.message ?? "Publish failed", variant: "error" });
      return;
    }
    addToast({ message: `Published ${json.data?.created ?? 0} shifts for the week`, variant: "success" });
    invalidateApiCache("/api/duty-schedule");
    refresh();
  }

  async function setStatus(id: string, status: string) {
    const res = await fetch("/api/duty-schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "complete", instance_id: id, status }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
      addToast({ message: json.error?.message ?? "Status update failed", variant: "error" });
      return;
    }
    addToast({ message: `Marked ${status}`, variant: "success" });
    invalidateApiCache("/api/duty-schedule");
    refresh();
  }

  return (
    <WidgetBoundary title="Duty Schedule">
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 min-w-0">
        <ContextSituationBar
          roleLabel="Admin"
          purpose="Configure recurring duty shifts per caretaker + block, publish the week, swap one-offs, and track hours on duty."
          why="Caretakers see their own block's schedule read-only; only admin/sysadmin edit or publish."
          contextLabel="Hostel Duty"
          statusSummary={`${recurring.length} recurring · ${instances.length} scheduled this week`}
          severity="info"
        />

        {/* range + actions */}
        <div className="surface-card p-3 flex flex-wrap items-end gap-3">
          <div className="text-[11px] text-text-muted space-y-1">
            <div className="uppercase tracking-wide">Week</div>
            <div className="flex gap-2">
              <Input value={from} onChange={(e) => setFrom(e.target.value)} className="w-32" type="date" />
              <Input value={to} onChange={(e) => setTo(e.target.value)} className="w-32" type="date" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2 ml-auto">
            <Button size="sm" variant="secondary" onClick={() => { setEditingShift(null); setShowShiftForm(true); }}>
              <Plus className="w-3 h-3" /> New shift
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setShowInstanceForm(true)}>
              <CalendarClock className="w-3 h-3" /> One-off
            </Button>
            <Button size="sm" onClick={publishWeek} disabled={publishing}>
              {publishing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Publish week
            </Button>
          </div>
        </div>

        {error && (
          <div className="surface-card p-3 text-xs text-action-danger bg-rose-500/10 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={refresh} className="font-medium hover:underline">Retry</button>
          </div>
        )}

        {loading && !data && <TableSkeleton rows={4} />}

        {data && !loading && (
          <>
            {/* forms */}
            {showShiftForm && (
              <ShiftForm
                defaultBuilding={data.building_scope ?? undefined}
                editing={editingShift ?? undefined}
                onDone={() => { setShowShiftForm(false); setEditingShift(null); invalidateApiCache("/api/duty-schedule"); refresh(); }}
                onCancel={() => { setShowShiftForm(false); setEditingShift(null); }}
              />
            )}
            {showInstanceForm && (
              <InstanceForm
                onDone={() => { setShowInstanceForm(false); invalidateApiCache("/api/duty-schedule"); refresh(); }}
                onCancel={() => setShowInstanceForm(false)}
              />
            )}

            {/* stats */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatTile icon={Users} label="Caretakers on duty" value={stats.hours_by_caretaker.length} />
                <StatTile icon={Clock} label="Hours scheduled" value={fmtHours(stats.total_hours)} />
                <StatTile
                  icon={AlertTriangle}
                  label="Coverage gaps"
                  value={stats.coverage_gaps.length}
                  tone={stats.coverage_gaps.length ? "danger" : "success"}
                />
                <StatTile
                  icon={Layers}
                  label="Busiest day"
                  value={
                    stats.hours_by_weekday.length
                      ? WEEKDAYS[Math.max(...stats.hours_by_weekday.map((w) => Number(w.total_hours)))]
                      : "—"
                  }
                />
              </div>
            )}

            {/* recurring matrix */}
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-text-primary">Recurring shifts</h2>
              <span className="text-[11px] text-text-muted">{recurring.length} patterns</span>
            </div>
            {recurring.length === 0 ? (
              <div className="surface-card p-6 text-center text-xs text-text-muted">
                No recurring duty patterns yet. Create one above, then publish the week.
              </div>
            ) : (
              <div className="space-y-3">
                {recurringByCare.map(([care, shifts]) => (
                  <div key={care} className="surface-card p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-text-primary">
                        <User className="w-3.5 h-3.5 text-text-muted" />
                        {care}
                        <span className="text-[10px] text-text-muted">
                          · {[...new Set(shifts.map((s) => s.building_code))].join(", ")}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setEditingShift(shifts[0]); setShowShiftForm(true); }}
                        className="text-[11px] text-accent-primary hover:underline"
                      >
                        edit
                      </button>
                    </div>
                    {/* 7-col weekday strip */}
                    <div className="grid grid-cols-7 gap-1">
                      {WEEKDAYS.map((d, i) => {
                        const on = shifts.filter((s) => s.weekday === i && s.enabled);
                        return (
                          <div
                            key={d}
                            className={`rounded-md px-1 py-1.5 text-center text-[10px] ${
                              on.length ? "bg-bg-elevated/70 text-text-primary" : "bg-bg-elevated/30 text-text-muted/50"
                            }`}
                          >
                            <div className="font-semibold">{d}</div>
                            <div>{on.length ? on.map((s) => s.shift_type).join("+") : "—"}</div>
                            {on.length > 0 && (
                              <div className="text-[9px] text-text-muted mt-0.5">
                                {fmtTime(on[0].start_time)}–{fmtTime(on[0].end_time)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* this-week instances */}
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-text-primary">This week's shifts</h2>
              <span className="text-[11px] text-text-muted">{instances.length} scheduled</span>
            </div>
            {instances.length === 0 ? (
              <div className="surface-card p-6 text-center text-xs text-text-muted">
                Nothing published for this week yet. Use "Publish week" to materialize recurring shifts.
              </div>
            ) : (
              <div className="surface-card overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-text-muted text-[10px] uppercase tracking-wide border-b border-border/50">
                      <th className="text-left px-3 py-2">Date</th>
                      <th className="text-left px-3 py-2">Building</th>
                      <th className="text-left px-3 py-2">Caretaker</th>
                      <th className="text-left px-3 py-2">Window</th>
                      <th className="text-left px-3 py-2">Status</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {instances.map((i) => (
                      <tr key={i.id} className="border-b border-border/30 last:border-0">
                        <td className="px-3 py-2 text-text-primary">{i.shift_date}</td>
                        <td className="px-3 py-2 text-text-muted">{i.building_code}</td>
                        <td className="px-3 py-2 text-text-primary">
                          {i.user_name}
                          {i.swapped_from && (
                            <span className="text-[10px] text-text-muted flex items-center gap-0.5 ml-1">
                              <ArrowRightLeft className="w-3 h-3" /> swapped
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-text-muted">
                          {i.shift_type} · {fmtTime(i.starts_at.slice(11))}–{fmtTime(i.ends_at.slice(11))}
                        </td>
                        <td className={`px-3 py-2 font-medium ${STATUS_TONE[i.status] ?? "text-text-muted"}`}>{i.status}</td>
                        <td className="px-3 py-2 text-right">
                          {i.status !== "completed" && (
                            <button
                              type="button"
                              onClick={() => setStatus(i.id, "completed")}
                              className="text-[11px] text-action-success hover:underline mr-2"
                            >
                              complete
                            </button>
                          )}
                          {i.status !== "missed" && (
                            <button
                              type="button"
                              onClick={() => setStatus(i.id, "missed")}
                              className="text-[11px] text-action-danger hover:underline"
                            >
                              missed
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* coverage gaps */}
            {stats && stats.coverage_gaps.length > 0 && (
              <div className="surface-card p-3">
                <div className="text-xs font-semibold text-text-primary flex items-center gap-1.5 mb-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-action-warning" /> Coverage gaps
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {stats.coverage_gaps.slice(0, 20).map((g, idx) => (
                    <span key={idx} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-action-warning">
                      {g.building_code} · {g.shift_date}
                    </span>
                  ))}
                  {stats.coverage_gaps.length > 20 && (
                    <span className="text-[10px] text-text-muted">+{stats.coverage_gaps.length - 20} more</span>
                  )}
                </div>
              </div>
            )}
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
      <div className="flex items-center gap-1.5 text-text-muted text-[11px] uppercase tracking-wide">
        <Icon className="w-3.5 h-3.5" />
        {label}
      </div>
      <div className={`text-xl font-semibold ${toneCls[tone]}`}>{value}</div>
    </div>
  );
}

export default function DutySchedulePage() {
  return (
    <AuthGuard>
      <Suspense fallback={<PageLoading />}>
        <DutyScheduleInner />
      </Suspense>
    </AuthGuard>
  );
}
