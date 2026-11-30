"use client";

/**
 * BottomLiveDock — Spec §4.3: Dockable Bottom Live Workbench.
 *
 * Three tabs docked to the bottom of the Sysadmin shell:
 *   1. Loki Logs      — live Loki/DB-fallback log stream (5s poll)
 *   2. Outbox Stream  — real-time domain_outbox status (5s poll)
 *   3. Catalog Diff   — live /api/config/catalog JSON with version + invalidation timestamp
 *
 * The dock is collapsible. LLM circuit-open is surfaced as a fallback indicator
 * on the Loki tab. Zero-hardcoded: all data derives from live endpoints.
 */
import { useEffect, useRef, useState } from "react";
import { Terminal, Bot, Database, X, ChevronUp, ChevronDown } from "lucide-react";
import type { SysadminState } from "@/app/api/sysadmin/state/route";
import { useApiResource } from "@/hooks/useApiResource";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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

type DockTab = "loki" | "outbox" | "catalog";

export function BottomLiveDock({
  state,
  onClose,
  onReplay,
}: {
  state: SysadminState;
  onClose: () => void;
  onReplay: () => void;
}) {
  const [tab, setTab] = useState<DockTab>("loki");
  const [collapsed, setCollapsed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Live outbox data — polls /api/sysadmin/state every 5s so the DLQ
  // stream reflects the real relay state, not the static prop snapshot.
  const { data: liveOutboxData } = useApiResource<{
    outbox: { pending: number; sent: number; deadLetter: number; total: number };
    dlq: Array<{ id: string; eventType: string; attempts: number; lastError: string | null; payload: string | null; createdAt: string }>;
  }>("/api/sysadmin/state", { ttlMs: 5_000 });

  // Live Loki log stream (5s poll) + catalog snapshot (10s poll).
  const loki = useApiResource<LokiLogsData>("/api/sysadmin/loki-logs?limit=40", { ttlMs: 5_000 });
  const catalog = useApiResource<Record<string, unknown>>("/api/config/catalog", { ttlMs: 10_000 });

  // Prefer live data when available; fall back to the static state prop.
  const outbox = liveOutboxData?.outbox ?? state.kernel.outbox;
  const outboxDlq = liveOutboxData?.dlq ?? state.outboxDlq;

  // Auto-scroll loki view on new entries
  useEffect(() => {
    if (tab === "loki" && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [loki.data?.entries?.length, tab]);

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-zinc-800 bg-zinc-950/95 backdrop-blur-sm">
      {/* Tab bar */}
      <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab("loki")}
            className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded ${
              tab === "loki" ? "bg-zinc-800 text-zinc-100" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <Terminal className="size-3" /> Loki
          </button>
          <button
            type="button"
            onClick={() => setTab("outbox")}
            className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded ${
              tab === "outbox" ? "bg-zinc-800 text-zinc-100" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <Bot className="size-3" /> Outbox
          </button>
          <button
            type="button"
            onClick={() => setTab("catalog")}
            className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded ${
              tab === "catalog" ? "bg-zinc-800 text-zinc-100" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <Database className="size-3" /> Catalog
          </button>
        </div>
        <div className="flex items-center gap-1">
          {state.llmCircuitOpen && (
            <Badge variant="error" className="text-[10px]">
              LLM circuit OPEN — KB fallback
            </Badge>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="text-zinc-500 hover:text-zinc-300"
            title={collapsed ? "Expand" : "Collapse"}
          >
            {collapsed ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
          <button type="button" onClick={onClose} className="text-zinc-500 hover:text-zinc-300">
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="max-h-48 overflow-y-auto px-3 py-2" ref={scrollRef}>
          {tab === "loki" && (
            <LokiPane loki={loki.data} lokiLoading={loki.loading} />
          )}
          {tab === "outbox" && (
            <OutboxPane outbox={outbox} dlq={outboxDlq} onReplay={onReplay} />
          )}
          {tab === "catalog" && (
            <CatalogPane catalog={catalog.data} catalogLoading={catalog.loading} />
          )}
        </div>
      )}
    </div>
  );
}

function LokiPane({ loki, lokiLoading }: { loki: LokiLogsData | null; lokiLoading: boolean }) {
  if (lokiLoading && !loki) return <div className="text-xs text-zinc-500">Loading Loki stream…</div>;
  if (!loki) return <div className="text-xs text-zinc-500">Loki unreachable — showing DB fallback</div>;

  return (
    <div className="space-y-0.5 font-mono text-[11px]">
      <div className="flex items-center gap-2 text-zinc-500">
        <span className={loki.lokiReachable ? "text-emerald-500" : "text-amber-500"}>
          ● {loki.source}
        </span>
        {!loki.lokiReachable && <span className="text-amber-500">(DB fallback)</span>}
      </div>
      {(loki.entries ?? []).map((e, i) => (
        <div key={i} className="flex gap-2">
          <span className="text-zinc-600 shrink-0">{e.ts}</span>
          <span className={`shrink-0 ${e.level === "error" ? "text-rose-400" : e.level === "warn" ? "text-amber-400" : "text-zinc-400"}`}>
            [{e.container}]
          </span>
          <span className="text-zinc-300 break-all">{e.line}</span>
        </div>
      ))}
    </div>
  );
}

function OutboxPane({
  outbox,
  dlq,
  onReplay,
}: {
  outbox: SysadminState["kernel"]["outbox"];
  dlq: SysadminState["outboxDlq"];
  onReplay: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 text-xs text-zinc-400">
        <span><span className="text-zinc-200 font-semibold">{outbox.pending}</span> pending</span>
        <span><span className="text-zinc-200 font-semibold">{outbox.sent}</span> sent</span>
        <span><span className={outbox.deadLetter > 0 ? "text-rose-400 font-semibold" : "text-zinc-200 font-semibold"}>{outbox.deadLetter}</span> DEAD_LETTER</span>
      </div>
      {dlq.length > 0 ? (
        <div className="space-y-1">
          {dlq.map((d) => (
            <div key={d.id} className="flex items-center justify-between text-[11px]">
              <div className="min-w-0 flex-1">
                <span className="text-zinc-200 font-mono">{d.eventType}</span>
                <span className="ml-2 text-zinc-500">attempts {d.attempts}</span>
                {d.lastError && <span className="ml-2 text-rose-400">{d.lastError.slice(0, 80)}</span>}
              </div>
              <Button variant="ghost" size="sm" className="h-5 text-[10px] px-1.5" onPress={() => { onReplay(); }}>
                Replay
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-zinc-500">No DEAD_LETTER events — outbox is clean.</p>
      )}
    </div>
  );
}

function CatalogPane({ catalog, catalogLoading }: { catalog: Record<string, unknown> | null; catalogLoading: boolean }) {
  if (catalogLoading && !catalog) return <div className="text-xs text-zinc-500">Loading catalog…</div>;
  if (!catalog) return <div className="text-xs text-zinc-500">Catalog unavailable.</div>;

  const keys = Object.keys(catalog);
  const keyCount: Record<string, number> = {};
  keys.forEach((k) => {
    const v = catalog[k];
    if (Array.isArray(v)) keyCount[k] = v.length;
  });

  return (
    <div className="space-y-2">
      <p className="text-[10px] text-zinc-500">
        {keys.length} sections · {new Date().toLocaleTimeString()}
      </p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3 lg:grid-cols-4">
        {Object.entries(keyCount).map(([k, n]) => (
          <div key={k} className="flex justify-between text-[11px]">
            <span className="text-zinc-400 truncate">{k}</span>
            <span className="text-zinc-200 font-mono">{n}</span>
          </div>
        ))}
      </div>
      <details className="text-[10px] text-zinc-500">
        <summary className="cursor-pointer hover:text-zinc-300">Raw JSON</summary>
        <pre className="mt-1 overflow-x-auto rounded bg-zinc-900 p-2 text-[10px] text-zinc-400">
          {JSON.stringify(catalog, null, 2)}
        </pre>
      </details>
    </div>
  );
}
