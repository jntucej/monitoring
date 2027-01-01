import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const { mockGetDeviceForAuth, nonceState } = vi.hoisted(() => ({
  mockGetDeviceForAuth: vi.fn(),
  nonceState: { seen: new Set<string>(), failInsert: false },
}));

vi.mock("@/lib/biometric/repository", () => ({
  getDeviceForAuth: (...args: unknown[]) => mockGetDeviceForAuth(...args),
}));

vi.mock("@/lib/postgres", () => ({
  withTransaction: async (fn: (client: unknown) => Promise<unknown>) => {
    const client = {
      query: async (sql: string, params: unknown[] = []) => {
        if (sql.includes("INSERT INTO biometric.device_nonces")) {
          if (nonceState.failInsert) throw new Error("db offline");
          const key = `${params[0]}:${params[2]}`;
          if (nonceState.seen.has(key)) return { rows: [] };
          nonceState.seen.add(key);
          return { rows: [{ nonce: params[2] }] };
        }
        return { rows: [] };
      },
    };
    return fn(client);
  },
  query: vi.fn(),
}));

import {
  encryptDeviceSecret,
  generateDeviceSecret,
  generateSalt,
  hashDeviceSecret,
  buildDeviceAuthHeaders,
  signDeviceRequest,
  decryptDeviceSecret,
} from "@/lib/biometric/crypto";
import { authenticateDeviceRequest } from "@/lib/biometric/device-auth";
import type { BiometricDeviceAuthRow } from "@/lib/biometric/contracts/types";

const TEST_KEY = "a".repeat(64); // 32 bytes hex
const DEVICE_CODE = "BIO-TEST-01";
const SECRET = generateDeviceSecret();
const SALT = generateSalt();
const NOW = new Date("2026-12-31T10:00:00.000Z");
const NOW_SECONDS = Math.floor(NOW.getTime() / 1000);

function deviceRow(overrides: Partial<BiometricDeviceAuthRow> = {}): BiometricDeviceAuthRow {
  return {
    id: "dev-1",
    device_code: DEVICE_CODE,
    name: "Test terminal",
    vendor: null,
    model: null,
    serial_number: null,
    firmware_version: null,
    gate_id: "gate-1",
    status: "ACTIVE",
    last_seen_at: null,
    created_at: NOW.toISOString(),
    updated_at: NOW.toISOString(),
    credential_salt: SALT,
    credential_hash: hashDeviceSecret(SECRET, SALT),
    credential_secret_ciphertext: encryptDeviceSecret(SECRET),
    gate: null,
    ...overrides,
  };
}

function signedRequest(opts: {
  body?: string;
  deviceCode?: string;
  secret?: string;
  timestamp?: number;
  nonce?: string;
  pathname?: string;
  method?: string;
} = {}): NextRequest {
  const body = opts.body ?? "";
  const pathname = opts.pathname ?? "/api/biometric/events";
  const method = opts.method ?? "POST";
  const headers = buildDeviceAuthHeaders({
    secret: opts.secret ?? SECRET,
    deviceCode: opts.deviceCode ?? DEVICE_CODE,
    method,
    pathname,
    body,
    timestamp: opts.timestamp ?? NOW_SECONDS,
    nonce: opts.nonce ?? "nonce-unique-0001",
  });
  return new NextRequest(`http://localhost${pathname}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: method === "GET" ? undefined : body,
  });
}

let prevKey: string | undefined;

beforeEach(() => {
  prevKey = process.env.BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY;
  process.env.BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY = TEST_KEY;
  mockGetDeviceForAuth.mockReset();
  nonceState.seen.clear();
  nonceState.failInsert = false;
});

afterEach(() => {
  if (prevKey === undefined) delete process.env.BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY;
  else process.env.BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY = prevKey;
  vi.restoreAllMocks();
});

describe("biometric device authentication", () => {
  it("accepts a valid signed request and records the nonce", async () => {
    mockGetDeviceForAuth.mockResolvedValue(deviceRow());
    const req = signedRequest();
    const result = await authenticateDeviceRequest(req, "", { now: NOW });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.device.id).toBe("dev-1");
    expect(nonceState.seen.size).toBe(1);
  });

  it("rejects missing headers and unknown devices", async () => {
    const missing = await authenticateDeviceRequest(
      new NextRequest("http://localhost/api/biometric/events", { method: "POST", body: "" }),
      "",
      { now: NOW },
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.status).toBe(401);

    mockGetDeviceForAuth.mockResolvedValue(null);
    const unknown = await authenticateDeviceRequest(signedRequest(), "", { now: NOW });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.code).toBe("INVALID_DEVICE_CREDENTIALS");
  });

  it("rejects inactive devices even with a valid signature", async () => {
    mockGetDeviceForAuth.mockResolvedValue(deviceRow({ status: "DISABLED" }));
    const result = await authenticateDeviceRequest(signedRequest(), "", { now: NOW });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
      expect(result.code).toBe("DEVICE_NOT_ACTIVE");
    }
  });

  it("rejects a bad signature, tampered body and wrong secret", async () => {
    mockGetDeviceForAuth.mockResolvedValue(deviceRow());
    const req = signedRequest({ body: '{"a":1}' });
    // Tamper body after signing.
    const tampered = new NextRequest(req.url, {
      method: "POST",
      headers: req.headers,
      body: '{"a":2}',
    });
    const badBody = await authenticateDeviceRequest(tampered, '{"a":2}', { now: NOW });
    expect(badBody.ok).toBe(false);

    const wrongSecret = await authenticateDeviceRequest(
      signedRequest({ secret: "bio_wrong_secret", nonce: "nonce-unique-0002" }),
      "",
      { now: NOW },
    );
    expect(wrongSecret.ok).toBe(false);
  });

  it("rejects expired timestamps outside the allowed skew window", async () => {
    mockGetDeviceForAuth.mockResolvedValue(deviceRow());
    const old = await authenticateDeviceRequest(
      signedRequest({ timestamp: NOW_SECONDS - 301 }),
      "",
      { now: NOW },
    );
    expect(old.ok).toBe(false);
    if (!old.ok) expect(old.code).toBe("REQUEST_EXPIRED");

    const future = await authenticateDeviceRequest(
      signedRequest({ timestamp: NOW_SECONDS + 301 }),
      "",
      { now: NOW },
    );
    expect(future.ok).toBe(false);
  });

  it("rejects a replayed nonce", async () => {
    mockGetDeviceForAuth.mockResolvedValue(deviceRow());
    const first = await authenticateDeviceRequest(
      signedRequest({ nonce: "nonce-replay-0001" }),
      "",
      { now: NOW },
    );
    expect(first.ok).toBe(true);

    const second = await authenticateDeviceRequest(
      signedRequest({ nonce: "nonce-replay-0001" }),
      "",
      { now: NOW },
    );
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.status).toBe(409);
      expect(second.code).toBe("REPLAY_DETECTED");
    }
  });

  it("fails closed when credential decryption fails or the key is missing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const corrupt = deviceRow({ credential_secret_ciphertext: "v1:bad:bad:bad" });
    mockGetDeviceForAuth.mockResolvedValue(corrupt);
    const res = await authenticateDeviceRequest(signedRequest(), "", { now: NOW });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("DEVICE_AUTH_UNAVAILABLE");

    delete process.env.BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY;
    expect(() => decryptDeviceSecret(encryptDeviceSecret("x"))).toThrow(/BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY/);
  });

  it("rejects a stored credential integrity hash mismatch", async () => {
    const row = deviceRow();
    row.credential_hash = "0".repeat(64);
    mockGetDeviceForAuth.mockResolvedValue(row);
    const res = await authenticateDeviceRequest(signedRequest(), "", { now: NOW });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("INVALID_DEVICE_CREDENTIALS");
  });

  it("binds the signature to path and method", async () => {
    mockGetDeviceForAuth.mockResolvedValue(deviceRow());
    const req = signedRequest({ pathname: "/api/biometric/events" });
    const headers = Object.fromEntries(req.headers.entries());
    // Re-signing for a different path produces a signature that does not match.
    const otherPathSignature = signDeviceRequest({
      secret: SECRET,
      deviceCode: DEVICE_CODE,
      method: "POST",
      pathname: "/api/biometric/heartbeat",
      timestamp: headers["x-biometric-timestamp"],
      nonce: headers["x-biometric-nonce"],
      body: "",
    });
    expect(otherPathSignature).not.toBe(headers["x-biometric-signature"]);
  });
});
