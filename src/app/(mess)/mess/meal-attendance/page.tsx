"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

import { useAuthStore } from "@/stores/authStore";
import type { Role } from "@/lib/types";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { MessEligibilityCard } from "@/components/mess/MessEligibilityCard";
import Link from "next/link";
import {Users, AlertTriangle, Loader2, Inbox, Building2, ChevronRight, ChevronDown}  from "lucide-react";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { hostelBlockInspection, type HostelBlockOccupancy } from "@/components/approver/wardenConsoleModels";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useState } from "react";

export interface AttendanceStudentRow {
  studentId: string;
  rollNo: string;
  name: string;
  gender: "male" | "female" | null;
  block: string;
  blockLabel: string;
  declared: boolean;
  confirmed: boolean;
  servedAt: string | null;
}

interface AttendanceBlockRow {
  block: string;
  blockLabel: string;
  gender: "male" | "female" | null;
  declared: number;
  confirmed: number;
  veg: number;
  nonVeg: number;
  attendanceRate: number;
  students: AttendanceStudentRow[];
}

interface AttendanceResponse {
  success: boolean;
  data: {
    messDayId: string | null;
    mealDate: string | null;
    byHostelBlock: AttendanceBlockRow[];
    totals: {
      declared: number;
      confirmed: number;
      veg: number;
      nonVeg: number;
      attendanceRate: number;
    };
  };
}

function genderBadge(g: "male" | "female" | null) {
  if (g === "female")
    return <span className="inline-flex items-center rounded-full bg-pink-500/20 px-2 py-0.5 text-[10px] font-semibold text-pink-400">Female</span>;
  if (g === "male")
    return <span className="inline-flex items-center rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-semibold text-blue-400">Male</span>;
  return <span className="inline-flex items-center rounded-full bg-zinc-500/20 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">Unknown</span>;
}

function WidgetError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2 min-w-0">
      <span className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span className="truncate">{message}</span>
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="surface-card min-h-11 inline-flex items-center justify-center px-3 py-1 text-xs font-semibold hover:bg-amber-500/20 shrink-0"
      >
        Retry
      </button>
    </div>
  );
}

function rateColor(rate: number): string {
  if (rate >= 80) return "text-action-success";
  if (rate >= 50) return "text-action-warning";
  return "text-action-danger";
}

function fmtDate(d: string | null | undefined): string {
  if (!d) return "No meal day scheduled";
  try {
    return new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return d;
  }
}

function BlockCard({ block, onInspect }: { block: AttendanceBlockRow; onInspect: (b: AttendanceBlockRow) => void }) {
  const [expanded, setExpanded] = useState(false);
  const genderColor = block.gender === "female" ? "bg-pink-500/15 border-pink-500/30" : block.gender === "male" ? "bg-blue-500/15 border-blue-500/30" : "bg-zinc-500/15 border-zinc-500/30";

  return (
    <div className={`surface-card border p-4 rounded-lg ${genderColor}`}>
      <button
        type="button"
        onClick={() => onInspect(block)}
        className="w-full flex items-center justify-between text-left group focus-visible:ring-2 focus-visible:ring-action-info focus-visible:outline-none"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-lg truncate">{block.blockLabel}</span>
            {genderBadge(block.gender)}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs flex-wrap">
            <span className="text-text-muted">{block.declared} declared</span>
            <span className="text-text-muted">•</span>
            <span className={`font-medium ${block.confirmed > 0 ? "text-text" : "text-text-muted"}`}>
              {block.confirmed} served
            </span>
            <span className="text-text-muted">•</span>
            <span className={`font-semibold ${rateColor(block.attendanceRate)}`}>{block.attendanceRate}%</span>
            {block.students.length > 0 && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }}
                className="ml-auto inline-flex items-center gap-1 text-action-info text-xs font-medium hover:underline"
              >
                {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                {block.students.length} student{block.students.length !== 1 ? "s" : ""}
              </button>
            )}
          </div>
        </div>
        <Building2 className="w-5 h-5 text-text-muted shrink-0 group-hover:text-action-info transition-colors" />
      </button>

      {expanded && block.students.length > 0 && (
        <div className="mt-3 border-t border-border/40 pt-3 space-y-1.5">
          {block.students.map((s) => (
            <div key={s.studentId} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${s.confirmed ? "bg-emerald-400" : "bg-zinc-500"}`} />
                <span className="truncate text-text-muted">{s.rollNo}</span>
                <span className="truncate text-text">{s.name}</span>
              </div>
              {s.confirmed ? (
                <span className="text-emerald-400 shrink-0">served {s.servedAt ? new Date(s.servedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : ""}</span>
              ) : (
                <span className="text-text-muted/50 shrink-0">not served</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MessMealAttendanceInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "mess_incharge") as Role;
  const { inspection, inspect, closeInspection } = useEntityInspector();

  const inspectBlock = (b: AttendanceBlockRow) => {
    inspect(
      hostelBlockInspection({
        block: b.blockLabel,
        total: b.declared,
        occupied: b.confirmed,
      } satisfies HostelBlockOccupancy),
    );
  };

  const {
    data: attendance,
    loading,
    error,
    refresh,
  } = useApiResource<AttendanceResponse>("/api/mess/attendance", { ttlMs: 30_000 });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const busy = loading && !attendance;
  const d = attendance?.data;
  const blocks = d?.byHostelBlock ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5 py-6 min-w-0">
      <Link
        href="/mess"
        className="inline-flex min-h-11 items-center gap-1 text-xs text-text-muted hover:text-text-secondary transition-colors"
      >
        Back to Mess Overview
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
        <div className="min-w-0">
          <p className="text-sm text-text-muted min-w-0">
            Signed in as <span className="font-medium capitalize text-text-secondary">{role.replace(/_/g, " ")}</span>
            {user?.name ? ` · ${user.name}` : ""}
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Mess In-Charge"
        purpose="Monitor live hostel block meal turnout, verify dietary breakdowns, and reconcile scan completions"
        contextLabel={`Meal Attendance · ${d ? fmtDate(d.mealDate) : "Attendance"}`}
        statusSummary={
          d && d.totals
            ? `${d.totals.confirmed} meals confirmed served out of ${d.totals.declared} declared present (${d.totals.attendanceRate}% turnout).`
            : "Reconcile expected dining headcounts against confirmed scans across hostel blocks."
        }
        why="Block-by-block turnout tracking ensures hostel dining allocations match real student headcounts and verifies billing rosters."
        severity="info"
        primaryAction={{ label: "Token Scanner", href: "/mess/scan" }}
        secondaryActions={[
          { label: "Daily Meal Counts", href: "/mess/daily-meal-counts" },
          { label: "Consumption Reports", href: "/mess/consumption-reports" },
          { label: "Mess Overview", href: "/mess" },
        ]}
      />

      {error && !/404|no mess day/i.test(error) && (
        <WidgetError message={`Meal attendance unavailable: ${error}`} onRetry={() => void refreshAll()} />
      )}

      {/* Mess eligibility reconciliation (PR4): expected/issued/served/no-show
          + excluded-by-reason. Gated by mess.eligibility.view. */}
      <MessEligibilityCard />

      <WidgetBoundary title="Meal Attendance">
        <div className="rounded-xl border border-border bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Users className="w-4 h-4 text-action-success shrink-0" />
              <span className="text-sm font-semibold text-white truncate">Meal Attendance</span>
            </div>
            <span className="text-xs text-text-muted shrink-0">{d ? fmtDate(d.mealDate) : "—"}</span>
          </div>
          {busy ? (
            <div className="p-4 flex items-center gap-2 text-sm text-text-muted min-w-0">
              <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none shrink-0" />
              Loading meal attendance…
            </div>
          ) : blocks.length > 0 ? (
            <div className="min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 min-w-0">
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Declared Present</p>
                  <p className="mt-1 text-lg font-bold text-action-info">{d?.totals?.declared}</p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Confirmed Served</p>
                  <p className="mt-1 text-lg font-bold text-action-success">{d?.totals?.confirmed}</p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Veg / Non-Veg</p>
                  <p className="mt-1 text-lg font-bold text-white">
                    {d?.totals?.veg} / {d?.totals?.nonVeg}
                  </p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Attendance Rate</p>
                  <p className={`mt-1 text-lg font-bold ${rateColor(d?.totals?.attendanceRate ?? 0)}`}>
                    {d?.totals?.attendanceRate}%
                  </p>
                </div>
              </div>

              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                {blocks.map((b) => (
                  <BlockCard key={b.block} block={b} onInspect={inspectBlock} />
                ))}
              </div>

              <div className="surface-card px-4 py-3 text-xs text-text-muted min-w-0">
                Attendance is computed from mess preferences (declared present) vs confirmed
                servings recorded at the{" "}
                <Link href="/mess/scan" className="text-action-success hover:underline">
                  Token Scanner
                </Link>
                .
              </div>
            </div>
          ) : (
            <div className="p-8 text-center">
              <Inbox className="w-6 h-6 text-text-muted mx-auto mb-2" />
              <p className="text-sm text-text-muted max-w-md mx-auto">
                No attendance data for this meal day. Records appear once students declare
                attendance and meals are confirmed.
              </p>
            </div>
          )}
        </div>
      </WidgetBoundary>

      <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />      <DrillDownNav links={ [
  { href: "/mess", label: "Home" },
] } />

    </div>
  );
}

export default function MessMealAttendancePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MessMealAttendanceInner />
    </Suspense>
  );
}
