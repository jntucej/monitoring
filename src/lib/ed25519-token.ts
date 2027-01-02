// src/lib/ed25519-token.ts
// Phase 2 (M5/M6 + Workstream C): Ed25519 application-to-DB token lifecycle.
//
// The application signs request tokens with a private Ed25519 key held
// OUTSIDE the database (development: security/sec-tests/.ed25519-keys.json;
// production: KMS / secret-management provider). The 32-byte public key and
// kid are registered in PostgreSQL auth_keys (Phase 1 M001) and verified
// in-database by gate_verify_auth() (Phase 1 M002).
//
// Canonical signing input:  b64url(header) || '.' || b64url(payload)
//   — the ASCII base64url segment strings joined by '.' (matches the
//   PostgreSQL verifier byte-for-byte).
//
// The private key NEVER appears in PostgreSQL, source code, client bundles,
// logs, reports, or Git-tracked files.

import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Ed25519TokenClaims {
  iss: string;
  aud: string;
  sub: string;
  role: string;
  scope?: string;
  jti: string;
  iat: number;
  exp: number;
  [key: string]: unknown;
}

export interface Ed25519Token {
  token: string;
  jti: string;
}

// ---------------------------------------------------------------------------
// Key material
// ---------------------------------------------------------------------------

/**
 * Load the development Ed25519 keypair. The private key is a 64-byte
 * pgsodium-style seed||pk blob; Node's PKCS8 wrapper holds only the 32-byte
 * seed (first half). The public key is the 32-byte raw pk (last half).
 *
 * In production, replace this with a KMS / secret-provider call. The
 * interface (loadEd25519KeyPair) is the single seam — no other code
 * reads the key file directly.
 */
export function loadEd25519KeyPair(kid: string = "k1"): {
  signKey: ReturnType<typeof createPrivateKey>;
  verifyKey: ReturnType<typeof createPublicKey>;
  kid: string;
} {
  const keyPath = path.join(process.cwd(), "security", "sec-tests", ".ed25519-keys.json");
  const raw = JSON.parse(fs.readFileSync(keyPath, "utf8"));
  const seedHex = raw[`${kid}_seed_hex`];
  if (!seedHex || seedHex.length !== 64) {
    throw new Error(`loadEd25519KeyPair: ${kid}_seed_hex not found or wrong length in ${keyPath}`);
  }

  // Node PKCS8 for Ed25519: 48-byte DER = 302e 0201 00 3005 0603 2b6570 0422 0420 <32B seed>
  const PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
  const seed = Buffer.from(seedHex, "hex");
  const pkcs8 = Buffer.concat([PKCS8_PREFIX, seed]);
  const signKey = createPrivateKey({ key: pkcs8, format: "der", type: "pkcs8" });

  // SPKI for the 32-byte raw public key: 302a 3005 0603 2b6570 0321 00 <32B pk>
  const pkHex = raw[`${kid}_pk_hex`];
  if (!pkHex || pkHex.length !== 64) {
    throw new Error(`loadEd25519KeyPair: ${kid}_pk_hex not found or wrong length`);
  }
  const SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
  const spki = Buffer.concat([SPKI_PREFIX, Buffer.from(pkHex, "hex")]);
  const verifyKey = createPublicKey({ key: spki, format: "der", type: "spki" });

  return { signKey, verifyKey, kid };
}

// ---------------------------------------------------------------------------
// base64url helpers
// ---------------------------------------------------------------------------

function b64urlEncode(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlDecode(seg: string): Buffer {
  return Buffer.from(seg.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

// ---------------------------------------------------------------------------
// Sign
// ---------------------------------------------------------------------------

/**
 * Sign a set of claims with the Ed25519 private key for the given kid.
 *
 * Canonical input: b64url(header) || '.' || b64url(payload) — the ASCII
 * base64url segment strings, NOT the decoded JSON. This matches the
 * PostgreSQL verifier exactly.
 */
export function signEd25519Token(
  claims: Omit<Ed25519TokenClaims, "jti" | "iat" | "exp"> & {
    jti?: string;
    iat?: number;
    exp?: number;
  },
  kid: string = "k1",
): Ed25519Token {
  const { signKey } = loadEd25519KeyPair(kid);

  const now = Math.floor(Date.now() / 1000);
  const jti = claims.jti ?? randomUUID();
  const iat = claims.iat ?? now;
  const exp = claims.exp ?? now + 3600;

  const header = JSON.stringify({ alg: "EdDSA", kid });
  const payload = JSON.stringify({ ...claims, jti, iat, exp });

  const hSeg = b64urlEncode(Buffer.from(header, "utf8"));
  const pSeg = b64urlEncode(Buffer.from(payload, "utf8"));

  // Canonical signing input: the ASCII b64url segments joined by '.'.
  const msg = Buffer.concat([
    Buffer.from(hSeg, "utf8"),
    Buffer.from("."),
    Buffer.from(pSeg, "utf8"),
  ]);

  const sig = sign(null, msg, signKey);
  const sSeg = b64urlEncode(sig);

  return { token: `${hSeg}.${pSeg}.${sSeg}`, jti };
}

// ---------------------------------------------------------------------------
// Verify (application-side; the DB verifier is the authoritative one)
// ---------------------------------------------------------------------------

/**
 * Verify a token signed by the Ed25519 key for the given kid.
 *
 * Returns the decoded payload claims if valid, null otherwise.
 * Checks: signature, alg pinned to EdDSA, kid present, exp > now,
 * iat within 60s of now. Does NOT check revocation or subject liveness
 * (those are the database verifier's job — gate_verify_auth).
 */
export function verifyEd25519Token(
  token: string,
  kid?: string,
): Ed25519TokenClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  let hdr: { alg: string; kid: string };
  let pl: Ed25519TokenClaims;
  let sigBuf: Buffer;
  try {
    hdr = JSON.parse(b64urlDecode(parts[0]).toString("utf8"));
    pl = JSON.parse(b64urlDecode(parts[1]).toString("utf8"));
    sigBuf = b64urlDecode(parts[2]);
  } catch {
    return null;
  }

  if (hdr.alg !== "EdDSA") return null;
  if (!hdr.kid) return null;
  if (kid && hdr.kid !== kid) return null;
  if (sigBuf.length !== 64) return null;

  const { verifyKey } = loadEd25519KeyPair(hdr.kid);
  const msg = Buffer.concat([
    Buffer.from(parts[0], "utf8"),
    Buffer.from("."),
    Buffer.from(parts[1], "utf8"),
  ]);

  if (!verify(null, msg, verifyKey, sigBuf)) return null;

  const now = Math.floor(Date.now() / 1000);
  if (pl.exp <= now) return null;
  if (pl.iat > now + 60) return null;

  return pl;
}
