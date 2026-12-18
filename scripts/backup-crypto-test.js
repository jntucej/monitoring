#!/usr/bin/env node
/**
 * backup-crypto.js — Task 2 local test: authenticated backup encryption.
 *
 * Two implementations:
 *   A. AES-256-GCM (recommended — authenticated encryption, node:crypto)
 *   B. AES-256-CBC + encrypt-then-MAC HMAC-SHA-256 (independent keys)
 *
 * No external deps. No production data. Local scratch test only.
 *
 * Format (option A, version 1):
 *   [4B "GBKV"] [1B version=0x01] [16B scrypt salt] [12B GCM nonce]
 *   [N B ciphertext+tag]  <- GCM tag is the last 16 bytes of the GCM output
 *
 *   Sidecar .integrity (JSON):
 *   {
 *     "format": "GBKV1",
 *     "plaintext_sha256": "<hex of the ORIGINAL plaintext>",
 *     "key_id": "<key identifier for rotation>",
 *     "created_at": "<iso>"
 *   }
 *
 *   Before pg_restore, the consumer MUST:
 *     1. GCM-decrypt (authenticates ciphertext + tag).
 *     2. SHA-256 the decrypted bytes; compare to sidecar.plaintext_sha256.
 *     3. Only then gunzip + pg_restore.
 *
 * Option B (version 0, legacy CBC):
 *   [4B "GBCB"] [1B version=0x00] [16B enc salt] [16B mac salt]
 *   [12B CBC IV] [N B CBC ciphertext] [32B HMAC-SHA-256]
 *   HMAC is computed over: header || salt || IV || ciphertext, with the
 *   independent MAC key (scrypt from a SEPARATE passphrase / key_id).
 *   Authenticate (verify HMAC) BEFORE decryption.
 */

import { createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync, createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const FMT_GCM = Buffer.from("GBKV");
const FMT_CBC = Buffer.from("GBCB");

function scryptKey(passphrase, salt) {
  return scryptSync(passphrase, salt, 32, { N: 16384, r: 8, p: 1 });
}

// ── Option A: AES-256-GCM ────────────────────────────────────────────────
function encryptGCM({ plaintext, passphrase, keyId, outPath }) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = scryptKey(passphrase, salt);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag(); // 16B

  const body = Buffer.concat([FMT_GCM, Buffer.from([1]), salt, iv, ct, tag]);
  const sha = createHash("sha256").update(plaintext).digest("hex");

  writeFileSync(outPath, body);
  const integrity = {
    format: "GBKV1",
    version: 1,
    key_id: keyId,
    plaintext_sha256: sha,
    created_at: new Date().toISOString(),
  };
  writeFileSync(outPath + ".integrity", JSON.stringify(integrity, null, 2));
  return { outPath, sha, keyId };
}

function decryptGCM({ encPath, passphrase }) {
  const raw = readFileSync(encPath);
  if (raw.subarray(0, 4).toString() !== "GBKV") throw new Error("not a GBKV1 file");
  const version = raw[4];
  if (version !== 1) throw new Error(`unsupported version ${version}`);

  const salt = raw.subarray(5, 21);
  const iv = raw.subarray(21, 33);
  const tag = raw.subarray(raw.length - 16);
  const ct = raw.subarray(33, raw.length - 16);

  const key = scryptKey(passphrase, salt);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  let pt;
  try {
    pt = Buffer.concat([decipher.update(ct), decipher.final()]); // throws on bad tag
  } catch (e) {
    throw new Error("GCM AUTHENTICATION FAILED (tampered ciphertext/tag/wrong key)");
  }
  return pt;
}

// ── Option B: AES-256-CBC + encrypt-then-MAC (independent keys) ─────────
function encryptCBC({ plaintext, encKey, macKey, keyId, outPath }) {
  const encSalt = randomBytes(16);
  const macSalt = randomBytes(16);
  const encK = scryptKey(encKey, encSalt);
  const macK = scryptKey(macKey, macSalt);
  const iv = randomBytes(16);

  const cipher = createCipheriv("aes-256-cbc", encK, iv);
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);

  // HMAC over: format || version || encSalt || macSalt || iv || ciphertext
  const header = Buffer.concat([FMT_CBC, Buffer.from([0]), encSalt, macSalt, iv]);
  const mac = createHmac("sha256", macK).update(Buffer.concat([header, ct])).digest();

  const body = Buffer.concat([header, ct, mac]);
  writeFileSync(outPath, body);

  const sha = createHash("sha256").update(plaintext).digest("hex");
  const integrity = {
    format: "GBCB0",
    version: 0,
    key_id: keyId,
    plaintext_sha256: sha,
    created_at: new Date().toISOString(),
  };
  writeFileSync(outPath + ".integrity", JSON.stringify(integrity, null, 2));
  return { outPath, sha, keyId };
}

function decryptCBC({ encPath, encKey, macKey }) {
  const raw = readFileSync(encPath);
  if (raw.subarray(0, 4).toString() !== "GBCB") throw new Error("not a GBCB0 file");

  const encSalt = raw.subarray(5, 21);
  const macSalt = raw.subarray(21, 37);
  const iv = raw.subarray(37, 53);
  const storedMac = raw.subarray(raw.length - 32);
  const ct = raw.subarray(53, raw.length - 32);

  const macK = scryptKey(macKey, macSalt);
  const header = raw.subarray(0, 53);
  const computedMac = createHmac("sha256", macK).update(Buffer.concat([header, ct])).digest();

  // Constant-time compare
  if (computedMac.length !== storedMac.length || !timingSafeEq(computedMac, storedMac)) {
    throw new Error("HMAC VERIFICATION FAILED (tampered / wrong mac key) — REJECT before decryption");
  }

  const encK = scryptKey(encKey, encSalt);
  const decipher = createDecipheriv("aes-256-cbc", encK, iv);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

function timingSafeEq(a, b) {
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}

// ── Integrity gate: verify plaintext SHA-256 before pg_restore ──────────
function verifyPlaintextSHA({ plaintext, integrityPath }) {
  const meta = JSON.parse(readFileSync(integrityPath, "utf8"));
  const sha = createHash("sha256").update(plaintext).digest("hex");
  if (sha !== meta.plaintext_sha256) {
    throw new Error(`PLAINTEXT SHA-256 MISMATCH: got ${sha}, expected ${meta.plaintext_sha256}`);
  }
  return { ok: true, sha };
}

// ── TEST HARNESS ─────────────────────────────────────────────────────────
async function main() {
  const base = process.argv[2] || "/tmp/backup-crypto-test";
  mkdirSync(base, { recursive: true });

  const real = readFileSync(process.argv[3]); // the plaintext to protect
  const realSha = createHash("sha256").update(real).digest("hex");
  console.log(`plaintext bytes=${real.length} sha256=${realSha}`);

  // OPTION A: GCM
  const gcmEnc = `${base}/backup-gcm.enc`;
  encryptGCM({ plaintext: real, passphrase: "test-gcm-passphrase", keyId: "gcm-v1", outPath: gcmEnc });
  const gcmPt = decryptGCM({ encPath: gcmEnc, passphrase: "test-gcm-passphrase" });
  const gcmVerify = verifyPlaintextSHA({ plaintext: gcmPt, integrityPath: gcmEnc + ".integrity" });
  console.log("A (GCM): decrypt+sha OK:", gcmVerify.ok, "match:", createHash("sha256").update(gcmPt).digest("hex") === realSha);

  // A-tamper: flip one ciphertext byte
  const tampered = Buffer.from(readFileSync(gcmEnc));
  tampered[tampered.length - 20] ^= 0xff; // corrupt last ct byte
  writeFileSync(`${base}/backup-gcm-tampered.enc`, tampered);
  let aTamperBlocked = false;
  try { decryptGCM({ encPath: `${base}/backup-gcm-tampered.enc`, passphrase: "test-gcm-passphrase" }); }
  catch (e) { aTamperBlocked = true; console.log("A-tamper (1 byte flipped): BLOCKED ->", e.message); }
  if (!aTamperBlocked) console.log("A-tamper: NOT BLOCKED (BAD)");

  // A-truncated: chop 40 bytes
  writeFileSync(`${base}/backup-gcm-trunc.enc`, real && readFileSync(gcmEnc).subarray(0, 60));
  let aTruncBlocked = false;
  try { decryptGCM({ encPath: `${base}/backup-gcm-trunc.enc`, passphrase: "test-gcm-passphrase" }); }
  catch (e) { aTruncBlocked = true; console.log("A-truncated: BLOCKED ->", e.message); }

  // A-wrong-key
  let aWrongKeyBlocked = false;
  try { decryptGCM({ encPath: gcmEnc, passphrase: "wrong-passphrase" }); }
  catch (e) { aWrongKeyBlocked = true; console.log("A-wrong-key: BLOCKED ->", e.message); }

  // OPTION B: CBC + ET-MAC
  const cbcEnc = `${base}/backup-cbc.enc`;
  encryptCBC({ plaintext: real, encKey: "enc-key-pw", macKey: "mac-key-pw", keyId: "cbc-v0", outPath: cbcEnc });
  const cbcPt = decryptCBC({ encPath: cbcEnc, encKey: "enc-key-pw", macKey: "mac-key-pw" });
  const cbcVerify = verifyPlaintextSHA({ plaintext: cbcPt, integrityPath: cbcEnc + ".integrity" });
  console.log("B (CBC+MAC): decrypt+sha OK:", cbcVerify.ok, "match:", createHash("sha256").update(cbcPt).digest("hex") === realSha);

  // B-tamper: flip a ciphertext byte -> HMAC must fail BEFORE decryption
  const tamperedB = Buffer.from(readFileSync(cbcEnc));
  tamperedB[60] ^= 0x01;
  writeFileSync(`${base}/backup-cbc-tampered.enc`, tamperedB);
  let bTamperBlocked = false;
  try { decryptCBC({ encPath: `${base}/backup-cbc-tampered.enc`, encKey: "enc-key-pw", macKey: "mac-key-pw" }); }
  catch (e) { bTamperBlocked = true; console.log("B-tamper: BLOCKED by HMAC ->", e.message); }

  // B-modified-sidecar: attacker changes plaintext_sha256 in .integrity to the hash of
  // attacker-chosen plaintext, and swaps the ciphertext. Our gate must catch the MISMATCH
  // because the real decrypted plaintext won't hash to the attacker's value.
  const sidecar = JSON.parse(readFileSync(cbcEnc + ".integrity", "utf8"));
  sidecar.plaintext_sha256 = "deadbeef".repeat(8); // fake
  writeFileSync(`${base}/backup-cbc-fakesidecar.integrity`, JSON.stringify(sidecar, null, 2));
  let bFakeSidecarBlocked = false;
  try {
    verifyPlaintextSHA({ plaintext: cbcPt, integrityPath: `${base}/backup-cbc-fakesidecar.integrity` });
  } catch (e) { bFakeSidecarBlocked = true; console.log("B-modified-sidecar: BLOCKED ->", e.message); }

  console.log("\n=== SUMMARY ===");
  console.log("A-GCM      tamper blocked:", aTamperBlocked, "trunc blocked:", aTruncBlocked, "wrong-key blocked:", aWrongKeyBlocked);
  console.log("B-CBC+MAC  tamper blocked:", bTamperBlocked, "modified-sidecar blocked:", bFakeSidecarBlocked);
  console.log("RECOMMENDATION: A (GCM) — authenticated, single key, no separate MAC key to manage.");
  console.log("B is for the EXISTING openssl-CBC backups (migration path) until they age out of retention.");
}

main().catch((e) => { console.error("TEST FAILED:", e); process.exit(1); });
