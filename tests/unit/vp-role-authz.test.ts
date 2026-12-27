/**
 * tests/unit/vp-role-authz.test.ts — regression suite for the canonical
 * vice_principal role value across the eight class-sessions / assignments
 * routes that historically used the dead "vp" role string.
 *
 * The defect: `ROLES.VICE_PRINCIPAL = "vice_principal"`, but eight routes
 * gated with AUTHORITY = ["hod", "vp", "principal", "admin", "sysadmin"] —
 * "vp" is not a Role, so a legitimate vice_principal was silently 403'd on
 * class.confirm.on_behalf (declared in vice.yaml + RBAC.md).
 *
 * What this suite proves, per route (route-level guards, not just the
 * constant):
 *   - vice_principal receives the intended authority (2xx, not 403)
 *   - principal / hod / admin / sysadmin retain their authority
 *   - faculty keeps its self-scoped access (and stays scoped to their own
 *     sessions/assignments)
 *   - student / unrelated roles remain denied (403)
 *   - service-level checks agree with route-level checks (the mocked
 *     service is only reached after the route-level check passes)
 *
 * Conventions: follow tests/unit/governance-actions.test.ts — mock the
 * postgres layer + identity middleware + mutation guard + service modules so
 * only the route's inline authorization logic and shape are under test.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ── Mocks (before route imports) ────────────────────────────────────────

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/lib/db", () => ({
  addAudit: async () => undefined,
  addNotification: async () => undefined,
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown) => handler,
}));

vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown) => handler,
}));

vi.mock("@/lib/csrf", () => ({ assertCsrf: () => null }));

const mockRecordConfirmation = vi.fn();
vi.mock("@/lib/class-confirmation", () => ({
  recordConfirmation: (...args: unknown[]) => mockRecordConfirmation(...args),
}));

const mockReplyToReview = vi.fn();
vi.mock("@/lib/class-reviews", () => ({
  replyToReview: (...args: unknown[]) => mockReplyToReview(...args),
}));

vi.mock("@/lib/class-session", () => ({
  classSessionsForDateAll: async () => [],
  toISTDateForCron: () => "2026-12-27",
  sessionIdFor: () => "session-id-x",
}));

vi.mock("@/lib/profanity", () => ({ isCleanComment: () => ({ clean: true }) }));

vi.mock("@/lib/assignments", () => ({
  listAssignments: async () => [],
  createAssignment: async () => ({ assignmentId: "a-1", studentCount: 0 }),
  gradeAssignment: async () => ({ studentId: "s-1", status: "GRADED" }),
  bulkGrade: async () => ({ graded: 1, failed: [] }),
  confirmComplete: async () => ({ submitted: 2, pending: 0, late: 0, absent: 0 }),
  bulkMarkAbsent: async () => 0,
}));

import { POST as confirmSession } from "@/app/api/class-sessions/[sessionId]/confirm/route";
import { POST as confirmBulk } from "@/app/api/class-sessions/confirm-bulk/route";
import { GET as confirmationsToday } from "@/app/api/class-sessions/confirmations/today/route";
import { POST as reviewReply } from "@/app/api/class-sessions/reviews/[reviewId]/reply/route";
import { GET as assignmentsGet, POST as assignmentsPost } from "@/app/api/assignments/route";
import { POST as bulkGrade } from "@/app/api/assignments/[assignmentId]/bulk-grade/route";
import { POST as confirmComplete } from "@/app/api/assignments/[assignmentId]/confirm-complete/route";
import { PATCH as gradeStudent } from "@/app/api/assignments/[assignmentId]/grade/[studentId]/route";

// ── Fixtures ────────────────────────────────────────────────────────────

const PRINCIPAL_ID = "11111111-1111-4111-8111-111111111111";
const VP_ID = "22222222-2222-4222-8222-222222222222";
const HOD_ID = "33333333-3333-4333-8333-333333333333";
const FAC_ID = "44444444-4444-4444-8444-444444444444";
const STUDENT_ID = "55555555-5555-4555-8555-555555555555";

function auth(role: string, userId: string) {
  return {
    userId,
    role,
    roles: [role],
    status: "active",
    email: `${role}@cej.ac.in`,
    uniqueId: null,
    loginIdentifier: `${role}@cej.ac.in`,
    gateId: null,
    departmentId: null,
    employeeId: null,
    passwordMustChange: false,
    handle: null,
    supervisedGates: null,
    isActive: true,
  } as never;
}

function req(method: string, url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** The five roles that hold class.confirm.on_behalf per vice.yaml / RBAC.md. */
const AUTHORITY: Array<[string, string]> = [
  ["hod", HOD_ID],
  ["vice_principal", VP_ID],
  ["principal", PRINCIPAL_ID],
  ["admin", PRINCIPAL_ID],
  ["sysadmin", PRINCIPAL_ID],
];

const DENIED: Array<[string, string]> = [
  ["student", STUDENT_ID],
  ["worker", STUDENT_ID],
  ["operator", STUDENT_ID],
  ["mess_incharge", STUDENT_ID],
  ["supervisor", STUDENT_ID],
];

beforeEach(() => {
  vi.clearAllMocks();
  mockQuery.mockResolvedValue({ rows: [] });
  mockRecordConfirmation.mockResolvedValue({ status: "CONFIRMED", changed: false });
  mockReplyToReview.mockResolvedValue({ updated: true });
});

describe("POST /api/class-sessions/[sessionId]/confirm (route 1/8)", () => {
  const url = "http://localhost/api/class-sessions/SESSION-1/confirm";
  const body = {
    action: "confirm",
    facultyId: FAC_ID,
    classId: "class-1",
    periodNo: 2,
    sessionDate: "2026-12-27",
  };

  it.each(AUTHORITY)("%s receives class.confirm.on_behalf (no 403)", async (role) => {
    const res = await confirmSession(req("POST", url, body), { auth: auth(role, VP_ID) });
    expect(res.status).toBe(200);
    expect(mockRecordConfirmation).toHaveBeenCalledTimes(1);
    // The on-behalf actor is the authority user, acting for the target faculty.
    expect(mockRecordConfirmation.mock.calls[0][0].actorId).toBe(VP_ID);
    expect(mockRecordConfirmation.mock.calls[0][0].facultyId).toBe(FAC_ID);
  });

  it("faculty confirms their OWN scheduled session", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ faculty_id: FAC_ID }] });
    const res = await confirmSession(
      req("POST", url, { action: "confirm", classId: "class-1", periodNo: 2, sessionDate: "2026-12-27" }),
      { auth: auth("faculty", FAC_ID) },
    );
    expect(res.status).toBe(200);
    expect(mockRecordConfirmation.mock.calls[0][0].facultyId).toBe(FAC_ID);
  });

  it("faculty CANNOT confirm a session scheduled for another faculty", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ faculty_id: "other-faculty" }] });
    const res = await confirmSession(
      req("POST", url, { action: "confirm", classId: "class-1", periodNo: 2, sessionDate: "2026-12-27" }),
      { auth: auth("faculty", FAC_ID) },
    );
    expect(res.status).toBe(403);
    expect(mockRecordConfirmation).not.toHaveBeenCalled();
  });

  it.each(DENIED)("%s is denied on-behalf confirmation", async (role) => {
    const res = await confirmSession(req("POST", url, body), { auth: auth(role, STUDENT_ID) });
    expect(res.status).toBe(403);
    expect(mockRecordConfirmation).not.toHaveBeenCalled();
  });

  it("authority on-behalf without facultyId is a validation error, not a grant", async () => {
    const { facultyId: _drop, ...noFaculty } = body;
    const res = await confirmSession(req("POST", url, noFaculty), { auth: auth("vice_principal", VP_ID) });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/class-sessions/confirm-bulk (route 2/8)", () => {
  const url = "http://localhost/api/class-sessions/confirm-bulk";

  it.each(AUTHORITY)("%s may bulk-confirm on behalf of a faculty", async (role, id) => {
    const res = await confirmBulk(
      req("POST", url, { sessionIds: ["s-1", "s-2"], facultyId: FAC_ID }),
      { auth: auth(role, id) },
    );
    expect(res.status).toBe(200);
    const bodyOut = await res.json();
    expect(bodyOut.success).toBe(true);
    expect(bodyOut.data.confirmed).toEqual(["s-1", "s-2"]);
    expect(mockRecordConfirmation).toHaveBeenCalledTimes(2);
  });

  it.each(DENIED)("%s cannot bulk-confirm", async (role) => {
    const res = await confirmBulk(
      req("POST", url, { sessionIds: ["s-1"], facultyId: FAC_ID }),
      { auth: auth(role, STUDENT_ID) },
    );
    expect(res.status).toBe(403);
    expect(mockRecordConfirmation).not.toHaveBeenCalled();
  });

  it("faculty bulk-confirms their own sessions", async () => {
    const res = await confirmBulk(
      req("POST", url, { sessionIds: ["s-1"] }),
      { auth: auth("faculty", FAC_ID) },
    );
    expect(res.status).toBe(200);
  });
});

describe("GET /api/class-sessions/confirmations/today (route 3/8)", () => {
  const url = "http://localhost/api/class-sessions/confirmations/today";

  it.each(AUTHORITY)("%s sees today's confirmations (optionally scoped)", async (role, id) => {
    const res = await confirmationsToday(req("GET", url), { auth: auth(role, id) });
    expect(res.status).toBe(200);
  });

  it.each(DENIED)("%s is denied today's confirmations", async (role) => {
    const res = await confirmationsToday(req("GET", url), { auth: auth(role, STUDENT_ID) });
    expect(res.status).toBe(403);
  });

  it("faculty is scoped to their own sessions", async () => {
    const res = await confirmationsToday(req("GET", url), { auth: auth("faculty", FAC_ID) });
    expect(res.status).toBe(200);
    const bodyOut = await res.json();
    expect(bodyOut.data.facultyId).toBe(FAC_ID);
  });
});

describe("POST /api/class-sessions/reviews/[reviewId]/reply (route 4/8)", () => {
  const url = "http://localhost/api/class-sessions/reviews/REVIEW-1/reply";

  it.each(AUTHORITY)("%s can reply to a class-session review", async (role, id) => {
    mockQuery.mockResolvedValueOnce({ rows: [{ faculty_id: FAC_ID, student_id: null }] });
    const res = await reviewReply(
      req("POST", url, { reply: "Reviewed — rescheduled the lab." }),
      { auth: auth(role, id) },
    );
    expect(res.status).toBe(200);
    // Authority acts on the review's faculty, not the caller.
    expect(mockReplyToReview.mock.calls[0][1]).toBe(FAC_ID);
  });

  it.each(DENIED)("%s cannot reply to a review", async (role) => {
    const res = await reviewReply(
      req("POST", url, { reply: "hello" }),
      { auth: auth(role, STUDENT_ID) },
    );
    expect(res.status).toBe(403);
  });
});

describe("GET/POST /api/assignments (route 5/8)", () => {
  const listUrl = "http://localhost/api/assignments";
  const createUrl = "http://localhost/api/assignments";
  const createBody = {
    classId: "class-1",
    subjectCode: "CS302",
    title: "Design notes",
    dueAt: "2027-01-15T00:00:00Z",
  };

  it.each(AUTHORITY)("%s may create assignments", async (role, id) => {
    const res = await assignmentsPost(req("POST", createUrl, createBody), { auth: auth(role, id) });
    expect(res.status).toBe(200);
  });

  it.each(DENIED)("%s cannot create assignments", async (role) => {
    const res = await assignmentsPost(req("POST", createUrl, createBody), { auth: auth(role, STUDENT_ID) });
    expect(res.status).toBe(403);
  });

  it("faculty may create assignments for their class", async () => {
    const res = await assignmentsPost(req("POST", createUrl, createBody), { auth: auth("faculty", FAC_ID) });
    expect(res.status).toBe(200);
  });

  it.each(AUTHORITY)("%s may list assignments (any faculty scoped)", async (role, id) => {
    const res = await assignmentsGet(req("GET", listUrl + "?facultyId=" + FAC_ID), { auth: auth(role, id) });
    expect(res.status).toBe(200);
  });

  it("student without classId gets a validation error, not a listing", async () => {
    const res = await assignmentsGet(req("GET", listUrl), { auth: auth("student", STUDENT_ID) });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/assignments/[assignmentId]/bulk-grade (route 6/8)", () => {
  const url = "http://localhost/api/assignments/A-1/bulk-grade";
  const body = { updates: [{ studentId: STUDENT_ID, marks: 8 }] };

  it.each(AUTHORITY)("%s may bulk-grade", async (role, id) => {
    const res = await bulkGrade(req("POST", url, body), { auth: auth(role, id) });
    expect(res.status).toBe(200);
  });

  it.each(DENIED)("%s cannot bulk-grade", async (role) => {
    const res = await bulkGrade(req("POST", url, body), { auth: auth(role, STUDENT_ID) });
    expect(res.status).toBe(403);
  });

  it("faculty may bulk-grade their OWN assignment only", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ faculty_id: FAC_ID }] });
    const own = await bulkGrade(req("POST", url, body), { auth: auth("faculty", FAC_ID) });
    expect(own.status).toBe(200);

    mockQuery.mockResolvedValueOnce({ rows: [{ faculty_id: "another-faculty" }] });
    const foreign = await bulkGrade(req("POST", url, body), { auth: auth("faculty", FAC_ID) });
    expect(foreign.status).toBe(403);
  });
});

describe("POST /api/assignments/[assignmentId]/confirm-complete (route 7/8)", () => {
  const url = "http://localhost/api/assignments/A-1/confirm-complete";

  it.each(AUTHORITY)("%s may confirm completion", async (role, id) => {
    const res = await confirmComplete(req("POST", url, {}), { auth: auth(role, id) });
    expect(res.status).toBe(200);
  });

  it.each(DENIED)("%s cannot confirm completion", async (role) => {
    const res = await confirmComplete(req("POST", url, {}), { auth: auth(role, STUDENT_ID) });
    expect(res.status).toBe(403);
  });
});

describe("PATCH /api/assignments/[assignmentId]/grade/[studentId] (route 8/8)", () => {
  const url = "http://localhost/api/assignments/A-1/grade/" + STUDENT_ID;
  const body = { marks: 9, feedback: "good" };

  it.each(AUTHORITY)("%s may grade a submission", async (role, id) => {
    const res = await gradeStudent(req("PATCH", url, body), { auth: auth(role, id) });
    expect(res.status).toBe(200);
  });

  it.each(DENIED)("%s cannot grade a submission", async (role) => {
    const res = await gradeStudent(req("PATCH", url, body), { auth: auth(role, STUDENT_ID) });
    expect(res.status).toBe(403);
  });

  it("faculty may grade only their own assignment's submissions", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ faculty_id: FAC_ID }] });
    const own = await gradeStudent(req("PATCH", url, body), { auth: auth("faculty", FAC_ID) });
    expect(own.status).toBe(200);

    mockQuery.mockResolvedValueOnce({ rows: [{ faculty_id: "another-faculty" }] });
    const foreign = await gradeStudent(req("PATCH", url, body), { auth: auth("faculty", FAC_ID) });
    expect(foreign.status).toBe(403);
  });
});
