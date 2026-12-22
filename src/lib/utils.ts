import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ScanDirection, ExitReason } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** Format an ISO timestamp with an explicit time zone (defaults to system local). */
export function fmtTime(iso: string | null, timeZone?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

export function getTimeAgo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const diff = Date.now() - t;
  if (diff < 0) return "in the future";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function getDirectionColor(direction: ScanDirection): string {
  return direction === "IN" ? "var(--action-primary)" : "var(--action-danger)";
}

export function getDirectionLabel(direction: ScanDirection): string {
  return direction === "IN" ? "ENTRY" : "EXIT";
}

export function getReasonColor(reason?: ExitReason): string {
  switch (reason) {
    case "Home Out": return "var(--action-danger)";
    case "Day Out": return "var(--action-warning)";
    case "Leave": return "var(--action-info)";
    default: return "var(--action-danger)";
  }
}

export function getReasonIcon(reason?: ExitReason): string {
  switch (reason) {
    case "Home Out": return "🏠";
    case "Day Out": return "☀️";
    case "Leave": return "📝";
    default: return "🚶";
  }
}

export function getStatusColor(status: string): string {
  switch (status) {
    case "IN": return "var(--action-primary)";
    case "OUT": return "var(--action-danger)";
    case "PENDING": return "var(--action-warning)";
    case "APPROVED": return "var(--action-primary)";
    case "REJECTED": return "var(--action-danger)";
    case "EXPIRED": return "var(--text-muted)";
    default: return "var(--text-muted)";
  }
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function getAvatarPlaceholder(name: string): string {
  const initials = getInitials(name) || "??";
  return `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'><circle cx='20' cy='20' r='20' fill='%231e293b'/><text x='50%' y='55%' text-anchor='middle' font-size='16' fill='%2394a3b8'>${initials}</text></svg>`;
}


export function getAvatarColor(name: string): string {
  const colors = [
    "bg-emerald-500/20 text-action-success",
    "bg-sky-500/20 text-action-info",
    "bg-violet-500/20 text-violet-400",
    "bg-rose-500/20 text-action-danger",
    "bg-amber-500/20 text-action-warning",
    "bg-blue-500/20 text-action-primary",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export function formatNumber(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-IN");
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

import { fetchWithTimeout } from "./fetch-with-timeout";

export async function authFetch(url: string, init: RequestInit = {}, timeoutMs = 15_000): Promise<Response> {
  return fetchWithTimeout(url, {
    ...init,
    headers: { ...getAuthHeaders(), ...(init.headers ?? {}) },
  }, timeoutMs);
}

export function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  try {
    // Primary source: the zustand auth store's persisted token (tokenStorage),
    // written to sessionStorage by the login flow under the key "auth.token".
    // The legacy `gate-monitor-auth` key is a fallback for pre-store sessions —
    // it is no longer written, so reading it first is what produced the
    // command-center 401 storm (an empty Authorization header).
    let token: string | null = null;
    let sessionToken: string | null = null;

    if (typeof window !== "undefined") {
      token =
        sessionStorage.getItem("auth.token") ||
        localStorage.getItem("auth.token") ||
        null;

      // X-Session-Token is persisted with the rest of the store under
      // `mycampus-auth` (user.currentSessionToken).
      try {
        const raw =
          sessionStorage.getItem("mycampus-auth") ||
          localStorage.getItem("mycampus-auth");
        if (raw) {
          const parsed = JSON.parse(raw);
          const state = parsed?.state ?? parsed ?? {};
          sessionToken = state.user?.currentSessionToken ?? null;
          if (!token) token = state.token ?? null;
        }
      } catch {
        /* ignore malformed store */
      }

      // Legacy fallback — older clients persisted under this key.
      if (!token && !sessionToken) {
        const raw =
          sessionStorage.getItem("gate-monitor-auth") ??
          localStorage.getItem("gate-monitor-auth");
        if (raw) {
          const parsed = JSON.parse(raw);
          const state = parsed?.state ?? parsed ?? {};
          token = state.token ?? null;
          sessionToken = sessionToken ?? state.user?.currentSessionToken ?? null;
        }
      }
    }

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    if (sessionToken) {
      headers["X-Session-Token"] = sessionToken;
    }

    return headers;
  } catch {
    return headers;
  }
}

/**
 * UUID / internal-identifier display guards.
 *
 * Raw database UUIDs (id, gateId, userId, sessionId, classId, departmentId)
 * are strictly sysadmin-only. Every other role must see a human identifier or
 * a neutral label — never the raw UUID. These helpers centralize that rule so
 * badge/label code cannot drift back to printing a raw id.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True when `s` is a database UUID (v1-v5 shape). */
export function isUuid(s: string | null | undefined): boolean {
  return typeof s === "string" && UUID_RE.test(s);
}

/**
 * Safe display label for an identifier that may be a UUID.
 * - empty/undefined/null → `fallback`
 * - a UUID              → a masked form (first 4 + "…" + last 4), never the full raw value
 * - a human code        → the value as-is (e.g. "gate-1", "23JJ1A0599", a ticket)
 */
export function displayId(
  s: string | null | undefined,
  fallback = "Unknown"
): string {
  if (!s) return fallback;
  if (!isUuid(s)) return s;
  // Mask: keep 4-char head + 4-char tail, drop the middle. Not reversible, not the raw UUID.
  const head = s.slice(0, 4);
  const tail = s.slice(-4);
  return `${head}…${tail}`;
}

/**
 * Humanize an internal snake_case enum / context code for UI display
 * (e.g. `chief_warden` → "Chief Warden"). Matches the existing
 * `workflow_type.replace(/_/g, " ")` convention. Empty → "Unknown".
 */
export function humanizeCode(
  s: string | null | undefined,
  fallback = "Unknown"
): string {
  if (!s) return fallback;
  return String(s).replace(/_/g, " ");
}

export { isSuperAdmin } from "./roles";


/**
 * authFetch POST a JSON body and parse the canonical envelope.
 *
 * Shared helper for the faculty pages' mutations: one place builds the
 * auth headers (via authFetch), sends the JSON body, and normalizes the
 * canonical envelope — resolving to the parsed JSON on success and throwing
 * with the server's `error.message` on a non-2xx or `{ success:false }`.
 */
export async function postJson(
  url: string,
  body: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const res = await authFetch(url, {
    method: "POST",
    body: JSON.stringify(body),
  });
  const json: Record<string, unknown> = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const msg =
      typeof json.error === "string"
        ? json.error
        : (json.error as { message?: string } | undefined)?.message ?? `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return json;
}
