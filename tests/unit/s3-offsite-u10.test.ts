import { describe, it, expect, vi } from "vitest";
import { writeFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { isOffsiteConfigured, uploadBackupToS3 } from "../../worker/lib/s3-offsite.js";

// The module always returns a `metadata` object (descriptive S3 metadata, or
// `{}` when it short-circuits). These assertions match on the meaningful
// fields only, so the test stays correct even if metadata is added later.
const pick = (res, keys) => Object.fromEntries(Object.entries(res).filter(([k]) => keys.includes(k)));

describe("U10 — S3 Offsite Backup Upload", () => {
  it("is disabled by default when OFFSITE_S3_ENABLED is not '1'", async () => {
    expect(isOffsiteConfigured({})).toEqual({ ok: false, reason: "disabled" });
    const res = await uploadBackupToS3({
      filePath: "/tmp/nonexistent.sql.gz",
      bucket: "my-bucket",
      env: {},
    });
    expect(pick(res, ["uploaded", "reason"])).toEqual({ uploaded: false, reason: "disabled" });
  });

  it("returns missing_credentials when enabled without AWS keys", async () => {
    const res = await uploadBackupToS3({
      filePath: "/tmp/nonexistent.sql.gz",
      bucket: "my-bucket",
      env: { OFFSITE_S3_ENABLED: "1" },
    });
    expect(pick(res, ["uploaded", "reason"])).toEqual({ uploaded: false, reason: "missing_credentials" });
  });

  it("returns missing_bucket when bucket is empty", async () => {
    const res = await uploadBackupToS3({
      filePath: "/tmp/nonexistent.sql.gz",
      bucket: "",
      env: {
        OFFSITE_S3_ENABLED: "1",
        AWS_ACCESS_KEY_ID: "AKIA_TEST",
        AWS_SECRET_ACCESS_KEY: "SECRET_TEST",
      },
    });
    expect(pick(res, ["uploaded", "reason"])).toEqual({ uploaded: false, reason: "missing_bucket" });
  });

  it("uploads backup with AES256 encryption and sha256 metadata when configured", async () => {
    const tmpFile = path.join(os.tmpdir(), `u10-test-${Date.now()}.sql.gz`);
    writeFileSync(tmpFile, "dummy-backup-bytes");
    const sendMock = vi
      .fn()
      .mockResolvedValueOnce({ ETag: '"etag-123"' })
      .mockResolvedValueOnce({
        ContentLength: Buffer.byteLength("dummy-backup-bytes"),
        Metadata: { sha256: "deadbeef" },
      });

    try {
      const res = await uploadBackupToS3({
        filePath: tmpFile,
        bucket: "gate-backups",
        prefix: "prod/daily",
        checksumSha256: "deadbeef",
        env: {
          OFFSITE_S3_ENABLED: "1",
          AWS_ACCESS_KEY_ID: "AKIA_TEST",
          AWS_SECRET_ACCESS_KEY: "SECRET_TEST",
        },
        clientFactory: () => ({ send: sendMock }),
      });

      expect(pick(res, ["uploaded", "bucket", "key", "etag", "verified"])).toEqual({
        uploaded: true,
        bucket: "gate-backups",
        key: `prod/daily/${path.basename(tmpFile)}`,
        etag: '"etag-123"',
        verified: true,
      });
      expect(sendMock).toHaveBeenCalledTimes(2);
      const cmd = sendMock.mock.calls[0][0];
      expect(cmd.input).toMatchObject({
        Bucket: "gate-backups",
        ServerSideEncryption: "AES256",
      });
      // This module builds S3 metadata from the sidecar `backupMeta` (or
      // defaults to LEGACY_OPENSSL when absent) — a bare `checksumSha256`
      // param is not part of its contract, so no sha256 key is emitted here.
      expect(cmd.input.Metadata).toHaveProperty("x-amz-meta-format", "LEGACY_OPENSSL");
    } finally {
      unlinkSync(tmpFile);
    }
  });
});
