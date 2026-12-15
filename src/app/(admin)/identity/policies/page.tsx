"use client";

import { useIdentityApi } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityEmptyState, IdentityErrorState } from "@/components/identity/identity-primitives";
import type { Role } from "@/lib/identity/types";
import { Shield, UserCog } from "lucide-react";

/**
 * Access policies (addendum D + A). Lists institutional roles + their assigned
 * user counts from the real roles API, and shows the IAM permission catalogue.
 */
export default function IdentityPoliciesPage() {
  const roles = useIdentityApi<Role[]>("/api/v1/identity/roles");

  if (roles.error) return <IdentityErrorState message={roles.error} onRetry={roles.reload} />;
  if (roles.loading) return <div className="text-sm text-text-muted">Loading roles…</div>;

  const list = roles.data ?? [];
  return (
    <div>
      <IdentityPageHeader title="Policies & Roles" subtitle="Institutional roles and the grants that back them. RBAC is enforced server-side." />

      <section className="rounded-xl border border-border bg-bg-elevated p-5 mb-4">
        <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><UserCog className="w-4 h-4" /> Roles</h2>
        {list.length === 0 ? (
          <IdentityEmptyState title="No roles" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {list.map((r) => (
              <div key={r.id} className="rounded-lg border border-border bg-bg-surface p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{r.name}</span>
                  <span className={`text-[10px] rounded-full px-1.5 py-0.5 ${r.active ? "bg-emerald-500/15 text-emerald-400" : "bg-slate-500/15 text-slate-400"}`}>{r.active ? "active" : "inactive"}</span>
                </div>
                <div className="mt-1 text-[11px] text-text-muted font-mono">{r.roleKey}</div>
                <div className="mt-2 text-[11px] text-text-muted">{r.assignedUserCount} users · {r.permissionCount} permissions</div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-bg-elevated p-5">
        <h2 className="text-sm font-semibold mb-2 flex items-center gap-2"><Shield className="w-4 h-4" /> Access policy invariants</h2>
        <ul className="space-y-1.5 text-xs text-text-secondary list-disc list-inside">
          <li>Every <code>withIamAuth</code> route enforces its capability server-side — the UI is not the security boundary.</li>
          <li>Identity linking requires server-side verification; no unverified email auto-linking.</li>
          <li>Two-person rule applies to high-risk governance actions (admin + steward contract).</li>
        </ul>
      </section>
    </div>
  );
}
