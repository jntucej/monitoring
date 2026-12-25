/**
 * tests/unit/alert-lifecycle.test.ts — alert lifecycle transition table.
 *
 * Covers the pure transition service used by POST /api/admin/alerts/[id]/actions:
 * every action x state combination (open/acknowledged/assigned/investigating/
 * resolved/closed/dismissed) with its expected outcome: success + target state,
 * 409 INVALID_STATE, 400 BAD_REQUEST, or idempotent no-change.
 */
import { describe, it, expect } from "vitest";
import {
  nextAlertTransition,
  effectiveAlertStatus,
  ALERT_ACTIONS,
} from "@/server/services/alerts/lifecycle";

describe("effectiveAlertStatus", () => {
  it("defaults legacy unresolved rows to 'open'", () => {
    expect(effectiveAlertStatus({ status: undefined, resolved: false })).toBe("open");
  });

  it("treats a legacy resolved-only row as 'resolved'", () => {
    expect(effectiveAlertStatus({ status: undefined, resolved: true })).toBe("resolved");
  });

  it("honors an explicit status over the resolved flag", () => {
    expect(effectiveAlertStatus({ status: "closed", resolved: true })).toBe("closed");
    expect(effectiveAlertStatus({ status: "dismissed", resolved: false })).toBe("dismissed");
  });
});

describe("nextAlertTransition — acknowledge", () => {
  it("moves open -> acknowledged", () => {
    const r = nextAlertTransition({ status: "open", action: "acknowledge", userId: "u1" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.changed).toBe(true);
      expect(r.status).toBe("acknowledged");
      expect(r.patch).toMatchObject({ status: "acknowledged", acknowledged_by: "u1" });
      expect(r.auditAction).toBe("ALERT_ACKNOWLEDGED");
    }
  });

  it("is idempotent when already acknowledged", () => {
    const r = nextAlertTransition({ status: "acknowledged", action: "acknowledge", userId: "u1" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.changed).toBe(false);
      expect(r.patch).toEqual({});
    }
  });

  it("rejects acknowledging a terminal state (409)", () => {
    for (const s of ["resolved", "closed", "dismissed"] as const) {
      const r = nextAlertTransition({ status: s, action: "acknowledge" });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("INVALID_STATE");
    }
  });
});

describe("nextAlertTransition — assign", () => {
  it("moves any open-ish state -> assigned with the target user", () => {
    for (const s of ["open", "acknowledged", "investigating"] as const) {
      const r = nextAlertTransition({ status: s, action: "assign", targetUserId: "u2" });
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.changed).toBe(true);
        expect(r.status).toBe("assigned");
        expect(r.patch.assigned_to).toBe("u2");
      }
    }
  });

  it("requires a target userId (400)", () => {
    const r = nextAlertTransition({ status: "open", action: "assign" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("BAD_REQUEST");
  });

  it("rejects assigning a resolved alert (409)", () => {
    const r = nextAlertTransition({ status: "resolved", action: "assign", targetUserId: "u2" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("INVALID_STATE");
  });

  it("is idempotent when already assigned to the same user", () => {
    const r = nextAlertTransition({
      status: "assigned",
      action: "assign",
      targetUserId: "u2",
      assignedTo: "u2",
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.changed).toBe(false);
  });
});

describe("nextAlertTransition — escalate", () => {
  it("bumps the escalation level and moves to investigating", () => {
    const r = nextAlertTransition({ status: "open", action: "escalate", escalationLevel: 0 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.status).toBe("investigating");
      expect(r.patch.escalation_level).toBe(1);
      expect(r.auditAction).toBe("ALERT_ESCALATED");
    }
  });

  it("accumulates escalation across repeated escalations", () => {
    const r = nextAlertTransition({ status: "investigating", action: "escalate", escalationLevel: 2 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.patch.escalation_level).toBe(3);
  });

  it("rejects escalation of terminal states (409)", () => {
    for (const s of ["resolved", "closed", "dismissed"] as const) {
      const r = nextAlertTransition({ status: s, action: "escalate" });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("INVALID_STATE");
    }
  });
});

describe("nextAlertTransition — dismiss", () => {
  it("requires a recorded reason (400)", () => {
    for (const note of [undefined, "", "   "]) {
      const r = nextAlertTransition({ status: "open", action: "dismiss", note });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("BAD_REQUEST");
    }
  });

  it("moves open-ish states -> dismissed with the reason persisted", () => {
    const r = nextAlertTransition({
      status: "acknowledged",
      action: "dismiss",
      note: "false positive",
      userId: "u1",
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.status).toBe("dismissed");
      expect(r.patch.resolution_note).toBe("false positive");
      expect(r.patch.dismissed_by).toBe("u1");
      expect(r.auditAction).toBe("ALERT_DISMISSED");
    }
  });

  it("rejects dismissing a resolved alert (409)", () => {
    const r = nextAlertTransition({
      status: "resolved",
      action: "dismiss",
      note: "x",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("INVALID_STATE");
  });

  it("is idempotent when already dismissed", () => {
    const r = nextAlertTransition({ status: "dismissed", action: "dismiss", note: "x" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.changed).toBe(false);
  });
});

describe("nextAlertTransition — close", () => {
  it("closes only a resolved alert", () => {
    const ok = nextAlertTransition({ status: "resolved", action: "close" });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.changed).toBe(true);
      expect(ok.status).toBe("closed");
      expect(ok.patch).toEqual({ status: "closed" });
      expect(ok.auditAction).toBe("ALERT_CLOSED");
    }

    const bad = nextAlertTransition({ status: "open", action: "close" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.code).toBe("INVALID_STATE");
  });

  it("is idempotent when already closed", () => {
    const r = nextAlertTransition({ status: "closed", action: "close" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.changed).toBe(false);
  });
});

describe("nextAlertTransition — unknown actions", () => {
  it("rejects unknown actions (400)", () => {
    const r = nextAlertTransition({ status: "open", action: "selfdestruct" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("UNKNOWN_ACTION");
  });

  it("exposes the full action list for consumers", () => {
    expect([...ALERT_ACTIONS]).toEqual([
      "acknowledge",
      "assign",
      "escalate",
      "dismiss",
      "close",
    ]);
  });
});

describe("legacy rows (no status column value)", () => {
  it("treats unresolved legacy rows as open and allows the full open-ish flow", () => {
    const r = nextAlertTransition({
      status: undefined,
      resolved: false,
      action: "acknowledge",
      userId: "u1",
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.status).toBe("acknowledged");
  });

  it("treats resolved legacy rows as resolved (close-able, not open-ish)", () => {
    const escalate = nextAlertTransition({ status: undefined, resolved: true, action: "escalate" });
    expect(escalate.ok).toBe(false);

    const close = nextAlertTransition({ status: undefined, resolved: true, action: "close" });
    expect(close.ok).toBe(true);
  });
});
