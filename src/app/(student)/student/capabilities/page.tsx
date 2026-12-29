"use client";

/**
 * /student/capabilities — capabilities and entitlements available to you.
 * Consumes GET /api/student/capabilities.
 */
import { StudentCapabilitiesGrid } from "@/components/student/StudentCapabilitiesGrid";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function CapabilitiesPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Capabilities</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View capabilities and entitlements available to you as a student"
        contextLabel="Student Capabilities"
        statusSummary="Each capability shows name, category, description, and enabled/disabled state."
        why="Capabilities determine which features and actions are available to you."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <StudentCapabilitiesGrid />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
