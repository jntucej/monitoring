// /api/tpo/companies/route.ts
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext; body: unknown; requestId: string }) {
  const { rows } = await query(
    `SELECT id, name, description, industry, website, hr_contact_name, hr_email, hr_phone, location, logo_url, created_at
       FROM public.tpo_companies ORDER BY name`
  );
  return ok({ companies: rows });
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: any; requestId: string }) {
  const { auth, body } = ctx;
  const b = body || {};
  if (!b.name) return fail("VALIDATION_ERROR", "name required", 400);
  const { rows } = await query(
    `INSERT INTO public.tpo_companies (name, description, industry, website, hr_contact_name, hr_email, hr_phone, location, logo_url, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [b.name, b.description ?? null, b.industry ?? null, b.website ?? null, b.hr_contact_name ?? null, b.hr_email ?? null, b.hr_phone ?? null, b.location ?? null, b.logo_url ?? null, auth.userId]
  );
  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_company_create", resource: "tpo_companies", afterState: rows[0] });
  return ok({ company: rows[0] });
}

export const GET = withApiChain(implGet, {
  route: "/api/tpo/companies",
  auth: "user",
  requiredRole: ["tpo", "tpo", "tpo", "tpo", "admin", "sysadmin"] as any,
  rateLimit: { keyPrefix: "tpo-companies-get", maxRequests: 60, windowMs: 60_000 },
});

export const POST = withApiChain(implPost, {
  route: "/api/tpo/companies",
  auth: "user",
  requiredRole: ["tpo", "tpo", "admin", "sysadmin"] as any,
  bodySchema: undefined,
  rateLimit: { keyPrefix: "tpo-companies-post", maxRequests: 20, windowMs: 60_000 },
});
