"use client";

/**
 * /operator/gate/device-health — report gate device status (DOWN/DEGRADED/RECOVERED).
 * Consumes POST /api/operator/gate/device-health.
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

type DeviceStatus = "DOWN" | "DEGRADED" | "RECOVERED";

interface DeviceHealthResponse {
  success: boolean;
  data?: { id: string; gateId: string; status: DeviceStatus; reportedAt: string };
  error?: { code: string; message: string };
}

export default function DeviceHealthPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [gateId, setGateId] = useState("");
  const [status, setStatus] = useState<DeviceStatus>("DOWN");
  const [note, setNote] = useState("");

  useEffect(() => {
    setLoading(false);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitStatus(null);
    try {
      const r = await fetch("/api/operator/gate/device-health", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ gateId, status, note: note || undefined }),
      });
      const j: DeviceHealthResponse = await r.json();
      if (!r.ok || !j.success) {
        setSubmitStatus({ ok: false, message: j.error?.message ?? `HTTP ${r.status}` });
        return;
      }
      setSubmitStatus({ ok: true, message: `Device status set to ${status}.` });
      setGateId("");
      setStatus("DOWN");
      setNote("");
    } catch {
      setSubmitStatus({ ok: false, message: "Failed to report device health" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Device Health"
        subtitle="Report your gate's device status to the supervisor desk"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Gate Records", href: "/operator/gate-records" },
          { label: "Device Health", href: "/operator/gate/device-health" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Flag a gate device as down, degraded, or recovered so supervisors can respond"
        contextLabel="Gate Device Health"
        statusSummary="Submit gateId, status (DOWN/DEGRADED/RECOVERED), and an optional note."
        why="Device health reports surface alerts at the gate desk so issues get fixed quickly."
        primaryAction={{ label: "Gate Records", href: "/operator/gate-records" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load device health</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error && (
        <>
          <OperatorCard title="Report Device Health" description="Select your gate, device status, and optional note">
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-muted block">Gate ID</label>
                <Input value={gateId} onChange={(e) => setGateId(e.target.value)} placeholder="e.g. GATE-01" required disabled={submitting} />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted block">Device Status</label>
                <div className="flex gap-2">
                  {(["DOWN", "DEGRADED", "RECOVERED"] as const).map((s) => (
                    <Button
                      key={s}
                      type="button"
                      variant={status === s ? "primary" : "secondary"}
                      size="sm"
                      onClick={() => setStatus(s)}
                      disabled={submitting}
                    >
                      {s}
                    </Button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted block">Note (optional)</label>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. scanner not reading QR" disabled={submitting} />
              </div>
              <Button type="submit" disabled={submitting || !gateId} className="w-full">
                {submitting ? "Reporting…" : "Report Device Health"}
              </Button>
            </form>
          </OperatorCard>

          {submitStatus && (
            <OperatorAlert tone={submitStatus.ok ? "success" : "danger"}>
              <p className="font-semibold text-sm">{submitStatus.ok ? "Reported" : "Failed"}</p>
              <p className="text-[11px]">{submitStatus.message}</p>
            </OperatorAlert>
          )}
        </>
      )}
      <DrillDownNav
        links={[
          { href: "/operator/gate-records", label: "Gate Records" },
          { href: "/operator/gate/device-health", label: "Device Health" },
        ]}
      />
    </div>
  );
}
