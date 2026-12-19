"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore, useHasHydrated } from "@/stores/authStore";
import type { Role } from "@/lib/types";

import { getDefaultRouteForRole } from "@/lib/route-helpers";

interface AuthGuardProps {
  children: React.ReactNode;
  allowedRoles?: Role[];
}

export function AuthGuard({ children, allowedRoles }: AuthGuardProps) {
  const router = useRouter();
  const hasHydrated = useHasHydrated();
  // Subscribe via individual selectors, not the whole store object. A full
  // `useAuthStore()` call re-renders this component on every store field
  // change (including transient loading flags), which cascades into the
  // child shell and triggers the React issue-310 "too many re-renders" loop on
  // operator consoles where AuthGuard wraps RoleDesktopShell.
  const user = useAuthStore((s) => s.user);
  const authenticated = useAuthStore((s) => s.authenticated);
  const checkSession = useAuthStore((s) => s.checkSession);
  const [isChecking, setIsChecking] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [timedOut] = useState(false);
  const redirectCountRef = useRef(0);
  const handledRef = useRef(false);
  const recoveryTriedRef = useRef(false);

  // Track actual mount to keep SSR + first client paint identical (both render
  // the loading spinner). React error 321 (hydration mismatch) fires when SSR
  // renders one branch and the first client render renders a different one —
  // this only happens when persisted state (localStorage) is available on the
  // client but not on the server.
  useEffect(() => { setMounted(true); }, []);

  const userId = user?.id;
  const userRole = user?.role;
  const gateId = user?.gateId;

  // Fix 6: set data-user-role on body for CSS/a11y
  useEffect(() => {
    if (userRole && typeof document !== "undefined") {
      document.body.setAttribute("data-user-role", userRole);
    }
  }, [userRole]);

  useEffect(() => {
    if (hasHydrated) return;
    const t = setTimeout(() => {
      try {
        useAuthStore.persist?.rehydrate();
      } catch {
        useAuthStore.getState().setHasHydrated(true);
      }
    }, 3000);
    return () => clearTimeout(t);
  }, [hasHydrated]);

  useEffect(() => {
    // Wait until store has hydrated from localStorage/sessionStorage
    if (!hasHydrated) return;

    // If not authenticated or no user set, redirect to login — guard against loops
    if (!authenticated || !userId) {
      if (handledRef.current) return;

      // A session may live only in the HttpOnly access_token cookie (SSO
      // callbacks mint cookies without touching localStorage). Try to
      // recover it before bouncing the user to /login: run checkSession
      // once, then let the redirect proceed on the next render if it
      // didn't authenticate.
      if (!recoveryTriedRef.current) {
        recoveryTriedRef.current = true;
        void checkSession();
        return;
      }

      handledRef.current = true;
      let targetRole: Role | null = null;

      if (typeof window !== "undefined") {
        const path = window.location.pathname;
        if (path.startsWith("/sysadmin")) targetRole = "sysadmin";
        else if (path.startsWith("/admin")) targetRole = "admin";
        else if (path.startsWith("/gate") || path.startsWith("/operator")) targetRole = "operator";
        else if (path.startsWith("/student")) targetRole = "student";
        else if (path.startsWith("/guardian")) targetRole = "guardian";
        else if (path.startsWith("/worker")) targetRole = "worker";
        else if (path.startsWith("/supervisor")) targetRole = "supervisor";
        else if (path.startsWith("/principal")) targetRole = "principal";
        else if (path.startsWith("/vice-principal")) targetRole = "vice_principal";
        else if (path.startsWith("/mess")) targetRole = "mess_incharge";
        else if (path.startsWith("/hostel-manager")) targetRole = "hostel_manager";
        else if (path.startsWith("/deputy-warden")) targetRole = "deputy_warden";
        else if (path.startsWith("/caretaker")) targetRole = "caretaker";
        else if (path.startsWith("/exam-branch")) targetRole = "exam_branch";
        else if (path.startsWith("/exam/superintendent")) targetRole = "exam_superintendent";
        else if (path.startsWith("/oie")) targetRole = "oie";
        else if (path.startsWith("/hod")) targetRole = "hod";
        else if (path.startsWith("/emo")) targetRole = "emo";
        else if (path.startsWith("/staff")) targetRole = "staff";
        else if (path.startsWith("/faculty")) targetRole = "faculty";
        else if (path.startsWith("/person")) targetRole = "student";
      }

      if (!targetRole && allowedRoles && allowedRoles.length > 0) {
        targetRole = allowedRoles[0];
      }

      const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
      const loginUrl = targetRole
        ? `/login?role=${targetRole}${currentPath ? `&next=${encodeURIComponent(currentPath)}` : ""}`
        : `/login${currentPath ? `?next=${encodeURIComponent(currentPath)}` : ""}`;
      router.replace(loginUrl);
      return;
    }

    // Check role authorization if specified
    if (allowedRoles && allowedRoles.length > 0 && userRole && !allowedRoles.includes(userRole)) {
      if (redirectCountRef.current >= 3) return; // 3-strike guard
      redirectCountRef.current += 1;
      const defaultRoute = getDefaultRouteForRole(userRole, gateId);
      router.replace(defaultRoute);
      return;
    }

    setIsChecking(false);
  }, [hasHydrated, authenticated, userId, userRole, gateId, allowedRoles, router, checkSession]);

  // Revalidate session asynchronously
  useEffect(() => {
    if (!hasHydrated || !authenticated || !userId) return;
    checkSession();
  }, [hasHydrated, authenticated, userId, checkSession]);

  if (timedOut && !hasHydrated) {
    router.replace("/login");
    return (
      <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-bg-base px-6 text-center text-text-primary" role="status" aria-live="polite" aria-busy="true">
        <div className="mb-4 size-8 rounded-full border-4 border-action-success border-t-transparent animate-spin motion-reduce:animate-none" aria-hidden />
        <p className="text-xs font-semibold text-text-muted">Checking your session…</p>
      </div>
    );
  }

  // Before mount (SSR + first client paint): always show the spinner.
  // This guarantees identical markup server-side and on first hydration,
  // preventing React error 321.
  if (!mounted || !hasHydrated || isChecking || !authenticated || !user) {
    return (
      <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-bg-base px-6 text-center text-text-primary" role="status" aria-live="polite" aria-busy="true">
        <div className="mb-4 size-8 rounded-full border-4 border-action-success border-t-transparent animate-spin motion-reduce:animate-none" aria-hidden />
        <p className="text-xs font-semibold text-text-muted">Loading your dashboard…</p>
        <span className="sr-only">Please wait while we load your account details.</span>
      </div>
    );
  }

  return <>{children}</>;
}
