import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { authenticateDeviceRequest } from "@/lib/biometric/device-auth";
import { ingestBatchSchema } from "@/lib/biometric/contracts/schemas";
import { ingestBatch } from "@/lib/biometric/ingest";

const MAX_DEVICE_BODY_BYTES = 512 * 1024;

/** POST /api/biometric/events/batch — bounded batch retry delivery from a gateway. */
export const POST = withApiChain(
  async (req: NextRequest) => {
    const rawBody = await req.text();
    if (rawBody.length > MAX_DEVICE_BODY_BYTES) {
      return fail("PAYLOAD_TOO_LARGE", "Device batch payload is too large", 413);
    }
    const auth = await authenticateDeviceRequest(req, rawBody);
    if (!auth.ok) return fail(auth.code, auth.message, auth.status);

    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      return fail("INVALID_JSON", "Request body must be valid JSON", 400);
    }
    const parsed = ingestBatchSchema.safeParse(json);
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Invalid biometric batch payload", 400, {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const result = await ingestBatch(auth.device, parsed.data.events);
    return ok(result, 201);
  },
  {
    route: "/api/biometric/events/batch",
    auth: "none",
    csrf: false,
    rateLimit: { keyPrefix: "biometric_ingest_batch", maxRequests: 120, windowMs: 60_000 },
  },
);
