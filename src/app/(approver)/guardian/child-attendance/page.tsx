"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, lazy, useState, useEffect } from "react";
import Link from "next/link";
import { ChildWeeklyActivity } from "@/components/parent/ChildWeeklyActivity";
import { ChildStatus } from "@/components/parent/ChildStatus";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";
import {
  BarChart3,
  RefreshCcw
} from "lucide-react";

const ChildActivityReviewPanel = lazy(
  () => import("@/components/parent/ChildActivityReviewPanel")
);

function ChildAttendanceInner() {
  const [reviewChildId, setReviewChildId] = useState<string | null>(null);

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      <header>
        <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
          <BarChart3 className="size-6 shrink-0 text-action-primary" aria-hidden="true" />
          Child Attendance
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          7-day gate activity summary for your wards
        </p>
      </header>

      <ContextSituationBar
        roleLabel="Student Guardian / Parent"
        purpose="Review weekly gate check-in patterns, curfew compliance, and activity heatmaps for wards."
        why="Auditing historical check-ins helps ensure wards maintain timely arrivals and meet campus residential curfews."
        contextLabel="Attendance & Gate Activity"
        statusTone="info"
        statusSummary="Monitor 7-day attendance trends, recent gate in/out scans, and period heatmaps."
        primaryAction={{ label: "Ward Status", href: "/guardian/child-status" }}
        secondaryAction={{ label: "Movement Records", href: "/guardian/movement-info" }}
      />

      <WidgetBoundary title="Ward Status">
        <ChildStatus />
      </WidgetBoundary>

      <WidgetBoundary title="Weekly Gate Activity">
        <ChildWeeklyActivity />
      </WidgetBoundary>

      {/* Period review + heatmap for each linked child */}
      <Suspense fallback={<PageLoading />}>
        {reviewChildId ? (
          <WidgetBoundary title="Activity Review">
            <ChildActivityReviewPanel childId={reviewChildId} />
          </WidgetBoundary>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-bg-surface p-5 text-center">
            <p className="text-sm text-text-muted">
              Pick a child below to open their period review &amp; heatmap.
            </p>
            <ChildSelector onPick={setReviewChildId} />
          </div>
        )}
      </Suspense>
    </div>
  );
}

/**
 * Lightweight child picker — loads linked children and exposes a
 * button per child to drive the review panel.
 */
function ChildSelector({ onPick }: { onPick: (id: string) => void }) {
  const [children, setChildren] = useState<Array<{ id: string; name: string }>>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const authUser = useAuthStore.getState().user;
        const parentId = authUser?.id;
        if (!parentId) { setLoaded(true); return; }
        const res = await fetch(`/api/students?parentId=${parentId}`, {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (cancelled) return;
        if (!res.ok) {
          setError(`Could not load linked children (HTTP ${res.status}).`);
          setLoaded(true);
          return;
        }
        const json = await res.json().catch(() => null);
        const kids = Array.isArray(json?.data) ? json.data : [];
        setChildren(
          kids.map((k: { id?: string; uniqueId?: string; fullName?: string; name?: string }) => ({
            id: k.id ?? k.uniqueId ?? "",
            name: k.fullName ?? k.name ?? "Child",
          })).filter((k: { id: string }) => k.id)
        );
      } catch {
        setError("Network error — check your connection and try again.");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!loaded) return <PageLoading />;
  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
        <p className="text-sm text-amber-800">{error}</p>
        <button
          onClick={() => { setLoaded(false); setError(null); }}
          className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:text-action-primary/80"
        >
          <RefreshCcw className="w-3 h-3" /> Retry
        </button>
      </div>
    );
  }
  if (children.length === 0)
    return (
      <div className="surface-card mt-3 space-y-2 bg-bg-surface p-6 text-center">
        <p className="text-sm font-semibold text-text-secondary">No linked children found</p>
        <p className="text-xs text-text-muted">No student profiles are associated with your guardian account.</p>
        <div className="pt-2">
          <Link
            href="/guardian/contact-info"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-transparent bg-action-primary px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Update Contact Details
          </Link>
        </div>
      </div>
    );

  return (
    <div className="mt-3 flex flex-wrap justify-center gap-2">
      {children.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onPick(c.id)}
          className="min-h-11 rounded-lg border border-border bg-bg-elevated px-4 text-sm font-semibold text-text-primary hover:border-action-primary hover:text-action-primary"
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}

export default function ChildAttendancePage() {
  return (
    <AuthGuard allowedRoles={["guardian", "parent", "admin", "sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <ChildAttendanceInner />
      </Suspense>
      <DrillDownNav links={[
        { href: "/guardian", label: "Approvals" },
        { href: "/guardian", label: "Today" },
      ]} />
    </AuthGuard>
  );
}
