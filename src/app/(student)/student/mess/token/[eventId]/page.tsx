"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { MyEventToken, type EventTokenState } from "@/components/mess/MyEventToken";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function MyTokenPage() {
  const [ev, setEv] = useState<EventTokenState | null>(null);
  // Stable callback so MyEventToken's onStateChange effect doesn't re-run
  // every render (avoids the infinite-loop footgun).
  const onStateChange = useCallback((s: EventTokenState) => setEv(s), []);

  const params = useParams<{ eventId: string }>();
  const eventId = params?.eventId;

  // Event bar status is data-driven (AC-004/005): only statusPill /
  // statusSummary / severity are reactive; roleLabel, purpose, why, and the
  // action links stay literal (AC-006).
  const loading = ev ? ev.loading : true;
  const active = ev ? ev.active : false;
  const barSeverity = loading ? "info" : active ? "ok" : "warn";
  const barPill = loading
    ? "Loading…"
    : active
      ? "Active token"
      : "No active event token";
  const barSummary = loading
    ? "Loading your event token…"
    : active && ev?.title
      ? `Show this token for ${ev.title} until ${fmtExpiry(ev.expiresAt ?? null)}.`
      : "No token available for this event — check the event menu or contact the mess in-charge.";

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
      <Link href="/student/mess" className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm text-secondary">
        <ArrowLeft className="h-4 w-4" /> Back to mess
      </Link>
      <PageHeader title="My meal token" subtitle="Show this QR — or read out the roll + code at the counter." />
      <ContextSituationBar
        roleLabel="Student"
        purpose="Present meal token verification QR and authorization code for special event dining"
        contextLabel="Event Meal Redemption"
        severity={barSeverity}
        statusPill={barPill}
        statusSummary={barSummary}
        why="Event meal tokens grant entry and special catering redemption at the counter during the scheduled event window."
        primaryAction={{ label: "Regular Tokens", href: "/student/mess/token" }}
        secondaryAction={{ label: "Mess Landing", href: "/student/mess" }}
      />
      {eventId && <MyEventToken eventId={eventId} onStateChange={onStateChange} />}      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}

function fmtExpiry(iso: string | null): string {
  if (!iso) return "the event window";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "the event window";
  }
}
