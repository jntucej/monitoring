"use client";

import { useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { Plus } from "lucide-react";

interface Student {
  id: string;
  name: string;
  roll: string;
  gender: string | null;
}

interface Coordinator {
  studentId: string;
  representativeType: string;
  constituency: string | null;
  name?: string;
  validTo?: string;
}

const CELLS: Array<{ type: "CR" | "ICR"; constituency: "BOYS" | "GIRLS"; label: string }> = [
  { type: "CR", constituency: "BOYS", label: "CR · Boys" },
  { type: "CR", constituency: "GIRLS", label: "CR · Girls" },
  { type: "ICR", constituency: "BOYS", label: "ICR · Boys" },
  { type: "ICR", constituency: "GIRLS", label: "ICR · Girls" },
];

export function ClassRepresentatives({ classId }: { classId: string }) {
  const [appointing, setAppointing] = useState<{ type: "CR" | "ICR"; constituency: "BOYS" | "GIRLS" } | null>(null);
  const [newStudentId, setNewStudentId] = useState("");
  const [newValidTo, setNewValidTo] = useState("");

  const { data: students, loading: studentsLoading } = useApiResource<Student[]>(
    `/api/classes/${encodeURIComponent(classId)}/students`,
    { ttlMs: 30_000 },
  );

  const { data: reps, loading: repsLoading } = useApiResource<Coordinator[]>(
    `/api/class-coordinators?classId=${encodeURIComponent(classId)}`,
    { ttlMs: 30_000 },
  );

  const current = useMemo(() => {
    const byCell = new Map<string, Coordinator>();
    for (const r of (reps ?? [])) {
      if (r.representativeType === "CR" || r.representativeType === "ICR") {
        byCell.set(`${r.representativeType}:${r.constituency ?? "ANY"}`, r);
      }
    }
    return byCell;
  }, [reps]);

  const byGender = useMemo(() => {
    const g = new Map<string, Student[]>();
    for (const s of (students ?? [])) {
      const key = s.gender === "male" ? "male" : s.gender === "female" ? "female" : "other";
      const arr = g.get(key) ?? [];
      arr.push(s);
      g.set(key, arr);
    }
    return g;
  }, [students]);

  const constituencyGender = (c: "BOYS" | "GIRLS") => (c === "BOYS" ? "male" : "female");

  const appoint = async (cell: typeof CELLS[number]) => {
    const stId = newStudentId.trim();
    if (!stId || !newValidTo) return;
    setAppointing(cell);
    try {
      const res = await fetch("/api/class-coordinators", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          classId,
          studentId: stId,
          representativeType: cell.type,
          constituency: cell.constituency,
          validTo: newValidTo,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json?.error?.message ?? "Appointment failed");
        return;
      }
      setNewStudentId("");
      setNewValidTo("");
      setAppointing(null);
    } catch {
      alert("Appointment failed");
      setAppointing(null);
    }
  };

  if (studentsLoading || repsLoading) {
    return <div className="text-sm text-text-muted p-4">Loading class representatives…</div>;
  }

  return (
    <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
      <header className="flex items-center gap-2">
        <Plus className="h-5 w-5 text-indigo-600" />
        <h2 className="text-lg font-semibold text-text-primary">Class Representatives</h2>
      </header>
      <p className="text-xs text-text-muted">
        Assign one CR and one ICR for each gender (Boys / Girls) per class. Up to four active
        representatives per class.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {CELLS.map((cell) => {
          const cur = current.get(`${cell.type}:${cell.constituency}`);
          const genderKey = constituencyGender(cell.constituency);
          const opts = byGender.get(genderKey) ?? [];
          return (
            <div key={`${cell.type}-${cell.constituency}`} className="rounded-lg border border-border p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-primary">{cell.label}</span>
                <span className={`text-[10px] font-semibold rounded-full px-1.5 py-0.5 uppercase ${cell.type === "CR" ? "bg-blue-100 text-blue-700" : "bg-indigo-100 text-indigo-700"}`}>{cell.type}</span>
              </div>

              <div className="flex items-center gap-2">
                {cur ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm truncate">{cur.name ?? cur.studentId}</span>
                    <span className="text-xs text-text-muted">· {cur.validTo}</span>
                  </div>
                ) : (
                  <span className="text-xs text-text-muted italic">Not assigned</span>
                )}
              </div>

              <div className="space-y-1 pt-1">
                <label className="text-[10px] uppercase font-semibold text-text-muted">
                  Assign {genderKey.charAt(0).toUpperCase() + genderKey.slice(1)} student
                </label>
                <div className="flex gap-1">
                  <select
                    className="rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    value={newStudentId}
                    onChange={(e) => setNewStudentId(e.target.value)}
                  >
                    <option value="">Select…</option>
                    {opts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.roll}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={newValidTo}
                    onChange={(e) => setNewValidTo(e.target.value)}
                    className="rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={appointing ? JSON.stringify(appointing) === JSON.stringify(cell) : false}
                    onClick={() => appoint(cell)}
                    className="rounded bg-indigo-600 px-2 py-1.5 text-xs text-white disabled:opacity-50 hover:bg-indigo-700 disabled:cursor-not-allowed"
                  >
                    {appointing ? JSON.stringify(appointing) === JSON.stringify(cell) ? "Appointing…" : "Appoint" : "Appoint"}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-xs text-text-muted">
        One active rep per (type × gender) cell. Appointing a new rep supersedes the previous one
        in that cell. Students shown are limited to this class's roster and matching gender.
      </p>
    </section>
  );
}
