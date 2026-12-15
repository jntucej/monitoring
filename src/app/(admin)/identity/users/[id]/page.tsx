"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import { bindIdentityEvents } from "@/stores/identityStore";
import {
  IdentityPageHeader,
  IdentityStatusBadge,
  IdentityConfirmDialog,
  IdentityErrorState,
} from "@/components/identity/identity-primitives";
import type { Role } from "@/lib/identity/types";
import {
  User, Mail, Building2, Calendar, KeyRound, Unlink, Link2,
  MonitorSmartphone, ScrollText, Ban, CheckCircle2, XCircle, ShieldCheck, AlertTriangle,
} from "lucide-react";

interface UserDetail {
  user: {
    id: string;
    institutionalId: string;
    email: string;
    fullName: string;
    role: string;
    department: string | null;
    designation: string | null;
    user_type: string;
    status: string;
    academicYear: string | null;
    lastLoginAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  identities: Array<{
    id: string;
    provider: string;
    externalSubject: string;
    verifiedEmail: string;
    linkStatus: string;
    linkedAt: string | null;
    lastAuthAt: string | null;
  }>;
  sessions: Array<{
    id: string;
    sessionIdMasked: string;
    device: string;
    browser: string;
    lastActivityAt: string;
    expiresAt: string;
    status: string;
  }>;
}

interface AuditRow {
  id: string;
  type: string;
  targetId: string;
  occurredAt: string;
}

type Lifecycle = "activate" | "deactivate" | "suspend";

export default function InstitutionalUserDetailPage() {
  const pathname = usePathname();
  const id = pathname.split("/").filter(Boolean).pop() ?? "";

  const res = useIdentityApi<UserDetail>(`/api/v1/identity/users/${id}`);
  const rolesRes = useIdentityApi<{ role: string; allRoles: Role[] }>(`/api/v1/identity/users/${id}/roles`);
  const auditRes = useIdentityApi<AuditRow[]>(`/api/v1/identity/audit/events?target=${id}`);

  const [confirm, setConfirm] = useState<Lifecycle | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkForm, setLinkForm] = useState({ provider: "google", externalSubject: "", verifiedEmail: "" });

  useEffect(() => bindIdentityEvents(), []);

  const refresh = () => {
    res.reload();
    rolesRes.reload();
    auditRes.reload();
  };

  if (res.error) return <IdentityErrorState message={res.error} onRetry={res.reload} />;
  const detail = res.data;
  const u = detail?.user;
  if (!u) return <div className="text-sm text-text-muted">Loading user…</div>;

  const lifecycle = async (action: Lifecycle) => {
    setBusy(true);
    setActionError(null);
    try {
      const response = await fetch(`/api/v1/identity/users/${id}/${action}`, { method: "POST" });
      const body = (await response.json().catch(() => null)) as { success?: boolean; error?: { message: string } } | null;
      if (!response.ok || !body?.success) throw new Error(body?.error?.message ?? `${action} failed`);
      setConfirm(null);
      refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : `${action} failed`);
    } finally {
      setBusy(false);
    }
  };

  const assignRole = async (roleId: string) => {
    setActionError(null);
    try {
      const response = await fetch(`/api/v1/identity/users/${id}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId }),
      });
      const body = (await response.json().catch(() => null)) as { success?: boolean; error?: { message: string } } | null;
      if (!response.ok || !body?.success) throw new Error(body?.error?.message ?? "role change failed");
      refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "role change failed");
    }
  };

  const unlink = async (identityId: string) => {
    setActionError(null);
    try {
      const response = await fetch(`/api/v1/identity/users/${id}/identities/${identityId}`, { method: "DELETE" });
      const body = (await response.json().catch(() => null)) as { success?: boolean; error?: { message: string } } | null;
      if (!response.ok || !body?.success) throw new Error(body?.error?.message ?? "unlink failed");
      refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "unlink failed");
    }
  };

  const link = async () => {
    setActionError(null);
    try {
      const response = await fetch(`/api/v1/identity/users/${id}/identities/link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(linkForm),
      });
      const body = (await response.json().catch(() => null)) as
        | { success?: boolean; error?: { message: string; details?: unknown } }
        | null;
      if (!response.ok || !body?.success) throw new Error(body?.error?.message ?? "link failed");
      setLinkOpen(false);
      setLinkForm({ provider: "google", externalSubject: "", verifiedEmail: "" });
      refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "link failed");
    }
  };

  const revokeSessions = async () => {
    setActionError(null);
    try {
      const response = await fetch(`/api/v1/identity/users/${id}/sessions/revoke`, { method: "POST" });
      const body = (await response.json().catch(() => null)) as { success?: boolean } | null;
      if (!response.ok || !body?.success) throw new Error("revoke-all failed");
      refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "revoke-all failed");
    }
  };

  return (
    <div>
      <IdentityPageHeader
        title={u.fullName}
        subtitle={`${u.institutionalId} · ${u.role}`}
        actions={
          <div className="flex items-center gap-2">
            {u.status !== "active" && (
              <button
                onClick={() => setConfirm("activate")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Activate
              </button>
            )}
            <button
              onClick={() => setConfirm("deactivate")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-bg-elevated"
            >
              <XCircle className="w-3.5 h-3.5" /> Deactivate
            </button>
            <button
              onClick={() => setConfirm("suspend")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-400 hover:bg-rose-500/20"
            >
              <Ban className="w-3.5 h-3.5" /> Suspend
            </button>
          </div>
        }
      />

      {actionError && (
        <p className="mb-4 flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
          <AlertTriangle className="w-3.5 h-3.5" /> {actionError}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Institutional info */}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <User className="w-4 h-4" /> Institutional
          </h2>
          <dl className="space-y-2 text-sm">
            <Field label="Status"><IdentityStatusBadge status={u.status} /></Field>
            <Field label="Email">
              <span className="flex items-center gap-1.5 break-all">
                <Mail className="w-3.5 h-3.5 text-text-muted shrink-0" />
                {u.email}
              </span>
            </Field>
            <Field label="Department">
              <span className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-text-muted" />
                {u.department ?? "—"}
              </span>
            </Field>
            <Field label="Designation">{u.designation ?? "—"}</Field>
            <Field label="User type">{u.user_type}</Field>
            <Field label="Academic year">{u.academicYear ?? "—"}</Field>
            <Field label="Last login">
              <span className="tabular-nums">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "Never"}</span>
            </Field>
            <Field label="Created">
              <span className="tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-text-muted inline mr-1" />
                {new Date(u.createdAt).toLocaleDateString()}
              </span>
            </Field>
          </dl>

          {/* Role assignment */}
          <div className="mt-4 border-t border-border/50 pt-3">
            <label className="flex items-center gap-1.5 text-xs font-medium text-text-muted mb-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Role assignment
            </label>
            <select
              value={rolesRes.data?.allRoles.find((r) => r.roleKey === u.role)?.id ?? ""}
              onChange={(e) => e.target.value && void assignRole(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm"
            >
              <option value="">select role…</option>
              {(rolesRes.data?.allRoles ?? []).map((r) => (
                <option key={r.id} value={r.id}>{r.name} ({r.roleKey})</option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-text-muted">Changing the role emits a role.assigned audit event.</p>
          </div>
        </section>

        {/* Auth identities */}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <KeyRound className="w-4 h-4" /> Authentication identity
            </h2>
            <button
              onClick={() => {
                setLinkForm((f) => ({ ...f, verifiedEmail: u.email }));
                setLinkOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] hover:bg-bg-surface"
            >
              <Link2 className="w-3 h-3" /> Link
            </button>
          </div>

          {linkOpen && (
            <div className="mb-3 space-y-2 rounded-lg border border-border bg-bg-surface p-3">
              <select
                value={linkForm.provider}
                onChange={(e) => setLinkForm((f) => ({ ...f, provider: e.target.value }))}
                className="w-full rounded border border-border bg-bg-elevated px-2 py-1.5 text-xs"
              >
                <option value="google">Google</option>
                <option value="keycloak">Keycloak</option>
                <option value="oidc">OIDC</option>
              </select>
              <input
                value={linkForm.externalSubject}
                onChange={(e) => setLinkForm((f) => ({ ...f, externalSubject: e.target.value }))}
                placeholder="External subject (sub)"
                className="w-full rounded border border-border bg-bg-elevated px-2 py-1.5 text-xs"
              />
              <input
                value={linkForm.verifiedEmail}
                onChange={(e) => setLinkForm((f) => ({ ...f, verifiedEmail: e.target.value }))}
                placeholder="Verified email"
                className="w-full rounded border border-border bg-bg-elevated px-2 py-1.5 text-xs"
              />
              <p className="text-[10px] text-text-muted">
                Must match {u.email}. A mismatch is rejected by the server.
              </p>
              <button
                onClick={() => void link()}
                disabled={!linkForm.externalSubject || !linkForm.verifiedEmail}
                className="w-full rounded bg-action-primary px-2 py-1.5 text-xs font-medium text-white hover:brightness-110 disabled:opacity-40"
              >
                Link identity
              </button>
            </div>
          )}

          {detail.identities.length ? (
            <div className="space-y-2">
              {detail.identities.map((i) => (
                <div key={i.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium uppercase">{i.provider}</span>
                    <IdentityStatusBadge status={i.linkStatus} />
                  </div>
                  <div className="text-[11px] text-text-muted truncate">{i.externalSubject}</div>
                  <div className="text-[11px] text-text-muted truncate">{i.verifiedEmail}</div>
                  <button
                    onClick={() => void unlink(i.id)}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] text-text-muted hover:text-rose-400"
                  >
                    <Unlink className="w-3 h-3" /> Unlink
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-text-muted">No linked external identities.</div>
          )}
        </section>

        {/* Sessions */}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <MonitorSmartphone className="w-4 h-4" /> Sessions
            </h2>
            {detail.sessions.some((s) => s.status === "active") && (
              <button
                onClick={() => void revokeSessions()}
                className="text-[11px] text-rose-400 hover:underline"
              >
                Revoke all
              </button>
            )}
          </div>
          {detail.sessions.length ? (
            <div className="space-y-2">
              {detail.sessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between text-xs border-b border-border/40 pb-2 last:border-0">
                  <div>
                    <div className="font-mono text-text-secondary">{s.sessionIdMasked}</div>
                    <div className="text-text-muted">{s.device} · {s.browser}</div>
                  </div>
                  <IdentityStatusBadge status={s.status} />
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-text-muted">No sessions.</div>
          )}
        </section>
      </div>

      {/* Audit history */}
      <section className="mt-4 rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <ScrollText className="w-4 h-4" /> Recent audit
        </h2>
        {auditRes.data?.length ? (
          <ol className="space-y-1.5">
            {auditRes.data.slice(0, 10).map((e) => (
              <li key={e.id} className="text-xs flex items-center gap-2">
                <IdentityStatusBadge status={e.type === "login_failure" ? "failed" : "active"} />
                <span className="text-text-secondary flex-1">{e.type.replace(/_/g, " ")}</span>
                <span className="text-text-muted tabular-nums">{new Date(e.occurredAt).toLocaleString()}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-text-muted">No audit entries for this user.</p>
        )}
      </section>

      <IdentityConfirmDialog
        open={confirm !== null}
        title={`Confirm ${confirm}`}
        body={`This will ${confirm} the account ${u.institutionalId}. The action is recorded in the audit log.`}
        confirmLabel={busy ? "Working…" : confirm ?? "Confirm"}
        danger={confirm === "suspend"}
        onConfirm={() => confirm && void lifecycle(confirm)}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-text-muted text-xs">{label}</dt>
      <dd className="text-text-primary text-sm text-right">{children}</dd>
    </div>
  );
}
