"use client";

/**
 * /student/facility-feedback — submit and view facility feedback.
 * Consumes GET/POST /api/student/facility-feedback.
 */
import { FacilityFeedbackComposer } from "@/components/student/FacilityFeedbackComposer";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function FacilityFeedbackPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Facility Feedback</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Submit feedback about campus facilities and track resolution"
        contextLabel="Facility Feedback"
        statusSummary="Each item shows facility, category, description, status, and resolution date when resolved."
        why="Feedback routes to the facility management team for tracking and resolution."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <FacilityFeedbackComposer />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
