"use client";

/**
 * /operator/last-scan — look up a person's most recent scan at any gate.
 * Consumes GET /api/operator/last-scan?userId=<uuid|roll|handle>.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorCard,
  OperatorAlert,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";

interface LastScanResponse {
  success: boolean;
  data?: {
    id: string;
    direction: string;
    location_id: string | null;
    is_manual: boolean;
    timestamp: string;
    location_name: string | null;
    watchlist?: boolean;
  } | null;
  error?: { code: string; message: string };
}

export default function LastScanPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<LastScanResponse["data"] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [userId, setUserId] = useState("");

  useEffect(() => {
    setLoading(false);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitStatus(null);
    setData(null);
    try {
      const r = await fetch(`/api/operator/last-scan?userId=${encodeURIComponent(userId)}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const j: LastScanResponse = await r.json();
      if (!r.ok || !j.success) {
        setSubmitStatus({ ok: false, message: j.error?.message ?? `HTTP ${r.status}` });
        setLoading(false);
        return;
      }
      setData(j.data ?? null);
      setSubmitStatus({ ok: true, message: j.data ? "Last scan found." : "No scan found for this person." });
    } catch {
      setSubmitStatus({ ok: false, message: "Failed to look up last scan" });
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  };

  const directionTone: Record<string, string> = {
    IN: "bg-action-success/10 text-action-success border border-action-success/25",
    OUT: "bg-action-danger/10 text-action-danger border border-action-danger/25",
  };

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Last Scan"
        subtitle="Look up a person's most recent movement log entry"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Lookup", href: "/operator/lookup" },
          { label: "Last Scan", href: "/operator/last-scan" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Find the most recent gate scan for a student or staff member by roll, handle, or user ID"
        contextLabel="Last Scan Lookup"
        statusSummary="Enter a roll number, handle, or user ID to see their last scan direction, location, and time."
        why="Quickly verify whether a person is currently IN or OUT at a specific gate."
        primaryAction={{ label: "Lookup", href: "/operator/lookup" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load last scan</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {!loading && !error && (
        <>
          <OperatorCard title="Look Up Person" description="Search by roll number, handle, or user ID">
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-muted block">Roll / Handle / User ID</label>
                <Input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="e.g. 22CS001" required disabled={submitting} />
              </div>
              <Button type="submit" disabled={submitting || !userId} className="w-full">
                {submitting ? "Looking up…" : "Find Last Scan"}
              </Button>
            </form>
          </OperatorCard>

          {data && (
            <OperatorCard title="Last Scan Result" description={data.location_name ?? "Unknown location"}>
              <div className="flex justify-between items-start gap-4">
                <div className="flex-1">
                  <p className="text-sm font-semibold text-text-primary">{data.direction}</p>
                  <p className="text-xs text-text-muted">
                    {new Date(data.timestamp).toLocaleString()}
                  </p>
                  {data.location_name && (
                    <p className="text-xs text-text-muted">{data.location_name}</p>
                  )}
                </div>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${directionTone[data.direction] ?? "border-border text-text-muted"}`}>
                  {data.direction}
                </span>
              </div>
              {data.watchlist && (
                <p className="mt-2 text-xs text-action-danger">
                  ⚠️ This person is on the watchlist.
                </p>
              )}
            </OperatorCard>
          )}

          {submitStatus && !data && (
            <OperatorAlert tone="info">
              <p className="font-semibold text-sm">Lookup complete</p>
              <p className="text-[11px]">{submitStatus.message}</p>
            </OperatorAlert>
          )}
          {submitStatus && !submitStatus.ok && (
            <OperatorAlert tone="danger">
              <p className="font-semibold text-sm">Lookup failed</p>
              <p className="text-[11px]">{submitStatus.message}</p>
            </OperatorAlert>
          )}
        </>
      )}
      <DrillDownNav
        links={[
          { href: "/operator/lookup", label: "Lookup" },
          { href: "/operator/last-scan", label: "Last Scan" },
        ]}
      />
    </div>
  );
}
