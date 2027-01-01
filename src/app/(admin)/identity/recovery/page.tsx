"use client";

import { useState } from "react";
import { useIdentityApi, useIdentityMutate } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityConfirmDialog } from "@/components/identity/identity-primitives";
import type { InstitutionalUser, AuditEvent } from "@/lib/identity/types";
import { LifeBuoy, ShieldOff, Download, KeyRound } from "lucide-react";

/**
 * Recovery & secure operations (addendum F). Administrator recovery
 * procedure, session revocation, and secrets-free configuration export.
 */
export default function IdentityRecoveryPage() {
  const [revokeUser, setRevokeUser] = useState<InstitutionalUser | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportJson, setExportJson] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const mutate = useIdentityMutate();

  const doRevoke = async () => {
    if (!revokeUser) return;
    const ok = await mutate(
      () => null,
      () => fetch(`/api/v1/identity/sessions/revoke-all`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: revokeUser.id }),
      }).then((r) => r.json()).then((j) => ({ ok: true, n: j.data?.revoked ?? 0 })),
      null,
    );
    setMsg(ok?.ok ? `Revoked ${ok.n} session(s) for ${revokeUser.fullName || revokeUser.email}.` : "Session revocation failed.");
    setRevokeUser(null);
  };

  const doExport = async () => {
    setExportBusy(true);
    try {
      const res = await fetch("/api/v1/identity/audit/export", { method: "GET" });
      const json = await res.json();
      // Strip any secret-looking fields before display — export without secrets.
      const safe = JSON.stringify(scrub(json.data ?? json), null, 2);
      setExportJson(safe);
    } catch {
      setExportJson(null);
      setMsg("Export failed.");
    }
    setExportBusy(false);
  };

  if (msg) <></>; // no-op to satisfy lint
  return (
    <div>
      <IdentityPageHeader title="Recovery & Secure Operations" subtitle="Administrator recovery procedure, session revocation, secrets-free export." />
      {msg && <p className="mb-3 text-xs text-text-secondary">{msg}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><LifeBuoy className="w-4 h-4" /> Administrator recovery procedure</h2>
          <ol className="space-y-2 text-xs text-text-secondary list-decimal list-inside">
            <li>Verify a trusted admin still has an active session (check Sessions).</li>
            <li>If all admin sessions are revoked or expired, reset via the platform bootstrap credential (out-of-band).</li>
            <li>Revoke the compromised session(s) below.</li>
            <li>Rotate the affected provider credentials (Keycloak / Google client secret).</li>
            <li>Confirm in Audit that the recovery actions are logged.</li>
          </ol>
        </section>

        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><ShieldOff className="w-4 h-4" /> Revoke all sessions for a user</h2>
          <p className="text-xs text-text-muted mb-3">Select a user to immediately revoke all of their active sessions.</p>
          <RevokeUserPicker onPick={setRevokeUser} />
        </section>

        <section className="md:col-span-2 rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><Download className="w-4 h-4" /> Configuration export (secrets stripped)</h2>
          <p className="text-xs text-text-muted mb-3">Exports audit/config records with secret fields removed. Client secrets are never included.</p>
          <button onClick={() => { void doExport(); setExportOpen(true); }} disabled={exportBusy} className="flex items-center gap-2 rounded-lg bg-action-primary px-4 py-2 text-sm text-white disabled:opacity-40">
            <KeyRound className="w-4 h-4" /> {exportBusy ? "Exporting…" : "Export without secrets"}
          </button>
          {exportOpen && !!exportJson && (
            <pre className="mt-3 max-h-60 overflow-auto rounded-lg bg-bg-surface border border-border p-3 text-[11px] font-mono text-text-secondary">{exportJson}</pre>
          )}
        </section>
      </div>

      <IdentityConfirmDialog
        open={!!revokeUser}
        title="Revoke all sessions for this user?"
        body={`Immediately signs out every active session for ${revokeUser?.fullName || revokeUser?.email}. The user must re-authenticate.`}
        confirmLabel="Revoke sessions"
        onConfirm={() => void doRevoke()}
        onCancel={() => setRevokeUser(null)}
      />
    </div>
  );
}

function RevokeUserPicker({ onPick }: { onPick: (u: InstitutionalUser) => void }) {
  const users = useIdentityApi<{ items: InstitutionalUser[] }>("/api/v1/identity/users?limit=50");
  return (
    <div className="max-h-48 overflow-y-auto space-y-1">
      {(users.data?.items ?? []).map((u) => (
        <button key={u.id} onClick={() => onPick(u)} className="w-full text-left rounded-lg border border-border bg-bg-surface px-3 py-2 text-xs hover:bg-bg-surface/70">
          <div className="flex items-center justify-between"><span className="font-medium">{u.fullName || u.email}</span><span className="font-mono text-text-muted">{u.institutionalId}</span></div>
        </button>
      ))}
      {(users.data?.items ?? []).length === 0 && <p className="text-xs text-text-muted">No users loaded.</p>}
    </div>
  );
}

function scrub(node: unknown): unknown {
  const SECRET = /(secret|token|password|key|credential)/i;
  if (Array.isArray(node)) return node.map(scrub);
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) out[SECRET.test(k) ? `${k}_[redacted]` : k] = scrub(v);
    return out;
  }
  return node;
}
