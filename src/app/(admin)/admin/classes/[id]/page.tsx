"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, use, useEffect, useState } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { getAuthHeaders } from "@/lib/utils";
import { DataTable } from "@/components/ui/DataTable";
import { CheckSquare, Square, Loader2, Users } from "lucide-react";

interface StudentRow {
  id: string;
  name: string;
  roll: string;
  year: number | null;
  section: string | null;
}

function ClassRosterInner({ classId }: { classId: string }) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkYear, setBulkYear] = useState("");
  const [bulkSection, setBulkSection] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/classes/${encodeURIComponent(classId)}/students`, { headers: getAuthHeaders() });
        const json = await res.json().catch(() => ({ success: false, data: [] }));
        if (cancelled) return;
        const rows = Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.items) ? json.data.items : [];
        setStudents(rows.map((r: any) => ({
          id: r.id,
          name: r.name ?? r.fullName ?? "—",
          roll: r.roll ?? r.rollNumber ?? "—",
          year: r.year ?? null,
          section: r.section ?? null,
        })));
      } catch { /* silent */ }
      finally { if (!cancelled) setLoading(false); }
    }
    load();
    return () => { cancelled = true; };
  }, [classId]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === students.length) setSelected(new Set());
    else setSelected(new Set(students.map((s) => s.id)));
  };

  const handleBulkAssign = async () => {
    if (selected.size === 0) return;
    setSaving(true);
    try {
      await Promise.all(
        Array.from(selected).map((id) => {
          const body: Record<string, unknown> = {};
          if (bulkYear.trim()) body.year = Number(bulkYear);
          if (bulkSection.trim()) body.section = bulkSection.trim();
          return fetch(`/api/students/${encodeURIComponent(id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", ...getAuthHeaders() },
            body: JSON.stringify(body),
          });
        })
      );
      setSelected(new Set());
      // reload
      const res = await fetch(`/api/classes/${encodeURIComponent(classId)}/students`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => ({ success: false, data: [] }));
      const rows = Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.items) ? json.data.items : [];
      setStudents(rows.map((r: any) => ({
        id: r.id,
        name: r.name ?? r.fullName ?? "—",
        roll: r.roll ?? r.rollNumber ?? "—",
        year: r.year ?? null,
        section: r.section ?? null,
      })));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="View and manage the student roster for this class."
        why="Assigning students to classes by (department, year, section) lets timetables and attendance target the right cohort."
        contextLabel="Class Roster"
        statusTone="info"
        statusSummary={`${students.length} students in this class.`}
        primaryAction={{ label: "Classes", href: "/admin/classes" }}
        secondaryActions={[{ label: "Timetable", href: `/admin/classes/${classId}/timetable` }]}
      />
      <WidgetBoundary name="ClassRoster" title="Student Roster">
        <div className="p-4 min-w-0 space-y-3">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted py-6 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading roster…
            </div>
          ) : students.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-text-muted">
              <Users className="w-8 h-8 opacity-40" />
              <p className="text-sm">No students assigned to this class yet.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={toggleAll}
                  className="flex items-center gap-1 text-text-muted hover:text-text-primary"
                >
                  {selected.size === students.length ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                  {selected.size === students.length ? "Deselect all" : "Select all"}
                </button>
                <span className="text-text-muted">{selected.size} selected</span>
              </div>
              <DataTable
                data={students}
                keyExtractor={(r: any) => r.id}
                columns={[
                  { header: "", accessor: (r: any) => (
                    <button type="button" onClick={() => toggle(r.id)} className="text-text-muted">
                      {selected.has(r.id) ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                    </button>
                  )},
                  { header: "Name", accessor: (r: any) => r.name },
                  { header: "Roll", accessor: (r: any) => <span className="font-mono">{r.roll}</span> },
                  { header: "Year", accessor: (r: any) => r.year ?? "—" },
                  { header: "Section", accessor: (r: any) => r.section ?? "—" },
                ]}
              />
              {selected.size > 0 && (
                <div className="flex items-center gap-2 pt-2 border-t border-border">
                  <span className="text-xs text-text-muted">Bulk assign:</span>
                  <input
                    type="number"
                    placeholder="Year"
                    className="w-16 rounded border border-input bg-input px-2 py-1 text-xs"
                    value={bulkYear}
                    onChange={(e) => setBulkYear(e.target.value)}
                  />
                  <input
                    placeholder="Section"
                    className="w-16 rounded border border-input bg-input px-2 py-1 text-xs"
                    value={bulkSection}
                    onChange={(e) => setBulkSection(e.target.value)}
                  />
                  <button
                    type="button"
                    disabled={saving || (!bulkYear.trim() && !bulkSection.trim())}
                    onClick={handleBulkAssign}
                    className="rounded bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? "Saving…" : `Assign ${selected.size} student(s)`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </WidgetBoundary>      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}

function ClassRosterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const classId = decodeURIComponent(id);
  return (
    <Suspense fallback={<PageLoading />}>
      <ClassRosterInner classId={classId} />
    </Suspense>
  );
}

export default ClassRosterPage;
