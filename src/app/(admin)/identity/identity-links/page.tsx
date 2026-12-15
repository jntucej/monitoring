"use client";

import { useState } from "react";
import { useIdentityApi, useIdentityMutate } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge, IdentityConfirmDialog } from "@/components/identity/identity-primitives";
import type { ExternalIdentity, InstitutionalUser } from "@/lib/identity/types";
import { Link2, Unlink, Plus } from "lucide-react";

interface UserList { items: InstitutionalUser[]; total: number }

/**
 * Identity Links (addendum A + D). Shows each user's external identity links
 * (provider, masked subject, verified email, link status). Unlinking requires
 * confirmation. Linking a new external subject is a server-verified mutation.
 */
export default function IdentityLinksPage() {
  const users = useIdentityApi<UserList>("/api/v1/identity/users?limit=100");
  const [selUser, setSelUser] = useState<InstitutionalUser | null>(null);
  const [identities, setIdentities] = useState<ExternalIdentity[]>([]);
  const [loadingIds, setLoadingIds] = useState(false);
  const [unlink, setUnlink] = useState<ExternalIdentity | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [linkForm, setLinkForm] = useState({ externalSubject: "", verifiedEmail: "" });
  const mutate = useIdentityMutate();

  const openUser = async (u: InstitutionalUser) => {
    setSelUser(u);
    setLoadingIds(true);
    const res = await fetch(`/api/v1/identity/users/${u.id}/identities`);
    const json = await res.json();
    setIdentities(json.data?.identities ?? []);
    setLoadingIds(false);
    setNotice(null);
  };

  const doUnlink = async (id: string) => {
    const ok = await mutate(
      () => null,
      () => fetch(`/api/v1/identity/users/${selUser!.id}/identities/${id}`, { method: "DELETE" }).then((r) => r.ok),
      null,
    );
    setNotice(ok ? "Identity unlinked." : "Unlink failed.");
    setUnlink(null);
    if (selUser) void openUser(selUser);
    void users.reload();
  };

  const doLink = async () => {
    const ok = await mutate(
      () => null,
      async () => {
        const res = await fetch(`/api/v1/identity/users/${selUser!.id}/identities/link`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider: "google", externalSubject: linkForm.externalSubject, verifiedEmail: linkForm.verifiedEmail }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.status === 409) { setNotice("Conflict: this external subject is already linked to another account."); return { done: true }; }
        return res.ok ? { done: true } : { done: false };
      },
      null,
    );
    if (ok?.done) { setLinkForm({ externalSubject: "", verifiedEmail: "" }); if (selUser) void openUser(selUser); void users.reload(); }
  };

  if (users.error) return <div className="text-sm text-rose-400">{users.error}</div>;

  return (
    <div>
      <IdentityPageHeader title="Identity Links" subtitle="External (Google/OIDC) identities linked to institutional accounts. Linking is server-verified." />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-bg-elevated p-3 max-h-[420px] overflow-y-auto">
          <div className="text-[11px] font-semibold text-text-muted px-2 py-1.5">ACCOUNTS ({users.data?.total ?? 0})</div>
          {(users.data?.items ?? []).map((u) => (
            <button key={u.id} onClick={() => void openUser(u)}
              className={`w-full text-left px-2 py-2 rounded-lg text-xs ${selUser?.id === u.id ? "bg-bg-surface ring-1 ring-border" : "hover:bg-bg-surface/60"}`}>
              <div className="flex items-center justify-between">
                <span className="font-medium">{u.fullName || u.email}</span>
                <IdentityStatusBadge status={u.status} />
              </div>
              <div className="text-text-muted font-mono mt-0.5">{u.institutionalId}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 rounded-xl border border-border bg-bg-elevated p-4">
          {!selUser && <p className="text-xs text-text-muted">Select an account to view its external identity links.</p>}
          {selUser && loadingIds && <p className="text-xs text-text-muted">Loading…</p>}
          {selUser && notice && <p className="text-xs mb-2 text-text-secondary">{notice}</p>}
          {selUser && !loadingIds && (
            <>
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Link2 className="w-4 h-4" /> Linked identities — {selUser.fullName || selUser.email}</h3>
              <div className="space-y-2 mb-4">
                {identities.length === 0 && <p className="text-xs text-text-muted">No external identities linked yet.</p>}
                {identities.map((i) => (
                  <div key={i.id} className="flex items-center justify-between rounded-lg border border-border bg-bg-surface p-2.5 text-xs">
                    <div>
                      <div className="font-mono">{i.provider}: {i.externalSubject.slice(0, 10)}…{i.externalSubject.slice(-4)}</div>
                      <div className="text-text-muted mt-0.5">{i.verifiedEmail}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <IdentityStatusBadge status={i.linkStatus === "linked" ? "active" : i.linkStatus === "conflict" ? "error" : "suspended"} />
                      {i.linkStatus === "linked" && (
                        <button onClick={() => setUnlink(i)} className="flex items-center gap-1 text-rose-400"><Unlink className="w-3.5 h-3.5" />Unlink</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-border pt-3">
                <h4 className="text-xs font-semibold mb-2 flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Link a new external identity (server-verified)</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <input className="rounded-lg border border-border bg-bg-surface px-2 py-1.5" placeholder="Google subject (sub)" value={linkForm.externalSubject} onChange={(e) => setLinkForm((f) => ({ ...f, externalSubject: e.target.value }))} />
                  <input className="rounded-lg border border-border bg-bg-surface px-2 py-1.5" placeholder="verified email" value={linkForm.verifiedEmail} onChange={(e) => setLinkForm((f) => ({ ...f, verifiedEmail: e.target.value }))} />
                </div>
                <button onClick={() => void doLink()} disabled={!linkForm.externalSubject || !linkForm.verifiedEmail}
                  className="mt-2 text-xs rounded-lg bg-action-primary px-3 py-1.5 text-white disabled:opacity-40">Link</button>
              </div>
            </>
          )}
        </div>
      </div>

      <IdentityConfirmDialog
        open={!!unlink}
        title="Unlink this external identity?"
        body={`Removes ${unlink?.provider} subject ${unlink ? `${unlink.externalSubject.slice(0, 8)}…` : ""} from this account. The user will no longer be able to sign in with that provider.`}
        confirmLabel="Unlink"
        onConfirm={() => void doUnlink(unlink!.id)}
        onCancel={() => setUnlink(null)}
      />
    </div>
  );
}
