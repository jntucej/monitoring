"use client";

import Link from "next/link";
import { useAuthStore } from "@/stores/authStore";
import { KeyRound, ArrowLeft, LogIn, ShieldAlert } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function UnauthorizedPage() {
  const { user } = useAuthStore();

  return (
    <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-bg-base text-text-primary p-4">
      <div className="w-full max-w-md">
        <ContextSituationBar
          roleLabel="Access Control"
          purpose="401 — your session could not be authenticated."
          contextLabel="Access Denied"
          statusTone="warn"
          statusPill={user ? "Session Invalid" : "Not Signed In"}
          statusSummary={
            user
              ? "Your session token was rejected or has timed out. Sign in again to restore access."
              : "This page requires a signed-in session. Sign in with your campus credentials to continue."
          }
          primaryAction={{ label: "Sign in", href: "/login" }}
          secondaryAction={{ label: "Back to home", href: "/" }}
        />
      </div>

      <div className="surface-card max-w-md w-full mt-4 text-center space-y-4 bg-bg-surface p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10">
          <KeyRound className="h-6 w-6 text-action-primary" aria-hidden />
        </div>
        <div>
          <h1 className="text-base font-semibold text-text-primary">401 — Unauthorized</h1>
          <p className="mt-2 text-sm text-text-muted">
            You need to be signed in to access this page.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Link
            href="/login"
            className="flex items-center justify-center gap-2 rounded-xl bg-action-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-action-primary-hover"
          >
            <LogIn className="h-4 w-4" aria-hidden />
            Sign in
          </Link>
          <Link
            href="/"
            className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-text-secondary transition hover:bg-bg-elevated"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to home
          </Link>
        </div>
        <p className="text-xs text-text-muted">
          <ShieldAlert className="mr-1 inline h-3.5 w-3.5" aria-hidden />
          If you believe this is an error, contact the campus help desk via{" "}
          <Link href="/support" className="text-action-primary underline">
            Support
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
