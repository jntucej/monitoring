"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { useResolvedParams } from "@/hooks/useResolvedParams";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Users, Clock, TrendingUp, TrendingDown } from "lucide-react";
import Link from "next/link";

interface FacultyClass {
  classId: string;
  name: string | null;
  section: string;
  year: number;
  room: string | null;
  subjects: string[];
  studentCount: number;
  todayMarked: number;
  todayTotal: number;
}

interface FacResponse {
  success: boolean;
  data: {
    facultyId: string;
    facultyName: string | null;
    classes: FacultyClass[];
  };
}

function FacultyDrillDown({ facultyId }: { facultyId: string }) {
  const { data, loading } = useApiResource<FacResponse>(
    `/api/hod/faculty/${encodeURIComponent(facultyId)}/classes`,
    { ttlMs: 30_000 },
  );

  const fac = data?.data;

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="HOD"
        purpose={fac?.facultyName ? `Viewing all classes taught by ${fac.facultyName}` : "Faculty class overview."}
        why="See what a faculty member is teaching, student counts, and today's attendance across their classes."
        contextLabel={fac?.facultyName ? `${fac.facultyName} — Classes` : "Faculty Classes"}
        statusTone="info"
        statusSummary={fac ? `${fac.classes.length} classes` : "Loading…"}
        primaryAction={{ label: "Faculty Directory", href: "/hod/faculty/directory" }}
        secondaryActions={[{ label: "Back to Dashboard", href: "/hod/dashboard" }]}
      />

      {loading ? (
        <div className="text-sm text-text-muted p-4">Loading faculty classes…</div>
      ) : !fac || fac.classes.length === 0 ? (
        <Card className="p-6 text-sm text-text-muted">
          No classes found for this faculty.
          <div className="mt-2">
            <Link href="/hod/faculty/directory" className="text-indigo-600 hover:underline">← Back to Faculty Directory</Link>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Card className="p-3">
              <div className="text-xs text-text-muted">Classes</div>
              <div className="text-xl font-bold">{fac.classes.length}</div>
            </Card>
            <Card className="p-3">
              <div className="text-xs text-text-muted">Students (total)</div>
              <div className="text-xl font-bold">{fac.classes.reduce((a, c) => a + c.studentCount, 0)}</div>
            </Card>
            <Card className="p-3">
              <div className="text-xs text-text-muted">Today Marked</div>
              <div className="text-xl font-bold">
                {fac.classes.reduce((a, c) => a + c.todayMarked, 0)} / {fac.classes.reduce((a, c) => a + c.todayTotal, 0)}
              </div>
            </Card>
          </div>

          <div className="space-y-2">
            {fac.classes.map((c) => {
              const rate = c.todayTotal > 0 ? Math.round((c.todayMarked / c.todayTotal) * 100) : null;
              return (
                <Card key={c.classId} className="p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-text-primary">
                        {c.name ?? `Class ${c.section}`} · Y{c.year}
                      </div>
                      <div className="text-xs text-text-muted">
                        Room {c.room ?? "—"} · {c.studentCount} students
                      </div>
                    </div>
                    {rate != null ? (
                      <div className={`text-right shrink-0 ${rate < 75 ? "text-rose-600" : "text-emerald-600"}`}>
                        <div className="text-lg font-bold">{rate}%</div>
                        <div className="text-xs">{c.todayMarked}/{c.todayTotal} today</div>
                      </div>
                    ) : (
                      <div className="text-xs text-text-muted shrink-0">No attendance yet</div>
                    )}
                  </div>
                  {rate != null && (
                    <div className="mt-2 h-2 bg-bg-elevated rounded-full overflow-hidden">
                      <div
                        className={`h-full ${rate < 75 ? "bg-rose-500" : "bg-emerald-500"}`}
                        style={{ width: `${rate}%` }}
                      />
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function FacultyDrillDownPage({ params }: { params: Promise<{ id: string }> }) {
  const p = useResolvedParams(params);
  if (!p) return null;
  const facultyId = decodeURIComponent(p.id);
  return (
    <Suspense fallback={<PageLoading />}>
      <FacultyDrillDown facultyId={facultyId} />
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</Suspense>
  );
}
