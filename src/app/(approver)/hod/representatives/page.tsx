"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import Link from "next/link";

interface ClassRow {
  id: string;
  name: string | null;
  section: string;
  year: number;
}

export default function HodRepresentativesPage() {
  const { data, loading } = useApiResource<{ data: ClassRow[] }>("/api/classes", { ttlMs: 30_000 });
  const classes = Array.isArray(data?.data) ? data.data : [];

  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Manage Class Representatives (CR) and In-Charge Representatives (ICR) for each class."
          why="HODs appoint one CR and one ICR per gender (Boys/Girls) per class for balanced representation."
          contextLabel="Class Representatives"
          statusTone="info"
          statusSummary={`${classes.length} classes in your department`}
          primaryAction={{ label: "Classes", href: "/hod/classes" }}
          secondaryActions={[{ label: "Schedule", href: "/hod/schedule" }]}
        />

        {loading && classes.length === 0 ? (
          <div className="text-sm text-text-muted p-4">Loading classes…</div>
        ) : classes.length === 0 ? (
          <div className="text-sm text-text-muted p-4">No classes yet. Create one first.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {classes.map((c) => (
              <div key={c.id} className="rounded-xl border border bg-surface p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">{c.name ?? `Class ${c.section}`}</div>
                    <div className="text-xs text-text-muted">Year {c.year} · Section {c.section}</div>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/hod/classes/${encodeURIComponent(c.id)}/representatives`}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700"
                    >
                      Assign reps
                    </Link>
                    <Link
                      href={`/hod/classes/${encodeURIComponent(c.id)}/teacher`}
                      className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-primary hover:bg-bg-elevated"
                    >
                      Assign teacher
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Suspense>
  );
}
