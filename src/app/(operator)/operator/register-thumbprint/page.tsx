"use client";

/**
 * /operator/register-thumbprint — register or clear a user's thumbprint.
 * Consumes POST /api/operator/register-thumbprint.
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
import { useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

interface ThumbprintResponse {
  success: boolean;
  data?: { userId: string; registered: boolean; message?: string };
  error?: { code: string; message: string };
}

export default function RegisterThumbprintPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [userId, setUserId] = useState("");
  const [signature, setSignature] = useState("");
  const [clear, setClear] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitStatus(null);
    setError(null);
    try {
      const r = await fetch("/api/operator/register-thumbprint", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ userId, signature: signature || undefined, clear }),
      });
      const j: ThumbprintResponse = await r.json();
      if (!r.ok || !j.success) {
        setSubmitStatus({ ok: false, message: j.error?.message ?? `HTTP ${r.status}` });
        return;
      }
      setSubmitStatus({ ok: true, message: j.data?.message ?? (clear ? "Thumbprint cleared." : "Thumbprint registered.") });
      setUserId("");
      setSignature("");
      setClear(false);
    } catch {
      setSubmitStatus({ ok: false, message: "Failed to register thumbprint" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Register Thumbprint"
        subtitle="Register or clear a user's biometric thumbprint record"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Register Thumbprint", href: "/operator/register-thumbprint" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Enroll or clear a user's thumbprint for biometric gate verification"
        contextLabel="Thumbprint Registration"
        statusSummary="Enter a user ID, optional thumbprint signature, and choose register or clear."
        why="Thumbprints enable fast biometric verification at gates equipped with fingerprint readers."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load thumbprint page</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {!loading && !error && (
        <>
          <OperatorCard title="Thumbprint Action" description="Enter the target user ID and optional thumbprint signature">
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-muted block">User ID</label>
                <Input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="e.g. 550e8400-e29b-41d4" required disabled={submitting} />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted block">Thumbprint Signature (optional)</label>
                <Input value={signature} onChange={(e) => setSignature(e.target.value)} placeholder="Base64 fingerprint signature" disabled={submitting} />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={clear}
                  onChange={(e) => setClear(e.target.checked)}
                  disabled={submitting}
                  className="rounded border-border text-action-primary focus:ring-action-primary"
                />
                <label className="text-xs text-text-muted cursor-pointer">
                  Clear existing thumbprint instead of registering
                </label>
              </div>
              <Button type="submit" disabled={submitting || !userId} className="w-full">
                {submitting ? "Processing…" : clear ? "Clear Thumbprint" : "Register Thumbprint"}
              </Button>
            </form>
          </OperatorCard>

          {submitStatus && (
            <OperatorAlert tone={submitStatus.ok ? "success" : "danger"}>
              <p className="font-semibold text-sm">{submitStatus.ok ? "Done" : "Failed"}</p>
              <p className="text-[11px]">{submitStatus.message}</p>
            </OperatorAlert>
          )}
        </>
      )}
      <DrillDownNav
        links={[
          { href: "/operator", label: "Desk" },
          { href: "/operator/register-thumbprint", label: "Register Thumbprint" },
        ]}
      />
    </div>
  );
}
