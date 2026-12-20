"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { PassStatusBadge } from "@/components/student/PassStatusBadge";
import { PassQRCode } from "@/components/operator/PassQRCode";
import { getAuthHeaders } from "@/lib/utils";
import { Ticket, ScanLine, ArrowLeft } from "lucide-react";

interface MyPass {
  id: string;
  ticket_number: string;
  workflow_type: string;
  current_stage: string;
  status: string;
  reason?: string | null;
  description?: string | null;
  from_date: string | null;
  to_date: string | null;
  used_at: string | null;
  student?: {
    name?: string;
    unique_id?: string;
    student_details?: { roll?: string; year?: number; hostel_block?: string } | null;
  } | null;
}

/**
 * My Passes — universal page accessible to ANY authenticated role.
 *
 * Shows the current user's own pass tickets. Unlike /api/permissions
 * (which returns an action queue for operators/admins), /api/me/passes
 * always scopes to requester_user_id = current user, so anyone can see
 * their own past/active passes regardless of role.
 *
 * Status colors:
 *   - green   → active (APPROVED, unused, not expired)
 *   - yellow  → pending (awaiting approval)
 *   - red     → used / expired / rejected / cancelled / none
 */
export default function MyPassesPage() {
  const [passes, setPasses] = useState<MyPass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/me/passes", { headers: getAuthHeaders() });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "Failed to load passes");
        setPasses(data.data?.passes ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load passes");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="My Passes"
        subtitle="View your pass tickets and scan the QR code for gate access"
        actions={
          <Link href="/student/profile" className={operatorButtonClass("secondary", "md")}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Profile
          </Link>
        }
      />

      <ContextSituationBar
        contextLabel="My Pass Book"
        roleLabel="Student"
        purpose="See your pass tickets, status, and QR code for gate access"
        statusSummary="Green = active, Yellow = pending approval, Red = used/expired/rejected."
        why="You need to know your pass status before crossing a gate. This page shows every pass ticket you own and lets you scan the QR code at the gate."
        primaryAction={{ label: "Security Dashboard", href: "/student/emergency" }}
      />

      {loading ? (
        <OperatorPageLoading />
      ) : error ? (
        <OperatorCard title="Load failed" description={error}>
          <p className="text-sm text-text-muted">{error}</p>
        </OperatorCard>
      ) : passes.length === 0 ? (
        <OperatorCard title="No passes" description="You have no pass tickets yet. Request a pass through your hostel or class advisor.">
          <div className="flex flex-col items-center gap-2">
            <Ticket className="size-12 text-text-muted" aria-hidden="true" />
            <p className="text-sm text-text-muted">Request a pass from your hostel administrator.</p>
          </div>
        </OperatorCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {passes.map((p) => {
            const now = new Date();
            const isExpired = p.to_date ? new Date(p.to_date) < now : false;
            const isUsed = p.used_at != null;
            const tone =
              p.status === "APPROVED" && !isUsed && !isExpired ? "active"
              : p.status === "PENDING" ? "pending"
              : "inactive";
            return (
              <MyPassCard
                key={p.id}
                pass={p}
                status={tone}
                usedAt={p.used_at}
                toDate={p.to_date}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function MyPassCard({
  pass,
  status,
  usedAt,
  toDate,
}: {
  pass: MyPass;
  status: string;
  usedAt: string | null;
  toDate: string | null;
}) {
  return (
    <OperatorCard
      title={pass.ticket_number ?? pass.id}
      description={pass.workflow_type ?? "Gate pass"}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <PassQRCode ticketNumber={pass.ticket_number ?? pass.id} size={120} />
          <div className="flex flex-col items-end gap-2">
            <PassStatusBadge status={status} usedAt={usedAt} toDate={toDate} />
            {pass.reason && (
              <p className="text-xs text-text-muted max-w-[12rem] text-right">{pass.reason}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="flex flex-col gap-0.5">
            <span className="text-text-muted">Valid from</span>
            <span className="font-medium text-text-secondary">
              {pass.from_date ? new Date(pass.from_date).toLocaleString() : "—"}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-text-muted">Valid to</span>
            <span className="font-medium text-text-secondary">
              {pass.to_date ? new Date(pass.to_date).toLocaleString() : "—"}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-text-muted">Used at</span>
            <span className="font-medium text-text-secondary">
              {pass.used_at ? new Date(pass.used_at).toLocaleString() : "Not used"}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-text-muted">Issued to</span>
            <span className="font-medium text-text-secondary">
              {pass.student?.name ?? "You"}
            </span>
          </div>
        </div>

        <button
          type="button"
          className={operatorButtonClass("ghost", "sm", "w-full")}
        >
          <ScanLine className="size-3.5" aria-hidden="true" />
          Scan at gate
        </button>
      </div>
    </OperatorCard>
  );
}
