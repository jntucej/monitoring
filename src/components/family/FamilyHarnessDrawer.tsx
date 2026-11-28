"use client";

import { useState, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Drawer } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type FamRole = "PARENT" | "GUARDIAN" | "VISITOR";
function cur(): FamRole {
  if (typeof window !== "undefined") return ((window as any).__FAM_ROLE as FamRole) ?? "PARENT";
  return "PARENT";
}
const SET: Record<FamRole, { key: string; label: string; desc: string }[]> = {
  PARENT: [
    { key: "seed_ward_pass", label: "Trigger Ward Home-Pass Request (Step 1)", desc: "Creates a ward pass so you can Approve Consent (Step-2) live." },
    { key: "curfew_overdue_alert", label: "Simulate CURFEW_OVERDUE Breach", desc: "Fires a crimson alert into Safety Alerts (replay proves dedup)." },
    { key: "dues_lock_hall_ticket", label: "Simulate Overdue Fee (Lock Hall Ticket)", desc: "Sets dues>0 to lock the gate, then Pay Now unlocks it live." },
    { key: "circular_recall", label: "Simulate Circular Recall", desc: "Stamps SUPERSEDED + tombstones RAG chunks." },
  ],
  GUARDIAN: [
    { key: "seed_ward_pass", label: "Seed Local Day-Outing Pass", desc: "Creates a Day Outing pass for scoped Guardian consent." },
    { key: "toggle_guardian_pass_types", label: "Toggle guardian_consent_allowed_pass_types", desc: "Live-adds/removes HOME_PASS from the catalog allowlist." },
    { key: "curfew_overdue_alert", label: "Simulate CURFEW_OVERDUE Alert", desc: "Fires a crimson safety alert to the Guardian feed." },
  ],
  VISITOR: [
    { key: "host_approval", label: "Simulate Host 1-Click Approval", desc: "PENDING_HOST -> APPROVED, unlocks the high-contrast QR." },
    { key: "operator_checkin", label: "Simulate Gate OPERATOR Check-In Scan", desc: "APPROVED -> CHECKED_IN + overstay deadline_watch." },
    { key: "overstay_breach", label: "Trigger VISITOR_OVERSTAY Breach", desc: "Fast-forward watch -> crimson + alert to Operator & Security." },
    { key: "exit_scan", label: "Simulate Gate Exit Scan (CHECKED_OUT)", desc: "Closes the overstay watch + appends to history." },
  ],
};

export function FamilyHarnessPill({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-full shadow-lg bg-zinc-100 dark:bg-zinc-800 text-sm font-medium hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors">
      <span>🧪</span><span>Family Harness</span>
    </button>
  );
}

export function FamilyHarnessDrawer({ open, onClose, onMutated }: { open: boolean; onClose: () => void; onMutated: () => void }) {
  const { role } = useAuth();
  const [pending, setPending] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const fam = cur();
  const mutations = SET[fam];

  const fire = useCallback(async (key: string) => {
    setPending(key); setLast(null);
    try {
      const res = await fetch("/api/family/harness", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mutation: key, role: fam }) });
      const d = await res.json();
      setLast(d.success ? `✓ ${d.data.note ?? key}` : `✗ ${d.error ?? res.status}`);
      if (d.success) onMutated();
    } catch { setLast("Network error"); }
    finally { setPending(null); }
  }, [onMutated, fam]);

  return (
    <Drawer isOpen={open} onClose={onClose} title="Family Dev Harness" placement="right">
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold">Family Dev Harness</span>
          <Badge variant="exit">{fam} · {mutations.length} mutations</Badge>
        </div>
        {mutations.map((m) => (
          <div key={m.key} className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 space-y-2">
            <p className="text-sm font-medium">{m.label}</p>
            <p className="text-xs text-zinc-400">{m.desc}</p>
            <Button size="sm" variant="secondary" isPending={pending === m.key} onPress={() => fire(m.key)}>Fire</Button>
          </div>
        ))}
        {last && <div className="p-2 rounded bg-zinc-100 dark:bg-zinc-800/50"><p className="text-xs text-zinc-400">Last: {last}</p></div>}
      </div>
    </Drawer>
  );
}
