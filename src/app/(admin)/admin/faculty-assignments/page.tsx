"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CircleAlert,
  Filter,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { AcademicConfigImporter } from "@/components/admin/AcademicConfigImporter";
import { Skeleton } from "@/components/ui/skeleton";
import { usePersistentQuery } from "@/hooks/usePersistentQuery";
import { getAuthHeaders } from "@/lib/utils";
import { invalidateFacultyAssignmentCaches } from "@/lib/faculty-assignment-cache";

interface FacultyAssignment {
  id: string;
  facultyId: string;
  classId: string;
  subjectCode: string;
  role: "class_teacher" | "subject_faculty" | "assistant";
  assignedBy: string | null;
  assignedAt: string;
  isActive: boolean;
  facultyDepartmentId: string | null;
  classDepartmentId: string | null;
  facultyDepartmentHodName: string | null;
  facultyDepartmentHodEmail: string | null;
}
interface FacultyUser {
  id: string;
  name: string;
  email: string | null;
}
interface ClassRow {
  id: string;
  year: number;
  section: string;
  departmentId: string;
  name: string | null;
}
interface SubjectRow {
  code: string;
  title: string;
}

const ROLE_LABELS: Record<FacultyAssignment["role"], string> = {
  class_teacher: "Class teacher",
  subject_faculty: "Subject faculty",
  assistant: "Assistant",
};

function isCrossDepartment(a: FacultyAssignment): boolean {
  return Boolean(
    a.facultyDepartmentId &&
      a.classDepartmentId &&
      a.facultyDepartmentId !== a.classDepartmentId
  );
}

function deptLabel(id: string | null): string {
  return id ? id.toUpperCase() : "—";
}

async function fetchJsonList<T>(url: string, label: string): Promise<T[]> {
  const res = await fetch(url, {
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    throw new Error(
      body?.message ?? `Failed to load ${label} (HTTP ${res.status})`,
    );
  }
  if (Array.isArray(body.data)) return body.data as T[];
  if (Array.isArray(body.data?.items)) return body.data.items as T[];
  return [];
}

const fetchAssignments = () =>
  fetchJsonList<FacultyAssignment>("/api/faculty-assignments", "assignments");
const fetchFaculty = () =>
  fetchJsonList<FacultyUser>("/api/faculty", "faculty");
const fetchClasses = () =>
  fetchJsonList<ClassRow>("/api/classes", "classes");
const fetchSubjects = () =>
  fetchJsonList<SubjectRow>(
    "/api/admin/subjects?limit=500&include_inactive=true",
    "subjects",
  );

/**
 * Admin Faculty Assignments — assign faculty to classes/subjects.
 * Backend: /api/faculty-assignments (hod|faculty|admin|sysadmin).
 * Bulk assignment JSON goes through /api/admin/academic-config/bulk/{validate,commit}.
 */
export default function AdminFacultyAssignmentsPage() {
  const [rows, setRows] = useState<FacultyAssignment[]>([]);
  const [faculty, setFaculty] = useState<FacultyUser[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = usePersistentQuery("gate-admin-faculty-query");
  const [facultyFilter, setFacultyFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeOnly, setActiveOnly] = useState(false);
  const [externalOnly, setExternalOnly] = useState(false);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    facultyId: "",
    classId: "",
    subjectCode: "",
    role: "subject_faculty",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [a, f, c, s] = await Promise.all([
        fetchAssignments(),
        fetchFaculty(),
        fetchClasses(),
        fetchSubjects(),
      ]);
      setRows(a);
      setFaculty(f);
      setClasses(c);
      setSubjects(s);
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Failed to load assignments",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const facultyName = useCallback(
    (id: string) => faculty.find((f) => f.id === id)?.name ?? id.slice(0, 8),
    [faculty],
  );
  const className = useCallback(
    (id: string) => {
      const c = classes.find((x) => x.id === id);
      if (!c) return id.slice(0, 8);
      return c.name || `Y${c.year} ${c.section}`;
    },
    [classes],
  );
  const subjectLabel = useCallback(
    (code: string) => subjects.find((s) => s.code === code)?.title ?? code,
    [subjects],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (facultyFilter && r.facultyId !== facultyFilter) return false;
      if (classFilter && r.classId !== classFilter) return false;
      if (roleFilter && r.role !== roleFilter) return false;
      if (activeOnly && !r.isActive) return false;
      if (externalOnly && !isCrossDepartment(r)) return false;
      if (!q) return true;
      return `${facultyName(r.facultyId)} ${className(r.classId)} ${subjectLabel(r.subjectCode)} ${r.role} ${deptLabel(r.facultyDepartmentId)} ${deptLabel(r.classDepartmentId)}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    rows,
    query,
    facultyFilter,
    classFilter,
    roleFilter,
    activeOnly,
    externalOnly,
    facultyName,
    className,
    subjectLabel,
  ]);

  const stats = useMemo(() => {
    const active = rows.filter((r) => r.isActive).length;
    const activeRows = rows.filter((r) => r.isActive);
    const coveredClasses = new Set(activeRows.map((r) => r.classId)).size;
    const coveredFaculty = new Set(activeRows.map((r) => r.facultyId)).size;
    return { active, coveredClasses, coveredFaculty };
  }, [rows]);

  const hasFilters = Boolean(
    query || facultyFilter || classFilter || roleFilter || activeOnly || externalOnly,
  );

  const clearFilters = () => {
    setQuery("");
    setFacultyFilter("");
    setClassFilter("");
    setRoleFilter("");
    setActiveOnly(false);
    setExternalOnly(false);
  };

  const assign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!draft.facultyId || !draft.classId || !draft.subjectCode) {
      setFormError("Choose a faculty member, class and subject.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/faculty-assignments", {
        method: "POST",
        credentials: "include",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          facultyId: draft.facultyId,
          classId: draft.classId,
          subjectCode: draft.subjectCode,
          role: draft.role,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFormError(
          json?.message ?? `Could not assign faculty (HTTP ${res.status}).`,
        );
        return;
      }
      setDraft((d) => ({ ...d, subjectCode: "" }));
      // D-011: invalidate dependent faculty caches AFTER the committed write,
      // on this device (the one whose useApiResource cache holds them).
      invalidateFacultyAssignmentCaches();
      await load();
    } catch {
      setFormError("Network error while assigning faculty.");
    } finally {
      setSaving(false);
    }
  };

  const unassign = async (id: string) => {
    setBusyId(id);
    setLoadError(null);
    try {
      const res = await fetch(`/api/faculty-assignments/${id}`, {
        method: "DELETE",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setLoadError(
          json?.message ?? `Could not unassign faculty (HTTP ${res.status}).`,
        );
        return;
      }
      invalidateFacultyAssignmentCaches();
      await load();
    } catch {
      setLoadError("Network error while unassigning faculty.");
    } finally {
      setBusyId(null);
    }
  };

  const unassignedClasses = classes.filter(
    (c) => !rows.some((r) => r.classId === c.id && r.isActive),
  ).length;
  const unassignedFaculty = faculty.filter(
    (f) => !rows.some((r) => r.facultyId === f.id && r.isActive),
  ).length;

  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-4 sm:px-6 md:py-6 lg:px-8">
      <PageHeader
        title="Faculty Assignments"
        subtitle="Assign faculty to classes and subjects"
        onRefresh={load}
      />

      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Bind faculty members to classes and subjects so attendance entry, marks entry, class-teacher approvals and correction requests route accurately. Only admin/sysadmin can manage cross-department assignments. Cross-department rows show the faculty's own department HOD/Director with a contact link."
        why={
          'Assignment changes take effect immediately for attendance and approval routing. The "Faculty dept" column shows when the teaching faculty belongs to a different department than the class, along with their home-department HOD/Director name and email for routing. Removing an assignment deactivates it without erasing historical records.'
        }
        contextLabel="Faculty-Class Bindings"
        statusTone={
          unassignedClasses > 0 || unassignedFaculty > 0 ? "warn" : "ok"
        }
        statusPill={`${stats.active} active binding${stats.active === 1 ? "" : "s"}`}
        statusSummary={
          loading
            ? "Loading assignments…"
            : unassignedClasses > 0 || unassignedFaculty > 0
              ? `${unassignedClasses} class${unassignedClasses === 1 ? "" : "es"} and ${unassignedFaculty} faculty member${unassignedFaculty === 1 ? "" : "s"} have no active assignment.`
              : `All ${classes.length} classes and ${faculty.length} faculty members have active bindings.`
        }
        primaryAction={{ label: "Manage Subjects", href: "/admin/subjects" }}
        secondaryAction={{ label: "Regulations", href: "/admin/regulations" }}
      />

      <WidgetBoundary title="Assignment JSON import">
        <AcademicConfigImporter
          mode="assignments"
          title="Import assignments from JSON"
          description="Bulk assign faculty to classes and subjects. Reference faculty by email or id, and a class by id or department + year + section. Validate first to preview creates, updates, skips and errors."
          onCommitted={() => {
            invalidateFacultyAssignmentCaches();
            load();
          }}
          defaultCollapsed
        />
      </WidgetBoundary>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total bindings", value: rows.length },
          { label: "Active", value: stats.active },
          { label: "Classes covered", value: stats.coveredClasses },
          { label: "Faculty assigned", value: stats.coveredFaculty },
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

      <WidgetBoundary title="New assignment">
        <form
          onSubmit={assign}
          className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm sm:p-5"
        >
          <div className="mb-3 flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-action-primary/10 text-action-primary">
              <Link2 className="size-4" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-bold text-text-primary">
              Assign faculty
            </h2>
          </div>
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 md:grid-cols-5">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Faculty
              </span>
              <select
                value={draft.facultyId}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, facultyId: e.target.value }))
                }
                className="min-h-11 w-full rounded-lg border border-border bg-bg-elevated px-2.5 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                required
              >
                <option value="">Select faculty</option>
                {faculty.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                    {f.email ? ` · ${f.email}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Class
              </span>
              <select
                value={draft.classId}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, classId: e.target.value }))
                }
                className="min-h-11 w-full rounded-lg border border-border bg-bg-elevated px-2.5 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                required
              >
                <option value="">Select class</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || `Y${c.year} ${c.section}`}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Subject
              </span>
              <select
                value={draft.subjectCode}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, subjectCode: e.target.value }))
                }
                className="min-h-11 w-full rounded-lg border border-border bg-bg-elevated px-2.5 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                required
              >
                <option value="">Select subject</option>
                {subjects.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} · {s.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Role
              </span>
              <select
                value={draft.role}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    role: e.target.value as FacultyAssignment["role"],
                  }))
                }
                className="min-h-11 w-full rounded-lg border border-border bg-bg-elevated px-2.5 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
              >
                <option value="subject_faculty">Subject faculty</option>
                <option value="assistant">Assistant</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-action-primary px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-action-primary-hover disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="size-3.5" aria-hidden="true" />
              )}
              Assign
            </button>
          </div>
          {formError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-xs text-action-danger"
            >
              <CircleAlert
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}
        </form>
      </WidgetBoundary>

      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-action-danger/30 bg-action-danger/10 px-3 py-2.5 text-xs font-medium text-action-danger"
        >
          <CircleAlert
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span>{loadError}</span>
        </div>
      )}

      <WidgetBoundary title="Assignment list">
        <section className="overflow-hidden rounded-2xl border border-border bg-bg-surface shadow-sm">
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 sm:px-5">
            <Users className="size-4 text-action-primary" aria-hidden="true" />
            <h2 className="text-sm font-bold text-text-primary">
              Assignments
            </h2>
            <span className="text-xs text-text-muted">
              {filtered.length} of {rows.length}
            </span>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
            >
              <RefreshCw
                className={`size-3.5 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-bg-elevated/30 px-4 py-3 sm:px-5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
              <Filter className="size-3.5" aria-hidden="true" />
              Filters
            </span>
            <div className="relative min-w-[160px] flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search faculty, class, subject…"
                aria-label="Search assignments"
                className="min-h-10 w-full rounded-lg border border-border bg-bg-surface py-1.5 pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
              />
            </div>
            <select
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              aria-label="Filter by faculty"
              className="min-h-10 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="">All faculty</option>
              {faculty.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter by class"
              className="min-h-10 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="">All classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || `Y${c.year} ${c.section}`}
                </option>
              ))}
            </select>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="min-h-10 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="">All roles</option>
              <option value="subject_faculty">Subject faculty</option>
              <option value="assistant">Assistant</option>
              <option value="class_teacher">Class teacher</option>
            </select>
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-medium text-text-secondary">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="size-3.5 accent-[var(--action-primary)]"
              />
              Active only
            </label>
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-medium text-text-secondary">
              <input
                type="checkbox"
                checked={externalOnly}
                onChange={(e) => setExternalOnly(e.target.checked)}
                className="size-3.5 accent-[var(--action-primary)]"
              />
              Cross-department only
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
          </div>

          {loading && rows.length === 0 ? (
            <div className="space-y-2 p-4 sm:p-5">
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-muted">
                    <th className="px-4 py-2.5 font-semibold sm:px-5">
                      Faculty
                    </th>
                    <th className="px-4 py-2.5 font-semibold">Class</th>
                    <th className="px-4 py-2.5 font-semibold text-[11px] uppercase tracking-wider text-text-muted">
                      Faculty dept
                    </th>
                    <th className="px-4 py-2.5 font-semibold">Subject</th>
                    <th className="px-4 py-2.5 font-semibold">Role</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="p-8 text-center text-sm text-text-muted"
                      >
                        {hasFilters
                          ? "No assignments match these filters."
                          : "No assignments yet. Use the form or JSON import above to create the first binding."}
                      </td>
                    </tr>
                  )}
                  {filtered.map((r) => (
                    <tr
                      key={r.id}
                      className={`hover:bg-bg-elevated/40 ${!r.isActive ? "opacity-60" : ""}`}
                    >
                      <td className="px-4 py-3 text-text-primary sm:px-5">
                        {facultyName(r.facultyId)}
                        {isCrossDepartment(r) && r.facultyDepartmentHodName && (
                          <div className="flex items-center gap-1 text-[10px]">
                            <span className="text-text-muted">Reports to</span>
                            <span className="font-semibold text-text-primary">
                              {r.facultyDepartmentHodName}
                            </span>
                            {r.facultyDepartmentHodEmail && (
                              <a
                                href={`mailto:${r.facultyDepartmentHodEmail}`}
                                className="text-action-primary hover:underline text-[10px]"
                                title={`Email ${r.facultyDepartmentHodName}`}
                              >
                                {r.facultyDepartmentHodEmail}
                              </a>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-text-secondary">
                        {className(r.classId)}
                      </td>
                      <td className="px-4 py-3 text-text-secondary text-[11px]">
                        <span className="font-mono text-text-primary">
                          {deptLabel(r.facultyDepartmentId)}
                        </span>
                        {isCrossDepartment(r) && (
                          <span className="ml-1 text-xs text-text-muted">
                            → {deptLabel(r.classDepartmentId)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-text-primary">
                          {r.subjectCode}
                        </span>
                        <span className="block text-xs text-text-muted">
                          {subjectLabel(r.subjectCode)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center rounded-full bg-bg-elevated px-2 py-0.5 text-[11px] font-semibold text-text-secondary">
                          {ROLE_LABELS[r.role] ?? r.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                            r.isActive
                              ? "bg-action-success/10 text-action-success"
                              : "bg-bg-elevated text-text-muted"
                          }`}
                        >
                          {r.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {r.isActive ? (
                          <button
                            type="button"
                            onClick={() => void unassign(r.id)}
                            disabled={busyId === r.id}
                            aria-label={`Unassign ${facultyName(r.facultyId)} from ${r.subjectCode}`}
                            title="Unassign"
                            className="inline-flex size-9 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-elevated hover:text-action-danger disabled:opacity-50"
                          >
                            {busyId === r.id ? (
                              <Loader2
                                className="size-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Trash2
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-text-muted">—</span>
                        )}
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
          { href: "/admin/subjects", label: "Subjects" },
          { href: "/admin/classes", label: "Classes" },
          { href: "/admin/faculty", label: "Faculty" },
          { href: "/admin/overview", label: "Overview" },
        ]}
      />
      </div>
    </AuthGuard>
  );
}
