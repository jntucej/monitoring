"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Building2,
  CircleAlert,
  Filter,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { AcademicConfigImporter } from "@/components/admin/AcademicConfigImporter";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { useCatalog } from "@/hooks/useCatalog";

interface SubjectRow {
  code: string;
  title: string;
  branch_code: string;
  regulation_code: string;
  semester_number: number;
  credits: number | string;
  is_active: boolean;
}

interface SubjectForm {
  code: string;
  title: string;
  branch_code: string;
  regulation_code: string;
  semester_number: string;
  credits: string;
  is_active: boolean;
}

const EMPTY_FORM: SubjectForm = {
  code: "",
  title: "",
  branch_code: "",
  regulation_code: "",
  semester_number: "1",
  credits: "3",
  is_active: true,
};

const SEMESTERS = Array.from({ length: 12 }, (_, i) => i + 1);

async function fetchSubjects(params: {
  q: string;
  branch: string;
  regulation: string;
  semester: string;
  includeInactive: boolean;
}): Promise<SubjectRow[]> {
  const sp = new URLSearchParams({ limit: "500" });
  if (params.q.trim()) sp.set("q", params.q.trim());
  if (params.branch) sp.set("branch_code", params.branch);
  if (params.regulation) sp.set("regulation_code", params.regulation);
  if (params.semester) sp.set("semester_number", params.semester);
  if (params.includeInactive) sp.set("include_inactive", "true");
  const res = await fetch(`/api/admin/subjects?${sp.toString()}`, {
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    throw new Error(body?.message ?? `Failed to load subjects (HTTP ${res.status})`);
  }
  return (body.data?.items ?? []) as SubjectRow[];
}

export default function AdminSubjectsPage() {
  const { catalog } = useCatalog();
  const [rows, setRows] = useState<SubjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [branch, setBranch] = useState("");
  const [regulation, setRegulation] = useState("");
  const [semester, setSemester] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [form, setForm] = useState<SubjectForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const branches = catalog?.branches ?? [];
  const regulations = catalog?.regulations ?? [];

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchSubjects({ q, branch, regulation, semester, includeInactive }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load subjects");
    } finally {
      setLoading(false);
    }
  }, [q, branch, regulation, semester, includeInactive]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, q]);

  const branchLabel = (code: string) => {
    const b = branches.find((x) => x.code === code);
    return b ? `${b.code} · ${b.shortName || b.fullName}` : code;
  };

  const stats = useMemo(() => {
    const active = rows.filter((r) => r.is_active).length;
    const branchesCovered = new Set(rows.map((r) => r.branch_code)).size;
    const semestersCovered = new Set(rows.map((r) => r.semester_number)).size;
    return { active, branchesCovered, semestersCovered };
  }, [rows]);

  const openCreate = () => {
    setEditingCode(null);
    setForm({
      ...EMPTY_FORM,
      branch_code: branch || branches[0]?.code || "",
      regulation_code:
        regulation ||
        regulations.find((r) => r.status === "ACTIVE")?.code ||
        regulations[0]?.code ||
        "",
      semester_number: semester || "1",
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (row: SubjectRow) => {
    setEditingCode(row.code);
    setForm({
      code: row.code,
      title: row.title,
      branch_code: row.branch_code,
      regulation_code: row.regulation_code,
      semester_number: String(row.semester_number),
      credits: String(row.credits),
      is_active: row.is_active,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        title: form.title.trim(),
        branch_code: form.branch_code,
        regulation_code: form.regulation_code,
        semester_number: Number(form.semester_number),
        credits: Number(form.credits),
        is_active: form.is_active,
      };
      const res = await fetch("/api/admin/subjects", {
        method: editingCode ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setFormError(body?.message ?? `Save failed (HTTP ${res.status})`);
        return;
      }
      setFormOpen(false);
      setEditingCode(null);
      await load();
    } catch {
      setFormError("Network error while saving the subject.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (row: SubjectRow) => {
    setBusyCode(row.code);
    setError(null);
    try {
      const res = row.is_active
        ? await fetch(`/api/admin/subjects?code=${encodeURIComponent(row.code)}`, {
            method: "DELETE",
            credentials: "include",
            headers: getAuthHeaders(),
          })
        : await fetch("/api/admin/subjects", {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json", ...getAuthHeaders() },
            body: JSON.stringify({ code: row.code, is_active: true }),
          });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setError(body?.message ?? `Update failed (HTTP ${res.status})`);
        return;
      }
      await load();
    } catch {
      setError("Network error while updating the subject.");
    } finally {
      setBusyCode(null);
    }
  };

  const clearFilters = () => {
    setQ("");
    setBranch("");
    setRegulation("");
    setSemester("");
    setIncludeInactive(false);
  };

  const hasFilters = Boolean(q || branch || regulation || semester || includeInactive);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-4 sm:px-6 md:py-6 lg:px-8">
      <PageHeader
        title="Subjects"
        subtitle="Per-semester subject catalogue by branch and regulation"
      />

      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Configure the per-semester subject catalogue (code, title, branch, regulation, semester, credits) used by timetables, attendance and faculty assignments."
        why="Changing a subject's branch, regulation or semester affects which class rosters and faculty bindings can reference it. Deactivating hides it from new pickers without deleting history."
        contextLabel="Subject Catalogue"
        statusPill={`${rows.length} subject${rows.length === 1 ? "" : "s"} shown`}
        statusTone={rows.length === 0 && !loading ? "warn" : "ok"}
        statusSummary={
          loading && rows.length === 0
            ? "Loading subject catalogue…"
            : `${stats.active} active · ${stats.semestersCovered} semester${stats.semestersCovered === 1 ? "" : "s"} · ${stats.branchesCovered} branch${stats.branchesCovered === 1 ? "" : "es"} covered.`
        }
        primaryAction={{ label: "Regulations", href: "/admin/regulations" }}
        secondaryAction={{ label: "Faculty Assignments", href: "/admin/faculty-assignments" }}
      />

      <WidgetBoundary title="Subject JSON import">
        <AcademicConfigImporter
          mode="courses"
          title="Import subjects from JSON"
          description="Bulk create or update per-semester subjects. Validate first to preview creates, updates and field-level diffs before committing."
          onCommitted={load}
          defaultCollapsed
        />
      </WidgetBoundary>

      {/* Stats + actions */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Subjects shown", value: rows.length },
          { label: "Active", value: stats.active },
          { label: "Semesters covered", value: stats.semestersCovered },
          { label: "Branches covered", value: stats.branchesCovered },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              {s.label}
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-text-primary">
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <WidgetBoundary title="Filters">
        <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
              <Filter className="size-3.5" aria-hidden="true" />
              Filters
            </span>
            <div className="relative min-w-[180px] flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search code or title…"
                aria-label="Search subjects"
                className="min-h-10 w-full rounded-lg border border-border bg-bg-elevated py-1.5 pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
              />
            </div>
            <select
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              aria-label="Filter by branch"
              className="min-h-10 rounded-lg border border-border bg-bg-elevated px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} · {b.shortName || b.fullName}
                </option>
              ))}
            </select>
            <select
              value={regulation}
              onChange={(e) => setRegulation(e.target.value)}
              aria-label="Filter by regulation"
              className="min-h-10 rounded-lg border border-border bg-bg-elevated px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="">All regulations</option>
              {regulations.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code}
                  {r.name ? ` · ${r.name}` : ""}
                </option>
              ))}
            </select>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              aria-label="Filter by semester"
              className="min-h-10 rounded-lg border border-border bg-bg-elevated px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="">All semesters</option>
              {SEMESTERS.map((s) => (
                <option key={s} value={String(s)}>
                  Semester {s}
                </option>
              ))}
            </select>
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-secondary">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
                className="size-3.5 accent-[var(--action-primary)]"
              />
              Show inactive
            </label>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-text-muted hover:text-text-primary"
              >
                <X className="size-3.5" aria-hidden="true" />
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={openCreate}
              className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-action-primary-hover"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add subject
            </button>
          </div>
        </div>
      </WidgetBoundary>

      {/* Create / edit form */}
      {formOpen && (
        <WidgetBoundary title="Subject editor">
          <form
            onSubmit={save}
            className="rounded-2xl border border-action-primary/30 bg-bg-surface p-4 shadow-sm sm:p-5"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-action-primary/10 text-action-primary">
                  <BookOpen className="size-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-bold text-text-primary">
                  {editingCode ? `Edit subject ${editingCode}` : "Add a new subject"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close editor"
                className="inline-flex size-9 items-center justify-center rounded-lg text-text-muted hover:bg-bg-elevated hover:text-text-primary"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Code
                </span>
                <input
                  value={form.code}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                  }
                  disabled={Boolean(editingCode)}
                  required
                  placeholder="CS301PC"
                  className="min-h-10 rounded-lg border border-border bg-bg-elevated px-3 py-2 font-mono text-xs text-text-primary disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-focus-ring"
                />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Title
                </span>
                <input
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  required
                  maxLength={200}
                  placeholder="Data Structures & Algorithms"
                  className="min-h-10 rounded-lg border border-border bg-bg-elevated px-3 py-2 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Branch
                </span>
                <select
                  value={form.branch_code}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, branch_code: e.target.value }))
                  }
                  required
                  className="min-h-10 rounded-lg border border-border bg-bg-elevated px-2.5 py-2 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                >
                  <option value="">Select branch</option>
                  {branches.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} · {b.shortName || b.fullName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Regulation
                </span>
                <select
                  value={form.regulation_code}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, regulation_code: e.target.value }))
                  }
                  required
                  className="min-h-10 rounded-lg border border-border bg-bg-elevated px-2.5 py-2 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                >
                  <option value="">Select regulation</option>
                  {regulations.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.code}
                      {r.status ? ` (${r.status})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Semester
                </span>
                <select
                  value={form.semester_number}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, semester_number: e.target.value }))
                  }
                  className="min-h-10 rounded-lg border border-border bg-bg-elevated px-2.5 py-2 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                >
                  {SEMESTERS.map((s) => (
                    <option key={s} value={String(s)}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Credits
                </span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  value={form.credits}
                  onChange={(e) => setForm((f) => ({ ...f, credits: e.target.value }))}
                  required
                  className="min-h-10 rounded-lg border border-border bg-bg-elevated px-3 py-2 text-xs tabular-nums text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                />
              </label>
              <label className="flex items-center gap-2 self-end pb-2">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, is_active: e.target.checked }))
                  }
                  className="size-4 accent-[var(--action-primary)]"
                />
                <span className="text-xs font-medium text-text-secondary">Active</span>
              </label>
            </div>

            {formError && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-xs text-action-danger">
                <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="inline-flex min-h-10 items-center rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-action-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-action-primary-hover disabled:opacity-50"
              >
                {saving && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                {editingCode ? "Save changes" : "Create subject"}
              </button>
            </div>
          </form>
        </WidgetBoundary>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-action-danger/30 bg-action-danger/10 px-3 py-2.5 text-xs font-medium text-action-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Table */}
      <WidgetBoundary title="Subject catalogue">
        <section className="overflow-hidden rounded-2xl border border-border bg-bg-surface shadow-sm">
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 sm:px-5">
            <Building2 className="size-4 text-action-primary" aria-hidden="true" />
            <h2 className="text-sm font-bold text-text-primary">
              Subject catalogue
            </h2>
            <span className="text-xs text-text-muted">
              {rows.length} row{rows.length === 1 ? "" : "s"}
            </span>
          </div>

          {loading && rows.length === 0 ? (
            <div className="space-y-2 p-4 sm:p-5">
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-10 text-center">
              <BookOpen className="size-8 text-text-muted" aria-hidden="true" />
              <p className="text-sm font-semibold text-text-primary">
                {hasFilters ? "No subjects match these filters" : "No subjects yet"}
              </p>
              <p className="max-w-md text-xs text-text-secondary">
                {hasFilters
                  ? "Try clearing the search, branch, regulation or semester filter."
                  : "Add your first subject with the form above, or open the JSON importer to bulk-load a semester."}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-1 inline-flex min-h-9 items-center rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-muted">
                    <th className="px-4 py-2.5 font-semibold sm:px-5">Code</th>
                    <th className="px-4 py-2.5 font-semibold">Title</th>
                    <th className="px-4 py-2.5 font-semibold">Branch</th>
                    <th className="px-4 py-2.5 font-semibold">Regulation</th>
                    <th className="px-4 py-2.5 font-semibold">Sem</th>
                    <th className="px-4 py-2.5 font-semibold">Credits</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr
                      key={r.code}
                      className={`hover:bg-bg-elevated/40 ${!r.is_active ? "opacity-60" : ""}`}
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-text-primary sm:px-5">
                        {r.code}
                      </td>
                      <td className="px-4 py-3 text-text-primary">{r.title}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-text-secondary">
                        {branchLabel(r.branch_code)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-text-secondary">
                        {r.regulation_code}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-text-secondary">
                        {r.semester_number}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-text-secondary">
                        {Number(r.credits)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                            r.is_active
                              ? "bg-action-success/10 text-action-success"
                              : "bg-bg-elevated text-text-muted"
                          }`}
                        >
                          {r.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            aria-label={`Edit ${r.code}`}
                            className="inline-flex size-9 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-elevated hover:text-action-primary"
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleActive(r)}
                            disabled={busyCode === r.code}
                            aria-label={
                              r.is_active
                                ? `Deactivate ${r.code}`
                                : `Reactivate ${r.code}`
                            }
                            title={r.is_active ? "Deactivate" : "Reactivate"}
                            className={`inline-flex size-9 items-center justify-center rounded-lg transition-colors hover:bg-bg-elevated disabled:opacity-50 ${
                              r.is_active
                                ? "text-text-muted hover:text-action-danger"
                                : "text-text-muted hover:text-action-success"
                            }`}
                          >
                            {busyCode === r.code ? (
                              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Power className="size-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </WidgetBoundary>

      <DrillDownNav
        links={[
          { href: "/admin/regulations", label: "Regulations" },
          { href: "/admin/faculty-assignments", label: "Faculty Assignments" },
          { href: "/admin/classes", label: "Classes" },
          { href: "/admin/academic", label: "Academic Hub" },
        ]}
      />
    </div>
  );
}
