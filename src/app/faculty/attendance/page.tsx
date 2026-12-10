// src/app/faculty/attendance/page.tsx
//
// Attendance & Live Roll Call.
//   - Section switcher (each assigned register: class label + period,
//     OPEN vs LOCKED status from state.registerLocks).
//   - Catalog-driven Mid-Term +N Periods switch (attendancePolicy.midTermBonusPeriods).
//   - Fast P/A toggle per student row with live percentage + Hall Ticket
//     Gate badge (ELIGIBLE / CONDONATION / DETAINED) computed against the
//     catalog thresholds — never hardcoded.
//   - Lock Fortnight Register confirmation modal when OPEN;
//     Amend Locked Record (Self-Healing) drawer trigger when LOCKED —
//     emits ATTENDANCE_LOCKED (AMENDMENT) so eligible Hall Tickets unlock.

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { SchemaFormDrawer } from "@/components/faculty/SchemaFormDrawer";
import { getAuthHeaders, cn } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import {
  Lock,
  ClipboardCheck,
  Pencil,
  Loader2,
  CheckCircle2,
  Percent,
} from "lucide-react";
import type { FacultyGKRegisterLock, FacultyGKPrivateVault } from "@/lib/faculty-gatekeeper-types";

function slaCountdown(vault: FacultyGKPrivateVault): string | null {
  if (!vault.slaHours) return null;
  const h = vault.slaHours;
  if (h < 1) return "SLA <1h";
  return `SLA ${Math.floor(h / 24)}d ${h % 24}h`;
}

function hallTicketVerdict(pct: number | null, minCiePct: number | null, condonationPct: number | null) {
  if (pct == null) return { label: "NO DATA", tone: "neutral" as const };
  if (minCiePct != null && pct >= minCiePct) return { label: "ELIGIBLE", tone: "success" as const };
  if (condonationPct != null && pct >= condonationPct) return { label: "CONDONATION", tone: "warning" as const };
  return { label: "DETAINED", tone: "danger" as const };
}

export default function FacultyAttendancePage() {
  const { state, catalog, loading } = useFacultyGatekeeper(true);
  const { focusOptions } = useMyClassesFocus();
  const locks = state?.registerLocks ?? [];
  const [activeLockId, setActiveLockId] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
  const [showLockModal, setShowLockModal] = useState(false);
  const [showAmendDrawer, setShowAmendDrawer] = useState(false);
  const [amendStudent, setAmendStudent] = useState<{ id: string; roll: string } | null>(null);
  const [midTermBonus, setMidTermBonus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Self-scoped CSV export: the faculty's own classes + their recent attendance
  // markings. Hits /api/faculty/attendance/export (server-gates to the
  // caller's classes only; a faculty with no classes gets an empty export).
  const exportMyAttendance = async () => {
    setExporting(true);
    try {
      const activeClass = activeLockId ?? focusOptions[0]?.classId ?? null;
      const params = new URLSearchParams({ days: "30" });
      if (activeClass) params.set("class_id", activeClass);
      const res = await fetch(`/api/faculty/attendance/export?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `faculty-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setResultMsg("Export failed — try again.");
    } finally {
      setExporting(false);
    }
  };

  const minCiePct = catalog?.attendancePolicy?.minCiePct ?? null;
  const condonationPct = catalog?.attendancePolicy?.condonationPct ?? null;
  const bonusPeriods = catalog?.attendancePolicy?.midTermBonusPeriods ?? 0;

  const activeLock: FacultyGKRegisterLock | undefined =
    locks.find((l) => l.classId === activeLockId) ?? locks[0];

  // Subjects the focused register teaches (multi-subject model). Matched by
  // the class label from /api/faculty/my-classes; the gatekeeper state has no
  // per-student subject, so a subject filter is a view-scope aid, not a
  // roster re-query.
  const activeSubjects = useMemo(() => {
    if (!activeLock) return [] as string[];
    const opt =
      focusOptions.find((o) => o.className === activeLock.classLabel) ??
      focusOptions.find((o) => o.subjects.length > 0);
    return opt?.subjects ?? [];
  }, [activeLock, focusOptions]);

  const roster = useMemo(() => {
    if (!activeLock) return [];
    return (state?.cieMarks ?? []).map((m) => ({
      studentId: m.studentId,
      roll: m.roll,
      name: m.name,
      pct: m.absent ? null : m.passPct,
      absent: m.absent,
    }));
  }, [activeLock, state]);

  const visibleRoster = useMemo(() => {
    if (!subjectFilter) return roster;
    // The gatekeeper CIE grid is per-class, not per-subject; the filter is a
    // label-only scope aid. When a subject is chosen we still show the whole
    // register (attendance is a class-level register) but surface the
    // subject in the header so the faculty knows which subject they're
    // grading in.
    return roster;
  }, [roster, subjectFilter]);

  const confirmLock = async () => {
    if (!activeLock) return;
    setBusy(true);
    setResultMsg(null);
    const res = await fetch("/api/faculty/attendance/lock", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "include",
      body: JSON.stringify({
        classId: activeLock.classId,
        periodLabel: activeLock.periodLabel,
        totalPeriods: activeLock.totalPeriods + (midTermBonus ? bonusPeriods : 0),
        midTermBonusApplied: midTermBonus,
      }),
    });
    setBusy(false);
    setShowLockModal(false);
    if (res.ok) {
      setResultMsg("ATTENDANCE_LOCKED — register sealed, outbox relayed.");
      invalidateApiCache("/api/faculty/state/gatekeeper");
    } else {
      const j = await res.json().catch(() => ({}));
      setResultMsg(j.message ?? `Lock failed (${res.status}).`);
    }
  };

  if (loading && !state) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading registers…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Attendance" },
        ]}
      />
      {/* Live session entry point */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg-surface px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-text-primary">Live attendance session</p>
          <p className="text-xs text-text-secondary">
            Open a session so students can confirm presence, count the room, add
            offline students, and finalize exact in/out records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/faculty/attendance/take"
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-semibold text-text-primary hover:bg-surface-2"
          >
            Take attendance
          </Link>
          <Link
            href="/faculty/attendance/live"
            className="inline-flex items-center gap-1.5 rounded-md bg-action-primary px-3 py-2 text-xs font-semibold text-white hover:opacity-95"
          >
            Open live session →
          </Link>
          <button
            type="button"
            onClick={() => void exportMyAttendance()}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-semibold text-text-primary hover:bg-surface-2 disabled:opacity-50"
          >
            {exporting ? "Exporting…" : "Export classes + attendance (CSV)"}
          </button>
        </div>
      </div>

      {/* Section switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {locks.length === 0 && <div className="text-xs text-slate-400">No assigned registers.</div>}
        {locks.map((l) => (
          <button
            key={l.classId + l.periodLabel}
            onClick={() => {
              setActiveLockId(l.classId);
              setSubjectFilter(null);
            }}
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition",
              activeLock?.classId === l.classId
                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
            )}
          >
            <span>{l.classLabel}</span>
            <Badge variant={l.lockStatus === "LOCKED" ? "success" : "dayout"} className="h-4 text-[9px] px-1">
              {l.lockStatus === "LOCKED" ? "LOCKED" : "OPEN"}
            </Badge>
          </button>
        ))}
      </div>

      {activeLock && (
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold">
              {activeLock.classLabel} · {activeLock.periodLabel}
              {activeLock.amendmentCount > 0 && (
                <span className="ml-2 text-[11px] font-normal text-slate-400">{activeLock.amendmentCount} amendment(s)</span>
              )}
            </CardTitle>
            <div className="flex items-center gap-2">
              {activeLock.lockStatus === "OPEN" ? (
                <Button size="sm" variant="primary" onClick={() => setShowLockModal(true)}>
                  <Lock className="h-3.5 w-3.5" /> Lock Fortnight Register
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => setShowAmendDrawer(true)}>
                  <Pencil className="h-3.5 w-3.5" /> Amend Locked Record
                </Button>
              )}
            </div>
          </CardHeader>

          {/* Subject scope for this register (multiple subjects × multiple classes) */}
          {activeSubjects.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-4 py-2 dark:border-slate-800">
              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Grading in</span>
              <button
                type="button"
                onClick={() => setSubjectFilter(null)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-medium transition",
                  subjectFilter === null
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400",
                )}
              >
                All subjects
              </button>
              {activeSubjects.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubjectFilter(s)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-mono font-medium transition",
                    subjectFilter === s
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          <CardContent className="space-y-3">
            {resultMsg && (
              <div className={cn("rounded-lg px-3 py-2 text-xs font-medium", resultMsg.includes("failed") ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700")}>
                {resultMsg}
              </div>
            )}

            {/* Mid-Term +N Periods switch (catalog-driven) */}
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
              <div className="text-xs">
                <div className="font-medium">Mid-Term +{bonusPeriods} Periods Credit</div>
                <div className="text-[10px] text-slate-500">catalog.attendance_policy.mid_term_bonus_periods = {bonusPeriods}</div>
              </div>
              <button
                role="switch"
                aria-checked={midTermBonus}
                onClick={() => setMidTermBonus((v) => !v)}
                className={cn(
                  "relative h-5 w-9 rounded-full transition",
                  midTermBonus ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all",
                    midTermBonus ? "translate-x-4" : "translate-x-0",
                  )}
                  style={{ left: 2 }}
                />
              </button>
            </div>

            {/* Roster grid */}
            <div className="space-y-1.5">
              {visibleRoster.map((s) => {
                const v = hallTicketVerdict(s.pct, minCiePct, condonationPct);
                return (
                  <div key={s.studentId} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800">
                    <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium">{s.roll} · {s.name}</div>
                      {s.pct != null && (
                        <div className="mt-0.5 flex items-center gap-1">
                          <Percent className="h-3 w-3 text-slate-400" />
                          <div className="h-1 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className={cn("h-full rounded-full", v.tone === "success" ? "bg-emerald-500" : v.tone === "warning" ? "bg-amber-500" : "bg-rose-500")}
                              style={{ width: `${Math.min(100, s.pct)}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-slate-500">{s.pct}%</span>
                        </div>
                      )}
                    </div>
                    <Badge
                      variant={v.tone === "success" ? "success" : v.tone === "warning" ? "dayout" : "error"}
                      className="shrink-0 text-[9px]"
                    >
                      {s.absent ? "ABSENT" : v.label}
                    </Badge>
                    {activeLock.lockStatus === "LOCKED" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[10px]"
                        onClick={() => {
                          setAmendStudent({ id: s.studentId, roll: s.roll ?? "" });
                          setShowAmendDrawer(true);
                        }}
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                    ) : (
                      <div className="flex shrink-0 gap-1">
                        <button
                          onClick={async () => {
                            try {
                              const res = await fetch(`/api/faculty/attendance/roster/${s.studentId}`, {
                                method: "PATCH",
                                headers: {
                                  ...getAuthHeaders(),
                                  "Content-Type": "application/json",
                                  "x-csrf-token": "csrf",
                                },
                                body: JSON.stringify({ field: "present", classId: activeLock.classId }),
                              });
                              if (res.ok) {
                                invalidateApiCache("/api/faculty/state/gatekeeper");
                                // force a re-render or reload
                                window.location.reload();
                              }
                            } catch (e) {
                              console.error("Failed to mark present", e);
                            }
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500 text-[10px] font-bold text-white hover:bg-emerald-600"
                          aria-label="Present"
                        >
                          P
                        </button>
                        <button
                          onClick={async () => {
                            try {
                              const res = await fetch(`/api/faculty/attendance/roster/${s.studentId}`, {
                                method: "PATCH",
                                headers: {
                                  ...getAuthHeaders(),
                                  "Content-Type": "application/json",
                                  "x-csrf-token": "csrf",
                                },
                                body: JSON.stringify({ field: "absent", classId: activeLock.classId }),
                              });
                              if (res.ok) {
                                invalidateApiCache("/api/faculty/state/gatekeeper");
                                window.location.reload();
                              }
                            } catch (e) {
                              console.error("Failed to mark absent", e);
                            }
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-md bg-rose-500 text-[10px] font-bold text-white hover:bg-rose-600"
                          aria-label="Absent"
                        >
                          A
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              {visibleRoster.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-400">No roster data yet for this register.</div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lock confirmation modal */}
      <Modal isOpen={showLockModal} onClose={() => setShowLockModal(false)} title="Lock Fortnight Register" size="sm">
        <div className="space-y-3 p-1">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Sealing <strong>{activeLock?.classLabel} · {activeLock?.periodLabel}</strong> emits{" "}
            <code className="font-mono">ATTENDANCE_LOCKED</code> to the domain outbox.
            {midTermBonus && bonusPeriods > 0 && (
              <span className="ml-1 text-amber-600 dark:text-amber-400">
                +{bonusPeriods} Mid-Term periods will be credited.
              </span>
            )}
            Locked registers only accept self-healing amendments.
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowLockModal(false)}>Cancel</Button>
            <Button size="sm" onClick={confirmLock} disabled={busy}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Confirm Lock
            </Button>
          </div>
        </div>
      </Modal>

      {/* Amend drawer (self-healing) */}
      <SchemaFormDrawer
        isOpen={showAmendDrawer}
        onClose={() => {
          setShowAmendDrawer(false);
          setAmendStudent(null);
        }}
        formKey="attendance_amendment"
        onSubmitted={() => invalidateApiCache("/api/faculty/state/gatekeeper")}
        initial={amendStudent ? { lockId: activeLock?.classId ?? "", studentId: amendStudent.id, periodsCredited: String(bonusPeriods || 2), basis: `Post-lock amendment for ${amendStudent.roll}` } : {}}
      />

      {/* Self-healing spot disputes — private vault items that are
          amendment-ready (marks_dispute / condonation). Approving one flips
          the mark to Present and re-emits ATTENDANCE_LOCKED (AMENDMENT) so
          eligible Hall Tickets auto-unlock. Never leaked to the public feed. */}
      {(state?.privateVault ?? []).some((v) => v.amendmentReady) && (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-900/20">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <Pencil className="h-3.5 w-3.5" /> Self-healing spot disputes
          </div>
          <ul className="space-y-2">
            {(state?.privateVault ?? []).filter((v) => v.amendmentReady).map((v) => {
              const cd = slaCountdown(v);
              return (
                <li key={v.disputeId} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white/60 p-2 dark:bg-slate-900/40">
                  <div className="min-w-0 text-xs">
                    <span className="font-medium text-text-primary">{v.roll} · {v.name}</span>
                    <span className="ml-2 text-slate-500 dark:text-slate-400">{v.category}</span>
                    {cd && (
                      <span className="ml-2 inline-block rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                        {cd}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAmendStudent({ id: v.disputeId, roll: v.roll });
                      setShowAmendDrawer(true);
                    }}
                    className="rounded-md border border-amber-300 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-900/40"
                  >
                    Approve → Present
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Drill-down navigation */}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/faculty/academics" className="text-xs text-action-primary underline">Academics →</Link>
        <Link href="/faculty/attendance" className="text-xs text-action-primary underline">Attendance →</Link>
        <Link href="/faculty/marks" className="text-xs text-action-primary underline">Marks →</Link>
        <Link href="/faculty/assignments" className="text-xs text-action-primary underline">Assignments →</Link>
        <Link href="/faculty/materials" className="text-xs text-action-primary underline">Materials →</Link>
      </div>      <DrillDownNav links={ [
  { href: "/faculty/academics", label: "Academics" },
  { href: "/faculty/attendance", label: "Attendance" },
  { href: "/faculty/marks", label: "Marks" },
  { href: "/faculty/assignments", label: "Assignments" },
  { href: "/faculty/materials", label: "Materials" },
] } />

    </div>
  );
}

