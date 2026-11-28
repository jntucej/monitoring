"use client";

import { useState, useCallback } from "react";
import { Drawer } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

/**
 * OpsHarnessDrawer — floating Dev Harness for the 4 /ops roles.
 * Live reversible mutations (POST /api/ops/harness), role-filtered:
 *   MESS_INCHARGE: inject_rebate_absentees / procurement_spike / replay_duplicate_rate
 *   CARETAKER:     unexplained_absence / urgent_ro_water_ticket
 *   SUPERVISOR:    worker_proof_upload / fast_forward_sla_breach
 *   WORKER:        dispatch_urgent_task / rework_rejection / proof_approval / replay_duplicate_proof
 */

type OpsRole = "MESS_INCHARGE" | "CARETAKER" | "SUPERVISOR" | "WORKER";

const SET: Record<OpsRole, { key: string; label: string; desc: string }[]> = {
  MESS_INCHARGE: [
    { key: "inject_rebate_absentees", label: "Inject 15 Approved ≥3-Day Rebates", desc: "Fires MESS_REBATE_APPROVED — Net Plates drop live." },
    { key: "procurement_spike", label: "Simulate Procurement Cost Spike", desc: "Bumps rate above catalog band — KPI flips to warning." },
    { key: "replay_duplicate_rate", label: "Replay Duplicate Daily Rate Lock", desc: "2nd lock tagged DUPLICATE_IGNORED (processed_events)." },
  ],
  CARETAKER: [
    { key: "unexplained_absence", label: "Simulate Unexplained Night-Roll Absence", desc: "No-pass resident absent -> UNEXPLAINED_ABSENCE_FLAGGED to Deputy Warden." },
    { key: "urgent_ro_water_ticket", label: "Raise Urgent RO-Water / Power Ticket", desc: "High-priority ticket + 4h SLA watch -> SUPERVISOR." },
  ],
  SUPERVISOR: [
    { key: "worker_proof_upload", label: "Simulate WORKER Proof Upload", desc: "Flips a ticket to PENDING_VERIFICATION with mock proof." },
    { key: "fast_forward_sla_breach", label: "Fast-Forward SLA deadline_watch", desc: "Breaches open ticket -> crimson + escalate to VICE_PRINCIPAL." },
  ],
  WORKER: [
    { key: "dispatch_urgent_task", label: "Dispatch New Urgent Task", desc: "Inject high-priority ASSIGNED card (2-tap Start -> Upload Proof)." },
    { key: "rework_rejection", label: "Simulate SUPERVISOR Rework Rejection", desc: "PENDING_VERIFICATION -> REWORK_REQUIRED, pinned to top." },
    { key: "proof_approval", label: "Simulate SUPERVISOR Proof Approval", desc: "PENDING_VERIFICATION -> CLOSED / VERIFIED." },
    { key: "replay_duplicate_proof", label: "Replay Duplicate Proof Submission", desc: "2nd proof deduped via processed_events." },
  ],
};

function currentRole(): OpsRole {
  if (typeof window !== "undefined") return ((window as any).__OPS_ROLE as OpsRole) ?? "CARETAKER";
  return "CARETAKER";
}

export function OpsHarnessPill({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-full shadow-lg bg-zinc-100 dark:bg-zinc-800 text-sm font-medium hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
    >
      <span>🧪</span>
      <span>Ops Harness</span>
    </button>
  );
}

export function OpsHarnessDrawer({
  open,
  onClose,
  onMutated,
}: {
  open: boolean;
  onClose: () => void;
  onMutated: () => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const role = currentRole();
  const mutations = SET[role];

  const fire = useCallback(
    async (key: string) => {
      setPending(key);
      setLastResult(null);
      try {
        const res = await fetch("/api/ops/harness", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mutation: key, role, mess: "BOYS_MESS", block: "BOYS_HOSTEL" }),
        });
        const data = await res.json();
        if (data.success) {
          setLastResult(`✓ ${data.data.note ?? key}`);
          onMutated();
        } else {
          setLastResult(`✗ ${data.error ?? res.status}`);
        }
      } catch {
        setLastResult("Network error");
      } finally {
        setPending(null);
      }
    },
    [onMutated, role],
  );

  return (
    <Drawer isOpen={open} onClose={onClose} title="Ops Dev Harness" placement="right">
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold">Ops Dev Harness</span>
          <Badge variant="exit">{role} · {mutations.length} live mutations</Badge>
        </div>
        {mutations.map((m) => (
          <div key={m.key} className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 space-y-2">
            <p className="text-sm font-medium">{m.label}</p>
            <p className="text-xs text-zinc-400">{m.desc}</p>
            <Button size="sm" variant="secondary" isPending={pending === m.key} onPress={() => fire(m.key)}>
              Fire
            </Button>
          </div>
        ))}
        {lastResult && (
          <div className="p-2 rounded bg-zinc-100 dark:bg-zinc-800/50">
            <p className="text-xs text-zinc-400">Last: {lastResult}</p>
          </div>
        )}
      </div>
    </Drawer>
  );
}
