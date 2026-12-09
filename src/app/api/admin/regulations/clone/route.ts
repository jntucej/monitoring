// src/app/api/admin/regulations/clone/route.ts
// Admin: clone a regulation (R22 -> JJR28) as a DRAFT with a bumped version.
// Thin admin wrapper over the existing sysadmin clone (same SQL function +
// catalog-cache flush). Authority: admin or sysadmin.

import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

const BodySchema = z.object({
  sourceRegulationCode: z.string().min(1).max(32),
  newRegulationCode: z.string().min(1).max(32),
  newEffectiveYear: z.number().int().min(2000).max(2100),
});

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail("VALIDATION", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "), 400);
  }
  const { sourceRegulationCode, newRegulationCode, newEffectiveYear } = parsed.data;

  if (sourceRegulationCode === newRegulationCode) {
    return fail("VALIDATION", "new code must differ from the source code", 400);
  }

  let cloneRef: string;
  try {
    const { rows } = await query<{ ref: string }>(
      `SELECT public.clone_academic_regulation($1, $2, $3) AS ref`,
      [sourceRegulationCode, newRegulationCode, newEffectiveYear]
    );
    cloneRef = rows[0]?.ref ?? "";
  } catch (err) {
    return fail("CLONE_FAILED", `Could not clone regulation: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
  if (!cloneRef) {
    return fail("CLONE_FAILED", "Clone did not return a regulation reference.", 500);
  }

  const { bumpCatalogCache } = await import("@/app/api/config/catalog/route");
  bumpCatalogCache();

  return ok({
    clonedFrom: sourceRegulationCode,
    newRegulationCode,
    regulationRef: cloneRef,
    status: "DRAFT",
    note: "Clone created as DRAFT. Activated via a separate publish step.",
  }, 201);
}

export const POST = withApiChain(implPost, {
  route: "/api/admin/regulations/clone",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
