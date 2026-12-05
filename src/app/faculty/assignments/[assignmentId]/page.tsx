"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { getAuthHeaders, postJson } from "@/lib/utils";
import { ArrowLeft, Loader2, Save, ShieldAlert, Users } from "lucide-react";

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

function derivedStatus(a: AssignItem): { label: string; variant: "success" | "offline" | "dayout" | "error" } {
  if (a.submitted >= a.total && a.total > 0)
    return { label: "Complete", variant: "success" };
  if (a.dueAt && new Date(a.dueAt).getTime() < Date.now())
    return { label: "Overdue", variant: "error" };
  if (a.submitted > 0) return { label: "In progress", variant: "dayout" };
  return { label: "Open", variant: "offline" };
}

function Detail() {
  const params = useParams<{ assignmentId: string }>();
  const assignmentId = decodeURIComponent(String(params?.assignmentId ?? ""));
  const { focusOptions } = useMyClassesFocus();

  const list = useApiResource<Resp>("/api/assignments?scope=faculty", { ttlMs: 15_000 });
  const a = useMemo(
    () =>
      (list.data?.data?.assignments ?? []).find((x) => x.id === assignmentId) ??
      null,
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
        { marks: m === "" ? null : Number(m), feedback: feedback[studentId]?.trim() || undefined },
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
      const r = await postJson(
        `/api/assignments/${encodeURIComponent(assignmentId)}/confirm-complete`,
        { markPendingAbsent: markAbsent },
      ) as unknown as Report;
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
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Assignments", href: "/faculty/assignments" },
          { label: a?.title ?? "Assignment" },
        ]}
      />

      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">{a?.title ?? "Assignment"}</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {a ? (
              <>
                {labelFor(a.classId)}
                {a.subjectCode ? ` · ${a.subjectCode}` : ""}
                {a.dueAt ? ` · due ${new Date(a.dueAt).toLocaleString()}` : ""}
                {a.maxMarks != null ? ` · max ${a.maxMarks}` : ""}
              </>
            ) : (
              "Loading assignment…"
            )}
          </p>
        </div>
        <Link
          href="/faculty/assignments"
          className="inline-flex items-center gap-1 text-sm text-sky-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> All assignments
        </Link>
      </header>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      {list.loading ? (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-8 text-sm text-text-secondary">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </CardContent>
        </Card>
      ) : !a ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <ShieldAlert className="h-6 w-6 text-amber-600" />
            <p className="text-sm font-medium text-text-primary">Assignment not found</p>
            <p className="max-w-sm text-sm text-text-secondary">
              It may no longer be in your scope, or the link is stale.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Card>
              <CardContent className="py-3">
                <div className="text-xs text-text-secondary">Submitted</div>
                <div className="text-lg font-semibold text-text-primary">{a.submitted} / {a.total}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-3">
                <div className="text-xs text-text-secondary">Status</div>
                <div className="mt-1">
                  <Badge variant={status!.variant}>{status!.label}</Badge>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-3">
                <div className="text-xs text-text-secondary">Max marks</div>
                <div className="text-lg font-semibold text-text-primary">{a.maxMarks ?? "—"}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-3">
                <div className="text-xs text-text-secondary">Due</div>
                <div className="text-sm font-semibold text-text-primary">
                  {a.dueAt ? new Date(a.dueAt).toLocaleDateString() : "—"}
                </div>
              </CardContent>
            </Card>
          </div>

          {a.description && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Brief</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm text-text-secondary">{a.description}</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4" /> Completion
              </CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="danger" disabled={reportBusy} onClick={() => runConfirm(false)}>
                  {reportBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Who&rsquo;s out?
                </Button>
                <Button
                  size="sm"
                  disabled={reportBusy || (report?.pending ?? 0) === 0}
                  onClick={() => runConfirm(true)}
                >
                  Mark pending as absent
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {report && (
                <p className="text-sm text-text-secondary">
                  {report.submitted + report.late + report.graded} in · {report.pending} pending ·{" "}
                  {report.absent} absent.
                  {report.complete ? " Everyone is accounted for." : " Outstanding students below."}
                </p>
              )}

              {(report?.missing.length ?? 0) === 0 ? (
                <p className="text-sm text-text-secondary">
                  {report ? "All students have submitted." : "Run the report to see who still owes a submission."}
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {report!.missing.map((s) => {
                    const done = granted === s.studentId;
                    return (
                      <li key={s.studentId} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                        <div className="min-w-0 flex-1">
                          <div className="text-text-primary">{s.name ?? "Student"}</div>
                          <div className="font-mono text-xs text-text-secondary">{s.roll ?? "—"}</div>
                        </div>
                        {done ? (
                          <Badge variant="success">Marked absent</Badge>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              max={a.maxMarks ?? undefined}
                              value={marks[s.studentId] ?? ""}
                              onChange={(e) => setMarks((p) => ({ ...p, [s.studentId]: e.target.value }))}
                              placeholder="marks"
                              aria-label={`Marks for ${s.name ?? "student"}`}
                              className="w-20 rounded-md border border-border bg-bg-surface px-2 py-1 text-right text-sm text-text-primary"
                            />
                            <input
                              value={feedback[s.studentId] ?? ""}
                              onChange={(e) =>
                                setFeedback((p) => ({ ...p, [s.studentId]: e.target.value }))
                              }
                              placeholder="feedback (optional)"
                              aria-label={`Feedback for ${s.name ?? "student"}`}
                              className="w-44 rounded-md border border-border bg-bg-surface px-2 py-1 text-sm text-text-primary"
                            />
                            <Button
                              size="sm"
                              onClick={() => gradeStudent(s.studentId)}
                              disabled={grading === s.studentId}
                            >
                              {grading === s.studentId ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Save className="h-3.5 w-3.5" />
                              )}
                              Grade
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <p className="text-xs text-text-secondary">
            Student submissions are created eagerly when the assignment is published. Submissions
            already marked absent need the academic controller to correct them.
          </p>
        </>
      )}      <DrillDownNav links={ [
  { href: "/faculty", label: "Home" },
] } />

    </div>
  );
}

export default function FacultyAssignmentDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading assignment…
        </div>
      }
    >
      <Detail />
    </Suspense>
  );
}