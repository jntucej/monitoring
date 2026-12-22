"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApiResource } from "@/hooks/useApiResource";
import { cn } from "@/lib/utils";
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  Bell,
  ArrowRight,
  Send,
} from "lucide-react";

interface InboxCircular {
  id: string;
  title: string;
  circular_no: string | null;
  deadline: string | null;
  summary: string | null;
  noted_at: string | null;
  my_relay_count: number;
}

interface MyInboxResponse {
  data?: {
    action_required_items?: InboxCircular[];
    personal_notices?: InboxCircular[];
  };
}

function StaffCircularsPage() {
  const { data, loading, error, refresh } = useApiResource<MyInboxResponse>(
    "/api/circulars/my-inbox",
    {
      ttlMs: 60_000,
    },
  );

  const actionItems: InboxCircular[] = data?.data?.action_required_items ?? [];
  const personalItems: InboxCircular[] = data?.data?.personal_notices ?? [];

  const [noting, setNoting] = useState<Set<string>>(new Set());
  const [relaying, setRelaying] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<{
    kind: "ok" | "error";
    message: string;
  } | null>(null);

  const clearStatus = useCallback(() => setStatus(null), []);

  const isNoted = (id: string) =>
    Boolean(
      (
        actionItems.find((i) => i.id === id) ??
        personalItems.find((i) => i.id === id)
      )?.noted_at,
    );

  async function markNoted(id: string) {
    setNoting((prev) => new Set([...prev, id]));
    try {
      await fetch(`/api/circulars/${id}/noted`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      void refresh();
      setStatus({ kind: "ok", message: "Marked as noted." });
    } catch (err) {
      setStatus({
        kind: "error",
        message: "Could not mark as noted. Try again.",
      });
    } finally {
      setNoting((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function logDutyRelay(id: string, targetLabel: string) {
    setRelaying((prev) => new Set([...prev, id]));
    try {
      await fetch(`/api/circulars/${id}/relay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          relay_chain: "operational",
          target_label: targetLabel.trim() || "Operational Duty",
        }),
      });
      void refresh();
      setStatus({ kind: "ok", message: "Duty relay logged." });
    } catch (err) {
      setStatus({
        kind: "error",
        message: "Could not log duty relay. Try again.",
      });
    } finally {
      setRelaying((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  const totalPending = actionItems.filter((i) => !i.noted_at).length;

  return (
    <div className="mx-auto max-w-5xl w-full px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Status banner */}
      {status && (
        <div
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium",
            status.kind === "ok"
              ? "bg-action-success/10 border-action-success/20 text-action-success"
              : "bg-action-danger/10 border-action-danger/20 text-action-danger",
          )}
          role="status"
          aria-live="polite"
        >
          {status.kind === "ok" ? (
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4" aria-hidden="true" />
          )}
          {status.message}
          <button
            onClick={clearStatus}
            className="ml-auto p-1 text-current hover:opacity-70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-current rounded"
            aria-label="Dismiss"
          >
            <span className="sr-only">Dismiss</span>
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-xl font-semibold text-text-primary">Circulars</h1>
          <p className="text-xs text-text-muted">
            Campus notices and operational duty items routed to your desk.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant={totalPending > 0 ? "error" : undefined}
            className="flex items-center gap-1.5"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {totalPending} action required
          </Badge>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refresh()}
            disabled={loading}
            className="flex items-center gap-1.5"
          >
            <Loader2
              className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span className={loading ? "sr-only" : ""}>Refresh</span>
            {loading ? null : (
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {/* Error state */}
      {error && !data && (
        <div className="rounded-xl border border-action-danger/20 bg-action-danger/5 p-4 text-sm text-action-danger">
          <AlertCircle className="w-5 h-5 mr-2" aria-hidden="true" />
          Unable to load circulars. {error}
          <button
            onClick={() => refresh()}
            className="ml-2 underline underline-offset-4 hover:text-action-primary focus-visible:outline-none"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading &&
        !error &&
        actionItems.length === 0 &&
        personalItems.length === 0 && (
          <div className="rounded-xl border border-dashed border-border bg-bg-elevated/50 p-12 text-center">
            <Bell
              className="w-10 h-10 mx-auto mb-3 text-text-muted"
              aria-hidden="true"
            />
            <h2 className="text-sm font-medium text-text-primary">
              No circulars
            </h2>
            <p className="mt-1 text-xs text-text-muted">
              Your inbox is clear — there are no pending or personal notices at
              the moment.
            </p>
          </div>
        )}

      {/* Action required section */}
      {actionItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-text-secondary/10 px-2 py-0.5 text-[10px] font-semibold text-text-secondary">
              Requires action
            </span>
            <Badge>{actionItems.length}</Badge>
          </div>
          <div className="space-y-2">
            {actionItems.map((item) => (
              <CircularCard
                key={item.id}
                item={item}
                section="action"
                noted={isNoted(item.id)}
                onNoted={() => markNoted(item.id)}
                onRelay={(label) => logDutyRelay(item.id, label)}
                noting={noting.has(item.id)}
                relaying={relaying.has(item.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Personal notices section */}
      {personalItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-text-secondary/10 px-2 py-0.5 text-[10px] font-semibold text-text-secondary">
              Personal notices
            </span>
            <Badge>{personalItems.length}</Badge>
          </div>
          <div className="space-y-2">
            {personalItems.map((item) => (
              <CircularCard
                key={item.id}
                item={item}
                section="personal"
                noted={isNoted(item.id)}
                onNoted={() => markNoted(item.id)}
                onRelay={(label) => logDutyRelay(item.id, label)}
                noting={noting.has(item.id)}
                relaying={relaying.has(item.id)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

interface CircularCardProps {
  item: InboxCircular;
  section: "action" | "personal";
  noted: boolean;
  onNoted: () => void;
  onRelay: (label: string) => void;
  noting: boolean;
  relaying: boolean;
}

function CircularCard({
  item,
  section,
  noted,
  onNoted,
  onRelay,
  noting,
  relaying,
}: CircularCardProps) {
  const deadline = item.deadline ? new Date(item.deadline) : null;
  const overdue = deadline ? deadline < new Date() && !item.noted_at : false;

  return (
    <article
      className={cn(
        "group rounded-xl border p-4 text-sm transition-colors hover:bg-bg-elevated/50",
        section === "action" ? "border-border" : "border-border/60",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-text-primary truncate">
              {item.title || "Untitled circular"}
            </h3>
            {overdue && (
              <Badge variant="error" className="px-2 py-0.5 text-[10px]">
                Overdue
              </Badge>
            )}
            {item.circular_no && (
              <Badge className="px-2 py-0.5 text-[10px]">
                {item.circular_no}
              </Badge>
            )}
          </div>
          {item.summary && (
            <p className="text-xs text-text-secondary line-clamp-2 mt-1">
              {item.summary}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            <span
              className={cn(
                "font-medium",
                noted ? "text-action-success" : "text-text-muted",
              )}
            >
              {noted ? "Noted" : "Not noted yet"}
            </span>
            {deadline && (
              <span
                className={cn(
                  "flex items-center gap-1",
                  overdue ? "text-action-danger" : "text-text-muted",
                )}
              >
                <time>
                  {deadline.toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </time>
              </span>
            )}
            {item.my_relay_count > 0 && (
              <span className="flex items-center gap-1 text-text-muted">
                <Send className="w-3 h-3" aria-hidden="true" />
                {item.my_relay_count} relayed
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!noted && section === "action" && (
            <Button
              size="sm"
              variant="secondary"
              disabled={noting}
              onClick={onNoted}
              className="whitespace-nowrap"
            >
              {noting ? (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              Mark noted
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={relaying}
            onClick={() => {
              const label = prompt(
                "Duty label for this relay:",
                "Operational Duty",
              );
              if (label !== null) onRelay(label);
            }}
            className="whitespace-nowrap"
          >
            {relaying ? (
              <Loader2
                className="w-3.5 h-3.5 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Relay
          </Button>
        </div>
      </div>
    </article>
  );
}

export default StaffCircularsPage;
