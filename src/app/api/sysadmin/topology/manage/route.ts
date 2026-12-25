import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/sysadmin/topology/manage — full control over EXISTING topology nodes.
 *
 * The add_* surface (/api/sysadmin/topology) only creates. This endpoint owns
 * the management verbs for nodes that already exist:
 *   - set_active   : enable / disable a gate | facility | org_unit
 *   - rename       : change a node's display name
 *   - update_location : change a gate's location
 *
 * Every mutation runs in ONE transaction that: updates the live table, writes an
 * immutable audit_logs row, and (on success) flushes the catalog cache so every
 * dashboard / form / SpatialPeopleMap reflects the change with zero restarts.
 *
 * Authority: sysadmin (break-glass) or admin (operational units).
 */

const KindSchema = z.enum(["gate", "facility", "org_unit"]);

const BodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_active"),
    kind: KindSchema,
    code: z.string().min(2).max(32),
    active: z.boolean(),
  }),
  z.object({
    action: z.literal("rename"),
    kind: KindSchema,
    code: z.string().min(2).max(32),
    name: z.string().min(3).max(120),
  }),
  z.object({
    action: z.literal("update_location"),
    kind: z.literal("gate"),
    code: z.string().min(2).max(24),
    location: z.string().min(1).max(120),
  }),
]);

type Table = "gates" | "facilities" | "org_units";
const TABLE: Record<string, Table> = {
  gate: "gates",
  facility: "facilities",
  org_unit: "org_units",
};
const CODE_COL: Record<Table, string> = {
  gates: "location_code",
  facilities: "facility_code",
  org_units: "code",
};

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const auth = ctx.auth;
  if (!["sysadmin", "admin"].includes(auth.role)) {
    return fail("FORBIDDEN", "Requires sysadmin/admin.", 403);
  }

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid body.", 400);
  }
  const body = parsed.data;
  const table = TABLE[body.kind];
  const codeCol = CODE_COL[table];
  const code = body.code.toUpperCase();

  const result = await withTransaction(async (client) => {
    let rowCount = 0;
    if (body.action === "set_active") {
      const r = await client.query(
        `UPDATE public.${table} SET is_active = $1${table === "org_units" ? ", updated_at = NOW()" : ""}
          WHERE ${codeCol} = $2`,
        [body.active, code],
      );
      rowCount = r.rowCount ?? 0;
    } else if (body.action === "rename") {
      const r = await client.query(
        `UPDATE public.${table} SET name = $1${table === "org_units" ? ", updated_at = NOW()" : ""}
          WHERE ${codeCol} = $2`,
        [body.name, code],
      );
      rowCount = r.rowCount ?? 0;
    } else {
      const r = await client.query(
        `UPDATE public.locations SET location = $1 WHERE location_code = $2`,
        [body.location, code],
      );
      rowCount = r.rowCount ?? 0;
    }

    if (rowCount === 0) return { rowCount, id: "NOT_FOUND" as const };

    // Immutable audit trail of the management verb.
    await client.query(
      `INSERT INTO public.audit_logs (action, user_id, user_role, details)
       VALUES ($1, $2, $3, $4)`,
      [
        `topology.manage.${body.action}`,
        auth.userId,
        auth.role,
        JSON.stringify({ ...body, at: new Date().toISOString() }),
      ],
    );

    return { rowCount, id: "OK" as const };
  }, { currentUserId: auth.userId, currentRole: auth.role });

  if (result.id === "NOT_FOUND") {
    return fail("NOT_FOUND", `No ${body.kind} with code ${code}.`, 404);
  }

  // Flush catalog cache so all consumers refresh immediately.
  const { bumpCatalogCache } = await import("@/app/api/config/catalog/route");
  bumpCatalogCache();

  return ok({ action: body.action, kind: body.kind, code, updatedAt: new Date().toISOString() });
}

export const POST = withApiChain(implPost, {
  route: "/api/sysadmin/topology/manage",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "topology_manage", maxRequests: 40 },
});