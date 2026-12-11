"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";

export default function WorkerPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Mobile Worker Shifts" subtitle="375px shift check-in + task cards" />
      <p className="text-sm text-text-muted">
        Mobile-first worker console. Check-in / check-out, task cards, and
        live shift status. Sized for 375px.
      </p>
    </div>
  );
}
