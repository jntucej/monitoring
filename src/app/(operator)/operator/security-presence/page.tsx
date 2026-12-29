"use client";

/**
 * /operator/security-presence — security presence requests at the operator's gate.
 * Consumes GET /api/operator/security-presence via SecurityPresencePanel.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import { OPERATOR_PAGE_CLASS, OperatorAlert } from "@/components/operator/shared/OperatorUI";
import { SecurityPresencePanel } from "@/components/operator/SecurityPresencePanel";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";

export default function SecurityPresencePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/operator/security-presence", {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            setError("Not authorised to view security presence.");
          } else {
            setError(`Failed to load security presence (HTTP ${r.status})`);
          }
          setLoading(false);
          return;
        }
        const j = await r.json();
        if (!cancelled) setLoading(!j?.success);
      } catch {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Security Presence"
        subtitle="Requests for security escort or presence at your gate"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Security Presence", href: "/operator/security-presence" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="View and acknowledge security presence requests raised at your gate"
        contextLabel="Security Presence Requests"
        statusSummary="Open/assigned requests with requester name, status, distance, and bearing."
        why="Operators must acknowledge and respond to security presence requests at their gate."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load security presence</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error && <SecurityPresencePanel />}
      <DrillDownNav
        links={[
          { href: "/operator", label: "Desk" },
          { href: "/operator/security-presence", label: "Security Presence" },
        ]}
      />
    </div>
  );
}
