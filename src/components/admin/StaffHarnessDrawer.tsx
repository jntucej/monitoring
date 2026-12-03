"use client";

import { useState, useCallback } from "react";
import { Drawer } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

/**
 * StaffHarnessDrawer — floating Dev Harness for the STAFF counter role.
 * 4 live reversible mutations (POST /api/admin/staff/harness):
 *   1. replay_duplicate_challan — 2nd hit tags DUPLICATE_IGNORED
 *   2. verify_pending_challan   — verifies an overdue challan -> DUES_CLEARED
 *   3. inject_spot_admission    — drops a spot-admission ticket
 *   4. fast_forward_sla         — breaches a Bonafide/TC watch -> ADMIN escalate
 */

const MUTATIONS = [
  {
    key: "replay_duplicate_challan",
    label: "Replay Duplicate SBI Challan",
    desc: "Submits the same utr_number twice — proves processed_events tags the 2nd hit DUPLICATE_IGNORED.",
  },
  {
    key: "verify_pending_challan",
    label: "Verify Pending Challan",
    desc: "Verifies an overdue challan, zeroing the balance -> DUES_CLEARED unlocks the Hall Ticket Gate.",
  },
  {
    key: "inject_spot_admission",
    label: "Inject Spot Admission",
    desc: "Drops a spot-admission / roll-number candidate into the Admissions desk tab.",
  },
  {
    key: "fast_forward_sla",
    label: "Fast-Forward SLA Breach",
    desc: "Breaches a Bonafide/TC deadline_watch — auto-escalates to ADMIN.",
  },
];

export function StaffHarnessPill({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-full shadow-lg bg-zinc-100 dark:bg-zinc-800 text-sm font-medium hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
    >
      <span>🧪</span>
      <span>Staff Harness</span>
    </button>
  );
}

export function StaffHarnessDrawer({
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

  const fire = useCallback(
    async (key: string) => {
      setPending(key);
      setLastResult(null);
      try {
        const res = await fetch("/api/admin/staff/harness", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mutation: key }),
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
    [onMutated],
  );

  return (
    <Drawer isOpen={open} onClose={onClose} title="Staff Dev Harness" placement="right">
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold">Staff Dev Harness</span>
          <Badge variant="exit">4 live mutations</Badge>
        </div>
        {MUTATIONS.map((m) => (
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
export default StaffHarnessPill;
