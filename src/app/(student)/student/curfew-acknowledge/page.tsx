"use client";

/**
 * /student/curfew-acknowledge — acknowledge a curfew violation and state expected return.
 * Consumes POST /api/student/curfew-acknowledge.
 */
import { useCallback, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CurfewAcknowledgePage() {
  const [expectedMinutes, setExpectedMinutes] = useState("15");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      setStatus(null);
      setError(null);
      try {
        const res = await fetch("/api/student/curfew-acknowledge", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedMinutes: Math.max(
              1,
              Math.min(120, Number(expectedMinutes) || 15),
            ),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success)
          throw new Error(json.error?.message ?? `HTTP ${res.status}`);
        setStatus({
          ok: true,
          message:
            json.data?.message ??
            "Curfew acknowledged. Your warden has been notified.",
        });
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Failed to acknowledge curfew",
        );
      } finally {
        setSubmitting(false);
      }
    },
    [expectedMinutes],
  );

  return (
    <div className="mx-auto w-full max-w-lg px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">
        Curfew Acknowledge
      </h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Acknowledge a curfew violation (late arrival / not returned) and tell your warden when you expect to be back"
        contextLabel="Curfew Acknowledgement"
        statusSummary="Notifies your warden and records an audit row. Expected return is clamped to 1–120 minutes."
        why="If you are past curfew, acknowledging promptly starts the return process and notifies your warden."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}

      <WidgetBoundary name="curfew-acknowledge-form">
        <div className="surface-card p-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-text-muted mb-1 block">
                Expected Return (minutes)
              </label>
              <Input
                type="number"
                min="1"
                max="120"
                value={expectedMinutes}
                onChange={(e) => setExpectedMinutes(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Acknowledging…" : "Acknowledge Curfew"}
            </Button>
          </form>
        </div>
      </WidgetBoundary>

      {status && (
        <div className="surface-card p-4 border border-emerald-500/25 bg-emerald-500/5">
          <h3 className="text-sm font-semibold text-emerald-700 mb-1">
            Acknowledged
          </h3>
          <p className="text-xs text-text-muted">{status.message}</p>
        </div>
      )}

      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
