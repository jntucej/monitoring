import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { authenticateDeviceRequest } from "@/lib/biometric/device-auth";
import { commandAckSchema } from "@/lib/biometric/contracts/schemas";
import { acknowledgeCommand } from "@/lib/biometric/repository";
import { publishBiometricEvent } from "@/lib/biometric/stream";

/** POST /api/biometric/commands/ack — device/controller command acknowledgement. */
export const POST = withApiChain(
  async (req: NextRequest) => {
    const rawBody = await req.text();
    if (rawBody.length > 64 * 1024) {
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
    const parsed = commandAckSchema.safeParse(json);
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Invalid command acknowledgement payload", 400, {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const command = await acknowledgeCommand(auth.device, parsed.data);
    publishBiometricEvent("command", { command });
    return ok({ command }, 200);
  },
  {
    route: "/api/biometric/commands/ack",
    auth: "none",
    csrf: false,
    rateLimit: { keyPrefix: "biometric_command_ack", maxRequests: 300, windowMs: 60_000 },
  },
);
