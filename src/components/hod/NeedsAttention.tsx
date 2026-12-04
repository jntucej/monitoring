"use client";

import { useApiResource } from "@/hooks/useApiResource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Calendar, UserMinus, BookOpen, TrendingDown,
  AlertTriangle, Clock, CheckCircle2, ArrowRight,
} from "lucide-react";

interface NeedsAttentionItem {
  id: string;
  type: "class" | "leave" | "exam" | "complaint" | "conflict" | "upcoming";
  title: string;
  sub?: string;
  severity?: "high" | "medium" | "low";
  time?: string;
}

export function NeedsAttention() {
  const { data: schedule } = useApiResource<{
    data: { schedule: Array<{ subject: string; section: string; dayOfWeek?: number; periodNumber?: number; facultyName?: string; completionStatus?: string }> };
  }>("/api/hod/schedule", { ttlMs: 60_000 });

  const { data: complaints } = useApiResource<{
    data: { items?: Array<{ id: string; subject: string; status: string; severity?: string; date?: string }> };
  }>("/api/complaints?status=OPEN", { ttlMs: 60_000 });

  const { data: pulse } = useApiResource<{
    data: { deptPulse?: { attendance?: { todayRate?: number | null; delta?: number | null } } };
  }>("/api/hod/os/state", { ttlMs: 60_000 });

  const items: NeedsAttentionItem[] = [];

  // 1. Today's classes (only Mon-Sat)
  const today = new Date().getDay(); // 0=Sun..6=Sat
  const todayClasses = (schedule?.data?.schedule ?? []).filter((c) => (c.dayOfWeek ?? 0) === today);
  if (todayClasses.length > 0) {
    items.push({
      id: "classes-today",
      type: "class",
      title: `${todayClasses.length} classes today`,
      sub: todayClasses.slice(0, 3).map((c) => c.subject).join(" · ") + (todayClasses.length > 3 ? "…" : ""),
      severity: "low",
    });
  }

  // 2. Open complaints in the dept
  const openComplaints = complaints?.data?.items ?? [];
  if (openComplaints.length > 0) {
    items.push({
      id: "complaints-open",
      type: "complaint",
      title: `${openComplaints.length} open complaint${openComplaints.length > 1 ? "s" : ""}`,
      sub: openComplaints.slice(0, 2).map((c) => c.subject).join(" · "),
      severity: "high",
      time: openComplaints[0]?.date,
    });
  }

  // 3. Attendance drop warning
  const todayRate = pulse?.data?.deptPulse?.attendance?.todayRate;
  const delta = pulse?.data?.deptPulse?.attendance?.delta;
  if (todayRate != null && todayRate < 75) {
    items.push({
      id: "attendance-low",
      type: "exam",
      title: `Attendance at ${todayRate}% — below 75% threshold`,
      sub: `${todayClasses.length} classes affected today`,
      severity: "high",
    });
  } else if (delta != null && delta < -5) {
    items.push({
      id: "attendance-drop",
      type: "exam",
      title: `Attendance down ${Math.abs(delta)}% this week`,
      sub: "Check which sections are underperforming",
      severity: "medium",
    });
  }

  // 4. Exam readiness
  if (todayRate != null && todayRate > 80) {
    items.push({
      id: "exam-ready",
      type: "exam",
      title: "Dept attendance healthy",
      sub: `${todayRate}% today — exam eligibility on track`,
      severity: "low",
    });
  }

  // Render
  if (items.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> All Clear
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-text-muted">No items need your immediate attention.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-500" /> Needs Your Attention
          <span className="text-xs font-normal text-text-muted">({items.length})</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-3 p-2 rounded-lg border border-border">
              <div className={`h-2 w-2 rounded-full shrink-0 ${
                item.severity === "high" ? "bg-rose-500" : item.severity === "medium" ? "bg-amber-500" : "bg-emerald-500"
              }`} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{item.title}</div>
                {item.sub && <div className="text-xs text-text-muted truncate">{item.sub}</div>}
              </div>
              {item.time && <span className="text-xs text-text-muted shrink-0">{item.time}</span>}
              <ArrowRight className="h-4 w-4 text-text-muted shrink-0" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
