import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { createGateSchema, updateGateSchema } from "@/lib/biometric/contracts/schemas";
import { createGate, listGates, updateGate } from "@/lib/biometric/repository";

const ROLES = ["admin", "sysadmin"] as const;

async function handleGet() {
  const gates = await listGates();
  return ok({ gates });
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const raw = await req.text();
  if (raw.length > 64 * 1024) return fail("PAYLOAD_TOO_LARGE", "Payload too large", 413);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail("INVALID_JSON", "Request body must be valid JSON", 400);
  }
  const parsed = createGateSchema.safeParse(json);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Invalid gate configuration", 400, {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  try {
    const gate = await createGate(parsed.data, ctx.auth.userId);
    return ok({ gate }, 201);
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      return fail("CONFLICT", "A gate with this gate_code already exists", 409);
    }
    throw err;
  }
}

async function handlePatch(req: NextRequest, ctx: { auth: AuthContext }) {
  const raw = await req.text();
  if (raw.length > 64 * 1024) return fail("PAYLOAD_TOO_LARGE", "Payload too large", 413);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail("INVALID_JSON", "Request body must be valid JSON", 400);
  }
  const parsed = updateGateSchema.safeParse(json);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Invalid gate update", 400, {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  try {
    const gate = await updateGate(parsed.data, ctx.auth.userId);
    return ok({ gate });
  } catch (err) {
    if ((err as { status?: number }).status === 404) {
      return fail("NOT_FOUND", "Gate not found", 404);
    }
    throw err;
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/biometric/gates",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "biometric_gates_get", maxRequests: 120, windowMs: 60_000 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/biometric/gates",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "biometric_gates_post", maxRequests: 30, windowMs: 60_000 },
});

export const PATCH = withApiChain(handlePatch, {
  route: "/api/biometric/gates",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "biometric_gates_patch", maxRequests: 60, windowMs: 60_000 },
});
