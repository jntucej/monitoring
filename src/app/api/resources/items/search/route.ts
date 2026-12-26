import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

export const GET = withApiChain(async (req: NextRequest, { auth }) => {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q || q.length < 2) return fail("VALIDATION_ERROR", "q must be at least 2 characters", 400);
  const pattern = `%${q}%`;
  const { rows } = await query(
    `SELECT ri.id, ri.title, ri.original_name, ri.category, ri.uploaded_at, ri.size_bytes,
            ri.content_type, ri.unit_id, ri.topic_id,
            s.subject_code, s.subject_label,
            CASE WHEN ri.unit_id IS NOT NULL THEN 'unit'
                 WHEN ri.topic_id IS NOT NULL THEN 'topic'
                 ELSE 'subject-wide' END AS location
       FROM public.resource_items ri
       JOIN public.resource_spaces rs ON rs.id = ri.space_id AND rs.is_active
       JOIN public.classes c ON c.id = rs.class_id AND c.is_active
       JOIN (SELECT code, label AS subject_label FROM public.subjects) s ON s.code = rs.subject_code
      WHERE ri.is_active = TRUE
        AND (ri.title ILIKE $1 OR ri.original_name ILIKE $1 OR ri.description ILIKE $1 OR ri.category ILIKE $1)
      ORDER BY ri.uploaded_at DESC
      LIMIT 50`,
    [pattern],
  );
  return ok({ results: rows });
}, { route: "/api/resources/items/search", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student", "cr"], rateLimit: { keyPrefix: "resource-items-search", maxRequests: 30, windowMs: 60_000 } });
