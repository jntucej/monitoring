import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { authenticateDeviceRequest } from "@/lib/biometric/device-auth";
import { heartbeatSchema } from "@/lib/biometric/contracts/schemas";
import { recordHeartbeat } from "@/lib/biometric/repository";
import { publishBiometricEvent } from "@/lib/biometric/stream";

const MAX_DEVICE_BODY_BYTES = 64 * 1024;

/** POST /api/biometric/heartbeat — device health and queue telemetry. */
export const POST = withApiChain(
  async (req: NextRequest) => {
    const rawBody = await req.text();
    if (rawBody.length > MAX_DEVICE_BODY_BYTES) {
      return fail("PAYLOAD_TOO_LARGE", "Device payload is too large", 413);
    }
    const auth = await authenticateDeviceRequest(req, rawBody);
    if (!auth.ok) return fail(auth.code, auth.message, auth.status);

    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      return fail("INVALID_JSON", "Request body must be valid JSON", 400);
    }
    const parsed = heartbeatSchema.safeParse(json);
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Invalid heartbeat payload", 400, {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const health = await recordHeartbeat(auth.device, parsed.data);
    publishBiometricEvent("health", {
      device_id: health.device_id,
      device_code: health.device_code ?? auth.device.device_code,
      status: health.status,
      queue_depth: health.queue_depth,
      reported_at: health.reported_at,
    });
    return ok({ health }, 201);
  },
  {
    route: "/api/biometric/heartbeat",
    auth: "none",
    csrf: false,
    rateLimit: { keyPrefix: "biometric_heartbeat", maxRequests: 300, windowMs: 60_000 },
  },
);
