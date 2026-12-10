// src/app/(student)/student/faculty/[id]/page.tsx
//
// Student-facing faculty profile node. Reachable from:
//   - /student/subject/[code] → "View faculty profile →"
//   - /student/today-class → session card "View subject →" (via subject)
//
// Reads /api/student/faculty-profile?fac=<id> (mocked) and renders the
// record: who's teaching which subject, my attendance against them, and
// the next useful actions. A real record node — not a decorative card.
"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  Clock,
  GraduationCap,
  Mail,
  UserRound,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageLoading } from "@/components/shared/LoadingStates";

interface FacultyProfile {
  facultyId: string;
  name: string;
  designation: string | null;
  department: string | null;
  email: string | null;
  subjects: Array<{ code: string; name: string; sessionsThisTerm: number }>;
  myAttendance: { totalSessions: number; present: number; absent: number; pct: number };
  lastSeen: string | null;
  officeHours: string | null;
  actions: Array<{ key: string; label: string; to: string }>;
}

export default function StudentFacultyProfilePage() {
  const params = useParams();
  const id = params?.id as string;
  const [data, setData] = useState<FacultyProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/faculty-profile?fac=${encodeURIComponent(id)}`);
      const json = await res.json();
      if (json?.success && json.data) setData(json.data);
      else setError(json?.error?.message ?? "Unable to load faculty profile");
    } catch {
      setError("Failed to load faculty profile");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex min-h-96 items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-action-primary" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 text-sm text-action-danger">
        <p>{error ?? "No faculty record available"}</p>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" onClick={() => void load()} className="text-action-primary underline">
            Retry
          </button>
          <Link href="/student/subject/DBMS" className="text-action-primary underline">
            Back to subject
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 space-y-5">
      <div className="flex items-center gap-2">
        <Link href="/student/subject/DBMS" className="text-text-muted hover:text-text-primary">
          <ChevronLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-lg font-bold text-text-primary">{data.name}</h1>
          <p className="text-xs text-text-muted">
            {[data.designation, data.department].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>

      {/* Quick facts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="min-w-0">
          <CardContent className="p-3 space-y-1">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <UserRound className="w-3.5 h-3.5" /> Contact
            </div>
            <p className="text-sm text-text-primary">{data.email ?? "—"}</p>
            {data.officeHours && (
              <div className="flex items-center gap-2 text-xs text-text-muted pt-1">
                <Clock className="w-3.5 h-3.5" /> Office hours
              </div>
            )}
            {data.officeHours && <p className="text-xs text-text-secondary">{data.officeHours}</p>}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardContent className="p-3 space-y-1">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <GraduationCap className="w-3.5 h-3.5" /> My attendance
            </div>
            <p className="text-2xl font-bold text-text-primary">{data.myAttendance.pct}%</p>
            <p className="text-xs text-text-muted">
              {data.myAttendance.present}/{data.myAttendance.totalSessions} present · {data.myAttendance.absent} absent
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardContent className="p-3 space-y-1">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <Mail className="w-3.5 h-3.5" /> Subjects
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.subjects.map((s) => (
                <Badge key={s.code} variant="entry" className="cursor-pointer">
                  {s.code}
                </Badge>
              ))}
            </div>
            <p className="text-xs text-text-muted">{data.subjects.length} subject(s) this term</p>
          </CardContent>
        </Card>
      </div>

      {/* Their subjects — each drills into the subject detail node */}
      <Card>
        <CardHeader>
          <CardTitle>Teaches your subjects</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.subjects.map((s) => (
            <Link
              key={s.code}
              href={`/student/subject/${encodeURIComponent(s.code)}`}
              className="flex items-center justify-between rounded border border-border bg-bg-elevated px-3 py-2 hover:border-action-primary/50 transition-colors"
            >
              <div>
                <p className="text-sm font-medium text-text-primary">{s.name}</p>
                <p className="text-xs text-text-muted">{s.code} · {s.sessionsThisTerm} sessions this term</p>
              </div>
              <ChevronLeft className="w-4 h-4 rotate-180 text-text-muted" />
            </Link>
          ))}
        </CardContent>
      </Card>

      {/* Next useful actions */}
      <div className="flex flex-wrap gap-2">
        {data.actions.map((a) => (
          <Link
            key={a.key}
            href={a.to}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border border-border bg-bg-surface px-3 py-2 text-xs font-semibold text-text-primary transition-all duration-200 hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            {a.label}
          </Link>
        ))}
      </div>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
