/**
 * BFF API route tests — /api/sysadmin/intelligence (read) + /actions (write).
 *
 * Verifies the proxy contract: resource allow-list, id validation, DI error
 * translation, role-gating passthrough, and that no fabricated data is ever
 * returned (DI_UNREACHABLE surfaces as a 502 envelope, never a fake payload).
 *
 * The route handlers are exercised through withApiChain's real pipeline with
 * the DB / auth context stubbed, and the outbound fetch (to the DI service)
 * is mocked so these tests are hermetic and run in CI without the service.
 */
import { GET } from "@/app/api/sysadmin/intelligence/route";
import { POST } from "@/app/api/sysadmin/intelligence/actions/route";

function nextReq(url: string, init?: RequestInit) {
  const req = new Request(url, init);
  // Minimal NextRequest surface the route reads.
  return Object.assign(req, {
    nextUrl: new URL(url),
  }) as unknown as import("next/server").NextRequest;
}

function ctx() {
  return {
    auth: { user: { id: "u-sysadmin", role: "sysadmin" } },
    requestId: "test",
  } as unknown as Parameters<typeof GET>[1];
}

const realFetch = global.fetch;

afterEach(() => {
  global.fetch = realFetch;
});

describe("GET /api/sysadmin/intelligence (BFF read proxy)", () => {
  it("translates a live DI payload with the resource annotation", async () => {
    global.fetch = (async () =>
      Response.json({ status: 200, document: { id: "doc-1" } })) as unknown as typeof fetch;
    // DI base is env-driven; point it at the mocked fetch target.
    process.env.UNIVERSITYOS_DI_BASE = "http://di.test";
    const res = await GET(nextReq("http://x/api/sysadmin/intelligence?resource=document&id=doc-1"), ctx());
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.resource).toBe("document");
    expect(body.data.data.document.id).toBe("doc-1");
  });

  it("returns 400 for unknown resources (no fabricated data)", async () => {
    const res = await GET(nextReq("http://x/api/sysadmin/intelligence?resource=bogus"), ctx());
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  it("returns 400 when an id-bearing resource is called without id", async () => {
    const res = await GET(nextReq("http://x/api/sysadmin/intelligence?resource=validation"), ctx());
    expect(res.status).toBe(400);
  });

  it("translates a DI NOT_FOUND into a 404 envelope", async () => {
    global.fetch = (async () =>
      Response.json({ error: { code: "NOT_FOUND", message: "document not found" } }, { status: 404 })) as unknown as typeof fetch;
    process.env.UNIVERSITYOS_DI_BASE = "http://di.test";
    const res = await GET(nextReq("http://x/api/sysadmin/intelligence?resource=document&id=missing"), ctx());
    expect(res.status).toBe(404);
  });

  it("never fabricates data when the DI service is unreachable (502)", async () => {
    global.fetch = (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch;
    process.env.UNIVERSITYOS_DI_BASE = "http://di.test";
    const res = await GET(nextReq("http://x/api/sysadmin/intelligence?resource=approvals"), ctx());
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("DI_UNREACHABLE");
  });
});

describe("POST /api/sysadmin/intelligence/actions (BFF write proxy)", () => {
  it("rejects unknown actions with 400", async () => {
    const res = await POST(
      nextReq("http://x/api/sysadmin/intelligence/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "nope" }),
      }),
      ctx(),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 when a required id is missing", async () => {
    const res = await POST(
      nextReq("http://x/api/sysadmin/intelligence/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "execute" }),
      }),
      ctx(),
    );
    expect(res.status).toBe(400);
  });

  it("forwards an execute action to the DI endpoint and returns its result", async () => {
    global.fetch = (async (url: string) => {
      expect(String(url)).toContain("/change-sets/cs-1/execute");
      return Response.json({ execution_id: "exec-9" });
    }) as unknown as typeof fetch;
    process.env.UNIVERSITYOS_DI_BASE = "http://di.test";
    const res = await POST(
      nextReq("http://x/api/sysadmin/intelligence/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "execute", id: "cs-1" }),
      }),
      ctx(),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });
});
