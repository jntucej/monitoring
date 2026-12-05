// src/app/(student)/student/today-class/page.tsx
//
// Full-page view of a student's classes for today:
//   1. Live status per period (LIVE / UPCOMING / ENDED / MISSED / SUBSTITUTED)
//      — colour-coded so a glance tells them which session to catch.
//   2. Who's actually teaching (faculty name + substitute flag).
//   3. A quick "rate this session" affordance for ENDED/MISSED classes that
//      deep-links into the review composer with the session pre-selected.
//   4. An "hide my identity" toggle that persists to the class-session review
//      flow (is_anonymous) so the faculty sees the rating without the student's
//      name.
//
// Data sources:
//   - /api/class-sessions/live?scope=self   → today's periods with state
//   - /api/class-sessions/reviews/summary   → aggregate (optional)
//   - POST /api/class-sessions/{id}/review  → submit rating + note
//
// No fabricated data: if a period has no faculty binding it shows "TBA".
// If the live-sessions endpoint is down, the page shows a clear error and
// the "retry" affordance, not a blank list.
"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Clock,
  Loader2,
  Star,
  UserRound,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/shared/LoadingStates";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";

// ── Live-session types (mirror /api/class-sessions/live) ────────────────────
type SessionState = "LIVE" | "UPCOMING" | "ENDED" | "MISSED" | "SUBSTITUTED";

interface LiveSession {
  sessionId: string;
  classId: string;
  className: string;
  subjectCode: string | null;
  periodNo: number;
  facultyId: string | null;
  facultyName: string | null;
  departmentId: string | null;
  hall: string | null;
  startAt: string;
  endAt: string;
  state: SessionState;
  confirmation: string | null;
  facultyOnCampus: boolean | null;
}

interface LiveResponse {
  data: {
    now: string;
    sessions: LiveSession[];
    counts: {
      total: number;
      live: number;
      upcoming: number;
      missed: number;
      substituted: number;
    };
  };
}

// ── Colour map (the "green / white / red" the user asked for) ───────────────
function stateTone(state: SessionState): {
  badge: "success" | "entry" | "offline" | "exit" | "leave" | "error";
  card: string;
  label: string;
} {
  switch (state) {
    case "LIVE":
      return {
        badge: "success",
        card: "border-l-4 border-l-action-success",
        label: "LIVE now",
      };
    case "UPCOMING":
      return {
        badge: "entry",
        card: "border-l-4 border-l-action-primary",
        label: "Upcoming",
      };
    case "ENDED":
      return {
        badge: "offline",
        card: "border-l-4 border-l-border",
        label: "Held",
      };
    case "MISSED":
      return {
        badge: "exit",
        card: "border-l-4 border-l-action-danger",
        label: "Missed",
      };
    case "SUBSTITUTED":
      return {
        badge: "leave",
        card: "border-l-4 border-l-action-warning",
        label: "Substituted",
      };
    default:
      return {
        badge: "offline",
        card: "",
        label: "No data",
      };
  }
}

function timeLabel(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

// ── Review composer state ─────────────────────────────────────────────────────
interface ReviewDraft {
  sessionId: string;
  rating: number;
  note: string;
  isAnonymous: boolean;
}

function TodayClassBody() {
  const { data, loading, error, refresh } = useApiResource<LiveResponse>(
    "/api/class-sessions/live?scope=self",
    { ttlMs: 2 * 60_000 },
  );

  const [draft, setDraft] = useState<ReviewDraft | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<
    { ok: boolean; message: string } | null
  >(null);

  const sessions = useMemo(() => {
    const list = data?.data?.sessions ?? [];
    return [...list].sort((a, b) => a.periodNo - b.periodNo);
  }, [data]);

  const counts = data?.data?.counts;

  // Submit a review for the selected session.
  const submitReview = useCallback(
    async (sessionId: string) => {
      if (!draft) return;
      setSubmitting(true);
      setSubmitResult(null);
      try {
        const res = await fetch(
          `/api/class-sessions/${encodeURIComponent(sessionId)}/review`,
          {
            method: "POST",
            headers: {
              ...getAuthHeaders(),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              rating: draft.rating,
              note: draft.note || undefined,
              isAnonymous: draft.isAnonymous,
            }),
          },
        );
        const body = await res.json().catch(() => ({}));
        if (res.ok && body?.success) {
          setSubmitResult({ ok: true, message: "Review submitted. Thank you." });
          setDraft(null);
        } else if (res.status === 409 || body?.error === "ALREADY_REVIEWED") {
          setSubmitResult({
            ok: false,
            message: "You already reviewed this session.",
          });
        } else {
          setSubmitResult({
            ok: false,
            message:
              body?.error?.message ??
              body?.error ??
              "Could not submit the review right now.",
          });
        }
      } catch (e) {
        setSubmitResult({
          ok: false,
          message: e instanceof Error ? e.message : "Network error.",
        });
      } finally {
        setSubmitting(false);
      }
    },
    [draft],
  );

  // ── Loading / error states ────────────────────────────────────────────
  if (loading && sessions.length === 0) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-text-muted" />
      </div>
    );
  }

  if (error && sessions.length === 0) {
    return (
      <div className="px-4 py-6 md:px-6 space-y-4">
        <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-4">
          <p className="text-sm font-medium text-text-primary">
            Could not load today&apos;s classes
          </p>
          <p className="text-xs text-text-secondary mt-1">
            Live schedule unavailable. {error}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={() => refresh()}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-6 md:px-6 space-y-6 min-w-0">
      {/* Identity strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">
            Today&apos;s classes
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            {counts
              ? `${counts.total} scheduled · ${counts.live} live · ${counts.upcoming} upcoming · ${counts.missed} missed`
              : "Loading…"}
          </p>
        </div>
        <Badge variant="entry">
          <CalendarDays className="w-3 h-3 mr-1" />
          {new Date().toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })}
        </Badge>
      </div>

      {/* Review composer (shown when a session is selected) */}
      {draft && (
        <Card className="border-action-primary/40">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium">
              Rate this session
            </CardTitle>
            <button
              type="button"
              onClick={() => setDraft(null)}
              aria-label="Close review"
              className="text-text-muted hover:text-text-primary text-xs"
            >
              Close
            </button>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-1.5" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, rating: n })
                  }
                  aria-pressed={draft.rating >= n}
                  className={
                    "rounded p-1 transition-colors " +
                    (draft.rating >= n
                      ? "text-action-primary"
                      : "text-text-muted hover:text-text-secondary")
                  }
                >
                  <Star className="w-4 h-4" fill={draft.rating >= n ? "currentColor" : "none"} />
                </button>
              ))}
              <span className="ml-2 text-xs text-text-muted">
                {draft.rating}/5
              </span>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-text-secondary">
                What went well / what to improve (optional)
              </span>
              <textarea
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                rows={2}
                maxLength={500}
                placeholder="e.g. Covered chapter 4 derivation; would like more worked examples."
                className="w-full rounded-md border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={draft.isAnonymous}
                onChange={(e) =>
                  setDraft({ ...draft, isAnonymous: e.target.checked })
                }
                className="rounded border-border"
              />
              Hide my identity from the faculty
            </label>
            {submitResult && (
              <p
                className={
                  "text-xs " +
                  (submitResult.ok
                    ? "text-action-success"
                    : "text-action-danger")
                }
              >
                {submitResult.message}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                variant="primary"
                size="sm"
                disabled={submitting || draft.rating === 0}
                onClick={() => void submitReview(draft.sessionId)}
              >
                {submitting ? "Submitting…" : "Submit review"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Session list */}
      {sessions.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <Clock className="w-8 h-8 text-text-muted mx-auto mb-3" />
            <p className="text-sm text-text-secondary">
              No classes scheduled for today.
            </p>
            <p className="text-xs text-text-muted mt-1">
              Check the weekly calendar for upcoming sessions.
            </p>
            <div className="mt-4 flex justify-center">
              <Link
                href="/student/attendance-calendar"
                className="text-xs text-action-primary hover:underline"
              >
                Open attendance calendar →
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => {
            const tone = stateTone(s.state);
            const canReview = s.state === "ENDED" || s.state === "MISSED";
            return (
              <div
                key={s.sessionId}
                className={`rounded-lg border border-border bg-bg-base p-3 ${tone.card}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant={tone.badge}>{tone.label}</Badge>
                      <span className="text-sm font-medium text-text-primary">P{s.periodNo} · </span>
                      {s.subjectCode ? (
                        <Link
                          href={`/student/subject/${encodeURIComponent(s.subjectCode)}`}
                          className="text-sm font-medium text-action-primary hover:underline"
                        >
                          {s.subjectCode}
                        </Link>
                      ) : (
                        <span className="text-sm font-medium text-text-primary">Class</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-text-muted">
                      {timeLabel(s.startAt)}–{timeLabel(s.endAt)}
                      {s.hall ? ` · ${s.hall}` : ""}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-text-secondary">
                      <UserRound className="w-3.5 h-3.5 text-text-muted" />
                      {s.state === "SUBSTITUTED" && s.facultyName ? (
                        <span>Substitute: </span>
                      ) : null}
                      {s.facultyId && s.facultyName ? (
                        <Link
                          href={`/student/faculty/${encodeURIComponent(s.facultyId)}`}
                          className="text-text-secondary hover:text-action-primary hover:underline"
                        >
                          {s.facultyName}
                        </Link>
                      ) : (
                        s.facultyName ?? "TBA"
                      )}
                      {s.facultyOnCampus === false && s.state === "MISSED" && (
                        <span className="text-action-danger">· faculty not on campus</span>
                      )}
                    </p>
                  </div>

                  {canReview && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setDraft({
                          sessionId: s.sessionId,
                          rating: 0,
                          note: "",
                          isAnonymous: false,
                        })
                      }
                    >
                      <Star className="w-3.5 h-3.5 mr-1" />
                      Rate this session
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}

export default function TodayClassPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <TodayClassBody />
    </Suspense>
  );
}
