"use client";

import { Suspense, useMemo, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading, TableSkeleton } from "@/components/shared/LoadingStates";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { CalendarClock, Users, AlertTriangle, Building2, ArrowRightLeft } from "lucide-react";

/* ── types ─────────────────────────────────────────────────────────────── */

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

interface RosterResponse {
  instances: DutyInstance[];
  stats: Stats;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHIFT_TYPES: Record<string, { label: string; color: string }> = {
  morning: { label: "Morning", color: "bg-emerald-500/15 text-emerald-500" },
  day: { label: "Day", color: "bg-blue-500/15 text-blue-500" },
  evening: { label: "Evening", color: "bg-amber-500/15 text-amber-500" },
  night: { label: "Night", color: "bg-purple-500/15 text-purple-500" },
};

function ShiftRosterInner() {
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));

  const { data, loading, error } = useApiResource<RosterResponse>(
    `/api/duty-schedule?from=${selectedDate}&to=${selectedDate}`,
    { enabled: true }
  );

  const instances = data?.instances ?? [];
  const stats = data?.stats;

  // Group by building
  const byBuilding = useMemo(() => {
    const map = new Map<string, DutyInstance[]>();
    for (const inst of instances) {
      const arr = map.get(inst.building_code) ?? [];
      arr.push(inst);
      map.set(inst.building_code, arr);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [instances]);

  // Group by shift type
  const byShiftType = useMemo(() => {
    const map = new Map<string, DutyInstance[]>();
    for (const inst of instances) {
      const arr = map.get(inst.shift_type) ?? [];
      arr.push(inst);
      map.set(inst.shift_type, arr);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [instances]);

  const dayName = WEEKDAYS[new Date(selectedDate + "T00:00:00").getDay()];

  return (
    <WidgetBoundary title="Daily Duty Roster">
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 min-w-0">
        <ContextSituationBar
          roleLabel="Admin"
          purpose="View daily duty roster by building and shift. Identify coverage gaps and who is on duty."
          why="Caretakers and supervisors need to see who is on shift for each hostel building every day."
          contextLabel="Daily Duty Roster"
          statusSummary={`${instances.length} duty assignments · ${stats?.coverage_gaps?.length ?? 0} coverage gaps`}
          severity={stats?.coverage_gaps?.length ? "warn" : "info"}
        />

        {error && (
          <div className="surface-card p-3 text-xs text-action-danger bg-rose-500/10">
            {error}
          </div>
        )}

        {/* Date selector */}
        <div className="surface-card p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-text-muted" />
              <span className="text-sm font-semibold text-text-primary">Roster for:</span>
            </div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 text-sm border rounded bg-bg-elevated text-text-primary"
            />
            <span className="text-sm text-text-secondary">{dayName} · {selectedDate}</span>
            <div className="ml-auto flex gap-2">
              <button
                onClick={() => {
                  const d = new Date(selectedDate + "T00:00:00");
                  d.setDate(d.getDate() - 1);
                  setSelectedDate(d.toISOString().slice(0, 10));
                }}
                className="px-3 py-1 text-xs rounded bg-bg-elevated text-text-secondary hover:bg-bg-elevated-primary"
              >
                Previous day
              </button>
              <button
                onClick={() => setSelectedDate(new Date().toISOString().slice(0, 10))}
                className="px-3 py-1 text-xs rounded bg-action-primary text-white"
              >
                Today
              </button>
              <button
                onClick={() => {
                  const d = new Date(selectedDate + "T00:00:00");
                  d.setDate(d.getDate() + 1);
                  setSelectedDate(d.toISOString().slice(0, 10));
                }}
                className="px-3 py-1 text-xs rounded bg-bg-elevated text-text-secondary hover:bg-bg-elevated-primary"
              >
                Next day
              </button>
            </div>
          </div>

          {stats && (
            <div className="mt-3 flex items-center gap-4 text-xs text-text-muted">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                {instances.length} on duty
              </span>
              <span>{Number(stats.total_hours || 0).toFixed(1)} hours total</span>
              {stats.coverage_gaps.length > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-500">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {stats.coverage_gaps.length} coverage gaps
                </span>
              )}
            </div>
          )}
        </div>

        {/* Coverage gaps alert */}
        {stats?.coverage_gaps && stats.coverage_gaps.length > 0 && (
          <div className="surface-card p-4 bg-amber-500/10 border border-amber-500/20">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-text-primary">Coverage gaps detected</h4>
                <p className="text-xs text-text-secondary mt-1">
                  The following buildings have no caretaker assigned for {dayName}:
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {stats.coverage_gaps.map((gap, i) => (
                    <span key={i} className="text-xs px-2 py-1 rounded bg-amber-500/20 text-amber-600">
                      {gap.building_code}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {loading && !data && <TableSkeleton rows={4} />}

        {/* Roster by building */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
            <Building2 className="w-4 h-4" />
            Roster by building
          </h3>
          {byBuilding.length === 0 && !loading && (
            <div className="surface-card p-6 text-center text-sm text-text-muted">
              No duty assignments for {selectedDate}.
            </div>
          )}
          {byBuilding.map(([buildingCode, buildingInstances]) => (
            <div key={buildingCode} className="surface-card p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-semibold text-text-primary text-lg">{buildingCode}</h4>
                <span className="text-xs text-text-muted">
                  {buildingInstances.length} staff on duty
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {buildingInstances.map((inst) => (
                  <div key={inst.id} className="rounded border border-border bg-bg-elevated/30 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${SHIFT_TYPES[inst.shift_type]?.color || "bg-bg-elevated text-text-muted"}`}>
                          {SHIFT_TYPES[inst.shift_type]?.label || inst.shift_type}
                        </span>
                        {inst.swapped_from && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-text-muted">
                            <ArrowRightLeft className="w-3 h-3" />
                            swap
                          </span>
                        )}
                      </div>
                      <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                        inst.status === "scheduled"
                          ? "bg-blue-500/15 text-blue-500"
                          : inst.status === "on_duty"
                          ? "bg-emerald-500/15 text-emerald-500"
                          : inst.status === "completed"
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-bg-elevated text-text-muted"
                      }`}>
                        {inst.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="font-medium text-text-primary">{inst.user_name}</div>
                      <div className="text-xs text-text-muted mt-0.5">
                        {new Date(inst.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} —
                        {new Date(inst.ends_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Roster by shift type summary */}
        <div className="surface-card p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
            <Users className="w-4 h-4" />
            Summary by shift type
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(SHIFT_TYPES).map(([type, config]) => {
              const list = byShiftType.find(([k]) => k === type)?.[1] || [];
              return (
                <div key={type} className="rounded border border-border bg-bg-elevated/30 p-3">
                  <div className={`inline-block text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${config.color}`}>
                    {config.label}
                  </div>
                  <div className="mt-2 text-2xl font-semibold text-text-primary">{list.length}</div>
                  <div className="text-xs text-text-muted">staff</div>
                  {list.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {list.slice(0, 3).map((inst) => (
                        <div key={inst.id} className="text-xs text-text-secondary truncate">
                          {inst.user_name} · {inst.building_code}
                        </div>
                      ))}
                      {list.length > 3 && (
                        <div className="text-xs text-text-muted">+{list.length - 3} more</div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </WidgetBoundary>
  );
}

export default function DutyRosterPage() {
  return (
    <AuthGuard allowedRoles={["admin", "sysadmin", "principal", "vice_principal", "caretaker", "deputy_warden", "hostel_manager"]}>
      <Suspense fallback={<PageLoading />}>
        <ShiftRosterInner />
      </Suspense>
    </AuthGuard>
  );
}
