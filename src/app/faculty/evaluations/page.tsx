// src/app/faculty/evaluations/page.tsx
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { getAuthHeaders, cn } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import { Loader2, CheckCircle2, Save } from "lucide-react";
import type { FacultyGKEvalComponent } from "@/lib/faculty-gatekeeper-types";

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
        if (n === absentSentinel) { absent = true; continue; }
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
          components.map((c) => [c.key, valueFor(s.studentId, c.key) === "" ? null : Number(valueFor(s.studentId, c.key))]),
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
      <div className="flex items-center gap-2 py-20 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading marks grid…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4">
      {/* Mode switcher + submit */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMode("theory")}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-medium",
              mode === "theory" ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900" : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300",
            )}
          >
            Theory · Mid Avg + Assignments
          </button>
          <button
            onClick={() => setMode("lab")}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-medium",
              mode === "lab" ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900" : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300",
            )}
          >
            Lab · Day-to-Day + Lab Internal
          </button>
        </div>
        <Button size="sm" onClick={() => setShowSubmitModal(true)}>
          <Save className="h-3.5 w-3.5" /> Preview & Submit to Exam Branch
        </Button>
      </div>

      {resultMsg && (
        <div className={cn("rounded-lg px-3 py-2 text-xs font-medium", resultMsg.includes("failed") ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700")}>
          {resultMsg}
        </div>
      )}

      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold">
            {mode === "theory" ? "Theory CIE Grid" : "Lab CIE Grid"}
            <span className="ml-2 text-[11px] font-normal text-slate-400">
              pass threshold {passPct ?? "—"}% · sentinel {absentSentinel}
            </span>
          </CardTitle>
          <div className="text-[10px] text-slate-400">max {maxMarks}</div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-400 dark:border-slate-700">
                  <th className="py-2 pr-3">Roll · Student</th>
                  {components.map((c) => (
                    <th key={c.key} className="px-2 py-2 text-center">{c.label} /{c.maxMarks}</th>
                  ))}
                  <th className="px-2 py-2 text-center">Total</th>
                  <th className="px-2 py-2 text-center">Verdict</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => {
                  const t = totals[s.studentId] ?? { total: 0, absent: false, clamped: false };
                  const pct = maxMarks > 0 ? (t.total / maxMarks) * 100 : 0;
                  const verdict = t.absent
                    ? { label: "ABSENT", tone: "error" as const }
                    : passPct != null && pct >= passPct
                      ? { label: "PASS", tone: "success" as const }
                      : { label: "BELOW", tone: "dayout" as const };
                  return (
                    <tr key={s.studentId} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                      <td className="py-2 pr-3">
                        <div className="font-medium">{s.roll}</div>
                        <div className="text-[10px] text-slate-400">{s.name}</div>
                      </td>
                      {components.map((c) => (
                        <td key={c.key} className="px-2 py-2 text-center">
                          <Input
                            type="number"
                            min={absentSentinel}
                            max={c.maxMarks}
                            value={valueFor(s.studentId, c.key)}
                            onChange={(e) => setFor(s.studentId, c.key, e.target.value)}
                            className="h-7 w-16 px-1.5 text-center text-xs"
                            placeholder="—"
                          />
                          {t.clamped && valueFor(s.studentId, c.key) !== "" && (
                            <div className="mt-0.5 text-[9px] text-amber-600">clamped to {c.maxMarks}</div>
                          )}
                        </td>
                      ))}
                      <td className="px-2 py-2 text-center font-semibold">{t.total}</td>
                      <td className="px-2 py-2 text-center">
                        <Badge variant={verdict.tone} className="text-[9px]">
                          {verdict.label}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
                {students.length === 0 && (
                  <tr>
                    <td colSpan={components.length + 3} className="py-8 text-center text-xs text-slate-400">
                      No marks rows for this cohort yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Preview & submit modal */}
      <Modal isOpen={showSubmitModal} onClose={() => setShowSubmitModal(false)} title="Preview & Submit to Exam Branch" size="md">
        <div className="space-y-3 p-1">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Freezing <strong>{students.length}</strong> student rows for{" "}
            <strong>{mode === "theory" ? "Theory (Mid Avg + Assignments)" : "Lab (Day-to-Day + Lab Internal)"}</strong>.
            Passing threshold: <strong>{passPct ?? "—"}%</strong>.
            Absent sentinel <code className="font-mono">{absentSentinel}</code> will render as ABSENT.
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-2 text-[11px] dark:bg-slate-900/60">
            {students.map((s) => {
              const t = totals[s.studentId];
              return (
                <div key={s.studentId} className="flex items-center justify-between">
                  <span>{s.roll} · {s.name}</span>
                  <span className={cn("font-semibold", t?.absent ? "text-rose-600" : "text-emerald-600")}>
                    {t?.absent ? "ABSENT" : `${t?.total ?? 0} / ${maxMarks}`}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowSubmitModal(false)}>Cancel</Button>
            <Button size="sm" onClick={submit} disabled={submitting}>
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Confirm & Freeze
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
