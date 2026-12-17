"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Clock, Star, TrendingDown, TrendingUp, Shield, XCircle, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { useResolvedParams } from "@/hooks/useResolvedParams";

interface MemberPerf {
  id: string;
  name: string;
  roll: string;
  role: string;
  department: string | null;
  year?: number | null;
  section?: string | null;
  totalClasses: number;
  present: number;
  absent: number;
  late: number;
  attendanceRate: number | null;
  avgReviewRating: number | null;
  reviewCount: number;
  status: string;
}

export default function HodMemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = useResolvedParams(params);
  if (!p) return null;
  const memberId = decodeURIComponent(p.id);
  const [member, setMember] = useState<MemberPerf | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/students?search=${encodeURIComponent(memberId)}`, {
          headers: { ...getAuthHeaders() },
        });
        const json = await res.json().catch(() => ({}));
        const data = json.data ?? json;
        const rows = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : Array.isArray(data?.students) ? data.students : [];
        const found = rows.find((r: MemberPerf) => r.id === memberId);
        if (found) {
          setMember({ ...found, totalClasses: 0, present: 0, absent: 0, late: 0, attendanceRate: null, avgReviewRating: null, reviewCount: 0 });
        }
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    })();
  }, [memberId]);

  const { data: perf } = useApiResource<{
    data: { members: MemberPerf[] };
  }>(
    `/api/hod/attendance/performance?search=${encodeURIComponent(memberId)}&role=${member?.role ?? "student"}`,
    { ttlMs: 30_000, enabled: member !== null },
  );
  const perfRow = perf?.data?.members?.find((m) => m.id === memberId) ?? null;

  if (loading) return <div className="text-sm text-text-muted p-4">Loading member…</div>;

  const m = perfRow ?? member;

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="HOD"
        purpose={m?.name ? `Individual performance: ${m.name}` : "Member detail"}
        why="Attendance, reviews, status — everything in one place for a single member."
        contextLabel={m?.name ?? "Member"}
        statusTone="info"
        statusSummary={m?.attendanceRate != null ? `${m.attendanceRate}% attendance` : "Loading…"}
        primaryAction={{ label: "Attendance & Performance", href: "/hod/attendance" }}
        secondaryActions={[{ label: "Dashboard", href: "/hod/dashboard" }]}
      />

      {m && (
        <>
          <Card className="p-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-indigo-100 flex items-center justify-center text-xl font-bold text-indigo-700">
                {m.name?.charAt(0)}
              </div>
              <div>
                <h1 className="text-xl font-bold">{m.name}</h1>
                <p className="text-sm text-text-muted">{m.roll} · {m.role} · {m.department ?? "—"}</p>
                <div className="flex gap-2 pt-1">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    m.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                  }`}>{m.status}</span>
                  {m.role === "faculty" && m.avgReviewRating != null && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                      <Star className="inline h-3 w-3 mr-1" /> {m.avgReviewRating.toFixed(1)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card className="p-3">
              <div className="text-xs text-text-muted">Attendance Rate</div>
              <div className={`text-2xl font-bold ${m.attendanceRate != null && m.attendanceRate < 75 ? "text-rose-600" : "text-emerald-600"}`}>
                {m.attendanceRate != null ? `${m.attendanceRate}%` : "—"}
              </div>
            </Card>
            <Card className="p-3">
              <div className="text-xs text-text-muted">Present</div>
              <div className="text-2xl font-bold text-emerald-600">{m.present}</div>
            </Card>
            <Card className="p-3">
              <div className="text-xs text-text-muted">Absent</div>
              <div className="text-2xl font-bold text-rose-600">{m.absent}</div>
            </Card>
            <Card className="p-3">
              <div className="text-xs text-text-muted">Late</div>
              <div className="text-2xl font-bold text-amber-600">{m.late}</div>
            </Card>
          </div>

          {m.role === "faculty" && m.reviewCount > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Star className="h-4 w-4 text-amber-500" /> Review Ratings
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4">
                  <div className="text-3xl font-bold text-amber-600">{m.avgReviewRating?.toFixed(1)}</div>
                  <div className="text-xs text-text-muted">{m.reviewCount} total reviews</div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex gap-2">
            <Link href={`/hod/attendance`} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary hover:bg-bg-elevated">
              ← Back to Performance
            </Link>
            <Link href="/hod/dashboard" className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary hover:bg-bg-elevated">
              Dashboard
            </Link>
          </div>
        </>
      )}
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</div>
  );
}
