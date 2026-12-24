"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
// src/app/(admin)/admin/student-representatives/page.tsx

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { ConfirmDialog } from "@/components/admin/shared/ConfirmDialog";
import { getActionsForRole } from "@/lib/role-action-engine";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function RepsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const addToast = useUIStore((s) => s.addToast);
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const [filters, setFilters] = useState({ roll: "", scope: "" });
  const [form, setForm] = useState({
    studentId: "",
    scopeType: "class",
    scopeId: "",
    validFrom: new Date().toISOString().slice(0, 10),
    validTo: new Date(Date.now() + 180 * 86_400_000).toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters.roll.trim()) params.set("roll", filters.roll.trim());
    if (filters.scope) params.set("scope", filters.scope);
    const qs = params.toString();
    const r = await fetch(`/api/admin/student-representatives${qs ? `?${qs}` : ""}`, { headers: getAuthHeaders() });
    const j = await r.json();
    setRows(j.data?.representatives ?? []);
  }, [filters]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await fetch("/api/admin/student-representatives", {
      method: "POST",
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const j = await r.json();
    if (j.success) {
      setForm({ ...form, studentId: "", scopeId: "" });
      await load();
      addToast({ variant: "success", message: "Representative appointed successfully" });
    } else {
      addToast({ variant: "error", message: j.error?.message ?? "Failed" });
    }
  };

  const revoke = async (id: string) => {
    setRevokeId(null);
    const res = await fetch(`/api/admin/student-representatives/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    const j = await res.json().catch(() => null);
    if (res.ok && j?.success) {
      await load();
      addToast({ variant: "success", message: "Representative revoked" });
    } else {
      addToast({ variant: "error", message: j?.error?.message ?? `Revoke failed (HTTP ${res.status})` });
    }
  };

  const crActions = getActionsForRole("cr", { kind: "assignment", recordId: "cr-scope" });

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor student representatives for campus operations."
        why="Only representatives registered here can use the escalation channel on complaint tickets."
        contextLabel="Student Representatives"
        statusSummary="Review current student representatives state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Student representatives</h1>
          <p className="text-xs text-text-muted">
            CR capabilities enabled: {crActions.map((a) => a.label).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/classes"
            className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium hover:bg-bg-elevated"
          >
            Classes &rarr;
          </Link>
          <Link
            href="/admin/faculty-assignments"
            className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium hover:bg-bg-elevated"
          >
            Faculty Assignments &rarr;
          </Link>
        </div>
      </div>

      <form onSubmit={create} className="surface-card grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-white">
        <input
          required
          placeholder="Student UUID"
          value={form.studentId}
          onChange={(e) => setForm({ ...form, studentId: e.target.value })}
          className="surface-card p-2 text-sm min-h-11"
        />
        <select
          value={form.scopeType}
          onChange={(e) => setForm({ ...form, scopeType: e.target.value })}
          className="surface-card p-2 text-sm min-h-11"
        >
          <option value="class">Class</option>
          <option value="department">Department</option>
          <option value="block">Block</option>
          <option value="hostel">Hostel</option>
          <option value="mess">Mess</option>
          <option value="girls">Girls</option>
        </select>
        <input
          required
          placeholder="Scope ID (e.g. CSE-3-A, BlockA)"
          value={form.scopeId}
          onChange={(e) => setForm({ ...form, scopeId: e.target.value })}
          className="surface-card p-2 text-sm min-h-11"
        />
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="date"
            value={form.validFrom}
            onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
            className="surface-card p-2 text-sm flex-1 min-h-11"
          />
          <input
            type="date"
            required
            value={form.validTo}
            onChange={(e) => setForm({ ...form, validTo: e.target.value })}
            className="surface-card p-2 text-sm flex-1 min-h-11"
          />
        </div>
        <button type="submit" className="surface-card px-4 py-2 bg-bg-surface text-white text-sm col-span-1 sm:col-span-2 font-medium min-h-11">
          Appoint representative
        </button>
      </form>

      {/* Roll / scope filters (server-side, drive the table below) */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={filters.roll}
          onChange={(e) => setFilters((f) => ({ ...f, roll: e.target.value }))}
          placeholder="Filter by roll…"
          className="surface-card p-2 text-sm min-h-11 w-48"
        />
        <select
          value={filters.scope}
          onChange={(e) => setFilters((f) => ({ ...f, scope: e.target.value }))}
          className="surface-card p-2 text-sm min-h-11"
        >
          <option value="">All scopes</option>
          <option value="class">Class</option>
          <option value="department">Department</option>
          <option value="block">Block</option>
          <option value="hostel">Hostel</option>
          <option value="mess">Mess</option>
          <option value="girls">Girls</option>
        </select>
        <span className="text-xs text-text-muted">{rows.length} representative{rows.length === 1 ? "" : "s"}</span>
      </div>

      <div className="border rounded bg-white overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left border-b bg-bg-elevated">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Roll</th>
              <th className="p-3">Dept / Year / Sec</th>
              <th className="p-3">Scope</th>
              <th className="p-3">Until</th>
              <th className="p-3">Status</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-bg-elevated">
                <td className="p-3 font-medium">{r.studentName}</td>
                <td className="p-3 font-mono">{r.studentRoll}</td>
                <td className="p-3 text-xs text-text-muted">
                  {[r.departmentCode, r.year != null ? `Y${r.year}` : null, r.section ? `S${r.section}` : null].filter(Boolean).join(" · ") || "—"}
                </td>
                <td className="p-3">{r.scopeType}:{r.scopeId}</td>
                <td className="p-3">{r.validTo}</td>
                <td className="p-3 uppercase text-xs font-mono">{r.status}</td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={() => setRevokeId(r.id)}
                    className="text-xs text-action-danger hover:underline font-medium"
                  >
                    Revoke
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-text-muted">No student representatives appointed.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={revokeId !== null}
        onClose={() => setRevokeId(null)}
        title="Revoke representative?"
        body="This representative will immediately lose their scope authority. This action is audited."
        confirmText="Revoke"
        variant="destructive"
        onConfirm={() => { void revoke(revokeId ?? ""); }}
      />      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}
