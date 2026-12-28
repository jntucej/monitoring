"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, RefreshCw, Edit3, Save, X, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { getAuthHeaders } from "@/lib/utils";
import { AuthGuard } from "@/components/shared/AuthGuard";

interface BranchRow {
  code: string;
  shortName: string;
  fullName: string;
  mergedInto: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

function AcademicBranchesInner() {
  const [rows, setRows] = useState<BranchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [dryRun, setDryRun] = useState<{ code: string; report: any } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState({ code: "", shortName: "", fullName: "", mergedInto: "", effectiveFrom: "", effectiveTo: "", isActive: true });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/academic/branches", { headers: await getAuthHeaders() });
      if (!res.ok) throw new Error("Failed to load branches");
      const data = await res.json();
      setRows(data.data ?? []);
    } catch {
      setError("Failed to load branches");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/academic/branches", {
        method: "POST",
        headers: { ...(await getAuthHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({
          code: draft.code.toUpperCase(),
          shortName: draft.shortName,
          fullName: draft.fullName,
          mergedInto: draft.mergedInto || null,
          effectiveFrom: draft.effectiveFrom || "2007-01-01",
          effectiveTo: draft.effectiveTo || null,
          isActive: draft.isActive,
        }),
      });
      if (!res.ok) throw new Error("Failed to create branch");
      setCreating(false);
      setDraft({ code: "", shortName: "", fullName: "", mergedInto: "", effectiveFrom: "", effectiveTo: "", isActive: true });
      load();
    } catch {
      setCreating(false);
      setError("Failed to create branch");
    }
  };

  const handleUpdate = async (code: string) => {
    const row = rows.find((r) => r.code === code);
    if (!row) return;
    try {
      const res = await fetch(`/api/academic/branches/${code}`, {
        method: "PATCH",
        headers: { ...(await getAuthHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({
          shortName: row.shortName,
          fullName: row.fullName,
          mergedInto: row.mergedInto,
          effectiveFrom: row.effectiveFrom,
          effectiveTo: row.effectiveTo,
          isActive: row.isActive,
        }),
      });
      if (!res.ok) throw new Error("Failed to update");
      setEditing(null);
      load();
    } catch {
      setError("Failed to update branch");
    }
  };

  const handleDryRun = async (code: string) => {
    try {
      const res = await fetch(`/api/academic/branches/${code}/dry-run`, {
        method: "POST",
        headers: await getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Dry-run failed");
      const data = await res.json();
      setDryRun({ code, report: data.data });
    } catch {
      setError("Dry-run failed");
    }
  };

  const handleDelete = async (code: string) => {
    setDeleting(code);
    try {
      const res = await fetch(`/api/academic/branches/${code}?reason=admin-delete`, {
        method: "DELETE",
        headers: await getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Delete failed");
      setDeleting(null);
      setDryRun(null);
      load();
    } catch {
      setDeleting(null);
      setError("Delete failed");
    }
  };

  const toggleActive = async (code: string, isActive: boolean) => {
    try {
      const res = await fetch(`/api/academic/branches/${code}`, {
        method: "PATCH",
        headers: { ...(await getAuthHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !isActive }),
      });
      if (!res.ok) throw new Error("Failed to toggle");
      load();
    } catch {
      setError("Failed to toggle branch status");
    }
  };

  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-4 sm:px-6 md:py-6 lg:px-8">
        <PageHeader
          title="Academic Branches"
          subtitle="Manage branches/departments (CSE, ECE, EEE, ME, etc.)"
          onRefresh={load}
        />

        <ContextSituationBar
          roleLabel="Campus Admin"
          purpose="Configure academic branches that sit under programs. Each branch owns courses and classes. Deleting a branch shows all dependent classes, subjects, and faculty assignments, then automatically backs up the row before removal."
          why={
            "Changes take effect immediately. Use dry-run before delete to see all dependent records. A backup snapshot is created automatically before any delete."
          }
          contextLabel="Branch Hierarchy"
        />

        {error && (
          <div className="rounded-lg border border-action-error bg-action-error/10 p-3 text-xs text-action-error">
            {error}
          </div>
        )}

        <div className="rounded-lg border border-border bg-bg-elevated p-4">
          <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-3">
            <input
              value={draft.code}
              onChange={(e) => setDraft({ ...draft, code: e.target.value })}
              placeholder="BRANCH CODE (e.g. CSE)"
              className="flex-1 min-w-[120px] min-h-10 rounded-lg border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            />
            <input
              value={draft.shortName}
              onChange={(e) => setDraft({ ...draft, shortName: e.target.value })}
              placeholder="Short name (e.g. CSE)"
              className="flex-1 min-w-[120px] min-h-10 rounded-lg border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            />
            <input
              value={draft.fullName}
              onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
              placeholder="Full name (e.g. Computer Science and Engineering)"
              className="flex-1 min-w-[200px] min-h-10 rounded-lg border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            />
            <button
              type="submit"
              disabled={creating}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-action-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {creating ? <RefreshCw className="size-4 animate-spin" /> : <Plus className="size-4" />}
              Add Branch
            </button>
          </form>
        </div>

        <div className="rounded-lg border border-border bg-bg-surface">
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="border-b border-border bg-bg-elevated">
                <th className="px-4 py-3 text-text-muted font-semibold">Code</th>
                <th className="px-4 py-3 text-text-muted font-semibold">Short Name</th>
                <th className="px-4 py-3 text-text-muted font-semibold">Full Name</th>
                <th className="px-4 py-3 text-text-muted font-semibold">Merged Into</th>
                <th className="px-4 py-3 text-text-muted font-semibold">Status</th>
                <th className="px-4 py-3 text-text-muted font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-text-muted">Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-text-muted">No branches found</td></tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.code} className="border-b border-border/50 hover:bg-bg-elevated/30">
                    <td className="px-4 py-3 text-text-primary font-mono">{row.code}</td>
                    <td className="px-4 py-3 text-text-secondary">
                      {editing === row.code ? (
                        <input
                          defaultValue={row.shortName}
                          onChange={(e) => {
                            const idx = rows.findIndex((r) => r.code === row.code);
                            const next = [...rows];
                            next[idx] = { ...next[idx], shortName: e.target.value };
                            setRows(next);
                          }}
                          className="min-h-8 w-full rounded border border-border bg-bg-surface px-2 py-1 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                        />
                      ) : (
                        row.shortName
                      )}
                    </td>
                    <td className="px-4 py-3 text-text-secondary">
                      {editing === row.code ? (
                        <input
                          defaultValue={row.fullName}
                          onChange={(e) => {
                            const idx = rows.findIndex((r) => r.code === row.code);
                            const next = [...rows];
                            next[idx] = { ...next[idx], fullName: e.target.value };
                            setRows(next);
                          }}
                          className="min-h-8 w-full rounded border border-border bg-bg-surface px-2 py-1 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
                        />
                      ) : (
                        row.fullName
                      )}
                    </td>
                    <td className="px-4 py-3 text-text-secondary">{row.mergedInto ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          row.isActive
                            ? "bg-action-success/10 text-action-success"
                            : "bg-bg-elevated text-text-muted"
                        }`}
                      >
                        {row.isActive ? "Active" : "Inactive"}
                      </span>{" "}
                      <button
                        onClick={() => toggleActive(row.code, row.isActive)}
                        className="text-[10px] text-action-primary hover:underline ml-2"
                        disabled={deleting === row.code}
                      >
                        {row.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-text-secondary">
                      {editing === row.code ? (
                        <div className="flex gap-1">
                          <button
                            onClick={() => handleUpdate(row.code)}
                            className="min-h-8 rounded bg-action-primary px-2 py-1 text-[10px] text-white"
                          >
                            <Save className="size-3.5" /> Save
                          </button>
                          <button
                            onClick={() => setEditing(null)}
                            className="min-h-8 rounded bg-bg-elevated px-2 py-1 text-[10px] text-text-primary"
                          >
                            <X className="size-3.5" /> Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-1">
                          <button
                            onClick={() => setEditing(row.code)}
                            className="min-h-8 rounded bg-bg-elevated px-2 py-1 text-[10px] text-text-primary hover:text-text-secondary"
                          >
                            <Edit3 className="size-3.5" /> Edit
                          </button>
                          <button
                            onClick={() => handleDryRun(row.code)}
                            className="min-h-8 rounded bg-action-warning/10 px-2 py-1 text-[10px] text-action-warning hover:bg-action-warning/20"
                            disabled={deleting === row.code}
                          >
                            <ShieldAlert className="size-3.5" /> Impact
                          </button>
                          <button
                            onClick={() => handleDelete(row.code)}
                            className="min-h-8 rounded bg-action-error/10 px-2 py-1 text-[10px] text-action-error hover:bg-action-error/20"
                            disabled={deleting === row.code}
                          >
                            <Trash2 className="size-3.5" /> Delete
                          </button>
                        </div>
                      )}
                      {dryRun?.code === row.code && dryRun.report && (
                        <div className="mt-2 rounded-lg border border-action-warning bg-action-warning/10 p-3 text-[10px]">
                          <div className="flex items-center gap-1 mb-1">
                            <ShieldAlert className="size-3.5 text-action-warning" />
                            <span className="font-bold text-action-warning">Delete Impact — {row.code}</span>
                          </div>
                          <p className="mb-2 text-text-secondary">{dryRun.report.message}</p>
                          {dryRun.report.impactCount > 0 && (
                            <ul className="list-disc list-inside space-y-1 text-text-secondary">
                              {(dryRun.report.impacts as any[]).map((imp: any, i: number) => (
                                <li key={i}>
                                  {imp.type} "{imp.name}" — {imp.impact}
                                </li>
                              ))}
                            </ul>
                          )}
                          <button
                            onClick={() => handleDelete(row.code)}
                            className="mt-2 inline-flex min-h-8 items-center gap-1 rounded bg-action-error px-2 py-1 text-[10px] text-white"
                          >
                            <Trash2 className="size-3.5" /> Confirm Delete
                          </button>
                          <button
                            onClick={() => setDryRun(null)}
                            className="mt-2 inline-flex min-h-8 items-center gap-1 rounded bg-bg-elevated px-2 py-1 text-[10px] text-text-primary"
                          >
                            <X className="size-3.5" /> Cancel
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <DrillDownNav
          links={[
            { href: "/admin/academic/programs", label: "Programs" },
            { href: "/admin/academic/courses", label: "Courses" },
            { href: "/admin/academic/years", label: "Years" },
            { href: "/admin/academic/entry-modes", label: "Entry Modes" },
            { href: "/admin/academic/regulations", label: "Regulations" },
          ]}
        />
      </div>
    </AuthGuard>
  );
}

export default AcademicBranchesInner;