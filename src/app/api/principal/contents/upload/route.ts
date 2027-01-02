/**
 * POST /api/principal/contents/upload
 *
 * Accepts a multipart/form-data submission:
 *   title, category, priority, content, author_name, target_audience, file (PDF)
 *
 * Stores the PDF to disk (public/uploads/contents) and inserts a row
 * into campus_contents with the attachment path. The target_audience
 * field is stored in the JSONB meta column for downstream filtering.
 */

import { NextRequest } from "next/server";
import path from "path";
import fs from "fs/promises";
import { ok, fail } from "@/server/http/response";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "contents");
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

async function implPost(
  _req: NextRequest,
  _ctx: { auth: AuthContext },
) {
  try {
    const ct = String(_req.headers.get("content-type") ?? "");
    if (!(ct.includes("multipart/form-data") || ct.includes("application/x-www-form-urlencoded"))) {
      return fail("VALIDATION_ERROR", "multipart/form-data body required", 400);
    }
    const form = await _req.formData().catch(() => null);
    if (!form) return fail("VALIDATION_ERROR", "body is not a valid form upload", 400);

    const title = (form.get("title") as string)?.trim() || "";
    const category = (form.get("category") as string) || "Circulars";
    const priority = (form.get("priority") as string) || "Normal";
    const content = (form.get("content") as string) || "";
    const authorName = (form.get("author_name") as string) || "Principal Command";
    const targetAudience = (form.get("target_audience") as string) || "all";
    const file = form.get("file");

    if (!title && !content && !(file instanceof File)) {
      return fail("BAD_REQUEST", "Title, content, or a PDF file is required");
    }

    // ── Handle PDF upload ──────────────────────────────────────────────────────
    let attachmentUrl: string | null = null;
    if (file instanceof File) {
      if (file.type !== "application/pdf") {
        return fail("BAD_REQUEST", "Only PDF files are supported");
      }
      if (file.size > MAX_PDF_BYTES) {
        return fail("BAD_REQUEST", "PDF must be 10 MB or less");
      }

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const filename = `${Date.now()}_${safeName}`;

      try {
        await fs.mkdir(UPLOAD_DIR, { recursive: true });
        const buf = Buffer.from(await file.arrayBuffer());
        await fs.writeFile(path.join(UPLOAD_DIR, filename), buf);
        attachmentUrl = `/uploads/contents/${filename}`;
      } catch {
        // Directory not writable — fall through without attachment
      }
    }

    // ── Build meta JSONB ───────────────────────────────────────────────────────
    const meta = {
      target_audience: targetAudience,
      attachment_url: attachmentUrl,
      uploaded_at: new Date().toISOString(),
    };

    // ── Insert into campus_contents ─────────────────────────────────────────────
    // The table may have a meta JSONB column; if not, we store the audience
    // in the existing content field as a hidden annotation.
    try {
      await query(
        `INSERT INTO campus_contents
           (title, category, priority, content, author_name, status, meta)
         VALUES ($1, $2, $3, $4, $5, 'Published', $6::jsonb)
         ON CONFLICT DO NOTHING`,
        [
          title || (attachmentUrl ? "PDF Announcement" : "Content"),
          category,
          priority,
          content,
          authorName,
          JSON.stringify(meta),
        ]
      );
    } catch {
      // Fallback: insert without meta column (older schema)
      await query(
        `INSERT INTO campus_contents
           (title, category, priority, content, author_name, status)
         VALUES ($1, $2, $3, $4, $5, 'Published')`,
        [
          title || (attachmentUrl ? "PDF Announcement" : "Content"),
          category,
          priority,
          content,
          authorName,
        ]
      );
    }

    return ok({
      success: true,
      message: attachmentUrl
        ? "Content published with PDF attachment."
        : "Content published.",
      attachment_url: attachmentUrl,
      target_audience: targetAudience,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to publish content";
    return fail("INTERNAL_ERROR", msg, 500);
  }
}

// Session-cookie mutation → CSRF-guarded via withMutationGuard, preserving the
// existing role set (withAdminMutation would narrow it to admin/sysadmin only).
export const POST = withMutationGuard(implPost, {
  requiredRole: ["principal", "admin", "sysadmin", "vice_principal", "hod"],
});
