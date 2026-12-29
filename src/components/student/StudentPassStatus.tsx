"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Ticket, ArrowRight } from "lucide-react";
import {
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { PassStatusBadge } from "@/components/student/PassStatusBadge";
import { getAuthHeaders } from "@/lib/utils";

interface MyPass {
  id: string;
  ticket_number: string;
  workflow_type: string;
  current_stage: string;
  status: string;
  reason?: string | null;
  to_date: string | null;
  used_at: string | null;
}

/**
 * StudentPassStatus — shows the student's current pass status on their profile.
 *
 * Colors (operator requirement):
 *   - green   → active pass (APPROVED, unused, not expired)
 *   - yellow  → pending pass (awaiting approval)
 *   - red     → used / expired / rejected / cancelled / none
 */
export function StudentPassStatus() {
  const [passes, setPasses] = useState<MyPass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/me/passes", {
          headers: getAuthHeaders(),
        });
        const data = await res.json();
        if (!res.ok || !data.ok)
          throw new Error(data.error || "Failed to load passes");
        setPasses(data.data?.passes ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load passes");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return null;

  const now = new Date();
  const active = passes.filter(
    (p) =>
      p.status === "APPROVED" &&
      !p.used_at &&
      (!p.to_date || new Date(p.to_date) >= now),
  );
  const pending = passes.find((p) => p.status === "PENDING");

  // No passes at all → red inactive state
  if (passes.length === 0) {
    return (
      <OperatorCard title="Pass Status" description="No pass tickets found.">
        <div className="flex items-center justify-between gap-3">
          <div>
            <Ticket className="size-5 text-text-muted" aria-hidden="true" />
          </div>
          <div className="flex flex-col items-end gap-1">
            <PassStatusBadge
              status="REJECTED"
              usedAt={null}
              toDate={null}
              label="No pass"
            />
          </div>
        </div>
        <p className="text-xs text-text-muted">
          Request a pass from your hostel administrator to begin using gate
          access.
        </p>
      </OperatorCard>
    );
  }

  // Has at least one pass — show the most relevant one
  const primary = active[0] ?? pending ?? passes[passes.length - 1];

  return (
    <OperatorCard
      title="Pass Status"
      description="Your current gate pass ticket."
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="font-semibold text-text-primary">
            {primary.ticket_number ?? primary.id}
          </span>
          <span className="text-xs text-text-muted">
            {primary.workflow_type ?? "Gate pass"}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <PassStatusBadge
            status={primary.status}
            usedAt={primary.used_at ?? null}
            toDate={primary.to_date ?? null}
          />
        </div>
      </div>
      {error && <p className="text-xs text-text-muted">{error}</p>}
      {!error && (
        <div className="flex items-center gap-2 mt-3">
          <Link
            href="/my-passes"
            className={operatorButtonClass("ghost", "sm", "px-3")}
          >
            <ArrowRight className="size-4" aria-hidden="true" />
            View all passes
          </Link>
        </div>
      )}
    </OperatorCard>
  );
}
