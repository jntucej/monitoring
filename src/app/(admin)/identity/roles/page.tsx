"use client";

import { useState } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import {
  IdentityPageHeader,
  IdentityStatCard,
  IdentityEmptyState,
  IdentityErrorState,
} from "@/components/identity/identity-primitives";
import { IdentityDataTable, type Column } from "@/components/identity/IdentityDataTable";
import type { Role } from "@/lib/identity/types";
import { Shield, Plus, Check, AlertTriangle, Users, KeyRound } from "lucide-react";

export default function IdentityRolesPage() {
  const res = useIdentityApi<Role[] | { roles: Role[] }>("/api/v1/identity/roles");
  const roles: Role[] = Array.isArray(res.data) ? res.data : (res.data as { roles: Role[] })?.roles ?? [];

  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", roleKey: "", description: "" });
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const create = async () => {
    setMessage(null);
    try {
      const response = await fetch("/api/v1/identity/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          roleKey: form.roleKey.toLowerCase().replace(/\s+/g, "_"),
          description: form.description || undefined,
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { success?: boolean; data?: Role; error?: { message: string } }
        | null;
      if (!response.ok || !body?.success) throw new Error(body?.error?.message ?? "create failed");
      setMessage({ kind: "ok", text: `Created role ${body.data?.roleKey}` });
      setCreating(false);
      setForm({ name: "", roleKey: "", description: "" });
      res.reload();
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : "create failed" });
    }
  };

  const columns: Column<Role>[] = [
    {
      key: "name",
      header: "Role",
      render: (r) => (
        <a href={`/identity/roles/${r.id}`} className="font-medium flex items-center gap-2 text-action-primary hover:underline">
          <Shield className="w-3.5 h-3.5" />
          {r.name}
        </a>
      ),
    },
    { key: "roleKey", header: "Key", render: (r) => <code className="text-xs">{r.roleKey}</code> },
    { key: "permissions", header: "Permissions", render: (r) => <span className="tabular-nums">{r.permissionCount}</span> },
    { key: "users", header: "Assigned users", render: (r) => <span className="tabular-nums">{r.assignedUserCount}</span> },
    {
      key: "active",
      header: "Status",
      render: (r) =>
        r.active ? <span className="text-emerald-400 text-xs">Active</span> : <span className="text-slate-400 text-xs">Inactive</span>,
    },
    { key: "link", header: "", render: (r) => <a href={`/identity/roles/${r.id}`} className="text-xs text-action-primary hover:underline">Details →</a> },
  ];

  if (res.error) return <IdentityErrorState message={res.error} onRetry={res.reload} />;

  const permissionTotal = roles.reduce((sum, r) => sum + r.permissionCount, 0);
  const assignedTotal = roles.reduce((sum, r) => sum + r.assignedUserCount, 0);
  const unassigned = roles.filter((r) => r.assignedUserCount === 0).length;

  return (
    <div>
      <IdentityPageHeader
        title="Roles & Permissions"
        subtitle="Institutional role hierarchy and permission assignments"
        actions={
          <button
            onClick={() => setCreating((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-bg-elevated"
          >
            <Plus className="w-3.5 h-3.5" /> New role
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <IdentityStatCard label="Roles" value={roles.length} icon={<Shield className="w-4 h-4" />} />
        <IdentityStatCard
          label="Permission grants"
          value={permissionTotal}
          tone="info"
          icon={<KeyRound className="w-4 h-4" />}
          onClick={() => {
            const admin = roles.find((r) => r.roleKey === "admin") ?? roles[0];
            if (admin) window.location.href = `/identity/roles/${admin.id}`;
          }}
        />
        <IdentityStatCard
          label="Assigned users"
          value={assignedTotal}
          icon={<Users className="w-4 h-4" />}
          onClick={() => {
            window.location.href = "/identity/users";
          }}
        />
        <IdentityStatCard
          label="Roles with no members"
          value={unassigned}
          tone={unassigned ? "warn" : "success"}
        />
      </div>

      {message && (
        <p
          className={`mb-4 flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs ${
            message.kind === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
              : "border-rose-500/30 bg-rose-500/10 text-rose-400"
          }`}
        >
          {message.kind === "ok" ? <Check className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
          {message.text}
        </p>
      )}

      {creating && (
        <div className="mb-4 max-w-lg rounded-xl border border-border bg-bg-elevated p-4 space-y-3">
          <input
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Role name (e.g. Lab Assistant)"
            className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm"
          />
          <input
            value={form.roleKey}
            onChange={(e) => setForm((f) => ({ ...f, roleKey: e.target.value }))}
            placeholder="roleKey (lowercase, e.g. lab_assistant)"
            className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm font-mono"
          />
          <input
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Description (optional)"
            className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm"
          />
          <div className="flex items-center gap-2">
            <button
              onClick={() => void create()}
              disabled={!form.name || !form.roleKey}
              className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-white hover:brightness-110 disabled:opacity-40"
            >
              Create role
            </button>
            <button
              onClick={() => setCreating(false)}
              className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-bg-surface"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <IdentityDataTable
        columns={columns}
        rows={roles}
        rowKey={(r) => r.id}
        loading={res.loading}
        emptyState={<IdentityEmptyState title="No roles defined" />}
      />
    </div>
  );
}
