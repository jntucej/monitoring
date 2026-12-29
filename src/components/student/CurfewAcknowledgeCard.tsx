"use client";

/**
 * CurfewAcknowledgeCard — acknowledge curfew status and request extension.
 * Consumes POST /api/student/curfew-acknowledge.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Moon, Clock, ShieldCheck } from "lucide-react";

interface CurfewAcknowledgePayload {
  status: string;
  curfewStart: string;
  curfewEnd: string;
  acknowledged: boolean;
  extensionAvailable: boolean;
}

export function CurfewAcknowledgeCard() {
  const [data, setData] = useState<CurfewAcknowledgePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ackStatus, setAckStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/curfew-acknowledge", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load curfew status");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleAcknowledge = useCallback(async () => {
    setSubmitting(true);
    setAckStatus(null);
    try {
      const res = await fetch("/api/student/curfew-acknowledge", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ acknowledge: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setAckStatus({ ok: true, message: "Curfew acknowledged." });
      setData((prev) => (prev ? { ...prev, acknowledged: true } : null));
    } catch (e) {
      setAckStatus({
        ok: false,
        message: e instanceof Error ? e.message : "Failed to acknowledge",
      });
    } finally {
      setSubmitting(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <WidgetBoundary name="curfew-acknowledge">
      {loading && (
        <div className="h-48 flex items-center justify-center">
          <span className="text-xs text-text-muted">
            Loading curfew status…
          </span>
        </div>
      )}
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
              <Moon className="h-4 w-4 text-action-muted" aria-hidden /> Curfew
              Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`w-2 h-2 rounded-full ${data.acknowledged ? "bg-emerald-500" : "bg-amber-500"}`}
                />
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    {data.acknowledged
                      ? "Curfew acknowledged"
                      : "Curfew not acknowledged"}
                  </p>
                  <p className="text-xs text-text-muted">
                    {data.curfewStart} – {data.curfewEnd}
                  </p>
                </div>
              </div>
              <Badge variant={data.acknowledged ? "success" : "dayout"}>
                {data.acknowledged ? "Acknowledged" : "Pending"}
              </Badge>
            </div>

            {!data.acknowledged && (
              <Button
                onClick={handleAcknowledge}
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Clock className="h-4 w-4 animate-spin" aria-hidden />{" "}
                    Acknowledging…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" aria-hidden /> Acknowledge
                    Curfew
                  </>
                )}
              </Button>
            )}

            {data.extensionAvailable && (
              <div className="pt-2 border-t border-border/50">
                <Badge variant="leave" className="text-xs">
                  Extension available
                </Badge>
              </div>
            )}

            {ackStatus && (
              <div
                className={`pt-2 p-2 rounded text-xs ${ackStatus.ok ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25" : "bg-rose-500/10 text-rose-700 border border-rose-500/25"}`}
              >
                {ackStatus.message}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </WidgetBoundary>
  );
}
