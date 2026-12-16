"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /student/attendance/live — Student live attendance.
 *
 * The full, calm version of the dashboard pop-up:
 *  - "Open sessions" — one big confirm button per live class.
 *  - "Class results" — every finalized session with whether the student was
 *    marked present or absent (and any note from faculty).
 *
 * Null-tolerant: no sessions means an explicit empty state, never fake data.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getAuthHeaders } from "@/lib/utils";
import {
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Loader2,
  Radio,
  History,
  UserCheck,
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

type Filter = "all" | "present" | "absent";

export default function StudentLiveAttendancePage() {
  const [view, setView] = useState<LiveView | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/student/attendance/live?studentId=${encodeURIComponent(STUDENT_ID)}`,
        { headers: getAuthHeaders() }
      );
      const j = await res.json().catch(() => null);
      if (j?.success) setView(j.data as LiveView);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 20_000);
    return () => clearInterval(t);
  }, [load]);

  const confirm = async (sessionId: string) => {
    setBusy(sessionId);
    try {
      await fetch("/api/student/attendance/live", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ action: "confirm", sessionId, studentId: STUDENT_ID }),
      });
      await load();
    } finally {
      setBusy(null);
    }
  };

  const acknowledge = async (sessionId: string) => {
    setBusy(`ack-${sessionId}`);
    try {
      await fetch("/api/student/attendance/live", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ action: "ack", sessionId, studentId: STUDENT_ID }),
      });
      await load();
    } finally {
      setBusy(null);
    }
  };

  const open = view?.open ?? [];
  const recent = view?.recent ?? [];
  const filtered = useMemo(() => {
    if (filter === "present") return recent.filter((r) => r.present);
    if (filter === "absent") return recent.filter((r) => !r.present);
    return recent;
  }, [recent, filter]);

  const presentCount = recent.filter((r) => r.present).length;
  const absentCount = recent.filter((r) => !r.present).length;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 md:px-6">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Live attendance</h1>
        <p className="mt-0.5 text-sm text-text-secondary">
          Confirm you&apos;re in class when faculty start a session, and see how
          every class marked you.
        </p>
      </div>

      {/* Open sessions */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-action-primary" />
          <h2 className="text-sm font-semibold text-text-primary">Open sessions</h2>
          {open.length > 0 && <Badge variant="success">{open.length} live</Badge>}
        </div>

        {loading && (
          <Card>
            <CardContent className="flex items-center justify-center gap-2 py-6 text-sm text-text-secondary">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading sessions…
            </CardContent>
          </Card>
        )}

        {!loading && open.length === 0 && (
          <Card>
            <CardContent className="py-6 text-center text-sm text-text-secondary">
              No live sessions right now. This page updates automatically when
              faculty open a session.
            </CardContent>
          </Card>
        )}

        {open.map((s) => {
          const confirmed = s.alreadyConfirmed;
          return (
            <Card key={s.id} className={confirmed ? "border-action-success/40" : undefined}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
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
                      <UserCheck className="h-3 w-3" /> {s.totalConfirmed} confirmed
                    </span>
                  </p>
                </div>
                {confirmed ? (
                  <span className="inline-flex items-center gap-2 rounded-md border border-action-success/25 bg-action-success/10 px-3 py-2 text-sm font-medium text-action-success">
                    <CheckCircle2 className="h-4 w-4" /> Marked present
                  </span>
                ) : (
                  <Button onClick={() => confirm(s.id)} disabled={busy === s.id}>
                    {busy === s.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span className="ml-1">I&apos;m here</span>
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* Results */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <History className="h-4 w-4 text-action-primary" />
          <h2 className="text-sm font-semibold text-text-primary">Class results</h2>
          <span className="text-xs text-text-muted">
            {presentCount} present · {absentCount} absent
          </span>
        </div>

        <div className="flex gap-2">
          {(
            [
              ["all", "All"],
              ["present", "Present"],
              ["absent", "Absent"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={
                "rounded-full px-3 py-1.5 text-xs font-medium transition-colors " +
                (filter === key
                  ? "bg-action-primary text-white"
                  : "bg-surface-2 text-text-secondary hover:bg-surface-3")
              }
              aria-pressed={filter === key}
            >
              {label}
            </button>
          ))}
        </div>

        {!loading && filtered.length === 0 && (
          <Card>
            <CardContent className="py-6 text-center text-sm text-text-secondary">
              {recent.length === 0
                ? "No finalized sessions yet. Results appear here after faculty close a session."
                : "No sessions match this filter."}
            </CardContent>
          </Card>
        )}

        {filtered.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-text-muted">
                Every class, newest first
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {filtered.map((r) => (
                <div key={r.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  {r.present ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-action-success" />
                  ) : (
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-action-danger" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-text-primary">
                        {r.subjectCode || r.classLabel}
                      </p>
                      <span className="text-xs text-text-secondary">
                        {r.classLabel} · Period {r.periodNo}
                      </span>
                      <Badge variant={r.present ? "success" : "error"}>{r.label}</Badge>
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-text-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {r.hall || "Room TBA"}
                      </span>
                      {r.closedAt && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(r.closedAt).toLocaleString([], {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                      {r.note && <span>Note: {r.note}</span>}
                    </p>
                  </div>
                  {!r.acknowledged && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => acknowledge(r.id)}
                      disabled={busy === `ack-${r.id}`}
                    >
                      {busy === `ack-${r.id}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : null}
                      Got it
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </section>

      <div className="text-xs text-text-muted">
        Missing a class?{" "}
        <Link href="/student/attendance" className="text-action-primary hover:underline">
          Review your attendance summary
        </Link>{" "}
        or file a dispute there.
      </div>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
