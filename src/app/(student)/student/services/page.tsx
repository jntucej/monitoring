"use client";

/**
 * /student/services — static wayfinding + direct statutory channels.
 */
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { StudentServices } from "@/components/student/StudentServices";

export default function StudentServicesPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4">
        <StudentServices />
        <DrillDownNav
          links={[
            { href: "/student/campus", label: "Campus feed", desc: "Events and communities" },
            { href: "/student/knowledge", label: "Knowledge", desc: "Policies and FAQs" },
            { href: "/student/complaints", label: "Complaints", desc: "Raise a ticket" },
            { href: "/student/dashboard", label: "Home", desc: "Back to dashboard" },
          ]}
        />
      </div>
    </Suspense>
  );
}
