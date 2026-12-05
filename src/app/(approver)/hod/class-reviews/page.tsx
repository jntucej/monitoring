"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DeptClassReviewsCard } from "@/components/hod/DeptClassReviewsCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Star, Users, BarChart3 } from "lucide-react";

export default function HodClassReviewsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Review student feedback on class sessions across your department."
          why="Class reviews surface teaching quality signals per faculty and per class."
          contextLabel="Class Reviews"
          statusTone="info"
          statusSummary="Dept roll-up of student class-session reviews."
          primaryAction={{ label: "Today Overview", href: "/hod/home" }}
          secondaryActions={[{ label: "Reports", href: "/hod/reports" }]}
        />
        <div className="grid grid-cols-1 gap-4">
          <DeptClassReviewsCard />
        </div>
        <Card className="p-4">
          <CardHeader className="p-0 mb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <BarChart3 className="h-4 w-4" /> How to read this
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 text-xs text-text-muted space-y-1">
            <p>· Overall avg is the average rating across all student reviews in your department.</p>
            <p>· "By faculty" shows the top faculty by review volume, with their average rating.</p>
            <p>· Reviews are attributed to the faculty who taught the session; students submit one review per session.</p>
            <p>· Faculty can reply to individual reviews from their own dashboard.</p>
          </CardContent>
        </Card>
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
