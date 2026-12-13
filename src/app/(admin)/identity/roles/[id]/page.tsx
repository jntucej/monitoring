"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import { bindIdentityEvents } from "@/stores/identityStore";
import {
  IdentityPageHeader,
  IdentityEmptyState,
  IdentityErrorState,
  IdentityStatCard,
} from "@/components/identity/identity-primitives";
import type { Role, Permission, InstitutionalUser } from "@/lib/identity/types";
import { Shield, Users, Lock, Check, AlertTriangle } from "lucide-react";

interface RoleDetail {
  role: Role;
  permissions: Permission[];
  allPermissions: Permission[];
  users: InstitutionalUser[];
}

export default function RoleDetailPage() {
  const pathname = usePathname();
  const roleId = pathname.split("/").filter(Boolean).pop() ?? "";
  const res = useIdentityApi<RoleDetail>(`/api/v1/identity/roles/${roleId}`);

  const [granted, setGranted] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => bindIdentityEvents(), []);

  useEffect(() => {
    if (res.data) {
      setGranted(new Set(res.data.permissions.map((p) => p.id)));
      setDirty(false);
    }
  }, [res.data]);

  const grouped = useMemo(() => {
    const map = new Map<string, Permission[]>();
    for (const p of res.data?.allPermissions ?? []) {
      const list = map.get(p.category) ?? [];
      list.push(p);
      map.set(p.category, list);
    }
    return [...map.entries()];
  }, [res.data]);

  if (res.error) return <IdentityErrorState message={res.error} onRetry={res.reload} />;
  const detail = res.data;
  if (!detail) return <div className="text-sm text-text-muted">Loading role…</div>;
  const role = detail.role;

  const toggle = (permissionId: string) => {
    const next = new Set(granted);
    if (next.has(permissionId)) next.delete(permissionId);
    else next.add(permissionId);
    setGranted(next);
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/identity/roles/${roleId}/permissions`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissionIds: [...granted] }),
      });
      const body = (await response.json().catch(() => null)) as
        | { success?: boolean; error?: { message: string } }
        | null;
      if (!response.ok || !body?.success) throw new Error(body?.error?.message ?? "save failed");
      setMessage({ kind: "ok", text: `Saved ${granted.size} permission(s)` });
      setDirty(false);
      res.reload();
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : "save failed" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <IdentityPageHeader
        title={role.name}
        subtitle={`roleKey: ${role.roleKey} · ${role.description || "no description"}`}
        actions={
          <button
            onClick={() => void save()}
            disabled={!dirty || saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-white hover:brightness-110 disabled:opacity-40"
          >
            <Check className="w-3.5 h-3.5" /> {saving ? "Saving…" : dirty ? "Save permissions" : "Saved"}
          </button>
        }
      />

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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <IdentityStatCard label="Permissions" value={granted.size} icon={<Lock className="w-4 h-4" />} />
        <IdentityStatCard label="Available" value={detail.allPermissions.length} icon={<Shield className="w-4 h-4" />} />
        <IdentityStatCard
          label="Assigned users"
          value={detail.users.length}
          tone="info"
          icon={<Users className="w-4 h-4" />}
          onClick={() => (window.location.href = `/identity/users?role=${role.roleKey}`)}
        />
        <IdentityStatCard
          label="Status"
          value={role.active ? "active" : "inactive"}
          tone={role.active ? "success" : "warn"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Permission matrix */}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Shield className="w-4 h-4" /> Permission matrix
          </h2>
          {grouped.length ? (
            <div className="space-y-4">
              {grouped.map(([category, perms]) => (
                <div key={category}>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    {category}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {perms.map((p) => {
                      const on = granted.has(p.id);
                      return (
                        <button
                          key={p.id}
                          onClick={() => toggle(p.id)}
                          aria-pressed={on}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                            on
                              ? "border-action-primary/40 bg-action-primary/10 text-text-primary"
                              : "border-border text-text-muted hover:bg-bg-surface"
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              on ? "border-action-primary bg-action-primary text-white" : "border-border"
                            }`}
                          >
                            {on && <Check className="w-3 h-3" />}
                          </span>
                          <span className="truncate">{p.label}</span>
                          <code className="ml-auto text-[10px] text-text-muted">{p.key}</code>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted">No permissions defined.</p>
          )}
        </section>

        {/* Assigned users */}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Users className="w-4 h-4" /> Assigned users ({detail.users.length})
          </h2>
          {detail.users.length ? (
            <ul className="space-y-1.5 max-h-[28rem] overflow-y-auto pr-1">
              {detail.users.map((u) => (
                <li key={u.id} className="flex items-center justify-between border-b border-border/40 pb-1.5 text-sm last:border-0">
                  <a href={`/identity/users/${u.id}`} className="text-action-primary hover:underline truncate">
                    {u.fullName}
                  </a>
                  <span className="text-text-muted text-[11px] font-mono shrink-0 ml-2">{u.institutionalId}</span>
                </li>
              ))}
            </ul>
          ) : (
            <IdentityEmptyState title="No users assigned to this role" />
          )}
        </section>
      </div>
    </div>
  );
}
