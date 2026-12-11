"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { PresenceCommandCenter } from "@/components/presence/PresenceCommandCenter";
import { UncategorizedSidePanel } from "@/components/monitoring/UncategorizedSidePanel";

export default function AdminPresencePage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Presence" subtitle="Live campus PRESENT/ABSENT hierarchy + uncategorized triage" />
      <PresenceCommandCenter />
      <UncategorizedSidePanel />
    </div>
  );
}
