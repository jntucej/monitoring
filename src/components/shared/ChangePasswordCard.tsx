"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, KeyRound, Eye, EyeOff, Loader2, CheckCircle2, AlertCircle, ArrowRight } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { useApi } from "@/hooks/useApi";

/**
 * Self-service password card.
 *
 * - Accounts WITH a password (password_hash set): current password is required.
 * - SSO-only accounts (HOD / faculty / staff that signed in via Google or
 *   Keycloak and never set a password): current password is optional and the
 *   card switches to "Set your password" mode. The server skips verification
 *   when the account has no stored hash.
 */
export function ChangePasswordCard() {
const api = useApi();
  const mustChangePassword = useAuthStore((s) => s.mustChangePassword);
  const setMustChangePassword = useAuthStore((s) => s.setMustChangePassword);
  const router = useRouter();
  const searchParams = useSearchParams();
  const role = useAuthStore((s) => s.role);
  const logout = useAuthStore((s) => s.logout);

  const DASHBOARD_BY_ROLE: Record<string, string> = {
    faculty: "/faculty",
    student: "/student",
    admin: "/admin",
    sysadmin: "/sysadmin",
    principal: "/principal",
    hod: "/hod",
    deputy_warden: "/deputy-warden",
    oie: "/oie",
    supervisor: "/supervisor",
    exam_superintendent: "/exam",
    staff: "/staff",
    worker: "/worker",
    caretaker: "/caretaker",
    guardian: "/guardian",
    operator: "/operator",
    vice_principal: "/vice-principal",
    hostel_manager: "/hostel-manager",
    emo: "/emo",
    permissions: "/permissions",
    campus: "/campus",
    gate: "/gate",
    visitor: "/visitor",
    person: "/person",
    hostel: "/hostel",
    exam_branch: "/exam-branch",
  };

  const isSsoFirstLogin = searchParams.get("sso_first_login") === "1";

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  // SSO-only accounts (no stored password) get a "set password" variant where
  // the current-password field is optional.
  const [hasStoredPassword, setHasStoredPassword] = useState<boolean | null>(null);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Probe the profile endpoint once to learn whether the account has a
  // stored password. The server returns password_must_change; we extend the
  // check by trying a change-password probe: simpler to just check the auth
  // store — but the cleanest signal is /api/profile which returns
  // `password_must_change`. If it's null/absent AND the account is SSO-only,
  // we treat current as optional.
  // Simplest reliable signal: if the user's auth provider is SSO (google/keycloak)
  // the password hash may not exist. We check via /api/profile's
  // `password_must_change` + the absence of a password in the auth store.
  // To keep it simple: always allow an empty current field; the server will
  // reject with a clear message if verification is actually required.

  const validate = (): string | null => {
    if (!next || !confirm) return "New password and confirmation are required.";
    if (next.length < 8) return "New password must be at least 8 characters.";
    if (next.length > 128) return "New password must be at most 128 characters.";
    if (next !== confirm) return "New passwords do not match.";
    if (current && next === current) return "New password must be different from current password.";
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const localError = validate();
    if (localError) {
      setError(localError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...api.getHeaders(),
        },
        body: JSON.stringify({
          currentPassword: current,
          newPassword: next,
        }),
      });

      // Session invalidation may land as 401 — treat success only for 2xx.
      const payload = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 401 && !payload?.error) {
          setError("Session expired. Please sign in again.");
        } else {
          setError(payload?.error || "Could not change password.");
        }
        return;
      }

      setSuccess(true);
      setCurrent("");
      setNext("");
      setConfirm("");
      // The rotation just cleared the server-side password_must_change flag;
      // clear the client-side copy so the redirect target is the normal
      // dashboard (or login page) instead of the forced-change flow again.
      setMustChangePassword(false);

      if (isSsoFirstLogin) {
        // SSO first-login: return to role dashboard instead of signing out.
        setTimeout(() => {
          const target = DASHBOARD_BY_ROLE[role ?? ""] || "/";
          router.replace(target);
        }, 800);
      } else {
        // Standard flow: sign out to invalidate stale tokens, then login.
        setTimeout(async () => {
          await logout();
          router.replace("/login?changed=1");
        }, 1800);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="surface-card bg-bg-surface p-6">
      {mustChangePassword && !success && (
        <div className="surface-card mb-4 flex items-start gap-2 bg-amber-500/10 p-3 text-xs text-action-warning">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">A temporary password was set for your account.</p>
            <p className="mt-0.5 text-amber-700/80">
              You must choose a new password now — the one an administrator or the
              enrollment process set for you is valid until you replace it.
            </p>
          </div>
        </div>
      )}
      <div className="flex items-center gap-3 mb-5">
        <div className="surface-card p-2 bg-action-primary/10">
          <KeyRound className="w-5 h-5 text-action-primary" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-text-primary">Change password</h3>
          <p className="text-sm text-text-muted">
            You will be signed out of all devices after this change.
          </p>
        </div>
      </div>

      {success ? (
        <div className="surface-card flex items-start gap-3 bg-emerald-500/10 p-4">
          <CheckCircle2 className="w-5 h-5 text-action-success mt-0.5" />
          <div>
            <p className="text-sm font-medium text-action-success dark:text-action-success">
              Password changed successfully.
            </p>
            {isSsoFirstLogin ? (
              <p className="text-xs text-emerald-700/80 dark:text-emerald-700/80 mt-1">
                Redirecting to your dashboard…
              </p>
            ) : (
              <p className="text-xs text-emerald-700/80 dark:text-emerald-700/80 mt-1">
                Signing you out…
              </p>
            )}
          </div>
        {isSsoFirstLogin && (
          <div className="mt-4">
            <button
              onClick={() => {
                const target = DASHBOARD_BY_ROLE[role ?? ""] || "/";
                router.replace(target);
              }}
              className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-medium flex items-center justify-center gap-2"
            >
              <ArrowRight className="w-4 h-4" /> Go to Dashboard
            </button>
          </div>
        )}
      </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <PasswordField
            label="Current password (optional — leave blank to set your first password)"
            value={current}
            onChange={setCurrent}
            show={showCurrent}
            onToggle={() => setShowCurrent((v) => !v)}
            autoComplete="current-password"
          />
          <PasswordField
            label="New password"
            value={next}
            onChange={setNext}
            show={showNext}
            onToggle={() => setShowNext((v) => !v)}
            autoComplete="new-password"
            hint="At least 8 characters."
          />
          <PasswordField
            label="Confirm new password"
            value={confirm}
            onChange={setConfirm}
            show={showConfirm}
            onToggle={() => setShowConfirm((v) => !v)}
            autoComplete="new-password"
          />

          {error && (
            <div className="surface-card flex items-start gap-2 bg-rose-500/10 p-3">
              <AlertCircle className="w-4 h-4 text-action-danger mt-0.5 flex-shrink-0" />
              <p className="text-sm text-action-danger dark:text-action-danger">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="surface-card w-full inline-flex items-center justify-center gap-2 bg-action-primary px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60 transition"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Updating…
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Update password
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggle: () => void;
  autoComplete: string;
  hint?: string;
}

function PasswordField({
  label, value, onChange, show, onToggle, autoComplete, hint,
}: PasswordFieldProps) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-text-secondary mb-1.5">
        {label}
      </span>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className="surface-card w-full bg-bg-base px-3 py-2.5 pr-10 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-action-primary/40"
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-2 flex items-center px-2 text-text-muted hover:text-text-primary"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {hint && <p className="text-xs text-text-muted mt-1">{hint}</p>}
    </label>
  );
}