"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Lock,
  UserCheck,
  ArrowRight,
  AlertCircle,
  ChevronLeft,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";
import { HelpTip } from "@/components/ui/help-tip";
import { useAuthStore } from "@/stores/authStore";
import type { Role } from "@/lib/types";
import { getDefaultRouteForRole } from "@/lib/route-helpers";

/** Google "G" logo mark (inline, no external asset / no new dependency). */
function GoogleMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M44.5 20.5H44v-4H24v8h12.8C34.4 30.9 30 34 24 34c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 2.9l5.7-5.7C34.5 4.2 29.5 2 24 2 12.9 2 4 10.9 4 22s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.5-3.5z"/>
      <path fill="#4285F4" d="M44 22c0-1.2-.1-2.4-.5-3.5H24v8h12.8C34.4 30.9 30 34 24 34c-6.6 0-12-5.4-12-12h-8v8c0 6.6 5.4 12 12 12s20-8.9 20-20z"/>
      <path fill="#34A853" d="M43.5 20.5H44V22c0 1.1-.1 2.1-.3 3.1C43.3 24.2 43.5 22.4 43.5 20.5z"/>
      <path fill="#FBBC05" d="M24 4c3.1 0 5.9 1.1 8.1 2.9l5.7-5.7C34.5 1.3 29.5 0 24 0L12.9 10.1C15.4 4.4 19.3 0 24 0z"/>
      <path fill="#4285F4" d="M12.9 37.9L6.5 31.5C4.5 34.5 4 38 4 42c0 4 .5 7.5 2.5 10.5z"/>
    </svg>
  );
}

interface LoginFormProps {
  title: string;
  subtitle?: string;
}

function formatLoginError(code?: string, defaultMsg?: string): string {
  switch (code) {
    case "INVALID_CREDENTIALS":
      return "Invalid username or password. Please try again.";
    case "LOCKED":
    case "ACCOUNT_LOCKED":
      return "Account locked after too many failed attempts. Try again in 15 minutes.";
    case "ACCOUNT_SUSPENDED":
      return "This account is suspended. Contact your administrator.";
    case "ACCOUNT_INACTIVE":
      return "This account is not active. Contact your administrator.";
    case "RATE_LIMITED":
      return "Too many login attempts. Please wait a minute and retry.";
    case "NETWORK_ERROR":
      return "Could not reach the server. Check your connection.";
    default:
      return defaultMsg || "Login failed. Please try again.";
  }
}

export function LoginForm({ title, subtitle }: LoginFormProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const searchParams = useSearchParams();
  const code = mounted ? searchParams?.get("code") : null;

  // ── Local form state (NOT tied to store.loading — that's the bug) ───────
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberLogin, setRememberLogin] = useState(false); // unchecked by default
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showResetFlow, setShowResetFlow] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);
  // Guard: prevents a second POST while the first is in-flight.
  // The `submitting` state disables the button visually, but a rapid
  // double-click can still fire before React re-renders. This ref
  // is synchronous and blocks the second call immediately.
  const inFlightRef = useRef(false);

  // Store selectors — read `authenticated` and `role`, NOT `loading`.
  const login = useAuthStore((s) => s.login);

  const role = useAuthStore((s) => s.role);


  // Track whether this mount should be allowed to redirect away from /login.
  // Two conditions, both required:
  //   1. `sessionValid` — the persisted session was re-verified server-side via
  //      /api/auth/session. Without this check, a user who landed on /login
  //      holding a STALE client-side `authenticated` flag (from localStorage,
  //      or a token that's about to expire on the server) gets instantly
  //      router.replace()'d to their default route on mount. That route's
  //      AuthGuard then calls checkSession(), the server 401s, the guard
  //      bounces back to /login, and this effect fires again — Chrome's
  //      "additional client-side redirect" loop.
  //   2. `role` is present (a real login or a verified session, not a stale
  //      flag that failed re-verification).
  const [sessionValid, setSessionValid] = useState(false);

  // ── Verify a rehydrated session exactly once on mount ────────────────────
  // Runs before the redirect effect below can act, so by the time
  // `sessionValid` flips, we KNOW the server actually accepts this session.
  useEffect(() => {
    const t = useAuthStore.getState();
    if (!t.authenticated || !t.role) return; // nothing to verify
    t.checkSession().then((ok) => setSessionValid(ok));
  }, []);

  // ── Post-auth redirect: only after the session was verified server-side ──
  // Users flagged password_must_change are routed to /settings/password
  // instead of their normal dashboard, so a temporary/admin-set credential
  // is rotated before they can reach any role UI.
  const mustChangePassword = useAuthStore((s) => s.mustChangePassword);
  useEffect(() => {
    if (!sessionValid || !role) return;
    if (mustChangePassword) {
      router.replace("/settings/password?mandatory=1");
      return;
    }
    // The edge middleware bounces unauthenticated role routes to
    // /login?next=<path>; honour `next` first, fall back to the legacy
    // `redirect` param, then to the role default. Without this the
    // "already logged in, reload /admin" flow landed on /login and
    // bounced straight back to the role default instead of the page the
    // user actually requested.
    const nextParam = searchParams?.get("next") ?? searchParams?.get("redirect");
    const target =
      nextParam && nextParam.startsWith("/")
        ? nextParam
        : getDefaultRouteForRole(role as Role);
    router.replace(target);
  }, [sessionValid, role, router, searchParams, mustChangePassword]);

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleFormSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      // Synchronous guard: block double-clicks before React re-renders.
      if (inFlightRef.current) return;
      setError(null);

      // Client-side validation
      const id = loginIdentifier.trim();
      if (!id) {
        setError("Please enter your username or roll number.");
        return;
      }
      if (!password) {
        setError("Please enter your password.");
        return;
      }

      inFlightRef.current = true;
      setSubmitting(true);
      try {
        const result = await login(id, password);
        if (result.success) {
          // A successful login IS a verified session — allow the redirect.
          setSessionValid(true);
        } else {
          setError(formatLoginError(result.code, result.error));
        }
      } catch {
        setError(formatLoginError("NETWORK_ERROR"));
      } finally {
        inFlightRef.current = false;
        setSubmitting(false);
      }
    },
    [loginIdentifier, password, login]
  );

  // ── Forgot-password flow ──────────────────────────────────────────────────
  const handlePasswordReset = useCallback(async () => {
    if (!resetEmail.trim()) {
      setError("Enter the email address on your account.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail.trim() }),
        credentials: "include",
      });
      if (res.ok) {
        setResetSent(true);
        setError(null);
      } else {
        setError("Could not send reset link. Try again.");
      }
    } catch {
      setError("Could not send reset link. Check your connection.");
    } finally {
      setSubmitting(false);
    }
  }, [resetEmail]);

  const disabled = submitting || !loginIdentifier.trim() || !password;

  // ── Google SSO (OAuth 2.0 authorization-code + PKCE, pre-auth entry) ────
  // Calls the public /api/v1/identity/auth/sso/google endpoint, which returns
  // the Google authorize URL. We redirect the browser there with the returned
  // `state`/`code_verifier` stashed (in-memory) so the OIDC callback can
  // complete the exchange. If the provider is not configured, the endpoint
  // returns a structured 503 — we surface that as a friendly notice instead of
  // a dead redirect. This is the "Sign in with Google" button on the page.
  const [ssoBusy, setSsoBusy] = useState(false);
  const [ssoNote, setSsoNote] = useState<string | null>(null);
  const ssoStateRef = useRef<{ state: string; codeVerifier: string } | null>(null);
  const ssoError = searchParams?.get("ssoError");
  const SSO_ERROR_COPY: Record<string, string> = {
    invalid_state: "Sign-in link expired or invalid. Please try again.",
    sso_unavailable: "Single sign-on is not available right now. Please sign in with your password.",
    sso_failed: "Single sign-on failed. Please sign in with your password.",
    provider_error: "The sign-in provider reported an error. Please try again.",
    email_not_verified: "Your Google email could not be verified. Use your institutional account email.",
    account_not_found: "No institutional account matches that Google email. Contact your administrator.",
    account_inactive: "This account is not active. Contact your administrator.",
    identity_conflict: "That identity is already linked to another account. Contact your administrator.",
  };

  const handleGoogleSso = useCallback(async () => {
    setSsoNote(null);
    setSsoBusy(true);
    try {
      // Architecture B: authenticate against Keycloak (Google brokers
      // inside Keycloak). The initiate route 302s browsers directly; we
      // ask for JSON so a mock/unconfigured deployment surfaces its
      // notice inline instead of bouncing the user to a dead page.
      const res = await fetch("/api/v1/identity/auth/sso/keycloak", {
        headers: { Accept: "application/json" },
      });
      const body = (await res.json().catch(() => null)) as
        | {
            success?: boolean;
            data?: { authorizeUrl?: string; state?: string; codeVerifier?: string };
            error?: { code?: string; message?: string };
          }
        | null;

      // Not configured / disabled → surface the honest message, no dead link.
      if (!res.ok || !body?.success || !body.data?.authorizeUrl) {
        const msg =
          body?.error?.message ??
          "Google sign-in is not enabled yet. An administrator must configure the Google SSO provider before you can sign in with Google.";
        setSsoNote(msg);
        return;
      }

      // State stays server-side (sso_nonce_store); the browser only
      // follows the authorize URL. Keycloak brokers Google upstream.
      ssoStateRef.current = { state: body.data.state ?? "", codeVerifier: "" };
      window.location.assign(body.data.authorizeUrl);
    } catch {
      setSsoNote("Could not reach the Google sign-in service. Check your connection and try again.");
    } finally {
      setSsoBusy(false);
    }
  }, []);

  // ── Reset-flow subview ────────────────────────────────────────────────────
  if (showResetFlow) {
    return (
      <div className="w-full max-w-sm space-y-5">
        <button
          type="button"
          onClick={() => {
            setShowResetFlow(false);
            setResetSent(false);
            setError(null);
          }}
          className="flex items-center gap-1 text-sm text-text-muted hover:text-text-primary"
        >
          <ChevronLeft className="h-4 w-4" /> Back to sign in
        </button>
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Reset password</h1>
          <p className="mt-1 text-sm text-text-muted">
            Enter the email address registered on your account. We&apos;ll send a one-time link to set a new password.
          </p>
        </div>
        {resetSent ? (
          <div className="surface-card bg-emerald-500/10 p-3 text-sm text-action-success space-y-1">
            <p>If that email exists, a reset link has been sent. Check your inbox and spam folder.</p>
            <p className="text-xs text-text-muted">
              No email on file? Contact your department or system administrator for a temporary password.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="reset-email" className="text-xs font-medium text-text-muted">
                Registered email address
              </label>
              <input
                id="reset-email"
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="you@college.edu"
                autoComplete="email"
                className="surface-card w-full bg-bg-surface px-3 py-2 text-sm text-text-primary"
              />
              <p className="text-[11px] text-text-muted">
                If you haven&apos;t linked an email yet, ask your administrator to reset your password.
              </p>
            </div>
            {error && (
              <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
                {error}
              </div>
            )}
            <button
              type="button"
              onClick={handlePasswordReset}
              disabled={submitting || !resetEmail.trim()}
              className="w-full rounded-xl bg-action-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-110 disabled:opacity-40"
            >
              {submitting ? "Sending…" : "Send reset link"}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── Login view ────────────────────────────────────────────────────────────
  // Live, reactive field validation (drives label + ring colors as the user types).
  const idTrim = loginIdentifier.trim();
  const identifierValid = /^[A-Za-z0-9._-]{3,}$/.test(idTrim);
  const passwordValid = password.length >= 6;
  const idState: "idle" | "valid" | "invalid" =
    idTrim.length === 0 ? "idle" : identifierValid ? "valid" : "invalid";
  const pwState: "idle" | "valid" | "invalid" =
    password.length === 0 ? "idle" : passwordValid ? "valid" : "invalid";
  const labelColor = (s: "idle" | "valid" | "invalid") =>
    s === "valid"
      ? "text-action-success"
      : s === "invalid"
        ? "text-action-danger"
        : "text-text-muted";
  const fieldRing = (s: "idle" | "valid" | "invalid") =>
    s === "valid"
      ? "border-action-success/60 focus-within:ring-2 focus-within:ring-action-success/30"
      : s === "invalid"
        ? "border-action-danger/60 focus-within:ring-2 focus-within:ring-action-danger/30"
        : "border-border focus-within:ring-2 focus-within:ring-border/40";

  return (
    <div className="w-full max-w-sm space-y-4 sm:space-y-5">
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-text-primary">{title}</h1>
      </div>

      {error && (
        <div
          role="alert"
          className="surface-card flex items-start gap-2 bg-rose-500/10 p-3 text-sm text-action-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleFormSubmit}
        action="/api/auth/login"
        method="POST"
        autoComplete="off"
        noValidate
        className="space-y-3 sm:space-y-4"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <label htmlFor="identifier" className={`text-xs font-medium transition-colors duration-300 ${labelColor(idState)}`}>
              Username / Roll number
            </label>
            <HelpTip
              label="Username or roll number help"
              align="left"
              text="Students: enter your college roll number (e.g. 23JJ1A0599). Faculty, wardens, operators, and staff: enter your assigned username."
            />
          </div>
          <div className={`relative surface-card bg-bg-surface transition-all duration-300 ${fieldRing(idState)}`}>
            <input
              id="identifier"
              name="login"
              type="text"
              value={loginIdentifier}
              onChange={(e) => setLoginIdentifier(e.target.value)}
              autoComplete="username"
              autoCapitalize="characters"
              required
              className="w-full bg-transparent px-3 py-2 pl-10 pr-9 text-sm text-text-primary outline-none"
            />
            <UserCheck className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors duration-300 ${labelColor(idState)}`} />
            {idState !== "idle" && (
              <span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold ${labelColor(idState)}`}>
                {idState === "valid" ? "✓" : "!"}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <label htmlFor="password" className={`text-xs font-medium transition-colors duration-300 ${labelColor(pwState)}`}>
              Password
            </label>
            <HelpTip
              label="Password help"
              align="left"
              text="First-time or admin-reset accounts will be prompted to set a new password right after signing in. Repeated failed attempts lock the account for 15 minutes."
            />
          </div>
          <div className={`relative surface-card bg-bg-surface transition-all duration-300 ${fieldRing(pwState)}`}>
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="w-full bg-transparent px-3 py-2 pl-10 pr-10 text-sm text-text-primary outline-none"
            />
            <Lock className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors duration-300 ${labelColor(pwState)}`} />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-text-muted"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs text-text-muted">
            <input
              type="checkbox"
              checked={rememberLogin}
              onChange={(e) => setRememberLogin(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-border"
            />
            Remember me
            <HelpTip
              label="Remember me help"
              align="left"
              text="Keeps your session active on this browser. Leave unchecked on shared or gate kiosk devices."
            />
          </label>
          <button
            type="button"
            onClick={() => setShowResetFlow(true)}
            className="text-xs text-action-primary hover:underline"
          >
            Forgot password?
          </button>
        </div>

        <div className="space-y-1.5">
          <button
            type="submit"
            disabled={disabled}
            className={`group flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-40 ${
              idState === "valid" && pwState === "valid"
                ? "bg-action-primary shadow-lg shadow-action-primary/30 hover:brightness-110 hover:shadow-action-primary/50 active:scale-[0.98]"
                : "bg-action-primary shadow-sm hover:brightness-110"
            }`}
          >
            {submitting ? "Signing in…" : "Sign In"}
            {!submitting && (
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-border" />
          <span className="text-[11px] uppercase tracking-wide text-text-muted">or</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <button
          type="button"
          onClick={() => void handleGoogleSso()}
          disabled={ssoBusy}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-bg-surface px-4 py-2.5 text-sm font-semibold text-text-primary transition-all hover:bg-bg-elevated disabled:cursor-not-allowed disabled:opacity-50"
        >
          <GoogleMark className="h-4 w-4" />
          {ssoBusy ? "Opening sign-in…" : "Sign in with Google"}
        </button>
        {ssoNote && <p className="text-xs text-amber-400">{ssoNote}</p>}
        {ssoError && SSO_ERROR_COPY[ssoError] && (
          <p role="alert" className="text-xs text-action-danger">{SSO_ERROR_COPY[ssoError]}</p>
        )}
      </form>

      {/* New account? */}
      {code ? (
        <p className="mt-4 text-center text-sm text-text-secondary">
          It looks like you have an activation code.{" "}
          <Link
            href={`/bootstrap?code=${encodeURIComponent(code)}`}
            className="font-medium text-action-primary hover:underline"
          >
            Activate your account
          </Link>
        </p>
      ) : (
        <p className="mt-4 text-center text-sm text-text-secondary">
          New account?{" "}
          <Link
            href="/bootstrap"
            className="font-medium text-action-primary hover:underline"
          >
            Activate with your enrollment code
          </Link>
        </p>
      )}

      <p className="text-center text-xs text-text-muted">
        Need help?{" "}
        <Link href="/help" prefetch={false} className="text-action-primary hover:underline">
          Contact your administrator
        </Link>
      </p>
    </div>
  );
}
