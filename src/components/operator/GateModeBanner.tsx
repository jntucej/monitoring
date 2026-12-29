"use client";

import { useState } from "react";
import Link from "next/link";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ShieldAlert,
  Wrench,
  Moon,
  CheckCircle2,
  Loader2,
  X,
} from "lucide-react";
import type { GateMode } from "@/lib/gate-operations";

/** Client-side mirror of the active-lockdown payload (do NOT import from
 *  server/policy — that file pulls in server-only code and would drag the
 *  server graph into the client bundle). */
export interface LockdownInfo {
  id: string;
  scopes: string[];
  message: string | null;
}

export interface GateModeBannerProps {
  mode: GateMode;
  /** Null when no lockdown is active. */
  lockdown: LockdownInfo | null;
  /** Whether the desk is currently allowed to scan. The override button is
   *  hidden when this is true (nothing to override) — the pill still shows
   *  so the operator can confirm the state. */
  scanningAllowed: boolean;
  /** Must post to /api/operator/mode with { mode: "OPEN", reason } and
   *  refetch. Throwing surfaces the error inline; do not swallow. */
  onOverrideMaintenance: (reason: string) => Promise<void>;
  /** Dismisses the lockdown banner for this session only. The scan remains
   *  disabled until an admin lifts the lockdown (DELETE /api/admin/lockdown). */
  onDismissLockdown: () => void;
  /** Compact: a single-line status strip (pill + one-line reason) instead of
   *  the full card. Used on the scan desk so lockdown/curfew/maintenance
   *  stop piling into 3-4 stacked cards that obscure the scan area. */
  compact?: boolean;
}

function pillForMode(mode: GateMode, lockdown: LockdownInfo | null) {
  if (lockdown) {
    return {
      label: "LOCKDOWN",
      Icon: ShieldAlert,
      tone: "bg-action-danger text-white",
      pulse: true,
    };
  }
  switch (mode) {
    case "CURFEW":
      return {
        label: "CURFEW",
        Icon: Moon,
        tone: "bg-action-warning/15 text-action-warning border border-action-warning/40",
        pulse: false,
      };
    case "MAINTENANCE":
      return {
        label: "MAINTENANCE",
        Icon: Wrench,
        tone: "bg-action-warning/15 text-action-warning border border-action-warning/40",
        pulse: false,
      };
    case "OPEN":
    default:
      return {
        label: "OPEN",
        Icon: CheckCircle2,
        tone: "bg-action-success/15 text-action-success border border-action-success/40",
        pulse: false,
      };
  }
}

export function GateModeBanner({
  mode,
  lockdown,
  scanningAllowed,
  onOverrideMaintenance,
  onDismissLockdown,
  compact = false,
}: GateModeBannerProps) {
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { label, Icon, tone, pulse } = pillForMode(mode, lockdown);
  const isMaintenance = !lockdown && mode === "MAINTENANCE";
  const isCurfew = !lockdown && mode === "CURFEW";

  async function submitOverride(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setError("Reason is required (min 3 chars) — it is written to the audit log.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onOverrideMaintenance(trimmed);
      setOverrideOpen(false);
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Override failed.");
    } finally {
      setSubmitting(false);
    }
  }

  // Compact = single-line status strip for the scan desk. The desk's top HUD
  // already shows the live mode pill, so compact never repeats the pill: it
  // only surfaces an alert strip when something needs action.
  if (compact) {
    const overrideModal = (
      <Modal
        isOpen={overrideOpen}
        onClose={() => {
          if (submitting) return;
          setOverrideOpen(false);
          setError(null);
        }}
        title="Override maintenance mode"
        size="sm"
      >
        <form onSubmit={submitOverride} className="space-y-3">
          <p className="text-sm text-text-secondary">
            Gate mode is <strong>MAINTENANCE</strong> and scans are currently
            disabled. Overriding records the reason in the audit log and is
            visible to supervisors.
          </p>
          <Input
            autoFocus
            label="Reason"
            placeholder="e.g. verified gate sensor OK after field check"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            required
          />
          {error && (
            <p role="alert" className="text-sm text-action-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOverrideOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !scanningAllowed}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                "Override and re-enable scans"
              )}
            </Button>
          </div>
        </form>
      </Modal>
    );

    if (lockdown) {
      return (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-action-danger/20 bg-action-danger/10 px-2.5 py-1.5 text-[11px] text-action-danger"
        >
          <ShieldAlert className="size-3.5 shrink-0" aria-hidden />
          <span className="font-semibold">Lockdown — scans blocked.</span>
          <Link href="/operator/lookup" className="font-semibold underline underline-offset-2">
            Look up
          </Link>
          <Link href="/operator/exceptions" className="font-semibold underline underline-offset-2">
            Escalate
          </Link>
        </div>
      );
    }
    if (isMaintenance) {
      return (
        <>
          <div className="flex items-center gap-2 rounded-lg border border-action-warning/20 bg-action-warning/10 px-2.5 py-1.5 text-[11px] text-action-warning">
            <Wrench className="size-3.5 shrink-0" aria-hidden />
            <span className="font-semibold">Maintenance — scans disabled.</span>
            <button
              type="button"
              onClick={() => setOverrideOpen(true)}
              className="font-semibold underline underline-offset-2"
            >
              Override
            </button>
          </div>
          {overrideModal}
        </>
      );
    }
    if (isCurfew) {
      return (
        <div className="flex items-center gap-2 rounded-lg border border-action-warning/20 bg-action-warning/10 px-2.5 py-1.5 text-[11px] text-action-warning">
          <Moon className="size-3.5 shrink-0" aria-hidden />
          <span>Curfew advisory — scans still allowed.</span>
        </div>
      );
    }
    return null;
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (isMaintenance) setOverrideOpen(true);
          }}
          className={[
            "flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-bold tracking-wide",
            tone,
            pulse ? "animate-pulse" : "",
            isMaintenance ? "cursor-pointer hover:opacity-90" : "cursor-default",
          ].join(" ")}
          aria-label={`Gate mode: ${label}${isMaintenance ? " — tap to override" : ""}`}
        >
          <Icon className="size-3.5" aria-hidden />
          {label}
        </button>

        {isMaintenance && (
          <button
            type="button"
            onClick={() => setOverrideOpen(true)}
            className="text-xs text-action-warning underline underline-offset-2"
          >
            Override
          </button>
        )}

        {isCurfew && (
          <span className="text-xs text-action-warning/80">
            Scans still allowed — curfew advisory
          </span>
        )}

        {lockdown && (
          <button
            type="button"
            onClick={onDismissLockdown}
            className="ml-1 inline-flex items-center gap-1 text-xs text-white/90 underline underline-offset-2"
            aria-label="Dismiss lockdown message (scan remains disabled)"
          >
            <X className="size-3.5" aria-hidden /> dismiss message
          </button>
        )}
      </div>

      {lockdown && (
        <div
          role="alert"
          className="surface-card mt-1 max-w-md bg-action-danger/10 px-2 py-2 text-xs text-action-danger"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-3.5 shrink-0" aria-hidden />
            <span>
              <strong>Campus lockdown — all scans are blocked.</strong>{" "}
              {lockdown.message ?? "An administrator must lift the lockdown before any pass (camera, manual, or photo) can be verified."}
              {lockdown.scopes.length > 0 && <> Scopes: {lockdown.scopes.join(", ")}.</>}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-5.5">
            <Link
              href="/operator/lookup"
              className="font-semibold text-action-danger underline underline-offset-2 hover:text-action-danger/80"
            >
              Look up a person
            </Link>
            <Link
              href="/operator/exceptions"
              className="font-semibold text-action-danger underline underline-offset-2 hover:text-action-danger/80"
            >
              Flag / escalate
            </Link>
            <span className="text-action-danger/80">
              Scans resume when security administration lifts the lockdown.
            </span>
          </div>
        </div>
      )}

      <Modal
        isOpen={overrideOpen}
        onClose={() => {
          if (submitting) return;
          setOverrideOpen(false);
          setError(null);
        }}
        title="Override maintenance mode"
        size="sm"
      >
        <form onSubmit={submitOverride} className="space-y-3">
          <p className="text-sm text-text-secondary">
            Gate mode is <strong>MAINTENANCE</strong> and scans are currently
            disabled. Overriding records the reason in the audit log and is
            visible to supervisors.
          </p>
          <Input
            autoFocus
            label="Reason"
            placeholder="e.g. verified gate sensor OK after field check"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            required
          />
          {error && (
            <p role="alert" className="text-sm text-action-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOverrideOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !scanningAllowed}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                "Override and re-enable scans"
              )}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
