// worker/lib/s3-offsite.js
// U10: S3 offsite backup upload helper (disabled by default until AWS creds
// are provisioned).
//
// v2.1: authenticated-backup support (GBKV1 / GBCB0).
//
// S3 metadata is DESCRIPTIVE ONLY. It must never be used to substitute for
// envelope authentication. The GCM tag (GBKV1) or HMAC-SHA256 (GBCB0)
// inside the .enc file is the cryptographic integrity boundary.
//
// Metadata fields written on upload (descriptive, human-readable):
//   x-amz-meta-format            "GBKV1" | "GBCB0" | "LEGACY_OPENSSL"
//   x-amz-meta-key-id            key identifier (for rotation)
//   x-amz-meta-plaintext-sha256  SHA-256 of the original plaintext (hex)
//   x-amz-meta-scrypt-n          scrypt N parameter (16384)
//
// These fields are stored in S3 object metadata for operational reference.
// They do NOT provide integrity. The authenticated encrypted envelope
// (gcmEncrypt/cbcDecrypt in scripts/backup-crypto-v2.js) must always be
// verified before pg_restore.
//
// Legacy openssl-CBC files (format=LEGACY_OPENSSL) are UNAUTHENTICATED.
// They are accepted for upload only for backward compatibility and will
// age out under the 8-year JNTUH cold-retention window.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

export function isOffsiteConfigured(env = process.env) {
  if (env.OFFSITE_S3_ENABLED !== "1") {
    return { ok: false, reason: "disabled" };
  }
  if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) {
    return { ok: false, reason: "missing_credentials" };
  }
  return { ok: true, reason: null };
}

/**
 * Upload a (possibly encrypted) backup file to S3 with descriptive metadata.
 *
 * @param {object} opts
 * @param {string} opts.filePath       Local path to the backup or .enc file
 * @param {string} opts.bucket         S3 bucket
 * @param {string} [opts.prefix]       Key prefix (default "gate-monitor/backups")
 * @param {object} [opts.backupMeta]   Descriptive metadata from the sidecar
 *                                     (.meta.json written by gcmEncrypt/cbcEncrypt).
 *                                     Fields: { format, key_id, plaintext_sha256, scrypt_n }
 *                                     If absent, format defaults to "LEGACY_OPENSSL".
 * @param {object} [opts.env]
 * @param {function} [opts.clientFactory]
 *
 * @returns {Promise<{uploaded, bucket, key, etag, verified, metadata, format}>}
 */
export async function uploadBackupToS3({
  filePath,
  bucket,
  prefix = "gate-monitor/backups",
  backupMeta = null,
  env = process.env,
  clientFactory,
}) {
  const cfg = isOffsiteConfigured(env);
  if (!cfg.ok) {
    return { uploaded: false, reason: cfg.reason, metadata: {} };
  }
  if (!bucket) {
    return { uploaded: false, reason: "missing_bucket", metadata: {} };
  }
  if (!existsSync(filePath)) {
    return { uploaded: false, reason: "file_not_found", metadata: {} };
  }

  const { S3Client, PutObjectCommand, HeadObjectCommand } = await import("@aws-sdk/client-s3");
  const client = clientFactory
    ? clientFactory()
    : new S3Client({
        region: env.AWS_REGION || "ap-south-1",
        ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true } : {}),
      });

  const cleanPrefix = String(prefix || "").replace(/^\/+|\/+$/g, "");
  const fileName = path.basename(filePath);
  const key = cleanPrefix ? `${cleanPrefix}/${fileName}` : fileName;
  const body = readFileSync(filePath);

  // Build descriptive S3 metadata. The authenticated envelope inside the
  // .enc file is the integrity boundary — these fields are for operational
  // reference only and must never be trusted for integrity.
  const s3Meta = {};
  if (backupMeta) {
    if (backupMeta.format)            s3Meta["x-amz-meta-format"]           = backupMeta.format;
    if (backupMeta.key_id)            s3Meta["x-amz-meta-key-id"]           = backupMeta.key_id;
    if (backupMeta.plaintext_sha256)  s3Meta["x-amz-meta-plaintext-sha256"] = backupMeta.plaintext_sha256;
    if (backupMeta.scrypt_n)          s3Meta["x-amz-meta-scrypt-n"]         = String(backupMeta.scrypt_n);
  } else {
    // No sidecar → legacy openssl-CBC backup (unauthenticated).
    s3Meta["x-amz-meta-format"] = "LEGACY_OPENSSL";
  }

  const res = await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: "application/octet-stream",
      ServerSideEncryption: "AES256",
      Metadata: Object.keys(s3Meta).length ? s3Meta : undefined,
    })
  );

  // Post-upload HeadObject verification (size + metadata round-trip)
  const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  if (typeof head?.ContentLength === "number" && head.ContentLength !== body.length) {
    throw new Error(`S3 HeadObject size mismatch: expected ${body.length}, got ${head.ContentLength}`);
  }
  // Verify metadata round-tripped correctly (descriptive only)
  if (backupMeta?.format && head?.Metadata?.["format"] !== backupMeta.format) {
    console.warn(`[s3-offsite] WARNING: S3 metadata format round-trip mismatch ` +
      `(expected ${backupMeta.format}, got ${head?.Metadata?.["format"]}). ` +
      `Metadata is descriptive only — the GCM/HMAC envelope is the integrity boundary.`);
  }

  return {
    uploaded: true,
    bucket,
    key,
    etag: res?.ETag ?? null,
    verified: true,
    metadata: s3Meta,
    format: s3Meta["x-amz-meta-format"] || "LEGACY_OPENSSL",
  };
}

/**
 * Load the sidecar .meta.json for a .enc file, if present.
 * Returns null if the sidecar does not exist (legacy backup).
 *
 * The sidecar is descriptive — it is NOT the integrity boundary.
 * Callers MUST still run gcmDecrypt/cbcDecrypt before pg_restore.
 */
export function loadBackupMeta(encPath) {
  const sidecar = encPath + ".meta.json";
  if (!existsSync(sidecar)) return null;
  try {
    return JSON.parse(readFileSync(sidecar, "utf8"));
  } catch {
    return null; // malformed sidecar — treat as legacy, not fatal
  }
}
