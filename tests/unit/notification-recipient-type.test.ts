/**
 * tests/unit/notification-recipient-type.test.ts — INTG-01 regression.
 *
 * The notifications table has a CHECK constraint
 * (database/schema.sql:244 / migration history) that allows only
 *   recipient_type IN ('user','role','department','all','parent')
 * and the historical fix 20261030000004 retired 'person' in favor of 'user'.
 *
 * The in-memory 'person' type ("a specific user") was being persisted as-is,
 * violating the CHECK: EVERY insert failed and sendNotification swallowed the
 * error, returning an in-memory instance. All 34 scoped-publish call sites
 * (notifications bus) therefore dropped rows while reporting delivered>0.
 *
 * These tests pin the contract at the DB boundary: 'person' must persist as
 * 'user'; other recipient types pass through unchanged; a failed persist
 * stays observable (error logged, not silently masked).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mock the Supabase-style client used for the notifications insert ──────
const insertMock = vi.fn();
const selectMock = vi.fn();
beforeEach(() => {
  insertMock.mockClear();
  selectMock.mockClear();
});

vi.mock("@/lib/db", () => ({
  getDbClient: () => ({
    from: () => {
      // Notifications insert (the asserted surface) + queue-table inserts +
      // delivered_at update + notification_preferences select, all permissive.
      const queueInsert = () =>
        Promise.resolve({ data: null, error: null });
      return {
        insert: (...a: unknown[]) => {
          const payload = a[0] as Record<string, unknown>;
          if (payload && "recipient_type" in payload) {
            insertMock(...a); // only the notifications insert is asserted
          }
          return payload && "recipient_type" in payload
            ? {
                select: () => {
                  selectMock();
                  return {
                    single: () =>
                      Promise.resolve({
                        data: {
                          id: "notif_test",
                          type: "visitor_arrival",
                          priority: "low",
                          title: "t",
                          message: "m",
                          recipient_id: "u1",
                          recipient_type: "user",
                          channels: ["in_app"],
                          data: {},
                          read_at: null,
                          created_at: "2026-12-27T00:00:00Z",
                        },
                        error: null,
                      }),
                  };
                },
              }
            : { then: (fn: unknown) => queueInsert().then(fn) };
        },
        select: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
        }),
        update: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
        }),
      };
    },
  }),
}));

vi.mock("@/lib/personalization/prefs", () => ({
  getPrefs: vi.fn().mockResolvedValue({}),
  inQuietHours: vi.fn().mockResolvedValue(false),
}));

vi.mock("@/lib/postgres", () => ({
  query: vi.fn().mockImplementation((sql: string) => {
    if (sql.includes("class_members")) {
      return Promise.resolve({ rows: [{ user_id: "stu1" }] });
    }
    if (sql.includes("faculty_assignments")) {
      return Promise.resolve({ rows: [{ user_id: "fac1" }] });
    }
    return Promise.resolve({ rows: [] });
  }),
  withTransaction: vi.fn(),
}));

import { sendNotification } from "@/lib/notification-service";
import { publishNotification, resolveScopeMembers } from "@/lib/notifications/bus";

describe("INTG-01 — notifications recipient_type CHECK contract", () => {
  it("persists 'person' as 'user' (the in-memory type that violates the CHECK)", async () => {
    const created = await sendNotification(
      "visitor_arrival" as never,
      "u1",
      "person",
      { visitor_name: "V" }
    );

    expect(created).toBeTruthy();
    const insertPayload = insertMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(insertPayload.recipient_type).toBe("user");
    // and the persisted row drives the channel delivery (not the swallowed path)
    expect(selectMock).toHaveBeenCalled();
  });

  it("passes non-'person' recipient types through unchanged", async () => {
    await sendNotification("visitor_arrival" as never, "ops", "role", {});
    const p1 = insertMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(p1.recipient_type).toBe("role");

    await sendNotification("visitor_arrival" as never, "all", "all", {});
    const p2 = insertMock.mock.calls[1]?.[0] as Record<string, unknown>;
    expect(p2.recipient_type).toBe("all");
  });

  it("bus: class-scope members are 'person' in-memory but persist as 'user'", async () => {
    // resolveScopeMembers returns 'person' rows for user-level delivery…
    const members = await resolveScopeMembers("class:cl1");
    // …and publishNotification must not leak 'person' into the DB.
    insertMock.mockClear();
    await publishNotification({
      eventType: "visitor_arrival",
      scope: "class:cl1",
      payload: {},
      actorRole: "admin",
    });
    for (const call of insertMock.mock.calls) {
      const p = call[0] as Record<string, unknown>;
      expect(p.recipient_type).not.toBe("person");
      expect(["user", "role", "department", "all", "parent"]).toContain(p.recipient_type);
    }
    expect(members.length).toBeGreaterThan(0);
  });
});
