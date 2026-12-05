/**
 * tests/unit/mess-event-rotating-code.test.ts
 *
 * The special-event mess token's rotating (per-minute) code is HMAC-derived
 * from (jti, minute) under the QR signing secret — the counter verifies the
 * SAME value it computes, so no plaintext code is ever stored or compared.
 * These are pure crypto (no DB), so they run in the fast vitest suite.
 */
import { describe, it, expect, beforeAll } from "vitest";
import {
  computeRotatingCode,
  verifyRotatingCode,
} from "../../src/lib/mess-event-token";

// The service requires QR_TOKEN_SECRET; set a test one before import-time use.
beforeAll(() => {
  process.env.QR_TOKEN_SECRET = "rot-test-secret-rot-test-secret-42";
});

const JTI_A = "jti-eva";
const JTI_B = "jti-evb";
const T0 = 1_796_466_000; // arbitrary unix seconds

describe("computeRotatingCode / verifyRotatingCode", () => {
  it("is deterministic for the same (jti, minute)", () => {
    const m = Math.floor(T0 / 60);
    expect(computeRotatingCode(JTI_A, m * 60)).toBe(computeRotatingCode(JTI_A, m * 60 + 30));
  });

  it("produces a 6-char code from the no-confusables alphabet", () => {
    const c = computeRotatingCode(JTI_A, T0);
    expect(c).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
  });

  it("differs across students (per-student keying)", () => {
    expect(computeRotatingCode(JTI_A, T0)).not.toBe(computeRotatingCode(JTI_B, T0));
  });

  it("changes across the minute boundary", () => {
    const minute = Math.floor(T0 / 60);
    const thisMin = computeRotatingCode(JTI_A, minute * 60);
    const nextMin = computeRotatingCode(JTI_A, (minute + 1) * 60);
    expect(thisMin).not.toBe(nextMin);
  });

  it("verify accepts the current-minute code", () => {
    const minute = Math.floor(T0 / 60);
    const code = computeRotatingCode(JTI_A, minute * 60);
    expect(verifyRotatingCode(JTI_A, code, minute * 60)).toBe(true);
  });

  it("verify accepts the previous-minute code (±60s window)", () => {
    const minute = Math.floor(T0 / 60);
    const prevCode = computeRotatingCode(JTI_A, (minute - 1) * 60);
    expect(verifyRotatingCode(JTI_A, prevCode, minute * 60)).toBe(true);
  });

  it("verify rejects a wrong code", () => {
    expect(verifyRotatingCode(JTI_A, "234567", T0)).toBe(false);
  });

  it("verify rejects a code from a different student", () => {
    const other = computeRotatingCode(JTI_B, T0);
    expect(verifyRotatingCode(JTI_A, other, T0)).toBe(false);
  });
});
