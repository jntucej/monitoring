// src/app/api/admin/announcements/upload/route.ts
// POST /api/admin/announcements/upload — upload a file attachment for an announcement.
// Accepts multipart/form-data with a "file" field.
// Returns { url, label, mimeType, size, type }.

import { NextRequest } from "next/server";
import path from "path";
import fs from "fs/promises";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "announcements");
const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

const ALLOWED_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "image/jpeg": "image",
  "image/png": "image",
  "image/gif": "image",
  "image/webp": "image",
  "video/mp4": "video",
  "video/webm": "video",
  "text/plain": "text",
};

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const ct = String(req.headers.get("content-type") ?? "");
  if (!(ct.includes("multipart/form-data") || ct.includes("application/x-www-form-urlencoded"))) {
    return fail("VALIDATION_ERROR", "multipart/form-data body with a file field is required", 400);
  }
  const form = await req.formData().catch(() => null);
  if (!form) return fail("VALIDATION_ERROR", "body is not a valid form upload", 400);
  const file = form.get("file");

  if (!(file instanceof File)) {
    return fail("VALIDATION_ERROR", "file is required", 400);
  }

  if (file.size > MAX_FILE_BYTES) {
    return fail("VALIDATION_ERROR", `File too large (max ${MAX_FILE_BYTES / 1024 / 1024} MB)`, 400);
  }

  const mime = file.type || "application/octet-stream";
  const type = ALLOWED_MIME[mime];
  if (!type) {
    return fail("VALIDATION_ERROR", `Unsupported file type: ${mime}`, 400);
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  const ext = path.extname(file.name) || `.${type}`;
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const filePath = path.join(UPLOAD_DIR, safeName);

  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(filePath, buffer);

  const url = `/uploads/announcements/${safeName}`;

  return ok({
    url,
    label: file.name,
    mimeType: mime,
    size: file.size,
    type,
  });
}

export const POST = withApiChain(handlePost, {
  route: "/api/admin/announcements/upload",
  auth: "user",
  rateLimit: { keyPrefix: "announcement_upload", maxRequests: 20, windowMs: 60_000 },
});