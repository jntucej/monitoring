"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

// /mess/token-claims — in-charge dashboard for special-event meal tokens.
//
// Surfaces the token-claims workflow WITHOUT expanding each event: lists every
// active special event, and under each shows its TokenClaimsPanel (who claimed,
// who used, who's locked, the audit trail, and a revoke-by-roll action).
// This is the task-oriented view that the "Token claims" nav entry points to.

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck, ScrollText, Ban, Loader2, UtensilsCrossed,
} from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";
import { PageLoading } from "@/components/shared/LoadingStates";
import { TokenClaimsPanel } from "@/components/mess/TokenClaimsPanel";
import { getAuthHeaders } from "@/lib/utils";
import { MEAL_LABEL } from "@/lib/mess-reviews";

interface SpecialEventRow {
  id: string;
  title: string;
  eventDate: string;
  mealType: string;
  status: string;
  servingStartAt: string;
  servingEndAt: string;
}
interface ClaimsSummary {
  total: number;
  active: number;
  used: number;
  revoked: number;
  locked: number;
}

export default function MessTokenClaimsPage() {
  // Event list for the dashboard (active ones get a claims panel).
  const [events, setEvents] = useState<SpecialEventRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/mess/special-events", { headers: getAuthHeaders() });
        const j = await r.json().catch(() => null);
        if (cancelled) return;
        const rows = j?.data?.events ?? j?.data?.items ?? [];
        setEvents(Array.isArray(rows) ? rows : []);
      } catch {
        /* empty list → the panels below show their own no-data state */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Active events = the ones with an open serving window (or open status).
  const activeEvents = events.filter((ev) => ev.status === "OPEN");
  const show = activeEvents.length > 0 ? activeEvents : events;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <PageHeader
        title="Token Claims"
        subtitle="Track who claimed a special-meal token, who's been served, and revoke claims."
      />
      <ContextSituationBar
        roleLabel="Mess In-Charge"
        purpose="Audit and manage special-event meal token claims"
        contextLabel="Special-Event Token Claims"
        statusSummary="See every student who got a token per feast, the verification audit trail, and revoke an active claim."
        why="A claim is the bridge between a student's interest submission and the food you serve. Auditing it keeps counts honest and lets you pull a token if a student double-scans or a claim is fraudulent."
        primaryAction={{ label: "Verify Token", href: "/mess/verify-token" }}
        secondaryAction={{ label: "Special Events", href: "/mess/special-events" }}
      />

      {loading ? (
        <PageLoading />
      ) : show.length === 0 ? (
        <div className="surface-card p-6 text-sm text-text-muted">
          No special events with token claims yet.
          <Link href="/mess/special-events" className="ml-1 text-action-primary underline">
            Create one
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {show.map((ev) => (
            <ClaimsCard key={ev.id} eventId={ev.id} title={ev.title} mealType={ev.mealType} eventDate={ev.eventDate} />
          ))}
        </div>
      )}
    </div>
  );
}

// One event's claims: a header + the shared TokenClaimsPanel (claims + audit +
// revoke). Reuse the panel so the dashboard and the special-events page stay
// in lockstep (same data, same actions).
function ClaimsCard({
  eventId,
  title,
  mealType,
  eventDate,
}: {
  eventId: string;
  title: string;
  mealType: string;
  eventDate: string;
}) {
  // Fetch this event's audit to get a live claims summary for the header.
  const [summary, setSummary] = useState<ClaimsSummary | null>(null);
  const [sumLoading, setSumLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`/api/mess/special-events/${encodeURIComponent(eventId)}/token/audit`, {
          headers: getAuthHeaders(),
        });
        const j = await r.json().catch(() => null);
        if (cancelled) return;
        const tokens = j?.data?.tokens ?? [];
        setSummary({
          total: tokens.length,
          active: tokens.filter((t: { revoked_at?: string | null; used_at?: string | null }) => !t.revoked_at && !t.used_at).length,
          used: tokens.filter((t: { used_at?: string | null }) => t.used_at).length,
          revoked: tokens.filter((t: { revoked_at?: string | null }) => t.revoked_at).length,
          locked: tokens.filter((t: { locked_until?: string | null; revoked_at?: string | null; used_at?: string | null }) => t.locked_until && !t.revoked_at && !t.used_at).length,
        });
      } catch {
        /* summary stays null → header shows just the title */
      } finally {
        if (!cancelled) setSumLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [eventId]);

  return (
    <div className="surface-card p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="h-4 w-4 text-action-primary" />
          <span className="text-sm font-semibold text-text-primary">{title}</span>
          <span className="text-xs text-text-muted">
            {eventDate} · {MEAL_LABEL[mealType as keyof typeof MEAL_LABEL] ?? mealType}
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          {sumLoading ? (
            <span className="text-text-muted inline-flex items-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" /> Loading claims
            </span>
          ) : summary ? (
            <>
              <span className="text-text-secondary"><ShieldCheck className="mr-1 inline h-3 w-3" />{summary.active} active</span>
              {summary.used > 0 && <span className="text-action-success">{summary.used} served</span>}
              {summary.locked > 0 && <span className="text-action-warning">{summary.locked} locked</span>}
              {summary.revoked > 0 && <span className="text-action-danger">{summary.revoked} revoked</span>}
            </>
          ) : (
            <span className="text-text-muted">0 claims</span>
          )}
        </div>
      </div>

      <div className="grid gap-2">
        <TokenClaimsPanel eventId={eventId} />
      </div>

      <div className="flex items-center gap-4 text-xs text-text-muted">
        <Link href="/mess/verify-token" className="inline-flex items-center gap-1 text-action-primary hover:underline">
          <ScrollText className="h-3.5 w-3.5" /> Verify / serve a token
        </Link>
        <Link href="/mess/special-events" className="inline-flex items-center gap-1 text-action-primary hover:underline">
          <Ban className="h-3.5 w-3.5" /> Manage event
        </Link>
      </div>      <DrillDownNav links={ [
  { href: "/mess", label: "Home" },
] } />

    </div>
  );
}
