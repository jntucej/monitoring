"use client";

import { useApiResource } from "@/hooks/useApiResource";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PlayCircle, Clock, CheckCircle2, Radio, Users } from "lucide-react";

interface LiveSession {
  sessionId: string;
  classId: string;
  className: string;
  section: string;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string | null;
  facultyId: string;
  facultyName: string | null;
  confirmationStatus: string;
  status: "live" | "upcoming" | "ended";
}

interface LiveResponse {
  success: boolean;
  data: {
    live: LiveSession[];
    upcoming: LiveSession[];
    ended: LiveSession[];
    now: string;
  };
}

export function LiveSessionsStrip() {
  const { data, loading } = useApiResource<LiveResponse>(
    "/api/class-sessions/live",
    { ttlMs: 15_000 }, // poll every 15s for near-real-time
  );

  const live = data?.data?.live ?? [];
  const upcoming = data?.data?.upcoming ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Radio className="h-4 w-4 text-rose-600" />
          Live Now
          {live.length > 0 && (
            <span className="animate-pulse bg-rose-500 text-white text-[10px] rounded-full px-1.5 py-0.5">
              {live.length}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="text-xs text-text-muted">Detecting live sessions…</div>
        ) : live.length === 0 ? (
          <div className="text-xs text-text-muted">
            No sessions running right now.
            {upcoming.length > 0 && ` Next: ${upcoming[0]?.startTime} P${upcoming[0]?.periodNo}`}
          </div>
        ) : (
          <div className="space-y-2">
            {live.map((s) => (
              <Link
                key={s.sessionId}
                href={`/class-sessions/${encodeURIComponent(s.sessionId)}`}
                className="flex items-center gap-2 p-2 rounded-lg bg-rose-50 border border-rose-100 hover:bg-rose-100"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold flex items-center gap-1">
                    <PlayCircle className="h-3.5 w-3.5 text-rose-600" />
                    {s.className} · P{s.periodNo}
                  </div>
                  <div className="text-xs text-text-muted">
                    {s.facultyName ?? "Unassigned"} · {s.room ? `Room ${s.room}` : ""} · {s.startTime}–{s.endTime}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-[10px] font-semibold rounded-full px-1.5 py-0.5 ${
                    s.confirmationStatus === "CONFIRMED"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}>
                    {s.confirmationStatus}
                  </div>
                  <div className="text-[10px] text-text-muted">{s.section}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
        {upcoming.length > 0 && live.length > 0 && (
          <div className="mt-2 text-[10px] text-text-muted">
            <Clock className="inline h-3 w-3 mr-1" />
            Next: {upcoming.slice(0, 3).map((s) => `P${s.periodNo} ${s.startTime}`).join(" · ")}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
