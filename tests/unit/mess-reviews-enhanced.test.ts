/**
 * tests/unit/mess-reviews-enhanced.test.ts — richer aggregates on the mess
 * reviews summary so the in-charge can see "what's in stock / how we're
 * trending" at a glance (total reviews, overall average, low-rated count,
 * improving/declining/stable trend).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/server/policy/dates", () => ({
  getIstDateString: (_d?: Date) => "2027-01-15",
}));

vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, _opts?: unknown) => handler,
}));

vi.mock("@/lib/rate-limit", () => ({
  withRateLimit: (handler: unknown) => handler,
}));

import { GET } from "@/app/api/mess/reviews/summary/route";

function authFor(role = "mess_incharge") {
  return { auth: { userId: "11111111-1111-4111-8111-111111111111", role } } as never;
}

const distRows = (over: Array<{ date: string; meal: string; sat: string; count: number }>) =>
  over.map((o) => ({ review_date: o.date, meal_type: o.meal, satisfaction: o.sat, count: o.count }));

beforeEach(() => {
  mockQuery.mockReset();
});

describe("mess reviews summary aggregates", () => {
  it("computes totalReviews, averageScore, lowRated and a stable trend", async () => {
    // Two meals across 4 days; second half avg == first half avg -> stable.
    mockQuery.mockResolvedValueOnce({
      rows: distRows([
        { date: "2027-01-10", meal: "lunch", sat: "GOOD", count: 4 },
        { date: "2027-01-10", meal: "lunch", sat: "BAD", count: 1 },
        { date: "2027-01-11", meal: "lunch", sat: "GOOD", count: 5 },
        { date: "2027-01-12", meal: "dinner", sat: "GOOD", count: 3 },
        { date: "2027-01-12", meal: "dinner", sat: "AVERAGE", count: 2 },
        { date: "2027-01-13", meal: "dinner", sat: "GOOD", count: 4 },
      ]),
    });
    mockQuery.mockResolvedValueOnce({ rows: [] }); // no comments

    const res = await GET(
      new NextRequest("http://localhost/api/mess/reviews/summary"),
      authFor(),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    // totalReviews = 4+1+5+3+2+4 = 19
    expect(body.data.totalReviews).toBe(19);
    // lowRated = BAD (1)
    expect(body.data.lowRated).toBe(1);
    // overall average score
    // GOOD=4, BAD=2, AVERAGE=3
    // (4*4 + 1*2 + 5*4 + 3*4 + 2*3 + 4*4) / 19 = (16+2+20+12+6+16)/19 = 72/19 = 3.79
    expect(body.data.averageScore).toBeCloseTo(3.79, 1);
    expect(body.data.trend).toBe("stable");
  });

  it("reports improving trend when second half outscores first half", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: distRows([
        // first half (10th-11th): low scores
        { date: "2027-01-10", meal: "lunch", sat: "BAD", count: 5 },
        { date: "2027-01-11", meal: "lunch", sat: "BAD", count: 5 },
        // second half (12th-13th): high scores
        { date: "2027-01-12", meal: "lunch", sat: "GOOD", count: 5 },
        { date: "2027-01-13", meal: "lunch", sat: "GOOD", count: 5 },
      ]),
    });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await GET(
      new NextRequest("http://localhost/api/mess/reviews/summary"),
      authFor(),
    );
    const body = await res.json();
    expect(body.data.trend).toBe("improving");
    expect(body.data.lowRated).toBe(10);
  });

  it("reports declining trend when second half scores lower", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: distRows([
        { date: "2027-01-10", meal: "lunch", sat: "GOOD", count: 5 },
        { date: "2027-01-11", meal: "lunch", sat: "GOOD", count: 5 },
        { date: "2027-01-12", meal: "lunch", sat: "BAD", count: 5 },
        { date: "2027-01-13", meal: "lunch", sat: "BAD", count: 5 },
      ]),
    });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await GET(
      new NextRequest("http://localhost/api/mess/reviews/summary"),
      authFor(),
    );
    const body = await res.json();
    expect(body.data.trend).toBe("declining");
    expect(body.data.lowRated).toBe(10);
  });

  it("handles empty period gracefully", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await GET(
      new NextRequest("http://localhost/api/mess/reviews/summary"),
      authFor(),
    );
    const body = await res.json();
    expect(body.data.totalReviews).toBe(0);
    expect(body.data.averageScore).toBe(0);
    expect(body.data.lowRated).toBe(0);
    expect(body.data.trend).toBe("stable");
  });
});
