"use client";

import { useMemo, useState } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityEmptyState, IdentityErrorState } from "@/components/identity/identity-primitives";
import type { AuditEvent, AuditEventType } from "@/lib/identity/types";
import { History, Download, Filter, RotateCcw } from "lucide-react";

/**
 * Configuration / version history (addendum F).
 * Reads the append-only identity audit log and surfaces the config-relevant
 * events (provider_updated + the lifecycle events that mutate configuration:
 * role_changed, account_suspended, session_revoked). Supports export without
 * secrets (detail is already a server-sanitized summary — no secrets land in
 * audit records; verified against the audit repo).
 */
const CONFIG_TYPES: AuditEventType[] = ["provider_updated", "role_changed", "account_suspended", "session_revoked", "user_created", "user_updated"];

export default function IdentityConfigurationHistoryPage() {
  const [onlyConfig, setOnlyConfig] = useState(true);
  const events = useIdentityApi<AuditEvent[]>("/api/v1/identity/audit/events");

  const rows = useMemo(() => {
    const all = events.data ?? [];
    return (onlyConfig ? all.filter((e) => CONFIG_TYPES.includes(e.type)) : all).slice(0, 200);
  }, [events.data, onlyConfig]);

  const exportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      note: "Configuration history export. No secrets are included; credential fields are server-side only.",
      events: rows.map(({ id, type, actorId, targetId, detail, occurredAt }) => ({ id, type, actorId, targetId, detail, occurredAt })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `identity-config-history-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (events.error) return <IdentityErrorState message={events.error} onRetry={events.reload} />;

  return (
    <div>
      <IdentityPageHeader title="Configuration History" subtitle="Append-only record of identity configuration & lifecycle changes." />

      <div className="flex items-center justify-between gap-3 mb-4">
        <label className="flex items-center gap-2 text-xs text-text-muted">
          <input type="checkbox" checked={onlyConfig} onChange={(e) => setOnlyConfig(e.target.checked)} className="h-3.5 w-3.5 rounded border-border" />
          Only configuration-relevant events
        </label>
        <button onClick={exportJson} className="flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium hover:brightness-110">
          <Download className="w-3.5 h-3.5" /> Export (no secrets)
        </button>
      </div>

      {rows.length === 0 ? (
        <IdentityEmptyState title="No configuration events yet" hint="Provider and lifecycle changes will appear here as they occur." />
      ) : (
        <div className="rounded-xl border border-border bg-bg-elevated overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-bg-surface text-text-muted">
              <tr>
                <th className="text-left px-3 py-2 font-medium">Event</th>
                <th className="text-left px-3 py-2 font-medium">Actor</th>
                <th className="text-left px-3 py-2 font-medium">Target</th>
                <th className="text-left px-3 py-2 font-medium">When</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className="border-t border-border">
                  <td className="px-3 py-2"><span className="rounded bg-bg-surface px-1.5 py-0.5 font-mono text-[11px]">{e.type}</span></td>
                  <td className="px-3 py-2 font-mono text-text-muted">{e.actorId.slice(0, 8)}</td>
                  <td className="px-3 py-2 font-mono text-text-muted">{e.targetId.slice(0, 8)}</td>
                  <td className="px-3 py-2 text-text-muted">{new Date(e.occurredAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-text-muted">
        <Filter className="w-3 h-3" /> Source: /api/v1/identity/audit/events ·{" "}
        <button onClick={events.reload} className="flex items-center gap-1 hover:text-text-primary"><RotateCcw className="w-3 h-3" /> refresh</button>
      </p>
    </div>
  );
}
