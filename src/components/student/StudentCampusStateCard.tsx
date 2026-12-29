"use client";

/**
 * StudentCampusStateCard — campus-wide state affecting students.
 * Consumes GET /api/student/state.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Info, CheckCircle2, Building } from "lucide-react";

interface CampusStatePayload {
  campus: {
    status: string;
    mode: string;
    curfew_active: boolean;
    emergency_active: boolean;
    notice: string | null;
    updated_at: string;
  };
}

const STATE_ICONS: Record<string, typeof Info> = {
  normal: CheckCircle2,
  alert: AlertTriangle,
  emergency: AlertTriangle,
  maintenance: Info,
};

export function StudentCampusStateCard() {
  const [data, setData] = useState<CampusStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/state", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load campus state");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const statusTone: Record<string, string> = {
    normal: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25",
    alert: "bg-amber-500/10 text-amber-700 border border-amber-500/25",
    emergency: "bg-rose-500/10 text-rose-700 border border-rose-500/25",
    maintenance: "bg-blue-500/10 text-blue-700 border border-blue-500/25",
  };

  const TheIcon = data ? STATE_ICONS[data.campus.status] || Info : Info;

  return (
    <WidgetBoundary name="campus-state">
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
              <Building className="h-4 w-4" aria-hidden /> Campus State
            </CardTitle>
            <Badge
              variant={
                data.campus.status === "normal" ? "success" : "dayout"
              }
              className="text-[10px]"
            >
              {data.campus.status}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center ${statusTone[data.campus.status] ?? statusTone.normal}`}
              >
                <TheIcon />
              </div>
              <div className="flex-1">
                <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">
                  Campus Mode
                </p>
                <p className="text-sm font-semibold text-text-primary capitalize">
                  {data.campus.mode}
                </p>
              </div>
            </div>

            <div className="grid gap-2 md:grid-cols-2">
              <div className="p-2 rounded border border-border/50 text-center">
                <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wide">
                  Curfew
                </p>
                <p className="text-xs font-semibold">
                  {data.campus.curfew_active ? "Active" : "Inactive"}
                </p>
              </div>
              <div className="p-2 rounded border border-border/50 text-center">
                <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wide">
                  Emergency
                </p>
                <p className="text-xs font-semibold">
                  {data.campus.emergency_active ? "Active" : "Inactive"}
                </p>
              </div>
            </div>

            {data.campus.notice && (
              <div className="p-3 rounded border border-border/50 bg-amber-500/5">
                <p className="text-xs text-amber-700">{data.campus.notice}</p>
              </div>
            )}

            <p className="text-[10px] text-text-muted">
              Updated {new Date(data.campus.updated_at).toLocaleString()}
            </p>
          </CardContent>
        </Card>
      )}
    </WidgetBoundary>
  );
}
