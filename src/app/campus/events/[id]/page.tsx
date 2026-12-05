"use client";

/**
 * /campus/events/[id] — a single campus event, shown clearly.
 *
 * Reached from the EventsPanel card, the calendar sheet, My Events, and the
 * admin/sysadmin event tables. It is the "specific event" surface the list
 * views link into: when, where, how full, who publishes it, what it is, and
 * the caller's own registration state — plus the register action, so the
 * read-only list never has to carry all of that inline.
 */
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { GuardedPage } from "@/components/shared/GuardedPage";
import { AppLoadingScreen } from "@/components/shared/AppLoadingScreen";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";

interface EventDetail {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  capacity: number | null;
  registrations: number;
  isRegistered: boolean;
  registrationStatus: string | null;
  isPublished: boolean;
  isPublic: boolean;
  publishedBy: string;
  createdAt: string;
}

function fmt(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function EventDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const eventId = decodeURIComponent(String(params?.id ?? ""));

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/campus/events/${encodeURIComponent(eventId)}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(
          (json?.error as { message?: string } | undefined)?.message ??
            `Could not load this event (${res.status})`,
        );
      }
      setEvent(json.data.event as EventDetail);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this event");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function register() {
    if (!event || registering || event.isRegistered) return;
    setRegistering(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/campus/events/${encodeURIComponent(event.id)}/register`,
        { method: "POST", headers: getAuthHeaders(), cache: "no-store" },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(
          (json?.error as { message?: string } | undefined)?.message ??
            `Registration failed (${res.status})`,
        );
      }
      setNotice(
        json.data?.status === "already_registered"
          ? "You were already registered for this event."
          : "You're registered — see you there!",
      );
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Registration failed");
    } finally {
      setRegistering(false);
    }
  }

  const capacity = event?.capacity ?? null;
  const registered = event?.registrations ?? 0;
  const fillPct =
    capacity && capacity > 0 ? Math.min(100, Math.round((registered / capacity) * 100)) : null;
  const isFull = capacity !== null && capacity > 0 && registered >= capacity;
  const isPast = event ? new Date(event.startsAt).getTime() < Date.now() : false;

  return (
    <GuardedPage>
      <div className="mx-auto max-w-4xl space-y-4 px-4 pb-10 pt-4 sm:px-6">
        <ContextSituationBar
          roleLabel="Campus Community"
          purpose="See a campus event in full: schedule, venue, capacity, and your own registration."
          why="Opening the event itself keeps the list scannable while giving one event the detail it deserves."
          contextLabel="Campus Event"
          statusTone={isPast ? "info" : "ok"}
          statusPill={isPast ? "Completed" : "Upcoming"}
          statusSummary={
            event
              ? `${event.title} · ${registered} registered${capacity ? ` of ${capacity}` : ""}`
              : "Loading event…"
          }
          primaryAction={{ label: "All Events", href: "/campus" }}
          secondaryAction={{ label: "My Events", href: "/student/my-events" }}
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back
          </button>
          <Link
            href="/campus"
            className="text-xs font-semibold text-action-primary hover:underline"
          >
            Campus hub
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-surface p-6 text-sm text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
            Loading event…
          </div>
        ) : error || !event ? (
          <div className="rounded-xl border border-border bg-bg-surface p-6">
            <p className="text-sm font-semibold text-action-danger">
              {error ?? "Event not found"}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              The event may have been unpublished or removed.
            </p>
            <Link
              href="/campus"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-action-primary hover:underline"
            >
              Back to campus events
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <header className="rounded-xl border border-border bg-bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-action-info">
                  {event.category}
                </span>
                {event.isRegistered && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-action-success">
                    <CheckCircle2 className="h-3 w-3" aria-hidden />
                    {event.registrationStatus === "attended" ? "Attended" : "Registered"}
                  </span>
                )}
                {isPast && (
                  <span className="rounded-full bg-[var(--bg-raised)] px-2 py-0.5 text-[11px] font-semibold text-text-muted">
                    Past event
                  </span>
                )}
              </div>
              <h1 className="mt-2 text-xl font-bold text-text-primary sm:text-2xl">
                {event.title}
              </h1>
              {event.description && (
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-text-secondary">
                  {event.description}
                </p>
              )}
            </header>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden /> Starts
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {fmt(event.startsAt)}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden /> Ends
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {fmt(event.endsAt)}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <MapPin className="h-3.5 w-3.5" aria-hidden /> Venue
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {event.location || "To be announced"}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <Users className="h-3.5 w-3.5" aria-hidden /> Registrations
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {registered}
                  {capacity !== null && capacity >= 0 ? ` / ${capacity}` : ""}
                </p>
                {fillPct !== null && (
                  <div
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--bg-raised)]"
                    role="progressbar"
                    aria-valuenow={fillPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className={`h-full rounded-full ${isFull ? "bg-rose-500" : "bg-indigo-500"}`}
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    Your registration
                  </p>
                  <p className="mt-1 text-sm font-medium text-text-primary">
                    {event.isRegistered
                      ? event.registrationStatus === "attended"
                        ? "You attended this event."
                        : "You are registered for this event."
                      : isPast
                        ? "This event has already taken place."
                        : isFull
                          ? "This event is full."
                          : "You have not registered yet."}
                  </p>
                </div>
                {!isPast && (
                  <button
                    type="button"
                    onClick={() => void register()}
                    disabled={registering || event.isRegistered || isFull}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold motion-safe:transition-colors ${
                      event.isRegistered
                        ? "cursor-default bg-emerald-500/15 text-action-success"
                        : isFull
                          ? "cursor-not-allowed border border-border bg-[var(--bg-raised)] text-text-muted"
                          : "bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30"
                    }`}
                  >
                    {registering ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
                        Registering…
                      </>
                    ) : event.isRegistered ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" aria-hidden /> Registered
                      </>
                    ) : isFull ? (
                      <>
                        <XCircle className="h-4 w-4" aria-hidden /> Event full
                      </>
                    ) : (
                      "Register for this event"
                    )}
                  </button>
                )}
              </div>
              {notice && (
                <p className="mt-2 text-xs text-text-secondary" role="status">
                  {notice}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-border bg-bg-surface p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Publishing
              </div>
              <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">Published by</dt>
                  <dd className="font-medium text-text-primary">{event.publishedBy}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">Created</dt>
                  <dd className="font-medium text-text-primary">{fmt(event.createdAt)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">Visibility</dt>
                  <dd className="font-medium text-text-primary">
                    {event.isPublic ? "Public" : "Restricted"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">Status</dt>
                  <dd className="font-medium text-text-primary">
                    {event.isPublished ? "Published" : "Draft"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        )}
      </div>
    </GuardedPage>
  );
}

export default function CampusEventDetailPage() {
  return (
    <Suspense fallback={<AppLoadingScreen />}>
      <EventDetailInner />
    </Suspense>
  );
}
