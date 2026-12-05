"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useUrlState } from "@/hooks/useUrlState";
import { getAuthHeaders } from "@/lib/utils";
import { CheckCircle2, ClipboardList, Loader2, Plus } from "lucide-react";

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

export default function FacultyAssignmentsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading assignments…
        </div>
      }
    >
      <AssignmentsInner />
    </React.Suspense>
  );
}

function AssignmentsInner() {
  const { focusOptions, loading: classesLoading } = useMyClassesFocus();
  const list = useApiResource<AssignmentsResp>("/api/faculty/assignments", { ttlMs: 20_000 });

  const [className, setClassName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [maxScore, setMaxScore] = useState(10);
  const [filter, setFilter] = useUrlState("status", "all");
  const [classFilter, setClassFilter] = useUrlState("class");
  const [busy, setBusy] = useState(false);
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
  const visible = rows.filter((r) =>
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

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Assignments" },
        ]}
      />
      <header>
        <h1 className="text-xl font-semibold text-text-primary">Assignments</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Publish work for your classes and track how many students have submitted.
        </p>
      </header>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Plus className="h-4 w-4" /> New assignment</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {classesLoading ? (
            <p className="text-sm text-text-secondary">Loading your classes…</p>
          ) : focusOptions.length === 0 ? (
            <p className="text-sm text-text-secondary">No classes are assigned to you yet.</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-text-secondary">
                  Class
                  <select
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary"
                  >
                    <option value="">Select a class…</option>
                    {focusOptions.map((o) => (
                      <option key={o.classId} value={o.classId}>{o.className}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-text-secondary">
                  Due (optional)
                  <Input
                    type="datetime-local"
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    className="mt-1"
                  />
                </label>
              </div>

              <label className="block text-xs text-text-secondary">
                Title
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Graph algorithms worksheet" className="mt-1" />
              </label>

              <label className="block text-xs text-text-secondary">
                Description (optional)
                <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What students should submit" className="mt-1" />
              </label>

              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-text-secondary">
                  Max score
                  <Input
                    type="number"
                    min={1}
                    value={maxScore}
                    onChange={(e) => setMaxScore(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 w-28"
                  />
                </label>
                <Button onClick={create} disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Publish
                </Button>
              </div>
            </>
          )}
          {message && (
            <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> {message}
            </p>
          )}
          {error && <p className="text-sm text-rose-600">{error}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="h-4 w-4" /> Published ({rows.length})
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(["all", "OPEN", "CLOSED", "GRADED"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  aria-pressed={filter === key}
                  className={
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors " +
                    (filter === key ? "bg-action-primary text-white" : "bg-surface-2 text-text-secondary hover:bg-surface-3")
                  }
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
                className="rounded-md border border-border bg-bg-surface px-2 py-1 text-xs text-text-primary"
              >
                <option value="">All classes</option>
                {focusOptions.map((o) => (
                  <option key={o.classId} value={o.classId}>{o.className}</option>
                ))}
              </select>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {list.loading ? (
            <p className="py-4 text-center text-sm text-text-secondary">Loading assignments…</p>
          ) : list.error ? (
            <p className="py-4 text-center text-sm text-amber-700">
              Assignments are unavailable right now ({list.error}).
            </p>
          ) : visible.length === 0 ? (
            <p className="py-4 text-center text-sm text-text-secondary">
              {rows.length === 0 ? "No assignments published yet." : "No assignments match this filter."}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {visible.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/faculty/assignments/${encodeURIComponent(a.id)}`}
                        className="font-medium text-text-primary underline-offset-2 hover:text-sky-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-primary"
                      >
                        {a.title}
                      </Link>
                      <Badge variant={STATUS_VARIANT[a.status] ?? "offline"}>{a.status}</Badge>
                    </div>
                    <div className="mt-0.5 text-xs text-text-secondary">
                      {labelFor(a.class_id)}
                      {" · due "}
                      {a.due_at ? new Date(a.due_at).toLocaleString() : "—"}
                      {" · max "}{a.max_score}
                      {a.description ? ` · ${a.description}` : ""}
                    </div>
                  </div>
                  <div className="text-right text-sm">
                    <div className="font-semibold text-text-primary">{a.submissions ?? "0"}</div>
                    <div className="text-[10px] uppercase tracking-wide text-text-secondary">submissions</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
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
