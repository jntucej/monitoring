"use client";

/**
 * /operator/my-schedule — operator shift schedule and next assignment.
 * Consumes GET /api/operator/my-schedule via MySchedulePanel.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorCard,
  OperatorAlert,
} from "@/components/operator/shared/OperatorUI";
import { MySchedulePanel } from "@/components/operator/MySchedulePanel";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";

export default function MySchedulePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/operator/my-schedule", {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            setError("Not authorised to view operator schedule.");
          } else {
            setError(`Failed to load schedule (HTTP ${r.status})`);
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
        title="My Schedule"
        subtitle="Your next shift assignment, default post, and recent check-ins"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "My Schedule", href: "/operator/my-schedule" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="View your assigned shift, default post, and recent check-in history"
        contextLabel="Operator Schedule"
        statusSummary="Next assignment shows post name, shift window, and source (assigned vs auto-default)."
        why="Operators need to know where they are posted and when their shift starts."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load schedule</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error && <MySchedulePanel />}
      <DrillDownNav
        links={[
          { href: "/operator", label: "Desk" },
          { href: "/operator/my-schedule", label: "My Schedule" },
        ]}
      />
    </div>
  );
}
