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

import React, { useMemo, useState } from "react";
import Link from "next/link";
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
  Download,
  Radio,
  PlusCircle,
} from "lucide-react";
import type { FacultyGKRegisterLock, FacultyGKPrivateVault } from "@/lib/faculty-gatekeeper-types";
import {
  FACULTY_PAGE_CLASS,
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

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

type FeedbackTone = "success" | "danger" | "warning";

export default function FacultyAttendancePage() {
  const { state, catalog, loading, refresh } = useFacultyGatekeeper(true);
  const { focusOptions } = useMyClassesFocus();
  const locks = state?.registerLocks ?? [];
  const [activeLockId, setActiveLockId] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
  const [showLockModal, setShowLockModal] = useState(false);
  const [showAmendDrawer, setShowAmendDrawer] = useState(false);
  const [amendStudent, setAmendStudent] = useState<{ id: string; roll: string } | null>(null);
  const [midTermBonus, setMidTermBonus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [resultTone, setResultTone] = useState<FeedbackTone>("success");
  const [exporting, setExporting] = useState(false);

  // Self-scoped CSV export: the faculty's own classes + their recent attendance
  // markings. Hits /api/faculty/attendance/export (server-gates to the
  // caller's classes only; a faculty with no classes gets an empty export).
  const exportMyAttendance = async () => {
    setExporting(true);
    setResultMsg(null);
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
      setResultTone("danger");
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
    try {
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
      setShowLockModal(false);
      if (res.ok) {
        setResultTone("success");
        setResultMsg("ATTENDANCE_LOCKED — register sealed, outbox relayed.");
        invalidateApiCache("/api/faculty/state/gatekeeper");
        await refresh();
      } else {
        const j = await res.json().catch(() => ({}));
        setResultTone("danger");
        setResultMsg(
          (j.error?.message as string | undefined) ??
            (j.message as string | undefined) ??
            `Lock failed (${res.status}).`,
        );
      }
    } catch {
      setShowLockModal(false);
      setResultTone("danger");
      setResultMsg("Lock failed — try again.");
    } finally {
      setBusy(false);
    }
  };

  const markStudent = async (studentId: string, field: "present" | "absent") => {
    if (!activeLock) return;
    const key = `${studentId}:${field}`;
    setRowBusy(key);
    setResultMsg(null);
    try {
      const res = await fetch(
        `/api/faculty/attendance/roster/${encodeURIComponent(studentId)}`,
        {
          method: "PATCH",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
            "x-csrf-token": "csrf",
          },
          body: JSON.stringify({ field, classId: activeLock.classId }),
        },
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(
          (j.error?.message as string | undefined) ??
            (j.message as string | undefined) ??
            `HTTP ${res.status}`,
        );
      }
      invalidateApiCache("/api/faculty/state/gatekeeper");
      await refresh();
    } catch (e) {
      setResultTone("danger");
      setResultMsg(e instanceof Error ? e.message : "Could not update attendance.");
    } finally {
      setRowBusy(null);
    }
  };

  if (loading && !state) {
    return (
      <div className={FACULTY_PAGE_CLASS}>
        <FacultyCard>
          <FacultyInlineLoading label="Loading registers…" />
        </FacultyCard>
      </div>
    );
  }

  return (
    <div className={FACULTY_PAGE_CLASS}>
      <FacultyPageHeader
        title="Attendance"
        subtitle="Take attendance, run a live room session, lock the fortnight register, and export your class history."
        icon={ClipboardCheck}
        actions={
          <>
            <Link
              href="/faculty/attendance/take"
              className={facultyButtonClass("secondary", "md")}
            >
              <PlusCircle className="size-4" aria-hidden="true" />
              Take attendance
            </Link>
            <Link
              href="/faculty/attendance/live"
              className={facultyButtonClass("primary", "md")}
            >
              <Radio className="size-4" aria-hidden="true" />
              Live session
            </Link>
            <button
              type="button"
              onClick={() => void exportMyAttendance()}
              disabled={exporting}
              className={facultyButtonClass("secondary", "md")}
            >
              {exporting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              {exporting ? "Exporting…" : "Export CSV"}
            </button>
          </>
        }
      />

      <FacultyAlert tone="info">
        Live attendance sessions let students confirm presence, then reconcile the room
        count against the roster before finalizing exact in/out records.
      </FacultyAlert>

      {/* Section switcher */}
      <section aria-label="Assigned registers" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-text-primary">Registers</h2>
          {locks.length > 0 && (
            <span className="text-xs text-text-muted">
              {locks.length} assigned register{locks.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
        {locks.length === 0 ? (
          <FacultyAlert tone="info">No assigned registers.</FacultyAlert>
        ) : (
          <div className="flex flex-wrap gap-2">
            {locks.map((l) => {
              const active = activeLock?.classId === l.classId;
              const periodNo = Number(l.periodLabel.replace(/\D/g, "") || 0);
              return (
                <div key={l.classId + l.periodLabel} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setActiveLockId(l.classId);
                      setSubjectFilter(null);
                    }}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
                      active
                        ? "border-action-primary bg-action-primary text-white"
                        : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
                    )}
                  >
                    <span>{l.classLabel}</span>
                    <Badge
                      variant={l.lockStatus === "LOCKED" ? "success" : "dayout"}
                      dot={false}
                      className={cn(
                        "px-1.5 text-[10px]",
                        active && "bg-white/15 text-white",
                      )}
                    >
                      {l.lockStatus === "LOCKED" ? "LOCKED" : "OPEN"}
                    </Badge>
                  </button>
                  {periodNo > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const params = new URLSearchParams({
                          class_id: l.classId,
                          period: String(periodNo),
                          days: "30",
                        });
                        void fetch(`/api/faculty/attendance/export?${params.toString()}`, {
                          headers: getAuthHeaders(),
                        }).then(async (res) => {
                          if (!res.ok) return;
                          const blob = await res.blob();
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = `attendance-${l.classLabel.replace(/\s+/g, "-")}-p${periodNo}-${new Date().toISOString().slice(0, 10)}.csv`;
                          a.click();
                          URL.revokeObjectURL(url);
                        });
                      }}
                      className={cn(
                        "min-h-11 rounded-full px-2 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
                        "border border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
                      )}
                      title={`Download Period ${periodNo} CSV`}
                      aria-label={`Download Period ${periodNo} CSV`}
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {activeLock && (
        <FacultyCard
          title={`${activeLock.classLabel} · ${activeLock.periodLabel}`}
          description={
            <span className="flex flex-wrap items-center gap-2">
              <Badge
                variant={activeLock.lockStatus === "LOCKED" ? "success" : "dayout"}
                dot={false}
              >
                {activeLock.lockStatus === "LOCKED" ? "LOCKED" : "OPEN"}
              </Badge>
              {activeLock.amendmentCount > 0 && (
                <span>{activeLock.amendmentCount} amendment(s)</span>
              )}
            </span>
          }
          icon={ClipboardCheck}
          action={
            activeLock.lockStatus === "OPEN" ? (
              <button
                type="button"
                onClick={() => setShowLockModal(true)}
                className={facultyButtonClass("primary", "md")}
              >
                <Lock className="size-4" aria-hidden="true" />
                Lock Fortnight Register
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAmendDrawer(true)}
                className={facultyButtonClass("secondary", "md")}
              >
                <Pencil className="size-4" aria-hidden="true" />
                Amend Locked Record
              </button>
            )
          }
        >
          <div className="space-y-4">
            {resultMsg && (
              <FacultyAlert tone={resultTone}>{resultMsg}</FacultyAlert>
            )}

            {/* Subject scope for this register (multiple subjects × multiple classes) */}
            {activeSubjects.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-bg-elevated p-2">
                <span className="px-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  Grading in
                </span>
                <button
                  type="button"
                  aria-pressed={subjectFilter === null}
                  onClick={() => setSubjectFilter(null)}
                  className={cn(
                    "min-h-11 rounded-full px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
                    subjectFilter === null
                      ? "bg-action-primary text-white"
                      : "border border-border bg-bg-surface text-text-secondary hover:bg-bg-surface/80",
                  )}
                >
                  All subjects
                </button>
                {activeSubjects.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={subjectFilter === s}
                    onClick={() => setSubjectFilter(s)}
                    className={cn(
                      "min-h-11 rounded-full px-3 font-mono text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
                      subjectFilter === s
                        ? "bg-action-primary text-white"
                        : "border border-border bg-bg-surface text-text-secondary hover:bg-bg-surface/80",
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {/* Mid-Term +N Periods switch (catalog-driven) */}
            <div className="flex flex-col gap-2 rounded-xl border border-border bg-bg-elevated px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-xs">
                <div className="font-semibold text-text-primary">
                  Mid-Term +{bonusPeriods} Periods Credit
                </div>
                <div className="mt-0.5 break-words text-[11px] text-text-muted">
                  catalog.attendance_policy.mid_term_bonus_periods = {bonusPeriods}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={midTermBonus}
                aria-label="Apply mid-term bonus periods"
                onClick={() => setMidTermBonus((v) => !v)}
                className="inline-flex min-h-11 shrink-0 items-center self-start rounded-lg px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 sm:self-auto"
              >
                <span
                  className={cn(
                    "relative inline-flex h-7 w-12 items-center rounded-full transition-colors",
                    midTermBonus ? "bg-action-success" : "bg-border-strong",
                  )}
                >
                  <span
                    className={cn(
                      "absolute left-1 size-5 rounded-full bg-white shadow-sm transition-transform",
                      midTermBonus && "translate-x-5",
                    )}
                  />
                </span>
              </button>
            </div>

            {/* Roster grid */}
            <div className="space-y-2">
              {visibleRoster.map((s) => {
                const v = hallTicketVerdict(s.pct, minCiePct, condonationPct);
                const presentBusy = rowBusy === `${s.studentId}:present`;
                const absentBusy = rowBusy === `${s.studentId}:absent`;
                return (
                  <div
                    key={s.studentId}
                    className="flex flex-col gap-3 rounded-xl border border-border bg-bg-surface p-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <ClipboardCheck
                        className="mt-0.5 size-4 shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="break-words text-sm font-semibold text-text-primary">
                          {s.roll} · {s.name}
                        </div>
                        {s.pct != null && (
                          <div className="mt-1.5 flex items-center gap-2">
                            <Percent className="size-3 shrink-0 text-text-muted" aria-hidden="true" />
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-bg-elevated">
                              <div
                                className={cn(
                                  "h-full rounded-full",
                                  v.tone === "success"
                                    ? "bg-action-success"
                                    : v.tone === "warning"
                                      ? "bg-action-warning"
                                      : "bg-action-danger",
                                )}
                                style={{ width: `${Math.min(100, s.pct)}%` }}
                              />
                            </div>
                            <span className="text-[11px] tabular-nums text-text-muted">
                              {s.pct}%
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          v.tone === "success"
                            ? "success"
                            : v.tone === "warning"
                              ? "dayout"
                              : "error"
                        }
                        dot={false}
                        className="text-[10px]"
                      >
                        {s.absent ? "ABSENT" : v.label}
                      </Badge>
                      {activeLock.lockStatus === "LOCKED" ? (
                        <button
                          type="button"
                          className={facultyButtonClass(
                            "secondary",
                            "md",
                            "min-h-11 px-3",
                          )}
                          onClick={() => {
                            setAmendStudent({ id: s.studentId, roll: s.roll ?? "" });
                            setShowAmendDrawer(true);
                          }}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          Amend
                        </button>
                      ) : (
                        <div className="flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            disabled={rowBusy !== null}
                            onClick={() => void markStudent(s.studentId, "present")}
                            className={facultyButtonClass(
                              "success",
                              "md",
                              "min-h-11 min-w-11 px-3",
                            )}
                            aria-label={`Mark ${s.name} present`}
                            title="Mark present"
                          >
                            {presentBusy ? (
                              <Loader2
                                className="size-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              "P"
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={rowBusy !== null}
                            onClick={() => void markStudent(s.studentId, "absent")}
                            className={facultyButtonClass(
                              "danger",
                              "md",
                              "min-h-11 min-w-11 px-3",
                            )}
                            aria-label={`Mark ${s.name} absent`}
                            title="Mark absent"
                          >
                            {absentBusy ? (
                              <Loader2
                                className="size-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              "A"
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {visibleRoster.length === 0 && (
                <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-text-secondary">
                  No roster data yet for this register.
                </div>
              )}
            </div>
          </div>
        </FacultyCard>
      )}

      {/* Lock confirmation modal */}
      <Modal
        isOpen={showLockModal}
        onClose={() => setShowLockModal(false)}
        title="Lock Fortnight Register"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-secondary">
            Sealing{" "}
            <strong className="text-text-primary">
              {activeLock?.classLabel} · {activeLock?.periodLabel}
            </strong>{" "}
            emits <code className="font-mono text-xs">ATTENDANCE_LOCKED</code> to the
            domain outbox.
            {midTermBonus && bonusPeriods > 0 && (
              <span className="mt-1 block font-medium text-action-warning">
                +{bonusPeriods} Mid-Term periods will be credited.
              </span>
            )}
          </p>
          <p className="text-xs text-text-muted">
            Locked registers only accept self-healing amendments.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setShowLockModal(false)}
              className={facultyButtonClass("ghost", "md")}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirmLock()}
              disabled={busy}
              className={facultyButtonClass("primary", "md")}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              )}
              Confirm Lock
            </button>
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
        initial={
          amendStudent
            ? {
                lockId: activeLock?.classId ?? "",
                studentId: amendStudent.id,
                periodsCredited: String(bonusPeriods || 2),
                basis: `Post-lock amendment for ${amendStudent.roll}`,
              }
            : {}
        }
      />

      {/* Self-healing spot disputes — private vault items that are
          amendment-ready (marks_dispute / condonation). Approving one flips
          the mark to Present and re-emits ATTENDANCE_LOCKED (AMENDMENT) so
          eligible Hall Tickets auto-unlock. Never leaked to the public feed. */}
      {(state?.privateVault ?? []).some((v) => v.amendmentReady) && (
        <FacultyCard
          title="Self-healing spot disputes"
          icon={Pencil}
          className="border-action-warning/40"
          flush
        >
          <ul className="divide-y divide-border">
            {(state?.privateVault ?? [])
              .filter((v) => v.amendmentReady)
              .map((v) => {
                const cd = slaCountdown(v);
                return (
                  <li
                    key={v.disputeId}
                    className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4"
                  >
                    <div className="min-w-0 text-xs">
                      <span className="font-semibold text-text-primary">
                        {v.roll} · {v.name}
                      </span>
                      <span className="ml-2 text-text-muted">{v.category}</span>
                      {cd && (
                        <span className="ml-2 inline-block rounded bg-action-danger/10 px-1.5 py-0.5 font-mono text-[10px] text-action-danger">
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
                      className={facultyButtonClass(
                        "secondary",
                        "md",
                        "min-h-11 shrink-0 self-start sm:self-auto",
                      )}
                    >
                      Approve → Present
                    </button>
                  </li>
                );
              })}
          </ul>
        </FacultyCard>
      )}
    </div>
  );
}
