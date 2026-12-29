"use client";

/**
 * /student/security-presence — request security presence at your location.
 * Consumes POST /api/student/security-presence.
 */
import { RequestSecurityPresence } from "@/components/student/RequestSecurityPresence";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function SecurityPresencePage() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Security Presence</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Request security presence at your location; finds the nearest active guard within radius"
        contextLabel="Request Security Presence"
        statusSummary="Submits your coordinates and radius; the nearest active guard (updated within 5 minutes) is assigned, otherwise the request stays open."
        why="Use when you need security escort or assistance on campus."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <RequestSecurityPresence />
      <DrillDownNav
        links={[
          { href: "/student/sos", label: "SOS" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
