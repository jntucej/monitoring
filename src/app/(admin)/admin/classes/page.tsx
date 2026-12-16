"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Layers, Plus, Loader2, Search, ChevronRight, Pencil, Trash2, X, Users } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { usePersistentQuery } from "@/hooks/usePersistentQuery";
import { EntityInspector, KVPairs, InspectorButton } from "@/components/shared/EntityInspector";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface Dept {
  id: string;
  code: string;
  name: string;
  hod?: string | null;
}

interface ClassRow {
  id: string;
  departmentId: string;
  year: number;
  section: string;
  name: string | null;
  classTeacherId: string | null;
  roomNumber: string | null;
  capacity: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;

  program?: string | null;
  regulation?: string | null;
  academicYear?: string | null;
  semester?: number | null;
  instructionalDays?: number | null;
  minStudents?: number | null;
  maxStudents?: number | null;
  minAttendancePct?: number | null;
  condonationPct?: number | null;
  ciPct?: number | null;
  seePct?: number | null;
  passThresholdPct?: number | null;
  seePassThresholdPct?: number | null;
  credits?: number | null;
  classInchargeId?: string | null;
  studentCount?: number;
}

interface NewClass {
  departmentId: string;
  year: string;
  section: string;
  name: string;
  roomNumber: string;
  program: string;
  regulation: string;
  academicYear: string;
  semester: string;
  instructionalDays: string;
  minStudents: string;
  maxStudents: string;
  minAttendancePct: string;
  condonationPct: string;
  ciPct: string;
  seePct: string;
  passThresholdPct: string;
  seePassThresholdPct: string;
  credits: string;
  classInchargeId: string;
}

interface EditClass {
  id: string;
  name: string;
  roomNumber: string;
  isActive: boolean;
  program: string;
  regulation: string;
  academicYear: string;
  semester: string;
  instructionalDays: string;
  minStudents: string;
  maxStudents: string;
  minAttendancePct: string;
  condonationPct: string;
  ciPct: string;
  seePct: string;
  passThresholdPct: string;
  seePassThresholdPct: string;
  credits: string;
  classInchargeId: string;
}

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

async function fetchClasses(): Promise<ClassRow[]> {
  const res = await fetch("/api/classes", { headers: getAuthHeaders() });
  const body = await res.json();
  return (Array.isArray(body?.data) ? body.data : Array.isArray(body?.data?.items) ? body.data.items : []) as ClassRow[];
}

async function fetchDepartments(): Promise<Dept[]> {
  const res = await fetch("/api/departments", { headers: getAuthHeaders() });
  const body = await res.json();
  return (Array.isArray(body?.data) ? body.data : Array.isArray(body?.data?.items) ? body.data.items : []) as Dept[];
}

async function fetchUsers(): Promise<Array<{ id: string; name: string }>> {
  try {
    const res = await fetch("/api/users", { headers: getAuthHeaders() });
    const body = await res.json();
    const items = Array.isArray(body?.data?.items) ? body.data.items : Array.isArray(body?.data) ? body.data : [];
    return items.map((u: any) => ({ id: u.id, name: u.name ?? u.email ?? u.loginIdentifier ?? "user" }));
  } catch {
    return [];
  }
}

async function fetchStudentCount(classId: string): Promise<number> {
  try {
    const res = await fetch(`/api/classes/${encodeURIComponent(classId)}/students`, { headers: getAuthHeaders() });
    const body = await res.json();
    const rows = Array.isArray(body?.data) ? body.data : Array.isArray(body?.data?.items) ? body.data.items : [];
    return rows.length;
  } catch {
    return 0;
  }
}

function numDefault(v: string | undefined, def: string) {
  return v === "" ? def : v;
}

function AdminClassesInner() {
  const [rows, setRows] = useState<ClassRow[]>([]);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [users, setUsers] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = usePersistentQuery("gate-admin-classes-query");
  const [draft, setDraft] = useState<NewClass>(() => ({
    departmentId: "", year: "", section: "", name: "", roomNumber: "",
    program: "B.Tech Regular", regulation: "JJR23", academicYear: "2026-27", semester: "1",
    instructionalDays: "90", minStudents: "", maxStudents: "",
    minAttendancePct: "75", condonationPct: "65", ciPct: "25", seePct: "75",
    passThresholdPct: "40", seePassThresholdPct: "35", credits: "0", classInchargeId: "",
  }));
  const [saving, setSaving] = useState(false);
  const [active, setActive] = useState<ClassRow | null>(null);
  const [editing, setEditing] = useState<EditClass | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editorTab, setEditorTab] = useState("basic");

  const deptName = (id: string) => depts.find((d) => d.id === id)?.name ?? id;

  const deptHodStatus = (id: string): { assigned: boolean; hodName: string } => {
    const dept = depts.find((d) => d.id === id);
    if (!dept) return { assigned: false, hodName: "Unknown" };
    if (!dept.hod || dept.hod === "Not Assigned") return { assigned: false, hodName: "Not Assigned" };
    return { assigned: true, hodName: dept.hod };
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, d, u] = await Promise.all([fetchClasses(), fetchDepartments(), fetchUsers()]);
      const withCounts = await Promise.all(
        c.map(async (cls) => ({ ...cls, studentCount: await fetchStudentCount(cls.id) }))
      );
      setRows(withCounts);
      setDepts(d);
      setUsers(u);
    } catch (e) {
      console.error("classes", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    if (!query.trim()) return rows;
    const q = query.toLowerCase();
    return rows.filter((r) =>
      `${r.departmentId} ${deptName(r.departmentId)} ${r.year} ${r.section} ${r.name ?? ""} ${r.program ?? ""} ${r.regulation ?? ""}`.toLowerCase().includes(q)
    );
  }, [rows, query, depts]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.departmentId || !draft.year || !draft.section) return;
    setSaving(true);
    try {
      const res = await fetch("/api/classes", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentId: draft.departmentId,
          year: Number(draft.year),
          section: draft.section,
          name: draft.name || undefined,
          roomNumber: draft.roomNumber || undefined,
          program: draft.program || undefined,
          regulation: draft.regulation || undefined,
          academicYear: draft.academicYear || undefined,
          semester: draft.semester ? Number(draft.semester) : undefined,
          instructionalDays: draft.instructionalDays ? Number(draft.instructionalDays) : undefined,
          minStudents: draft.minStudents ? Number(draft.minStudents) : undefined,
          maxStudents: draft.maxStudents ? Number(draft.maxStudents) : undefined,
          minAttendancePct: draft.minAttendancePct ? Number(draft.minAttendancePct) : undefined,
          condonationPct: draft.condonationPct ? Number(draft.condonationPct) : undefined,
          ciPct: draft.ciPct ? Number(draft.ciPct) : undefined,
          seePct: draft.seePct ? Number(draft.seePct) : undefined,
          passThresholdPct: draft.passThresholdPct ? Number(draft.passThresholdPct) : undefined,
          seePassThresholdPct: draft.seePassThresholdPct ? Number(draft.seePassThresholdPct) : undefined,
          credits: draft.credits ? Number(draft.credits) : undefined,
          classInchargeId: draft.classInchargeId || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setDraft(() => ({
          departmentId: "", year: "", section: "", name: "", roomNumber: "",
          program: "B.Tech Regular", regulation: "JJR23", academicYear: "2026-27", semester: "1",
          instructionalDays: "90", minStudents: "", maxStudents: "",
          minAttendancePct: "75", condonationPct: "65", ciPct: "25", seePct: "75",
          passThresholdPct: "40", seePassThresholdPct: "35", credits: "0", classInchargeId: "",
        }));
        load();
      }
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (r: ClassRow) => {
    setEditing({
      id: r.id,
      name: r.name ?? "",
      roomNumber: r.roomNumber ?? "",
      isActive: r.isActive,
      program: r.program ?? "",
      regulation: r.regulation ?? "",
      academicYear: r.academicYear ?? "",
      semester: r.semester != null ? String(r.semester) : "1",
      instructionalDays: r.instructionalDays != null ? String(r.instructionalDays) : "90",
      minStudents: r.minStudents != null ? String(r.minStudents) : "",
      maxStudents: r.maxStudents != null ? String(r.maxStudents) : "",
      minAttendancePct: r.minAttendancePct != null ? String(r.minAttendancePct) : "75",
      condonationPct: r.condonationPct != null ? String(r.condonationPct) : "65",
      ciPct: r.ciPct != null ? String(r.ciPct) : "25",
      seePct: r.seePct != null ? String(r.seePct) : "75",
      passThresholdPct: r.passThresholdPct != null ? String(r.passThresholdPct) : "40",
      seePassThresholdPct: r.seePassThresholdPct != null ? String(r.seePassThresholdPct) : "35",
      credits: r.credits != null ? String(r.credits) : "0",
      classInchargeId: r.classInchargeId ?? "",
    });
    setEditorTab("basic");
  };

  const saveEdit = async () => {
    if (!editing) return;
    setEditSaving(true);
    try {
      const res = await fetch(`/api/classes/${encodeURIComponent(editing.id)}`, {
        method: "PATCH",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editing.name || null,
          roomNumber: editing.roomNumber || null,
          isActive: editing.isActive,
          program: editing.program || null,
          regulation: editing.regulation || null,
          academicYear: editing.academicYear || null,
          semester: editing.semester ? Number(editing.semester) : null,
          instructionalDays: editing.instructionalDays ? Number(editing.instructionalDays) : null,
          minStudents: editing.minStudents ? Number(editing.minStudents) : null,
          maxStudents: editing.maxStudents ? Number(editing.maxStudents) : null,
          minAttendancePct: editing.minAttendancePct ? Number(editing.minAttendancePct) : null,
          condonationPct: editing.condonationPct ? Number(editing.condonationPct) : null,
          ciPct: editing.ciPct ? Number(editing.ciPct) : null,
          seePct: editing.seePct ? Number(editing.seePct) : null,
          passThresholdPct: editing.passThresholdPct ? Number(editing.passThresholdPct) : null,
          seePassThresholdPct: editing.seePassThresholdPct ? Number(editing.seePassThresholdPct) : null,
          credits: editing.credits ? Number(editing.credits) : null,
          classInchargeId: editing.classInchargeId || null,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setEditing(null);
        load();
      }
    } finally {
      setEditSaving(false);
    }
  };

  const deleteClass = async (id: string) => {
    if (!confirm("Deactivate this class? It will be hidden from lists but roster/history preserved.")) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/classes/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (res.ok && json.success) load();
    } finally {
      setDeletingId(null);
    }
  };

  const classInspection = active
    ? {
        kind: "class",
        title: active.name ?? `${deptName(active.departmentId)} ${active.year} ${active.section}`,
        subtitle: `${active.program ?? ""} · ${active.regulation ?? ""} · Year ${active.year} · ${active.section} · Sem ${active.semester ?? "—"}`,
        status: (
          <span
            className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
              active.isActive
                ? "bg-emerald-500/15 text-action-success"
                : "bg-bg-elevated text-text-muted"
            }`}
          >
            {active.isActive ? "ACTIVE" : "INACTIVE"}
          </span>
        ),
        sections: [
          {
            title: "Overview",
            content: (
              <KVPairs
                items={[
                  { label: "Department", value: deptName(active.departmentId) },
                  { label: "HOD Status", value: (() => { const { assigned, hodName } = deptHodStatus(active.departmentId); return assigned ? hodName : "Not Assigned"; })() },
                  { label: "Program / Regulation", value: `${active.program ?? "—"} · ${active.regulation ?? "—"}` },
                  { label: "Year / Section", value: `${active.year} · ${active.section}` },
                  { label: "Academic Year", value: active.academicYear ?? "—" },
                  { label: "Semester", value: active.semester != null ? String(active.semester) : "—" },
                  ...(active.roomNumber ? [{ label: "Room", value: active.roomNumber }] : []),
                  { label: "Capacity (auto)", value: String(active.studentCount ?? 0) },
                  { label: "Max Students", value: active.maxStudents != null ? String(active.maxStudents) : "—" },
                  { label: "Credits", value: active.credits != null ? String(active.credits) : "—" },
                  { label: "Instructional Days", value: active.instructionalDays != null ? String(active.instructionalDays) : "—" },
                  { label: "Min Attendance %", value: active.minAttendancePct != null ? `${active.minAttendancePct}%` : "—" },
                  { label: "Condonation %", value: active.condonationPct != null ? `${active.condonationPct}%` : "—" },
                ]}
              />
            ),
          },
          {
            title: "Evaluation",
            content: (
              <KVPairs
                items={[
                  { label: "CIE %", value: active.ciPct != null ? `${active.ciPct}%` : "—" },
                  { label: "SEE %", value: active.seePct != null ? `${active.seePct}%` : "—" },
                  { label: "Pass %", value: active.passThresholdPct != null ? `${active.passThresholdPct}%` : "—" },
                  { label: "SEE Pass %", value: active.seePassThresholdPct != null ? `${active.seePassThresholdPct}%` : "—" },
                  { label: "Min Students", value: active.minStudents != null ? String(active.minStudents) : "—" },
                ]}
              />
            ),
          },
          {
            title: "Actions",
            content: (
              <div className="flex flex-wrap gap-2">
                <InspectorButton href={`/admin/classes/${encodeURIComponent(active.id)}`} variant="primary">
                  <ChevronRight className="size-3.5" /> Roster
                </InspectorButton>
                <InspectorButton href={`/admin/classes/${encodeURIComponent(active.id)}/timetable`} variant="ghost">
                  <ChevronRight className="size-3.5" /> Timetable
                </InspectorButton>
                <InspectorButton onClick={() => openEdit(active)} variant="ghost">
                  <Pencil className="size-3.5" /> Edit
                </InspectorButton>
                <InspectorButton onClick={() => deleteClass(active.id)} variant="ghost">
                  <Trash2 className="size-3.5" /> Delete
                </InspectorButton>
              </div>
            ),
          },
        ],
      }
    : null;

  if (loading) {
    return (
      <div className="space-y-4 p-4 md:p-6">
        <ContextSituationBar
          roleLabel="Campus Admin"
          purpose="Teaching groups by department, year, and section"
          why="Renaming or retiring a class affects historical reports and live dashboards that reference it."
          contextLabel="Teaching groups by department, year, and section"
          statusSummary="Review current teaching groups by department, year, and section state and take action below."
          primaryAction={{ label: "Admin Overview", href: "/admin" }}
          secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
        />
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 py-4 md:py-6">
      <PageHeader title="Classes" subtitle="Teaching groups by department, year, and section" onRefresh={load} />

      <WidgetBoundary title="Create class">
        <form onSubmit={create} className="surface-card p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 items-end">
          <label className="block sm:col-span-2 md:col-span-1">
            <span className="text-xs font-semibold text-text-secondary block mb-1">Department</span>
            <select
              value={draft.departmentId}
              onChange={(e) => setDraft((d) => ({ ...d, departmentId: e.target.value }))}
              className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm"
              required
            >
              <option value="">Select</option>
              {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            {draft.departmentId && (() => {
              const { assigned, hodName } = deptHodStatus(draft.departmentId);
              if (!assigned) {
                return <p className="text-[10px] text-amber-500 mt-1">⚠ This department has no HOD assigned ({hodName}).</p>;
              }
              return null;
            })()}
            {draft.departmentId && (() => {
              const { assigned, hodName } = deptHodStatus(draft.departmentId);
              if (!assigned) {
                return <p className="text-[10px] text-amber-500 mt-1">⚠ This department has no HOD assigned ({hodName}).</p>;
              }
              return null;
            })()}
          </label>
          <label>
            <span className="text-xs font-semibold text-text-secondary block mb-1">Year</span>
            <input type="number" min="1" max="10" value={draft.year} onChange={(e) => setDraft((d) => ({ ...d, year: e.target.value }))}
              placeholder="1" required className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm" />
          </label>
          <label>
            <span className="text-xs font-semibold text-text-secondary block mb-1">Section</span>
            <input value={draft.section} onChange={(e) => setDraft((d) => ({ ...d, section: e.target.value }))}
              placeholder="A" required className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm" />
          </label>
          <label>
            <span className="text-xs font-semibold text-text-secondary block mb-1">Name (optional)</span>
            <input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="e.g. CSE 2-A" className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm" />
          </label>
          <label>
            <span className="text-xs font-semibold text-text-secondary block mb-1">Program</span>
            <input value={draft.program} onChange={(e) => setDraft((d) => ({ ...d, program: e.target.value }))}
              className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm" />
          </label>
          <label>
            <span className="text-xs font-semibold text-text-secondary block mb-1">Regulation</span>
            <input value={draft.regulation} onChange={(e) => setDraft((d) => ({ ...d, regulation: e.target.value }))}
              className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm" />
          </label>
          <label>
            <span className="text-xs font-semibold text-text-secondary block mb-1">Semester</span>
            <select value={draft.semester} onChange={(e) => setDraft((d) => ({ ...d, semester: e.target.value }))}
              className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm">
              {SEMESTERS.map((s) => <option key={s} value={String(s)}>{`Sem ${s}`}</option>)}
            </select>
          </label>
          <label>
            <span className="text-xs font-semibold text-text-secondary block mb-1">Room</span>
            <input value={draft.roomNumber} onChange={(e) => setDraft((d) => ({ ...d, roomNumber: e.target.value }))}
              placeholder="B101" className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm" />
          </label>
          <button type="submit" disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-11 bg-action-primary text-white text-xs font-semibold disabled:opacity-50 col-span-full sm:col-span-1 md:col-span-1 lg:col-span-1">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Add
          </button>
        </form>

        {/* Advanced fields live in the Edit dialog after creation (full configuration UI). */}
        <div className="surface-card p-4 mt-3 border border-border/60 rounded-xl">
          <p className="text-xs text-text-muted">
            Academic year, capacity thresholds, attendance %, CIE/SEE evaluation, and credits are
            configured in the <strong>Edit</strong> dialog after creation.
          </p>
        </div>
      </WidgetBoundary>

      <WidgetBoundary title="Class list">
        <div className="glass-card">
          <div className="surface-card p-4 flex flex-wrap items-center gap-2">
            <Layers className="w-4 h-4 text-action-primary" />
            <span className="text-sm font-semibold">{filtered.length} classes</span>
            <div className="ml-auto relative min-w40">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter…"
                className="surface-card pl-8 pr-3 py-1.5 min-h-11 bg-bg-elevated text-xs w-full sm:w-40" />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-text-muted border-b border-border">
                  <th className="p-3 text-left">Department</th>
                  <th className="p-3 text-left">Year</th>
                  <th className="p-3 text-left">Section</th>
                  <th className="p-3 text-left">Name</th>
                  <th className="p-3 text-left">Room</th>
                  <th className="p-3 text-left">Students</th>
                  <th className="p-3 text-left">Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.length === 0 && (
                  <tr><td colSpan={8} className="p-6 text-center text-text-muted">No classes yet.</td></tr>
                )}
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setActive(r)}
                    className="hover:bg-bg-elevated/40 cursor-pointer"
                  >
                    <td className="p-3 text-text-primary">
                      <span>{deptName(r.departmentId)}</span>
                      {(() => {
                        const { assigned, hodName } = deptHodStatus(r.departmentId);
                        if (!assigned) {
                          return <span className="ml-1 text-[10px] font-semibold uppercase px-1 py-0.5 rounded bg-amber-500/15 text-amber-500">HOD Not Assigned</span>;
                        }
                        return <span className="ml-1 text-[10px] font-semibold uppercase px-1 py-0.5 rounded bg-emerald-500/15 text-action-success">HOD: {hodName}</span>;
                      })()}
                    </td>
                    <td className="p-3 tabular-nums">{r.year}</td>
                    <td className="p-3 font-medium">{r.section}</td>
                    <td className="p-3 text-text-muted">{r.name ?? "—"}</td>
                    <td className="p-3 text-text-muted">{r.roomNumber ?? "—"}</td>
                    <td className="p-3 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-text-muted" />
                        {r.studentCount ?? 0}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${r.isActive ? "bg-emerald-500/15 text-action-success" : "bg-bg-elevated text-text-muted"}`}>
                        {r.isActive ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="p-3 text-text-muted">
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button onClick={() => openEdit(r)} className="p-1.5 rounded hover:bg-bg-elevated" aria-label="Edit class" title="Edit">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => deleteClass(r.id)} disabled={deletingId === r.id} className="p-1.5 rounded hover:bg-rose-500/10 text-rose-400 disabled:opacity-50" aria-label="Delete class" title="Delete">
                          {deletingId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </WidgetBoundary>

      {/* Edit modal with full configuration tabs */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="surface-card w-full max-w-2xl p-5 space-y-4 md:p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Edit Class Configuration</h3>
              <button onClick={() => setEditing(null)} className="text-muted hover:text-text-primary"><X className="w-4 h-4" /></button>
            </div>

            <div className="flex gap-2 text-xs border-b border-border pb-2">
              {["basic", "academic", "attendance", "evaluation"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setEditorTab(tab)}
                  className={`px-3 py-1.5 rounded-t-lg text-sm font-medium transition ${
                    editorTab === tab
                      ? "bg-indigo-500 text-white border-indigo-500"
                      : "text-text-muted hover:bg-bg-elevated"
                  }`}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* basic */}
              {editorTab === "basic" && (
                <div className="space-y-3 md:col-span-2">
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Name</span>
                    <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. CSE 2-A"
                      className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Room</span>
                    <input value={editing.roomNumber} onChange={(e) => setEditing({ ...editing, roomNumber: e.target.value })} placeholder="B101"
                      className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={editing.isActive} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />
                    Active
                  </label>
                </div>
              )}
              {/* academic */}
              {editorTab === "academic" && (
                <div className="space-y-3">
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Program</span>
                    <input value={editing.program} onChange={(e) => setEditing({ ...editing, program: e.target.value })} placeholder="B.Tech Regular"
                      className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Regulation</span>
                    <input value={editing.regulation} onChange={(e) => setEditing({ ...editing, regulation: e.target.value })} placeholder="JJR23"
                      className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Academic Year</span>
                    <input value={editing.academicYear} onChange={(e) => setEditing({ ...editing, academicYear: e.target.value })} placeholder="2026-27"
                      className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Semester</span>
                    <select value={editing.semester} onChange={(e) => setEditing({ ...editing, semester: e.target.value })}
                      className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm">
                      {SEMESTERS.map((s) => <option key={s} value={String(s)}>{`Sem ${s}`}</option>)}
                    </select>
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Instructional Days</span>
                    <input type="number" value={editing.instructionalDays} onChange={(e) => setEditing({ ...editing, instructionalDays: e.target.value })}
                      placeholder="90" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Credits</span>
                    <input type="number" value={editing.credits} onChange={(e) => setEditing({ ...editing, credits: e.target.value })}
                      placeholder="0" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                </div>
              )}
              {/* attendance */}
              {editorTab === "attendance" && (
                <div className="space-y-3">
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Min Attendance %</span>
                    <input type="number" value={editing.minAttendancePct} onChange={(e) => setEditing({ ...editing, minAttendancePct: e.target.value })}
                      placeholder="75" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Condonation %</span>
                    <input type="number" value={editing.condonationPct} onChange={(e) => setEditing({ ...editing, condonationPct: e.target.value })}
                      placeholder="65" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Min Students (offer)</span>
                    <input type="number" value={editing.minStudents} onChange={(e) => setEditing({ ...editing, minStudents: e.target.value })}
                      placeholder="—" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Max Students</span>
                    <input type="number" value={editing.maxStudents} onChange={(e) => setEditing({ ...editing, maxStudents: e.target.value })}
                      placeholder="—" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                </div>
              )}
              {/* evaluation */}
              {editorTab === "evaluation" && (
                <div className="space-y-3">
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">CIE %</span>
                    <input type="number" value={editing.ciPct} onChange={(e) => setEditing({ ...editing, ciPct: e.target.value })}
                      placeholder="25" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">SEE %</span>
                    <input type="number" value={editing.seePct} onChange={(e) => setEditing({ ...editing, seePct: e.target.value })}
                      placeholder="75" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">Pass %</span>
                    <input type="number" value={editing.passThresholdPct} onChange={(e) => setEditing({ ...editing, passThresholdPct: e.target.value })}
                      placeholder="40" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted">SEE Pass %</span>
                    <input type="number" value={editing.seePassThresholdPct} onChange={(e) => setEditing({ ...editing, seePassThresholdPct: e.target.value })}
                      placeholder="35" className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm" />
                  </label>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-border/40">
              <button onClick={saveEdit} disabled={editSaving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-500 text-white text-sm disabled:opacity-50">
                {editSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Pencil className="w-3.5 h-3.5" />} Save Configuration
              </button>
              <button onClick={() => setEditing(null)} className="px-3 py-1.5 text-sm text-muted hover:text-text-primary">Cancel</button>
            </div>
          </div>
        </div>
      )}

      <EntityInspector inspection={classInspection} onClose={() => setActive(null)} />
      <DrillDownNav links={ [
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/attendance", label: "Attendance" },
        { href: "/admin/faculty", label: "Faculty" },
        { href: "/admin/classes", label: "Classes" },
        { href: "/admin/audit-logs", label: "Audit Logs" },
      ] } />
    </div>
  );
}

export default function AdminClassesPage() {
  return <AdminClassesInner />;
}