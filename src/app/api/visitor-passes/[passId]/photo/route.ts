import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { s3PutObject, isS3Configured, getS3Bucket } from "@/lib/s3-storage";
import { promises as fs } from "fs";
import { join } from "path";
import { randomUUID } from "crypto";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";

const MAX_PHOTO_BYTES = 8 * 1024 * 1024; // 8MB
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function getPassId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const photoIdx = segments.indexOf("photo");
  return photoIdx > 0 ? segments[photoIdx - 1] : "";
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const passId = getPassId(req);
  if (!passId) return fail("VALIDATION_ERROR", "Pass ID required", 400);

  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return fail("VALIDATION_ERROR", "multipart/form-data required", 400);
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return fail("VALIDATION_ERROR", "Failed to parse form data", 400);
  }

  const file = formData.get("file") as File | null;
  if (!file) return fail("VALIDATION_ERROR", "No file provided", 400);

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return fail("VALIDATION_ERROR", "Only JPEG, PNG, or WebP images allowed", 415);
  }

  if (file.size > MAX_PHOTO_BYTES) {
    return fail("VALIDATION_ERROR", "Image too large (max 8MB)", 413);
  }

  const buf = Buffer.from(await file.arrayBuffer());

  // Verify the pass exists and the operator can access it.
  const { rows: passes } = await query<{ id: string; location_id: string }>(
    "SELECT id, location_id FROM public.visitor_passes WHERE id = $1 LIMIT 1",
    [passId],
  );
  if (!passes[0]) return fail("NOT_FOUND", "Visitor pass not found", 404);

  // Gate scoping for non-admin.
  if (auth.role !== "sysadmin" && auth.role !== "admin") {
    const { rows: users } = await query<{ location_id: string }>(
      "SELECT location_id FROM public.users WHERE id = $1",
      [auth.userId],
    );
    if (!users[0] || users[0].location_id !== passes[0].location_id) {
      return fail("FORBIDDEN", "Not your gate", 403);
    }
  }

  const ext = file.name.split(".").pop() ?? "jpg";
  const safeExt = /^[a-zA-Z0-9]+$/.test(ext) ? ext : "jpg";
  const key = `visitor-photos/${passId}/${randomUUID()}.${safeExt}`;

  if (isS3Configured()) {
    await s3PutObject(key, buf, file.type);
    const photoUrl = `s3://${getS3Bucket()}/${key}`;

    await query(
      "UPDATE public.visitor_passes SET visitor_photo_url = $1 WHERE id = $2",
      [photoUrl, passId],
    );

    return ok({ photoUrl, key });
  }

  // Local disk fallback (dev).
  const uploadDir = join(process.cwd(), "data", "uploads", "visitor-photos", passId);
  await fs.mkdir(uploadDir, { recursive: true });
  const filePath = join(uploadDir, `${randomUUID()}.${safeExt}`);
  await fs.writeFile(filePath, buf);

  const photoUrl = `file://${filePath}`;
  await query(
    "UPDATE public.visitor_passes SET visitor_photo_url = $1 WHERE id = $2",
    [photoUrl, passId],
  );

  return ok({ photoUrl, key: filePath });
}

export const POST = withAuthorization(handlePost);
