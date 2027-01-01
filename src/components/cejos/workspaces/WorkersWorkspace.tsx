"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Terminal, XCircle } from "lucide-react";
import { cejosAdapter } from "@/lib/cejos/api";
import type { Worker, WorkerState } from "@/lib/cejos/contracts";
import { CejosSpinner, ErrorNotice, MockNotice } from "@/components/cejos/common/Feedback";

const workerStateBadge: Record<WorkerState, string> = {
  running: "bg-emerald/10 text-emerald",
  completed: "bg-teal/10 text-teal",
  failed: "bg-rose/10 text-rose",
  cancelled: "bg-surface-2 text-muted",
  queued: "bg-amber/10 text-amber",
  created: "bg-surface-2 text-muted",
  timed_out: "bg-amber/10 text-amber",
};

const workerTypeColor: Record<Worker["workerType"], string> = {
  research: "bg-blue/15 text-blue",
  code: "bg-violet/15 text-violet",
  qa: "bg-emerald/15 text-emerald",
  infrastructure: "bg-amber/15 text-amber",
};

export default function WorkersWorkspace() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [heartbeats, setHeartbeats] = useState<{
    summary?: { total?: number; online?: number; degraded?: number; offline?: number };
    rows?: unknown[];
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [workersRes, hbRes] = await Promise.allSettled([
        cejosAdapter.listWorkers(),
        fetch("/api/cejos/heartbeats", { credentials: "include" }).then((r) =>
          r.json()
        ),
      ]);

      if (workersRes.status === "fulfilled") {
        setWorkers(workersRes.value);
      }

      if (hbRes.status === "fulfilled" && hbRes.value?.rows) {
        setHeartbeats(hbRes.value);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex-1 overflow-y-auto p-5">
      {cejosAdapter.mode === "mock" && (
        <MockNotice>Worker environments from the mock runtime fixture.</MockNotice>
      )}

      <div className="mb-5">
        <h1 className="text-xl font-bold text-foreground">Workers</h1>
        <p className="text-xs text-muted mt-0.5">
          {workers.length} worker environments ·{" "}
          {workers.filter((w) => w.state === "running").length} running ·{" "}
          {workers.filter((w) => w.state === "failed").length} failed
        </p>
      </div>

      {loading ? (
        <CejosSpinner label="Loading workers…" />
      ) : error ? (
        <ErrorNotice error={error} onRetry={() => void load()} />
      ) : workers.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
          No worker environments reported.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {workers.map((w) => (
            <div
              key={w.id}
              className="rounded-xl border border-border bg-surface p-4 hover:bg-surface-2 transition-colors"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex size-8 items-center justify-center rounded-lg ${workerTypeColor[w.workerType]}`}
                  >
                    <Terminal className="size-3.5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">{w.id}</h3>
                    <p className="text-[10px] text-muted">{w.workerType} worker</p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${workerStateBadge[w.state]}`}
                >
                  {w.state}
                </span>
              </div>

              <div className="space-y-2 text-[11px] text-muted">
                <div className="flex justify-between">
                  <span>Mission</span>
                  <Link
                    href={`/sysadmin/cejos/missions/${encodeURIComponent(w.missionId)}`}
                    className="font-mono text-teal hover:underline"
                  >
                    {w.missionId}
                  </Link>
                </div>
                <div className="flex justify-between">
                  <span>Task</span>
                  <span className="font-mono text-foreground/70">{w.taskId}</span>
                </div>
                <div className="flex justify-between">
                  <span>CPU</span>
                  <span className="font-mono text-foreground/70">
                    {w.observedUsage?.cpuPercent ?? "—"}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Memory</span>
                  <span className="font-mono text-foreground/70">
                    {w.observedUsage?.memoryBytes
                      ? `${(w.observedUsage.memoryBytes / 1024 / 1024 / 1024).toFixed(1)} GB`
                      : "—"}
                  </span>
                </div>
                {w.exitCode !== undefined && (
                  <div className="flex justify-between">
                    <span>Exit code</span>
                    <span
                      className={`font-mono ${w.exitCode === 0 ? "text-emerald" : "text-rose"}`}
                    >
                      {w.exitCode}
                    </span>
                  </div>
                )}
              </div>

              {w.state === "failed" && (
                <div className="mt-3 rounded-lg bg-rose/10 border border-rose/20 p-2.5">
                  <div className="flex items-center gap-1.5 mb-1">
                    <XCircle className="size-3 text-rose" />
                    <span className="text-[10px] font-medium text-rose">Failed</span>
                  </div>
                  <p className="text-[10px] text-rose/70">
                    Exit code {w.exitCode ?? "unknown"}. Raw worker logs are not
                    exposed by this console yet.
                  </p>
                </div>
              )}

              <div className="mt-3 flex items-center justify-between pt-2 border-t border-border">
                <span className="text-[10px] text-muted">
                  {w.startedAt
                    ? new Date(w.startedAt).toLocaleTimeString("en", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "—"}
                </span>
                <Link
                  href={`/sysadmin/cejos/missions/${encodeURIComponent(w.missionId)}`}
                  className="text-[10px] text-teal hover:underline"
                >
                  View mission →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Worker heartbeats */}
      <div className="mt-8">
        <p className="text-[10px] text-muted uppercase tracking-wider mb-3">
          Terminal Heartbeats
        </p>
        {heartbeats ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2 mb-2">
                <Terminal className="size-3.5 text-blue" />
                <span className="text-xs font-semibold text-foreground">
                  Total
                </span>
              </div>
              <p className="text-lg font-bold text-foreground font-mono">
                {String(heartbeats.summary?.total ?? "—")}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2 mb-2">
                <Terminal className="size-3.5 text-emerald" />
                <span className="text-xs font-semibold text-foreground">
                  Online
                </span>
              </div>
              <p className="text-lg font-bold text-foreground font-mono">
                {String(heartbeats.summary?.online ?? "—")}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2 mb-2">
                <Terminal className="size-3.5 text-amber" />
                <span className="text-xs font-semibold text-foreground">
                  Degraded
                </span>
              </div>
              <p className="text-lg font-bold text-foreground font-mono">
                {String(heartbeats.summary?.degraded ?? "—")}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2 mb-2">
                <Terminal className="size-3.5 text-rose" />
                <span className="text-xs font-semibold text-foreground">
                  Offline
                </span>
              </div>
              <p className="text-lg font-bold text-foreground font-mono">
                {String(heartbeats.summary?.offline ?? "—")}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">
              /api/cejos/heartbeats not reachable
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
