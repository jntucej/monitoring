// src/app/api/admin/equivalency-maps/route.ts
// Admin: list + create cross-regulation subject equivalency maps
// (detained / readmitted cohort transfers). Prerequisites + credits map
// automatically without manual overrides.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { bumpCatalogCache } from "@/app/api/config/catalog/route";

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const { rows } = await query<{
    from_reg_id: string; from_subject_code: string;
    to_reg_id: string; to_subject_code: string;
    credit_delta: number; bridge_required: boolean; notes: string | null;
  }>(
    `SELECT from_reg_id, from_subject_code, to_reg_id, to_subject_code,
            credit_delta, bridge_required, notes
       FROM public.subject_equivalency_maps
      ORDER BY from_subject_code`
  );
  return ok({
    maps: rows.map((r) => ({
      fromReg: r.from_reg_id,
      fromCode: r.from_subject_code,
      toReg: r.to_reg_id,
      toCode: r.to_subject_code,
      creditDelta: r.credit_delta,
      bridgeRequired: r.bridge_required,
      note: r.notes ?? "",
    })),
  });
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => null)) as {
    fromReg?: string; fromCode?: string;
    toReg?: string; toCode?: string;
    creditDelta?: number; bridgeRequired?: boolean; note?: string;
  };
  if (!body?.fromReg || !body.fromCode || !body.toReg || !body.toCode) {
    return fail("VALIDATION", "fromReg, fromCode, toReg, toCode are required", 400);
  }
  const fromReg = body.fromReg.toUpperCase();
  const fromCode = body.fromCode.toUpperCase();
  const toReg = body.toReg.toUpperCase();
  const toCode = body.toCode.toUpperCase();

  await withOutboxTransaction(
    async (tx) => {
      await tx.query(
        `INSERT INTO public.subject_equivalency_maps
             (from_reg_id, from_subject_code, to_reg_id, to_subject_code,
              credit_delta, bridge_required, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (from_reg_id, from_subject_code, to_reg_id, to_subject_code)
           DO UPDATE SET credit_delta = EXCLUDED.credit_delta,
                         bridge_required = EXCLUDED.bridge_required,
                         notes = EXCLUDED.notes`,
        [
          fromReg,
          fromCode,
          toReg,
          toCode,
          Number(body.creditDelta) || 0,
          body.bridgeRequired ?? false,
          body.note?.trim() || null,
        ]
      );
      return { };
    },
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      eventType: "EQUIVALENCY_MAP_CREATED",
      payload: { fromReg, toReg, fromCode, toCode },
    },
    undefined,
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      actorId: auth.userId,
      actorRole: auth.role,
      actionKey: "admin.equivalency.create",
      payloadSnapshot: { fromReg, toReg },
    }
  );
  await bumpCatalogCache();
  return ok({ status: "created" }, 201);
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/equivalency-maps",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});

export const POST = withApiChain(implPost, {
  route: "/api/admin/equivalency-maps",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
