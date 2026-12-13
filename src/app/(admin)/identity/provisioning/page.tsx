"use client";

import { useEffect, useState } from "react";
import {
  IdentityPageHeader,
  IdentityStatCard,
  IdentityStatusBadge,
  IdentityConfirmDialog,
  IdentityEmptyState,
  IdentityErrorState,
} from "@/components/identity/identity-primitives";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import { bindIdentityEvents } from "@/stores/identityStore";
import type { InstitutionalUser } from "@/lib/identity/types";
import { UserPlus, CheckCircle2, AlertTriangle, Clock, Check, Users, ShieldCheck } from "lucide-react";

const EMPTY_FORM = {
  institutionalId: "",
  email: "",
  fullName: "",
  role: "student",
  department: "",
  designation: "",
  user_type: "student",
};

export default function IdentityProvisioningPage() {
  useEffect(() => bindIdentityEvents(), []);

  const [tab, setTab] = useState<"create" | "queue">("create");
  const [form, setForm] = useState(EMPTY_FORM);
  const [result, setResult] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const pending = useIdentityApi<{ items: InstitutionalUser[]; total: number }>(
    "/api/v1/identity/users?status=pending_approval&limit=100"
  );
  // Whole directory, used only for the lifecycle counters at the top.
  const all = useIdentityApi<{ items: InstitutionalUser[]; total: number }>(
    "/api/v1/identity/users?limit=100"
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [queueMessage, setQueueMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/v1/identity/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          department: form.department || null,
          designation: form.designation || null,
          academicYear: null,
          phone: null,
          externalReference: null,
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | { success?: boolean; data?: InstitutionalUser; error?: { message: string; details?: unknown } }
        | null;
      if (res.ok && body?.success && body.data) {
        setResult({ kind: "ok", text: `Created ${body.data.institutionalId} (${body.data.status})` });
        setForm(EMPTY_FORM);
        setConfirm(false);
        pending.reload();
        return;
      }
      const details = Array.isArray(body?.error?.details)
        ? `: ${(body!.error!.details as Array<{ path?: string[]; message?: string }>)
            .map((d) => `${d.path?.join(".")} ${d.message}`)
            .join("; ")}`
        : "";
      setResult({ kind: "error", text: `${body?.error?.message ?? "create failed"}${details}` });
      setConfirm(false);
    } catch {
      setResult({ kind: "error", text: "Network error" });
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };

  const approve = async (ids: string[]) => {
    if (!ids.length) return;
    setQueueMessage(null);
    try {
      const res = await fetch("/api/v1/identity/provisioning/bulk-update/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userIds: ids, patch: { status: "active" } }),
      });
      const body = (await res.json().catch(() => null)) as
        | { success?: boolean; data?: { updated: number }; error?: { message: string } }
        | null;
      if (!res.ok || !body?.success) throw new Error(body?.error?.message ?? "approve failed");
      setQueueMessage({ kind: "ok", text: `Activated ${body.data?.updated ?? 0} account(s)` });
      setSelected(new Set());
      pending.reload();
    } catch (e) {
      setQueueMessage({ kind: "error", text: e instanceof Error ? e.message : "approve failed" });
    }
  };

  const queue = pending.data?.items ?? [];
  const directory = all.data?.items ?? [];
  const counts = {
    total: all.data?.total ?? directory.length,
    active: directory.filter((u) => u.status === "active").length,
    pending: directory.filter((u) => u.status === "pending_approval").length,
    provisioned: directory.filter((u) => u.status === "provisioned").length,
  };
  const goTo = (status?: string) => {
    window.location.href = status ? `/identity/users?status=${status}` : "/identity/users";
  };
  const toggle = (key: string) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelected(next);
  };

  return (
    <div>
      <IdentityPageHeader
        title="Provisioning"
        subtitle="Create institutional accounts and approve pending registrations"
        actions={
          <div className="flex items-center gap-1 text-xs">
            <button
              onClick={() => setTab("create")}
              className={`rounded-full px-2.5 py-1 ${tab === "create" ? "bg-action-primary/15 text-action-primary font-medium" : "text-text-muted hover:bg-bg-elevated"}`}
            >
              Create user
            </button>
            <button
              onClick={() => setTab("queue")}
              className={`rounded-full px-2.5 py-1 tabular-nums ${tab === "queue" ? "bg-action-primary/15 text-action-primary font-medium" : "text-text-muted hover:bg-bg-elevated"}`}
            >
              Pending queue ({pending.data?.total ?? 0})
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <IdentityStatCard
          label="Directory accounts"
          value={counts.total}
          icon={<Users className="w-4 h-4" />}
          onClick={() => goTo()}
        />
        <IdentityStatCard
          label="Active"
          value={counts.active}
          tone="success"
          icon={<ShieldCheck className="w-4 h-4" />}
          onClick={() => goTo("active")}
        />
        <IdentityStatCard
          label="Pending approval"
          value={counts.pending}
          tone="warn"
          icon={<Clock className="w-4 h-4" />}
          onClick={() => setTab("queue")}
        />
        <IdentityStatCard
          label="Provisioned, not active"
          value={counts.provisioned}
          tone="info"
          icon={<UserPlus className="w-4 h-4" />}
          onClick={() => goTo("provisioned")}
        />
      </div>

      {tab === "create" ? (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] gap-4 items-start">
          <div className="rounded-xl border border-border bg-bg-elevated p-5 space-y-4">
            <Field label="Institutional ID" value={form.institutionalId} onChange={(v) => set("institutionalId", v)} placeholder="STU-2026-0042" required />
            <Field label="Email" value={form.email} onChange={(v) => set("email", v)} placeholder="student@jntucej.ac.in" required />
            <Field label="Full name" value={form.fullName} onChange={(v) => set("fullName", v)} required />
            <div className="grid grid-cols-2 gap-3">
              <select value={form.role} onChange={(e) => set("role", e.target.value)} className="rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm">
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
              <input value={form.department} onChange={(e) => set("department", e.target.value)} placeholder="Department" className="rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm" />
            </div>
            <input value={form.designation} onChange={(e) => set("designation", e.target.value)} placeholder="Designation (optional)" className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm" />

            <button
              onClick={() => setConfirm(true)}
              disabled={!form.institutionalId || !form.email || !form.fullName}
              className="inline-flex items-center gap-2 rounded-lg bg-action-primary px-4 py-2 text-sm font-medium text-white hover:brightness-110 disabled:opacity-40"
            >
              <UserPlus className="w-4 h-4" /> Provision user
            </button>

            {result && (
              <p className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs ${result.kind === "ok" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-rose-500/30 bg-rose-500/10 text-rose-400"}`}>
                {result.kind === "ok" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                {result.text}
              </p>
            )}
          </div>

          <section className="rounded-xl border border-border bg-bg-elevated p-5">
            <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" /> Account lifecycle
            </h2>
            <ol className="space-y-3 text-sm">
              {[
                {
                  status: "provisioned",
                  text: "A record exists with the institutional ID and email, but cannot sign in.",
                },
                {
                  status: "pending_approval",
                  text: "Self-service registrations and import rows that need an administrator decision.",
                },
                {
                  status: "active",
                  text: "May sign in once an identity provider link is verified.",
                },
                {
                  status: "inactive",
                  text: "Retained for audit; sessions are revoked and sign-in is refused.",
                },
              ].map((step) => (
                <li key={step.status} className="flex items-start gap-3">
                  <IdentityStatusBadge status={step.status} />
                  <span className="text-xs text-text-muted leading-5">{step.text}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 border-t border-border pt-3 text-xs text-text-muted">
              Accounts are created here or by a CSV import. Nothing in this module creates a password —
              authentication is delegated to the identity provider once a link is verified.
            </p>
          </section>
        </div>
      ) : (
        <div className="max-w-3xl">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs text-text-muted flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Accounts created self-service or by import await activation.
            </p>
            {selected.size > 0 && (
              <button
                onClick={() => void approve([...selected])}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <Check className="w-3.5 h-3.5" /> Activate {selected.size}
              </button>
            )}
          </div>

          {queueMessage && (
            <p className={`mb-3 flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs ${queueMessage.kind === "ok" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-rose-500/30 bg-rose-500/10 text-rose-400"}`}>
              {queueMessage.kind === "ok" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              {queueMessage.text}
            </p>
          )}

          {pending.error ? (
            <IdentityErrorState message={pending.error} onRetry={pending.reload} />
          ) : queue.length ? (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {queue.map((u) => (
                <li key={u.id} className="flex items-center gap-3 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selected.has(u.id)}
                    onChange={() => toggle(u.id)}
                    aria-label={`Select ${u.fullName}`}
                    className="accent-action-primary"
                  />
                  <div className="min-w-0 flex-1">
                    <a href={`/identity/users/${u.id}`} className="text-sm font-medium text-action-primary hover:underline">
                      {u.fullName}
                    </a>
                    <div className="text-[11px] text-text-muted truncate">
                      {u.institutionalId} · {u.email} · {u.role}
                    </div>
                  </div>
                  <IdentityStatusBadge status={u.status} />
                  <button
                    onClick={() => void approve([u.id])}
                    className="rounded border border-emerald-500/30 px-2 py-1 text-[11px] text-emerald-400 hover:bg-emerald-500/10"
                  >
                    Activate
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <IdentityEmptyState title="No accounts awaiting approval" hint="New registrations and import rows land here." />
          )}
        </div>
      )}

      <IdentityConfirmDialog
        open={confirm}
        title="Create institutional user"
        body={`This creates a new ${form.role} account with status "provisioned". It must be activated before it can sign in.`}
        confirmLabel={busy ? "Creating…" : "Create"}
        onConfirm={() => void submit()}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-text-muted">
        {label}
        {required && <span className="text-rose-400"> *</span>}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-action-primary"
      />
    </label>
  );
}
