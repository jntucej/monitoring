"use client";

/**
 * /faculty/assignments — create and track class assignments.
 *
 * Backed by /api/faculty/assignments (GET list + submission counts, POST
 * create). The server scopes both reads and writes to the caller's assigned
 * classes; this page only offers those classes as options.
 */
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useUrlState } from "@/hooks/useUrlState";
import { getAuthHeaders, cn } from "@/lib/utils";
import { CheckCircle2, ClipboardList, Dices, Loader2, Plus } from "lucide-react";
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FACULTY_PAGE_CLASS,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

interface AssignmentRow {
  id: string;
  class_id: string;
  title: string;
  description: string | null;
  due_at: string | null;
  max_score: string | number;
  status: string;
  submissions: string;
}

interface AssignmentsResp {
  success: boolean;
  data: { assignments: AssignmentRow[]; myClasses: string[] };
}

const STATUS_VARIANT: Record<string, "success" | "offline" | "dayout" | "error"> = {
  OPEN: "success",
  CLOSED: "offline",
  GRADED: "dayout",
  CANCELLED: "error",
};

const FIELD_CLASS =
  "mt-1.5 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring";

export default function FacultyAssignmentsPage() {
  return (
    <React.Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyInlineLoading label="Loading assignments…" />
        </div>
      }
    >
      <AssignmentsInner />
    </React.Suspense>
  );
}

function AssignmentsInner() {
  const { focusOptions, loading: classesLoading } = useMyClassesFocus();
  const list = useApiResource<AssignmentsResp>("/api/faculty/assignments", {
    ttlMs: 20_000,
  });

  const [className, setClassName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [maxScore, setMaxScore] = useState(10);
  const [filter, setFilter] = useUrlState("status", "all");
  const [classFilter, setClassFilter] = useUrlState("class");
  const [busy, setBusy] = useState(false);
  const [dealingId, setDealingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Map class ids to human labels from the faculty's own class scope.
  const labelFor = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of focusOptions) m.set(o.classId, o.className);
    return (id: string) => m.get(id) ?? id.slice(0, 8);
  }, [focusOptions]);

  // The profile links a class assignment by its class id — resolve the same
  // label here so `?class=<id>` filters to that class's work.
  const labelForId = labelFor;

  const rows = list.data?.data?.assignments ?? [];
  const visible = rows.filter(
    (r) =>
      (filter === "all" || r.status === filter) &&
      (!classFilter || labelForId(r.class_id) === classFilter),
  );

  const create = async () => {
    setError(null);
    setMessage(null);
    if (!className || !title.trim()) {
      setError("Pick a class and give the assignment a title.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/faculty/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          classId: className,
          title: title.trim(),
          description: description.trim() || undefined,
          dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
          maxScore,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? json?.error ?? `HTTP ${res.status}`);
      }
      setMessage("Assignment published.");
      setTitle("");
      setDescription("");
      setDueAt("");
      await list.refresh();
      invalidateApiCache("/api/faculty/assignments");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create assignment");
    } finally {
      setBusy(false);
    }
  };

  // Deal out the subject's question pool to every student in the assignment's
  // class (1-to-N distribution). /api/faculty/assignments/[id]/deal-out.
  const dealOut = async (assignmentId: string) => {
    setError(null);
    setMessage(null);
    setDealingId(assignmentId);
    try {
      const res = await fetch(
        `/api/faculty/assignments/${encodeURIComponent(assignmentId)}/deal-out`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "include",
          body: JSON.stringify({}),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? json?.error ?? `HTTP ${res.status}`);
      }
      const dealt = json.data?.studentsDealt ?? 0;
      const pool = json.data?.poolSize ?? 0;
      setMessage(
        `Dealt a question slice from a pool of ${pool} to ${dealt} student(s).`,
      );
      await list.refresh();
      invalidateApiCache("/api/faculty/assignments");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not deal out questions");
    } finally {
      setDealingId(null);
    }
  };

  return (
    <div className={`${FACULTY_PAGE_CLASS} max-w-5xl`}>
      <Breadcrumbs
        items={[{ label: "Workbench", href: "/faculty" }, { label: "Assignments" }]}
      />

      <FacultyPageHeader
        title="Assignments"
        subtitle="Publish work for your classes and track how many students have submitted."
        icon={ClipboardList}
      />

      <FacultyCard title="New assignment" icon={Plus}>
        <div className="space-y-3">
          {classesLoading ? (
            <FacultyInlineLoading label="Loading your classes…" />
          ) : focusOptions.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No classes are assigned to you yet.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-text-secondary">
                  Class
                  <select
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    className={FIELD_CLASS}
                  >
                    <option value="">Select a class…</option>
                    {focusOptions.map((o) => (
                      <option key={o.classId} value={o.classId}>
                        {o.className}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-text-secondary">
                  Due (optional)
                  <input
                    type="datetime-local"
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    className={FIELD_CLASS}
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-text-secondary">
                Title
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Graph algorithms worksheet"
                  className={FIELD_CLASS}
                />
              </label>

              <label className="block text-xs font-semibold text-text-secondary">
                Description (optional)
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What students should submit"
                  className={FIELD_CLASS}
                />
              </label>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <label className="block w-full text-xs font-semibold text-text-secondary sm:w-28">
                  Max score
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={maxScore}
                    onChange={(e) =>
                      setMaxScore(Math.max(1, Number(e.target.value) || 1))
                    }
                    className={FIELD_CLASS}
                  />
                </label>
                <button
                  type="button"
                  onClick={create}
                  disabled={busy}
                  className={facultyButtonClass("primary", "md", "w-full sm:w-auto")}
                >
                  {busy ? (
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Plus className="size-4" aria-hidden="true" />
                  )}
                  Publish
                </button>
              </div>
            </>
          )}
          {message && (
            <FacultyAlert tone="success">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4" aria-hidden="true" /> {message}
              </span>
            </FacultyAlert>
          )}
          {error && <FacultyAlert tone="danger">{error}</FacultyAlert>}
        </div>
      </FacultyCard>

      <FacultyCard
        title={`Published (${rows.length})`}
        icon={ClipboardList}
        action={
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filter assignments by status"
            >
              {(["all", "OPEN", "CLOSED", "GRADED"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  aria-pressed={filter === key}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                    filter === key
                      ? "border-action-primary bg-action-primary text-white"
                      : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
                  )}
                >
                  {key === "all" ? "All" : key.charAt(0) + key.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
            {focusOptions.length > 0 && (
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="Filter by class"
                className="min-h-11 rounded-lg border border-border bg-bg-surface px-2 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
              >
                <option value="">All classes</option>
                {focusOptions.map((o) => (
                  <option key={o.classId} value={o.classId}>
                    {o.className}
                  </option>
                ))}
              </select>
            )}
          </div>
        }
      >
        {list.loading ? (
          <FacultyInlineLoading label="Loading assignments…" />
        ) : list.error ? (
          <p className="py-6 text-center text-sm text-action-warning">
            Assignments are unavailable right now ({list.error}).
          </p>
        ) : visible.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-secondary">
            {rows.length === 0
              ? "No assignments published yet."
              : "No assignments match this filter."}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((a) => (
              <li
                key={a.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/faculty/assignments/${encodeURIComponent(a.id)}`}
                      className="font-medium text-text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    >
                      {a.title}
                    </Link>
                    <Badge variant={STATUS_VARIANT[a.status] ?? "offline"}>
                      {a.status}
                    </Badge>
                  </div>
                  <div className="mt-1 break-words text-xs text-text-secondary">
                    {labelFor(a.class_id)}
                    {" · due "}
                    {a.due_at ? new Date(a.due_at).toLocaleString() : "—"}
                    {" · max "}
                    {a.max_score}
                    {a.description ? ` · ${a.description}` : ""}
                  </div>
                </div>
                <div className="shrink-0 text-left sm:text-right">
                  <div className="text-sm font-semibold text-text-primary">
                    {a.submissions ?? "0"}
                  </div>
                  <div className="text-[10px] uppercase tracking-wide text-text-muted">
                    submissions
                  </div>
                  <button
                    type="button"
                    onClick={() => void dealOut(a.id)}
                    disabled={dealingId !== null || a.status !== "OPEN"}
                    className={cn(
                      "mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2.5 text-[11px] font-semibold text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-40",
                    )}
                    title="Deal a random question slice from the subject pool to every student"
                  >
                    {dealingId === a.id ? (
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <Dices className="size-3.5" aria-hidden="true" />
                    )}
                    Deal out
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </FacultyCard>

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
