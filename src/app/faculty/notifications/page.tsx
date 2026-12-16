"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Bell } from "lucide-react";

interface NotificationRow {
  id: string;
  title: string;
  message?: string;
  body?: string;
  created_at: string;
  is_read?: boolean | null;
}

interface AnnouncementsResponse {
  items?: Array<{ id: string; title: string; body: string; created_at: string }>;
  data?: Array<{ id: string; title: string; body: string; created_at: string }>;
}

function FacultyNotificationsInner() {
  const { data: alertsData } = useApiResource<{ data: NotificationRow[] }>(
    "/api/notifications",
    { enabled: true }
  );
  const { data: annData } = useApiResource<AnnouncementsResponse>(
    "/api/announcements/active",
    { enabled: true }
  );

  const alerts = alertsData?.data ?? [];
  const announcements = annData?.items ?? annData?.data ?? [];

  const merged = [
    ...alerts.map((a) => ({
      id: a.id, kind: "alert" as const, title: a.title,
      body: a.message ?? a.body ?? "", createdAt: a.created_at,
    })),
    ...announcements.map((a) => ({
      id: a.id, kind: "announcement" as const, title: a.title,
      body: a.body, createdAt: a.created_at,
    })),
  ].sort((x, y) => y.createdAt.localeCompare(x.createdAt));

  return (
    <WidgetBoundary title="Notifications">
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6 min-w-0">
        <ContextSituationBar
          roleLabel="Faculty"
          purpose="All alerts and announcements addressed to you."
          why="New announcements and system alerts appear here as soon as they are published."
          contextLabel="Notifications"
          statusSummary={`${merged.length} item${merged.length === 1 ? "" : "s"}`}
          severity="info"
        />
        {merged.length === 0 ? (
          <div className="surface-card p-6 text-center text-sm text-text-muted">
            <Bell className="w-6 h-6 mx-auto mb-2 text-text-muted" />
            No notifications yet.
          </div>
        ) : (
          <div className="space-y-2">
            {merged.map((n) => (
              <div key={`${n.kind}-${n.id}`} className="surface-card p-3">
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                    n.kind === "announcement" ? "bg-blue-500/15 text-blue-500" : "bg-amber-500/15 text-amber-500"
                  }`}>
                    {n.kind}
                  </span>
                  <span className="text-xs text-text-muted">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className="mt-1 font-medium text-text-primary">{n.title}</div>
                <p className="text-xs text-text-secondary mt-0.5 whitespace-pre-wrap">{n.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </WidgetBoundary>
  );
}

export default function FacultyNotificationsPage() {
  return (
    <AuthGuard allowedRoles={["faculty"]}>
      <Suspense fallback={<PageLoading />}>
        <FacultyNotificationsInner />
      </Suspense>
    </AuthGuard>
  );
}
