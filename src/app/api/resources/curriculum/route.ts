import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { listUnits, createUnit, updateUnit, listTopics, createTopic, updateTopic, deleteUnit, deleteTopic } from "@/lib/resource-library/curriculum";

export const GET = withApiChain(async (req: NextRequest) => {
  const spaceId = req.nextUrl.searchParams.get("spaceId");
  if (!spaceId) return fail("VALIDATION_ERROR", "spaceId required", 400);
  const units = await listUnits(spaceId);
  const topics = await listTopics(spaceId);
  return ok({ units, topics });
}, { route: "/api/resources/curriculum", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student"], rateLimit: { keyPrefix: "resource-curriculum-get", maxRequests: 60, windowMs: 60_000 } });

export const POST = withApiChain(async (req: NextRequest) => {
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body?.spaceId || !body?.name) return fail("VALIDATION_ERROR", "spaceId and name required", 400);
  const kind = String(body.kind ?? "unit").toLowerCase();
  if (kind === "unit") {
    const u = await createUnit({ spaceId: String(body.spaceId), name: String(body.name), sortOrder: body.sortOrder as number | undefined, createdBy: body.createdBy as string | undefined });
    return ok(u, 201);
  }
  const t = await createTopic({ spaceId: String(body.spaceId), unitId: body.unitId as string | undefined, name: String(body.name), sortOrder: body.sortOrder as number | undefined, createdBy: body.createdBy as string | undefined });
  return ok(t, 201);
}, { route: "/api/resources/curriculum", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin"], rateLimit: { keyPrefix: "resource-curriculum-post", maxRequests: 30, windowMs: 60_000 } });

export const PATCH = withApiChain(async (req: NextRequest) => {
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body?.id || !body?.kind) return fail("VALIDATION_ERROR", "id and kind required", 400);
  if (body.kind === "unit") {
    const u = await updateUnit(String(body.id), { name: body.name as string | undefined, sortOrder: body.sortOrder as number | undefined, isActive: body.isActive as boolean | undefined });
    return ok(u);
  }
  const t = await updateTopic(String(body.id), { name: body.name as string | undefined, unitId: body.unitId as string | null | undefined, sortOrder: body.sortOrder as number | undefined, isActive: body.isActive as boolean | undefined });
  return ok(t);
}, { route: "/api/resources/curriculum", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin"], rateLimit: { keyPrefix: "resource-curriculum-patch", maxRequests: 30, windowMs: 60_000 } });

export const DELETE = withApiChain(async (req: NextRequest) => {
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body?.id || !body?.kind) return fail("VALIDATION_ERROR", "id and kind required", 400);
  if (body.kind === "unit") { await deleteUnit(String(body.id)); return ok({ deleted: true }); }
  await deleteTopic(String(body.id)); return ok({ deleted: true });
}, { route: "/api/resources/curriculum", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin"], rateLimit: { keyPrefix: "resource-curriculum-delete", maxRequests: 20, windowMs: 60_000 } });
