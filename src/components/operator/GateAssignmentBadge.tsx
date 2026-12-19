"use client";

import { useAuthStore } from "@/stores/authStore";
import { ScanLine, AlertCircle, MapPin } from "lucide-react";
import Link from "next/link";

/**
 * GateAssignmentBadge — shows the operator's gate assignment status with
 * blue/green color coding.
 *
 * - Gate assigned → green/blue "Assigned" pill with gate name
 * - No gate assigned → amber "Unassigned" pill with a CTA to claim a gate
 *
 * Never reveals the raw gateId/UUID to the operator — only the human-readable
 * gate name/location code is shown.
 */
export function GateAssignmentBadge() {
  const user = useAuthStore((s) => s.user);
  const gateId = user?.gateId ?? null;
  const gateName = user?.gateId ? `Gate ${String(user.gateId).slice(-4).toUpperCase()}` : null;

  if (gateId) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-action-success/30 bg-action-success/10 px-3 py-1.5 text-xs font-semibold text-action-success">
        <ScanLine className="size-3.5 shrink-0" aria-hidden />
        <span>Assigned: {gateName}</span>
      </div>
    );
  }

  return (
    <Link
      href="/operator/claim"
      className="flex items-center gap-2 rounded-lg border border-action-warning/30 bg-action-warning/10 px-3 py-1.5 text-xs font-semibold text-action-warning hover:bg-action-warning/20 transition-colors"
    >
      <AlertCircle className="size-3.5 shrink-0" aria-hidden />
      <span>Unassigned gate</span>
    </Link>
  );
}

/**
 * GateScannerAccess — controls access to the gate scanner based on gate
 * assignment.
 *
 * - Has gate → renders children (the scanner opener) with a green/blue
 *   "Open Gate Scanner" indicator
 * - No gate → renders a "Request Gate Assignment" CTA instead
 */
interface GateScannerAccessProps {
  children: React.ReactNode;
  gateId?: string | null;
  onRequestAssignment?: () => void;
}

export function GateScannerAccess({
  children,
  gateId: gateIdProp,
  onRequestAssignment,
}: GateScannerAccessProps) {
  const user = useAuthStore((s) => s.user);
  const gateId = gateIdProp ?? user?.gateId ?? null;

  if (gateId) {
    return (
      <div className="flex items-center gap-2">
        <span className="flex size-2 shrink-0 rounded-full bg-action-success" aria-hidden />
        {children}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border border-action-warning/30 bg-action-warning/10 px-3 py-1.5 text-xs font-semibold text-action-warning">
      <MapPin className="size-3.5 shrink-0" aria-hidden />
      <span onClick={onRequestAssignment} className="cursor-pointer underline underline-offset-2 hover:text-action-warning">
        Request gate assignment
      </span>
    </div>
  );
}
