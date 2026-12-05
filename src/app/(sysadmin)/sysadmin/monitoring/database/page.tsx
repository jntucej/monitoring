"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useEffect, useState } from "react";
import { Database, Loader2, AlertTriangle } from "lucide-react";
import { MonitoringSubPage } from "../_frame";

type DbHealth = {
  status: string;
  latencyMs: number | null;
  databaseSize: string | null;
  connections: { total: number; active: number } | null;
  longestQuery: string | null;
  cacheHitRatio: number | null;
};

type RedisInfo = {
  reachable: boolean;
  source: string;
  latency_ms: number | null;
  memory: string | null;
  clients: number | null;
  keyspace: number | null;
  error?: string;
};

export default function MonitoringDatabasePage() {
  const [db, setDb] = useState<DbHealth | null>(null);
  const [redis, setRedis] = useState<RedisInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("/api/sysadmin/database-health", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => j?.data ?? null)
        .catch(() => null),
      fetch("/api/sysadmin/redis", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => j?.data ?? null)
        .catch(() => null),
    ]).then(([d, r]) => {
      if (!alive) return;
      setDb(d);
      setRedis(r);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center text-sm text-text-muted">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
        </div>
      }
    >
      <MonitoringSubPage
        title="Database & Cache"
        subtitle="Live PostgreSQL and Redis health — latency, connections, size, and cache ratio."
        contextLabel="Database"
      >
        {loading ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-text-muted">
            Loading database &amp; cache health…
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* PostgreSQL */}
            <div className="rounded-xl border border-border bg-bg-surface p-5">
              <div className="mb-3 flex items-center gap-2">
                <Database className="size-4 text-action-success" />
                <span className="text-sm font-bold">PostgreSQL</span>
                <span
                  className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    db?.status === "healthy"
                      ? "bg-emerald-500/10 text-emerald-600"
                      : "bg-rose-500/10 text-rose-600"
                  }`}
                >
                  {String(db?.status ?? "unknown").toUpperCase()}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                <Row k="Latency" v={db?.latencyMs != null ? `${db.latencyMs} ms` : "—"} />
                <Row k="Size" v={db?.databaseSize ?? "—"} />
                <Row
                  k="Connections"
                  v={
                    db?.connections
                      ? `${db.connections.active} / ${db.connections.total}`
                      : "—"
                  }
                />
                <Row k="Longest Query" v={db?.longestQuery ?? "none"} />
                <Row
                  k="Cache Hit Ratio"
                  v={
                    db?.cacheHitRatio != null ? `${(db.cacheHitRatio * 100).toFixed(1)}%` : "—"
                  }
                />
              </div>
            </div>

            {/* Redis */}
            <div className="rounded-xl border border-border bg-bg-surface p-5">
              <div className="mb-3 flex items-center gap-2">
                <Database className="size-4 text-action-primary" />
                <span className="text-sm font-bold">Redis</span>
                <span
                  className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    redis?.reachable
                      ? "bg-emerald-500/10 text-emerald-600"
                      : "bg-rose-500/10 text-rose-600"
                  }`}
                >
                  {!redis?.reachable && <AlertTriangle className="h-3 w-3" />}
                  {redis?.reachable ? "REACHABLE" : "UNREACHABLE"}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                <Row k="Source" v={redis?.source ?? "—"} />
                <Row k="Latency" v={redis?.latency_ms != null ? `${redis.latency_ms} ms` : "—"} />
                <Row k="Memory" v={redis?.memory ?? "—"} />
                <Row k="Clients" v={redis?.clients != null ? String(redis.clients) : "—"} />
                <Row k="Keyspace" v={redis?.keyspace != null ? String(redis.keyspace) : "—"} />
                {redis?.error && (
                  <div className="mt-2 flex items-start gap-1.5 text-[11px] text-rose-500">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    {redis.error}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </MonitoringSubPage>
    </Suspense>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/40 py-1.5 last:border-0">
      <span className="text-text-muted">{k}</span>
      <span className="font-medium tabular-nums text-text-primary">{v}</span>      <DrillDownNav links={ [
  { href: "/sysadmin", label: "Home" },
  { href: "/sysadmin/center", label: "Center" },
  { href: "/sysadmin/infrastructure", label: "Infrastructure" },
  { href: "/sysadmin/security", label: "Security" },
  { href: "/sysadmin/gates", label: "Gates" },
  { href: "/sysadmin/settings", label: "Settings" },
] } />

    </div>
  );
}
