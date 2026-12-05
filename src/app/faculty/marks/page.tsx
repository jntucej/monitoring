"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /faculty/marks — CIE / internal marks entry.
 *
 * Real vertical slice over /api/faculty/marks:
 *   GET  my-class/:id      → the class roster (students + roll numbers)
 *   GET  /api/faculty/marks → previously entered marks for my classes
 *   POST /api/faculty/marks → save DRAFT scores
 *   POST /api/faculty/marks/submit → lock the exam window for my classes
 *
 * Scope is enforced server-side (only the caller's assigned classes). The
 * page never invents a roster or a score: every row comes from the roster and
 * every existing mark from the API.
 */
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useUrlState } from "@/hooks/useUrlState";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { postJson } from "@/lib/utils";
import { CheckCircle2, Loader2, Lock, Save, Users } from "lucide-react";

interface MyClassResp {
  success: boolean;
  data: {
    classRow: { id: string; name: string | null; year: number; section: string };
    students: { id: string; name: string; roll: string | null }[];
    totalStudents: number;
  };
}

interface MarkRow {
  id: string;
  student_id: string;
  roll: string | null;
  name: string | null;
  subject_code: string | null;
  exam_type: string;
  academic_year: number;
  term: string | null;
  max_marks: string | number;
  score: string | number | null;
  status: string;
}

interface MarksResp {
  success: boolean;
  data: { marks: MarkRow[] };
}

const EXAM_TYPES = [
  { value: "INTERNAL", label: "Internal (Mid-Sem)" },
  { value: "CONTINUOUS", label: "Continuous Assessment" },
  { value: "EXTERNAL", label: "External" },
] as const;

export default function FacultyMarksPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading marks…
        </div>
      }
    >
      <MarksInner />
    </React.Suspense>
  );
}

function MarksInner() {
  const { focusOptions, loading: classesLoading } = useMyClassesFocus();

  const [classId, setClassId] = useUrlState("classId");
  const [subjectCode, setSubjectCode] = useState("");
  const [examType, setExamType] = useState<string>("INTERNAL");
  const [academicYear, setAcademicYear] = useState(new Date().getFullYear());
  const [term, setTerm] = useState("");
  const [maxMarks, setMaxMarks] = useState(30);
  const [maxTouched, setMaxTouched] = useState(false);

  // Only user edits live in state; values for untouched students fall through
  // to the mark returned by the API. This avoids a load-effect that would
  // clobber typing on every background refresh.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | "lock" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The first real class is the default without copying it into state.
  const selectedClassId = classId || focusOptions[0]?.classId || "";

  const selected = useMemo(
    () => focusOptions.find((o) => o.classId === selectedClassId) ?? null,
    [focusOptions, selectedClassId],
  );

  // A subject code only applies while it belongs to the selected class.
  const subject = useMemo(() => {
    if (!selected) return subjectCode;
    if (subjectCode && selected.subjects.includes(subjectCode)) return subjectCode;
    return selected.subjects[0] ?? subjectCode;
  }, [selected, subjectCode]);

  const roster = useApiResource<MyClassResp>(
    selectedClassId ? `/api/faculty/my-class/${encodeURIComponent(selectedClassId)}` : null,
    { ttlMs: 30_000 },
  );
  const marks = useApiResource<MarksResp>(
    selectedClassId ? `/api/faculty/marks?classId=${encodeURIComponent(selectedClassId)}` : null,
    { ttlMs: 15_000 },
  );

  const students = roster.data?.data?.students ?? [];

  const existing = useMemo(() => {
    const rows = marks.data?.data?.marks ?? [];
    const map = new Map<string, MarkRow>();
    for (const row of rows) {
      if (row.exam_type !== examType) continue;
      if (Number(row.academic_year) !== Number(academicYear)) continue;
      if (subject && (row.subject_code ?? "") !== subject) continue;
      if (term && (row.term ?? "") !== term) continue;
      map.set(row.student_id, row);
    }
    return map;
  }, [marks.data, examType, academicYear, subject, term]);

  // Displayed value: the faculty's edit if present, else the stored score.
  const valueFor = (studentId: string): string => {
    const edited = edits[studentId];
    if (edited !== undefined) return edited;
    const row = existing.get(studentId);
    return row?.score != null ? String(row.score) : "";
  };

  const firstExisting = existing.values().next().value as MarkRow | undefined;
  const sheetMax = maxTouched
    ? maxMarks
    : firstExisting && Number(firstExisting.max_marks) > 0
      ? Number(firstExisting.max_marks)
      : maxMarks;

  /** Deep link into one student's mark history, preserving the exam window. */
  const studentHref = (studentId: string) => {
    const sp = new URLSearchParams({
      classId: selectedClassId,
      examType,
      academicYear: String(academicYear),
    });
    if (subject) sp.set("subject", subject);
    if (term) sp.set("term", term);
    return `/faculty/marks/student/${encodeURIComponent(studentId)}?${sp.toString()}`;
  };

  const enteredCount = students.filter((s) => valueFor(s.id).trim() !== "").length;
  const lockedCount = students.filter((s) => existing.get(s.id)?.status === "LOCKED").length;
  const allLocked = students.length > 0 && lockedCount === students.length;

  /** Clear per-sheet edits when the exam window changes. */
  const resetEdits = () => setEdits({});

  const save = async () => {
    setError(null);
    setMessage(null);
    const entries = students
      .map((s) => ({ studentId: s.id, raw: valueFor(s.id).trim() }))
      .filter((e) => e.raw !== "")
      .map((e) => ({ studentId: e.studentId, score: Number(e.raw), maxMarks: sheetMax }));

    if (!selectedClassId) { setError("Pick a class first."); return; }
    if (!subject.trim()) { setError("Pick or type a subject code."); return; }
    if (entries.length === 0) { setError("Enter at least one score."); return; }
    const invalid = entries.find((e) => !Number.isFinite(e.score) || e.score < 0 || e.score > sheetMax);
    if (invalid) { setError(`Scores must be between 0 and ${sheetMax}.`); return; }

    setBusy("save");
    try {
      await postJson("/api/faculty/marks", {
        classId: selectedClassId,
        subjectCode: subject.trim(),
        examType,
        academicYear,
        term: term || undefined,
        entries,
      });
      setMessage(`Saved ${entries.length} draft score(s).`);
      setEdits({});
      await marks.refresh();
      invalidateApiCache("/api/faculty/state/gatekeeper");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save marks");
    } finally {
      setBusy(null);
    }
  };

  const lock = async () => {
    if (!window.confirm(`Lock ${examType} marks for ${academicYear}? Locked marks need an academic controller to correct.`)) return;
    setBusy("lock");
    setError(null);
    setMessage(null);
    try {
      await postJson("/api/faculty/marks/submit", {
        examType,
        academicYear,
        term: term || undefined,
      });
      setMessage(`Locked the ${examType} window for ${academicYear}.`);
      await marks.refresh();
      invalidateApiCache("/api/faculty/state/gatekeeper");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not lock marks");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "CIE Marks" },
        ]}
      />
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">CIE &amp; internal marks</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Enter scores for your classes, then lock the exam window when the sheet is final.
          </p>
        </div>
        <Link href="/faculty/evaluations" className="text-sm text-sky-600 hover:underline">
          Evaluation summary →
        </Link>
      </header>

      <Card>
        <CardHeader><CardTitle className="text-base">Exam window</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {classesLoading ? (
            <p className="text-sm text-text-secondary">Loading your classes…</p>
          ) : focusOptions.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No classes are assigned to you yet. Ask your HOD to assign a class before entering marks.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs text-text-secondary">
                Class
                <select
                  value={selectedClassId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setSubjectCode("");
                    resetEdits();
                  }}
                  className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary"
                >
                  {focusOptions.map((o) => (
                    <option key={o.classId} value={o.classId}>{o.className}</option>
                  ))}
                </select>
              </label>

              <label className="text-xs text-text-secondary">
                Subject
                {selected && selected.subjects.length > 0 ? (
                  <select
                    value={subject}
                    onChange={(e) => { setSubjectCode(e.target.value); resetEdits(); }}
                    className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary"
                  >
                    {selected.subjects.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                ) : (
                  <Input
                    value={subject}
                    onChange={(e) => { setSubjectCode(e.target.value.toUpperCase()); resetEdits(); }}
                    placeholder="e.g. DS"
                    className="mt-1"
                  />
                )}
              </label>

              <label className="text-xs text-text-secondary">
                Exam type
                <select
                  value={examType}
                  onChange={(e) => { setExamType(e.target.value); resetEdits(); }}
                  className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary"
                >
                  {EXAM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </label>

              <label className="text-xs text-text-secondary">
                Academic year
                <Input
                  type="number"
                  value={academicYear}
                  onChange={(e) => { setAcademicYear(Number(e.target.value) || new Date().getFullYear()); resetEdits(); }}
                  className="mt-1"
                />
              </label>

              <label className="text-xs text-text-secondary">
                Term (optional)
                <Input
                  value={term}
                  onChange={(e) => { setTerm(e.target.value); resetEdits(); }}
                  placeholder="e.g. MID-1"
                  className="mt-1"
                />
              </label>

              <label className="text-xs text-text-secondary">
                Max marks
                <Input
                  type="number"
                  min={1}
                  value={sheetMax}
                  onChange={(e) => {
                    setMaxMarks(Math.max(1, Number(e.target.value) || 1));
                    setMaxTouched(true);
                  }}
                  className="mt-1"
                />
              </label>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedClassId && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4" /> Roster ({students.length})
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
              <span>{enteredCount} entered</span>
              {lockedCount > 0 && <span>· {lockedCount} locked</span>}
              <Button size="sm" onClick={save} disabled={busy !== null || allLocked || students.length === 0}>
                {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save drafts
              </Button>
              <Button size="sm" variant="danger" onClick={lock} disabled={busy !== null || (lockedCount === 0 && enteredCount === 0)}>
                {busy === "lock" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
                Lock window
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {message && (
              <p className="mb-2 flex items-center gap-1.5 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4" /> {message}
              </p>
            )}
            {error && <p className="mb-2 text-sm text-rose-600">{error}</p>}
            {roster.error && (
              <p className="mb-2 text-sm text-amber-700">
                Roster unavailable ({roster.error}). Marks cannot be entered until the class roster loads.
              </p>
            )}
            {marks.error && (
              <p className="mb-2 text-sm text-amber-700">Existing marks unavailable ({marks.error}).</p>
            )}

            {roster.loading || marks.loading ? (
              <p className="py-4 text-center text-sm text-text-secondary">Loading roster and marks…</p>
            ) : students.length === 0 ? (
              <p className="py-4 text-center text-sm text-text-secondary">
                No students are on this class roster yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-text-secondary">
                      <th className="py-2 pr-2">Student</th>
                      <th className="py-2 pr-2">Roll</th>
                      <th className="py-2 pr-2">Status</th>
                      <th className="w-40 py-2 text-right">Score / {sheetMax}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {students.map((s) => {
                      const row = existing.get(s.id);
                      const status = row?.status;
                      return (
                        <tr key={s.id}>
                          <td className="py-2 pr-2">
                            <Link
                              href={studentHref(s.id)}
                              className="font-medium text-text-primary underline-offset-2 hover:text-sky-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-primary"
                            >
                              {s.name}
                            </Link>
                          </td>
                          <td className="py-2 pr-2 font-mono text-xs text-text-secondary">{s.roll ?? "—"}</td>
                          <td className="py-2 pr-2">
                            {status ? (
                              <Badge variant={status === "LOCKED" ? "offline" : status === "PUBLISHED" ? "success" : "dayout"}>
                                {status}
                              </Badge>
                            ) : (
                              <span className="text-xs text-text-muted">Not entered</span>
                            )}
                          </td>
                          <td className="py-2 text-right">
                            <Input
                              type="number"
                              min={0}
                              max={sheetMax}
                              value={valueFor(s.id)}
                              onChange={(e) => setEdits((prev) => ({ ...prev, [s.id]: e.target.value }))}
                              disabled={status === "LOCKED"}
                              placeholder="—"
                              aria-label={`Score for ${s.name}`}
                              className="ml-auto w-24 text-right"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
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
