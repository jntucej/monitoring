"use client";

/**
 * /student/mentor — your faculty mentor and advising snapshot.
 * Consumes GET /api/student/mentor.
 */
import { StudentMentorCard } from "@/components/student/StudentMentorCard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function MentorPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Faculty Mentor</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your assigned faculty mentor, advising status, and related attendance snapshot"
        contextLabel="Faculty Mentor"
        statusSummary="Shows your advisor, assignment status, academic year, plus 60-day attendance, open complaints, and advising note count."
        why="Mentors are your first point of contact for academic guidance and leave recommendations."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <StudentMentorCard />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
