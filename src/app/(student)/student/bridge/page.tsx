"use client";

/**
 * /student/bridge — the 3-tab Authority Bridge (Class Feed / @agent / Private Vault).
 * All data comes from /api/student/state + /api/agent/llm-circuit + /api/bot/chat.
 */
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { StudentAuthorityBridge } from "@/components/student/StudentAuthorityBridge";

export default function StudentBridgePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentAuthorityBridge />
      <DrillDownNav
        links={[
          { href: "/chat", label: "Group Chat & Bot", desc: "Class group, stickers, @bot" },
          { href: "/student/complaints", label: "Complaints", desc: "Tickets and follow-ups" },
          { href: "/student/anti-ragging", label: "Anti-ragging", desc: "Report or track a case" },
          { href: "/student/notifications", label: "Notices", desc: "Campus announcements" },
          { href: "/student/dashboard", label: "Home", desc: "Back to dashboard" },
        ]}
      />
    </Suspense>
  );
}
