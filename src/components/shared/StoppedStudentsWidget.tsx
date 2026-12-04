"use client";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { Search, Lock, Unlock, User, AlertTriangle } from "lucide-react";

interface StoppedStudent {
  id: string;
  name: string;
  roll: string;
  section: string;
  year: number;
  department: string | null;
  hostelBlock?: string | null;
  status: string;
}

export function StoppedStudentsWidget() {
  const [search, setSearch] = useState("");
  const [stopping, setStopping] = useState<string | null>(null);
  const successToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);

  const { data, loading, refresh } = useApiResource<{
    data: StoppedStudent[];
  }>(
    search.trim()
      ? `/api/students?search=${encodeURIComponent(search.trim())}&status=SUSPENDED`
      : "/api/students?status=SUSPENDED",
    { ttlMs: 30_000 },
  );

  const students = Array.isArray(data?.data) ? data.data : [];

  const handleStop = async (id: string, stop: boolean) => {
    setStopping(id);
    try {
      const res = await fetch(`/api/students/${encodeURIComponent(id)}/movement-stop`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ stop }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        errorToast(json?.error?.message ?? "Failed to update movement");
        return;
      }
      successToast(stop ? "Movement stopped" : "Movement allowed");
      setStopping(null);
      void refresh();
    } catch {
      errorToast("Failed to update movement");
      setStopping(null);
    }
  };

  return (
    <section className="rounded-xl border border bg-surface p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-600" /> Stopped Students
        </h3>
        <span className="text-xs text-text-muted">{students.length} total</span>
      </div>

      <div className="relative">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
        <input
          className="w-full rounded border border-input bg-input pl-8 pr-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, roll, or section…"
        />
      </div>

      {loading ? (
        <p className="text-xs text-text-muted">Loading…</p>
      ) : students.length === 0 ? (
        <p className="text-xs text-text-muted">No stopped students{search ? " match this search" : " currently"}.</p>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {students.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-border">
              <div className="min-w-0">
                <div className="text-sm font-medium truncate flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-text-muted shrink-0" />
                  {s.name}
                </div>
                <div className="text-xs text-text-muted">
                  {s.roll} · {s.department ?? "—"} · Y{s.year}·{s.section}
                  {s.hostelBlock ? ` · ${s.hostelBlock}` : ""}
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStop(s.id, true)}
                  disabled={stopping === s.id}
                  title="Stop movement"
                  className="rounded bg-rose-600 px-2 py-1 text-xs text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  <Lock className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStop(s.id, false)}
                  disabled={stopping === s.id}
                  title="Allow movement"
                  className="rounded bg-emerald-600 px-2 py-1 text-xs text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Unlock className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
