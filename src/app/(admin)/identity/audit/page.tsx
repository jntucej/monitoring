"use client";

import { useMemo, useState } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import { useIamAccess } from "@/hooks/useIamAccess";
import {
  IdentityPageHeader,
  IdentityStatCard,
  IdentityStatusBadge,
  IdentityEmptyState,
} from "@/components/identity/identity-primitives";
import type { AuditEvent } from "@/lib/identity/types";
import { Download, Search, ShieldAlert, Link2, UserCog } from "lucide-react";

const TYPE_FILTERS = ["all", "login_success", "login_failure", "identity_linked", "user_created", "role_changed", "account_suspended", "session_revoked", "import_executed", "provider_updated"] as const;

const ADMIN_TYPES = new Set(["user_created", "role_changed", "account_suspended", "session_revoked"]);

export default function IdentityAuditPage() {
  const { can } = useIamAccess();
  const [filter, setFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  // "Admin changes" is a group of four event types, so it is a client-side
  // filter over the unfiltered feed rather than a single server type filter.
  const [adminOnly, setAdminOnly] = useState(false);
  const res = useIdentityApi<AuditEvent[]>(`/api/v1/identity/audit/events${filter !== "all" ? `?type=${filter}` : ""}`);
  // Unfiltered feed for the summary cells, so the counts stay stable while a
  // type filter is applied to the list below.
  const allRes = useIdentityApi<AuditEvent[]>("/api/v1/identity/audit/events");
  const events = res.data ?? [];
  const all = allRes.data ?? [];

  const counts = useMemo(
    () => ({
      total: all.length,
      failures: all.filter((e) => e.type === "login_failure").length,
      links: all.filter((e) => e.type === "identity_linked").length,
      admin: all.filter((e) => ADMIN_TYPES.has(e.type)).length,
    }),
    [all]
  );

  const filtered = useMemo(() => {
    const base = adminOnly ? events.filter((e) => ADMIN_TYPES.has(e.type)) : events;
    return base.filter(
      (e) =>
        !q ||
        e.targetId.toLowerCase().includes(q.toLowerCase()) ||
        e.actorId.toLowerCase().includes(q.toLowerCase())
    );
  }, [events, q, adminOnly]);

  return (
    <div>
      <IdentityPageHeader
        title="Audit & Security"
        subtitle="Append-only security and administrative event log"
        actions={
          can("export_audit") ? (
            <a href="/api/v1/identity/audit/export" className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-bg-elevated">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </a>
          ) : (
            <span className="text-[11px] text-text-muted">Read-only — export requires the sysadmin role</span>
          )
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <IdentityStatCard
          label="Total events"
          value={counts.total}
          onClick={() => {
            setFilter("all");
            setAdminOnly(false);
          }}
        />
        <IdentityStatCard
          label="Auth failures"
          value={counts.failures}
          tone="danger"
          icon={<ShieldAlert className="w-4 h-4" />}
          onClick={() => setFilter("login_failure")}
        />
        <IdentityStatCard
          label="Identity links"
          value={counts.links}
          tone="info"
          icon={<Link2 className="w-4 h-4" />}
          onClick={() => setFilter("identity_linked")}
        />
        <IdentityStatCard
          label="Admin changes"
          value={counts.admin}
          tone="warn"
          icon={<UserCog className="w-4 h-4" />}
          onClick={() => {
            setAdminOnly((v) => !v);
            setFilter("all");
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by actor or target…"
            className="rounded-lg border border-border bg-bg-surface py-2 pl-9 pr-3 text-sm placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-action-primary"
          />
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {adminOnly && (
            <button
              onClick={() => setAdminOnly(false)}
              className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-400"
              title="Clear the admin-changes filter"
            >
              admin changes ×
            </button>
          )}
          {TYPE_FILTERS.map((t) => (
            <button
              key={t}
              onClick={() => {
                setFilter(t);
                setAdminOnly(false);
              }}
              className={`rounded-full px-2.5 py-1 text-[11px] capitalize ${filter === t && !adminOnly ? "bg-action-primary/15 text-action-primary font-medium" : "text-text-muted hover:bg-bg-elevated"}`}
            >
              {t.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      </div>

      {filtered.length ? (
        <ol className="rounded-xl border border-border divide-y divide-border">
          {filtered.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-bg-elevated/40">
              <IdentityStatusBadge status={e.type === "login_failure" ? "failed" : e.type === "account_suspended" ? "suspended" : "active"} />
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{e.type.replace(/_/g, " ")}</div>
                <div className="text-xs text-text-muted truncate">actor {e.actorId} → target {e.targetId}</div>
              </div>
              <span className="text-xs text-text-muted tabular-nums shrink-0">{new Date(e.occurredAt).toLocaleString()}</span>
            </li>
          ))}
        </ol>
      ) : (
        <IdentityEmptyState title="No audit events" hint="Mutations and logins append events here." />
      )}
    </div>
  );
}
