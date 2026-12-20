"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

// src/app/(student)/student/assignments/page.tsx
// Student portal: "My assignments" — list the assignments for the student's
// classes, with their submission status, and a submit button (file → the
// attachment jsonb) that posts /api/assignments/[id]/submit.
//
// Thin wrapper around a list + one submit affordance. No new upload
// component — the submission is a single POST with a file reference (the
// attachment-storage shape is the jsonb attachment field).

import { useCallback, useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { FileUp, Check, Clock, Loader2, ListChecks, AlertTriangle } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { AssignmentConfirmationBar } from "@/components/nav/AssignmentConfirmationBar";
import { useUIStore } from "@/stores/uiStore";

interface DealtQuestion {
  id: string;
  question: string;
  marks: number | null;
}

interface StudentAssignment {
  id: string;
  classId: string;
  title: string;
  description: string | null;
  dueAt: string;
  maxMarks: number | null;
  submitted: number;
  total: number;
  // the student's own status, joined in the GET response
  myStatus: string; // PENDING | SUBMITTED | LATE | GRADED | ABSENT
  myMarks: number | null;
  myFeedback: string | null;
  // the 1-to-N question slice dealt to this student (empty = whole pool)
  dealtQuestions: DealtQuestion[];
}

interface Resp {
  success: boolean;
  data: { assignments: StudentAssignment[] };
}

function StudentAssignmentsInner() {
  const user = useAuthStore((s) => s.user);
  const addToast = useUIStore((s) => s.addToast);
  const [data, setData] = useState<Resp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; ok: boolean; msg: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/assignments", {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      const j = await res.json();
      if (!res.ok || !j.success) throw new Error(j?.error?.message ?? `HTTP ${res.status}`);
      setData(j);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function submit(id: string) {
    setSubmittingId(id);
    setResult(null);
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const res = await fetch(`/api/assignments/${id}/submit`, {
          method: "POST",
          headers: getAuthHeaders(),
          credentials: "include",
          body: JSON.stringify({
            attachment: {
              // The attachment-storage Saved shape (a reference, not the blob —
              // the server persists it via saveAttachment on demand).
              fileName: file.name,
              contentType: file.type || "application/pdf",
              sizeBytes: file.size,
            },
          }),
        });
        const j = await res.json();
        setResult({
          id,
          ok: !!j.success,
          msg: j.success ? `Submitted (${j.data?.status ?? "ok"})` : j?.error?.message ?? "Submit failed",
        });
        if (j.success) load();
      } catch (e) {
        setResult({ id, ok: false, msg: e instanceof Error ? e.message : String(e) });
      } finally {
        setSubmittingId(null);
      }
    };
    input.click();
  }

  async function dispute(id: string, title: string) {
    const reason = window.prompt("Why do you dispute this grade? (optional context for the faculty)");
    if (reason === null) return; // cancelled
    try {
      const res = await fetch(`/api/student/assignments/${id}/dispute`, {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify({ reason: reason || "Grade looks wrong", evidence: "" }),
      });
      const j = await res.json();
      setResult({
        id,
        ok: !!j.success,
        msg: j.success
          ? `Dispute raised on ${title} — the faculty has been notified.`
          : j?.error?.message ?? "Dispute failed",
      });
    } catch (e) {
      setResult({ id, ok: false, msg: e instanceof Error ? e.message : String(e) });
    }
  }

  if (loading) {
    return (
      <WidgetBoundary name="StudentAssignments" title="My assignments" capability="assignment.view">
        <PageLoading />
      </WidgetBoundary>
    );
  }
  if (error) {
    return (
      <WidgetBoundary name="StudentAssignments" title="My assignments" capability="assignment.view">
        <div className="surface-card bg-bg-surface p-4 text-sm text-text-muted">
          Assignments unavailable{error ? `: ${error}` : ""}.
        </div>
      </WidgetBoundary>
    );
  }
  const rows = data?.data?.assignments ?? [];
  const pendingCount = rows.filter((a) => a.myStatus === "PENDING" || a.myStatus === "LATE").length;
  const overdueCount = rows.filter((a) => a.myStatus === "PENDING" && new Date(a.dueAt).getTime() < Date.now()).length;

  return (
    <WidgetBoundary name="StudentAssignments" title="My assignments" capability="assignment.view">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-text-primary">My Assignments</h1>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            View class assignments, due dates, and upload your submissions.
          </p>
        </div>
        <ContextSituationBar
          roleLabel="Student"
          purpose="Track coursework assignments, deadlines, and upload submissions"
          contextLabel="Coursework & Submissions"
          severity={overdueCount > 0 ? "warn" : pendingCount > 0 ? "info" : "ok"}
          statusPill={
            overdueCount > 0
              ? `${overdueCount} overdue`
              : pendingCount > 0
                ? `${pendingCount} due`
                : "All caught up"
          }
          statusSummary={
            overdueCount > 0
              ? `You have ${overdueCount} overdue assignment${overdueCount === 1 ? "" : "s"} requiring immediate submission.`
              : pendingCount > 0
                ? `You have ${pendingCount} pending assignment${pendingCount === 1 ? "" : "s"} scheduled.`
                : "No pending submissions. All assignments are submitted or graded."
          }
          why="Submit assignments before the stated due date to qualify for full internal coursework marks and teacher feedback."
          primaryAction={{ label: "Exams Schedule", href: "/student/exams" }}
          secondaryAction={{ label: "Academic Marks", href: "/student/marks" }}
        />
        <div className="surface-card bg-bg-surface p-4 space-y-3">
          <div className="flex items-center gap-2">
            <FileUp className="h-4 w-4 text-action-primary" />
            <h2 className="text-sm font-semibold text-text-primary">Assigned work</h2>
          </div>
        {result && (
          <div className={`text-xs ${result.ok ? "text-emerald-500" : "text-rose-500"}`}>{result.msg}</div>
        )}
        {rows.length === 0 ? (
          <p className="text-sm text-text-muted">No assignments assigned yet.</p>
        ) : (
          <div className="space-y-2">
            {rows.map((a) => {
              const status = a.myStatus;
              const done = status === "GRADED" || status === "SUBMITTED";
              const late = new Date(a.dueAt).getTime() < Date.now();
              return (
                <div key={a.id} className="rounded-lg bg-bg-elevated p-3 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-text-primary truncate">{a.title}</div>
                      <div className="flex items-center gap-1.5 text-xs text-text-muted">
                        <Clock className="h-3 w-3" />
                        Due {new Date(a.dueAt).toLocaleDateString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        {late && status === "PENDING" && <span className="text-amber-500">· overdue</span>}
                      </div>
                    </div>
                    <div className="text-xs">
                      {status === "GRADED" && <span className="text-emerald-500">Graded: {a.myMarks}{a.myFeedback ? ` · ${a.myFeedback.slice(0, 30)}` : ""}</span>}
                      {status === "SUBMITTED" && <span className="text-emerald-500">Submitted</span>}
                      {status === "LATE" && <span className="text-amber-500">Submitted late</span>}
                      {status === "ABSENT" && <span className="text-rose-500">Marked absent</span>}
                      {status === "PENDING" && <span className="text-text-muted">Not submitted</span>}
                    </div>
                  </div>
                  {(status === "PENDING" || status === "LATE") && (
                    <button
                      type="button"
                      onClick={() => submit(a.id)}
                      disabled={submittingId === a.id}
                      className="inline-flex items-center gap-1.5 rounded-md border border-action-primary/40 px-3 py-1.5 text-xs font-medium text-action-primary hover:bg-action-primary/10 disabled:opacity-50"
                    >
                      {submittingId === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
                      {status === "LATE" ? "Resubmit" : "Submit"}
                    </button>
                  )}
                  {done && status === "GRADED" && (
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-500">
                        <Check className="h-3.5 w-3.5" /> Graded
                      </span>
                      <button
                        type="button"
                        onClick={() => dispute(a.id, a.title)}
                        className="inline-flex items-center gap-1 text-xs text-amber-500 hover:text-amber-600"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" /> Dispute grade
                      </button>
                    </div>
                  )}
                  {/* Dealt question slice (1-to-N distribution) */}
                  {a.dealtQuestions && a.dealtQuestions.length > 0 && (
                    <div className="rounded-lg bg-bg-base border border-border p-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-text-primary mb-1.5">
                        <ListChecks className="h-3.5 w-3.5 text-action-primary" />
                        Your {a.dealtQuestions.length} question{a.dealtQuestions.length === 1 ? "" : "s"}
                        <span className="text-text-muted font-normal">— only these apply to you</span>
                      </div>
                      <ol className="space-y-1 text-xs text-text-secondary list-decimal list-inside">
                        {a.dealtQuestions.map((q) => (
                          <li key={q.id} className="pl-4">
                            {q.question}
                            {q.marks != null && <span className="ml-1 text-text-muted">({q.marks} marks)</span>}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  <div className="w-full pt-2">
                    <AssignmentConfirmationBar
                      assignment={{
                        id: a.id,
                        title: a.title,
                        dueDate: new Date(a.dueAt).toLocaleDateString(undefined, { day: "numeric", month: "short" }),
                        confirmedByCr: done,
                        verifiedByFaculty: status === "GRADED",
                      }}
                      role={user?.role ?? "student"}
                      onAction={(act, note) => {
                        addToast({
                          message: `${act.label} recorded for ${a.title}${note ? `: ${note}` : ""}`,
                          variant: "success",
                        });
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
      </div>
    </WidgetBoundary>
  );
}

export default function StudentAssignmentsPage() {
  return (
    <div className="mx-auto max-w-7xl w-full min-w-0 overflow-x-hidden space-y-6 px-4 py-6 md:px-6">
      <StudentAssignmentsInner />      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
