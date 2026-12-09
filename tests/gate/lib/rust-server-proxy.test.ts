// tests/gate/lib/rust-server-proxy.test.ts
// Pure unit tests for the server-side Rust integration helpers (no server, no DB).

import {
  rustApiBase,
  rustProxyEnabled,
  rustUrl,
  accessTokenFromRequest,
} from "@/lib/integration/server";

const ORIGINAL_ENV = { ...process.env };

function resetEnv() {
  process.env = { ...ORIGINAL_ENV };
  delete process.env.RUST_API_BASE;
  process.env.NODE_ENV = "test";
}

afterEach(resetEnv);

describe("rust api base", () => {
  it("is null when unset", () => {
    resetEnv();
    expect(rustApiBase()).toBeNull();
    expect(rustUrl("/api/gates")).toBeNull();
  });

  it("normalizes a trailing slash and joins paths", () => {
    resetEnv();
    process.env.RUST_API_BASE = "http://127.0.0.1:3011/";
    expect(rustApiBase()).toBe("http://127.0.0.1:3011");
    expect(rustUrl("/api/gates")).toBe("http://127.0.0.1:3011/api/gates");
    expect(rustUrl("api/gates")).toBe("http://127.0.0.1:3011/api/gates");
  });

  it("never proxies in a production build", () => {
    resetEnv();
    process.env.RUST_API_BASE = "http://127.0.0.1:3011";
    process.env.NODE_ENV = "production";
    expect(rustProxyEnabled()).toBe(false);
  });

  it("enables the proxy in dev/test when a base is configured", () => {
    resetEnv();
    process.env.RUST_API_BASE = "http://127.0.0.1:3011";
    expect(rustProxyEnabled()).toBe(true);
  });
});

describe("access token extraction", () => {
  const fakeReq = (auth: string | null, cookie?: string) => ({
    headers: { get: (name: string) => (name.toLowerCase() === "authorization" ? auth : null) },
    cookies: {
      get: (name: string) =>
        name === "access_token" && cookie !== undefined ? { value: cookie } : undefined,
    },
  });

  it("prefers a Bearer header", () => {
    expect(accessTokenFromRequest(fakeReq("Bearer abc", "cookie-token"))).toBe("abc");
  });

  it("falls back to the access_token cookie", () => {
    expect(accessTokenFromRequest(fakeReq(null, "cookie-token"))).toBe("cookie-token");
  });

  it("returns null when neither is present", () => {
    expect(accessTokenFromRequest(fakeReq(null))).toBeNull();
  });
});
