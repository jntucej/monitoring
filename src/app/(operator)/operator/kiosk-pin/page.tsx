"use client";

import { useState } from "react";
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
import { useAuthStore, tokenStorage } from "@/stores/authStore";
import { InputOTP } from "@/components/ui/input-otp";

/**
 * Kiosk PIN entry for unattended operator terminals.
 *
 * POSTs { pin } to /api/operator/kiosk-session, which mints an operator-scoped
 * session for the designated kiosk default operator (modes: TRUSTED_IP,
 * PIN_REQUIRED, or open-non-prod). On success we install the returned tokens
 * into the auth store and drop the operator into their desk. The response's
 * `noGate` flag tells us whether the freshly minted operator has a gate yet —
 * if so we send them to the claim page instead of the scan desk.
 */
export default function OperatorKioskPinPage() {
  const user = useAuthStore((s) => s.user);
  const setRole = useAuthStore((s) => s.setRole);
  const checkSession = useAuthStore((s) => s.checkSession);

  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const submit = async () => {
    const trimmed = pin.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccess(false);
    try {
      const res = await fetch("/api/operator/kiosk-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: trimmed }),
      });
      const body = await res.json().catch(() => ({}));
      if (body?.success) {
        // Install the freshly minted kiosk session into the auth store so the
        // whole operator app (gate desk, scans, claims) runs on these tokens.
        tokenStorage.set({
          token: body.data.accessToken,
          refreshToken: body.data.refreshToken,
        });
        setSuccess(true);
        // Hydrate the user row for the minted subject, then route to their
        // desk — or to the claim page if no gate is bound yet.
        await checkSession();
        setRole("operator");
        const target =
          body.data.noGate || !body.data.gateId ? "/operator/claim" : `/gate/${body.data.gateId}`;
        window.location.replace(target);
        return;
      }
      const errCode = body?.error?.code;
      if (errCode === "PIN_INVALID") {
        setError("PIN is incorrect. Please retry.");
      } else if (errCode === "PIN_REQUIRED" || errCode === "KIOSK_OPEN_REFUSED") {
        setError(
          "This terminal needs a kiosk operator PIN. Ask your supervisor to set KIOSK_SESSION_REQUIRE_PIN."
        );
      } else if (errCode === "KIOSK_IP_NOT_TRUSTED") {
        setError("This terminal is not in the trusted kiosk IP list.");
      } else if (errCode === "KIOSK_MISCONFIGURED") {
        setError(body?.error?.message || "Kiosk operator is not configured.");
      } else if (errCode === "ACCOUNT_INACTIVE") {
        setError("The kiosk operator account is not active.");
      } else {
        setError(body?.error?.message || "Could not start the kiosk session.");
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
        title="Kiosk PIN"
        subtitle="Start a kiosk session on this terminal with the operator PIN"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Configure device terminal quick-unlock PIN for secure shift lock and re-entry"
        contextLabel="Kiosk Security"
        statusSummary="Set or update your 4-digit terminal quick-authentication PIN for fast kiosk re-activation."
        why="The kiosk PIN allows fast locking and unlocking of active scan terminals between operator breaks without logging out completely."
        primaryAction={{ label: "Claim Gate", href: "/operator/claim" }}
        secondaryAction={{ label: "Security Profile", href: "/operator/profile" }}
      />

      <div className="mx-auto w-full max-w-md">
        <OperatorCard>
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              Enter the operator PIN for this terminal to start a kiosk session.
              {user?.gateId
                ? " You already have a gate assigned and can proceed to the desk after sign-in."
                : " If no gate is bound yet, you will be sent to claim one."}
            </p>

            <div>
              <span
                id="kiosk-pin-label"
                className="mb-2 block text-xs font-semibold uppercase tracking-wide text-text-muted"
              >
                Operator PIN
              </span>
              <div
                className="flex justify-center py-2"
                role="group"
                aria-labelledby="kiosk-pin-label"
              >
                <InputOTP
                  maxLength={6}
                  value={pin}
                  onChange={(value) => {
                    setPin(value.replace(/[^0-9]/g, ""));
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

            {error && <OperatorAlert tone="danger">{error}</OperatorAlert>}

            {success && !error && (
              <OperatorAlert tone="success">
                Kiosk session started. Taking you to your desk…
              </OperatorAlert>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={submitting || pin.length === 0}
              className={operatorButtonClass("success", "md", "w-full")}
            >
              {submitting ? (
                <>
                  <Loader2
                    className="size-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  Starting session…
                </>
              ) : (
                <>
                  <KeyRound className="size-4" aria-hidden="true" />
                  Sign in to kiosk
                </>
              )}
            </button>
          </div>
        </OperatorCard>
      </div>

      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
    </div>
  );
}
