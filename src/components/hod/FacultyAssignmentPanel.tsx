"use client";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { User, BookOpen, X, Check, Plus } from "lucide-react";

interface FacultyMember {
  id: string;
  name: string;
  email: string;
  uniqueId?: string;
  employee_details?: {
    designation?: string;
  } | null;
}

interface ClassItem {
  id: string;
  name: string | null;
  section: string;
  year: number;
}

interface Assignment {
  id: string;
  facultyId: string;
  facultyName?: string;
  classId: string;
  className?: string;
  subjectCode: string;
  role: string;
  isActive: boolean;
}

export function FacultyAssignmentPanel() {
  const [selectedFaculty, setSelectedFaculty] = useState<string>("");
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedRole, setSelectedRole] = useState<"subject_faculty" | "assistant">("subject_faculty");
  const [saving, setSaving] = useState(false);

  const { data: facultyData } = useApiResource<{ data: FacultyMember[] }>("/api/hod/faculty", { ttlMs: 30_000 });
  const { data: classesData } = useApiResource<{ data: ClassItem[] }>("/api/classes", { ttlMs: 30_000 });
  const { data: assignmentsData, refresh: refreshAssignments } = useApiResource<{ data: Assignment[] }>("/api/faculty-assignments", { ttlMs: 60_000 });

  const faculty = Array.isArray(facultyData?.data) ? facultyData.data : [];
  const classes = Array.isArray(classesData?.data) ? classesData.data : [];
  const assignments = Array.isArray(assignmentsData?.data) ? assignmentsData.data : [];

  const successToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);

  const handleAssign = async () => {
    if (!selectedFaculty || !selectedClass || !selectedSubject.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/faculty-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          facultyId: selectedFaculty,
          classId: selectedClass,
          subjectCode: selectedSubject.trim(),
          role: selectedRole,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        errorToast(json?.error?.message ?? "Assignment failed");
        return;
      }
      successToast("Faculty assigned");
      setSelectedSubject("");
      refreshAssignments();
    } catch {
      errorToast("Assignment failed");
    } finally {
      setSaving(false);
    }
  };

  const facultyLabel = (fid: string) => faculty.find((f) => f.id === fid)?.name ?? fid;
  const classLabel = (cid: string) => {
    const c = classes.find((cl) => cl.id === cid);
    return c ? (c.name ?? c.section) : cid;
  };

  const activeAssignments = assignments.filter((a) => a.isActive);

  return (
    <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
      <header className="flex items-center gap-2">
        <User className="h-5 w-5 text-indigo-600" />
        <h2 className="text-lg font-semibold text-text-primary">Assign Faculty to Classes</h2>
      </header>
      <p className="text-xs text-text-muted">
        Assign a faculty member to a specific subject in a class. One faculty per subject per class.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-text-muted mb-1">Faculty *</label>
          <select
            className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
            value={selectedFaculty}
            onChange={(e) => setSelectedFaculty(e.target.value)}
          >
            <option value="">Select…</option>
            {faculty.map((f) => (
              <option key={f.id} value={f.id}>{f.name} · {f.uniqueId ?? f.email}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-text-muted mb-1">Class *</label>
          <select
            className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
          >
            <option value="">Select…</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name ?? c.section} (Y{c.year})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-text-muted mb-1">Subject code *</label>
          <input
            className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            placeholder="e.g. DS, DBMS, OS"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-text-muted mb-1">Role</label>
          <select
            className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value as "subject_faculty" | "assistant")}
          >
            <option value="subject_faculty">Subject Faculty</option>
            <option value="assistant">Assistant</option>
          </select>
        </div>
      </div>

      <button
        type="button"
        onClick={handleAssign}
        disabled={saving || !selectedFaculty || !selectedClass || !selectedSubject.trim()}
        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 hover:bg-indigo-700 flex items-center gap-2"
      >
        {saving ? "Assigning…" : <><Plus className="h-4 w-4" /> Assign</>}
      </button>

      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wide">
          Active Assignments ({activeAssignments.length})
        </h3>
        {activeAssignments.length === 0 ? (
          <div className="text-xs text-text-muted">No active assignments yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr>
                  <th className="border border-border bg-surface p-2 text-left font-semibold">Faculty</th>
                  <th className="border border-border bg-surface p-2 text-left font-semibold">Class</th>
                  <th className="border border-border bg-surface p-2 text-left font-semibold">Subject</th>
                  <th className="border border-border bg-surface p-2 text-left font-semibold">Role</th>
                </tr>
              </thead>
              <tbody>
                {activeAssignments.map((a) => (
                  <tr key={a.id}>
                    <td className="border border-border p-2">{facultyLabel(a.facultyId)}</td>
                    <td className="border border-border p-2">{classLabel(a.classId)}</td>
                    <td className="border border-border p-2 font-medium">{a.subjectCode}</td>
                    <td className="border border-border p-2 capitalize">{a.role.replace("_", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
