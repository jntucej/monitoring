"use client";

/**
 * /faculty/assignments/[assignmentId] — one assignment's full picture + the
 * completion workflow.
 *
 * The list page only shows aggregate counts. This is where a faculty answers
 * "who submitted and who is out?" and acts on it, using the real backend:
 *   - metadata + live counts from /api/assignments?scope=faculty
 *   - the "are all done?" report + missing students from
 *     /api/assignments/:id/confirm-complete (the faculty's confirm action)
 *   - per-student grading from /api/assignments/:id/grade/:studentId
 *
 * Status is derived from real data (counts / due date), never invented. The
 * page carries the assignment id in the URL, so a deep link reproduces it.
 */

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { postJson } from "@/lib/utils";
import { ArrowLeft, Loader2, Save, ShieldAlert, Users } from "lucide-react";
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FacultyStatCard,
  FACULTY_PAGE_CLASS,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

interface AssignItem {
  id: string;
  classId: string;
  subjectCode: string;
  title: string;
  description: string | null;
  dueAt: string;
  maxMarks: number | null;
  submitted: number;
  total: number;
}

interface Report {
  total: number;
  submitted: number;
  pending: number;
  late: number;
  absent: number;
  graded: number;
  complete: boolean;
  missing: { studentId: string; roll: string | null; name: string | null }[];
}

interface Resp {
  success: boolean;
  data?: { assignments?: AssignItem[] };
  error?: { code?: string; message?: string } | string;
}

function derivedStatus(a: AssignItem): {
  label: string;
  variant: "success" | "offline" | "dayout" | "error";
} {
  if (a.submitted >= a.total && a.total > 0)
    return { label: "Complete", variant: "success" };
  if (a.dueAt && new Date(a.dueAt).getTime() < Date.now())
    return { label: "Overdue", variant: "error" };
  if (a.submitted > 0) return { label: "In progress", variant: "dayout" };
  return { label: "Open", variant: "offline" };
}

const INPUT_CLASS =
  "min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring";

function Detail() {
  const params = useParams<{ assignmentId: string }>();
  const assignmentId = decodeURIComponent(String(params?.assignmentId ?? ""));
  const { focusOptions } = useMyClassesFocus();

  const list = useApiResource<Resp>("/api/assignments?scope=faculty", {
    ttlMs: 15_000,
  });
  const a = useMemo(
    () =>
      (list.data?.data?.assignments ?? []).find((x) => x.id === assignmentId) ?? null,
    [list.data, assignmentId],
  );

  const [report, setReport] = useState<Report | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [marks, setMarks] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [grading, setGrading] = useState<string | null>(null);
  const [granted, setGranted] = useState<string | null>(null);

  const labelFor = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of focusOptions) m.set(o.classId, o.className);
    return (id: string) => m.get(id) ?? id.slice(0, 8);
  }, [focusOptions]);

  const gradeStudent = async (studentId: string) => {
    if (!a) return;
    const m = marks[studentId]?.trim();
    if (m !== "" && Number.isNaN(Number(m))) {
      setError("Marks must be a number.");
      return;
    }
    setGrading(studentId);
    setError(null);
    try {
      await postJson(
        `/api/assignments/${encodeURIComponent(assignmentId)}/grade/${encodeURIComponent(studentId)}`,
        {
          marks: m === "" ? null : Number(m),
          feedback: feedback[studentId]?.trim() || undefined,
        },
      );
      setGranted(studentId);
      invalidateApiCache("/api/assignments");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not grade submission");
    } finally {
      setGrading(null);
    }
  };

  const runConfirm = async (markAbsent: boolean) => {
    setReportBusy(true);
    setError(null);
    try {
      const r = (await postJson(
        `/api/assignments/${encodeURIComponent(assignmentId)}/confirm-complete`,
        { markPendingAbsent: markAbsent },
      )) as unknown as Report;
      setReport(r);
      invalidateApiCache("/api/assignments");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load completion report");
    } finally {
      setReportBusy(false);
    }
  };

  const status = a ? derivedStatus(a) : null;

  return (
    <div className={`${FACULTY_PAGE_CLASS} max-w-4xl`}>
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Assignments", href: "/faculty/assignments" },
          { label: a?.title ?? "Assignment" },
        ]}
      />

      <FacultyPageHeader
        title={a?.title ?? "Assignment"}
        subtitle={
          a ? (
            <>
              {labelFor(a.classId)}
              {a.subjectCode ? ` · ${a.subjectCode}` : ""}
              {a.dueAt ? ` · due ${new Date(a.dueAt).toLocaleString()}` : ""}
              {a.maxMarks != null ? ` · max ${a.maxMarks}` : ""}
            </>
          ) : (
            "Loading assignment…"
          )
        }
        actions={
          <Link href="/faculty/assignments" className={facultyButtonClass("secondary", "md")}>
            <ArrowLeft className="size-4" aria-hidden="true" /> All assignments
          </Link>
        }
      />

      {error && <FacultyAlert tone="danger">{error}</FacultyAlert>}

      {list.loading ? (
        <FacultyCard>
          <FacultyInlineLoading label="Loading…" />
        </FacultyCard>
      ) : !a ? (
        <FacultyCard>
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <ShieldAlert className="size-6 text-action-warning" aria-hidden="true" />
            <p className="text-sm font-semibold text-text-primary">
              Assignment not found
            </p>
            <p className="max-w-sm text-sm text-text-secondary">
              It may no longer be in your scope, or the link is stale.
            </p>
          </div>
        </FacultyCard>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <FacultyStatCard
              label="Submitted"
              value={`${a.submitted} / ${a.total}`}
            />
            <FacultyCard>
              <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                Status
              </div>
              <div className="mt-2">
                <Badge variant={status!.variant}>{status!.label}</Badge>
              </div>
            </FacultyCard>
            <FacultyStatCard label="Max marks" value={a.maxMarks ?? "—"} />
            <FacultyStatCard
              label="Due"
              value={a.dueAt ? new Date(a.dueAt).toLocaleDateString() : "—"}
            />
          </div>

          {a.description && (
            <FacultyCard title="Brief">
              <p className="whitespace-pre-wrap break-words text-sm text-text-secondary">
                {a.description}
              </p>
            </FacultyCard>
          )}

          <FacultyCard
            title="Completion"
            icon={Users}
            action={
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <button
                  type="button"
                  className={facultyButtonClass("danger", "md")}
                  disabled={reportBusy}
                  onClick={() => runConfirm(false)}
                >
                  {reportBusy ? (
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                  ) : null}
                  Who&rsquo;s out?
                </button>
                <button
                  type="button"
                  className={facultyButtonClass("primary", "md")}
                  disabled={reportBusy || (report?.pending ?? 0) === 0}
                  onClick={() => runConfirm(true)}
                >
                  Mark pending as absent
                </button>
              </div>
            }
          >
            <div className="space-y-3">
              {report && (
                <p className="text-sm text-text-secondary">
                  {report.submitted + report.late + report.graded} in · {report.pending}{" "}
                  pending · {report.absent} absent.{" "}
                  {report.complete
                    ? "Everyone is accounted for."
                    : "Outstanding students below."}
                </p>
              )}

              {(report?.missing.length ?? 0) === 0 ? (
                <p className="text-sm text-text-secondary">
                  {report
                    ? "All students have submitted."
                    : "Run the report to see who still owes a submission."}
                </p>
              ) : (
                <ul className="space-y-2">
                  {report!.missing.map((s) => {
                    const done = granted === s.studentId;
                    return (
                      <li
                        key={s.studentId}
                        className="rounded-xl border border-border bg-bg-elevated p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-text-primary">
                              {s.name ?? "Student"}
                            </div>
                            <div className="font-mono text-xs text-text-muted">
                              {s.roll ?? "—"}
                            </div>
                          </div>
                          {done && <Badge variant="success">Marked absent</Badge>}
                        </div>
                        {!done && (
                          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={a.maxMarks ?? undefined}
                              value={marks[s.studentId] ?? ""}
                              onChange={(e) =>
                                setMarks((p) => ({
                                  ...p,
                                  [s.studentId]: e.target.value,
                                }))
                              }
                              placeholder="marks"
                              aria-label={`Marks for ${s.name ?? "student"}`}
                              className={`${INPUT_CLASS} sm:w-24`}
                            />
                            <input
                              value={feedback[s.studentId] ?? ""}
                              onChange={(e) =>
                                setFeedback((p) => ({
                                  ...p,
                                  [s.studentId]: e.target.value,
                                }))
                              }
                              placeholder="feedback (optional)"
                              aria-label={`Feedback for ${s.name ?? "student"}`}
                              className={`${INPUT_CLASS} sm:flex-1`}
                            />
                            <button
                              type="button"
                              className={facultyButtonClass(
                                "primary",
                                "md",
                                "w-full sm:w-auto",
                              )}
                              onClick={() => gradeStudent(s.studentId)}
                              disabled={grading === s.studentId}
                            >
                              {grading === s.studentId ? (
                                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                              ) : (
                                <Save className="size-4" aria-hidden="true" />
                              )}
                              Grade
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </FacultyCard>

          <p className="text-xs text-text-secondary">
            Student submissions are created eagerly when the assignment is published.
            Submissions already marked absent need the academic controller to correct
            them.
          </p>
        </>
      )}

      <DrillDownNav links={[{ href: "/faculty", label: "Home" }]} />
    </div>
  );
}

export default function FacultyAssignmentDetailPage() {
  return (
    <Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyInlineLoading label="Loading assignment…" />
        </div>
      }
    >
      <Detail />
    </Suspense>
  );
}
