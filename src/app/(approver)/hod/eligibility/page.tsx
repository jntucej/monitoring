"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useHodOsState } from "@/hooks/useHodOsState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart3, CheckCircle2, AlertTriangle, XCircle, Users } from "lucide-react";

export default function HodEligibilityPage() {
  const { state, loading, error } = useHodOsState();
  const eligibility = state?.deptSummary?.eligibility ?? { eligible: 0, condonationRequired: 0, detained: 0, total: 0, hasAttendanceData: false };
  const sections = state?.deptSummary?.sections ?? [];

  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Review student eligibility health across your department."
          why="Eligibility is based on attendance records; safe/condonation/detained thresholds determine exam eligibility."
          contextLabel="Eligibility Health"
          statusTone="info"
          statusSummary={eligibility.hasAttendanceData ? `${eligibility.eligible} safe · ${eligibility.condonationRequired} condonation · ${eligibility.detained} detained` : "No attendance data yet"}
          primaryAction={{ label: "Today Overview", href: "/hod/home" }}
          secondaryActions={[{ label: "Dashboard", href: "/hod/dashboard" }]}
        />
        {loading && <div className="text-sm text-text-muted p-4">Loading eligibility…</div>}
        {error && <div className="text-sm text-text-muted p-4">No eligibility data available.</div>}
        {!loading && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Card>
                <CardHeader><CardTitle className="text-xs font-medium flex items-center gap-2"><CheckCircle2 className="h-3 w-3 text-emerald-600" /> Safe</CardTitle></CardHeader>
                <CardContent><span className="text-2xl font-bold text-emerald-600">{eligibility.eligible}</span><p className="text-xs text-text-muted">Eligible for exams</p></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-xs font-medium flex items-center gap-2"><AlertTriangle className="h-3 w-3 text-amber-600" /> Condonation</CardTitle></CardHeader>
                <CardContent><span className="text-2xl font-bold text-amber-600">{eligibility.condonationRequired}</span><p className="text-xs text-text-muted">Needs condonation</p></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-xs font-medium flex items-center gap-2"><XCircle className="h-3 w-3 text-rose-600" /> Detained</CardTitle></CardHeader>
                <CardContent><span className="text-2xl font-bold text-rose-600">{eligibility.detained}</span><p className="text-xs text-text-muted">Detained</p></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-xs font-medium flex items-center gap-2"><Users className="h-3 w-3 text-indigo-600" /> Total</CardTitle></CardHeader>
                <CardContent><span className="text-2xl font-bold text-indigo-600">{eligibility.total}</span><p className="text-xs text-text-muted">Students tracked</p></CardContent>
              </Card>
            </div>

            {eligibility.hasAttendanceData && eligibility.total > 0 && (
              <Card className="p-4">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <BarChart3 className="h-4 w-4" /> Eligibility Distribution
                </h3>
                <div className="flex h-4 overflow-hidden rounded-full bg-bg-elevated">
                  <div className="bg-emerald-500" style={{ width: `${Math.round((eligibility.eligible / eligibility.total) * 100)}%` }} />
                  <div className="bg-amber-500" style={{ width: `${Math.round((eligibility.condonationRequired / eligibility.total) * 100)}%` }} />
                  <div className="bg-rose-500" style={{ width: `${Math.round((eligibility.detained / eligibility.total) * 100)}%` }} />
                </div>
                <div className="flex items-center gap-4 mt-2 text-xs text-text-muted">
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Safe</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> Condonation</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> Detained</span>
                </div>
              </Card>
            )}

            {sections.length > 0 && (
              <Card className="p-4">
                <h3 className="text-sm font-semibold mb-3">Sections</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {sections.map((s) => (
                    <div key={`${s.year}-${s.section}`} className="rounded-lg border border-border p-3">
                      <p className="text-sm font-medium text-text-primary">Year {s.year} · {s.section}</p>
                      <p className="text-xs text-text-secondary">{s.students} students</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}
      </div>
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
