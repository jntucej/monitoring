import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { CampusHub } from "@/components/student/CampusHub";

export default function CampusPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CampusHub />
      <DrillDownNav
        links={[
          { href: "/student/my-events", label: "My events", desc: "Registered campus events" },
          { href: "/student/calendar", label: "Calendar", desc: "Academic calendar" },
          { href: "/student/services", label: "Services", desc: "Campus wayfinding" },
          { href: "/student/dashboard", label: "Home", desc: "Back to dashboard" },
        ]}
      />
    </Suspense>
  );
}
