// tests/gate/lib/rust-gateway.test.ts
// Verifies the 3-target mode switch (mock / integration / production) and the
// narrow Rust-core read gateway. No server or DB required.

import {
  getBackendTarget,
  isIntegrationMode,
  getRustApiBase,
} from "@/lib/mock/mode";
import {
  isRustGatewayEligible,
  resolveRustGatewayUrl,
  installRustGatewayFetch,
  uninstallRustGatewayFetch,
} from "@/lib/integration/rust-gateway";

const ORIGINAL_ENV = { ...process.env };

function resetEnv() {
  process.env = { ...ORIGINAL_ENV };
  delete process.env.NEXT_PUBLIC_APP_MODE;
  delete process.env.APP_MODE;
  delete process.env.NEXT_PUBLIC_RUST_API_BASE;
  process.env.NODE_ENV = "test";
}

afterEach(() => {
  resetEnv();
  uninstallRustGatewayFetch();
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe("backend target resolution", () => {
  it("defaults to production when nothing is configured", () => {
    resetEnv();
    expect(getBackendTarget()).toBe("production");
    expect(isIntegrationMode()).toBe(false);
  });

  it("resolves integration when a Rust base is configured", () => {
    resetEnv();
    process.env.NEXT_PUBLIC_RUST_API_BASE = "http://127.0.0.1:3011";
    expect(getRustApiBase()).toBe("http://127.0.0.1:3011");
    expect(getBackendTarget()).toBe("integration");
    expect(isIntegrationMode()).toBe(true);
  });

  it("mock wins over integration", () => {
    resetEnv();
    process.env.NEXT_PUBLIC_APP_MODE = "mock";
    process.env.NEXT_PUBLIC_RUST_API_BASE = "http://127.0.0.1:3011";
    expect(getBackendTarget()).toBe("mock");
  });

  it("never activates outside production builds", () => {
    resetEnv();
    process.env.NEXT_PUBLIC_APP_MODE = "mock";
    process.env.NEXT_PUBLIC_RUST_API_BASE = "http://127.0.0.1:3011";
    process.env.NODE_ENV = "production";
    expect(getBackendTarget()).toBe("production");
    expect(isIntegrationMode()).toBe(false);
  });
});

describe("gateway eligibility + URL", () => {
  it("only reroutes GET on the allow-list", () => {
    expect(isRustGatewayEligible("GET", "/api/gates")).toBe(true);
    expect(isRustGatewayEligible("GET", "/api/admin/presence")).toBe(true);
    expect(isRustGatewayEligible("POST", "/api/gates")).toBe(false);
    expect(isRustGatewayEligible("GET", "/api/students")).toBe(false);
  });

  it("builds the absolute Rust URL, preserving query", () => {
    expect(resolveRustGatewayUrl("/api/gates", "http://127.0.0.1:3011/")).toBe(
      "http://127.0.0.1:3011/api/gates",
    );
    expect(
      resolveRustGatewayUrl("http://localhost:3000/api/gates?active=1", "http://r:3011"),
    ).toBe("http://r:3011/api/gates?active=1");
    expect(resolveRustGatewayUrl("/api/students", "http://r:3011")).toBeNull();
  });
});

describe("gateway install", () => {
  it("reroutes GET /api/gates and passes everything else through", async () => {
    resetEnv();
    process.env.NEXT_PUBLIC_RUST_API_BASE = "http://127.0.0.1:3011";
    const original = jest.fn(async () => new Response("{}"));
    (globalThis as unknown as { window: unknown }).window = { fetch: original };

    const res = installRustGatewayFetch();
    expect(res.active).toBe(true);

    const w = (globalThis as unknown as { window: { fetch: typeof fetch } }).window;
    await w.fetch("/api/gates", { headers: { Authorization: "Bearer x" } });
    expect(original).toHaveBeenCalledWith("http://127.0.0.1:3011/api/gates", {
      headers: { Authorization: "Bearer x" },
    });

    await w.fetch("/api/students");
    expect(original).toHaveBeenCalledWith("/api/students", undefined);
  });

  it("does not install when integration mode is inactive", () => {
    resetEnv();
    (globalThis as unknown as { window: unknown }).window = { fetch: jest.fn() };
    expect(installRustGatewayFetch().active).toBe(false);
  });
});
