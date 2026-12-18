"use client";

import Link from "next/link";
import { useAuthStore } from "@/stores/authStore";
import { Clock, ArrowLeft, LogIn } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function SessionExpiredPage() {
  const { user } = useAuthStore();

  return (
    <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-bg-base text-text-primary p-4">
      <div className="w-full max-w-md">
        <ContextSituationBar
          roleLabel="Session"
          purpose="Your session has timed out for security."
          contextLabel="Session Expired"
          statusTone="warn"
          statusPill="Re-authenticate"
          statusSummary="For your security, sessions expire after a period of inactivity. Sign in again to pick up where you left off."
          primaryAction={{ label: "Sign in", href: "/login" }}
          secondaryAction={{ label: "Back to home", href: "/" }}
        />
      </div>

      <div className="surface-card max-w-md w-full mt-4 text-center space-y-4 bg-bg-surface p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10">
          <Clock className="h-6 w-6 text-action-primary" aria-hidden />
        </div>
        <div>
          <h1 className="text-base font-semibold text-text-primary">Session expired</h1>
          <p className="mt-2 text-sm text-text-muted">
            {user
              ? `Welcome back, ${user.name}. Your session has ended — sign in again to continue.`
              : "Your session has ended for security. Sign in again to continue."}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Link
            href="/login"
            className="flex items-center justify-center gap-2 rounded-xl bg-action-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-action-primary-hover"
          >
            <LogIn className="h-4 w-4" aria-hidden />
            Sign in again
          </Link>
          <Link
            href="/"
            className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-text-secondary transition hover:bg-bg-elevated"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
