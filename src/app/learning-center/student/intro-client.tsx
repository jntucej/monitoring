"use client";

import { useAuthStore } from "@/stores/authStore";
import type { StudentGuideData } from "@/lib/learning-center/student-guide-spec";

/**
 * Intro strip — persona-aware welcome + role scope summary, derived from the
 * parsed student.yaml role record. Client component (reads the auth store for
 * the signed-in user's residential status when present).
 */
export function StudentGuideIntro({ data }: { data: StudentGuideData }) {
  const user = useAuthStore((s) => s.user);
  const residential =
    user?.studentDetails?.studentType ??
    user?.studentDetails?.currentEntryType ??
    null;

  return (
    <section className="rounded-lg border border-border bg-bg-base p-4">
      <h2 className="text-sm font-semibold text-text-primary">About this guide</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">
        <span className="font-medium text-text-primary">{data.role.displayName}</span> · tier{" "}
        {data.role.tier} · persona: {data.role.personas.join(" / ")}.
        {data.role.goals ? <span className="mt-1 block text-xs text-text-muted">Goals: {data.role.goals}</span> : null}
      </p>
      {residential ? (
        <p className="mt-2 rounded-md bg-bg-subtle px-2.5 py-1.5 text-xs text-text-secondary">
          Your signed-in persona: <span className="font-semibold">{residential}</span> — hostel
          modules below are conditional on this.
        </p>
      ) : null}
      <p className="mt-2 text-xs text-text-muted">
        Data source: {data.role.scope}. Modules in scope: {data.role.modules.join(", ")}.
      </p>
    </section>
  );
}
