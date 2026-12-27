/**
 * tests/unit/model-gateway-presets-route.test.ts — preset config API.
 *
 * Locks the contract:
 *   - POST validates the body + fallback sequence (no dupes, no primary repeat),
 *   - every referenced provider must exist (repo FK-check → 400),
 *   - creation is audited,
 *   - GET lists presets,
 *   - POST is gated sysadmin-only with step-up; GET is sysadmin+admin.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockList = vi.fn();
const mockCreate = vi.fn();
vi.mock("@/lib/model-gateway/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/model-gateway/repository")>(
    "@/lib/model-gateway/repository",
  );
  return {
    ...actual,
    listPresets: (...args: unknown[]) => mockList(...args),
    createPreset: (...args: unknown[]) => mockCreate(...args),
  };
});

const mockAddAudit = vi.fn();
vi.mock("@/lib/db", () => ({ addAudit: (...args: unknown[]) => mockAddAudit(...args) }));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

const { withAuthCalls, withMutationCalls } = vi.hoisted(() => ({
  withAuthCalls: [] as unknown[],
  withMutationCalls: [] as unknown[],
}));
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, opts: unknown) => {
    withAuthCalls.push(opts);
    return handler;
  },
}));
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown, opts: unknown) => {
    withMutationCalls.push(opts);
    return handler;
  },
}));

import { GET, POST } from "@/app/api/sysadmin/model-gateway/presets/route";
import { ModelGatewayError } from "@/lib/model-gateway/repository";

const SYSADMIN = "11111111-1111-4111-8111-111111111111";
const PROVIDER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FALLBACK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ctx = { auth: { userId: SYSADMIN, role: "sysadmin" } } as never;

const VALID_PRESET = {
  presetKey: "fast-router",
  name: "Fast Router",
  providerId: PROVIDER_ID,
  modelId: "qwen3:0.6b",
};

const CREATED = {
  id: "preset-1",
  preset_key: "fast-router",
  name: "Fast Router",
  description: null,
  provider_id: PROVIDER_ID,
  model_id: "qwen3:0.6b",
  fallback_provider_ids: [],
  capability_requirements: [],
  privacy_level: "internal",
  cost_tier: "low",
  default_temperature: "0.20",
  default_max_tokens: null,
  enabled: true,
  created_at: "2026-12-27T00:00:00Z",
  updated_at: "2026-12-27T00:00:00Z",
};

function req(body?: unknown): NextRequest {
  return new NextRequest("http://localhost/api/sysadmin/model-gateway/presets", {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

beforeEach(() => {
  mockList.mockReset();
  mockCreate.mockReset();
  mockAddAudit.mockReset();
  mockAddAudit.mockResolvedValue(undefined);
});

describe("POST /api/sysadmin/model-gateway/presets", () => {
  it("rejects an invalid body", async () => {
    const res = await POST(req({ presetKey: "" }), ctx);
    expect(res.status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("rejects a non-UUID providerId", async () => {
    const res = await POST(req({ ...VALID_PRESET, providerId: "not-a-uuid" }), ctx);
    expect(res.status).toBe(400);
  });

  it("rejects a fallback sequence that repeats the primary", async () => {
    const res = await POST(
      req({ ...VALID_PRESET, fallbackProviderIds: [PROVIDER_ID, FALLBACK_ID] }),
      ctx,
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.message).toMatch(/fallback/i);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("rejects a fallback sequence with duplicates", async () => {
    const res = await POST(
      req({ ...VALID_PRESET, fallbackProviderIds: [FALLBACK_ID, FALLBACK_ID] }),
      ctx,
    );
    expect(res.status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("creates a preset and audits it", async () => {
    mockCreate.mockResolvedValue({ ...CREATED, fallback_provider_ids: [FALLBACK_ID] });
    const res = await POST(
      req({ ...VALID_PRESET, fallbackProviderIds: [FALLBACK_ID] }),
      ctx,
    );
    expect(res.status).toBe(201);
    expect(mockAddAudit).toHaveBeenCalledTimes(1);
    const audit = mockAddAudit.mock.calls[0][0] as { details: { fallbackCount: number } };
    expect(audit.details.fallbackCount).toBe(1);
  });

  it("returns 400 when a referenced provider does not exist", async () => {
    mockCreate.mockRejectedValue(new ModelGatewayError("unknown provider", "INVALID_PROVIDER_REF"));
    const res = await POST(req(VALID_PRESET), ctx);
    expect(res.status).toBe(400);
  });

  it("returns 409 on a duplicate preset key", async () => {
    mockCreate.mockRejectedValue(new ModelGatewayError("dup", "DUPLICATE_KEY"));
    const res = await POST(req(VALID_PRESET), ctx);
    expect(res.status).toBe(409);
  });

  it("returns a clean 500 on an unexpected error", async () => {
    mockCreate.mockRejectedValue(new Error("boom"));
    const res = await POST(req(VALID_PRESET), ctx);
    expect(res.status).toBe(500);
  });
});

describe("GET /api/sysadmin/model-gateway/presets", () => {
  it("lists presets", async () => {
    mockList.mockResolvedValue([CREATED]);
    const res = await GET(req(), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.count).toBe(1);
    expect(body.data.presets[0].presetKey).toBe("fast-router");
  });

  it("returns a clean 500 on an unexpected error", async () => {
    mockList.mockRejectedValue(new Error("boom"));
    const res = await GET(req(), ctx);
    expect(res.status).toBe(500);
  });
});

describe("model-gateway presets route — guard configuration", () => {
  it("POST is gated sysadmin-only with step-up", () => {
    const opts = withMutationCalls[withMutationCalls.length - 1] as
      | { requiredRole?: unknown; requiresStepUp?: boolean }
      | undefined;
    expect(opts!.requiredRole).toEqual(["sysadmin"]);
    expect(opts!.requiresStepUp).toBe(true);
  });

  it("GET is gated sysadmin+admin", () => {
    const opts = withAuthCalls[withAuthCalls.length - 1] as { requiredRole?: unknown } | undefined;
    expect(opts!.requiredRole).toEqual(["sysadmin", "admin"]);
  });
});