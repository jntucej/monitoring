/**
 * tests/unit/changeset-idor.test.ts — regression suite for the change-set
 * IDOR found during the role-tool wiring audit.
 *
 * The defect: the agent gateway's `get_change_set` tool called the unscoped
 * `getChangeSetById({ changeSetId })`, which selects a faculty change-set by
 * UUID with NO ownership check. Because `get_change_set` falls through to the
 * broad AGENT_READ_ROLES gate (every role), any authenticated user could read
 * any faculty member's change-set (proposed attendance/marks changes) by
 * guessing a UUID.
 *
 * The fix: a new ownership-scoped `getChangeSetForOwner({ changeSetId,
 * ownerId })` joins faculty_change_sets → faculty_missions and requires
 * faculty_missions.faculty_id = ownerId. The gateway now uses it. A
 * non-owner and a missing change-set both return null (no enumeration oracle).
 *
 * What this suite proves (structural + query-shape):
 *   - getChangeSetForOwner exists and its SQL joins faculty_missions and
 *     filters on faculty_id = the owner (the ownership predicate is present);
 *   - the gateway's get_change_set handler calls getChangeSetForOwner with
 *     auth.userId, NOT the unscoped getChangeSetById;
 *   - the unscoped getChangeSetById is retained for internal callers (the
 *     confirm flow establishes ownership upstream via getFacultyMission).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const changesetSrc = readFileSync(
  new URL("../../src/lib/faculty/changeset.ts", import.meta.url),
  "utf8",
);
const gatewaySrc = readFileSync(
  new URL("../../src/lib/agent/toolGateway.ts", import.meta.url),
  "utf8",
);

describe("getChangeSetForOwner enforces mission ownership", () => {
  it("exports an ownership-scoped accessor", () => {
    expect(changesetSrc).toMatch(
      /export async function getChangeSetForOwner\(\{[\s\S]*?changeSetId[\s\S]*?ownerId/,
    );
  });

  it("joins faculty_missions and filters on faculty_id = owner", () => {
    // Isolate the function body.
    const start = changesetSrc.indexOf("export async function getChangeSetForOwner");
    const body = changesetSrc.slice(start, start + 1200);
    expect(body).toContain("JOIN public.faculty_missions");
    expect(body).toContain("m.faculty_id = $2::uuid");
    // Both the change-set id and the owner id are bound parameters.
    expect(body).toContain("cs.id = $1::uuid");
  });

  it("returns null (not a different user's row) for a non-owner", () => {
    const start = changesetSrc.indexOf("export async function getChangeSetForOwner");
    const body = changesetSrc.slice(start, start + 1200);
    // The only rows returned are the ownership-matched ones; no fallback to an
    // unscoped lookup.
    expect(body).toContain("if (rows.length === 0) return null;");
  });
});

describe("agent gateway uses the ownership-scoped accessor", () => {
  it("get_change_set handler calls getChangeSetForOwner with auth.userId", () => {
    const start = gatewaySrc.indexOf("async function getChangeSet(");
    const body = gatewaySrc.slice(start, start + 900);
    expect(body).toContain("getChangeSetForOwner");
    expect(body).toContain("ownerId: auth.userId");
  });

  it("get_change_set handler does NOT call the unscoped getChangeSetById", () => {
    const start = gatewaySrc.indexOf("async function getChangeSet(");
    const body = gatewaySrc.slice(start, start + 900);
    expect(body).not.toContain("getChangeSetById");
  });
});

describe("unscoped accessor retained for internal callers", () => {
  it("getChangeSetById still exists (confirm flow uses it after upstream ownership check)", () => {
    expect(changesetSrc).toMatch(/export async function getChangeSetById/);
  });

  it("the faculty confirm route establishes ownership before using it", () => {
    const confirmSrc = readFileSync(
      new URL("../../src/app/api/faculty/ai/confirm/route.ts", import.meta.url),
      "utf8",
    );
    // getFacultyMission({ missionId, auth }) runs before getChangeSetById, and
    // the change-set must belong to that mission.
    const missionIdx = confirmSrc.indexOf("getFacultyMission({");
    const changeSetIdx = confirmSrc.indexOf("getChangeSetById({");
    expect(missionIdx).toBeGreaterThan(-1);
    expect(changeSetIdx).toBeGreaterThan(missionIdx);
    expect(confirmSrc).toContain("CHANGE_SET_MISMATCH");
  });
});