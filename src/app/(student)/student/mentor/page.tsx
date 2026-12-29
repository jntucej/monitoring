"use client";

/**
 * /student/mentor — your assigned faculty mentor and a snapshot of progress.
 * Consumes GET /api/student/mentor. Renders StudentMentorCard.
 */
import { StudentMentorCard } from "@/components/student/StudentMentorCard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function MentorPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Faculty Mentor</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your assigned faculty mentor and a light snapshot of progress"
        contextLabel="Faculty Mentor"
        statusSummary="The card shows your mentor's name, department, assignment status, and a 60-day attendance snapshot — never note content."
        why="Your mentor is your first point of contact for academic guidance and leave support."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <StudentMentorCard />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
