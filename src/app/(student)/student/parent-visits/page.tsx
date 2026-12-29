"use client";

/**
 * /student/parent-visits — request and view parent visit slots.
 * Consumes GET/POST /api/student/parent-visits.
 */
import { ParentVisitBookings } from "@/components/student/ParentVisitBookings";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function ParentVisitsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Parent Visits</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Book a visit slot for your parents/guardians and view booking history"
        contextLabel="Parent Visit Bookings"
        statusSummary="Each booking shows visitor, relation, date, slot, hostel block, QR token, and status."
        why="Approved visits generate a QR pass for the gate scanner; rejections show a reason."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <ParentVisitBookings />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
