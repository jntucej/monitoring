"use client";

/**
 * /operator/kiosk-session — kiosk session auth (PIN or trusted IP).
 * Consumes POST /api/operator/kiosk-session.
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

interface KioskSessionResponse {
  success: boolean;
  data?: {
    decision: string;
    token?: string;
    requiresPin?: boolean;
  };
  error?: { code: string; message: string };
}

export default function KioskSessionPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [pin, setPin] = useState("");
  const [decision, setDecision] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/operator/kiosk-session", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const j: KioskSessionResponse = await r.json();
        if (!cancelled) {
          setLoading(false);
          if (j.success && j.data) {
            setDecision(j.data.decision);
            if (j.data.requiresPin) {
              setSubmitStatus({ ok: false, message: "PIN required to start kiosk session." });
            } else {
              setSubmitStatus({ ok: true, message: "Kiosk session started." });
            }
          } else {
            setError(j.error?.message ?? `HTTP ${r.status}`);
          }
        }
      } catch {
        if (!cancelled) {
          setLoading(false);
          setError("Failed to contact kiosk session endpoint.");
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitStatus(null);
    try {
      const r = await fetch("/api/operator/kiosk-session", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const j: KioskSessionResponse = await r.json();
      if (!r.ok || !j.success) {
        setSubmitStatus({ ok: false, message: j.error?.message ?? `HTTP ${r.status}` });
        return;
      }
      setSubmitStatus({ ok: true, message: "Kiosk session authenticated." });
      setDecision(j.data?.decision ?? "authenticated");
      setPin("");
    } catch {
      setSubmitStatus({ ok: false, message: "Failed to authenticate kiosk session" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Kiosk Session"
        subtitle="Authenticate a kiosk session with a PIN (when PIN mode is enabled)"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Kiosk Session", href: "/operator/kiosk-session" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Start or authenticate a kiosk session for unattended gate operation"
        contextLabel="Kiosk Session"
        statusSummary={decision ? `Decision: ${decision}` : "Checking kiosk session mode…"}
        why="Kiosk sessions require either a trusted IP or a PIN, depending on deployment mode."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load kiosk session</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error && (
        <>
          <OperatorCard title="Kiosk PIN" description="Enter the operator PIN to authenticate this kiosk">
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-muted block">PIN</label>
                <Input type="password" value={pin} onChange={(e) => setPin(e.target.value)} required disabled={submitting} />
              </div>
              <Button type="submit" disabled={submitting || !pin} className="w-full">
                {submitting ? "Authenticating…" : "Start Kiosk Session"}
              </Button>
            </form>
          </OperatorCard>

          {submitStatus && (
            <OperatorAlert tone={submitStatus.ok ? "success" : "danger"}>
              <p className="font-semibold text-sm">{submitStatus.ok ? "Authenticated" : "Failed"}</p>
              <p className="text-[11px]">{submitStatus.message}</p>
            </OperatorAlert>
          )}
        </>
      )}
      <DrillDownNav
        links={[
          { href: "/operator", label: "Desk" },
          { href: "/operator/kiosk-session", label: "Kiosk Session" },
        ]}
      />
    </div>
  );
}
