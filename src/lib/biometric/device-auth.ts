/**
 * Device-to-server authentication for the machine boundary.
 *
 * Requests are authenticated with per-device HMAC-SHA256 credentials, a
 * bounded timestamp and a one-time nonce. No browser session cookie or user
 * JWT is consulted on this path.
 */

import type { NextRequest } from "next/server";
import { withTransaction } from "@/lib/postgres";
import {
  DEVICE_AUTH_HEADERS,
  DEVICE_AUTH_MAX_SKEW_SECONDS,
  NONCE_TTL_SECONDS,
  decryptDeviceSecret,
  verifyDeviceSecretHash,
  verifyDeviceSignature,
} from "./crypto";
import { getDeviceForAuth } from "./repository";
import type { BiometricDeviceAuthRow } from "./contracts/types";

export interface DeviceAuthFailure {
  ok: false;
  status: number;
  code: string;
  message: string;
}

export interface DeviceAuthSuccess {
  ok: true;
  device: BiometricDeviceAuthRow;
}

export type DeviceAuthResult = DeviceAuthSuccess | DeviceAuthFailure;

function failure(status: number, code: string, message: string): DeviceAuthFailure {
  return { ok: false, status, code, message };
}

const NONCE_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

export async function authenticateDeviceRequest(
  req: NextRequest,
  rawBody: string,
  options: { now?: Date } = {},
): Promise<DeviceAuthResult> {
  const deviceCode = req.headers.get(DEVICE_AUTH_HEADERS.device)?.trim();
  const timestamp = req.headers.get(DEVICE_AUTH_HEADERS.timestamp)?.trim();
  const nonce = req.headers.get(DEVICE_AUTH_HEADERS.nonce)?.trim();
  const signature = req.headers.get(DEVICE_AUTH_HEADERS.signature)?.trim();

  if (!deviceCode || !timestamp || !nonce || !signature) {
    return failure(401, "INVALID_DEVICE_CREDENTIALS", "Missing device authentication headers.");
  }
  if (!/^\d{9,12}$/.test(timestamp)) {
    return failure(401, "INVALID_DEVICE_CREDENTIALS", "Invalid device request timestamp.");
  }
  if (!NONCE_PATTERN.test(nonce)) {
    return failure(401, "INVALID_DEVICE_CREDENTIALS", "Invalid device request nonce.");
  }
  const now = options.now ?? new Date();
  const nowSeconds = Math.floor(now.getTime() / 1000);
  if (Math.abs(nowSeconds - Number(timestamp)) > DEVICE_AUTH_MAX_SKEW_SECONDS) {
    return failure(401, "REQUEST_EXPIRED", "Device request timestamp is outside the allowed window.");
  }

  const device = await getDeviceForAuth(deviceCode);
  if (!device) {
    return failure(401, "INVALID_DEVICE_CREDENTIALS", "Unknown device credentials.");
  }
  if (device.status !== "ACTIVE") {
    return failure(403, "DEVICE_NOT_ACTIVE", "Device is not active.");
  }

  let secret: string;
  try {
    secret = decryptDeviceSecret(device.credential_secret_ciphertext);
  } catch (err) {
    console.error("[biometric] device credential decryption failed", {
      deviceId: device.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return failure(500, "DEVICE_AUTH_UNAVAILABLE", "Device authentication is unavailable.");
  }
  if (!verifyDeviceSecretHash(secret, device.credential_salt, device.credential_hash)) {
    return failure(401, "INVALID_DEVICE_CREDENTIALS", "Device credential integrity check failed.");
  }

  const pathname = new URL(req.url).pathname;
  const validSignature = verifyDeviceSignature(
    {
      secret,
      deviceCode,
      method: req.method,
      pathname,
      timestamp,
      nonce,
      body: rawBody,
    },
    signature,
  );
  if (!validSignature) {
    return failure(401, "INVALID_DEVICE_CREDENTIALS", "Device request signature is invalid.");
  }

  const nonceAccepted = await withTransaction(async (client) => {
    const res = await client.query(
      `INSERT INTO biometric.device_nonces (device_id, nonce, expires_at)
       VALUES ($1, $3, NOW() + make_interval(secs => $2::int))
       ON CONFLICT (device_id, nonce) DO NOTHING
       RETURNING nonce`,
      [device.id, NONCE_TTL_SECONDS, nonce],
    );
    if (res.rows.length === 0) return false;
    await client.query(
      `UPDATE biometric.devices SET last_seen_at = NOW() WHERE id = $1`,
      [device.id],
    );
    // Opportunistic cleanup bounded to this device's expired rows.
    await client.query(
      `DELETE FROM biometric.device_nonces
        WHERE device_id = $1 AND expires_at < NOW()`,
      [device.id],
    );
    return true;
  });
  if (!nonceAccepted) {
    return failure(409, "REPLAY_DETECTED", "Device request nonce has already been used.");
  }

  return { ok: true, device };
}

export function isMachineRequest(req: NextRequest): boolean {
  // Machine routes never accept the browser access_token cookie. This helper
  // exists for tests/audit so a regression that adds cookie auth is visible.
  const auth = req.headers.get("authorization");
  const cookie = req.headers.get("cookie") ?? "";
  return !auth && !cookie.includes("access_token=");
}
