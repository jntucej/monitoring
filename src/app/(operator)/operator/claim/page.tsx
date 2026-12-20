"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
import { InputOTP } from "@/components/ui/input-otp";
import { displayId } from "@/lib/utils";

/**
 * Operator claim page — redeem a 6-digit claim code minted by a supervisor
 * at /api/supervisor/claim-codes, which binds the operator to that gate.
 *
 * Flow: operator lands here (from the /operator desk when they have no gate
 * assigned), enters the code, POSTs { code } to /api/operator/claim-gate.
 * On success the operator's users.location_id is bound and the auth cache is
 * evicted server-side; we refresh the user row and route them to the gate
 * desk. If they already have a gate assigned the API returns ALREADY_ASSIGNED
 * — we show that and link back to their desk instead of claiming again.
 */
export default function OperatorClaimPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const checkSession = useAuthStore((s) => s.checkSession);
  const setRole = useAuthStore((s) => s.setRole);

  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimedGateName, setClaimedGateName] = useState<string | null>(null);

  const authHeaders = {
    Authorization: `Bearer ${token ?? ""}`,
    "Content-Type": "application/json",
  };

  const submit = async () => {
    const trimmed = code.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/operator/claim-gate", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ code: trimmed }),
      });
      const body = await res.json().catch(() => ({}));
      if (body?.success) {
        setClaimedGateName(body?.data?.locationName ?? null);
        // Re-hydrate the user row so the desk shows the freshly bound gate.
        await checkSession();
        setRole("operator");
        // Route to the gate desk for the freshly claimed gate.
        if (body?.data?.gateId) {
          router.push(`/gate/${body.data.gateId}`);
          return;
        }
        router.push("/operator");
        return;
      }
      const errCode = body?.error?.code;
      if (errCode === "ALREADY_ASSIGNED") {
        setError(
          body?.error?.message ||
            "You already have a gate assigned. Open your desk instead of claiming a new one."
        );
      } else if (errCode === "CODE_REQUIRED") {
        setError("Enter the 6-digit claim code your supervisor gave you.");
      } else {
        setError(body?.error?.message || "Claim failed. Check the code and try again.");
      }
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Claim your gate"
        subtitle="Redeem the one-time code from your supervisor to bind this operator to a gate"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Claim physical gate assignment for the shift using supervisor-issued authorization tokens"
        contextLabel="Gate Claim Terminal"
        statusSummary="Enter the gate claim PIN or select an unassigned terminal to activate your scanner session."
        why="Claiming ties your operator identity to the specific physical gate terminal and begins scan logging for the shift."
        primaryAction={{ label: "Set Kiosk PIN", href: "/operator/kiosk-pin" }}
        secondaryAction={{ label: "Operator Home", href: "/operator" }}
      />

      <div className="mx-auto w-full max-w-lg">
        <OperatorCard>
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              Enter the 6-digit code a supervisor generated for you. It is one-time use and binds
              you to that gate. You can only claim if you do not already have a gate assigned.
            </p>

            <div>
              <span
                id="claim-code-label"
                className="mb-2 block text-xs font-semibold uppercase tracking-wide text-text-muted"
              >
                Claim code
              </span>
              <div
                className="flex justify-center py-2"
                role="group"
                aria-labelledby="claim-code-label"
              >
                <InputOTP
                  maxLength={6}
                  value={code}
                  onChange={(val) => {
                    setCode(val.replace(/[^0-9]/g, ""));
                    setError(null);
                  }}
                  onComplete={() => submit()}
                  disabled={submitting}
                  inputMode="numeric"
                >
                  <InputOTP.Group>
                    <InputOTP.Slot index={0} />
                    <InputOTP.Slot index={1} />
                    <InputOTP.Slot index={2} />
                  </InputOTP.Group>
                  <InputOTP.Separator />
                  <InputOTP.Group>
                    <InputOTP.Slot index={3} />
                    <InputOTP.Slot index={4} />
                    <InputOTP.Slot index={5} />
                  </InputOTP.Group>
                </InputOTP>
              </div>
            </div>

            {error && (
              <OperatorAlert
                tone="danger"
                action={
                  user?.gateId ? (
                    <button
                      type="button"
                      onClick={() => router.push(`/gate/${user.gateId}`)}
                      className={operatorButtonClass("secondary", "sm")}
                    >
                      Open current gate
                    </button>
                  ) : undefined
                }
              >
                {error}
              </OperatorAlert>
            )}

            {claimedGateName && !error && (
              <OperatorAlert tone="success">
                Gate claimed ({claimedGateName}). Routing to your desk…
              </OperatorAlert>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={submitting || code.length < 4}
              className={operatorButtonClass("success", "md", "w-full")}
            >
              {submitting ? (
                <>
                  <Loader2
                    className="size-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  Claiming…
                </>
              ) : (
                <>
                  <KeyRound className="size-4" aria-hidden="true" />
                  Claim gate
                </>
              )}
            </button>

            {user?.gateId && (
              <p className="text-center text-xs text-text-muted">
                You already have gate{" "}
                <span className="font-mono text-text-secondary">
                  {displayId(user.gateId, "assigned")}
                </span>{" "}
                assigned. Use the action above to return to your desk.
              </p>
            )}
          </div>
        </OperatorCard>
      </div>

      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
    </div>
  );
}
