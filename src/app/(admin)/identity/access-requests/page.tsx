"use client";

import { useState } from "react";
import { useIdentityApi, useIdentityMutate } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge, IdentityEmptyState, IdentityConfirmDialog } from "@/components/identity/identity-primitives";
import type { InstitutionalUser } from "@/lib/identity/types";
import { UserCheck, UserX, Clock } from "lucide-react";

interface PendingList { items: InstitutionalUser[]; total: number }

/**
 * Access Requests (addendum D). Surfaces institutional accounts awaiting
 * approval (status pending_approval) + suspended accounts, and lets an admin
 * approve (activate) or deny (deactivate) them. Approval mutates the real
 * account via PATCH /users/[id]; no unverified email-based auto-granting.
 */
export default function IdentityAccessRequestsPage() {
  const pending = useIdentityApi<PendingList>("/api/v1/identity/users?status=pending_approval&limit=100");
  const suspended = useIdentityApi<PendingList>("/api/v1/identity/users?status=suspended&limit=100");
  const [action, setAction] = useState<{ user: InstitutionalUser; kind: "approve" | "deny" | "reinstate" } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const mutate = useIdentityMutate();

  const act = async () => {
    if (!action) return;
    const { user, kind } = action;
    const status = kind === "approve" || kind === "reinstate" ? "active" : "deactivated";
    const ok = await mutate(
      () => null,
      () => fetch(`/api/v1/identity/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      }).then((r) => r.ok),
      null,
    );
    setMsg(ok ? `${kind === "approve" ? "Approved" : kind === "deny" ? "Denied" : "Reinstated"} ${user.fullName || user.email}.` : "Action failed.");
    setAction(null);
    void pending.reload();
    void suspended.reload();
  };

  const rows = [...(pending.data?.items ?? []), ...(suspended.data?.items ?? [])];

  if (pending.error || suspended.error) return <div className="text-sm text-rose-400">{pending.error || suspended.error}</div>;

  return (
    <div>
      <IdentityPageHeader title="Access Requests" subtitle="Accounts awaiting approval or suspended. Approvals are explicit admin actions." />
      {msg && <p className="mb-3 text-xs text-text-secondary">{msg}</p>}

      {rows.length === 0 ? (
        <IdentityEmptyState title="No pending access requests" hint="No accounts are waiting for approval." />
      ) : (
        <div className="space-y-2">
          {rows.map((u) => (
            <div key={u.id} className="rounded-xl border border-border bg-bg-elevated p-3 flex items-center justify-between">
              <div>
                <div className="text-sm font-medium flex items-center gap-2">{u.fullName || u.email} <IdentityStatusBadge status={u.status} /></div>
                <div className="text-[11px] text-text-muted font-mono">{u.institutionalId} · {u.role}</div>
              </div>
              <div className="flex gap-2">
                {u.status === "pending_approval" && (
                  <>
                    <button onClick={() => setAction({ user: u, kind: "approve" })} className="flex items-center gap-1.5 text-xs rounded-lg bg-emerald-500/15 text-emerald-400 px-2.5 py-1.5"><UserCheck className="w-3.5 h-3.5" />Approve</button>
                    <button onClick={() => setAction({ user: u, kind: "deny" })} className="flex items-center gap-1.5 text-xs rounded-lg bg-rose-500/15 text-rose-400 px-2.5 py-1.5"><UserX className="w-3.5 h-3.5" />Deny</button>
                  </>
                )}
                {u.status === "suspended" && (
                  <button onClick={() => setAction({ user: u, kind: "reinstate" })} className="flex items-center gap-1.5 text-xs rounded-lg bg-action-primary px-2.5 py-1.5 text-white"><Clock className="w-3.5 h-3.5" />Reinstate</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <IdentityConfirmDialog
        open={!!action}
        title={action?.kind === "deny" ? "Deny access request?" : action?.kind === "reinstate" ? "Reinstate suspended account?" : "Approve access request?"}
        body={`This sets the account status to ${action?.kind === "deny" ? "deactivated" : "active"} for ${action?.user.fullName || action?.user.email}.`}
        confirmLabel={action?.kind === "deny" ? "Deny" : action?.kind === "reinstate" ? "Reinstate" : "Approve"}
        onConfirm={() => void act()}
        onCancel={() => setAction(null)}
      />
    </div>
  );
}
