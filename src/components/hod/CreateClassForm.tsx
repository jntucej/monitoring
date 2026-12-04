"use client";

import { useState, useEffect } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { Plus, ChevronRight, Check, X, Users, Calendar, BookOpen } from "lucide-react";
import Link from "next/link";

interface StudentItem {
  id: string;
  name: string;
  roll: string;
  year: number | null;
  section: string | null;
  gender: string | null;
}

interface CreateClassFormProps {
  departmentId: string;
}

export function CreateClassForm({ departmentId }: CreateClassFormProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const [createdClass, setCreatedClass] = useState<{ id: string; name: string | null; section: string } | null>(null);

  // Step 1: class fields
  const [form, setForm] = useState({
    name: "",
    year: "",
    section: "",
    roomNumber: "",
    capacity: "",
  });

  // Step 2: student selection
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const { data: students, loading: studentsLoading } = useApiResource<{ data: StudentItem[] }>(
    departmentId ? `/api/students?departmentId=${departmentId}` : null,
    { ttlMs: 30_000 },
  );

  const allStudents = Array.isArray(students?.data) ? students.data : [];
  const filteredStudents = allStudents.filter(
    (s) =>
      s.year == (form.year ? Number(form.year) : null) &&
      (s.section ?? "").toUpperCase() === form.section.trim().toUpperCase()
  );

  const successToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);

  const toggleStudent = (id: string) => {
    setSelectedStudents((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateClass = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          departmentId,
          year: Number(form.year),
          section: form.section.trim(),
          name: form.name.trim() || null,
          roomNumber: form.roomNumber.trim() || null,
          capacity: form.capacity ? Number(form.capacity) : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        errorToast(json?.error?.message ?? "Failed to create class");
        return;
      }
      setCreatedClass({ id: json.data.id, name: json.data.name, section: json.data.section });
      successToast(`Class "${json.data.name || json.data.section}" created`);
      setStep(2);
      setForm({ name: "", year: "", section: "", roomNumber: "", capacity: "" });
    } catch {
      errorToast("Failed to create class");
    } finally {
      setLoading(false);
    }
  };

  const handleAssignStudents = async () => {
    if (selectedStudents.length === 0 || !createdClass) return;
    try {
      const res = await fetch(`/api/classes/${createdClass.id}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ studentIds: selectedStudents }),
      });
      if (res.ok) {
        successToast(`${selectedStudents.length} students assigned to ${createdClass.name ?? createdClass.section}`);
      } else {
        const json = await res.json().catch(() => ({}));
        errorToast(json?.error?.message ?? "Failed to assign students");
      }
      setStep(3);
    } catch {
      errorToast("Failed to assign students");
    }
  };

  // ── STEP 1: Create class ───────────────────────────────────────────
  if (step === 1) {
    return (
      <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
        <header className="flex items-center gap-2">
          <Plus className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-semibold text-text-primary">Step 1: Create Class</h2>
        </header>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-muted mb-1">Class name</label>
            <input
              className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Data Structures – CSE A"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-muted mb-1">Year *</label>
            <input
              type="number"
              min="1"
              className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })}
              placeholder="2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-muted mb-1">Section *</label>
            <input
              className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={form.section}
              onChange={(e) => setForm({ ...form, section: e.target.value })}
              placeholder="A"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-muted mb-1">Capacity</label>
            <input
              type="number"
              min="1"
              className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value })}
              placeholder="60"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-text-muted mb-1">Room number</label>
          <input
            className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            value={form.roomNumber}
            onChange={(e) => setForm({ ...form, roomNumber: e.target.value })}
            placeholder="101"
          />
        </div>
        <button
          type="button"
          disabled={loading || !form.year || !form.section}
          onClick={handleCreateClass}
          className="w-full md:w-auto rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-indigo-700 flex items-center gap-2"
        >
          {loading ? "Creating…" : <>Create Class <ChevronRight className="h-4 w-4" /></>}
        </button>
      </section>
    );
  }

  // ── STEP 2: Filter & assign students ──────────────────────────────
  if (step === 2 && createdClass) {
    return (
      <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
        <header className="flex items-center gap-2">
          <Users className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-semibold text-text-primary">Step 2: Assign Students</h2>
        </header>
        <p className="text-xs text-text-muted">
          {createdClass.name ?? createdClass.section} · Filter shows students matching Year {form.year} / Section {form.section}.
          Select which students belong to this class.
        </p>

        {filteredStudents.length === 0 ? (
          <div className="text-sm text-text-muted py-4 text-center">
            No students found for Year {form.year} / Section {form.section}.
            Students are auto-grouped by department + year + section in the DB.
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
            <table className="w-full text-xs">
              <thead className="bg-surface sticky top-0">
                <tr>
                  <th className="border-b border-border p-2 text-left font-semibold">Select</th>
                  <th className="border-b border-border p-2 text-left font-semibold">Name</th>
                  <th className="border-b border-border p-2 text-left font-semibold">Roll</th>
                  <th className="border-b border-border p-2 text-left font-semibold">Gender</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-bg-elevated/30">
                    <td className="border-b border-border p-2">
                      <input
                        type="checkbox"
                        checked={selectedStudents.includes(s.id)}
                        onChange={() => toggleStudent(s.id)}
                        className="h-4 w-4 rounded border-input"
                      />
                    </td>
                    <td className="border-b border-border p-2">{s.name}</td>
                    <td className="border-b border-border p-2">{s.roll}</td>
                    <td className="border-b border-border p-2">{s.gender ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center gap-3">
          <span className="text-xs text-text-muted">{selectedStudents.length} selected</span>
          <button
            type="button"
            disabled={selectedStudents.length === 0}
            onClick={handleAssignStudents}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 hover:bg-indigo-700 flex items-center gap-2"
          >
            Assign {selectedStudents.length} Students <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  // ── STEP 3: Configure timetable ───────────────────────────────────
  if (step === 3 && createdClass) {
    return (
      <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
        <div className="flex items-center gap-2">
          <Check className="h-5 w-5 text-emerald-600" />
          <h2 className="text-lg font-semibold text-text-primary">Step 3: Configure Timetable</h2>
        </div>
        <p className="text-xs text-text-muted">
          Class "{createdClass.name ?? createdClass.section}" is ready. Now configure its weekly timetable.
        </p>
        <div className="flex gap-3">
          <Link
            href={`/hod/classes/${createdClass.id}/timetable`}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 flex items-center gap-2"
          >
            <Calendar className="h-4 w-4" /> Configure Timetable
          </Link>
          <Link
            href="/hod/classes"
            className="rounded-lg border border-border bg-surface px-4 py-2 text-sm text-text-primary hover:bg-bg-elevated flex items-center gap-2"
          >
            <BookOpen className="h-4 w-4" /> Back to Classes
          </Link>
        </div>
      </section>
    );
  }

  return null;
}
