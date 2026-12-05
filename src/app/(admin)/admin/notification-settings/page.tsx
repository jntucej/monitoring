"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useMemo } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";

import { PageLoading } from "@/components/shared/LoadingStates";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import {
  Bell,
  MessageSquare,
  Mail,
  Smartphone,
  Inbox,
  Lock,
  Gauge,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
/* ── response shape (mirrors /api/admin/notification-settings) ────────────── */

interface ChannelStat {
  channel: string;
  notifications: number;
}

interface QueueDepth {
  queue: string;
  depth: number;
}

interface NotificationSettingsData {
  channels: ChannelStat[];
  queue_depth: QueueDepth[];
  preferences_configured_users: number;
  top_types: { type: string; count: number }[];
  note?: string;
}

const CHANNEL_ICONS: Record<string, React.ReactNode> = {
  in_app: <Inbox className="w-3.5 h-3.5" />,
  push: <Smartphone className="w-3.5 h-3.5" />,
  sms: <MessageSquare className="w-3.5 h-3.5" />,
  email: <Mail className="w-3.5 h-3.5" />,
};

function AdminNotificationSettingsInner() {
  const res = useApiResource<{ success: boolean; data: NotificationSettingsData }>("/api/admin/notification-settings", { ttlMs: 30_000 });

  usePolling(
    () => {
      clearCache("/api/admin/notification-settings");
      return res.refresh();
    },
    { intervalMs: 60_000 }
  );

  const d = res.data?.data;
  const loading = res.loading && !d;

  const totalQueued = useMemo(
    () => (d?.queue_depth ?? []).reduce((sum, q) => sum + (q.depth || 0), 0),
    [d]
  );

  const configuredPct = useMemo(() => {
    if (!d || d.preferences_configured_users === 0) return null;
    return d.preferences_configured_users;
  }, [d]);

  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor notification settings for campus operations."
        why="Settings applied here override individual user preferences unless a user re-enables a channel personally."
        contextLabel="Notification Settings"
        statusSummary="Review current notification settings state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <WidgetBoundary title="Queue Depth">
          <div className="surface-card bg-bg-elevated p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
              <Gauge className="w-3.5 h-3.5 text-action-success" /> Total Queued
            </div>
            <div className="mt-1.5 text-xl font-black text-white tabular-nums">
              {loading ? <span className="inline-block w-10 h-5 rounded bg-bg-elevated animate-pulse" /> : totalQueued}
            </div>
            <p className="mt-0.5 text-xs text-text-muted">Push + SMS + email delivery queues</p>
          </div>
        </WidgetBoundary>

        <WidgetBoundary title="Preferences">
          <div className="surface-card bg-bg-elevated p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
              <Bell className="w-3.5 h-3.5 text-action-primary" /> Preferences Configured
            </div>
            <div className="mt-1.5 text-xl font-black text-white tabular-nums">
              {loading ? <span className="inline-block w-10 h-5 rounded bg-bg-elevated animate-pulse" /> : (configuredPct ?? 0)}
            </div>
            <p className="mt-0.5 text-xs text-text-muted">Users with per-channel settings</p>
          </div>
        </WidgetBoundary>

        <WidgetBoundary title="Channels">
          <div className="surface-card bg-bg-elevated p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
              <Inbox className="w-3.5 h-3.5 text-action-warning" /> Active Channels
            </div>
            <div className="mt-1.5 text-xl font-black text-white tabular-nums">
              {loading ? <span className="inline-block w-10 h-5 rounded bg-bg-elevated animate-pulse" /> : (d?.channels?.length ?? 0)}
            </div>
            <p className="mt-0.5 text-xs text-text-muted">Delivery channels in use</p>
          </div>
        </WidgetBoundary>
      </div>

      {/* Channel + queue table */}
      <WidgetBoundary title="Channel & Queue Status">
        <div className="rounded-2xl border border-border bg-bg-elevated overflow-hidden">
          {loading ? (
            <div className="p-4 space-y-2">
              <div className="h-4 w-40 rounded bg-bg-elevated animate-pulse" />
              <div className="h-4 w-52 rounded bg-bg-elevated animate-pulse" />
            </div>
          ) : res.error ? (
            <div className="p-6 text-sm text-action-danger">{res.error}</div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2">
              {/* Channels */}
              <div className="p-4 lg:border-r lg:border-border">
                <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
                  <Bell className="w-4 h-4 text-action-success" /> Channel volume
                </h2>
                {(d?.channels?.length ?? 0) === 0 ? (
                  <p className="text-xs text-text-muted">No notification channel activity recorded yet.</p>
                ) : (
                  <div className="divide-y divide-slate-800/60">
                    {d!.channels.map((c) => (
                      <div key={c.channel} className="flex items-center justify-between py-2.5">
                        <span className="flex items-center gap-2 text-xs font-medium text-text-secondary capitalize">
                          {CHANNEL_ICONS[c.channel] || <Inbox className="w-3.5 h-3.5 text-text-muted" />}
                          {c.channel.replace(/_/g, " ")}
                        </span>
                        <span className="text-xs tabular-nums text-text-muted">{c.notifications.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Queues */}
              <div className="p-4">
                <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
                  <Gauge className="w-4 h-4 text-action-success" /> Delivery queue depth
                </h2>
                {(d?.queue_depth?.length ?? 0) === 0 ? (
                  <p className="text-xs text-text-muted">No delivery queues configured.</p>
                ) : (
                  <div className="divide-y divide-slate-800/60">
                    {d!.queue_depth.map((q) => (
                      <div key={q.queue} className="flex items-center justify-between py-2.5">
                        <span className="text-xs font-medium text-text-secondary capitalize">
                          {q.queue.replace(/_/g, " ")} queue
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                            q.depth > 0 ? "bg-amber-500/15 text-action-warning" : "bg-bg-elevated text-text-muted"
                          }`}
                        >
                          {q.depth}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Top notification types */}
          {(d?.top_types?.length ?? 0) > 0 && (
            <div className="surface-card p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted mb-2">
                Most-sent notification types
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {d!.top_types.map((t) => (
                  <span
                    key={t.type}
                    className="surface-card inline-flex items-center gap-1.5 bg-bg-elevated px-2 py-1 text-xs text-text-secondary"
                  >
                    {t.type.replace(/_/g, " ")}
                    <span className="tabular-nums text-action-success">{t.count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </WidgetBoundary>

      {/* Read-only notice + CTA */}
      <div className="surface-card bg-amber-500/[0.06] p-4 flex items-start gap-3">
        <Lock className="w-4 h-4 text-action-warning shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-action-warning">Read-only view</p>
          <p className="mt-1 text-xs text-text-muted">
            Channel enablement, quiet-hours and template configuration are managed by the platform team.
            For per-user channel preferences, users can self-serve via{" "}
            <Link href="/admin/announcements" className="text-action-success hover:underline">
              Announcements
            </Link>{" "}
            and their personal profile.
          </p>
        </div>
      </div>
      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}

export default function AdminNotificationSettingsPage() {
  return (
    
      <Suspense fallback={<PageLoading />}>
        <AdminNotificationSettingsInner />
      </Suspense>
    
    

  );
}
