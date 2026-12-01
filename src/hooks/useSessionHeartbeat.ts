"use client";

// useSessionHeartbeat — keeps the live session row's IP / user agent current.
//
// The browser cannot read the caller's public IP reliably (WebRTC is blocked
// or masked in most browsers), but the server can: every request already
// carries the client address. This hook simply tells the server "I'm still
// here, from this address" on:
//   - first authenticated render
//   - client-side route change
//   - tab focus / visibility return / network reconnect
//   - a 4-minute interval while the tab is visible
//
// POST /api/auth/heartbeat then updates `sessions.ip_address`,
// `sessions.user_agent` and `sessions.last_seen_at`, and kicks off cached
// reverse geolocation in the background. Result: the sysadmin Active Sessions
// console shows where a user is *now*, not just where they logged in.

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";

const INTERVAL_MS = 4 * 60 * 1000;
const MIN_GAP_MS = 20 * 1000;

/** Return a still-valid access token, or null when it is missing/expiring.
 *  Sending a stale Authorization header would make the server ignore the
 *  fresher httpOnly cookie, so an expired token is deliberately omitted. */
function usableToken(): string | null {
  const storeToken = useAuthStore.getState().token;
  const token =
    storeToken ??
    (typeof window === "undefined"
      ? null
      : sessionStorage.getItem("auth.token") ?? localStorage.getItem("auth.token"));
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = JSON.parse(
      atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
    ) as { exp?: number };
    if (typeof json.exp === "number" && json.exp * 1000 - Date.now() < 30_000) {
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

export function useSessionHeartbeat() {
  const authenticated = useAuthStore((s) => s.authenticated);
  const userId = useAuthStore((s) => s.user?.id);
  const pathname = usePathname();
  const lastPingRef = useRef(0);

  useEffect(() => {
    if (!authenticated || !userId) return;
    let cancelled = false;

    const ping = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastPingRef.current < MIN_GAP_MS) return;
      lastPingRef.current = now;

      const token = usableToken();
      void fetch("/api/auth/heartbeat", {
        method: "POST",
        credentials: "include",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: "{}",
      }).catch(() => undefined);
    };

    ping();

    const timer = window.setInterval(ping, INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") ping();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onVisible);
    // Returning from the back/forward cache does not always fire focus or
    // visibilitychange, so ping explicitly when the page is restored.
    window.addEventListener("pageshow", onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, [authenticated, userId, pathname]);
}
