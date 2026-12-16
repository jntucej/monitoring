// src/components/faculty/EvaluationsPanel.tsx
//
// CIE & Lab Marks Grid.
//   - Theory (Mid Avg + Assignments) and Lab (Day-to-Day + Lab Internal)
//     schemas read live from catalog facultyGatekeeper.evaluationSchema.
//   - Absent sentinel (-1) renders the ABSENT badge; numeric inputs clamp
//     to catalog max marks.
//   - Live regulation threshold validation (passCiePct) + Preview & Submit
//     to Exam Branch confirmation modal (outbox CIE_MARKS_FROZEN).

"use client";

import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { getAuthHeaders, cn } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import { Loader2, CheckCircle2, Save, ListChecks } from "lucide-react";
import type { FacultyGKEvalComponent } from "@/lib/faculty-gatekeeper-types";
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  facultyButtonClass,
  FACULTY_TABLE_WRAPPER,
  FACULTY_TH_CLASS,
  FACULTY_TD_CLASS,
} from "@/components/faculty/shared/FacultyUI";

type Mode = "theory" | "lab";

export default function FacultyEvaluationsPage() {
  const { state, catalog, loading } = useFacultyGatekeeper(true);
  const [mode, setMode] = useState<Mode>("theory");
  const [scores, setScores] = useState<Record<string, Record<string, string>>>({});
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const passPct = catalog?.attendancePolicy?.passCiePct ?? null;
  // catalog-driven; -1 is only the fallback when the catalog has not loaded yet
  const absentSentinel = catalog?.attendancePolicy?.absentSentinel ?? -1;
  const components: FacultyGKEvalComponent[] =
    mode === "theory"
      ? (catalog?.evaluationSchema?.theory?.components ?? [])
      : (catalog?.evaluationSchema?.lab?.components ?? []);
  const maxMarks = components.reduce((s, c) => s + (c.maxMarks || 0), 0);

  const students = useMemo(() => state?.cieMarks ?? [], [state]);

  const valueFor = (studentId: string, key: string) => scores[studentId]?.[key] ?? "";
  const setFor = (studentId: string, key: string, v: string) =>
    setScores((p) => ({ ...p, [studentId]: { ...p[studentId], [key]: v } }));

  const totals = useMemo(() => {
    const out: Record<string, { total: number; absent: boolean; clamped: boolean }> = {};
    for (const s of students) {
      let total = 0;
      let absent = false;
      let clamped = false;
      for (const c of components) {
        const raw = valueFor(s.studentId, c.key);
        if (raw === "") continue;
        const n = Number(raw);
        if (n === absentSentinel) {
          absent = true;
          continue;
        }
        const clampedV = Math.max(0, Math.min(n, c.maxMarks));
        if (clampedV !== n) clamped = true;
        total += clampedV;
      }
      out[s.studentId] = { total, absent, clamped };
    }
    return out;
  }, [students, components, scores, absentSentinel]);

  const submit = async () => {
    setSubmitting(true);
    setResultMsg(null);
    const payload = {
      examType: mode === "theory" ? "CONTINUOUS" : "INTERNAL",
      term: mode === "theory" ? "MID-1" : "LAB-1",
      marks: students.map((s) => ({
        studentId: s.studentId,
        scores: Object.fromEntries(
          components.map((c) => [
            c.key,
            valueFor(s.studentId, c.key) === ""
              ? null
              : Number(valueFor(s.studentId, c.key)),
          ]),
        ),
      })),
    };
    const res = await fetch("/api/faculty/evaluations/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    setSubmitting(false);
    setShowSubmitModal(false);
    if (res.ok) {
      setResultMsg("Marks frozen — CIE_MARKS_FROZEN relayed to the exam branch.");
      invalidateApiCache("/api/faculty/state/gatekeeper");
    } else {
      const j = await res.json().catch(() => ({}));
      setResultMsg(j.message ?? `Submit failed (${res.status}).`);
    }
  };

  if (loading && !state) {
    return (
      <FacultyCard title="CIE & Lab Marks Grid" icon={ListChecks}>
        <FacultyInlineLoading label="Loading marks grid…" />
      </FacultyCard>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Mode switcher + submit */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div
          className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Evaluation mode"
        >
          <button
            type="button"
            aria-pressed={mode === "theory"}
            onClick={() => setMode("theory")}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
              mode === "theory"
                ? "border-action-primary bg-action-primary text-white"
                : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
            )}
          >
            Theory · Mid Avg + Assignments
          </button>
          <button
            type="button"
            aria-pressed={mode === "lab"}
            onClick={() => setMode("lab")}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
              mode === "lab"
                ? "border-action-primary bg-action-primary text-white"
                : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
            )}
          >
            Lab · Day-to-Day + Lab Internal
          </button>
        </div>
        <button
          type="button"
          className={facultyButtonClass("primary", "md", "shrink-0 self-start sm:self-auto")}
          onClick={() => setShowSubmitModal(true)}
        >
          <Save className="size-4" aria-hidden="true" /> Preview &amp; Submit to Exam Branch
        </button>
      </div>

      {resultMsg && (
        <FacultyAlert tone={resultMsg.includes("failed") ? "danger" : "success"}>
          {resultMsg}
        </FacultyAlert>
      )}

      <FacultyCard
        title={mode === "theory" ? "Theory CIE Grid" : "Lab CIE Grid"}
        description={`pass threshold ${passPct ?? "—"}% · sentinel ${absentSentinel} · max ${maxMarks}`}
        icon={ListChecks}
      >
        {/* Mobile: per-student cards */}
        <ul className="space-y-3 md:hidden">
          {students.map((s) => {
            const t = totals[s.studentId] ?? { total: 0, absent: false, clamped: false };
            const pct = maxMarks > 0 ? (t.total / maxMarks) * 100 : 0;
            const verdict = t.absent
              ? { label: "ABSENT", tone: "error" as const }
              : passPct != null && pct >= passPct
                ? { label: "PASS", tone: "success" as const }
                : { label: "BELOW", tone: "dayout" as const };
            return (
              <li
                key={s.studentId}
                className="rounded-xl border border-border bg-bg-surface p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-text-primary">
                      {s.roll}
                    </div>
                    <div className="truncate text-xs text-text-muted">{s.name}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-bold tabular-nums text-text-primary">
                      {t.total}
                    </span>
                    <Badge variant={verdict.tone} className="text-[10px]">
                      {verdict.label}
                    </Badge>
                  </div>
                </div>

                {components.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {components.map((c) => (
                      <label key={c.key} className="block text-xs">
                        <span className="mb-1 block font-medium text-text-secondary">
                          {c.label} /{c.maxMarks}
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={absentSentinel}
                          max={c.maxMarks}
                          value={valueFor(s.studentId, c.key)}
                          onChange={(e) => setFor(s.studentId, c.key, e.target.value)}
                          className="min-h-11 w-full rounded-lg border border-border bg-bg-surface px-2 text-center text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
                          placeholder="—"
                        />
                        {t.clamped && valueFor(s.studentId, c.key) !== "" && (
                          <span className="mt-1 block text-[11px] text-action-warning">
                            clamped to {c.maxMarks}
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
          {students.length === 0 && (
            <li className="py-8 text-center text-sm text-text-muted">
              No marks rows for this cohort yet.
            </li>
          )}
        </ul>

        {/* Desktop: marks table */}
        <div className={cn(FACULTY_TABLE_WRAPPER, "hidden md:block")}>
          <table className="w-full min-w-[560px] text-left">
            <thead>
              <tr className="border-b border-border bg-bg-elevated">
                <th className={FACULTY_TH_CLASS}>Roll · Student</th>
                {components.map((c) => (
                  <th key={c.key} className={cn(FACULTY_TH_CLASS, "text-center")}>
                    {c.label} /{c.maxMarks}
                  </th>
                ))}
                <th className={cn(FACULTY_TH_CLASS, "text-center")}>Total</th>
                <th className={cn(FACULTY_TH_CLASS, "text-center")}>Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {students.map((s) => {
                const t = totals[s.studentId] ?? { total: 0, absent: false, clamped: false };
                const pct = maxMarks > 0 ? (t.total / maxMarks) * 100 : 0;
                const verdict = t.absent
                  ? { label: "ABSENT", tone: "error" as const }
                  : passPct != null && pct >= passPct
                    ? { label: "PASS", tone: "success" as const }
                    : { label: "BELOW", tone: "dayout" as const };
                return (
                  <tr key={s.studentId}>
                    <td className={FACULTY_TD_CLASS}>
                      <div className="font-medium">{s.roll}</div>
                      <div className="text-xs text-text-muted">{s.name}</div>
                    </td>
                    {components.map((c) => (
                      <td key={c.key} className={cn(FACULTY_TD_CLASS, "text-center")}>
                        <input
                          type="number"
                          min={absentSentinel}
                          max={c.maxMarks}
                          aria-label={`${c.label} for ${s.roll}`}
                          value={valueFor(s.studentId, c.key)}
                          onChange={(e) => setFor(s.studentId, c.key, e.target.value)}
                          className="min-h-9 w-16 rounded-lg border border-border bg-bg-surface px-1.5 text-center text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
                          placeholder="—"
                        />
                        {t.clamped && valueFor(s.studentId, c.key) !== "" && (
                          <div className="mt-0.5 text-[10px] text-action-warning">
                            clamped to {c.maxMarks}
                          </div>
                        )}
                      </td>
                    ))}
                    <td className={cn(FACULTY_TD_CLASS, "text-center font-semibold tabular-nums")}>
                      {t.total}
                    </td>
                    <td className={cn(FACULTY_TD_CLASS, "text-center")}>
                      <Badge variant={verdict.tone} className="text-[10px]">
                        {verdict.label}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
              {students.length === 0 && (
                <tr>
                  <td
                    colSpan={components.length + 3}
                    className="py-8 text-center text-sm text-text-muted"
                  >
                    No marks rows for this cohort yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </FacultyCard>

      {/* Preview & submit modal */}
      <Modal
        isOpen={showSubmitModal}
        onClose={() => setShowSubmitModal(false)}
        title="Preview & Submit to Exam Branch"
        size="md"
      >
        <div className="space-y-3 p-1">
          <div className="text-sm text-text-secondary">
            Freezing <strong>{students.length}</strong> student rows for{" "}
            <strong>
              {mode === "theory"
                ? "Theory (Mid Avg + Assignments)"
                : "Lab (Day-to-Day + Lab Internal)"}
            </strong>
            . Passing threshold: <strong>{passPct ?? "—"}%</strong>. Absent sentinel{" "}
            <code className="font-mono">{absentSentinel}</code> will render as ABSENT.
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-border bg-bg-elevated p-2 text-xs">
            {students.map((s) => {
              const t = totals[s.studentId];
              return (
                <div key={s.studentId} className="flex items-center justify-between gap-2">
                  <span className="truncate text-text-secondary">
                    {s.roll} · {s.name}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-semibold tabular-nums",
                      t?.absent ? "text-action-danger" : "text-action-success",
                    )}
                  >
                    {t?.absent ? "ABSENT" : `${t?.total ?? 0} / ${maxMarks}`}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className={facultyButtonClass("secondary", "md")}
              onClick={() => setShowSubmitModal(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={facultyButtonClass("primary", "md")}
              onClick={submit}
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              )}
              Confirm &amp; Freeze
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
