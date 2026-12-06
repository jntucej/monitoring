"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { AcademicDayStatus } from "@/components/shared/AcademicDayStatus";

import Link from "next/link";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { EscalationsView } from "./_shared/EscalationsView";
import { LayoutDashboard, Clock, Users, DoorOpen, Siren, BarChart3, Shield, CheckSquare } from "lucide-react";

const tiles = [
  { href: "/supervisor/home", label: "Today", icon: LayoutDashboard },
  { href: "/supervisor/shift/live", label: "Live shift", icon: Clock },
  { href: "/supervisor/shift/handover", label: "Handover", icon: Clock },
  { href: "/supervisor/shift/history", label: "Shift history", icon: Clock },
  { href: "/supervisor/team/workers", label: "Workers", icon: Users },
  { href: "/supervisor/team/shifts", label: "Assignments", icon: Users },
  { href: "/supervisor/team/posts", label: "Guard posts", icon: Shield },
  { href: "/supervisor/team/curfew", label: "Curfew", icon: Users },
  { href: "/supervisor/gates/live", label: "Gates live", icon: DoorOpen },
  { href: "/supervisor/gates/monitoring", label: "Monitoring", icon: DoorOpen },
  { href: "/supervisor/gates/activity", label: "Activity", icon: DoorOpen },
  { href: "/supervisor/gates/wall", label: "Wall", icon: DoorOpen },
  { href: "/supervisor/response/escalations", label: "Escalations", icon: Siren },
  { href: "/supervisor/response/incidents", label: "Incidents", icon: Siren },
  { href: "/supervisor/response/exceptions", label: "Exceptions", icon: Siren },
  { href: "/supervisor/security", label: "Security ops", icon: Shield },
  { href: "/supervisor/security/presence", label: "Presence history", icon: Shield },
  { href: "/supervisor/reports", label: "Reports", icon: BarChart3 },
  { href: "/supervisor/hierarchy", label: "Hierarchy", icon: LayoutDashboard },
  { href: "/supervisor/profile", label: "Profile", icon: Users },
];

export default function ApprovalsPage() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Primary supervisory command plane for gate operations, security escalations, and guard shifts"
        contextLabel="Supervisory Desk"
        statusSummary="Triage pending frontline gate escalations, review shift handovers, and coordinate guard deployments."
        why="The supervisory command desk centralizes immediate actionable approvals, guard assignments, and active gate escalations."
        primaryAction={{ label: "Shift Handover", href: "/supervisor/shift/handover" }}
        secondaryAction={{ label: "Active Gates", href: "/supervisor/gates/live" }}
      />
      <AcademicDayStatus />
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
        {tiles.map(t => {
          const Icon = t.icon;
          return (
            <Link key={t.href} href={t.href} className="flex items-center gap-2 rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm hover:bg-bg-elevated transition">
              <Icon className="h-4 w-4 text-action-primary shrink-0" />
              <span className="truncate">{t.label}</span>
            </Link>
          );
        })}
      </div>
      <EscalationsView />      <DrillDownNav links={ [
  { href: "/supervisor", label: "Home" },
] } />

    </div>
  );
}
