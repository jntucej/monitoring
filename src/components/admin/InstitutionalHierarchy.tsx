"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, GraduationCap, Users, ShieldCheck, Loader2 } from "lucide-react";

/**
 * InstitutionalHierarchy — the institution -> department -> program/year ->
 * class/section structure, wired to the real backends that own each layer:
 *
 *   departments (head/HOD, year heat)   GET /api/departments
 *   classes (dept/year/section rows)    GET /api/admin/classes
 *   faculty per class                   GET /api/admin/assignment-tree?classId=
 *   reassign a department head          POST /api/departments { code, hodUserId }
 *   faculty assignments (add)           POST /api/admin/assignment-tree
 *
 * Nothing is fabricated: every node shows live counts, "No data yet" when
 * a layer is empty, and the head reassignment persists via the real API.
 */

interface DeptRow {
  code: string;
  name: string;
  hod: string;
  totalStudents: number;
  facultyCount: number;
  heatmap: { y1: number; y2: number; y3: number; y4: number; le: number };
}
interface ClassRow {
  id: string;
  department_id: string;
  year: number;
  section: string;
  name: string | null;
  room_number: string | null;
  capacity: number | null;
  is_active: boolean;
}
interface FacultyRow {
  id: string;
  name: string;
  designation?: string;
  employeeId?: string;
}
interface Assignment {
  class_id: string;
  faculty_id: string;
  subject_code: string;
}

export function InstitutionalHierarchy() {
  const [departments, setDepartments] = useState<DeptRow[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [faculty, setFaculty] = useState<FacultyRow[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [openDepts, setOpenDepts] = useState<Record<string, boolean>>({});
  const [openClasses, setOpenClasses] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Head reassignment state (per department).
  const [headSelect, setHeadSelect] = useState<Record<string, string>>({});
  const [headBusy, setHeadBusy] = useState<string | null>(null);
  const [headMsg, setHeadMsg] = useState<Record<string, string>>({});

  // Faculty-assignment composer (per class).
  const [facPick, setFacPick] = useState<Record<string, string>>({});
  const [subjectPick, setSubjectPick] = useState<Record<string, string>>({});
  const [facBusy, setFacBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = { "Content-Type": "application/json" };
      const [deptRes, classRes, facRes, asgRes] = await Promise.all([
        fetch("/api/departments", { headers }).then((r) => r.json()),
        fetch("/api/admin/classes?limit=200", { headers }).then((r) => r.json()),
        fetch("/api/faculty?limit=200", { headers }).then((r) => r.json()),
        fetch("/api/admin/assignment-tree?limit=200", { headers }).then((r) => r.json()),
      ]);
      if (!deptRes?.success) throw new Error(deptRes?.error?.message ?? "departments API failed");
      setDepartments(Array.isArray(deptRes.data) ? deptRes.data : []);
      setClasses(classRes?.success && Array.isArray(classRes.data?.items) ? classRes.data.items : []);
      const facListRaw = facRes?.success
        ? Array.isArray(facRes.data?.items)
          ? facRes.data.items
          : Array.isArray(facRes.data)
            ? facRes.data
            : []
        : [];
      // /api/faculty returns users with a joined employee_details object;
      // flatten to { id, name, designation }.
      setFaculty(
        facListRaw.map((f: Record<string, unknown>) => ({
          id: String(f.id),
          name: String(f.name ?? f.id),
          designation: f.employee_details ? String((f.employee_details as Record<string, unknown>).designation ?? "") : "",
          employeeId: String(f.unique_id ?? ""),
        })),
      );
      setAssignments(asgRes?.success && Array.isArray(asgRes.data?.items) ? asgRes.data.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load hierarchy");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const classesByDept = useMemo(() => {
    const m = new Map<string, ClassRow[]>();
    for (const c of classes) {
      const k = c.department_id;
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return m;
  }, [classes]);

  const facName = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of faculty as Array<{ id: string; name?: string }>) m.set(f.id, f.name ?? f.id);
    return m;
  }, [faculty]);

  const assignmentsForClass = (classId: string) =>
    assignments.filter((a) => a.class_id === classId);

  const reassignHead = async (dept: DeptRow) => {
    const hodUserId = headSelect[dept.code];
    if (!hodUserId) return;
    setHeadBusy(dept.code);
    setHeadMsg({});
    const res = await fetch("/api/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: dept.code, name: dept.name, hodUserId }),
    });
    const body = await res.json().catch(() => null);
    setHeadBusy(null);
    if (res.ok && body?.success) {
      setHeadMsg({ [dept.code]: `Head updated to ${facName.get(hodUserId) ?? hodUserId}.` });
      setHeadSelect((s) => ({ ...s, [dept.code]: "" }));
      void load();
    } else {
      setHeadMsg({ [dept.code]: `Failed: ${body?.error?.message ?? `HTTP ${res.status}`}` });
    }
  };

  const assignFaculty = async (classId: string) => {
    const facultyId = facPick[classId];
    const subject_code = (subjectPick[classId] ?? "").trim();
    if (!facultyId || !subject_code) return;
    setFacBusy(classId);
    const res = await fetch("/api/admin/assignment-tree", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId, facultyId, subject_code }),
    });
    const body = await res.json().catch(() => null);
    setFacBusy(null);
    if (res.ok && body?.success) {
      setFacPick((s) => ({ ...s, [classId]: "" }));
      setSubjectPick((s) => ({ ...s, [classId]: "" }));
      void load();
    } else {
      setHeadMsg({ [classId]: `Failed: ${body?.error?.message ?? `HTTP ${res.status}`}` });
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-4 text-sm text-text-muted">
        <Loader2 className="mr-2 inline size-4 animate-spin" /> Loading institutional hierarchy…
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 text-sm text-action-danger">
        Hierarchy unavailable: {error}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
          <GraduationCap className="size-4 text-action-primary" /> Institutional hierarchy
        </h3>
        <span className="text-xs text-text-muted">
          {departments.length} departments · {classes.length} active classes · {faculty.length} faculty
        </span>
      </div>

      {departments.length === 0 ? (
        <p className="text-xs text-text-muted">No departments configured yet.</p>
      ) : (
        <div className="space-y-2">
          {departments.map((dept) => {
            const deptClasses = classesByDept.get(dept.code) ?? [];
            const open = openDepts[dept.code] ?? false;
            const heat = [
              { label: "Y1", n: dept.heatmap.y1 },
              { label: "Y2", n: dept.heatmap.y2 },
              { label: "Y3", n: dept.heatmap.y3 },
              { label: "Y4", n: dept.heatmap.y4 },
              { label: "LE", n: dept.heatmap.le },
            ];
            return (
              <div key={dept.code} className="rounded-lg border border-border bg-bg-base">
                <button
                  type="button"
                  onClick={() => setOpenDepts((s) => ({ ...s, [dept.code]: !open }))}
                  className="flex w-full items-center gap-2 p-2.5 text-left"
                >
                  {open ? <ChevronDown className="size-4 text-text-muted" /> : <ChevronRight className="size-4 text-text-muted" />}
                  <span className="text-sm font-semibold text-text-primary">{dept.name}</span>
                  <span className="font-mono text-[10px] text-text-muted">{dept.code}</span>
                  <span className="ml-auto flex items-center gap-3 text-[11px] text-text-muted">
                    <span className="flex items-center gap-1">
                      <Users className="size-3.5" /> {dept.totalStudents} students · {dept.facultyCount} faculty
                    </span>
                    <span className={`flex items-center gap-1 ${dept.hod && dept.hod !== "Not Assigned" ? "text-action-success" : "text-amber-500"}`}>
                      <ShieldCheck className="size-3.5" /> {dept.hod && dept.hod !== "Not Assigned" ? `Head: ${dept.hod}` : "Head unassigned"}
                    </span>
                  </span>
                </button>

                {open && (
                  <div className="border-t border-border px-3 pb-3 pt-2 space-y-2.5">
                    {/* Year heat */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {heat.map((h) => (
                        <span key={h.label} className="rounded bg-bg-elevated px-1.5 py-0.5 text-[10px] text-text-secondary">
                          {h.label} {h.n}
                        </span>
                      ))}
                    </div>

                    {/* Head reassignment */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium text-text-muted">Assign head:</span>
                      <select
                        value={headSelect[dept.code] ?? ""}
                        onChange={(e) => setHeadSelect((s) => ({ ...s, [dept.code]: e.target.value }))}
                        className="min-w-44 rounded border border-border bg-bg-surface px-2 py-1 text-[11px]"
                      >
                        <option value="">Select faculty…</option>
                        {faculty.map((f) => (
                          <option key={f.id} value={f.id}>{f.name}{f.designation ? ` (${f.designation})` : ""}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!headSelect[dept.code] || headBusy === dept.code}
                        onClick={() => reassignHead(dept)}
                        className="rounded bg-action-primary px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                      >
                        {headBusy === dept.code ? "Saving…" : "Assign"}
                      </button>
                      {headMsg[dept.code] && <span className="text-[11px] text-action-success">{headMsg[dept.code]}</span>}

                      {/* Class -> section -> faculty */}
                      {deptClasses.map((c) => {
                        const cOpen = openClasses[c.id] ?? false;
                        const facList = assignmentsForClass(c.id);
                        return (
                          <div key={c.id} className="ml-4">
                            <button
                              type="button"
                              onClick={() => setOpenClasses((s) => ({ ...s, [c.id]: !cOpen }))}
                              className="flex items-center gap-1.5 text-[12px] text-text-primary"
                            >
                              {cOpen ? <ChevronDown className="size-3.5 text-text-muted" /> : <ChevronRight className="size-3.5 text-text-muted" />}
                              <span className="font-medium">Y{c.year} · {c.section}</span>
                              <span className="text-[11px] text-text-muted">
                                {c.name ? `("${c.name}") ` : ""}{c.room_number ? `Room ${c.room_number} · ` : ""}cap {c.capacity ?? "—"} · {facList.length} faculty
                              </span>
                            </button>
                            {cOpen && (
                              <div className="ml-4 mt-1.5 space-y-1.5">
                                {facList.length === 0 ? (
                                  <p className="text-[11px] text-text-muted">No faculty assigned to this class yet.</p>
                                ) : (
                                  facList.map((a) => (
                                    <p key={`${a.faculty_id}-${a.subject_code}`} className="text-[11px] text-text-secondary">
                                      {facName.get(a.faculty_id) ?? a.faculty_id} — {a.subject_code}
                                    </p>
                                  ))
                                )}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <select
                                    value={facPick[c.id] ?? ""}
                                    onChange={(e) => setFacPick((s) => ({ ...s, [c.id]: e.target.value }))}
                                    className="min-w-40 rounded border border-border bg-bg-surface px-2 py-1 text-[11px]"
                                  >
                                    <option value="">+ Assign faculty…</option>
                                    {faculty.map((f) => (
                                      <option key={f.id} value={f.id}>{f.name}</option>
                                    ))}
                                  </select>
                                  <input
                                    value={subjectPick[c.id] ?? ""}
                                    onChange={(e) => setSubjectPick((s) => ({ ...s, [c.id]: e.target.value }))}
                                    placeholder="Subject code"
                                    className="w-28 rounded border border-border bg-bg-surface px-2 py-1 text-[11px]"
                                  />
                                  <button
                                    type="button"
                                    disabled={!facPick[c.id] || !subjectPick[c.id]?.trim() || facBusy === c.id}
                                    onClick={() => assignFaculty(c.id)}
                                    className="rounded border border-border px-2 py-1 text-[11px] font-medium text-text-primary disabled:opacity-40"
                                  >
                                    {facBusy === c.id ? "…" : "Assign"}
                                  </button>
                                  {headMsg[c.id] && <span className="text-[11px] text-action-danger">{headMsg[c.id]}</span>}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {deptClasses.length === 0 && (
                        <p className="ml-4 text-[11px] text-text-muted">
                          No active class/section rows for this department yet (create them in Classes).
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
