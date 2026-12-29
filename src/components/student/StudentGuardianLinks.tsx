"use client";

/**
 * StudentGuardianLinks — your verified guardian links (next-of-kin).
 * Consumes GET /api/student/guardian.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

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

export function StudentGuardianLinks() {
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

  const statusTone: Record<string, string> = {
    verified: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25",
    pending: "bg-amber-500/10 text-amber-700 border border-amber-500/25",
    rejected: "bg-rose-500/10 text-rose-700 border border-rose-500/25",
  };

  return (
    <WidgetBoundary name="guardian-links">
      {loading && <PageLoading />}
      {error && (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-action-danger">{error}</p>
          </CardContent>
        </Card>
      )}
      {data && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              Your verified guardians
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(data.guardians ?? []).length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-text-secondary">
                  No verified guardians on file.
                </p>
                <p className="mt-1 text-xs text-text-muted">
                  Only verified guardians can act on your behalf for hostel
                  leave and gate passes.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.guardians.map((g) => (
                  <div
                    key={g.id}
                    className="border border-border rounded-xl p-3"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-sm font-semibold text-text-primary">
                          {g.guardianName}
                        </p>
                        <p className="text-xs text-text-muted">
                          {g.guardianRelation} •{" "}
                          {g.isPrimary ? "Primary" : "Secondary"}
                        </p>
                      </div>
                      <Badge
                        variant={
                          g.verificationStatus === "verified"
                            ? "default"
                            : "secondary"
                        }
                      >
                        {g.verificationStatus}
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-xs text-text-muted">
                      <span className="flex items-center gap-1">
                        📱 {g.guardianPhoneLast4 ?? "—"}
                      </span>
                      {g.verifiedAt && (
                        <span className="flex items-center gap-1">
                          ✅ Verified{" "}
                          {new Date(g.verifiedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </WidgetBoundary>
  );
}
