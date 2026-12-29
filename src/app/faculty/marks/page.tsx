"use client";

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
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useUrlState } from "@/hooks/useUrlState";
import { postJson, authFetch } from "@/lib/utils";
import { CheckCircle2, Loader2, Lock, Save, Send, Upload, Users } from "lucide-react";
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FacultyStatCard,
  FACULTY_PAGE_CLASS,
  FACULTY_TABLE_WRAPPER,
  FACULTY_TH_CLASS,
  FACULTY_TD_CLASS,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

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

const SELECT_CLASS =
  "min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring";

export default function FacultyMarksPage() {
  return (
    <React.Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyInlineLoading label="Loading marks…" />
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
  const [busy, setBusy] = useState<"save" | "lock" | "publish" | "import" | null>(null);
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

    if (!selectedClassId) {
      setError("Pick a class first.");
      return;
    }
    if (!subject.trim()) {
      setError("Pick or type a subject code.");
      return;
    }
    if (entries.length === 0) {
      setError("Enter at least one score.");
      return;
    }
    const invalid = entries.find(
      (e) => !Number.isFinite(e.score) || e.score < 0 || e.score > sheetMax,
    );
    if (invalid) {
      setError(`Scores must be between 0 and ${sheetMax}.`);
      return;
    }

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
    if (
      !window.confirm(
        `Lock ${examType} marks for ${academicYear}? Locked marks need an academic controller to correct.`,
      )
    )
      return;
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

  // Publish the window: lock DRAFT marks AND fan out a `marks.published`
  // notification to every affected student (/api/faculty/marks/publish).
  const publish = async () => {
    if (
      !window.confirm(
        `Publish ${examType} marks for ${academicYear}? Students are notified and the sheet locks.`,
      )
    )
      return;
    setBusy("publish");
    setError(null);
    setMessage(null);
    try {
      const res = await postJson("/api/faculty/marks/publish", {
        examType,
        academicYear,
        term: term || undefined,
        subjectCode: subject.trim() || undefined,
      });
      const data = (res.data ?? {}) as { published?: number; notified?: number };
      const published = Number(data.published ?? 0);
      const notified = Number(data.notified ?? 0);
      setMessage(
        published > 0
          ? `Published ${published} mark(s); notified ${notified} student(s).`
          : "No DRAFT marks to publish for this window.",
      );
      await marks.refresh();
      invalidateApiCache("/api/faculty/state/gatekeeper");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not publish marks");
    } finally {
      setBusy(null);
    }
  };

  // CSV bulk import (/api/faculty/marks/import). The route reads a RAW CSV
  // body (not JSON): roll,subject,exam_type,score,max,term — upserted as DRAFT.
  const importCsv = async (file: File) => {
    setBusy("import");
    setError(null);
    setMessage(null);
    try {
      const text = await file.text();
      const res = await authFetch("/api/faculty/marks/import", {
        method: "POST",
        body: text,
      });
      const json = (await res.json().catch(() => null)) as
        | { success?: boolean; data?: { inserted?: number; skipped?: number }; error?: { message?: string } | string }
        | null;
      if (!res.ok || json?.success === false) {
        const msg =
          typeof json?.error === "string"
            ? json.error
            : json?.error?.message ?? `HTTP ${res.status}`;
        throw new Error(msg);
      }
      const inserted = Number(json?.data?.inserted ?? 0);
      const skipped = Number(json?.data?.skipped ?? 0);
      setMessage(
        `Imported ${inserted} mark(s)${skipped > 0 ? `, ${skipped} skipped` : ""}.`,
      );
      await marks.refresh();
      invalidateApiCache("/api/faculty/state/gatekeeper");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not import marks");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={`${FACULTY_PAGE_CLASS} max-w-5xl`}>
      <Breadcrumbs
        items={[{ label: "Workbench", href: "/faculty" }, { label: "CIE Marks" }]}
      />

      <FacultyPageHeader
        title="CIE & internal marks"
        subtitle="Enter scores for your classes, then lock the exam window when the sheet is final."
        icon={Users}
        actions={
          <Link
            href="/faculty/academics#evaluations"
            className={facultyButtonClass("secondary", "md")}
          >
            Evaluation summary →
          </Link>
        }
      />

      <FacultyCard title="Exam window" icon={Users}>
        {classesLoading ? (
          <FacultyInlineLoading label="Loading your classes…" />
        ) : focusOptions.length === 0 ? (
          <p className="text-sm text-text-secondary">
            No classes are assigned to you yet. Ask your HOD to assign a class before
            entering marks.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-xs font-semibold text-text-secondary">
              Class
              <select
                value={selectedClassId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setSubjectCode("");
                  resetEdits();
                }}
                className={`mt-1.5 ${SELECT_CLASS}`}
              >
                {focusOptions.map((o) => (
                  <option key={o.classId} value={o.classId}>
                    {o.className}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-text-secondary">
              Subject
              {selected && selected.subjects.length > 0 ? (
                <select
                  value={subject}
                  onChange={(e) => {
                    setSubjectCode(e.target.value);
                    resetEdits();
                  }}
                  className={`mt-1.5 ${SELECT_CLASS}`}
                >
                  {selected.subjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={subject}
                  onChange={(e) => {
                    setSubjectCode(e.target.value.toUpperCase());
                    resetEdits();
                  }}
                  placeholder="e.g. DS"
                  className={`mt-1.5 ${SELECT_CLASS}`}
                />
              )}
            </label>

            <label className="block text-xs font-semibold text-text-secondary">
              Exam type
              <select
                value={examType}
                onChange={(e) => {
                  setExamType(e.target.value);
                  resetEdits();
                }}
                className={`mt-1.5 ${SELECT_CLASS}`}
              >
                {EXAM_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-text-secondary">
              Academic year
              <input
                type="number"
                inputMode="numeric"
                value={academicYear}
                onChange={(e) => {
                  setAcademicYear(Number(e.target.value) || new Date().getFullYear());
                  resetEdits();
                }}
                className={`mt-1.5 ${SELECT_CLASS}`}
              />
            </label>

            <label className="block text-xs font-semibold text-text-secondary">
              Term (optional)
              <input
                value={term}
                onChange={(e) => {
                  setTerm(e.target.value);
                  resetEdits();
                }}
                placeholder="e.g. MID-1"
                className={`mt-1.5 ${SELECT_CLASS}`}
              />
            </label>

            <label className="block text-xs font-semibold text-text-secondary">
              Max marks
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={sheetMax}
                onChange={(e) => {
                  setMaxMarks(Math.max(1, Number(e.target.value) || 1));
                  setMaxTouched(true);
                }}
                className={`mt-1.5 ${SELECT_CLASS}`}
              />
            </label>
          </div>
        )}
      </FacultyCard>

      {selectedClassId && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FacultyStatCard
              label="Roster"
              value={students.length}
              loading={roster.loading}
              icon={Users}
            />
            <FacultyStatCard
              label="Entered"
              value={enteredCount}
              tone="info"
              helper={`max ${sheetMax} marks`}
            />
            <FacultyStatCard
              label="Locked"
              value={lockedCount}
              tone={lockedCount > 0 ? "warning" : "default"}
            />
          </div>

          <FacultyCard
            title={`Roster (${students.length})`}
            description={`${enteredCount} entered${lockedCount > 0 ? ` · ${lockedCount} locked` : ""}`}
            icon={Users}
            action={
              <>
                <button
                  type="button"
                  onClick={save}
                  disabled={busy !== null || allLocked || students.length === 0}
                  className={facultyButtonClass("primary", "md")}
                >
                  {busy === "save" ? (
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Save className="size-4" aria-hidden="true" />
                  )}
                  Save drafts
                </button>
                <button
                  type="button"
                  onClick={lock}
                  disabled={busy !== null || (lockedCount === 0 && enteredCount === 0)}
                  className={facultyButtonClass("danger", "md")}
                >
                  {busy === "lock" ? (
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Lock className="size-4" aria-hidden="true" />
                  )}
                  Lock window
                </button>
                <button
                  type="button"
                  onClick={publish}
                  disabled={busy !== null || enteredCount === 0}
                  className={facultyButtonClass("success", "md")}
                  title="Lock DRAFT marks and notify every affected student"
                >
                  {busy === "publish" ? (
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Send className="size-4" aria-hidden="true" />
                  )}
                  Publish
                </button>
                <label
                  className={facultyButtonClass("secondary", "md")}
                  title="Bulk import marks from a CSV (roll,subject,exam_type,score,max,term)"
                >
                  {busy === "import" ? (
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Upload className="size-4" aria-hidden="true" />
                  )}
                  Import CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    disabled={busy !== null}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void importCsv(file);
                    }}
                  />
                </label>
              </>
            }
          >
            <div className="space-y-3">
              {message && (
                <FacultyAlert tone="success">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="size-4" aria-hidden="true" /> {message}
                  </span>
                </FacultyAlert>
              )}
              {error && <FacultyAlert tone="danger">{error}</FacultyAlert>}
              {roster.error && (
                <FacultyAlert tone="warning">
                  Roster unavailable ({roster.error}). Marks cannot be entered until the class
                  roster loads.
                </FacultyAlert>
              )}
              {marks.error && (
                <FacultyAlert tone="warning">
                  Existing marks unavailable ({marks.error}).
                </FacultyAlert>
              )}

              {roster.loading || marks.loading ? (
                <FacultyInlineLoading label="Loading roster and marks…" />
              ) : students.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-secondary">
                  No students are on this class roster yet.
                </p>
              ) : (
                <>
                  {/* Mobile: per-student cards */}
                  <ul className="space-y-2 md:hidden">
                    {students.map((s) => {
                      const row = existing.get(s.id);
                      const status = row?.status;
                      return (
                        <li
                          key={s.id}
                          className="rounded-xl border border-border bg-bg-elevated p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                href={studentHref(s.id)}
                                className="block truncate text-sm font-semibold text-text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                              >
                                {s.name}
                              </Link>
                              <div className="font-mono text-xs text-text-muted">
                                {s.roll ?? "—"}
                              </div>
                            </div>
                            {status ? (
                              <Badge
                                variant={
                                  status === "LOCKED"
                                    ? "offline"
                                    : status === "PUBLISHED"
                                      ? "success"
                                      : "dayout"
                                }
                              >
                                {status}
                              </Badge>
                            ) : (
                              <span className="text-xs text-text-muted">Not entered</span>
                            )}
                          </div>
                          <label className="mt-2 block text-[11px] font-semibold text-text-secondary">
                            Score / {sheetMax}
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={sheetMax}
                              value={valueFor(s.id)}
                              onChange={(e) =>
                                setEdits((prev) => ({ ...prev, [s.id]: e.target.value }))
                              }
                              disabled={status === "LOCKED"}
                              placeholder="—"
                              aria-label={`Score for ${s.name}`}
                              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring disabled:opacity-60"
                            />
                          </label>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Desktop: table */}
                  <div className={`${FACULTY_TABLE_WRAPPER} hidden md:block`}>
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-border bg-bg-elevated">
                          <th className={FACULTY_TH_CLASS}>Student</th>
                          <th className={FACULTY_TH_CLASS}>Roll</th>
                          <th className={FACULTY_TH_CLASS}>Status</th>
                          <th className={`${FACULTY_TH_CLASS} text-right`}>
                            Score / {sheetMax}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {students.map((s) => {
                          const row = existing.get(s.id);
                          const status = row?.status;
                          return (
                            <tr key={s.id}>
                              <td className={FACULTY_TD_CLASS}>
                                <Link
                                  href={studentHref(s.id)}
                                  className="font-medium text-text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                                >
                                  {s.name}
                                </Link>
                              </td>
                              <td className={`${FACULTY_TD_CLASS} font-mono text-xs text-text-secondary`}>
                                {s.roll ?? "—"}
                              </td>
                              <td className={FACULTY_TD_CLASS}>
                                {status ? (
                                  <Badge
                                    variant={
                                      status === "LOCKED"
                                        ? "offline"
                                        : status === "PUBLISHED"
                                          ? "success"
                                          : "dayout"
                                    }
                                  >
                                    {status}
                                  </Badge>
                                ) : (
                                  <span className="text-xs text-text-muted">Not entered</span>
                                )}
                              </td>
                              <td className={`${FACULTY_TD_CLASS} text-right`}>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  max={sheetMax}
                                  value={valueFor(s.id)}
                                  onChange={(e) =>
                                    setEdits((prev) => ({ ...prev, [s.id]: e.target.value }))
                                  }
                                  disabled={status === "LOCKED"}
                                  placeholder="—"
                                  aria-label={`Score for ${s.name}`}
                                  className="ml-auto min-h-11 w-24 rounded-lg border border-border bg-bg-surface px-2 text-right text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring disabled:opacity-60"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </FacultyCard>
        </>
      )}

      <DrillDownNav
        links={[
          { href: "/faculty/academics", label: "Academics" },
          { href: "/faculty/attendance", label: "Attendance" },
          { href: "/faculty/marks", label: "Marks" },
          { href: "/faculty/assignments", label: "Assignments" },
          { href: "/faculty/materials", label: "Materials" },
        ]}
      />
    </div>
  );
}
