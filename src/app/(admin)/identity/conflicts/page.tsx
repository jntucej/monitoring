"use client";

import { useState } from "react";
import { useIdentityApi, useIdentityMutate } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityEmptyState, IdentityConfirmDialog } from "@/components/identity/identity-primitives";
import type { ExternalIdentity, InstitutionalUser } from "@/lib/identity/types";
import { AlertTriangle, Unlink, CheckCircle2 } from "lucide-react";

interface UserList { items: InstitutionalUser[]; total: number }

/**
 * Conflicts (addendum A + D). Surfaces identity links in conflict state
 * (an external subject matched to more than one account, or an unverified
 * match) and lets an admin resolve it by unlinking the wrong link. Requires
 * confirmation — never auto-resolves.
 */
export default function IdentityConflictsPage() {
  const users = useIdentityApi<UserList>("/api/v1/identity/users?limit=100");
  const [sel, setSel] = useState<InstitutionalUser | null>(null);
  const [conflicts, setConflicts] = useState<ExternalIdentity[]>([]);
  const [loading, setLoading] = useState(false);
  const [resolve, setResolve] = useState<ExternalIdentity | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const mutate = useIdentityMutate();

  const openUser = async (u: InstitutionalUser) => {
    setSel(u);
    setLoading(true);
    const res = await fetch(`/api/v1/identity/users/${u.id}/identities`);
    const json = await res.json();
    const all: ExternalIdentity[] = json.data?.identities ?? [];
    setConflicts(all.filter((i) => i.linkStatus === "conflict"));
    setLoading(false);
    setNote(null);
  };

  const doResolve = async () => {
    const ok = await mutate(
      () => null,
      () => fetch(`/api/v1/identity/users/${sel!.id}/identities/${resolve!.id}`, { method: "DELETE" }).then((r) => r.ok),
      null,
    );
    setNote(ok ? "Conflicting link unlinked. Re-verify the remaining identity." : "Unlink failed.");
    setResolve(null);
    if (sel) void openUser(sel);
  };

  if (users.error) return <div className="text-sm text-rose-400">{users.error}</div>;

  return (
    <div>
      <IdentityPageHeader title="Identity Conflicts" subtitle="External identities that failed unambiguous matching. Resolve manually — never auto-linked." />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-bg-elevated p-3 max-h-[420px] overflow-y-auto">
          <div className="text-[11px] font-semibold text-text-muted px-2 py-1.5 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> CHECK ACCOUNTS</div>
          <p className="px-2 text-[11px] text-text-muted mb-2">Select an account to load and filter its conflicting links.</p>
          {(users.data?.items ?? []).map((u) => (
            <button key={u.id} onClick={() => void openUser(u)}
              className={`w-full text-left px-2 py-2 rounded-lg text-xs ${sel?.id === u.id ? "bg-bg-surface ring-1 ring-border" : "hover:bg-bg-surface/60"}`}>
              <span className="font-medium">{u.fullName || u.email}</span>
              <div className="text-text-muted font-mono mt-0.5">{u.institutionalId}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 rounded-xl border border-border bg-bg-elevated p-4">
          {!sel && <p className="text-xs text-text-muted">Select an account to inspect conflicts.</p>}
          {sel && note && <p className="text-xs mb-2 text-text-secondary">{note}</p>}
          {sel && !loading && (
            <>
              <h3 className="text-sm font-semibold mb-3">Conflicts on {sel.fullName || sel.email}</h3>
              {conflicts.length === 0
                ? <IdentityEmptyState title="No conflicts" hint="All external identities on this account are cleanly linked." />
                : conflicts.map((i) => (
                    <div key={i.id} className="mb-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs">
                      <div className="font-mono mb-1">{i.provider}: {i.externalSubject.slice(0, 12)}…{i.externalSubject.slice(-4)}</div>
                      <div className="text-text-secondary mb-2">Email: {i.verifiedEmail}</div>
                      <button onClick={() => setResolve(i)} className="flex items-center gap-1.5 rounded-md bg-rose-500/20 text-rose-300 px-2.5 py-1.5"><Unlink className="w-3.5 h-3.5" /> Unlink this identity</button>
                    </div>
                  ))}
            </>
          )}
        </div>
      </div>

      <IdentityConfirmDialog
        open={!!resolve}
        title="Resolve conflict by unlinking?"
        body="Removes the conflicting external identity from this account. Verify the surviving identity before re-activating sign-in."
        confirmLabel="Unlink & resolve"
        onConfirm={() => void doResolve()}
        onCancel={() => setResolve(null)}
      />
    </div>
  );
}
