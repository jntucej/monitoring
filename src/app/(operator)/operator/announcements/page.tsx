"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { Calendar, Clock, Inbox, Loader2, Megaphone } from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  OperatorInlineLoading,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
import { usePolling } from "@/hooks/usePolling";
import { getAuthHeaders } from "@/lib/utils";

interface Announcement {
  id: string;
  title: string;
  body?: string;
  audience?: string;
  expires_at?: string;
  created_at?: string;
}

function OperatorAnnouncementsInner() {
  const user = useAuthStore((s) => s.user);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/announcements/active", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setAnnouncements(json.data || []);
      } else {
        setError(json.error?.message || "Could not load announcements");
        setAnnouncements([]);
      }
    } catch {
      setError("Network error");
      setAnnouncements([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnnouncements();
  }, [loadAnnouncements]);
  usePolling(loadAnnouncements, { intervalMs: 60_000, enabled: !!user });

  const fmtDate = (iso: string | undefined) =>
    iso
      ? new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })
      : "—";

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Announcements"
        subtitle="Active campus announcements visible to your role"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
        onRefresh={() => void loadAnnouncements()}
        refreshing={loading}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Receive urgent security advisories, campus transit notices, and supervisory directives"
        contextLabel="Operational Bulletins"
        statusSummary="Review active administrative circulars, perimeter announcements, and emergency notices."
        why="Advisories dictate immediate protocol shifts such as temporary lockdowns, heightened visitor scrutiny, or event traffic rules."
        primaryAction={{ label: "Notifications Feed", href: "/operator/notifications" }}
        secondaryAction={{ label: "Gate Desk", href: "/operator" }}
      />

      {error && <OperatorAlert tone="danger">{error}</OperatorAlert>}

      <OperatorCard
        title="Active announcements"
        icon={Megaphone}
        action={
          <span className="text-xs text-text-muted">
            {loading ? "Loading…" : `${announcements.length} active`}
          </span>
        }
        flush
      >
        {loading ? (
          <OperatorInlineLoading label="Loading announcements…" />
        ) : announcements.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <Inbox className="mx-auto mb-2 size-5 text-text-muted" aria-hidden="true" />
            <p className="text-sm text-text-muted">No active announcements at this time.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {announcements.map((a) => (
              <li key={a.id} className="min-w-0 px-4 py-4 sm:px-5">
                <div className="flex min-w-0 items-start gap-3">
                  <Megaphone
                    className="mt-0.5 size-4 shrink-0 text-action-primary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold text-text-primary">
                      {a.title}
                    </p>
                    {a.body && (
                      <p className="mt-1 whitespace-pre-line break-words text-xs text-text-muted">
                        {a.body}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                      {a.audience && (
                        <span className="inline-flex items-center rounded-full border border-border bg-bg-elevated px-2 py-0.5 text-[11px] uppercase">
                          {a.audience}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Calendar className="size-3.5" aria-hidden="true" />
                        {fmtDate(a.created_at)}
                      </span>
                      {a.expires_at && (
                        <span className="flex items-center gap-1">
                          <Clock className="size-3.5" aria-hidden="true" />
                          Expires {fmtDate(a.expires_at)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </OperatorCard>

      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
    </div>
  );
}

export default function OperatorAnnouncementsPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <OperatorAnnouncementsInner />
    </Suspense>
  );
}
