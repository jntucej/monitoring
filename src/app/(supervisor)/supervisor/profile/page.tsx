"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { ProfileView } from "../_shared/ProfileView";

export default function ProfilePage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Profile" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Manage supervisor credentials, contact information, and duty preferences"
        contextLabel="Supervisor Profile"
        statusSummary="Review your supervisor account details, assigned guard zones, and security authority credentials."
        why="Supervisor contact details are published to gate operators for instant dispatch and emergency communication."
        primaryAction={{ label: "Guard Shifts", href: "/supervisor/team/shifts" }}
        secondaryAction={{ label: "Supervisory Desk", href: "/supervisor" }}
      />
      <ProfileView />
      <DrillDownNav links={ [
  { href: "/supervisor", label: "Home" },
  { href: "/supervisor/team/workers", label: "Workers" },
] } />
</div>
  );
}
