"use client";

/**
 * StudentLiveAttendancePrompt
 *
 * Mounted on the student dashboard. It makes the faculty-started live
 * attendance flow obvious from the student side:
 *  - When faculty opens a session, a modal pops up with a single big
 *    "Yes, I'm here" button (2 clicks: open dashboard → confirm).
 *  - After the session is finalized, an inline banner tells the student
 *    whether they were marked present or absent, per class, until they
 *    acknowledge it.
 *
 * Photo proof is a faculty-side optional extra; nothing here ever requires a
 * photo, and an absent result is always surfaced so a student is never left
 * guessing.
 */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { getAuthHeaders } from "@/lib/utils";
import {
  CheckCircle2,
  Clock,
  MapPin,
  UserCheck,
  XCircle,
  Loader2,
  BellRing,
  ArrowRight,
} from "lucide-react";

const STUDENT_ID = "s1";

interface OpenSession {
  id: string;
  classLabel: string;
  subjectCode: string;
  hall: string;
  periodNo: number;
  openedAt: string;
  alreadyConfirmed: boolean;
  confirmedAt: string | null;
  totalConfirmed: number;
}

interface SessionResult {
  id: string;
  classLabel: string;
  subjectCode: string;
  hall: string;
  periodNo: number;
  closedAt: string | null;
  status: string;
  present: boolean;
  label: string;
  note: string | null;
  acknowledged: boolean;
}

interface LiveView {
  studentId: string;
  open: OpenSession[];
  recent: SessionResult[];
  pendingCount: number;
  unreadResults: number;
}

async function fetchLive(studentId = STUDENT_ID): Promise<LiveView | null> {
  const res = await fetch(
    `/api/student/attendance/live?studentId=${encodeURIComponent(studentId)}`,
    { headers: getAuthHeaders() },
  );
  const j = await res.json().catch(() => null);
  return j?.success ? (j.data as LiveView) : null;
}

export function StudentLiveAttendancePrompt({
  studentId = STUDENT_ID,
}: {
  studentId?: string;
}) {
  const [view, setView] = useState<LiveView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [justConfirmed, setJustConfirmed] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    const v = await fetchLive(studentId).catch(() => null);
    if (v) setView(v);
  }, [studentId]);

  useEffect(() => {
    void load();
    timer.current = setInterval(() => void load(), 20_000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load]);

  const pending = useMemo(
    () => (view?.open ?? []).filter((o) => !o.alreadyConfirmed),
    [view],
  );
  const unread = useMemo(
    () => (view?.recent ?? []).filter((r) => !r.acknowledged),
    [view],
  );

  const confirm = async (sessionId: string) => {
    setBusy(sessionId);
    try {
      const res = await fetch("/api/student/attendance/live", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ action: "confirm", sessionId, studentId }),
      });
      const j = await res.json().catch(() => null);
      if (j?.success) {
        setJustConfirmed(sessionId);
        await load();
      }
    } finally {
      setBusy(null);
    }
  };

  const acknowledgeAll = async () => {
    if (!unread.length) return;
    setBusy("ack");
    try {
      await Promise.all(
        unread.map((r) =>
          fetch("/api/student/attendance/live", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...getAuthHeaders(),
            },
            body: JSON.stringify({ action: "ack", sessionId: r.id, studentId }),
          }).catch(() => null),
        ),
      );
      await load();
    } finally {
      setBusy(null);
    }
  };

  // Nothing to show yet (or no sessions) — render nothing. Never fabricate.
  if (!view) return null;
  if (pending.length === 0 && unread.length === 0) return null;

  return (
    <>
      {/* If the student tapped "Later", keep a small always-available reopen pill
          so the check-in is never lost. */}
      {dismissed && pending.length > 0 && (
        <button
          type="button"
          onClick={() => setDismissed(false)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-action-primary px-4 py-3 text-sm font-semibold text-white shadow-lg hover:opacity-95"
        >
          <BellRing className="h-4 w-4" />
          {pending.length} class{pending.length === 1 ? "" : "es"} to confirm
        </button>
      )}

      {/* Post-session result banner: present OR absent, per class. */}
      {unread.length > 0 && (
        <Card className="border-action-primary/30 bg-bg-surface">
          <CardContent className="py-3">
            <div className="flex items-start gap-3">
              <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-action-primary" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-text-primary">
                    Your class attendance was updated
                  </p>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={acknowledgeAll}
                    disabled={busy === "ack"}
                  >
                    {busy === "ack" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    Got it
                  </Button>
                </div>
                <ul className="space-y-1.5">
                  {unread.slice(0, 4).map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center gap-2 text-sm"
                    >
                      {r.present ? (
                        <CheckCircle2 className="h-4 w-4 text-action-success" />
                      ) : (
                        <XCircle className="h-4 w-4 text-action-danger" />
                      )}
                      <span className="font-medium text-text-primary">
                        {r.subjectCode || r.classLabel}
                      </span>
                      <span className="text-text-secondary">
                        · P{r.periodNo} · {r.hall || "room TBA"}
                      </span>
                      <Badge variant={r.present ? "success" : "error"}>
                        {r.label}
                      </Badge>
                      {r.note && (
                        <span className="text-xs text-text-muted">
                          ({r.note})
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {unread.length > 4 && (
                  <p className="text-xs text-text-muted">
                    +{unread.length - 4} more
                  </p>
                )}
                <a
                  href="/student/attendance/live"
                  className="inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:underline"
                >
                  View all class results <ArrowRight className="h-3 w-3" />
                </a>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Live check-in modal. */}
      <Modal
        isOpen={pending.length > 0 && !dismissed}
        onClose={() => setDismissed(true)}
        title="Attendance check-in"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-secondary">
            Your faculty started a live attendance session. Confirm you are in
            class — one tap per session.
          </p>

          <div className="space-y-3">
            {pending.map((s) => {
              const confirmedNow = justConfirmed === s.id || s.alreadyConfirmed;
              return (
                <div
                  key={s.id}
                  className="rounded-lg border border-border bg-bg-base p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text-primary">
                        {s.subjectCode || s.classLabel}
                        <span className="ml-2 text-xs font-normal text-text-secondary">
                          {s.classLabel} · Period {s.periodNo}
                        </span>
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-text-muted">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" /> {s.hall || "Room TBA"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(s.openedAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="h-3 w-3" /> {s.totalConfirmed}{" "}
                          confirmed
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-3">
                    {confirmedNow ? (
                      <div className="inline-flex items-center gap-2 rounded-md border border-action-success/25 bg-action-success/10 px-3 py-2 text-sm font-medium text-action-success">
                        <CheckCircle2 className="h-4 w-4" />
                        You&apos;re marked present
                      </div>
                    ) : (
                      <Button
                        className="w-full"
                        onClick={() => confirm(s.id)}
                        disabled={busy === s.id}
                      >
                        {busy === s.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        <span className="ml-1">Yes, I&apos;m here</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            <a
              href="/student/attendance/live"
              className="inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:underline"
            >
              Open live attendance <ArrowRight className="h-3 w-3" />
            </a>
            <Button variant="ghost" onClick={() => setDismissed(true)}>
              Later
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

export default StudentLiveAttendancePrompt;
