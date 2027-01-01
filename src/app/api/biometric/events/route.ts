import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { authenticateDeviceRequest } from "@/lib/biometric/device-auth";
import { ingestEventSchema } from "@/lib/biometric/contracts/schemas";
import { ingestEvent } from "@/lib/biometric/ingest";
import { listEventsQuerySchema } from "@/lib/biometric/contracts/schemas";
import { listEvents } from "@/lib/biometric/repository";

const MAX_DEVICE_BODY_BYTES = 128 * 1024;

/**
 * POST /api/biometric/events — device gateway event ingestion.
 * Machine authenticated (per-device HMAC + timestamp + nonce), never cookie auth.
 */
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
    const parsed = ingestEventSchema.safeParse(json);
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Invalid biometric event payload", 400, {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const result = await ingestEvent(auth.device, parsed.data);
    return ok(result, result.duplicate ? 200 : 201);
  },
  {
    route: "/api/biometric/events",
    auth: "none",
    csrf: false,
    rateLimit: { keyPrefix: "biometric_ingest", maxRequests: 600, windowMs: 60_000 },
  },
);

/** GET /api/biometric/events — admin event history (read-only, RBAC + CSRF chain). */
export const GET = withApiChain(
  async (req: NextRequest) => {
    const parsed = listEventsQuerySchema.safeParse(
      Object.fromEntries(req.nextUrl.searchParams.entries()),
    );
    if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid event query", 400);
    const events = await listEvents(parsed.data);
    return ok({ events });
  },
  {
    route: "/api/biometric/events",
    auth: "user",
    requiredRole: ["admin", "sysadmin"],
    rateLimit: { keyPrefix: "biometric_events_list", maxRequests: 120, windowMs: 60_000 },
  },
);
