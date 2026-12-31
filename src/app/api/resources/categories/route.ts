import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { z } from "zod";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

/** GET /api/resources/categories — predefined library categories (extensible). */
export const GET = withApiChain(async () => {
  const { rows } = await query<{ code: string; name: string }>(
    `SELECT code, name FROM public.resource_categories ORDER BY sort_order, code`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as { code: string; name: string }[] }); });

  // Fall back to the canonical predefined set if no categories have been
  // configured yet. This is the only place the list is defined.
  const defaults = [
    "Lecture Notes", "Study Material", "Reference Books", "Question Papers",
    "Previous Year Papers", "Presentations", "Lab Material", "Tutorials",
    "Videos", "Assignments and Academic Reference Material", "Other",
  ];
  const list = rows.length
    ? rows.map((r) => ({ code: r.code, name: r.name }))
    : defaults.map((n) => ({ code: n, name: n }));

  return ok({ categories: list });
}, { route: "/api/resources/categories", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student"], rateLimit: { keyPrefix: "res-cats-get", maxRequests: 60, windowMs: 60_000 } });

/** POST /api/resources/categories — add/configure a category (admin). */
const CategorySchema = z.object({
  code: z.string().min(1).max(100),
  name: z.string().min(1).max(150),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export const POST = withApiChain(async (req: NextRequest, { auth }) => {
  const body = await req.json().catch(() => null);
  const parsed = CategorySchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid category", 400);
  const { code, name, sortOrder, isActive = true } = parsed.data;
  const { rows } = await query(
    `INSERT INTO public.resource_categories (code, name, sort_order, is_active)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (code) DO UPDATE SET name = $2, sort_order = $3, is_active = $4, updated_at = NOW()
     RETURNING code, name, sort_order, is_active`,
    [code, name, sortOrder ?? 0, isActive],
  );
  return ok({ category: rows[0] }, 201);
}, { route: "/api/resources/categories", auth: "user", requiredRole: ["admin", "sysadmin"], rateLimit: { keyPrefix: "res-cats-post", maxRequests: 20, windowMs: 60_000 } });

/** DELETE /api/resources/categories?code=... — deactivate a category (admin). */
export const DELETE = withApiChain(async (req: NextRequest, { auth }) => {
  const code = req.nextUrl.searchParams.get("code");
  if (!code) return fail("VALIDATION_ERROR", "code required", 400);
  await query(`UPDATE public.resource_categories SET is_active = FALSE, updated_at = NOW() WHERE code = $1`, [code]);
  return ok({ deactivated: code });
}, { route: "/api/resources/categories", auth: "user", requiredRole: ["admin", "sysadmin"], rateLimit: { keyPrefix: "res-cats-delete", maxRequests: 20, windowMs: 60_000 } });
