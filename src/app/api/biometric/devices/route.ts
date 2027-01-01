import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import {
  createDeviceSchema,
  listDevicesQuerySchema,
  updateDeviceSchema,
} from "@/lib/biometric/contracts/schemas";
import { createDevice, listDevices, updateDevice } from "@/lib/biometric/repository";
import type { BiometricDevice } from "@/lib/biometric/contracts/types";

function deviceCompatibilityStatus(device: BiometricDevice): string {
  if (device.simulated) return "SIMULATOR_TESTED";
  if (device.adapter_id && device.protocol) return "DOCUMENTATION_VERIFIED";
  return "NOT_ASSESSED";
}

const ROLES = ["admin", "sysadmin"] as const;

async function parseJsonBody(req: NextRequest): Promise<{ ok: true; json: unknown } | { ok: false; response: Response }> {
  const raw = await req.text();
  if (raw.length > 128 * 1024) {
    return { ok: false, response: fail("PAYLOAD_TOO_LARGE", "Payload too large", 413) };
  }
  try {
    return { ok: true, json: JSON.parse(raw) };
  } catch {
    return { ok: false, response: fail("INVALID_JSON", "Request body must be valid JSON", 400) };
  }
}

async function handleGet(req: NextRequest) {
  const parsed = listDevicesQuerySchema.safeParse(
    Object.fromEntries(req.nextUrl.searchParams.entries()),
  );
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid device query", 400);
  const devices = await listDevices(parsed.data);
  const withStatus = devices.map((d) => ({
    ...d,
    compatibility_status: deviceCompatibilityStatus(d),
  }));
  return ok({ devices: withStatus });
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = await parseJsonBody(req);
  if (!body.ok) return body.response;
  const parsed = createDeviceSchema.safeParse(body.json);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Invalid device configuration", 400, {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  try {
    const result = await createDevice(parsed.data, ctx.auth.userId);
    // The device secret is returned exactly once at provisioning; only the
    // server stores an encrypted copy for HMAC verification.
    return ok({ ...result, compatibility_status: deviceCompatibilityStatus(result.device) }, 201);
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      return fail("CONFLICT", "A device with this device_code already exists", 409);
    }
    throw err;
  }
}

async function handlePatch(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = await parseJsonBody(req);
  if (!body.ok) return body.response;
  const parsed = updateDeviceSchema.safeParse(body.json);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Invalid device update", 400, {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  const result = await updateDevice(parsed.data, ctx.auth.userId);
  return ok(result);
}

export const GET = withApiChain(handleGet, {
  route: "/api/biometric/devices",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "biometric_devices_get", maxRequests: 120, windowMs: 60_000 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/biometric/devices",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "biometric_devices_post", maxRequests: 20, windowMs: 60_000 },
});

export const PATCH = withApiChain(handlePatch, {
  route: "/api/biometric/devices",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "biometric_devices_patch", maxRequests: 30, windowMs: 60_000 },
});
