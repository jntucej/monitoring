"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Bell } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import type { Role } from "@/lib/types";
import { AuthGuard } from "@/components/shared/AuthGuard";

interface NotificationDetail {
  id: string;
  recipient_id: string;
  recipient_type: string;
  type: string;
  title: string;
  message: string | null;
  body: string | null;
  kind: string | null;
  priority: string | null;
  audience: string | null;
  created_at: string;
  read_at: string | null;
  data: Record<string, unknown> | null;
  ticket_number: string | null;
}

function Detail({ id }: { id: string }) {
  const [row, setRow] = useState<NotificationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/notifications/${encodeURIComponent(id)}`, {
      headers: getAuthHeaders(),
    })
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!alive) return;
        if (r.ok && body?.success) setRow(body.data);
        else setError(body?.error?.message ?? `HTTP ${r.status}`);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Failed to load"));
    return () => { alive = false; };
  }, [id]);

  if (error) return (
    <WidgetBoundary>
      <p className="p-6 text-sm text-action-danger">Not found or unavailable: {error}</p>
    </WidgetBoundary>
  );
  if (!row) return <PageLoading />;

  const bodyText = String(row.body ?? row.message ?? "");
  const kindLabel = String(row.kind ?? row.type ?? "Notification");
  const priorityLabel = String(row.priority ?? "normal");
  const createdText = row.created_at ? new Date(String(row.created_at)).toLocaleString() : "—";
  const readText = row.read_at ? `Read ${new Date(String(row.read_at)).toLocaleString()}` : "Unread";

  return (
    <AuthGuard allowedRoles={["guardian", "parent"] as Role[]}>
      <div className="mx-auto w-full max-w-3xl p-3 sm:p-4">
        <Link
          href="/guardian/notifications"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-elevated"
        >
          <ArrowLeft className="size-3.5" /> Back to notifications
        </Link>

        <ContextSituationBar
          roleLabel="Guardian / Parent"
          purpose="Full details of this notification."
          contextLabel="Notification Detail"
          statusSummary={readText}
          severity={priorityLabel === "urgent" || priorityLabel === "high" ? "warn" : "info"}
          primaryAction={{ label: "Ward Status", href: "/guardian/child-status" }}
        />

        <WidgetBoundary title={row.title}>
          <div className="rounded-xl border border-border bg-bg-surface p-4">
            <div className="flex items-start gap-3">
              <Bell className="size-5 text-action-primary shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-base font-bold text-text-primary break-words">{row.title}</h2>
                <Badge variant="entry" dot={false} className="mt-1.5 text-[10px] uppercase">
                  {kindLabel}
                </Badge>
                <p className="mt-2 whitespace-pre-wrap break-words text-text-secondary">{bodyText}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 border-t border-border pt-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Type</p>
                <div className="text-sm text-text-primary">{row.type}</div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Kind</p>
                <div className="text-sm text-text-primary">{row.kind ?? "—"}</div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Priority</p>
                <div className={`text-sm text-text-primary capitalize`}>{priorityLabel}</div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Audience</p>
                <div className="text-sm text-text-primary">{row.audience ?? "—"}</div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Created</p>
                <div className="text-sm text-text-primary">{createdText}</div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Status</p>
                <div className={`text-sm text-text-primary capitalize`}>
                  {row.read_at ? "Read" : "Unread"}
                </div>
              </div>
              {row.ticket_number && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Ticket</p>
                  <div className="text-sm font-mono text-text-primary">{row.ticket_number}</div>
                </div>
              )}
            </div>

            {row.data && (
              <div className="mt-4 rounded-lg border border-border bg-bg-surface p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Details</p>
                <pre className="mt-1 text-xs text-text-muted whitespace-pre-wrap break-all">
                  {JSON.stringify(row.data, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </WidgetBoundary>

        <div className="mt-4 flex justify-end gap-2">
          <Link
            href="/guardian/notifications"
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-elevated"
          >
            All notifications
          </Link>
        </div>
      </div>
    </AuthGuard>
  );
}

export default function GuardianNotificationDetailPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) return <EmptyState title="Notification not found" />;
  return <Detail id={id} />;
}
