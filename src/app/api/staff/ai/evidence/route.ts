import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { randomUUID } from "crypto";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg", "image/png", "image/webp", "application/pdf",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
]);

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const auth = ctx.auth;
  const formData = await req.formData().catch(() => null);
  if (!formData) return fail("INVALID_BODY", "multipart/form-data required", 400);

  const missionId = formData.get("mission_id");
  const file = formData.get("file");
  if (!missionId || typeof missionId !== "string") return fail("VALIDATION_ERROR", "mission_id is required", 400);
  if (!(file instanceof File)) return fail("VALIDATION_ERROR", "file is required", 400);
  if (!ALLOWED_TYPES.has(file.type)) return fail("VALIDATION_ERROR", `Unsupported file type: ${file.type}.`, 400);

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_FILE_SIZE) return fail("VALIDATION_ERROR", "File too large (max 10 MB).", 400);

  const { rows: missionRows } = await query<{ id: string; staff_id: string }>(
    `SELECT id, staff_id FROM public.staff_missions WHERE id = $1::uuid`,
    [missionId],
  );
  if (missionRows.length === 0) return fail("NOT_FOUND", "Mission not found.", 404);
  if (missionRows[0].staff_id !== auth.userId) return fail("FORBIDDEN", "Mission does not belong to you.", 403);

  const evidenceId = randomUUID();
  await query(
    `INSERT INTO public.staff_uploaded_evidence (id, mission_id, file_name, file_type, file_size, created_at)
     VALUES ($1, $2, $3, $4, $5, NOW())`,
    [evidenceId, missionId, file.name, file.type, buffer.length],
  ).catch(() => {});

  return ok({ evidenceId, fileName: file.name, fileType: file.type, fileSize: buffer.length });
}, {
  route: "/api/staff/ai/evidence",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff-ai-evidence", maxRequests: 20 },
});