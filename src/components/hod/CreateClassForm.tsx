"use client";

import { useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { Plus } from "lucide-react";

interface CreateClassFormProps {
  departmentId: string;
}

export function CreateClassForm({ departmentId }: CreateClassFormProps) {
  const [form, setForm] = useState({
    name: "",
    year: "",
    section: "",
    roomNumber: "",
    capacity: "",
    rollNumbers: "",
  });
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState<{ classId: string; name: string } | null>(null);
  const successToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);

  const rollList = form.rollNumbers
    .split(/\s+/)
    .map((r) => r.trim())
    .filter(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      }      setCreated({ classId: json.data.id, name: json.data.name });
      successToast(`Class “${json.data.name}” created`);
      setForm({ name: "", year: "", section: "", roomNumber: "", capacity: "", rollNumbers: "" });
    } catch {
      errorToast("Failed to create class");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
      <header className="flex items-center gap-2">
        <Plus className="h-5 w-5 text-indigo-600" />
        <h2 className="text-lg font-semibold text-text-primary">Create a Class</h2>
      </header>

      {created && (
        <div className="flex items-center gap-2 rounded-md bg-emerald-50 border border-emerald-100 p-3">
          <span className="text-emerald-700 text-sm font-medium">Class created</span>
          <span className="text-emerald-600 text-sm">{created.name} · {created.classId}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-muted mb-1">Class name *</label>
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

        <div>
          <label className="block text-xs font-medium text-text-muted mb-1">
            Roll numbers (one per line or space-separated) · {rollList.length} entered
          </label>
          <textarea
            className="w-full rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            value={form.rollNumbers}
            onChange={(e) => setForm({ ...form, rollNumbers: e.target.value })}
            rows={6}
            placeholder="2711201\n2711202\n2711203\n…"
          />
          <p className="text-xs text-text-muted mt-1">
            Roll numbers label each student in this class roster. Students are grouped by
            department + year + section automatically.
          </p>
        </div>

        <button
          type="submit"
          disabled={loading || !form.name || !form.year || !form.section}
          className="w-full md:w-auto rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-indigo-700"
        >
          {loading ? "Creating…" : "Create Class"}
        </button>
      </form>

      <p className="text-xs text-text-muted">
        Tip: after creating, open the class to add faculty, view attendance, and post notices.
      </p>
    </section>
  );
}
