"use client";

import { useAuthStore } from "@/stores/authStore";
import { ShieldCheck, AlertTriangle, MapPin } from "lucide-react";
import Link from "next/link";
import { operatorButtonClass } from "@/components/operator/shared/OperatorUI";

/**
 * ScannerAccessGuard — controls access to gate scanners based on gate
 * assignment.
 *
 * The operator's request: "if the gate scanner is okay with them those they
 * should be able to open the gate scanner. If not, they should ask you to
 * assign them."
 *
 * - Operator HAS an assigned gate  → renders children (the scanner opener) with
 *   a green/blue "Assigned" indicator. They can open the scanner.
 * - Operator has NO gate           → renders an amber "Request Gate Assignment"
 *   CTA linking to /operator/claim. No scanner access until assigned.
 *
 * Never exposes the raw gateId/UUID to the operator surface.
 */
interface ScannerAccessGuardProps {
  /** The scan target the guard controls (e.g. "Gate", "Visitor Pass"). */
  target: string;
  /** Optional custom content to show when assigned. */
  children?: React.ReactNode;
  /** Optional override: use a specific gate id instead of the user's. */
  gateId?: string | null;
}

export function ScannerAccessGuard({
  target,
  children,
  gateId: gateIdProp,
}: ScannerAccessGuardProps) {
  const user = useAuthStore((s) => s.user);
  const gateId = gateIdProp ?? user?.gateId ?? null;

  if (gateId) {
    return (
      <div className="flex flex-col items-start gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-action-success/30 bg-action-success/10 px-3 py-2 text-xs font-semibold text-action-success">
          <ShieldCheck className="size-4 shrink-0" aria-hidden />
          <span>Assigned gate — {target} scanner ready</span>
        </div>
        {children}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex items-center gap-2 rounded-lg border border-action-warning/30 bg-action-warning/10 px-3 py-2 text-xs font-semibold text-action-warning">
        <AlertTriangle className="size-4 shrink-0" aria-hidden />
        <span>No gate assigned — scanner access locked</span>
      </div>
      <Link
        href="/operator/claim"
        className={operatorButtonClass("primary", "md")}
      >
        <MapPin className="size-4" aria-hidden="true" />
        Request gate assignment
      </Link>
      <p className="text-xs text-text-muted">
        Contact your supervisor to claim a gate. Once assigned you can scan {target.toLowerCase()}s at that gate.
      </p>
    </div>
  );
}
