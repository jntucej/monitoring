"use client";

/**
 * /student/pass-profile — your active pass and QR credentials.
 * Consumes GET /api/student/pass-profile.
 */
import { StudentPassProfileCard } from "@/components/student/StudentPassProfileCard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function PassProfilePage() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Pass Profile</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your active pass, access zones, remaining uses, and QR token"
        contextLabel="Pass Profile"
        statusSummary="Pass type, validity window, access zones, remaining uses, and QR token for gate scanning."
        why="Your pass is your campus access credential; keep it active and valid."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <StudentPassProfileCard />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
