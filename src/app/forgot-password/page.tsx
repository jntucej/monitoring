"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Mail, CheckCircle2, AlertCircle, ArrowLeft } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

type ForgotState = "idle" | "submitting" | "success" | "error";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<ForgotState>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);

      if (!email.trim()) {
        setError("Enter the email address linked to your account.");
        setState("error");
        return;
      }

      setState("submitting");
      try {
        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim() }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success) {
          setError(
            json?.error?.message ??
              "Could not send reset link. Check your connection and try again.",
          );
          setState("error");
          return;
        }
        setError(null);
        setState("success");
      } catch {
        setError("Network error — please retry.");
        setState("error");
      }
    },
    [email],
  );

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-bg-base p-4 sm:p-8 space-y-4">
      <div className="w-full max-w-md">
        <ContextSituationBar
          roleLabel="Account Recovery"
          purpose="Request a one-time password reset link sent to your registered email."
          contextLabel="Forgot Password"
          statusTone={state === "success" ? "ok" : "info"}
          statusPill={state === "success" ? "Link Sent" : "Request Reset"}
          statusSummary={
            state === "success"
              ? "If an account exists for that address, a reset link is on its way. Check your inbox (and spam folder)."
              : "Enter the email you use to sign in and we will send a secure reset link."
          }
          primaryAction={{ label: "Back to Sign In", href: "/login" }}
        />
      </div>

      <div className="surface-card w-full max-w-md space-y-4 bg-bg-surface/80 p-6">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-action-primary" />
          <h1 className="text-lg font-bold text-text-primary">Forgot your password?</h1>
        </div>
        <p className="text-sm text-text-muted">
          We will email you a secure link to reset your password. The link is
          one-time and expires after 1 hour.
        </p>

        {state === "success" ? (
          <div className="space-y-4">
            <div className="surface-card bg-emerald-500/10 p-4 text-sm text-action-success space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5" aria-hidden />
                <span className="font-medium">Reset link sent</span>
              </div>
              <p className="text-xs text-text-muted">
                If you do not receive the email within a few minutes, check
                your spam folder or try a different address.
              </p>
            </div>
            <Link
              href="/login"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-action-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-action-primary-hover"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="space-y-1">
              <label htmlFor="reset-email" className="text-xs font-medium text-text-muted">
                Email address
              </label>
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@jntuhcej.ac.in"
                className="surface-card w-full bg-bg-surface px-3 py-2 text-sm text-text-primary outline-none"
                disabled={state === "submitting"}
              />
            </div>

            {error ? (
              <div role="alert" className="surface-card flex items-start gap-2 bg-rose-500/10 p-3 text-sm text-action-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={state === "submitting"}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-action-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {state === "submitting" ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
