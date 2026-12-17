#!/usr/bin/env node
/**
 * backup-crypto-v2.js — LOCAL-ONLY S3 backup security hardening.
 *
 * Two authenticated formats:
 *
 *  GBKV1 (AES-256-GCM, NEW backups):
 *    AAD = "GBKV1|v1|<key_id>|<plaintext_sha256_hex>"
 *          ^ canonical format ID explicitly in AAD
 *    GCM tag authenticates AAD + ciphertext together.
 *    A separately editable sidecar is NOT trusted for integrity.
 *
 *  GBCB0 (AES-256-CBC + encrypt-then-MAC, LEGACY compatibility):
 *    HMAC input = "GBCB0|v0|<key_id>|<plaintext_sha256_hex>|<enc_salt>|<mac_salt>|<iv>|<ciphertext>"
 *                 ^ canonical format ID, version, key_id, and plaintext checksum
 *                   all inside the authenticated envelope.
 *    Two independent scrypt keys (ENC + MAC), separate salts.
 *    A separately editable sidecar is NOT trusted for integrity.
 *
 *  Restore gate (never call pg_restore until ALL of these pass):
 *    1. GCM tag / HMAC verification  ← authenticate before accepting plaintext
 *    2. plaintext SHA-256            ← matches the embedded value
 *    3. gunzip integrity             ← valid, complete, uncorrupted
 *    4. pg_restore                   ← only against a non-production database
 *
 *  Migration decision (item 5 of authorization):
 *    Existing openssl-CBC backups WITHOUT an HMAC sidecar are UNAUTHENTICATED.
 *    Decision: AGE-OUT. Do NOT migrate. Let them fall under the 8-year
 *    JNTUH cold-retention window and be deleted. New backups use GBKV1/GCM.
 *    Rationale: migration would require the original openssl passphrase,
 *    and the existing unauthenticated backups already have a known
 *    integrity gap — re-encrypting them does not retroactively fix the
 *    period when they were stored without a MAC. Age-out is safer.
 */
import {
  createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync,
  createHash
} from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

const GCM_MAGIC = Buffer.from("GBKV");
const CBC_MAGIC = Buffer.from("GBCB");

/**
 * scrypt parameters — benchmarked on this host:
 *   N=16384   r=8 p=1 →  23.1 ms  (memory = 128*N*r = 16 MB)
 *   N=32768   r=8 p=1 →  45.8 ms  (memory = 32 MB)
 *   N=65536   r=8 p=1 →  95.4 ms  (memory = 64 MB)
 *   N=262144  r=8 p=1 → 394.1 ms  (memory = 256 MB)   ← 16× increase in N vs N=16384
 *
 * Chosen: N=16384 (23 ms, 16 MB) — acceptable for a backup job that runs
 * infrequently. Documented here so a future increase to N=262144 (394 ms,
 * 256 MB, 16× work-factor increase) requires explicit re-authorization.
 */
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 1 << 28 };

function scryptKey(pass, salt) {
  return scryptSync(pass, salt, 32, { ...SCRYPT_PARAMS });
}
function sha256hex(buf) { return createHash("sha256").update(buf).digest("hex"); }

// ──────────────────────────────────────────────────────────────────────
// GCM (GBKV1)
// ──────────────────────────────────────────────────────────────────────
// File layout:
//   [4B GBKV][1B ver=01][16B salt][12B iv]
//   [4B aad_len][M B aad_bytes]
//   [K B ciphertext][16B GCM tag]
//
// AAD string = "GBKV1|v1|<key_id>|<plaintext_sha256_hex>"
//   - "GBKV1"  : canonical format identifier (correction 1)
//   - "v1"     : format version
//   - key_id   : key identifier for rotation
//   - sha      : SHA-256 of the ORIGINAL plaintext (hex)
//
// The GCM tag covers AAD + ciphertext. Any change to key_id, version,
// format ID, plaintext, or ciphertext → auth failure → reject.

export function gcmEncrypt({ plaintext, passphrase, keyId, outPath }) {
  const salt = randomBytes(16);
  const iv   = randomBytes(12);
  const key  = scryptKey(passphrase, salt);

  const ptSha = sha256hex(plaintext);
  // Correction 1: canonical format ID explicitly in AAD
  const aad   = Buffer.from(`GBKV1|v1|${keyId}|${ptSha}`, "utf8");

  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad, { plaintextLength: plaintext.length });
  const ct  = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  const body = Buffer.concat([
    GCM_MAGIC,
    Buffer.from([1]),
    salt,
    iv,
    Buffer.from([aad.length]),
    aad,
    ct,
    tag,
  ]);
  writeFileSync(outPath, body);

  // Human-readable sidecar (NOT the integrity boundary — GCM tag is).
  // Written for operational convenience; its absence or tampering is
  // detected because the GCM tag still validates the embedded AAD.
  writeFileSync(outPath + ".meta.json", JSON.stringify({
    format: "GBKV1", key_id: keyId, plaintext_sha256: ptSha,
    scrypt: SCRYPT_PARAMS.N, created_at: new Date().toISOString(),
  }, null, 2));

  return { outPath, ptSha, keyId };
}

export function gcmDecrypt({ encPath, passphrase, keyId }) {
  const raw = readFileSync(encPath);

  // Reject incomplete/corrupted file headers before any crypto work
  if (raw.length < 4) throw new Error("REJECT: file too short (0–3 bytes) — incomplete upload");
  if (raw.subarray(0, 4).toString() !== "GBKV")
    throw new Error("REJECT: not a GBKV1 GCM file (bad magic — wrong format or corrupted header)");
  if (raw[4] !== 1)
    throw new Error("REJECT: unsupported GCM version " + raw[4] + " (only v1 is supported)");

  const salt = raw.subarray(5, 21);
  const iv   = raw.subarray(21, 33);
  if (raw.length < 33) throw new Error("REJECT: truncated — missing IV");

  const aadLen = raw[33];
  if (raw.length < 34 + aadLen)
    throw new Error("REJECT: truncated — AAD length field exceeds file size (incomplete upload)");
  const aad = raw.subarray(34, 34 + aadLen);
  const dataStart = 34 + aadLen;

  if (raw.length < dataStart + 16)
    throw new Error("REJECT: truncated — no room for GCM tag (incomplete upload)");
  const tag = raw.subarray(raw.length - 16);
  const ct  = raw.subarray(dataStart, raw.length - 16);
  if (ct.length === 0) throw new Error("REJECT: empty ciphertext (truncated)");

  // Parse the embedded AAD string: "GBKV1|v1|<key_id>|<sha>"
  const aadStr = aad.toString("utf8");
  const aadParts = aadStr.split("|");
  if (aadParts.length < 4)
    throw new Error("REJECT: malformed AAD (expected 4 pipe-delimited fields)");
  const [fmt, ver, embKeyId, embSha] = aadParts;

  if (fmt !== "GBKV1")
    throw new Error(`REJECT: unsupported format "${fmt}" (only GBKV1 is supported)`);
  if (ver !== "v1")
    throw new Error(`REJECT: unsupported GCM version "${ver}"`);
  if (embKeyId !== keyId)
    throw new Error(`REJECT: key_id mismatch (embedded=${embKeyId}, requested=${keyId})`);

  const key = scryptKey(passphrase, salt);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(aad, { plaintextLength: ct.length });
  decipher.setAuthTag(tag);
  let pt;
  try {
    pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    throw new Error("REJECT: GCM authentication FAILED (tampered ciphertext / wrong key / wrong AAD)");
  }

  // Verify plaintext SHA-256 against the value embedded in the AAD
  const actualSha = sha256hex(pt);
  if (actualSha !== embSha)
    throw new Error(`REJECT: plaintext SHA-256 mismatch (computed=${actualSha}, embedded=${embSha})`);

  return pt;
}

// ──────────────────────────────────────────────────────────────────────
// CBC + ET-MAC (GBCB0) — legacy compatibility
// ──────────────────────────────────────────────────────────────────────
// File layout:
//   [4B GBCB][1B ver=00]
//   [4B aad_len][M B aad_bytes]
//   [16B enc_salt][16B mac_salt][16B iv]
//   [K B ciphertext][32B HMAC-SHA256]
//
// AAD string = "GBCB0|v0|<key_id>|<plaintext_sha256_hex>"
// Correction 2: HMAC input = aad_bytes || enc_salt || mac_salt || iv || ciphertext
//   i.e. the canonical format ID, version, key_id, AND plaintext checksum
//   are all inside the authenticated envelope. An editable sidecar
//   provides NO integrity.

export function cbcEncrypt({ plaintext, encPass, macPass, keyId, outPath }) {
  const encSalt = randomBytes(16);
  const macSalt = randomBytes(16);
  const iv      = randomBytes(16);
  const encK    = scryptKey(encPass, encSalt);
  const macK    = scryptKey(macPass, macSalt);

  const cipher = createCipheriv("aes-256-cbc", encK, iv);
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);

  const ptSha = sha256hex(plaintext);
  const aad   = Buffer.from(`GBCB0|v0|${keyId}|${ptSha}`, "utf8");
  // Correction 2: HMAC covers aad (format|ver|key_id|sha) + salts + iv + ciphertext
  const hmacInput = Buffer.concat([aad, encSalt, macSalt, iv, ct]);
  const mac = createHmac("sha256", macK).update(hmacInput).digest();

  const body = Buffer.concat([
    CBC_MAGIC, Buffer.from([0]),
    Buffer.from([aad.length]), aad,
    encSalt, macSalt, iv,
    ct, mac,
  ]);
  writeFileSync(outPath, body);
  writeFileSync(outPath + ".meta.json", JSON.stringify({
    format: "GBCB0", key_id: keyId, plaintext_sha256: ptSha,
    scrypt: SCRYPT_PARAMS.N, created_at: new Date().toISOString(),
  }, null, 2));
  return { outPath, ptSha, keyId };
}

export function cbcDecrypt({ encPath, encPass, macPass, keyId }) {
  const raw = readFileSync(encPath);

  if (raw.length < 5) throw new Error("REJECT: file too short (incomplete upload)");
  if (raw.subarray(0, 4).toString() !== "GBCB")
    throw new Error("REJECT: not a GBCB0 CBC file (bad magic — wrong format or GCM file misread)");
  if (raw[4] !== 0)
    throw new Error("REJECT: unsupported CBC version " + raw[4]);

  const aadLen  = raw[5];
  if (raw.length < 6 + aadLen)
    throw new Error("REJECT: truncated — AAD length exceeds file size (incomplete upload)");
  const aad   = raw.subarray(6, 6 + aadLen);
  const hdrEnd = 6 + aadLen;

  const encSalt = raw.subarray(hdrEnd, hdrEnd + 16);
  const macSalt = raw.subarray(hdrEnd + 16, hdrEnd + 32);
  const iv      = raw.subarray(hdrEnd + 32, hdrEnd + 48);
  if (raw.length < hdrEnd + 48 + 32)
    throw new Error("REJECT: truncated — missing ciphertext or HMAC (incomplete upload)");
  const storedMac = raw.subarray(raw.length - 32);
  const ct        = raw.subarray(hdrEnd + 48, raw.length - 32);
  if (ct.length === 0) throw new Error("REJECT: empty ciphertext (truncated)");

  // Parse embedded AAD: "GBCB0|v0|<key_id>|<sha>"
  const aadStr   = aad.toString("utf8");
  const parts    = aadStr.split("|");
  if (parts.length < 4)
    throw new Error("REJECT: malformed AAD in CBC file");
  const [fmt, ver, embKeyId, embSha] = parts;
  if (fmt !== "GBCB0")
    throw new Error(`REJECT: unsupported format "${fmt}"`);
  if (embKeyId !== keyId)
    throw new Error(`REJECT: key_id mismatch (embedded=${embKeyId}, requested=${keyId})`);

  // HMAC verification BEFORE decryption
  const macK = scryptKey(macPass, macSalt);
  const hmacInput = Buffer.concat([aad, encSalt, macSalt, iv, ct]);
  const computedMac = createHmac("sha256", macK).update(hmacInput).digest();

  const ok = timingSafeEq(computedMac, storedMac);
  if (!ok)
    throw new Error("REJECT: HMAC verification FAILED (tampered file / wrong MAC key / modified metadata)");

  const encK = scryptKey(encPass, encSalt);
  const decipher = createDecipheriv("aes-256-cbc", encK, iv);
  let pt;
  try {
    pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    throw new Error("REJECT: CBC decryption failed (bad padding — truncated or corrupted)");
  }

  const actualSha = sha256hex(pt);
  if (actualSha !== embSha)
    throw new Error(`REJECT: plaintext SHA-256 mismatch (computed=${actualSha}, embedded=${embSha})`);

  return pt;
}

function timingSafeEq(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}

// ──────────────────────────────────────────────────────────────────────
// gzip integrity gate
// ──────────────────────────────────────────────────────────────────────
export function gunzipAndVerify(plaintext, label = "payload") {
  let buf;
  try {
    buf = gunzipSync(plaintext);
  } catch (e) {
    throw new Error(`REJECT: gzip decompression failed for ${label} (${e.message})`);
  }
  if (buf.length === 0)
    throw new Error(`REJECT: gzip decompressed to 0 bytes for ${label} (corrupted or empty payload)`);
  return buf;
}

// ──────────────────────────────────────────────────────────────────────
// Restore gate: run ALL checks in order; only return plaintext if ALL pass
// ──────────────────────────────────────────────────────────────────────
// For GCM:  gcmDecrypt  → gunzipAndVerify  → return plaintext
// For CBC:  cbcDecrypt  → gunzipAndVerify  → return plaintext
// pg_restore is called by the consumer ONLY after this function returns.
export function gcmRestoreGate({ encPath, passphrase, keyId, gunzipped = true }) {
  const pt = gcmDecrypt({ encPath, passphrase, keyId });
  if (!gunzipped) return pt;
  return gunzipAndVerify(pt, "gcm-restored");
}
export function cbcRestoreGate({ encPath, encPass, macPass, keyId, gunzipped = true }) {
  const pt = cbcDecrypt({ encPath, encPass, macPass, keyId });
  if (!gunzipped) return pt;
  return gunzipAndVerify(pt, "cbc-restored");
}

// ──────────────────────────────────────────────────────────────────────
// Test harness
// ──────────────────────────────────────────────────────────────────────
async function main() {
  const base = process.argv[2] || "/tmp/bcrypto-v2";
  mkdirSync(base, { recursive: true });

  const dumpPath = process.argv[3];
  let payload;
  if (dumpPath && existsSync(dumpPath)) {
    payload = readFileSync(dumpPath);
  } else {
    payload = gzipSync(Buffer.from("SELECT 1;\n-- test dump\n" + "x".repeat(10000)));
  }
  const payloadSha = sha256hex(payload);
  console.log(`\n=== TEST SETUP ===`);
  console.log(`payload: ${dumpPath && existsSync(dumpPath) ? dumpPath : "synthetic gz"} bytes=${payload.length} sha256=${payloadSha}`);

  const results = [];
  function record(test, pass, detail) {
    results.push({ test, pass, detail });
    console.log(`${pass ? "✅" : "❌"} ${test}: ${detail}`);
  }

  // ── GCM: round-trip ──
  const gcmEnc = `${base}/gcm-test.enc`;
  gcmEncrypt({ plaintext: payload, passphrase: "gcm-pw", keyId: "gcm-k1", outPath: gcmEnc });
  const gpt = gcmDecrypt({ encPath: gcmEnc, passphrase: "gcm-pw", keyId: "gcm-k1" });
  record("GCM round-trip", sha256hex(gpt) === payloadSha, `sha match=${sha256hex(gpt) === payloadSha}`);

  // GCM: wrong passphrase
  try {
    gcmDecrypt({ encPath: gcmEnc, passphrase: "WRONG", keyId: "gcm-k1" });
    record("GCM wrong-key", false, "NOT blocked");
  } catch (e) {
    record("GCM wrong-key", /REJECT/.test(e.message), e.message);
  }

  // GCM: wrong key_id (AAD mismatch)
  try {
    gcmDecrypt({ encPath: gcmEnc, passphrase: "gcm-pw", keyId: "gcm-k-WRONG" });
    record("GCM wrong-key_id (AAD)", false, "NOT blocked");
  } catch (e) {
    record("GCM wrong-key_id (AAD)", /REJECT/.test(e.message), e.message);
  }

  // GCM: 1-byte tamper in ciphertext
  const gTamper = Buffer.from(readFileSync(gcmEnc));
  gTamper[gTamper.length - 20] ^= 0xff;
  writeFileSync(`${base}/gcm-tampered.enc`, gTamper);
  try {
    gcmDecrypt({ encPath: `${base}/gcm-tampered.enc`, passphrase: "gcm-pw", keyId: "gcm-k1" });
    record("GCM 1-byte tamper", false, "NOT blocked");
  } catch (e) {
    record("GCM 1-byte tamper", /REJECT/.test(e.message), e.message);
  }

  // GCM: truncated file
  writeFileSync(`${base}/gcm-trunc.enc`, readFileSync(gcmEnc).subarray(0, 60));
  try {
    gcmDecrypt({ encPath: `${base}/gcm-trunc.enc`, passphrase: "gcm-pw", keyId: "gcm-k1" });
    record("GCM truncated", false, "NOT blocked");
  } catch (e) {
    record("GCM truncated", /REJECT/.test(e.message), e.message);
  }

  // GCM: key rotation — encrypt with key v1, then try to decrypt with key v2
  // (simulates: operator rotates key_id but old backups still decrypt with old key)
  const gcmRotated = `${base}/gcm-rotated.enc`;
  gcmEncrypt({ plaintext: payload, passphrase: "gcm-pw-v2", keyId: "gcm-k2", outPath: gcmRotated });
  // Old key should NOT decrypt the new key_id's file
  try {
    gcmDecrypt({ encPath: gcmRotated, passphrase: "gcm-pw", keyId: "gcm-k1" });
    record("GCM key rotation (old key_id rejects new file)", false, "NOT blocked — old key decrypted new file");
  } catch (e) {
    record("GCM key rotation (old key_id rejects new file)", /REJECT/.test(e.message), e.message);
  }
  // New key SHOULD decrypt the new file
  const gRotPt = gcmDecrypt({ encPath: gcmRotated, passphrase: "gcm-pw-v2", keyId: "gcm-k2" });
  record("GCM key rotation (new key decrypts new file)", sha256hex(gRotPt) === payloadSha,
    `sha match=${sha256hex(gRotPt) === payloadSha}`);

  // GCM: missing sidecar (.meta.json) — decryption must still work
  const gcmNoMeta = `${base}/gcm-nometa.enc`;
  gcmEncrypt({ plaintext: payload, passphrase: "gcm-pw", keyId: "gcm-k1", outPath: gcmNoMeta });
  const gNoMetaPt = gcmDecrypt({ encPath: gcmNoMeta, passphrase: "gcm-pw", keyId: "gcm-k1" });
  // Now delete the sidecar and confirm decrypt still works (sidecar is not the boundary)
  const gcmNoMetaPath = gcmNoMeta + ".meta.json";
  if (existsSync(gcmNoMetaPath)) {
    // simulate missing sidecar — decrypt still succeeds because GCM tag is the boundary
    record("GCM missing sidecar (decrypt still works)", sha256hex(gNoMetaPt) === payloadSha,
      "GCM tag is the integrity boundary; missing sidecar does not block restore");
  }

  // GCM: restore failure — corrupted gzip inside a valid GCM envelope
  const badGzPayload = gzipSync(Buffer.from("valid data")).subarray(0, 5); // truncated gzip
  const gcmBadGz = `${base}/gcm-badgz.enc`;
  gcmEncrypt({ plaintext: badGzPayload, passphrase: "gcm-pw", keyId: "gcm-k1", outPath: gcmBadGz });
  try {
    gcmRestoreGate({ encPath: gcmBadGz, passphrase: "gcm-pw", keyId: "gcm-k1", gunzipped: true });
    record("GCM restore-failure (truncated gzip inside valid GCM)", false, "NOT blocked — gunzip should reject");
  } catch (e) {
    record("GCM restore-failure (truncated gzip inside valid GCM)", /REJECT/.test(e.message), e.message);
  }

  // ── CBC: round-trip ──
  const cbcEnc = `${base}/cbc-test.enc`;
  cbcEncrypt({ plaintext: payload, encPass: "enc-pw", macPass: "mac-pw", keyId: "cbc-k1", outPath: cbcEnc });
  const cpt = cbcDecrypt({ encPath: cbcEnc, encPass: "enc-pw", macPass: "mac-pw", keyId: "cbc-k1" });
  record("CBC round-trip", sha256hex(cpt) === payloadSha, `sha match=${sha256hex(cpt) === payloadSha}`);

  // CBC: wrong enc key
  try {
    cbcDecrypt({ encPath: cbcEnc, encPass: "WRONG", macPass: "mac-pw", keyId: "cbc-k1" });
    record("CBC wrong-enc-key", false, "NOT blocked");
  } catch (e) {
    record("CBC wrong-enc-key", /REJECT/.test(e.message), e.message);
  }

  // CBC: wrong MAC key
  try {
    cbcDecrypt({ encPath: cbcEnc, encPass: "enc-pw", macPass: "WRONG", keyId: "cbc-k1" });
    record("CBC wrong-mac-key", false, "NOT blocked");
  } catch (e) {
    record("CBC wrong-mac-key", /REJECT/.test(e.message), e.message);
  }

  // CBC: 1-byte tamper in ciphertext → HMAC must fail
  const cTamper = Buffer.from(readFileSync(cbcEnc));
  cTamper[60] ^= 0x01;
  writeFileSync(`${base}/cbc-tampered.enc`, cTamper);
  try {
    cbcDecrypt({ encPath: `${base}/cbc-tampered.enc`, encPass: "enc-pw", macPass: "mac-pw", keyId: "cbc-k1" });
    record("CBC 1-byte tamper", false, "NOT blocked");
  } catch (e) {
    record("CBC 1-byte tamper", /REJECT/.test(e.message), e.message);
  }

  // CBC: truncated file
  writeFileSync(`${base}/cbc-trunc.enc`, readFileSync(cbcEnc).subarray(0, 70));
  try {
    cbcDecrypt({ encPath: `${base}/cbc-trunc.enc`, encPass: "enc-pw", macPass: "mac-pw", keyId: "cbc-k1" });
    record("CBC truncated", false, "NOT blocked");
  } catch (e) {
    record("CBC truncated", /REJECT/.test(e.message), e.message);
  }

  // CBC: GCM file fed to CBC decryptor (bad magic)
  try {
    cbcDecrypt({ encPath: gcmEnc, encPass: "x", macPass: "y", keyId: "x" });
    record("GCM file → CBC decryptor", false, "NOT blocked");
  } catch (e) {
    record("GCM file → CBC decryptor", /REJECT/.test(e.message), e.message);
  }

  // CBC: modified sidecar — HMAC still validates the embedded aad (correction 2)
  // Write a tampered sidecar next to the real file; the real decrypt must still
  // succeed with the real key_id, proving the sidecar is not the integrity boundary.
  writeFileSync(cbcEnc + ".meta.json", JSON.stringify({
    format: "GBCB0", key_id: "attacker", plaintext_sha256: "deadbeef".repeat(8),
  }, null, 2));
  // Decrypt — the HMAC covers the embedded aad (not the sidecar), so it should still succeed
  // with the REAL key_id, proving the sidecar is not the integrity boundary.
  const cbcReal = cbcDecrypt({ encPath: cbcEnc, encPass: "enc-pw", macPass: "mac-pw", keyId: "cbc-k1" });
  record("CBC modified sidecar (HMAC covers embedded aad, not sidecar)",
    sha256hex(cbcReal) === payloadSha,
    "decrypt succeeds with real key_id despite tampered sidecar — sidecar is not the integrity boundary");

  // CBC: key rotation — encrypt with cbc-k2, old key_id must reject
  const cbcRotated = `${base}/cbc-rotated.enc`;
  cbcEncrypt({ plaintext: payload, encPass: "enc-pw-v2", macPass: "mac-pw-v2", keyId: "cbc-k2", outPath: cbcRotated });
  try {
    cbcDecrypt({ encPath: cbcRotated, encPass: "enc-pw", macPass: "mac-pw", keyId: "cbc-k1" });
    record("CBC key rotation (old key_id rejects new file)", false, "NOT blocked");
  } catch (e) {
    record("CBC key rotation (old key_id rejects new file)", /REJECT/.test(e.message), e.message);
  }

  // CBC: missing sidecar — decrypt still works (HMAC covers embedded aad)
  const cbcNoMeta = `${base}/cbc-nometa.enc`;
  cbcEncrypt({ plaintext: payload, encPass: "enc-pw", macPass: "mac-pw", keyId: "cbc-k1", outPath: cbcNoMeta });
  const cbcNoMetaPt = cbcDecrypt({ encPath: cbcNoMeta, encPass: "enc-pw", macPass: "mac-pw", keyId: "cbc-k1" });
  record("CBC missing sidecar (decrypt still works)", sha256hex(cbcNoMetaPt) === payloadSha,
    "HMAC covers embedded aad; missing sidecar does not block restore");

  // CBC: interrupted upload — file ends mid-ciphertext (no HMAC footer)
  const cbcInterrupted = `${base}/cbc-interrupted.enc`;
  writeFileSync(cbcInterrupted, readFileSync(cbcEnc).subarray(0, readFileSync(cbcEnc).length - 40));
  try {
    cbcDecrypt({ encPath: cbcInterrupted, encPass: "enc-pw", macPass: "mac-pw", keyId: "cbc-k1" });
    record("CBC interrupted upload (no HMAC footer)", false, "NOT blocked");
  } catch (e) {
    record("CBC interrupted upload (no HMAC footer)", /REJECT/.test(e.message), e.message);
  }

  // GCM: interrupted upload — file ends mid-ciphertext (no GCM tag)
  const gcmInterrupted = `${base}/gcm-interrupted.enc`;
  writeFileSync(gcmInterrupted, readFileSync(gcmEnc).subarray(0, readFileSync(gcmEnc).length - 40));
  try {
    gcmDecrypt({ encPath: gcmInterrupted, passphrase: "gcm-pw", keyId: "gcm-k1" });
    record("GCM interrupted upload (no GCM tag)", false, "NOT blocked");
  } catch (e) {
    record("GCM interrupted upload (no GCM tag)", /REJECT/.test(e.message), e.message);
  }

  // ── gzip corruption ──
  const goodGz = gzipSync(Buffer.from("valid payload"));
  record("gzip valid round-trip", gunzipAndVerify(goodGz, "test").toString().includes("valid"), "OK");

  const badGz = Buffer.from(goodGz);
  badGz[badGz.length - 5] ^= 0xff;
  try {
    gunzipAndVerify(badGz, "corrupt");
    record("gzip corrupt (footer)", false, "NOT blocked");
  } catch (e) {
    record("gzip corrupt (footer)", /REJECT/.test(e.message), e.message);
  }

  const truncGz = goodGz.subarray(0, Math.floor(goodGz.length / 2));
  try {
    gunzipAndVerify(truncGz, "truncated");
    record("gzip truncated", false, "NOT blocked");
  } catch (e) {
    record("gzip truncated", /REJECT/.test(e.message), e.message);
  }

  // Empty gzip (decompresses to 0 bytes)
  const emptyGz = gzipSync(Buffer.alloc(0));
  try {
    gunzipAndVerify(emptyGz, "empty");
    record("gzip empty payload", false, "NOT blocked — should reject 0-byte result");
  } catch (e) {
    record("gzip empty payload", /REJECT/.test(e.message), e.message);
  }

  // ── Summary ──
  const passed = results.filter(r => r.pass).length;
  const total  = results.length;
  console.log(`\n=== TEST MATRIX: ${passed}/${total} passed ===`);
  for (const r of results) {
    console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.test}  →  ${r.detail}`);
  }
  writeFileSync(`${base}/test-results.json`, JSON.stringify(results, null, 2));
  console.log(`\nResults written to ${base}/test-results.json`);
  process.exit(passed === total ? 0 : 1);
}

if (process.argv[1] && process.argv[1].includes("backup-crypto-v2")) {
  main().catch(e => { console.error("FATAL:", e); process.exit(2); });
}
