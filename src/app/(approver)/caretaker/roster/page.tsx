"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { PageLoading, TableSkeleton } from "@/components/shared/LoadingStates";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { POLL_INTERVALS } from "@/config/app-constants";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import {
  Users,
  BedDouble,
  Building2,
  Lock,
  Inbox,
  ChevronDown,
  ChevronRight,
  Layers,
  User,
} from "lucide-react";

interface RoomNode {
  room_number: string;
  floor: number;
  bed_capacity: number;
  current_occupancy: number;
  status: string;
  students: Array<{ name: string; roll: string; student_type: string; room_number: string | null }>;
}

interface RosterResponse {
  building: { code: string; name: string; gender: string } | null;
  blocks: Array<{ block: string; floors: Array<{ floor: number; rooms: RoomNode[] }> }>;
  unassigned_students: Array<{ name: string; roll: string; student_type: string }>;
  summary: {
    total_students: number;
    total_beds: number;
    occupied_beds: number;
    vacant_beds: number;
    occupancy_pct: number;
  } | null;
}

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  sub?: string;
  tone?: "default" | "success" | "warning" | "danger";
}) {
  const toneCls: Record<string, string> = {
    default: "text-text-primary",
    success: "text-action-success",
    warning: "text-action-warning",
    danger: "text-action-danger",
  };
  return (
    <div className="surface-card p-3 flex flex-col gap-1 min-w-0">
      <div className="flex items-center gap-1.5 text-text-muted text-[11px] uppercase tracking-wide">
        <Icon className="w-3.5 h-3.5" />
        {label}
      </div>
      <div className={`text-xl font-semibold ${toneCls[tone]}`}>{value}</div>
      {sub && <div className="text-[10px] text-text-muted">{sub}</div>}
    </div>
  );
}

function RoomCard({ room }: { room: RoomNode }) {
  const [open, setOpen] = useState(false);
  const isFull = room.current_occupancy >= room.bed_capacity;
  const statusCls: Record<string, string> = {
    occupied: "bg-emerald-400/10 text-action-success border-emerald-400/30",
    vacant: "bg-bg-elevated/50 text-text-muted border-border",
    maintenance: "bg-amber-400/10 text-action-warning border-amber-400/30",
    reserved: "bg-purple-400/10 text-unit-c border-purple-400/30",
  };
  return (
    <button
      type="button"
      onClick={() => setOpen((p) => !p)}
      className={`w-full text-left rounded-lg border p-3 transition-colors ${statusCls[room.status] ?? statusCls.vacant} ${isFull ? "opacity-80" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BedDouble className="w-3.5 h-3.5 shrink-0" />
          <span className="font-mono text-sm font-semibold text-text-primary">{room.room_number}</span>
          <span className="text-[10px] text-text-muted uppercase">{room.status}</span>
          {isFull && (
            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-medium">
              FULL
            </span>
          )}
        </div>
        {open ? <ChevronDown className="w-3.5 h-3.5 text-text-muted shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-text-muted shrink-0" />}
      </div>
      <div className="mt-2">
        <div className="h-1.5 rounded-full bg-bg-elevated/60 overflow-hidden">
          <div
            className={`h-full rounded-full ${isFull ? "bg-rose-400" : "bg-emerald-400"}`}
            style={{ width: `${Math.min(100, Math.round((room.current_occupancy / Math.max(1, room.bed_capacity)) * 100))}%` }}
          />
        </div>
        <p className="text-[10px] text-text-muted mt-1">
          {room.current_occupancy} / {room.bed_capacity} beds
        </p>
      </div>
      {open && room.students.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-border/50 pt-2">
          {room.students.map((s) => (
            <li key={s.roll} className="flex items-center gap-2 text-xs">
              <User className="w-3 h-3 text-text-muted shrink-0" />
              <span className="text-text-primary font-medium">{s.name}</span>
              <span className="text-text-muted">({s.roll})</span>
            </li>
          ))}
        </ul>
      )}
    </button>
  );
}

function CaretakerRosterInner() {
  const url = "/api/hostel-roster";
  const { data, loading, error, refresh } = useApiResource<RosterResponse>(url, { enabled: true });
  usePolling(() => refresh(), { intervalMs: POLL_INTERVALS.normal, enabled: !loading && !error });

  const s = data?.summary;

  return (
    <WidgetBoundary title="Roster">
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-6 min-w-0">
        <ContextSituationBar
          roleLabel="Caretaker"
          purpose="Live view of your assigned hostel — who's inside, per block and room, with occupancy."
          why="Knowing who's in the hostel at any moment is what lets you approve passes and respond to incidents fast."
          contextLabel={`${data?.building?.name ?? "Your Hostel"} Roster`}
          statusSummary={
            s
              ? `${s.total_students} students · ${s.occupancy_pct}% bed occupancy`
              : "Loading…"
          }
          severity="info"
          primaryAction={{ label: "Live queue", href: "/caretaker" }}
          secondaryActions={[
            { label: "Today", href: "/caretaker/home" },
            { label: "Audit", href: "/caretaker/audit" },
          ]}
        />

        {/* read-only notice */}
        <div className="flex items-center gap-2 text-xs text-text-muted surface-card p-2.5">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          Read-only — structure and assignments are managed by admin. Your hostel is{" "}
          <span className="font-medium text-text-primary">{data?.building?.code ?? "…"}</span>.
        </div>

        {error && (
          <div className="surface-card p-3 text-xs text-action-danger bg-rose-500/10 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={refresh} className="font-medium hover:underline">
              Retry
            </button>
          </div>
        )}

        {loading && !data && <TableSkeleton rows={4} />}

        {data && !loading && (
          <>
            {/* summary stats */}
            {s && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard
                  icon={Users}
                  label="Students"
                  value={s.total_students}
                  sub="currently in hostel"
                />
                <StatCard
                  icon={BedDouble}
                  label="Beds"
                  value={s.total_beds}
                  sub={`${s.occupied_beds} occupied · ${s.vacant_beds} vacant`}
                  tone={s.occupancy_pct >= 95 ? "warning" : "default"}
                />
                <StatCard
                  icon={Building2}
                  label="Occupancy"
                  value={`${s.occupancy_pct}%`}
                  tone={s.occupancy_pct >= 95 ? "danger" : s.occupancy_pct >= 70 ? "warning" : "success"}
                />
                <StatCard
                  icon={Layers}
                  label="Blocks"
                  value={data.blocks.length}
                  sub={data.unassigned_students.length > 0 ? `${data.unassigned_students.length} unassigned` : "all assigned"}
                />
              </div>
            )}

            {/* unassigned students */}
            {data.unassigned_students.length > 0 && (
              <div className="surface-card p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Users className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-text-primary">
                    Unassigned students ({data.unassigned_students.length})
                  </h3>
                </div>
                <p className="text-xs text-text-muted mb-3">
                  These students have a hostel_block record but no room link yet.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {data.unassigned_students.map((st) => (
                    <div key={st.roll} className="flex items-center gap-2 p-2 rounded-lg bg-bg-elevated/40">
                      <User className="w-3.5 h-3.5 text-text-muted shrink-0" />
                      <span className="text-sm text-text-primary">{st.name}</span>
                      <span className="text-xs text-text-muted">({st.roll})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* blocks → floors → rooms */}
            {data.blocks.length === 0 && s === null ? (
              <EmptyRoster />
            ) : (
              <div className="space-y-4">
                {data.blocks.map((block) => (
                  <div key={block.block} className="surface-card p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <Building2 className="w-4 h-4 text-accent-primary" />
                      <h3 className="text-sm font-semibold text-text-primary">
                        Block {block.block}
                      </h3>
                      <span className="text-[11px] text-text-muted">
                        {block.floors.length} floor{block.floors.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {block.floors.map((f) => (
                        <div key={f.floor}>
                          <div className="flex items-center gap-2 mb-2">
                            <Layers className="w-3.5 h-3.5 text-text-muted" />
                            <span className="text-xs font-medium text-text-muted">
                              Floor {f.floor}
                            </span>
                            <div className="flex-1 h-px bg-border" />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {f.rooms.map((room) => (
                              <RoomCard key={`${f.floor}-${room.room_number}`} room={room} />
                            ))}
                            {f.rooms.length === 0 && (
                              <p className="text-xs text-text-muted col-span-full py-2">
                                No rooms registered on this floor yet.
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <DrillDownNav
        links={[
          { href: "/caretaker", label: "Approvals" },
          { href: "/caretaker/home", label: "Today" },
          { href: "/caretaker/roster", label: "Roster" },
          { href: "/caretaker/audit", label: "Audit" },
          { href: "/caretaker/maintenance", label: "Maintenance" },
          { href: "/caretaker/workers", label: "Workers" },
        ]}
      />
    </WidgetBoundary>
  );
}

function EmptyRoster() {
  return (
    <div className="surface-card p-10 text-center">
      <Inbox className="w-6 h-6 text-text-muted mx-auto mb-2" />
      <p className="text-sm text-text-muted">
        No rooms are registered for your hostel yet.
      </p>
      <p className="text-xs text-text-muted/70 mt-1">
        Admin adds buildings and rooms from{" "}
        <Link href="/admin/hostel-structure" className="text-accent-primary hover:underline">
          /admin/hostel-structure
        </Link>
        .
      </p>
    </div>
  );
}

export default function CaretakerRosterPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CaretakerRosterInner />
    </Suspense>
  );
}
