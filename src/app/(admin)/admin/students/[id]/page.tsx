"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeft, User, Mail, Phone, Building2, Home, Clock,
  ShieldCheck, GraduationCap,
} from "lucide-react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { EmptyState } from "@/components/shared/EmptyState";
import { SectionCard } from "@/components/admin/shared/SectionCard";
import { StudentInfographicPanel } from "@/components/shared/StudentInfographicPanel";
import { getAuthHeaders } from "@/lib/utils";
import Link from "next/link";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface HistoryItem {
  direction?: string;
  gate?: string;
  timestamp?: string;
  status?: string;
  note?: string;
}

interface DeptOption {
  code: string;
  name: string;
}

interface ClassOption {
  id: string;
  department_id: string;
  year: number;
  section: string;
  name: string | null;
  room_number: string | null;
}

interface AcademicEntry {
  academic_year: string | null;
  program: string | null;
  branch: string | null;
  entry_mode: string | null;
  regulation: string | null;
  year_of_study: number | null;
  section: string | null;
  academic_status: string | null;
  event_reason: string | null;
  effective_from: string;
  effective_to: string | null;
}

/**
 * /admin/students/[id] — full student drill-down.
 *
 * Data is real, not fabricated:
 *   - /api/persons/[id]            → identity + student_details
 *   - /api/persons/[guardianId]    → linked guardian record (by user UUID)
 *   - /api/students/[id]/attendance → 30-day attendance aggregate
 *   - /api/students/[id]/academic-history → versioned study placements
 *   - /api/persons/[id]/history   → movement log
 *   - /api/departments + /api/admin/classes → cascading class-assignment
 *     choices (human-readable, DB-backed; never raw numeric ids)
 * Class edits PATCH /api/students/[id]; the server validates the class
 * triple and writes a STUDENT_CLASS_ASSIGNED audit entry (previous → next).
 */
export default function AdminStudentDetailPage() {
  return (
    <>
      <AdminStudentDetail />
    </>
  );
}

function AdminStudentDetail() {
  const { id } = useParams<{ id: string }>();

  const [record, setRecord] = useState<any | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [guardian, setGuardian] = useState<any | null>(null);
  const [attendance, setAttendance] = useState<any | null>(null);
  const [academic, setAcademic] = useState<{ current: AcademicEntry | null; entries: AcademicEntry[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editDept, setEditDept] = useState("");
  const [editYear, setEditYear] = useState("");
  const [editSection, setEditSection] = useState("");
  const [assignError, setAssignError] = useState<string | null>(null);
  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);

  const person: any = record?.person ?? record;
  const sd: any = person?.studentDetails ?? {};

  useEffect(() => {
    if (!id) return;
    let alive = true;
    const headers = getAuthHeaders();
    setLoading(true);
    Promise.all([
      fetch(`/api/persons/${encodeURIComponent(id)}`, { headers, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`/api/persons/${encodeURIComponent(id)}/history?limit=20`, { headers, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`/api/departments`, { headers, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`/api/admin/classes?limit=200`, { headers, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([rec, hist, deptRes, classRes]) => {
      if (!alive) return;
      const histArr = Array.isArray(hist?.data?.history)
        ? hist.data.history
        : Array.isArray(hist?.data)
          ? hist.data
          : Array.isArray(hist?.data?.items)
            ? hist.data.items
            : [];
      setRecord(rec?.data ?? rec);
      setHistory(histArr);

      const deptList: DeptOption[] = Array.isArray(deptRes?.data)
        ? deptRes.data
            .filter((d: any) => d && d.code)
            .map((d: any) => ({ code: String(d.code), name: String(d.name ?? d.code) }))
        : Array.isArray(deptRes?.data?.departments)
          ? deptRes.data.departments
              .filter((d: any) => d && d.code)
              .map((d: any) => ({ code: String(d.code), name: String(d.name ?? d.code) }))
          : [];
      setDepartments(deptList);

      const classItems: ClassOption[] = Array.isArray(classRes?.data?.items)
        ? classRes.data.items
        : [];
      setClasses(classItems);

      const p = rec?.data?.person ?? rec?.person ?? rec?.data ?? rec;
      const guardianId: string | undefined = p?.guardianId ?? p?.studentDetails?.guardianId;
      if (guardianId) {
        fetch(`/api/persons/${encodeURIComponent(guardianId)}`, { headers, cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((g) => {
            if (!alive) return;
            setGuardian(g?.data?.person ?? g?.person ?? g?.data ?? null);
          })
          .catch(() => {});
      }

      const studentUuid: string | undefined = p?.id;
      if (studentUuid) {
        fetch(`/api/students/${encodeURIComponent(studentUuid)}/attendance`, { headers, cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((a) => {
            if (!alive) return;
            setAttendance(a?.data ?? null);
          })
          .catch(() => {});
        fetch(`/api/students/${encodeURIComponent(studentUuid)}/academic-history`, { headers, cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((a) => {
            if (!alive) return;
            setAcademic(a?.data ?? null);
          })
          .catch(() => {});
      }

      setLoading(false);
    });
    return () => { alive = false; };
  }, [id]);

  const deptLabel = useMemo(() => {
    const map = new Map(departments.map((d) => [d.code, d.name]));
    return (code: string | null | undefined) =>
      code ? (map.get(code) ?? code) : "—";
  }, [departments]);

  const classesForDept = useMemo(
    () => classes.filter((c) => !editDept || c.department_id === editDept),
    [classes, editDept],
  );
  const yearsForDept = useMemo(
    () => Array.from(new Set(classesForDept.map((c) => c.year))).sort((a, b) => a - b),
    [classesForDept],
  );
  const sectionsForYear = useMemo(
    () =>
      Array.from(
        new Set(
          classesForDept
            .filter((c) => !editYear || c.year === Number(editYear))
            .map((c) => c.section),
        ),
      ).sort(),
    [classesForDept, editYear],
  );

  const currentAssignment = useMemo(() => {
    if (!person) return null;
    const dept = String(sd.department ?? person.department ?? "");
    const year = person.year ?? sd.year;
    const section = person.section ?? sd.section;
    const cls = classes.find(
      (c) => c.department_id === dept && c.year === Number(year) && c.section === section,
    );
    return {
      text: `${deptLabel(dept)} · Y${year ?? "—"} · ${section ?? "—"}`,
      classInfo: cls
        ? `Class "${cls.name ?? "unamed"}" (room ${cls.room_number ?? "TBD"})`
        : "No matching class row in /admin/classes",
    };
  }, [person, sd, classes, deptLabel]);

  const startEdit = () => {
    setEditDept(String(sd.department ?? person?.department ?? ""));
    setEditYear(person?.year != null ? String(person.year) : "");
    setEditSection(person?.section ?? "");
    setAssignError(null);
    setEditing(true);
  };

  const handleSaveAssign = async () => {
    setSaving(true);
    setAssignError(null);
    try {
      const body: Record<string, unknown> = {};
      if (editDept) body.department = editDept;
      if (editYear.trim()) body.year = Number(editYear);
      if (editSection.trim()) body.section = editSection.trim();
      const res = await fetch(`/api/students/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setAssignError(
          errBody?.error?.message ?? `Save failed (${res.status}). Check the class exists and allotment rules.`,
        );
        return;
      }
      setEditing(false);
      const rec = await fetch(`/api/persons/${encodeURIComponent(id)}`, { headers: getAuthHeaders(), cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null,
      ).catch(() => null);
      if (rec) setRecord(rec?.data ?? rec);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <PageHeader title="Student Profile" subtitle="Loading…" />
        <p className="text-sm text-text-muted">Loading student record…</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Full record, movement history, flags, and guardian link"
        why="Edit fields here with care — attendance % and pass eligibility update live for that student."
        contextLabel="Full record, movement history, flags, and guardian link"
        statusSummary="Review the full student record and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <PageHeader
        title="Student Profile"
        subtitle="Full record, movement history, flags, and guardian link"
        breadcrumb={[
          { label: "Students", href: "/admin/students" },
          { label: person?.fullName ?? id ?? "Detail", href: "/admin/students" },
        ]}
      />

      {!person ? (
        <WidgetBoundary title="Not found">
          <EmptyState
            title="Record not found"
            description={`No student matched the id "${id}". The roster may have changed since this link was opened.`}
          />
        </WidgetBoundary>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Identity card */}
          <div className="lg:col-span-1 space-y-4">
            <SectionCard title="Identity" showHeader={false}>
              <div className="text-center space-y-3">
                <div className="w-24 h-24 mx-auto rounded-full bg-action-primary/10 flex items-center justify-center text-3xl font-black text-action-primary ring-2 ring-action-primary/25">
                  {(person?.fullName ?? person?.name ?? "S")
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w: string) => w[0]?.toUpperCase())
                    .join("")}
                </div>
                <div>
                  <p className="text-lg font-bold text-text-primary">
                    {person?.fullName ?? person?.name ?? "Student"}
                  </p>
                  <p className="font-mono text-xs text-text-muted">
                    {person?.uniqueId ?? person?.roll ?? id}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    (person?.status ?? "ACTIVE").startsWith("ACTIVE")
                      ? "bg-emerald-500/10 text-action-success border border-emerald-500/30"
                      : "bg-rose-500/10 text-action-danger border border-rose-500/30"
                  }`}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {person?.status ?? "UNKNOWN"}
                </span>
              </div>
            </SectionCard>

            {/* Guardian record */}
            <SectionCard title="Guardian / Parent">
              {guardian ? (
                <div className="space-y-2 text-sm">
                  <Fact label="Name" value={guardian.fullName ?? guardian.name} icon={User} />
                  <Fact label="Role" value={guardian.role ?? "guardian"} icon={ShieldCheck} />
                  <Fact label="Phone" value={guardian.phone ?? sd.parentMobile} icon={Phone} />
                  <Fact label="Email" value={guardian.email ?? sd.parentEmail} icon={Mail} />
                  <p className="text-xs text-text-muted">
                    Linked via guardianId {person.guardianId ?? sd.guardianId ? "· record found" : ""}
                  </p>
                </div>
              ) : (
                <EmptyState
                  title="No linked guardian record"
                  description={
                    person.guardianId || sd.guardianId
                      ? "A guardianId is set but no matching person record was found."
                      : "No guardian is linked to this student. Link one from the student import or registration flow."
                  }
                />
              )}
            </SectionCard>

            {/* 30-day attendance */}
            <SectionCard title="Attendance (30 days)">
              {attendance ? (
                <div className="space-y-2 text-sm">
                  <p className="text-2xl font-bold text-text-primary tabular-nums">
                    {attendance.attendanceRate != null ? `${attendance.attendanceRate}%` : "—"}
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-xs text-text-muted">
                    <span><b className="text-text-primary">{attendance.presentClasses ?? 0}</b> present</span>
                    <span><b className="text-text-primary">{attendance.absentClasses ?? 0}</b> absent</span>
                    <span><b className="text-text-primary">{attendance.lateClasses ?? 0}</b> late</span>
                  </div>
                  {(attendance.totalClasses ?? 0) === 0 && (
                    <p className="text-xs text-text-muted">No attendance records in the last 30 days.</p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-text-muted">Attendance summary unavailable.</p>
              )}
            </SectionCard>
          </div>

          {/* Detail grid */}
          <div className="lg:col-span-2 space-y-4">
            <SectionCard title="Profile details">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Fact label="Email" value={person?.email ?? sd.email} icon={Mail} />
                <Fact label="Phone" value={person?.phone ?? sd.mobile} icon={Phone} />
                <Fact label="Department" value={deptLabel(sd.department ?? person?.department)} icon={Building2} />
                <Fact label="Course / Year" value={person?.course ? `${person.course} · Y${person.year ?? ""}` : undefined} icon={GraduationCap} />
                <Fact label="Hostel" value={person?.hostelBlock ? `${person.hostelBlock} · ${person.roomNumber ?? "—"}` : "Day scholar"} icon={Home} />
                <Fact label="Guardian" value={person?.guardianId || sd.guardianId ? "Linked" : "Not linked"} icon={User} />
              </div>
            </SectionCard>

            {/* Basic details (only fields the record actually carries) */}
            <SectionCard title="Basic details">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Fact label="Date of birth" value={sd.dob} />
                <Fact label="Blood group" value={sd.bloodGroup} />
                <Fact label="Gender" value={sd.gender} />
                <Fact label="Nationality" value={sd.nationality} />
                <Fact label="Admission date" value={sd.admissionDate} />
                <Fact label="Admission category" value={sd.admissionCategory} />
                <Fact label="HT number" value={sd.htNo} />
                <Fact label="Batch" value={sd.batch} />
                <Fact label="Current address" value={sd.address} />
                <Fact label="City / District" value={[sd.city, sd.district].filter(Boolean).join(" · ")} />
              </div>
            </SectionCard>

            {/* Parent / guardian info (stored on the student record) */}
            <SectionCard title="Parent / Guardian">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Fact label="Father / Guardian" value={sd.fatherGuardianName ?? sd.fatherName} />
                <Fact label="Mother" value={sd.motherName} />
                <Fact label="Parent mobile" value={sd.parentMobile} />
                <Fact label="Parent email" value={sd.parentEmail} />
                <Fact label="Father occupation" value={sd.fatherOccupation} />
              </div>
            </SectionCard>

            {/* Academic profile */}
            <SectionCard title="Academic profile">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Fact label="Regulation" value={sd.regulation} />
                <Fact label="Semester" value={sd.semester ? `Semester ${sd.semester}` : undefined} />
                <Fact label="Branch" value={sd.branch} />
                <Fact label="Course" value={sd.course ?? person?.course} />
              </div>
            </SectionCard>

            {/* Class assignment with cascading, human-readable selects */}
            <SectionCard title="Assign to class">
              {editing ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-text-muted mb-1">Department</label>
                      <select
                        className="w-full rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        value={editDept}
                        onChange={(e) => {
                          setEditDept(e.target.value);
                          setEditYear("");
                          setEditSection("");
                        }}
                      >
                        <option value="">— select —</option>
                        {departments.map((d) => (
                          <option key={d.code} value={d.code}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-text-muted mb-1">Year</label>
                      <select
                        className="w-full rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        value={editYear}
                        onChange={(e) => {
                          setEditYear(e.target.value);
                          setEditSection("");
                        }}
                      >
                        <option value="">— select —</option>
                        {yearsForDept.map((y) => (
                          <option key={y} value={String(y)}>Year {y}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-text-muted mb-1">Section</label>
                      <select
                        className="w-full rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        value={editSection}
                        onChange={(e) => setEditSection(e.target.value)}
                      >
                        <option value="">— select —</option>
                        {sectionsForYear.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <p className="text-xs text-text-muted">
                    {currentAssignment ? `Currently ${currentAssignment.text}` : "No current assignment."}
                    {" "}{currentAssignment?.classInfo}
                  </p>
                  {assignError && (
                    <div className="text-xs px-2 py-1.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-600">
                      {assignError}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveAssign}
                      className="rounded bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {saving ? "Saving…" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="rounded border border-border bg-bg-surface px-3 py-1.5 text-xs text-text-muted hover:bg-bg-elevated"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div>
                    <span className="text-text-primary">{currentAssignment?.text ?? "—"}</span>
                    <p className="text-xs text-text-muted mt-0.5">{currentAssignment?.classInfo}</p>
                  </div>
                  <button
                    type="button"
                    onClick={startEdit}
                    className="rounded border border-border bg-bg-surface px-2 py-1 text-xs text-text-muted hover:bg-bg-elevated"
                  >
                    Edit
                  </button>
                </div>
              )}
            </SectionCard>

            {/* Study history */}
            <SectionCard title="Study history" description="Versioned academic placements (newest first)">
              {academic && academic.entries.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-text-muted uppercase text-[10px] tracking-wide">
                        <th className="text-left py-1.5 pr-3">Year</th>
                        <th className="text-left py-1.5 pr-3">Program</th>
                        <th className="text-left py-1.5 pr-3">Branch</th>
                        <th className="text-left py-1.5 pr-3">Regulation</th>
                        <th className="text-left py-1.5 pr-3">Status</th>
                        <th className="text-left py-1.5">Effective</th>
                      </tr>
                    </thead>
                    <tbody>
                      {academic.entries.map((e, i) => (
                        <tr key={i} className="border-t border-border">
                          <td className="py-1.5 pr-3 text-text-primary">{e.academic_year ?? "—"}</td>
                          <td className="py-1.5 pr-3 text-text-primary">{e.program ?? "—"}</td>
                          <td className="py-1.5 pr-3 text-text-primary">{e.branch ?? "—"}</td>
                          <td className="py-1.5 pr-3 text-text-primary">{e.regulation ?? "—"}</td>
                          <td className="py-1.5 pr-3">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              e.academic_status === "active"
                                ? "bg-emerald-500/10 text-action-success"
                                : "bg-amber-500/10 text-action-warning"
                            }`}>
                              {e.academic_status ?? "—"}
                            </span>
                          </td>
                          <td className="py-1.5 text-text-muted">
                            {new Date(e.effective_from).toLocaleDateString("en-IN")}
                            {e.event_reason ? ` · ${e.event_reason}` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  title="No study history recorded"
                  description="No academic placement rows exist for this student yet. The academic configuration module writes them."
                />
              )}
            </SectionCard>

            {/* Movement history */}
            <SectionCard title="Movement history" description="Recent in/out scans">
              {history.length === 0 ? (
                <EmptyState title="No recent movement" description="No in/out scans recorded yet for this student." />
              ) : (
                <ul className="divide-y divide-border">
                  {history.map((h, i) => (
                    <li key={i} className="flex items-center gap-3 py-2.5 text-sm">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          h.direction === "IN" ? "bg-action-success" : "bg-action-danger"
                        }`}
                      />
                      <span className="font-mono text-text-primary">
                        {h.direction === "IN" ? "IN" : h.direction === "OUT" ? "OUT" : h.direction}
                      </span>
                      <span className="text-text-muted">{h.gate ?? "—"}</span>
                      <span className="ml-auto text-xs text-text-muted flex items-center gap-1.5">
                        <Clock className="size-3.5" />
                        {h.timestamp ? new Date(h.timestamp).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <div className="flex">
              <Link
                href="/admin/students"
                className="surface-card inline-flex items-center gap-2 text-xs font-semibold text-text-secondary hover:text-text-primary px-3 py-2">
                <ArrowLeft className="w-3.5 h-3.5" /> Back to roster
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Infographic: attendance verdict + presence + complaints + residence */}
      {person && (
        <WidgetBoundary title="Infographic">
          <StudentInfographicPanel studentId={person.id} />
        </WidgetBoundary>
      )}

      <DrillDownNav links={[
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/attendance", label: "Attendance" },
        { href: "/admin/faculty", label: "Faculty" },
        { href: "/admin/classes", label: "Classes" },
        { href: "/admin/audit-logs", label: "Audit Logs" },
      ]} />
    </div>
  );
}

function Fact({
  label, value, icon: Icon,
}: { label: string; value?: string | number | null; icon?: typeof User }) {
  const text = value == null || value === "" ? "—" : String(value);
  return (
    <div>
      <p className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
        {Icon ? <Icon className="w-3.5 h-3.5" /> : null} {label}
      </p>
      <p className="text-sm text-text-primary mt-0.5">{text}</p>
    </div>
  );
}
