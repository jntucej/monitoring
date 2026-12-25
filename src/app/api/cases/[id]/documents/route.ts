import { NextRequest } from "next/server";
import path from "path";
import fs from "fs/promises";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addCaseEvent } from "@/lib/institutional/cases";
import { logAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const READ_ROLES: Role[] = ["principal", "admin", "sysadmin", "vice_principal", "hod", "faculty", "staff"];
const WRITE_ROLES: Role[] = ["principal", "admin", "sysadmin", "vice_principal", "hod", "faculty", "staff"];

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "cases");
const MAX_BYTES = 10 * 1024 * 1024;

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const url = new URL(req.url);
  const segments = url.pathname.split("/").filter(Boolean);
  const caseId = segments[segments.length - 2] ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(caseId)) {
    return fail("BAD_REQUEST", "Case id must be a uuid", 400);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("BAD_REQUEST", "Expected multipart/form-data", 400);
  }

  const file = form.get("file");
  const note = (form.get("note") as string | null)?.trim() || null;
  if (!(file instanceof File)) {
    return fail("BAD_REQUEST", "A file is required", 400);
  }
  if (file.size > MAX_BYTES) {
    return fail("BAD_REQUEST", "File must be 10 MB or less", 400);
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filename = `${Date.now()}_${safeName}`;
  let attachmentUrl: string | null = null;
  try {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const buf = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(UPLOAD_DIR, filename), buf);
    attachmentUrl = `/uploads/cases/${filename}`;
  } catch (err) {
    return fail("INTERNAL_ERROR", err instanceof Error ? err.message : "Failed to store file", 500);
  }

  let evidenceId: string | null = null;
  try {
    const { rows } = await query<{ evidence_id: string }>(
      `INSERT INTO public.case_evidence (case_id, kind, reference_id, note, added_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING evidence_id`,
      [caseId, "document", attachmentUrl, note, ctx.auth.userId],
    );
    evidenceId = rows[0]?.evidence_id ?? null;
  } catch (err) {
    try { await fs.unlink(path.join(UPLOAD_DIR, filename)); } catch { /* ignore */ }
    return fail("INTERNAL_ERROR", err instanceof Error ? err.message : "Failed to record evidence", 500);
  }

  try {
    await addCaseEvent(caseId, "document_uploaded", {
      filename: file.name,
      url: attachmentUrl,
      note,
    }, {
      id: ctx.auth.userId,
      name: ctx.auth.email,
      role: ctx.auth.role,
      roleContext: "administrative",
    });
  } catch { /* advisory */ }

  try {
    await logAuditEvent({
      action: "PERMISSION_DOCUMENT_UPLOADED",
      userId: ctx.auth.userId,
      userName: ctx.auth.email,
      userRole: ctx.auth.role,
      details: { case_id: caseId, filename: file.name, url: attachmentUrl },
    });
  } catch { /* advisory */ }

  return ok({ success: true, evidence_id: evidenceId, url: attachmentUrl });
}

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const url = new URL(req.url);
  const segments = url.pathname.split("/").filter(Boolean);
  const caseId = segments[segments.length - 2] ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(caseId)) {
    return fail("BAD_REQUEST", "Case id must be a uuid", 400);
  }
  try {
    const { rows } = await query<Record<string, unknown>>(
      `SELECT evidence_id, kind, reference_id, note, added_by, added_at
         FROM public.case_evidence
        WHERE case_id = $1 AND kind = 'document'
        ORDER BY added_at DESC`,
      [caseId],
    );
    return ok({ documents: rows });
  } catch (err) {
    return fail("INTERNAL_ERROR", err instanceof Error ? err.message : "Failed to load documents", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });

export const POST = withMutationGuard(implPost, {
  requiredRole: WRITE_ROLES,
  rateLimit: { keyPrefix: "case_docs_upload", maxRequests: 30 },
});
