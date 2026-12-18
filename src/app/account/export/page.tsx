"use client";

import Link from "next/link";
import { useAuthStore } from "@/stores/authStore";
import { FileDown, ArrowLeft, ShieldCheck } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

/**
 * Data export — DPDP Act §7 access/right-to-data-ported request.
 *
 * There is no self-serve export API yet (`/api/account/export` does not
 * exist). This page submits the request through the `/support` ticket flow,
 * matching how `/privacy` §7 routes DPDP rights to the DPO. Do not call a
 * non-existent endpoint.
 */
export default function AccountExportPage() {
  const { user } = useAuthStore();

  return (
    <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-bg-base text-text-primary p-4">
      <div className="w-full max-w-md">
        <ContextSituationBar
          roleLabel="Account Owner"
          purpose="Request a copy of the personal data the portal holds about you."
          contextLabel="Data Export"
          statusTone="info"
          statusPill="On Request"
          statusSummary={
            user
              ? `Export requests for ${user.name} are handled by the Data Protection Officer and delivered as a structured file within the statutory period.`
              : "Export requests are handled by the Data Protection Officer and delivered within the statutory period."
          }
          primaryAction={{ label: "File a Support Ticket", href: "/support" }}
          secondaryAction={{ label: "Back to Settings", href: "/settings" }}
        />
      </div>

      <div className="surface-card max-w-md w-full mt-4 text-center space-y-4 bg-bg-surface p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-action-primary/10">
          <FileDown className="h-6 w-6 text-action-primary" aria-hidden />
        </div>
        <div>
          <h1 className="text-base font-semibold text-text-primary">Request your data</h1>
          <p className="mt-2 text-sm text-text-muted">
            Under the DPDP Act, 2023 you can request a portable copy of the
            personal data this portal processes on your behalf — gate movement,
            passes, attendance, mess, and support records.
          </p>
        </div>
        <div className="surface-card bg-bg-elevated p-3 text-left text-xs text-text-muted space-y-1.5">
          <p className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-action-success" aria-hidden />
            Identity is verified against your signed-in session before any data is released.
          </p>
          <p>How: open a Support ticket, select &ldquo;Data access / export&rdquo;, and the DPO will respond within the statutory period.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Link
            href="/support"
            className="flex items-center justify-center gap-2 rounded-xl bg-action-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-action-primary-hover"
          >
            <FileDown className="h-4 w-4" aria-hidden />
            File export request
          </Link>
          <Link
            href="/privacy"
            className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-text-secondary transition hover:bg-bg-elevated"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Read the Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
