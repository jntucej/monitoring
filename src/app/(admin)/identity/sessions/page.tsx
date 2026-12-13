"use client";

import { useEffect, useMemo, useState } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import { useIamAccess } from "@/hooks/useIamAccess";
import { bindIdentityEvents } from "@/stores/identityStore";
import {
  IdentityPageHeader,
  IdentityStatusBadge,
  IdentityEmptyState,
  IdentityErrorState,
  IdentityStatCard,
} from "@/components/identity/identity-primitives";
import { IdentityDataTable, type Column } from "@/components/identity/IdentityDataTable";
import type { IdentitySession, InstitutionalUser } from "@/lib/identity/types";
import { MonitorSmartphone, Ban, Users, ShieldCheck } from "lucide-react";

type StatusFilter = "all" | "active" | "revoked" | "expired";

// Compact but unambiguous: every session in the dataset is same-year, so the
// year is dropped to keep the row on one line at 1440px.
function fmtWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

interface SessionList {
  items: IdentitySession[];
  total: number;
  filtered: number;
}

interface UserList {
  items: InstitutionalUser[];
  total: number;
}

export default function IdentitySessionsPage() {
  const { can } = useIamAccess();
  const canRevoke = can("revoke_sessions");
  useEffect(() => bindIdentityEvents(), []);

  const [filter, setFilter] = useState<StatusFilter>("all");
  const [revoking, setRevoking] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const sessions = useIdentityApi<SessionList>("/api/v1/identity/sessions");
  const users = useIdentityApi<UserList>("/api/v1/identity/users?limit=100");

  const nameById = useMemo(() => {
    const map = new Map<string, InstitutionalUser>();
    for (const u of users.data?.items ?? []) map.set(u.id, u);
    return map;
  }, [users.data]);

  const all = sessions.data?.items ?? [];
  const rows = filter === "all" ? all : all.filter((s) => s.status === filter);

  const counts = useMemo(() => {
    const c = { active: 0, revoked: 0, expired: 0 };
    for (const s of all) {
      if (s.status === "active") c.active++;
      else if (s.status === "revoked") c.revoked++;
      else c.expired++;
    }
    return c;
  }, [all]);

  const revoke = async (sessionId: string) => {
    setRevoking(sessionId);
    setActionError(null);
    try {
      const res = await fetch(`/api/v1/identity/sessions/${sessionId}`, { method: "POST" });
      const body = (await res.json().catch(() => null)) as { success?: boolean } | null;
      if (!res.ok || !body?.success) throw new Error(`revoke failed (${res.status})`);
      sessions.reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "revoke failed");
    } finally {
      setRevoking(null);
    }
  };

  const columns: Column<IdentitySession>[] = [
    {
      key: "user",
      header: "User",
      render: (s) => {
        const u = nameById.get(s.userId);
        return (
          <a
            href={`/identity/users/${s.userId}`}
            className="whitespace-nowrap text-action-primary hover:underline"
          >
            {u?.fullName ?? s.userId}
          </a>
        );
      },
    },
    { key: "id", header: "Session", render: (s) => <code className="text-xs">{s.sessionIdMasked}</code> },
    { key: "device", header: "Device", render: (s) => <span className="whitespace-nowrap">{s.device}</span> },
    { key: "browser", header: "Browser", render: (s) => <span className="whitespace-nowrap">{s.browser}</span> },
    {
      key: "last",
      header: "Last activity",
      render: (s) => (
        <span className="whitespace-nowrap tabular-nums">{fmtWhen(s.lastActivityAt)}</span>
      ),
    },
    {
      key: "expires",
      header: "Expires",
      render: (s) => (
        <span className="whitespace-nowrap tabular-nums">{fmtWhen(s.expiresAt)}</span>
      ),
    },
    { key: "status", header: "Status", render: (s) => <IdentityStatusBadge status={s.status} /> },
    {
      key: "action",
      header: "",
      render: (s) =>
        s.status === "active" && canRevoke ? (
          <button
            disabled={revoking === s.id}
            onClick={() => void revoke(s.id)}
            className="inline-flex items-center gap-1 text-xs text-rose-400 hover:underline disabled:opacity-40"
          >
            <Ban className="w-3 h-3" /> {revoking === s.id ? "Revoking…" : "Revoke"}
          </button>
        ) : null,
    },
  ];

  if (sessions.error) return <IdentityErrorState message={sessions.error} onRetry={sessions.reload} />;

  return (
    <div>
      <IdentityPageHeader
        title="Sessions & Devices"
        subtitle="Active, revoked, and expired application sessions"
        actions={
          <div className="flex items-center gap-1 text-xs">
            {(["all", "active", "revoked", "expired"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-full px-2.5 py-1 capitalize ${
                  filter === f
                    ? "bg-action-primary/15 text-action-primary font-medium"
                    : "text-text-muted hover:bg-bg-elevated"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <IdentityStatCard label="Total sessions" value={all.length} icon={<MonitorSmartphone className="w-4 h-4" />} />
        <IdentityStatCard label="Active" value={counts.active} tone="success" icon={<ShieldCheck className="w-4 h-4" />} onClick={() => setFilter("active")} />
        <IdentityStatCard label="Revoked" value={counts.revoked} tone="danger" icon={<Ban className="w-4 h-4" />} onClick={() => setFilter("revoked")} />
        <IdentityStatCard label="Expired" value={counts.expired} tone="warn" icon={<Users className="w-4 h-4" />} onClick={() => setFilter("expired")} />
      </div>

      <p className="text-xs text-text-muted mb-3 flex items-center gap-1.5">
        <MonitorSmartphone className="w-3.5 h-3.5" />
        Masked session ids only — raw tokens are never stored or displayed. Mock mode issues no real credentials.
      </p>

      {actionError && (
        <p className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
          {actionError}
        </p>
      )}

      <IdentityDataTable
        columns={columns}
        rows={rows}
        rowKey={(s) => s.id}
        emptyState={<IdentityEmptyState title="No sessions in this state" />}
      />
    </div>
  );
}
