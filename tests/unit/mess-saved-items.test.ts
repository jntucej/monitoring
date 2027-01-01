/**
 * tests/unit/mess-saved-items.test.ts — personal saved menu library for the
 * mess in-charge.
 *
 * Covers POST /api/mess/saved-items:
 *   - adds a saved item (code + label) for the calling user
 *   - rejects duplicate codes for the same user (409)
 *   - trims/upper-cases the code, requires a non-empty label (400)
 *   - 403 for roles that cannot manage the menu
 * Covers GET /api/mess/saved-items:
 *   - returns only the caller's own items (user isolation), newest first
 * Covers DELETE /api/mess/saved-items/:id:
 *   - removes only the caller's own item
 *   - 404 when the item does not belong to the caller
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, _opts?: unknown) => handler,
}));

vi.mock("@/lib/rate-limit", () => ({
  withRateLimit: (handler: unknown) => handler,
}));

import { GET, POST } from "@/app/api/mess/saved-items/route";
import { DELETE } from "@/app/api/mess/saved-items/[id]/route";

function authFor(
  role = "mess_incharge",
  userId = "11111111-1111-4111-8111-111111111111",
) {
  return { auth: { userId, role } } as never;
}

function req(url = "http://localhost/api/mess/saved-items", init?: RequestInit) {
  return new NextRequest(url, init);
}

beforeEach(() => {
  mockQuery.mockReset();
});

describe("mess saved items (POST)", () => {
  it("inserts a saved item for the calling user", async () => {
    // duplicate-check SELECT returns nothing, then INSERT RETURNING id
    mockQuery.mockResolvedValueOnce({ rows: [] });
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "saved-1" }] });

    const res = await POST(
      req("http://localhost/api/mess/saved-items", {
        method: "POST",
        body: JSON.stringify({ code: "PANEER", label: "Paneer Butter Masala" }),
      }),
      authFor(),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(mockQuery).toHaveBeenCalledTimes(2);
    const [sql] = mockQuery.mock.calls[1];
    expect(sql).toContain("INSERT INTO public.mess_saved_menu_items");
    const [, params] = mockQuery.mock.calls[1];
    expect(params[0]).toBe("11111111-1111-4111-8111-111111111111");
    expect(params[1]).toBe("PANEER");
    expect(params[2]).toBe("Paneer Butter Masala");
  });

  it("rejects a duplicate code for the same user (409)", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "existing" }] });

    const res = await POST(
      req("http://localhost/api/mess/saved-items", {
        method: "POST",
        body: JSON.stringify({ code: "PANEER", label: "Paneer Butter Masala" }),
      }),
      authFor(),
    );

    expect(res.status).toBe(409);
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it("trims and upper-cases the code, requires non-empty label (400)", async () => {
    const res = await POST(
      req("http://localhost/api/mess/saved-items", {
        method: "POST",
        body: JSON.stringify({ code: "  paneer  ", label: "" }),
      }),
      authFor(),
    );

    expect(res.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("403 for a role that cannot manage the menu", async () => {
    const res = await POST(
      req("http://localhost/api/mess/saved-items", {
        method: "POST",
        body: JSON.stringify({ code: "PANEER", label: "X" }),
      }),
      authFor("student", "stu-1"),
    );

    expect(res.status).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe("mess saved items (GET)", () => {
  it("returns only the caller's own items, newest first", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        { id: "b", code: "DAL", label: "Dal Fry", created_at: "t2" },
        { id: "a", code: "ROTI", label: "Roti", created_at: "t1" },
      ],
    });

    const res = await GET(req(), authFor());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.items.map((i: any) => i.id)).toEqual(["b", "a"]);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(sql).toContain("FROM public.mess_saved_menu_items");
    expect(sql).toContain("WHERE user_id = $1");
    expect(sql).toContain("ORDER BY created_at DESC");
    expect(params[0]).toBe("11111111-1111-4111-8111-111111111111");
  });
});

describe("mess saved items (DELETE)", () => {
  it("deletes only the caller's own item", async () => {
    mockQuery.mockResolvedValueOnce({ rowCount: 1 });

    const res = await DELETE(
      req("http://localhost/api/mess/saved-items/saved-1"),
      authFor(),
    );

    expect(res.status).toBe(200);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(sql).toContain("DELETE FROM public.mess_saved_menu_items");
    expect(sql).toContain("WHERE id = $1 AND user_id = $2");
    expect(params[0]).toBe("saved-1");
    expect(params[1]).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("404 when the item does not belong to the caller", async () => {
    mockQuery.mockResolvedValueOnce({ rowCount: 0 });

    const res = await DELETE(req("http://localhost/api/mess/saved-items/other"), authFor());
    expect(res.status).toBe(404);
  });
});
