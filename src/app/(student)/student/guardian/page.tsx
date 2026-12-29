"use client";

/**
 * /student/guardian — your verified guardian links (next-of-kin).
 * Consumes GET /api/student/guardian.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

interface Guardian {
  id: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhoneLast4: string | null;
  verificationStatus: string;
  isPrimary: boolean;
  verifiedAt: string | null;
}

interface GuardianPayload {
  guardians: Guardian[];
}

export default function GuardianPage() {
  const [data, setData] = useState<GuardianPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/guardian", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load guardians");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Guardians</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your verified guardian links on file"
        contextLabel="Guardian Links"
        statusSummary="Guardians verified with the college can be contacted for emergencies and leave approvals."
        why="Only verified guardians are authorized to act on your behalf for hostel leave and gate passes."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      {data && (
        <WidgetBoundary name="guardians">
          {(data.guardians ?? []).length === 0 ? (
            <div className="surface-card p-8 text-center">
              <p className="text-sm font-medium text-text-primary">
                No verified guardians on file.
              </p>
            </div>
          ) : (
            <div className="surface-card overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-text-muted text-xs uppercase tracking-wide border-b border-border">
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Relation</th>
                    <th className="px-3 py-2">Phone (last 4)</th>
                    <th className="px-3 py-2">Primary</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Verified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {data.guardians.map((g) => (
                    <tr key={g.id} className="border-b border-border/50">
                      <td className="px-3 py-2 text-text-secondary">
                        {g.guardianName}
                      </td>
                      <td className="px-3 py-2 text-text-muted">
                        {g.guardianRelation}
                      </td>
                      <td className="px-3 py-2 text-text-muted">
                        {g.guardianPhoneLast4 ?? "—"}
                      </td>
                      <td className="px-3 py-2">
                        {g.isPrimary ? "Primary" : "Secondary"}
                      </td>
                      <td className="px-3 py-2 text-text-muted">
                        {g.verificationStatus}
                      </td>
                      <td className="px-3 py-2 text-text-muted text-xs">
                        {g.verifiedAt
                          ? new Date(g.verifiedAt).toLocaleDateString()
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </WidgetBoundary>
      )}

      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
