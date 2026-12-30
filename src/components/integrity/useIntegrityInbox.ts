"use client";

// useIntegrityInbox — the data layer for the "Needs Wiring" UI kit.
//
// Wraps GET /api/integrity/inbox + /api/integrity/uncategorized in the app's
// standard useApiResource (shared cache + cross-invalidation via
// invalidateApiCache). No polling: the inbox refetches on navigation and
// after a wire/forward mutation invalidates it.

import { useCallback, useState } from "react";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";

export interface InboxIssue {
  id: string;
  rule: string;
  entity_type: string;
  entity_id: string;
  severity: string;
  status: string;
  owner_role: string | null;
  owner_scope: string | null;
  detected_source: string; // API | IMPORT | DB_TRIGGER | RECONCILER
  last_detected_at: string;
  /** Wire targets this rule accepts (from the server allowlist). [] = forward-only. */
  wireable_targets: string[];
  evidence?: Record<string, unknown>;
}

export interface InboxResponse {
  role: string;
  scoped: boolean;
  page: number;
  limit: number;
  total: number;
  issues: InboxIssue[];
}

export interface UncategorizedPerson {
  userId: string;
  name: string | null;
  role: string;
  missing_fields: string[];
  first_detected: string | null;
}

export interface UncategorizedResponse {
  role: string;
  scoped: boolean;
  total: number;
  people: UncategorizedPerson[];
}

/** "I-11-faculty-unassigned" → "I-11 · Faculty unassigned" (display only). */
export function ruleLabel(rule: string): string {
  const m = rule.match(/^I-(\d+)-(.*)$/);
  if (!m) return rule;
  const human = m[2]
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return `I-${m[1]} · ${human}`;
}

// The app's cookie-based CSRF token (same pattern as the other mutation
// surfaces). `x-csrf-token` rides along on every POST in this kit.
function csrfHeader(): Record<string, string> {
  if (typeof document === "undefined") return {};
  const token = document.cookie.match(/__Host-gate_csrf=([^;]+)/)?.[1] ?? "csrf";
  return { "x-csrf-token": token };
}

export function useIntegrityInbox(opts: {
  status?: "open" | "all";
  limit?: number;
  enabled?: boolean;
} = {}) {
  const { status = "open", limit = 50, enabled = true } = opts;
  const url = enabled
    ? `/api/integrity/inbox?status=${status}&limit=${limit}&page=1`
    : null;
  const res = useApiResource<InboxResponse>(url, { enabled });
  const refetch = useCallback(() => {
    invalidateApiCache(["/api/integrity/inbox", "/api/integrity/uncategorized"]);
    void res.refresh();
  }, [res.refresh]);
  return { ...res, refetch };
}

export function useUncategorized(enabled = true) {
  const url = enabled ? "/api/integrity/uncategorized?limit=100&page=1" : null;
  const res = useApiResource<UncategorizedResponse>(url, { enabled });
  const refetch = useCallback(() => {
    invalidateApiCache(["/api/integrity/inbox", "/api/integrity/uncategorized"]);
    void res.refresh();
  }, [res.refresh]);
  return { ...res, refetch };
}

/** POST /api/integrity/issues/[id]/wire — verification-driven link write. */
export async function wireIssue(
  issueId: string,
  target: Record<string, unknown>,
): Promise<{ resolved: boolean; stillOpen: string[]; note: string }> {
  const { getAuthHeaders } = await import("@/lib/utils");
  const res = await fetch(`/api/integrity/issues/${issueId}/wire`, {
    method: "POST",
    headers: { ...getAuthHeaders(), ...csrfHeader() },
    body: JSON.stringify({ target }),
    credentials: "include",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message ?? `wire failed (${res.status})`);
  return json.data;
}

/** POST /api/integrity/issues/[id]/forward — reassign with context. */
export async function forwardIssue(
  issueId: string,
  to: { role: string; scope?: string | null; comment: string },
): Promise<{ ownerRole: string; ownerScope: string | null }> {
  const { getAuthHeaders } = await import("@/lib/utils");
  const res = await fetch(`/api/integrity/issues/${issueId}/forward`, {
    method: "POST",
    headers: { ...getAuthHeaders(), ...csrfHeader() },
    body: JSON.stringify({ to }),
    credentials: "include",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message ?? `forward failed (${res.status})`);
  return json.data;
}

// Local optimistic-set helper for callers who want to clear a wire/forward
// from their local view before the cache refetch lands.
export function useLocalRemoval() {
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const remove = useCallback((id: string) => {
    setRemovedIds((prev) => new Set(prev).add(id));
  }, []);
  const clear = useCallback(() => setRemovedIds(new Set()), []);
  return { removedIds, remove, clear };
}
