"use client";

/**
 * StudentMentorCard — the student's side of the faculty mentor relationship.
 *
 * Faculty already manage their mentees; students previously had no view of
 * who their mentor was. This card reads /api/student/mentor (own row only)
 * and shows the advisor, the assignment status, and a light snapshot:
 * 60-day attendance, open complaints, and how many advising notes exist.
 * Note content is deliberately never shown.
 */
import {
  Building2,
  CalendarDays,
  Loader2,
  Mail,
  MessageSquare,
  StickyNote,
  UserRound,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApiResource } from "@/hooks/useApiResource";

interface MentorPayload {
  success: boolean;
  data: {
    mentor: {
      assignmentId: string;
      status: string;
      academicYear: number | null;
      id: string;
      name: string;
      email: string | null;
      department: string | null;
    } | null;
    stats: {
      attendancePct: number | null;
      openComplaints: number;
      advisingNotes: number;
    };
  };
}

export function StudentMentorCard() {
  const { data, loading } = useApiResource<MentorPayload>("/api/student/mentor", {
    ttlMs: 60_000,
  });

  const mentor = data?.data?.mentor ?? null;
  const stats = data?.data?.stats;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <UserRound className="h-4 w-4 text-action-primary" aria-hidden />
          Your faculty mentor
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
            Loading your mentor…
          </div>
        ) : !mentor ? (
          <div className="text-sm text-text-secondary">
            <p className="font-medium text-text-primary">No mentor assigned yet</p>
            <p className="mt-1 text-xs text-text-muted">
              Your department assigns a faculty advisor to each student. Until then, raise
              academic questions in the class feed.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text-primary">{mentor.name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-text-muted">
                  {mentor.department && (
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5" aria-hidden />
                      {mentor.department.toUpperCase()}
                    </span>
                  )}
                  {mentor.academicYear && (
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                      AY {mentor.academicYear}
                    </span>
                  )}
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-action-success">
                    {mentor.status}
                  </span>
                </div>
              </div>
              {mentor.email && (
                <a
                  href={`mailto:${mentor.email}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-text-primary hover:bg-[var(--bg-raised)]"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden />
                  Email
                </a>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-border bg-bg-surface p-2.5 text-center">
                <div className="text-base font-bold text-text-primary">
                  {stats?.attendancePct != null ? `${stats.attendancePct}%` : "—"}
                </div>
                <div className="text-[10px] uppercase tracking-wide text-text-muted">60-day attendance</div>
              </div>
              <div className="rounded-lg border border-border bg-bg-surface p-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-base font-bold text-text-primary">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden />
                  {stats?.openComplaints ?? 0}
                </div>
                <div className="text-[10px] uppercase tracking-wide text-text-muted">Open complaints</div>
              </div>
              <div className="rounded-lg border border-border bg-bg-surface p-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-base font-bold text-text-primary">
                  <StickyNote className="h-3.5 w-3.5" aria-hidden />
                  {stats?.advisingNotes ?? 0}
                </div>
                <div className="text-[10px] uppercase tracking-wide text-text-muted">Advising notes</div>
              </div>
            </div>

            <p className="text-xs text-text-muted">
              Your mentor can see your attendance and open complaints so they can help early. Advising
              note content stays private to the faculty.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
