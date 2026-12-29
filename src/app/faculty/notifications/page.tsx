"use client";

import Link from "next/link";
import { Suspense } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Badge } from "@/components/ui/badge";
import { Bell, ChevronRight } from "lucide-react";
import {
  FacultyCard,
  FacultyInlineLoading,
  FACULTY_PAGE_CLASS,
} from "@/components/faculty/shared/FacultyUI";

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
  const {
    data: alertsData,
    loading: alertsLoading,
    error: alertsError,
  } = useApiResource<{ data: NotificationRow[] }>("/api/notifications", {
    enabled: true,
  });
  const {
    data: annData,
    loading: annLoading,
    error: annError,
  } = useApiResource<AnnouncementsResponse>("/api/announcements/active", {
    enabled: true,
  });

  const alerts = alertsData?.data ?? [];
  const announcements = annData?.items ?? annData?.data ?? [];

  const merged = [
    ...alerts.map((a) => ({
      id: a.id,
      kind: "alert" as const,
      title: a.title,
      body: a.message ?? a.body ?? "",
      createdAt: a.created_at,
    })),
    ...announcements.map((a) => ({
      id: a.id,
      kind: "announcement" as const,
      title: a.title,
      body: a.body,
      createdAt: a.created_at,
    })),
  ].sort((x, y) => y.createdAt.localeCompare(x.createdAt));

  const loading = (alertsLoading && alertsData == null) || (annLoading && annData == null);
  const error = alertsError ?? annError;

  return (
    <WidgetBoundary title="Notifications">
      <div className={`${FACULTY_PAGE_CLASS} max-w-4xl`}>
        <ContextSituationBar
          roleLabel="Faculty"
          purpose="All alerts and announcements addressed to you."
          why="New announcements and system alerts appear here as soon as they are published."
          contextLabel="Notifications"
          statusSummary={`${merged.length} item${merged.length === 1 ? "" : "s"}`}
          severity="info"
        />

        {loading ? (
          <FacultyInlineLoading label="Loading notifications…" />
        ) : error && merged.length === 0 ? (
          <FacultyCard>
            <p className="py-6 text-center text-sm text-action-danger" role="alert">
              Notifications are unavailable right now ({error}).
            </p>
          </FacultyCard>
        ) : merged.length === 0 ? (
          <FacultyCard>
            <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-text-muted">
              <Bell className="size-6 text-text-muted" aria-hidden="true" />
              No notifications yet.
            </div>
          </FacultyCard>
        ) : (
          <ul className="space-y-2">
            {merged.map((n) => (
              <li key={`${n.kind}-${n.id}`}>
                <Link
                  href={`/faculty/notifications/${encodeURIComponent(n.id)}`}
                  className="block"
                >
                  <div className="surface-card min-w-0 bg-bg-surface p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={n.kind === "announcement" ? "entry" : "dayout"}
                        dot={false}
                        className="text-[10px] uppercase"
                      >
                        {n.kind}
                      </Badge>
                      <span className="text-xs text-text-muted">
                        {new Date(n.createdAt).toLocaleString()}
                      </span>
                      <ChevronRight className="size-3.5 text-text-muted ml-auto" />
                    </div>
                    <div className="mt-1.5 break-words text-sm font-semibold text-text-primary">
                      {n.title}
                    </div>
                    {n.body && (
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-text-secondary">
                        {n.body}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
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
