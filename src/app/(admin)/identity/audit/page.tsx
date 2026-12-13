"use client";

import { useMemo, useState } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import {
  IdentityPageHeader,
  IdentityStatusBadge,
  IdentityEmptyState,
} from "@/components/identity/identity-primitives";
import type { AuditEvent } from "@/lib/identity/types";
import { Download, Search } from "lucide-react";

const TYPE_FILTERS = ["all", "login_success", "login_failure", "identity_linked", "user_created", "role_changed", "account_suspended", "session_revoked", "import_executed", "provider_updated"] as const;

export default function IdentityAuditPage() {
  const [filter, setFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const res = useIdentityApi<AuditEvent[]>(`/api/v1/identity/audit/events${filter !== "all" ? `?type=${filter}` : ""}`);
  const events = res.data ?? [];

  const filtered = useMemo(
    () => events.filter((e) => !q || e.targetId.toLowerCase().includes(q.toLowerCase()) || e.actorId.toLowerCase().includes(q.toLowerCase())),
    [events, q]
  );

  return (
    <div>
      <IdentityPageHeader
        title="Audit & Security"
        subtitle="Append-only security and administrative event log"
        actions={
          <a href="/api/v1/identity/audit/export" className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-bg-elevated">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
        }
      />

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
          {TYPE_FILTERS.map((t) => (
            <button
              key={t}
              onClick={() => { setFilter(t); }}
              className={`rounded-full px-2.5 py-1 text-[11px] capitalize ${filter === t ? "bg-action-primary/15 text-action-primary font-medium" : "text-text-muted hover:bg-bg-elevated"}`}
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
