"use client";

/**
 * LiveWorkbenchView — full-page version of the former bottom-dock "Live
 * Workbench" (Loki Logs / Outbox Stream / Catalog Diff).
 *
 * The old BottomLiveDock was a fixed bottom strip shared across the shell.
 * Per the single-dashboard rule, its three features are now a proper
 * first-class Mission Control view at /sysadmin?view=live-workbench, rendered
 * full-width with the same dark mission-console styling as the other views.
 *
 * Zero-hardcoded: all data derives from live endpoints (loki-logs 5s poll,
 * sysadmin/state 5s poll, config/catalog 10s poll).
 */
import { useEffect, useRef, useState } from "react";
import { Terminal, Bot, Database } from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import { Skeleton } from "@/components/ui/skeleton";

interface LokiLogEntry {
  ts: string;
  container: string;
  level: string;
  line: string;
}
interface LokiLogsData {
  source: string;
  lokiReachable: boolean;
  entries: LokiLogEntry[];
}
interface OutboxShape {
  outbox: { pending: number; sent: number; deadLetter: number; total: number };
  dlq: Array<{
    id: string;
    eventType: string;
    attempts: number;
    lastError: string | null;
    payload: string | null;
    createdAt: string;
  }>;
}

type Tab = "loki" | "outbox" | "catalog";

export function LiveWorkbenchView() {
  const [tab, setTab] = useState<Tab>("loki");
  const scrollRef = useRef<HTMLDivElement>(null);

  const loki = useApiResource<LokiLogsData>("/api/sysadmin/loki-logs?limit=40", { ttlMs: 5_000 });
  const liveOutbox = useApiResource<OutboxShape>("/api/sysadmin/state", { ttlMs: 5_000 });
  const catalog = useApiResource<Record<string, unknown>>("/api/config/catalog", { ttlMs: 10_000 });

  // Auto-scroll loki pane to top on new entries.
  useEffect(() => {
    if (tab === "loki" && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [loki.data?.entries?.length, tab]);

  const TABS: Array<{ id: Tab; label: string; icon: typeof Terminal }> = [
    { id: "loki", label: "Loki Logs", icon: Terminal },
    { id: "outbox", label: "Outbox Stream", icon: Bot },
    { id: "catalog", label: "Catalog Diff", icon: Database },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-base sm:text-xl font-bold tracking-tight text-text-primary">Live Workbench</h1>
        <p className="text-xs text-text-muted mt-0.5">
          Live Loki log stream, domain outbox / DLQ state, and config catalog diff.
        </p>
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-bg-elevated border border-border">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              tab === id
                ? "bg-action-accent/15 text-action-accent"
                : "text-text-muted hover:text-text-secondary"
            }`}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Pane */}
      <div ref={scrollRef} className="max-h-[60vh] overflow-y-auto surface-card p-3">
        {tab === "loki" && <LokiPane loki={loki.data} loading={loki.loading} />}
        {tab === "outbox" && <OutboxPane data={liveOutbox.data} loading={liveOutbox.loading} />}
        {tab === "catalog" && <CatalogPane catalog={catalog.data} loading={catalog.loading} />}
      </div>
    </div>
  );
}

function LokiPane({ loki, loading }: { loki: LokiLogsData | null; loading: boolean }) {
  if (loading && !loki) return <Skeleton className="h-32 w-full" />;
  if (!loki)
    return (
      <div className="text-xs text-text-muted">
        Loki unreachable — showing DB fallback.
      </div>
    );
  return (
    <div className="space-y-0.5 font-mono text-[11px]">
      <div className="flex items-center gap-2 text-text-muted mb-2">
        <span className={loki.lokiReachable ? "text-action-success" : "text-warning"}>
          ● {loki.source}
        </span>
        {!loki.lokiReachable && <span className="text-warning">(DB fallback)</span>}
      </div>
      {(loki.entries ?? []).map((e, i) => (
        <div key={i} className="flex gap-2">
          <span className="text-text-muted shrink-0">{e.ts}</span>
          <span
            className={`shrink-0 ${
              e.level === "error"
                ? "text-danger"
                : e.level === "warn"
                  ? "text-warning"
                  : "text-text-secondary"
            }`}
          >
            [{e.container}]
          </span>
          <span className="text-text-secondary break-all">{e.line}</span>
        </div>
      ))}
    </div>
  );
}

function OutboxPane({ data, loading }: { data: OutboxShape | null; loading: boolean }) {
  if (loading && !data) return <Skeleton className="h-32 w-full" />;
  if (!data)
    return <div className="text-xs text-text-muted">Outbox state unavailable.</div>;

  const { outbox, dlq } = data;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 text-xs text-text-muted">
        <span>
          <span className="text-text-primary font-semibold">{outbox.pending}</span> pending
        </span>
        <span>
          <span className="text-text-primary font-semibold">{outbox.sent}</span> sent
        </span>
        <span>
          <span
            className={outbox.deadLetter > 0 ? "text-danger font-semibold" : "text-text-primary font-semibold"}
          >
            {outbox.deadLetter}
          </span>{" "}
          DEAD_LETTER
        </span>
      </div>
      {dlq.length > 0 ? (
        <div className="space-y-1">
          {dlq.map((d) => (
            <div key={d.id} className="flex items-center justify-between text-[11px]">
              <div className="min-w-0 flex-1">
                <span className="text-text-primary font-mono">{d.eventType}</span>
                <span className="ml-2 text-text-muted">attempts {d.attempts}</span>
                {d.lastError && <span className="ml-2 text-danger">{d.lastError.slice(0, 80)}</span>}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-text-muted">No DEAD_LETTER events — outbox is clean.</p>
      )}
    </div>
  );
}

function CatalogPane({ catalog, loading }: { catalog: Record<string, unknown> | null; loading: boolean }) {
  if (loading && !catalog) return <Skeleton className="h-32 w-full" />;
  if (!catalog)
    return <div className="text-xs text-text-muted">Catalog unavailable.</div>;

  const keyCount: Record<string, number> = {};
  Object.keys(catalog).forEach((k) => {
    const v = catalog[k];
    if (Array.isArray(v)) keyCount[k] = v.length;
  });

  return (
    <div className="space-y-3">
      <p className="text-[10px] text-text-muted">
        {Object.keys(catalog).length} sections · {new Date().toLocaleTimeString()}
      </p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3 lg:grid-cols-4">
        {Object.entries(keyCount).map(([k, n]) => (
          <div key={k} className="flex justify-between text-[11px]">
            <span className="text-text-secondary truncate">{k}</span>
            <span className="text-text-primary font-mono">{n}</span>
          </div>
        ))}
      </div>
      <details className="text-[10px] text-text-muted">
        <summary className="cursor-pointer hover:text-text-secondary">Raw JSON</summary>
        <pre className="mt-1 overflow-x-auto rounded bg-bg-elevated p-2 text-[10px] text-text-secondary">
          {JSON.stringify(catalog, null, 2)}
        </pre>
      </details>
    </div>
  );
}
