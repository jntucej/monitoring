"use client";

import { useState, useEffect } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";

interface FacultyMember {
  id: string;
  name: string;
  email: string;
  uniqueId?: string;
}

interface ClassRow {
  id: string;
  name: string | null;
  section: string;
  year: number;
  classTeacherId: string | null;
}

export function ClassTeacherAssigner({ classId }: { classId: string }) {
  const [classRow, setClassRow] = useState<ClassRow | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [newTeacherId, setNewTeacherId] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editFields, setEditFields] = useState({ name: "", roomNumber: "" });

  useEffect(() => {
    fetchClass();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  const { data } = useApiResource<{ data: FacultyMember[] }>(
    `/api/hod/faculty`,
    { ttlMs: 30_000 },
  );
  const faculty = Array.isArray(data?.data) ? data.data : [];

  const fetchClass = async () => {
    const res = await fetch(`/api/classes/${encodeURIComponent(classId)}`, {
      headers: { ...getAuthHeaders() },
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.data) setClassRow(json.data);
  };

  const handleAssign = async () => {
    if (!newTeacherId.trim()) return;
    setAssigning(true);
    try {
      const res = await fetch(`/api/classes/${encodeURIComponent(classId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ classTeacherId: newTeacherId.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json?.error?.message ?? "Assignment failed");
        return;
      }
      setClassRow((prev) => prev ? { ...prev, classTeacherId: newTeacherId.trim() } : null);
      setNewTeacherId("");
      setAssigning(false);
      fetchClass();
    } catch {
      alert("Assignment failed");
      setAssigning(false);
    }
  };

  const startEdit = () => {
    if (classRow) {
      setEditFields({ name: classRow.name ?? "", roomNumber: "" });
      setEditing(true);
    }
  };

  const handleUpdate = async () => {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {};
      if (editFields.name.trim()) payload.name = editFields.name.trim();
      if (editFields.roomNumber.trim()) payload.roomNumber = editFields.roomNumber.trim();
      const res = await fetch(`/api/classes/${encodeURIComponent(classId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json?.error?.message ?? "Update failed");
        return;
      }
      setClassRow((prev) => prev ? { ...prev, name: editFields.name.trim() || null } : null);
      setEditing(false);
      setSaving(false);
      fetchClass();
    } catch {
      alert("Update failed");
      setSaving(false);
    }
  };

  const currentTeacher = classRow?.classTeacherId
    ? faculty.find((f) => f.id === classRow.classTeacherId)
    : null;

  return (
    <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
      <header className="flex items-center gap-2">
        <span className="h-5 w-5 text-indigo-600 rounded-full flex items-center justify-center text-[10px] font-bold">
          {"👩‍🏫"}
        </span>
        <h2 className="text-lg font-semibold text-text-primary">Class Teacher</h2>
        <button
          type="button"
          onClick={startEdit}
          className="ml-auto text-xs text-indigo-600 hover:underline"
        >
          Edit class
        </button>
      </header>
      <p className="text-xs text-text-muted">
        Assign a faculty member as the class teacher. Only one teacher per class.
      </p>

      {!classRow ? (
        <div className="text-sm text-text-muted p-4">Loading class…</div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-medium">{classRow.name ?? `Class ${classRow.section}`}</div>
              <div className="text-xs text-text-muted">Year {classRow.year} · Section {classRow.section}</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-text-primary">
                {currentTeacher ? currentTeacher.name : "No class teacher assigned"}
              </span>
              <span className={`text-[10px] font-semibold rounded-full px-1.5 py-0.5 uppercase ${
                currentTeacher ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
              }`}>
                {currentTeacher ? "Assigned" : "Unassigned"}
              </span>
            </div>
          </div>

          <div className="space-y-1 pt-1">
            <label className="text-[10px] uppercase font-semibold text-text-muted">
              Assign faculty to this class
            </label>
            <select
              className="rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
              value={newTeacherId}
              onChange={(e) => setNewTeacherId(e.target.value)}
            >
              <option value="">Select faculty…</option>
              {faculty.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} · {f.uniqueId ?? f.email}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={assigning || !newTeacherId.trim()}
            onClick={handleAssign}
            className={`w-full md:w-auto rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              assigning || !newTeacherId.trim()
                ? "bg-indigo-600/50 text-white disabled:cursor-not-allowed"
                : "bg-indigo-600 text-white hover:bg-indigo-700"
            }`}
          >
            {assigning ? "Assigning…" : "Assign Teacher"}
          </button>

        {editing && classRow && (
          <div className="rounded-lg border border-indigo-100 bg-indigo-50 p-4 space-y-2">
            <h3 className="text-sm font-semibold text-indigo-800">Edit class details</h3>
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-semibold text-text-muted">Class name</label>
              <input
                className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                value={editFields.name}
                onChange={(e) => setEditFields({ ...editFields, name: e.target.value })}
                placeholder="e.g. Data Structures – CSE A"
              />
              <label className="text-[10px] uppercase font-semibold text-text-muted">Room number</label>
              <input
                className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                value={editFields.roomNumber}
                onChange={(e) => setEditFields({ ...editFields, roomNumber: e.target.value })}
                placeholder="101"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={handleUpdate}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 hover:bg-indigo-700"
              >
                {saving ? "Saving…" : "Save changes"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-border bg-surface px-4 py-2 text-sm text-text-secondary hover:bg-bg-elevated"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
      )}
    </section>
  );
}
