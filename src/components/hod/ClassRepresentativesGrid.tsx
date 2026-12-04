"use client";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { Star, Pencil, Users, CheckCircle2 } from "lucide-react";
import Link from "next/link";

interface ClassRow {
  id: string;
  name: string | null;
  section: string;
  year: number;
}

interface Rep {
  studentId: string;
  representativeType: string; // CR | ICR
  constituency: string | null; // BOYS | GIRLS | null
  name?: string;
  validTo?: string;
}

interface Student {
  id: string;
  name: string;
  roll: string;
  gender: string | null;
}

const SLOTS = [
  { type: "CR", constituency: "BOYS", label: "CR · Boys", icon: <Star className="h-3 w-3 text-indigo-600" /> },
  { type: "CR", constituency: "GIRLS", label: "CR · Girls", icon: <Star className="h-3 w-3 text-pink-500" /> },
  { type: "ICR", constituency: "BOYS", label: "ICR · Boys", icon: <Users className="h-3 w-3 text-indigo-600" /> },
  { type: "ICR", constituency: "GIRLS", label: "ICR · Girls", icon: <Users className="h-3 w-3 text-pink-500" /> },
] as const;

export function RepGridForClass({ classRow }: { classRow: ClassRow }) {
  const [expanded, setExpanded] = useState(false);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [newStudentId, setNewStudentId] = useState("");
  const successToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);

  const { data: reps, refresh: refreshReps } = useApiResource<Rep[]>(
    `/api/class-coordinators?classId=${encodeURIComponent(classRow.id)}`,
    { ttlMs: 30_000 },
  );

  const { data: students, refresh: refreshStudents } = useApiResource<Student[]>(
    `/api/classes/${encodeURIComponent(classRow.id)}/students`,
    { ttlMs: 30_000 },
  );

  const repList = Array.isArray(reps) ? reps : [];
  const studentList = Array.isArray(students) ? students : [];

  const current = (type: string, constituency: string | null) =>
    repList.find((r) =>
      r.representativeType === type &&
      (constituency ? r.constituency === constituency : r.constituency === null)
    );

  const appoint = async (slot: (typeof SLOTS)[number]) => {
    if (!newStudentId.trim()) return;
    setAssigning(slot.type + slot.constituency);
    try {
      const res = await fetch("/api/class-coordinators", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          classId: classRow.id,
          studentId: newStudentId.trim(),
          representativeType: slot.type,
          constituency: slot.constituency,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        errorToast(json?.error?.message ?? "Assignment failed");
        return;
      }
      successToast(`Assigned ${slot.label}`);
      setNewStudentId("");
      setAssigning(null);
      refreshReps();
      refreshStudents();
    } catch {
      errorToast("Assignment failed");
      setAssigning(null);
    }
  };

  const genderKey = (c: string) => (c === "BOYS" ? "male" : "female");
  const studentsForSlot = (c: string) =>
    studentList.filter((s) => s.gender === genderKey(c));

  return (
    <div className="rounded-xl border border bg-surface p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-medium">{classRow.name ?? `Class ${classRow.section}`}</div>
          <div className="text-xs text-text-muted">Year {classRow.year} · Section {classRow.section}</div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-xs text-indigo-600 hover:underline flex items-center gap-1"
        >
          <Pencil className="h-3 w-3" />
          {expanded ? "Collapse" : "Configure"}
        </button>
      </div>

      {/* 4-slot grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {SLOTS.map((slot) => {
          const cur = current(slot.type, slot.constituency);
          return (
            <div key={slot.type + slot.constituency} className="rounded-lg border border-border p-2 space-y-1">
              <div className="flex items-center gap-1 text-xs font-semibold">
                {slot.icon}
                {slot.label}
              </div>
              {cur ? (
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs truncate">{cur.name ?? cur.studentId}</span>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                </div>
              ) : (
                <div className="text-xs text-text-muted italic">Unassigned</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Configure form (expandable) */}
      {expanded && (
        <div className="space-y-2 pt-2 border-t border-border">
          {SLOTS.map((slot) => {
            const cur = current(slot.type, slot.constituency);
            const opts = studentsForSlot(slot.constituency!);
            return (
              <div key={slot.type + slot.constituency} className="space-y-1">
                <div className="text-xs font-semibold text-text-primary">
                  {slot.label}
                  {cur && <span className="text-emerald-600"> · {cur.name}</span>}
                </div>
                <div className="flex gap-1">
                  <select
                    className="flex-1 rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    value={newStudentId}
                    onChange={(e) => setNewStudentId(e.target.value)}
                  >
                    <option value="">Select {slot.constituency === "BOYS" ? "male" : "female"} student…</option>
                    {opts.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} · {s.roll}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => appoint(slot)}
                    disabled={assigning === slot.type + slot.constituency}
                    className="rounded bg-indigo-600 px-3 py-1.5 text-xs text-white disabled:opacity-50 hover:bg-indigo-700"
                  >
                    {assigning === slot.type + slot.constituency ? "…" : "Assign"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function HodRepresentativesPageEnhanced() {
  const { data, loading } = useApiResource<{ data: ClassRow[] }>("/api/classes", { ttlMs: 30_000 });
  const classes = Array.isArray(data?.data) ? data.data : [];

  return (
    <div className="space-y-3">
      {loading && classes.length === 0 ? (
        <div className="text-sm text-text-muted p-4">Loading classes…</div>
      ) : classes.length === 0 ? (
        <div className="text-sm text-text-muted p-4">
          No classes yet.{" "}
          <Link href="/hod/classes/create" className="text-indigo-600 hover:underline">Create one first</Link>.
        </div>
      ) : (
        classes.map((c) => <RepGridForClass key={c.id} classRow={c} />)
      )}
    </div>
  );
}
