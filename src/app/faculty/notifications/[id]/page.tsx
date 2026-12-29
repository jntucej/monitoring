"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Bell, ChevronRight } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Badge } from "@/components/ui/badge";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { FacultyCard, FacultyInlineLoading, FACULTY_PAGE_CLASS } from "@/components/faculty/shared/FacultyUI";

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
    <FacultyCard>
      <p className="text-sm text-action-danger">Not found or unavailable: {error}</p>
    </FacultyCard>
  );
  if (!row) return <FacultyInlineLoading label="Loading notification…" />;

  const bodyText = String(row.body ?? row.message ?? "");
  const kindLabel = String(row.kind ?? row.type ?? "Notification");
  const priorityLabel = String(row.priority ?? "normal");
  const createdText = row.created_at ? new Date(String(row.created_at)).toLocaleString() : "—";
  const readText = row.read_at ? `Read ${new Date(String(row.read_at)).toLocaleString()}` : "Unread";

  return (
    <div className={`${FACULTY_PAGE_CLASS} max-w-3xl p-4 sm:p-6`}>
      <Link
        href="/faculty/notifications"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-elevated"
      >
        <ArrowLeft className="size-3.5" /> Back to notifications
      </Link>

      <ContextSituationBar
        roleLabel="Faculty"
        purpose="Full details of this notification."
        contextLabel="Notification Detail"
        statusSummary={readText}
        severity={priorityLabel === "urgent" || priorityLabel === "high" ? "warn" : "info"}
      />

      <WidgetBoundary title={row.title}>
        <FacultyCard>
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

          {Array.isArray(row.data?.attachments) && (row.data.attachments as Array<{ type?: string; url?: string; label?: string }>).length > 0 && (
            <div className="mt-4 rounded-lg border border-border bg-bg-surface p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted mb-2">Attachments & Links</p>
              <div className="space-y-2">
                {(row.data.attachments as Array<{ type?: string; url?: string; label?: string; mimeType?: string }>).map((att, i) => {
                  const url = att.url ?? "";
                  const isImage = att.type === "image" || /\.(jpg|jpeg|png|gif|webp)$/i.test(url);
                  const isPdf = att.type === "pdf" || /\.pdf$/i.test(url);
                  const isVideo = att.type === "video" || /\.(mp4|webm)$/i.test(url);
                  const youtubeMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
                  const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);

                  if (youtubeMatch) {
                    return (
                      <div key={i} className="rounded-lg border border-border bg-bg-elevated overflow-hidden">
                        <div className="aspect-video">
                          <iframe
                            src={`https://www.youtube.com/embed/${youtubeMatch[1]}`}
                            title={att.label ?? "YouTube video"}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                        <p className="p-2 text-xs text-text-muted">{att.label ?? url}</p>
                      </div>
                    );
                  }

                  if (vimeoMatch) {
                    return (
                      <div key={i} className="rounded-lg border border-border bg-bg-elevated overflow-hidden">
                        <div className="aspect-video">
                          <iframe
                            src={`https://player.vimeo.com/video/${vimeoMatch[1]}`}
                            title={att.label ?? "Vimeo video"}
                            className="w-full h-full"
                            allow="autoplay; fullscreen; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                        <p className="p-2 text-xs text-text-muted">{att.label ?? url}</p>
                      </div>
                    );
                  }

                  if (isImage) {
                    return (
                      <div key={i} className="rounded-lg border border-border bg-bg-elevated overflow-hidden">
                        <img src={url} alt={att.label ?? "Image"} className="w-full h-auto max-h-96 object-contain" />
                        <p className="p-2 text-xs text-text-muted">{att.label ?? url}</p>
                      </div>
                    );
                  }

                  if (isPdf) {
                    return (
                      <div key={i} className="rounded-lg border border-border bg-bg-elevated overflow-hidden">
                        <iframe src={url} title={att.label ?? "PDF"} className="w-full h-96" />
                        <div className="p-2 flex items-center justify-between">
                          <p className="text-xs text-text-muted">{att.label ?? url}</p>
                          <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-action-primary hover:underline">
                            Open in new tab
                          </a>
                        </div>
                      </div>
                    );
                  }

                  if (isVideo) {
                    return (
                      <div key={i} className="rounded-lg border border-border bg-bg-elevated overflow-hidden">
                        <video src={url} controls className="w-full max-h-96" />
                        <p className="p-2 text-xs text-text-muted">{att.label ?? url}</p>
                      </div>
                    );
                  }

                  return (
                    <a
                      key={i}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 rounded-lg border border-border bg-bg-elevated p-2 text-sm text-action-primary hover:bg-bg-surface transition-colors"
                    >
                      <span className="text-xs uppercase font-medium text-text-muted">{att.type ?? "file"}</span>
                      <span className="truncate">{att.label ?? url}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </FacultyCard>
      </WidgetBoundary>

      <DrillDownNav
        links={[
          { href: "/faculty/notifications", label: "All notifications" },
          { href: "/faculty", label: "Workbench" },
        ]}
      />
    </div>
  );
}

export default function FacultyNotificationDetailPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) return <EmptyState title="Notification not found" />;
  return <Detail id={id} />;
}
