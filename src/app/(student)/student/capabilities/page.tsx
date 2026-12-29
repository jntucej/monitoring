"use client";

/**
 * /student/capabilities — your own feature flags and quick metrics.
 * Consumes GET /api/student/capabilities.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

interface CapabilitiesPayload {
  studentId: string;
  rollNo: string | null;
  branch: string | null;
  semester: number | null;
  capabilities: Record<string, boolean>;
  metrics: Record<string, number | string>;
  quickActions: Array<{ label: string; href: string; icon?: string }>;
}

export default function CapabilitiesPage() {
  const [data, setData] = useState<CapabilitiesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/capabilities", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load capabilities");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Capabilities</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Your feature flags, quick metrics, and available actions"
        contextLabel="Student Capabilities"
        statusSummary="Static feature-availability flags plus per-student roll, branch, semester, and quick actions."
        why="Flags tell you which student features are active on your account right now."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      {data && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <WidgetBoundary name="capabilities-identity">
            <div className="surface-card p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-2">
                Identity
              </h3>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Student ID</dt>
                  <dd className="text-text-secondary">{data.studentId}</dd>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Roll No</dt>
                  <dd className="text-text-secondary">{data.rollNo ?? "—"}</dd>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Branch</dt>
                  <dd className="text-text-secondary">{data.branch ?? "—"}</dd>
                </div>
                <div className="flex justify-between pb-1">
                  <dt className="text-text-muted">Semester</dt>
                  <dd className="text-text-secondary">
                    {data.semester ?? "—"}
                  </dd>
                </div>
              </dl>
            </div>
          </WidgetBoundary>

          <WidgetBoundary name="capabilities-flags">
            <div className="surface-card p-4 lg:col-span-2">
              <h3 className="text-sm font-semibold text-text-primary mb-2">
                Feature Flags
              </h3>
              <div className="grid gap-2 grid-cols-2 md:grid-cols-3">
                {Object.entries(data.capabilities ?? {}).map(
                  ([key, enabled]) => (
                    <div
                      key={key}
                      className="border border-border/50 rounded p-2 text-xs"
                    >
                      <div className="flex justify-between mb-1">
                        <span className="text-text-muted">
                          {key.replace(/([A-Z])/g, " $1").trim()}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 rounded ${enabled ? "bg-emerald-500/10 text-emerald-700" : "bg-bg-elevated text-text-muted"}`}
                        >
                          {enabled ? "On" : "Off"}
                        </span>
                      </div>
                    </div>
                  ),
                )}
              </div>
            </div>
          </WidgetBoundary>

          <WidgetBoundary name="capabilities-metrics">
            <div className="surface-card p-4 lg:col-span-2">
              <h3 className="text-sm font-semibold text-text-primary mb-2">
                Metrics
              </h3>
              <div className="grid gap-2 grid-cols-2 md:grid-cols-3">
                {Object.entries(data.metrics ?? {}).map(([key, value]) => (
                  <div
                    key={key}
                    className="border border-border/50 rounded p-2 text-xs"
                  >
                    <div className="text-text-muted">
                      {key.replace(/([A-Z])/g, " $1").trim()}
                    </div>
                    <div className="text-text-secondary font-medium">
                      {String(value)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </WidgetBoundary>

          {data.quickActions && data.quickActions.length > 0 && (
            <WidgetBoundary name="capabilities-quick-actions">
              <div className="surface-card p-4 lg:col-span-2">
                <h3 className="text-sm font-semibold text-text-primary mb-2">
                  Quick Actions
                </h3>
                <div className="grid gap-2 grid-cols-2 md:grid-cols-3">
                  {data.quickActions.map((a) => (
                    <a
                      key={a.label}
                      href={a.href}
                      className="border border-border rounded p-3 text-sm hover:bg-bg-base/50"
                    >
                      {a.label}
                    </a>
                  ))}
                </div>
              </div>
            </WidgetBoundary>
          )}
        </div>
      )}

      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
