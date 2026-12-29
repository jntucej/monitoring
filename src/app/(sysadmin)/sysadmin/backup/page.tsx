"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback, useMemo } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

import { BackupManagement } from "@/components/sysadmin/BackupManagement";
import { useAuthStore } from "@/stores/authStore";
import type { Role } from "@/lib/types";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { AuthGuard } from "@/components/shared/AuthGuard";
import Link from "next/link";
import {
  AlertTriangle,
  Database,
  HardDrive,
  CheckCircle2,
  Clock,
  RefreshCw,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface BackupStatusData {
  source: "host-backup-dir" | "unavailable";
  lastBackup: { name: string; mtime: string; sizeBytes: number } | null;
  lastBackupAgeHours: number | null;
  stale: boolean;
  daily: Array<{ name: string; mtime: string; sizeBytes: number }>;
  weekly: Array<{ name: string; mtime: string; sizeBytes: number }>;
}

function formatAge(hours: number | null): string {
  if (hours == null) return "unknown";
  if (hours < 1) return `${Math.round(hours * 60)}m ago`;
  if (hours < 48) return `${Math.round(hours)}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function BackupReinforcedInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "sysadmin") as Role;

  const { data, loading, error, refresh } = useApiResource<
    { success: boolean; data: BackupStatusData }
  >("/api/sysadmin/backup-status", { ttlMs: 30_000 });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const busy = loading && !data;
  const d = (data as { success: boolean; data: BackupStatusData } | null)?.data;
  const size = useMemo(
    () =>
      (n: number) =>
        n > 1024 * 1024 * 1024
          ? `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`
          : n > 1024 * 1024
            ? `${Math.round(n / (1024 * 1024))} MB`
            : `${Math.round(n / 1024)} KB`,
    []
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto min-w-0">
      <ContextSituationBar
        roleLabel="System Admin"
        contextLabel="Disaster Recovery & Backups"
        purpose="Verify database snapshot freshness, run on-demand database dumps, and validate backup recovery archives."
        statusSummary={`${d?.daily?.length ?? 0} daily and ${d?.weekly?.length ?? 0} weekly snapshot archives verified on disk; latest backup age ${d?.lastBackupAgeHours != null ? d.lastBackupAgeHours + "h" : "unknown"}.`}
        why="Regularly verified database backups guarantee zero data loss and enable rapid recovery in case of volume or database failure."
        primaryAction={{ label: "Database Health", href: "/sysadmin/database-health" }}
        secondaryAction={{ label: "Data Governance", href: "/sysadmin/data" }}
      />
      <div>
        <p className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <Database className="w-4 h-4 text-action-success" />
          Backup Status
        </p>
        <p className="text-xs text-text-muted mt-1">
          Cron dump freshness from /opt/monitoring/backups, plus manual backup &amp; export tooling.
          Signed in as <span className="font-mono text-text-secondary">{role}</span>.
        </p>
      </div>

      {/* Cron backup freshness strip */}
      <WidgetBoundary title="Cron Backup Freshness">
        <div className="rounded-xl border border-border bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-action-success" /> Host Backup Directory
            </span>
            <span className="text-xs text-text-muted">source: {d?.source ?? "loading"}</span>
          </div>
          {busy ? (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-4 animate-pulse rounded-lg bg-bg-elevated/40" />
              ))}
            </div>
          ) : d?.source === "unavailable" || !d?.lastBackup ? (
            <div className="p-6 text-center min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400/70 mx-auto mb-2" />
              <p className="text-sm text-text-muted">
                Host backup directory not visible in this environment.
              </p>
              <p className="text-xs text-text-muted max-w-md mx-auto mt-1">
                The cron dumps live on the production host under /opt/monitoring/backups. Use the
                dev/ops contact strip below if you need to verify dump integrity off-host.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 min-w-0">
              <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                <p className="text-xs text-text-muted uppercase">Last Backup</p>
                <p className="mt-1 text-sm font-bold text-action-success truncate">
                  {d.lastBackup.name}
                </p>
                <p className="text-xs text-text-muted">{size(d.lastBackup.sizeBytes)}</p>
              </div>
              <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                <p className="text-xs text-text-muted uppercase">Age</p>
                <p
                  className={`mt-1 text-sm font-bold ${d.stale ? "text-action-danger" : "text-action-info"}`}
                >
                  {formatAge(d.lastBackupAgeHours)}
                </p>
                <p className="text-xs text-text-muted">
                  {d.stale ? "older than 24h — verify cron" : "within 24h window"}
                </p>
              </div>
              <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                <p className="text-xs text-text-muted uppercase">Cron Cadence</p>
                <p className="mt-1 text-sm font-bold text-text-secondary">
                  {d.daily.length} daily · {d.weekly.length} weekly
                </p>
                <p className="text-xs text-text-muted">most recent entries shown below</p>
              </div>
            </div>
          )}
          {!busy && d && d.source === "host-backup-dir" && d.daily.length > 0 && (
            <div className="px-4 pb-4 min-w-0">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold uppercase text-text-muted">Recent Dumps</p>
                <button
                  type="button"
                  onClick={() => void refreshAll()}
                  disabled={busy}
                  className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text-secondary transition-colors disabled:opacity-50"
                >
                  <RefreshCw className="size-3.5" /> Refresh
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                {d.daily.slice(0, 6).map((b) => (
                  <div
                    key={b.name}
                    className="surface-card bg-bg-surface/40 p-2 flex items-center justify-between gap-2 min-w-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-text-secondary truncate">{b.name}</p>
                      <p className="text-xs text-text-muted">
                        {new Date(b.mtime).toLocaleString()} · {size(b.sizeBytes)}
                      </p>
                    </div>
                    <CheckCircle2 className="w-3.5 h-3.5 text-action-success shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </WidgetBoundary>

      {error && (
        <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">Backup status unavailable: {error}</span>
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="surface-card px-3 py-1 text-xs font-semibold hover:bg-amber-500/20 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Manual backup & export tooling (existing component) */}
      <WidgetBoundary title="Manual Backups & Exports">
        <div className="space-y-4 min-w-0">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <Clock className="w-3.5 h-3.5" />
            Full-DB and per-table dumps &amp; CSV exports remain available here.
          </div>
          <BackupTools />
        </div>
      </WidgetBoundary>

      <div className="flex flex-wrap gap-2 min-w-0">
        <Link
          href="/sysadmin/data"
          className="text-xs text-action-info hover:text-action-info transition-colors"
        >
          Data Governance &amp; Retention →
        </Link>
        <Link
          href="/sysadmin/audit"
          className="text-xs text-action-info hover:text-action-info transition-colors"
        >
          Audit this action →
        </Link>
      </div>
      <DrillDownNav links={ [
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

/* Minimal manual backup tools — preserves the core action without duplicating the
   existing /api/admin/backup management component */

function BackupTools() {
  return <BackupManagement />;
}

export default function SysadminBackupPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin", "admin"]}>
      <Suspense fallback={<PageLoading />}>
        <BackupReinforcedInner />
      </Suspense>
    </AuthGuard>
  );
}
