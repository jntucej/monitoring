"use client";

// DepartmentsManager — full management + branch inspector for ?view=departments.
//
// Data from /api/admin/departments (GET list + live counts, POST create,
// PATCH edit, DELETE). Clicking a card opens DepartmentBranchView, which loads
// the complete branch roster + infographics from /api/admin/departments/:id.

import { useMemo, useState } from "react";
import {
  Building2,
  Check,
  Copy,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import {
  DepartmentBranchView,
  type DepartmentSummary,
} from "@/components/sysadmin/DepartmentBranchView";

interface DeptRow extends DepartmentSummary {
  created_at: string;
  updated_at?: string | null;
}

export function DepartmentsManager() {
  const { data, loading, error, refresh } = useDashboardData<DeptRow[]>("/api/admin/departments");
  const addToast = useUIStore((s) => s.addToast);
  const [query, setQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", code: "", numeric_code: "", short_name: "" });
  const [editing, setEditing] = useState<DeptRow | null>(null);
  const [openBranch, setOpenBranch] = useState<DeptRow | null>(null);

  const rows = useMemo(() => {
    const list = Array.isArray(data) ? data : [];
    const q = query.trim().toLowerCase();
    return q
      ? list.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.code.toLowerCase().includes(q) ||
            (d.short_name ?? "").toLowerCase().includes(q),
        )
      : list;
  }, [data, query]);

  const totalUsers = (data ?? []).reduce((s, d) => s + Number(d.user_count ?? 0), 0);
  const activeUsers = (data ?? []).reduce((s, d) => s + Number(d.active_count ?? 0), 0);
  const totalStudents = (data ?? []).reduce((s, d) => s + Number(d.student_count ?? 0), 0);
  const deptCount = (data ?? []).length;
  const kpis = [
    { label: "Departments", value: deptCount, icon: Building2, color: "var(--action-primary)" },
    { label: "Total users", value: totalUsers, icon: Users, color: "var(--action-info)" },
    { label: "Students", value: totalStudents, icon: UserCheck, color: "var(--action-success)" },
    { label: "Active users", value: activeUsers, icon: UserCheck, color: "var(--action-warning)" },
    { label: "Avg / dept", value: deptCount ? Math.round(totalUsers / deptCount) : 0, icon: Building2, color: "var(--action-info)" },
  ];

  const resetForm = () => setForm({ name: "", code: "", numeric_code: "", short_name: "" });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const isEdit = !!editing;
      const res = await fetch("/api/admin/departments", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(isEdit ? { id: editing!.id, ...form } : form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) throw new Error(json?.message ?? json?.error?.message ?? `HTTP ${res.status}`);
      addToast({ message: isEdit ? "Department updated" : "Department created", variant: "success" });
      setShowAdd(false);
      setEditing(null);
      resetForm();
      await refresh();
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : "Save failed", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (d: DeptRow) => {
    if (!window.confirm(`Delete department “${d.name}” (${d.code})?`)) return;
    try {
      const res = await fetch(`/api/admin/departments?id=${encodeURIComponent(d.id)}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) throw new Error(json?.message ?? json?.error?.message ?? `HTTP ${res.status}`);
      addToast({ message: "Department deleted", variant: "success" });
      await refresh();
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : "Delete failed", variant: "error" });
    }
  };

  const openEdit = (d: DeptRow) => {
    setEditing(d);
    setForm({ name: d.name, code: d.code, numeric_code: d.numeric_code ?? "", short_name: d.short_name ?? "" });
    setShowAdd(true);
  };

  const copyImportKey = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      addToast({ message: `${label} copied`, variant: "success" });
    } catch {
      addToast({ message: "Clipboard unavailable.", variant: "error" });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* KPI infographics */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="surface-card flex flex-col gap-1 p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
            style={{ borderLeft: `3px solid ${k.color}` }}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              <k.icon className="size-3.5" style={{ color: k.color }} /> {k.label}
            </div>
            <div className="text-2xl font-bold tabular-nums text-white">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, code, or short name…"
            className="surface-card w-full rounded-lg bg-bg-elevated py-2 pl-8 pr-3 text-sm text-white sm:w-72"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-zinc-500/25 px-3 text-xs hover:bg-zinc-500/10"
          >
            <RefreshCw className="size-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              resetForm();
              setShowAdd(true);
            }}
            style={{ backgroundColor: "var(--accent)" }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white"
          >
            <Plus className="size-3.5" /> Add department
          </button>
        </div>
      </div>

      {/* Add / edit modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs">
          <form
            onSubmit={submit}
            className="w-full max-w-md space-y-3 rounded-2xl border border-white/15 bg-[#141418] p-5"
          >
            <h3 className="font-mono text-sm font-bold">{editing ? "Edit department" : "Add department"}</h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Computer Science"
                className="min-h-[42px] w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Code {editing && "(fixed)"}</label>
              <input
                required
                disabled={!!editing}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="CSE"
                className="min-h-[42px] w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 font-mono text-xs text-white disabled:opacity-50"
              />
              <p className="mt-1 text-[10px] text-zinc-500">
                The code is the stable key written to users.department_id during import.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">Short name</label>
                <input
                  value={form.short_name}
                  onChange={(e) => setForm({ ...form, short_name: e.target.value })}
                  placeholder="CSE"
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">Numeric code</label>
                <input
                  value={form.numeric_code}
                  onChange={(e) => setForm({ ...form, numeric_code: e.target.value })}
                  placeholder="05"
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-xs text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="min-h-[40px] rounded-xl border border-zinc-500/25 px-3 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                style={{ backgroundColor: "var(--accent)" }}
                className="min-h-[40px] rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Saving…" : editing ? "Save changes" : "Create"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Branch cards */}
      {loading ? (
        <p className="py-6 text-xs text-zinc-500">Loading departments…</p>
      ) : error ? (
        <p className="py-4 text-xs text-rose-400">{error}</p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-xs text-zinc-500">No departments yet. Add one to get started.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((d) => (
            <div
              key={d.id}
              role="button"
              tabIndex={0}
              onClick={() => setOpenBranch(d)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setOpenBranch(d);
                }
              }}
              className="group surface-card flex cursor-pointer flex-col gap-2 p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Building2 className="size-4 shrink-0" style={{ color: "var(--accent)" }} />
                  <span className="truncate text-sm font-semibold transition-colors group-hover:text-[var(--accent)]">
                    {d.name}
                  </span>
                </div>
                <span className="rounded border border-zinc-500/25 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  {d.code}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                {d.short_name && d.short_name !== d.code ? (
                  <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 font-mono text-sky-300">
                    {d.short_name}
                  </span>
                ) : null}
                {d.numeric_code ? (
                  <span className="rounded border border-violet-500/25 bg-violet-500/10 px-1.5 py-0.5 font-mono text-violet-300">
                    #{d.numeric_code}
                  </span>
                ) : null}
                <span className="text-zinc-500">{d.user_count} users</span>
                <span className="text-emerald-400/80">{d.active_count} active</span>
                <span className="text-zinc-500">{d.student_count ?? 0} students</span>
                {d.faculty_count ? <span className="text-amber-400/80">{d.faculty_count} faculty</span> : null}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-2">
                <div className="flex min-w-0 items-center gap-1 text-[10px] text-zinc-500">
                  <span className="shrink-0">Import key</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void copyImportKey(d.id, "DEPARTMENT ID");
                    }}
                    className="inline-flex max-w-[7.5rem] items-center gap-1 rounded border border-white/10 px-1 py-0.5 font-mono text-[9px] text-zinc-300 hover:border-emerald-400/40"
                    title={`Copy ${d.id}`}
                  >
                    <Copy className="size-2.5 shrink-0" />
                    <span className="truncate">{d.id}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void copyImportKey(d.code, "DEPARTMENT");
                    }}
                    className="rounded border border-white/10 px-1 py-0.5 font-mono text-[9px] text-zinc-300 hover:border-emerald-400/40"
                    title={`Copy ${d.code}`}
                  >
                    {d.code}
                  </button>
                </div>
                <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => openEdit(d)}
                    className="rounded-md border border-zinc-500/25 px-1.5 py-0.5 hover:bg-zinc-500/10"
                    aria-label={`Edit ${d.name}`}
                  >
                    <Pencil className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(d)}
                    className="rounded-md border border-rose-500/40 px-1.5 py-0.5 text-rose-500 hover:bg-rose-500/10"
                    aria-label={`Delete ${d.name}`}
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              </div>

              <div className="text-[10px] font-semibold text-sky-300/70 group-hover:text-sky-300">
                View entire branch →
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="flex items-start gap-1.5 text-[11px] text-zinc-500">
        <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
        Import rule: use the same <code className="font-mono text-zinc-300">DEPARTMENT ID</code> (UUID) or{" "}
        <code className="font-mono text-zinc-300">DEPARTMENT</code> (code) shown on the card. The importer resolves
        either value to the department code and writes it to <code className="font-mono text-zinc-300">users.department_id</code>.
      </p>

      {openBranch ? (
        <DepartmentBranchView
          departmentId={openBranch.id}
          fallback={openBranch}
          onClose={() => setOpenBranch(null)}
        />
      ) : null}
    </div>
  );
}
