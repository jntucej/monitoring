"use client";

import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { Calendar, Clock, User, Pencil, Save, X } from "lucide-react";

interface TimetablePeriod {
  id: string;
  day: string;
  periodNumber: number;
  subject: string;
  faculty: string;
  startTime: string;
  endTime: string;
  room: string;
}

interface TimetableResponse {
  success: boolean;
  data: {
    periods: TimetablePeriod[];
  };
}

interface HolidayInfo {
  id: string;
  target_type: string;
  target_id: string;
  exception_date: string;
  reason: string;
}

export function ConfigureTimetable({ classId }: { classId: string }) {
  const [periods, setPeriods] = useState<TimetablePeriod[]>([]);
  const [holidays, setHolidays] = useState<HolidayInfo[]>([]);
  const [week, setWeek] = useState<{ from: string; to: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [newPeriod, setNewPeriod] = useState<TimetablePeriod>({ id: "", day: "Monday", periodNumber: 1, subject: "", faculty: "", startTime: "09:00", endTime: "10:00", room: "" });
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    loadPeriods();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  const loadPeriods = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/hod/schedule?classId=${encodeURIComponent(classId)}`, {
        headers: { ...getAuthHeaders() },
      });
      const json = await res.json().catch(() => ({ success: false, data: { schedule: [] } }));
      if (json.success && Array.isArray(json.data?.schedule)) {
        const mapped: TimetablePeriod[] = json.data.schedule.map((r: any, i: number) => ({
          id: r.id,
          day: r.day ?? "Day",
          periodNumber: r.periodNumber ?? i + 1,
          subject: r.subject,
          faculty: r.facultyName ?? "—",
          startTime: r.startsAt,
          endTime: r.endsAt,
          room: r.room ?? "",
        }));
        setPeriods(mapped);
        setHolidays(Array.isArray(json.data?.holidays) ? json.data.holidays : []);
        setWeek(json.data?.week ?? null);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch(`/api/hod/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ classId, periods }),
      });
      setSaving(false);
      loadPeriods();
    } catch {
      setSaving(false);
    }
  };

  const handleAddPeriod = () => {
    if (!newPeriod.subject.trim()) return;
    setPeriods((prev) => [...prev, { ...newPeriod, id: `new-${Date.now()}` }]);
    setNewPeriod({ id: "", day: "Monday", periodNumber: 1, subject: "", faculty: "", startTime: "09:00", endTime: "10:00", room: "" });
    setShowForm(false);
  };

  const handleRemovePeriod = (id: string) => {
    setPeriods((prev) => prev.filter((p) => p.id !== id));
  };

  const startEdit = (id: string) => {
    const p = periods.find((x) => x.id === id);
    if (p) setEditing(id);
  };

  const handleUpdatePeriod = (id: string, field: keyof TimetablePeriod, value: string) => {
    setPeriods((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  };

  return (
    <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-semibold text-text-primary">Configure Timetable</h2>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700"
          >
            + Add Period
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-primary hover:bg-bg-elevated disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </header>
      <p className="text-xs text-text-muted">
        Configure weekly periods for this class: assign subjects, faculty, and time slots.
      </p>

      {holidays.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
          <div className="font-semibold">
            Holidays this week{week ? ` (${week.from} → ${week.to})` : ""} — no classes:
          </div>
          <ul className="list-disc list-inside">
            {holidays.map((h) => (
              <li key={h.id}>
                <span className="font-medium">{h.exception_date}</span> — {h.reason}
                {h.target_type !== "campus" && (
                  <span className="text-amber-600"> ({h.target_type})</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading && <div className="text-sm text-text-muted p-4">Loading timetable…</div>}

      {showForm && (
        <div className="rounded-lg border border-indigo-100 bg-indigo-50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-indigo-800">Add Period</h3>
            <button type="button" onClick={() => setShowForm(false)} className="text-indigo-600 hover:text-indigo-800">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              className="rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
              value={newPeriod.subject}
              onChange={(e) => setNewPeriod({ ...newPeriod, subject: e.target.value })}
              placeholder="Subject"
            />
            <input
              className="rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
              value={newPeriod.faculty}
              onChange={(e) => setNewPeriod({ ...newPeriod, faculty: e.target.value })}
              placeholder="Faculty"
            />
            <input
              type="time"
              className="rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
              value={newPeriod.startTime}
              onChange={(e) => setNewPeriod({ ...newPeriod, startTime: e.target.value })}
            />
            <input
              type="time"
              className="rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
              value={newPeriod.endTime}
              onChange={(e) => setNewPeriod({ ...newPeriod, endTime: e.target.value })}
            />
            <input
              className="rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
              value={newPeriod.room}
              onChange={(e) => setNewPeriod({ ...newPeriod, room: e.target.value })}
              placeholder="Room"
            />
            <button
              type="button"
              onClick={handleAddPeriod}
              disabled={!newPeriod.subject.trim()}
              className="rounded bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </div>
      )}

      {!loading && periods.length === 0 && !showForm && (
        <div className="text-sm text-text-muted p-4 text-center">No periods configured. Add one above.</div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr>
              <th className="border border-border bg-surface p-2 text-left font-semibold">Day</th>
              <th className="border border-border bg-surface p-2 text-left font-semibold">Period</th>
              <th className="border border-border bg-surface p-2 text-left font-semibold">Subject</th>
              <th className="border border-border bg-surface p-2 text-left font-semibold">Faculty</th>
              <th className="border border-border bg-surface p-2 text-left font-semibold">Time</th>
              <th className="border border-border bg-surface p-2 text-left font-semibold">Room</th>
              <th className="border border-border bg-surface p-2 text-left font-semibold w-16">Action</th>
            </tr>
          </thead>
          <tbody>
            {periods.map((p, i) => (
              <tr key={p.id}>
                <td className="border border-border p-2 font-semibold">{p.day}</td>
                <td className="border border-border p-2 font-semibold">P{p.periodNumber || i + 1}</td>
                <td className="border border-border p-2">
                  {editing === p.id ? (
                    <input
                      className="w-full rounded border border-input bg-input px-1 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      value={p.subject}
                      onChange={(e) => handleUpdatePeriod(p.id, "subject", e.target.value)}
                    />
                  ) : (
                    p.subject
                  )}
                </td>
                <td className="border border-border p-2">
                  {editing === p.id ? (
                    <input
                      className="w-full rounded border border-input bg-input px-1 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      value={p.faculty}
                      onChange={(e) => handleUpdatePeriod(p.id, "faculty", e.target.value)}
                    />
                  ) : (
                    p.faculty
                  )}
                </td>
                <td className="border border-border p-2">
                  {editing === p.id ? (
                    <div className="flex gap-1">
                      <input
                        type="time"
                        className="rounded border border-input bg-input px-1 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        value={p.startTime}
                        onChange={(e) => handleUpdatePeriod(p.id, "startTime", e.target.value)}
                      />
                      <input
                        type="time"
                        className="rounded border border-input bg-input px-1 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        value={p.endTime}
                        onChange={(e) => handleUpdatePeriod(p.id, "endTime", e.target.value)}
                      />
                    </div>
                  ) : (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3 text-text-muted" />
                      {p.startTime}–{p.endTime}
                    </span>
                  )}
                </td>
                <td className="border border-border p-2">
                  {editing === p.id ? (
                    <input
                      className="w-full rounded border border-input bg-input px-1 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      value={p.room}
                      onChange={(e) => handleUpdatePeriod(p.id, "room", e.target.value)}
                    />
                  ) : (
                    p.room || "—"
                  )}
                </td>
                <td className="border border-border p-2">
                  <div className="flex gap-1">
                    {editing === p.id ? (
                      <button type="button" onClick={() => setEditing(null)} className="text-emerald-600 hover:text-emerald-800">
                        <Save className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button type="button" onClick={() => startEdit(p.id)} className="text-indigo-600 hover:text-indigo-800">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button type="button" onClick={() => handleRemovePeriod(p.id)} className="text-rose-600 hover:text-rose-800">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
