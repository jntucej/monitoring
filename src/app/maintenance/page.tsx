"use client";

import Link from "next/link";
import { Wrench, ArrowLeft } from "lucide-react";
import { COLLEGE } from "@/lib/college-config";
import { PhoneLink } from "@/components/shared/ContactLink";

export default function MaintenancePage() {
  return (
    <main
      id="main-content"
      className="min-h-dvh flex flex-col items-center justify-center bg-bg-base px-4 py-12 text-text-primary"
    >
      <div className="w-full max-w-md text-center space-y-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-bg-elevated border border-border">
          <Wrench className="h-7 w-7 text-action-primary" aria-hidden />
        </div>

        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Scheduled maintenance in progress
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">
            {COLLEGE.shortName} campus portal is temporarily offline for planned
            system upgrades. All records are safe — scans, passes, and
            attendance continue to be logged by the gate and remain available
            once the system is back online.
          </p>
        </div>

        <div className="surface-card bg-bg-surface p-4 text-left text-xs space-y-2 text-text-muted">
          <p>
            <strong className="text-text-secondary">Estimated duration:</strong>{" "}
            30–60 minutes
          </p>
          <p>
            <strong className="text-text-secondary">If it&apos;s urgent:</strong>{" "}
            gate operators have paper pass registers; contact your department
            office at <PhoneLink phone={`+91${COLLEGE.phone}`} label={`+91 ${COLLEGE.phone}`} />
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to home
          </Link>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-action-primary-hover"
          >
            Try again
          </button>
        </div>
      </div>
    </main>
  );
}
