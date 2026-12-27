/**
 * tests/unit/model-gateway-providers-route.test.ts — provider config API.
 *
 * Locks the contract:
 *   - POST validates the body + requires a credential ref when auth != none,
 *   - the response never carries secret material,
 *   - duplicate provider keys → 409,
 *   - GET lists providers (no secrets),
 *   - creation is audited,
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
    listProviders: (...args: unknown[]) => mockList(...args),
    createProvider: (...args: unknown[]) => mockCreate(...args),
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

import { GET, POST } from "@/app/api/sysadmin/model-gateway/providers/route";
import { ModelGatewayError } from "@/lib/model-gateway/repository";

const SYSADMIN = "11111111-1111-4111-8111-111111111111";
const ctx = { auth: { userId: SYSADMIN, role: "sysadmin" } } as never;

const VALID_PROVIDER = {
  providerKey: "ollama-local",
  displayName: "Local Ollama",
  apiCompatMode: "ollama",
  baseUrl: "http://ollama:11434",
  authMethod: "none",
};

function req(body?: unknown): NextRequest {
  return new NextRequest("http://localhost/api/sysadmin/model-gateway/providers", {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

const CREATED = {
  id: "p-1",
  provider_key: "ollama-local",
  display_name: "Local Ollama",
  base_url: "http://ollama:11434",
  auth_method: "none",
  credential_ref: null,
  data_classification: "internal",
  enabled: true,
  capabilities: [],
  context_window: null,
  timeout_ms: 30000,
  max_retries: 2,
  health_check_path: null,
  api_compat_mode: "ollama",
  created_at: "2026-12-27T00:00:00Z",
  updated_at: "2026-12-27T00:00:00Z",
};

beforeEach(() => {
  mockList.mockReset();
  mockCreate.mockReset();
  mockAddAudit.mockReset();
  mockAddAudit.mockResolvedValue(undefined);
});

describe("POST /api/sysadmin/model-gateway/providers", () => {
  it("rejects an invalid body", async () => {
    const res = await POST(req({ providerKey: "" }), ctx);
    expect(res.status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("rejects a non-URL base URL", async () => {
    const res = await POST(req({ ...VALID_PROVIDER, baseUrl: "not-a-url" }), ctx);
    expect(res.status).toBe(400);
  });

  it("registers a provider and audits it", async () => {
    mockCreate.mockResolvedValue(CREATED);
    const res = await POST(req(VALID_PROVIDER), ctx);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.providerKey).toBe("ollama-local");
    expect(mockAddAudit).toHaveBeenCalledTimes(1);
  });

  it("the response never carries secret material", async () => {
    mockCreate.mockResolvedValue({ ...CREATED, credential_ref: "vault://secret/x", auth_method: "bearer" });
    const res = await POST(req({ ...VALID_PROVIDER, authMethod: "bearer", credentialRef: "vault://secret/x" }), ctx);
    const body = await res.json();
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("vault://secret/x");
    expect(serialized).not.toContain("credential_ref");
  });

  it("returns 409 on a duplicate provider key", async () => {
    mockCreate.mockRejectedValue(new ModelGatewayError("dup", "DUPLICATE_KEY"));
    const res = await POST(req(VALID_PROVIDER), ctx);
    expect(res.status).toBe(409);
  });

  it("returns 400 when auth requires a credential ref but none is given", async () => {
    mockCreate.mockRejectedValue(
      new ModelGatewayError("auth_method 'bearer' requires a credential_ref", "INVALID_PROVIDER_REF"),
    );
    const res = await POST(req({ ...VALID_PROVIDER, authMethod: "bearer" }), ctx);
    expect(res.status).toBe(400);
  });

  it("returns a clean 500 on an unexpected error", async () => {
    mockCreate.mockRejectedValue(new Error("boom"));
    const res = await POST(req(VALID_PROVIDER), ctx);
    expect(res.status).toBe(500);
  });
});

describe("GET /api/sysadmin/model-gateway/providers", () => {
  it("lists providers without secret material", async () => {
    mockList.mockResolvedValue([{ ...CREATED, credential_ref: "vault://secret/x" }]);
    const res = await GET(req(), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.count).toBe(1);
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("vault://secret/x");
    // The pointer's PRESENCE is exposed as a boolean, not its value.
    expect(body.data.providers[0].hasCredentialRef).toBe(true);
  });

  it("returns a clean 500 on an unexpected error", async () => {
    mockList.mockRejectedValue(new Error("boom"));
    const res = await GET(req(), ctx);
    expect(res.status).toBe(500);
  });
});

describe("model-gateway providers route — guard configuration", () => {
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