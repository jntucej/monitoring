/**
 * tests/unit/class-coordinator-portal.test.ts
 *
 * Closes class-rep capability gaps:
 *  - DELETE /api/class-coordinators           — revoke/un-appoint a CR (class teacher / HOD / admin)
 *  - POST /api/class-requests/[id]/escalate   — CR escalates a COLLECTIVE request or their own
 *  - POST /api/class-requests                 — persists raisedByRep/actorId (so collect() makes a true collective request)
 *
 * Kernel boundary: a coordinator may ESCALATE but must NOT touch another
 * student's individual request (see canModifyAcademicRecords).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({ query: (...a: unknown[]) => mockQuery(...a) }));

vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (h: unknown) => h,
}));

vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (h: unknown) => h,
}));

const mockCanRead = vi.fn();
const mockRevoke = vi.fn();
vi.mock("@/lib/class-coordinator", () => ({
  getActiveCoordinators: vi.fn(),
  appointCoordinator: vi.fn(),
  revokeCoordinator: (...a: unknown[]) => mockRevoke(...a),
  canReadClassRequests: (...a: unknown[]) => mockCanRead(...a),
}));

const mockRaise = vi.fn();
const mockEscalate = vi.fn();
vi.mock("@/lib/class-requests", () => ({
  raiseClassRequest: (...a: unknown[]) => mockRaise(...a),
  escalateClassRequest: (...a: unknown[]) => mockEscalate(...a),
  REQUEST_CATEGORIES: ["FACULTY", "EXAM", "HOSTEL", "ACADEMICS", "OTHER"],
}));

import { DELETE as revokeCoordinatorRoute } from "@/app/api/class-coordinators/route";
import { POST as escalateRoute } from "@/app/api/class-requests/[id]/escalate/route";
import { POST as raiseRoute } from "@/app/api/class-requests/route";

const CALLER = "11111111-1111-4111-8111-111111111111";
const OTHER = "44444444-4444-4444-8444-444444444444";
const TEACHER = "55555555-5555-4555-8555-555555555555";
const REQ_ID = "33333333-3333-4333-8333-333333333333";
const REP_ID = "22222222-2222-4222-8222-222222222222";

const auth = (userId = CALLER, role = "student") => ({ auth: { userId, role } } as never);

function req(url: string, method: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  mockQuery.mockReset();
  mockCanRead.mockReset();
  mockRevoke.mockReset();
  mockRaise.mockReset();
  mockEscalate.mockReset();
});

describe("POST /api/class-requests/[id]/escalate", () => {
  const collective = {
    class_id: "CSE-A",
    student_id: OTHER,
    raised_by_rep: true,
    status: "open",
    assigned_role: "faculty",
  };

  it("escalates a collective request one rung (faculty -> hod)", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [collective] });
    mockCanRead.mockResolvedValueOnce(true);
    mockEscalate.mockResolvedValueOnce({ id: REQ_ID, status: "escalated" });

    const res = await escalateRoute(req(`http://localhost/api/class-requests/${REQ_ID}/escalate`, "POST", { reason: "class blocked" }), auth());

    expect(res.status).toBe(200);
    expect(mockEscalate).toHaveBeenCalledWith(REQ_ID, CALLER, "class blocked", "hod");
  });

  it("allows a coordinator to escalate their OWN request", async () => {
    const own = { ...collective, student_id: CALLER, raised_by_rep: false };
    mockQuery.mockResolvedValueOnce({ rows: [own] });
    mockCanRead.mockResolvedValueOnce(true);
    mockEscalate.mockResolvedValueOnce({ id: REQ_ID, status: "escalated" });

    const res = await escalateRoute(req(`http://localhost/api/class-requests/${REQ_ID}/escalate`, "POST"), auth());

    expect(res.status).toBe(200);
    expect(mockEscalate).toHaveBeenCalledWith(REQ_ID, CALLER, expect.any(String), "hod");
  });

  it("rejects escalating another student's individual request (403, kernel)", async () => {
    const individual = { ...collective, student_id: OTHER, raised_by_rep: false };
    mockQuery.mockResolvedValueOnce({ rows: [individual] });
    mockCanRead.mockResolvedValueOnce(true);

    const res = await escalateRoute(req(`http://localhost/api/class-requests/${REQ_ID}/escalate`, "POST"), auth());

    expect(res.status).toBe(403);
    expect(mockEscalate).not.toHaveBeenCalled();
  });

  it("returns 403 when the caller is not an active coordinator of the class", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [collective] });
    mockCanRead.mockResolvedValueOnce(false);

    const res = await escalateRoute(req(`http://localhost/api/class-requests/${REQ_ID}/escalate`, "POST"), auth());

    expect(res.status).toBe(403);
    expect(mockEscalate).not.toHaveBeenCalled();
  });

  it("returns 409 when the request is already closed", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...collective, status: "resolved" }] });
    mockCanRead.mockResolvedValueOnce(true);

    const res = await escalateRoute(req(`http://localhost/api/class-requests/${REQ_ID}/escalate`, "POST"), auth());

    expect(res.status).toBe(409);
    expect(mockEscalate).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown request", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await escalateRoute(req(`http://localhost/api/class-requests/${REQ_ID}/escalate`, "POST"), auth());

    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/class-coordinators (revoke)", () => {
  const repActive = { id: REP_ID, scope_id: "CSE-A", status: "active", representative_type: "class_representative" };
  const clsRow = { class_teacher_id: TEACHER };

  it("admin revokes an appointment (200)", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [repActive] });
    mockRevoke.mockResolvedValueOnce(undefined);

    const res = await revokeCoordinatorRoute(req("http://localhost/api/class-coordinators", "DELETE", { repId: REP_ID, reason: "term end" }), auth(CALLER, "admin"));

    expect(res.status).toBe(200);
    expect(mockRevoke).toHaveBeenCalledWith(REP_ID, CALLER, "term end");
  });

  it("the class teacher revokes their class's coordinator (200)", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [repActive] }); // rep
    mockQuery.mockResolvedValueOnce({ rows: [clsRow] });     // class -> class_teacher_id = TEACHER
    mockRevoke.mockResolvedValueOnce(undefined);

    const res = await revokeCoordinatorRoute(req("http://localhost/api/class-coordinators", "DELETE", { repId: REP_ID }), auth(TEACHER, "faculty"));

    expect(res.status).toBe(200);
    expect(mockRevoke).toHaveBeenCalledWith(REP_ID, TEACHER, expect.any(String));
  });

  it("rejects an unrelated teacher (403) and does not revoke", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [repActive] });
    mockQuery.mockResolvedValueOnce({ rows: [{ class_teacher_id: TEACHER }] });

    const res = await revokeCoordinatorRoute(req("http://localhost/api/class-coordinators", "DELETE", { repId: REP_ID }), auth(OTHER, "faculty"));

    expect(res.status).toBe(403);
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it("returns 409 when the appointment is not active", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...repActive, status: "revoked" }] });

    const res = await revokeCoordinatorRoute(req("http://localhost/api/class-coordinators", "DELETE", { repId: REP_ID }), auth(CALLER, "admin"));

    expect(res.status).toBe(409);
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it("returns 404 when the appointment does not exist", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await revokeCoordinatorRoute(req("http://localhost/api/class-coordinators", "DELETE", { repId: REP_ID }), auth(CALLER, "admin"));

    expect(res.status).toBe(404);
  });

  it("requires repId (400)", async () => {
    const res = await revokeCoordinatorRoute(req("http://localhost/api/class-coordinators", "DELETE", {}), auth(CALLER, "admin"));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/class-requests (raisedByRep wiring)", () => {
  it("persists raisedByRep/actorId so the CR's collect() is a true collective request", async () => {
    mockRaise.mockResolvedValueOnce({ id: "req1", raised_by_rep: true });

    const res = await raiseRoute(
      req("http://localhost/api/class-requests", "POST", {
        classId: "CSE-A",
        category: "FACULTY",
        title: "Hall lighting out",
        raisedByRep: true,
      }),
      auth(CALLER, "student"),
    );

    expect(res.status).toBe(200);
    expect(mockRaise).toHaveBeenCalledWith(
      expect.objectContaining({ raisedByRep: true, actorId: CALLER, studentId: CALLER, classId: "CSE-A" }),
    );
  });
});