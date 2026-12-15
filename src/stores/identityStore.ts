/**
 * Identity reactive store (Zustand).
 *
 * Subscribes to typed domain events from src/lib/identity/events and updates
 * the cached directory/dashboard so a mutation in one view re-renders the
 * rest. Optimistic updates roll back on API failure (handled by the callers
 * that invoke services; this store holds the derived cache).
 */

import { create } from "zustand";
import { subscribe } from "@/lib/identity/events";
import { getAuthHeaders } from "@/lib/utils";
import type {
  InstitutionalUser,
  DashboardSummary,
  AuditEvent,
  IdentitySession,
  IdentityProvider,
  ImportBatch,
} from "@/lib/identity/types";

export interface IdentityState {
  users: InstitutionalUser[];
  summary: DashboardSummary | null;
  audit: AuditEvent[];
  sessions: IdentitySession[];
  providers: IdentityProvider[];
  imports: ImportBatch[];
  lastEvent: string | null;
  loaded: boolean;

  setUsers: (users: InstitutionalUser[]) => void;
  upsertUser: (user: InstitutionalUser) => void;
  setSummary: (s: DashboardSummary | null) => void;
  setAudit: (events: AuditEvent[]) => void;
  prependAudit: (event: AuditEvent) => void;
  setSessions: (s: IdentitySession[]) => void;
  setProviders: (p: IdentityProvider[]) => void;
  setImports: (b: ImportBatch[]) => void;
  markLoaded: () => void;
}

export const useIdentityStore = create<IdentityState>((set) => ({
  users: [],
  summary: null,
  audit: [],
  sessions: [],
  providers: [],
  imports: [],
  lastEvent: null,
  loaded: false,

  setUsers: (users) => set({ users, loaded: true }),
  upsertUser: (user) =>
    set((s) => ({
      users: s.users.length
        ? s.users.map((u) => (u.id === user.id ? user : u))
        : [user],
    })),
  setSummary: (summary) => set({ summary }),
  setAudit: (audit) => set({ audit }),
  prependAudit: (event) => set((s) => ({ audit: [event, ...s.audit] })),
  setSessions: (sessions) => set({ sessions }),
  setProviders: (providers) => set({ providers }),
  setImports: (imports) => set({ imports }),
  markLoaded: () => set({ loaded: true }),
}));

// ── Event-driven cache invalidation ─────────────────────────────────
// Any domain event that mutates users/audit bumps the cache so views that
// select the relevant slice re-render.

let unsubscribe: Array<() => void> = [];

export function bindIdentityEvents(): () => void {
  const bump = () => useIdentityStore.setState({ lastEvent: new Date().toISOString() });
  const auditBump = () => {
    bump();
    // Pull the latest audit entry into the store (append-only view).
    // Client-safe path: never import server services (repos/auth/crypto)
    // into this bundle. The audit route enforces view_audit server-side.
    void fetch("/api/v1/identity/audit/events", {
      headers: getAuthHeaders(),
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { success?: boolean; data?: AuditEvent[] } | null) => {
        if (body?.success && Array.isArray(body.data)) {
          useIdentityStore.getState().setAudit(body.data);
        }
      })
      .catch(() => undefined);
  };

  const userEvents = [
    "identity.user.created",
    "identity.user.updated",
    "identity.user.activated",
    "identity.user.deactivated",
    "identity.user.suspended",
    "identity.user.role.assigned",
    "identity.user.role.removed",
    "identity.external_identity.linked",
    "identity.external_identity.unlinked",
    "identity.session.revoked",
    "identity.import.completed",
    "identity.import.failed",
    "identity.provider.updated",
    "identity.provider.validated",
  ] as const;

  for (const t of userEvents) {
    unsubscribe.push(subscribe(t, (e) => (e.eventType.startsWith("identity.audit") ? auditBump() : bump())));
  }
  unsubscribe.push(subscribe("identity.authentication.succeeded", auditBump));
  unsubscribe.push(subscribe("identity.authentication.failed", auditBump));

  return () => unsubscribe.splice(0).forEach((u) => u());
}
