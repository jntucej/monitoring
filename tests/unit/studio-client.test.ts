/**
 * tests/unit/studio-client.test.ts — the single authoritative studio API client.
 *
 * Verifies the audited retry policy from CEJ_STUDIO_ARCHITECTURE_AUDIT.md §1:
 *   · GET retries are bounded (3 attempts) and only on transient (5xx/network)
 *   · mutations are NEVER auto-retried (exactly one attempt)
 *   · an aborted caller signal propagates without a retry
 *   · the application envelope `{success:false,error,message}` throws a
 *     StudioError carrying the server code (never swallowed as an empty state)
 *   · 409 application conflicts set `isConflict` and surface `details`
 *   · concurrent identical GETs are deduplicated to a single fetch
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { studioFetch, studioGet, StudioError } from "@/lib/studio/studioClient";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const okEnvelope = <T>(data: T) => jsonResponse({ success: true, data });

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("studioFetch — GET retry policy", () => {
  it("returns the unwrapped data on a success envelope", async () => {
    const fetchMock = vi.fn().mockResolvedValue(okEnvelope({ hello: "world" }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await studioFetch<{ hello: string }>("/api/agent/manifests");
    expect(out).toEqual({ hello: "world" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries a 503 up to 3 times then surfaces a StudioError with the HTTP status", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ success: false, error: "INTERNAL" }, 503));
    vi.stubGlobal("fetch", fetchMock);
    await expect(studioFetch("/api/sysadmin/state")).rejects.toMatchObject({
      code: "INTERNAL",
      status: 503,
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not retry a 4xx (non-transient) response", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ success: false, error: "FORBIDDEN", message: "no access" }, 403)
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(studioFetch("/api/sysadmin/state")).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("propagates a caller abort without retrying", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException("Aborted", "AbortError"));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    controller.abort();
    await expect(studioFetch("/api/agent/manifests", { signal: controller.signal })).rejects.toMatchObject(
      { name: "AbortError" }
    );
    expect(fetchMock).toHaveBeenCalledTimes(0);
  });
});

describe("studioFetch — mutation retry policy", () => {
  it("does NOT auto-retry a PUT that returns 503", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ success: false, error: "BOARD_SAVE_FAILED" }, 503));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      studioFetch("/api/sysadmin/brainstorm", { method: "PUT", body: { nodes: [] } })
    ).rejects.toMatchObject({ code: "BOARD_SAVE_FAILED", status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does NOT auto-retry a POST on a network error", async () => {
    let attempts = 0;
    const fetchMock = vi.fn(async () => {
      attempts++;
      throw new TypeError("fetch failed");
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      studioFetch("/api/sysadmin/brainstorm/assistant", { method: "POST", body: { question: "x" } })
    ).rejects.toMatchObject({ code: "NETWORK", status: 0 });
    expect(attempts).toBe(1);
  });

  it("surfaces a 409 application conflict with isConflict + details (serverVersion)", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        { success: false, error: "BOARD_CONFLICT", message: "stale", details: { serverVersion: 15 } },
        409
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    let caught: StudioError | null = null;
    try {
      await studioFetch("/api/sysadmin/brainstorm", {
        method: "PUT",
        body: { expectedVersion: 14, nodes: [] },
      });
    } catch (err) {
      caught = err as StudioError;
    }
    expect(caught).toBeInstanceOf(StudioError);
    expect(caught?.code).toBe("BOARD_CONFLICT");
    expect(caught?.isConflict).toBe(true);
    expect(caught?.details).toEqual({ serverVersion: 15 });
  });
});

describe("studioFetch — envelope validation", () => {
  it("throws when an OK response carries success:false", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ success: false, error: "BOARD_UNAVAILABLE", message: "db down" }, 200))
    );
    let caught: StudioError | null = null;
    try {
      await studioFetch("/api/sysadmin/brainstorm");
    } catch (err) {
      caught = err as StudioError;
    }
    expect(caught?.code).toBe("BOARD_UNAVAILABLE");
    expect(caught?.message).toBe("db down");
  });

  it("passes through a non-envelope JSON body as-is", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ divisions: {}, count: 0 })));
    const out = await studioFetch<{ divisions: unknown; count: number }>("/api/agent/manifests");
    expect(out).toEqual({ divisions: {}, count: 0 });
  });
});

describe("studioGet — in-flight deduplication", () => {
  it("shares a single fetch across concurrent identical GETs", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls++;
        await new Promise((r) => setTimeout(r, 20));
        return okEnvelope({ n: 1 });
      })
    );
    const [a, b] = await Promise.all([
      studioGet("/api/agent/manifests"),
      studioGet("/api/agent/manifests"),
    ]);
    expect(a).toEqual({ n: 1 });
    expect(b).toEqual({ n: 1 });
    expect(calls).toBe(1);
  });
});
