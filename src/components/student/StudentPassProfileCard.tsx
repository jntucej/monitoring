"use client";

/**
 * StudentPassProfileCard — your active pass and QR credentials.
 * Consumes GET /api/student/pass-profile.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CreditCard, RefreshCw, ShieldCheck } from "lucide-react";

interface PassProfilePayload {
  pass: {
    id: string;
    type: string;
    status: string;
    valid_from: string;
    valid_to: string;
    qr_token: string | null;
    zones: string[];
    remaining_uses: number | null;
  } | null;
}

export function StudentPassProfileCard() {
  const [data, setData] = useState<PassProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/pass-profile", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load pass profile");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/student/pass-profile", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to refresh pass");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const statusTone: Record<string, string> = {
    active: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25",
    expired: "bg-rose-500/10 text-rose-700 border border-rose-500/25",
    pending: "bg-amber-500/10 text-amber-700 border border-amber-500/25",
    revoked: "bg-bg-elevated text-text-muted border border-border",
  };

  return (
    <WidgetBoundary name="pass-profile">
      {loading && <PageLoading />}
      {error && (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-action-danger">{error}</p>
          </CardContent>
        </Card>
      )}
      {data && data.pass && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CreditCard className="h-4 w-4" aria-hidden /> Pass Profile
            </CardTitle>
            <Badge
              variant={data.pass.status === "active" ? "success" : "dayout"}
              className="text-[10px]"
            >
              {data.pass.status}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted uppercase tracking-wide">
                  Pass Type
                </p>
                <p className="text-sm font-semibold text-text-primary">
                  {data.pass.type}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-text-muted uppercase tracking-wide">
                  Remaining Uses
                </p>
                <p className="text-sm font-semibold text-text-primary">
                  {data.pass.remaining_uses ?? "∞"}
                </p>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="p-3 rounded-xl border border-border/50 bg-bg-elevated/50">
                <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wide">
                  Valid From
                </p>
                <p className="text-xs text-text-secondary">
                  {new Date(data.pass.valid_from).toLocaleDateString()}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-border/50 bg-bg-elevated/50">
                <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wide">
                  Valid To
                </p>
                <p className="text-xs text-text-secondary">
                  {new Date(data.pass.valid_to).toLocaleDateString()}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border/50 bg-bg-elevated/50">
              <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wide">
                Access Zones
              </p>
              <div className="flex flex-wrap gap-1 mt-1">
                {data.pass.zones.map((z) => (
                  <span
                    key={z}
                    className="px-2 py-0.5 rounded text-[10px] font-semibold border border-border/50 bg-bg-base text-text-secondary"
                  >
                    {z}
                  </span>
                ))}
              </div>
            </div>

            {data.pass.qr_token && (
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-3 w-3 text-action-success"
                  aria-hidden
                />
                <p className="text-xs text-text-muted truncate">
                  QR Token: {data.pass.qr_token.slice(-8)}…
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleRefresh}
                  disabled={refreshing}
                >
                  {refreshing ? (
                    <RefreshCw className="h-3 w-3 animate-spin" aria-hidden />
                  ) : (
                    <RefreshCw className="h-3 w-3" aria-hidden />
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      {data && !data.pass && (
        <Card>
          <CardContent className="p-6 text-center">
            <p className="text-sm text-text-secondary">
              No active pass on file.
            </p>
          </CardContent>
        </Card>
      )}
    </WidgetBoundary>
  );
}
