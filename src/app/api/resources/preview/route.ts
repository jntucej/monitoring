import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { z } from "zod";
import { query } from "@/lib/postgres";

const PreviewSchema = z.object({ id: z.string().uuid() });

export const GET = withApiChain(async (req: NextRequest) => {
  const parsed = PreviewSchema.safeParse({ id: req.nextUrl.searchParams.get("id") });
  if (!parsed.success) return fail("VALIDATION_ERROR", "id required", 400);
  const { rows } = await query(
    `SELECT id, title, original_name, content_type, size_bytes, storage_kind, storage_path, sha256, uploaded_at, upload_status
       FROM public.resource_items WHERE id = $1::uuid AND is_active = TRUE`,
    [parsed.data.id],
  );
  if (!rows.length) return fail("NOT_FOUND", "Resource not found", 404);
  const row = rows[0] as Record<string, unknown>;
  const previewable = ["application/pdf", "image/", "video/", "text/"].some((p) =>
    String(row.content_type ?? "").toLowerCase().startsWith(p),
  );
  return ok({ resource: row, previewable, previewUrl: previewable ? `/api/resources/download?id=${row.id}` : null });
}, { route: "/api/resources/preview", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student", "cr"], rateLimit: { keyPrefix: "res-preview-get", maxRequests: 60, windowMs: 60_000 } });
