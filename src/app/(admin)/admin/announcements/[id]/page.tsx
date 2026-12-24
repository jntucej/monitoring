"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Megaphone, Users, Clock } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";

/**
 * /admin/announcements/[id] — read-only drill-down for one announcement.
 * Real record from /api/admin/announcements/[id] (GET); lifecycle actions
 * (publish/archive/urge/revoke) live on the list page so this view can't
 * shadow the workflow.
 */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <div className="text-sm text-text-primary mt-0.5">{children}</div>
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const [row, setRow] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/admin/announcements/${encodeURIComponent(id)}`, { headers: getAuthHeaders() })
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!alive) return;
        if (r.ok && body?.success) setRow(body.data);
        else setError(body?.error?.message ?? `HTTP ${r.status}`);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Failed to load"));
    return () => { alive = false; };
  }, [id]);

  if (error) return <p className="text-sm text-action-danger">Not found or unavailable: {error}</p>;
  if (!row) return <p className="text-sm text-text-muted">Loading announcement…</p>;

  const audience = String(row.audience ?? row.audience_segment ?? "all");
  const scheduledAt = row.scheduled_at ? new Date(String(row.scheduled_at)).toLocaleString("en-IN") : null;
  const messageText = String(row.message ?? row.body ?? "");
  const published = row.is_published !== false;
  const priorityText = String(row.priority ?? "medium");
  const authorText = String(row.created_by ?? "—");
  const createdText = row.created_at ? new Date(String(row.created_at)).toLocaleString("en-IN") : "—";
  const expiresText = row.expires_at ? new Date(String(row.expires_at)).toLocaleString("en-IN") : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/admin/announcements" className="action-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-elevated">
          <ArrowLeft className="size-3.5" /> Back to announcements
        </Link>
      </div>

      <div className="surface-card bg-bg-surface p-4 space-y-3">
        <div className="flex items-start gap-3">
          <Megaphone className="size-5 text-action-primary shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h2 className="text-base font-bold text-text-primary break-words">{String(row.title ?? "Untitled")}</h2>
            <p className="text-sm text-text-secondary whitespace-pre-wrap break-words">{messageText}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 border-t border-border pt-3">
          <Field label="Audience">
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-3.5 text-text-muted" /> {audience}
            </span>
          </Field>
          <Field label="Published">
            <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${published ? "bg-emerald-500/10 text-action-success" : "bg-bg-elevated text-text-muted"}`}>
              {published ? "Published" : "Draft / archived"}
            </span>
          </Field>
          <Field label="Priority">{priorityText}</Field>
          <Field label="Author">{authorText}</Field>
          <Field label="Created">{createdText}</Field>
          <Field label="Scheduled">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5 text-text-muted" /> {scheduledAt ?? "not scheduled"}
            </span>
          </Field>
        </div>

        {expiresText ? <Field label="Expires">{expiresText}</Field> : null}
      </div>
    </div>
  );
}

export default function AdminAnnouncementDetailPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6">
      <WidgetBoundary title="Announcement">
        <Detail id={id} />
      </WidgetBoundary>
    </div>
  );
}
