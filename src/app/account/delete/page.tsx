"use client";

import Link from "next/link";
import { useAuthStore } from "@/stores/authStore";
import { Trash2, ArrowLeft, AlertTriangle, Mail } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { COLLEGE } from "@/lib/college-config";

/**
 * Account deletion — DPDP Act §7 right to erasure.
 *
 * There is no self-serve deletion API (`/api/account/delete` does not exist).
 * Deletion requests are routed to the Data Protection Officer (dpo@jntuhcej.ac.in
 * per /privacy §8) and the support ticket flow. Do not call a non-existent
 * endpoint; do not add destructive client-side deletion logic.
 */
export default function AccountDeletePage() {
  const { user } = useAuthStore();

  return (
    <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-bg-base text-text-primary p-4">
      <div className="w-full max-w-md">
        <ContextSituationBar
          roleLabel="Account Owner"
          purpose="Request deletion of your personal data and disable your account."
          contextLabel="Account Deletion"
          statusTone="warn"
          statusPill="Irreversible"
          statusSummary={
            user
              ? `Deleting your account removes your ${COLLEGE.shortName} portal access. Records the institution must retain by law are kept confidentially for the statutory period, then securely deleted.`
              : "Deleting your account removes portal access. Statutorily-required records are retained confidentially, then securely deleted."
          }
          primaryAction={{ label: "File a Deletion Request", href: "/support" }}
          secondaryAction={{ label: "Back to Settings", href: "/settings" }}
        />
      </div>

      <div className="surface-card max-w-md w-full mt-4 text-center space-y-4 bg-bg-surface p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/10">
          <Trash2 className="h-6 w-6 text-action-danger" aria-hidden />
        </div>
        <div>
          <h1 className="text-base font-semibold text-text-primary">Delete your account</h1>
          <p className="mt-2 text-sm text-text-muted">
            This action disables your sign-in and requests erasure of personal
            data no longer required. Statutory academic and audit records
            continue to be kept confidentially for the retention period in the{" "}
            <Link href="/privacy" className="text-action-primary underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>

        <div className="surface-card flex items-start gap-2.5 bg-amber-500/10 p-3 text-left text-xs text-text-secondary">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-action-warning" aria-hidden />
          <span>
            Deletion is processed by the Data Protection Officer after identity
            verification. You will be notified of the outcome.
          </span>
        </div>

        <div className="surface-card flex items-start gap-2.5 bg-bg-elevated p-3 text-left text-xs text-text-muted">
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-action-primary" aria-hidden />
          <span>
            Direct DPO contact:{" "}
            <a href="mailto:dpo@jntuhcej.ac.in" className="text-action-primary underline">
              dpo@jntuhcej.ac.in
            </a>
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <Link
            href="/support"
            className="flex items-center justify-center gap-2 rounded-xl bg-action-danger px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            File deletion request
          </Link>
          <Link
            href="/settings"
            className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-text-secondary transition hover:bg-bg-elevated"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Cancel — back to settings
          </Link>
        </div>
      </div>
    </div>
  );
}
