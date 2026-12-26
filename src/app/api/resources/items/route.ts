import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { z } from "zod";
import { listResources, createResource, checkDuplicates, updateResource, deleteResourcePermanent } from "@/lib/resource-library/items";
import { resolveResourcePermissions, assertPermission, type ResourceOperation } from "@/lib/resource-library/permissions";
import { getSpace } from "@/lib/resource-library/sync";

const ListQuerySchema = z.object({
  spaceId: z.string().uuid(),
  unitId: z.string().uuid().optional(),
  topicId: z.string().uuid().optional(),
  category: z.string().optional(),
  contributorId: z.string().uuid().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

const UpdateSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(255).optional(),
  description: z.string().max(4000).nullable().optional(),
  category: z.string().min(1).max(100).optional(),
  unitId: z.string().uuid().nullable().optional(),
  topicId: z.string().uuid().nullable().optional(),
});

const DeleteSchema = z.object({ id: z.string().uuid() });

async function spaceClassId(spaceId: string): Promise<string | null> {
  const s = await getSpace(spaceId);
  return s?.class_id ?? null;
}

export const GET = withApiChain(async (req: NextRequest, { auth }) => {
  const sp = req.nextUrl.searchParams;
  const parsed = ListQuerySchema.safeParse({
    spaceId: sp.get("spaceId") ?? undefined,
    unitId: sp.get("unitId") ?? undefined,
    topicId: sp.get("topicId") ?? undefined,
    category: sp.get("category") ?? undefined,
    contributorId: sp.get("contributorId") ?? undefined,
    search: sp.get("search") ?? undefined,
    page: sp.get("page") ?? undefined,
    pageSize: sp.get("pageSize") ?? undefined,
  });
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid query parameters", 400);
  const { spaceId, unitId, topicId, category, contributorId, search, page, pageSize } = parsed.data;
  const classId = await spaceClassId(spaceId);
  if (!classId) return fail("NOT_FOUND", "Space not found", 404);
  const perm = await resolveResourcePermissions(auth, { classId, spaceId, operation: "view" });
  if (perm.grantedBy === "none") return fail("FORBIDDEN", "Missing view permission", 403);
  const result = await listResources({
    spaceId, unitId, topicId, category, contributorId, search, page, pageSize,
  });
  return ok(result);
}, { route: "/api/resources/items", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student", "cr"], rateLimit: { keyPrefix: "resource-items-get", maxRequests: 60, windowMs: 60_000 } });

export const POST = withApiChain(async (req: NextRequest, { auth }) => {
  const form = await req.formData().catch(() => null);
  if (!form) return fail("VALIDATION_ERROR", "multipart/form-data required", 400);
  const spaceId = String(form.get("spaceId") ?? "");
  const category = String(form.get("category") ?? "Other");
  const title = String(form.get("title") ?? "").trim();
  const description = form.get("description") ? String(form.get("description")) : null;
  const unitId = form.get("unitId") ? String(form.get("unitId")) : null;
  const topicId = form.get("topicId") ? String(form.get("topicId")) : null;
  const files = form.getAll("files") as File[];
  const file = files.length ? files[0] : (form.get("file") as File | null);
  if (!spaceId || !title) return fail("VALIDATION_ERROR", "spaceId and title required", 400);
  if (!file) return fail("VALIDATION_ERROR", "file required", 400);
  const uploadSchema = z.object({
    spaceId: z.string().uuid(),
    title: z.string().min(1).max(255),
    category: z.string().min(1).max(100).default("Other"),
  });
  const parsed = uploadSchema.safeParse({ spaceId, title, category });
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid upload fields", 400);

  const classId = await spaceClassId(spaceId);
  if (!classId) return fail("NOT_FOUND", "Space not found", 404);
  const perm = await resolveResourcePermissions(auth, { classId, spaceId, operation: "upload" });
  if (perm.grantedBy === "none") return fail("FORBIDDEN", "Missing upload permission", 403);

  // Multipart upload: write each file to the resource store inside one
  // transaction per file. A failed file rolls back its own insert.
  const results: ResourceRow[] = [];
  try {
    const toWrite = files.length > 0 ? files : [file];
    for (const f of toWrite) {
      const buffer = Buffer.from(await f.arrayBuffer());
      const originalName = f.name || "upload";
      const sha = require("crypto").createHash("sha256").update(buffer).digest("hex");

      const dup = await checkDuplicates({ spaceId, originalName }, sha);
      if (dup.contentDuplicate) {
        return fail("CONTENT_DUPLICATE", "Identical content already exists", 409, { existing: dup.existing });
      }

      const row = await createResource({
        spaceId,
        unitId,
        topicId,
        category,
        title: toWrite.length > 1 ? `${title} (${results.length + 1})` : title,
        description,
        originalName,
        buffer,
        mimeType: f.type,
        uploadedBy: auth.userId,
      });
      results.push(row);
    }
    return ok({ resources: results, warning: undefined }, 201);
  } catch (e: any) {
    if (e?.code === "CONTENT_DUPLICATE") return fail("CONTENT_DUPLICATE", "Identical content already exists", 409, { existing: e.existing });
    return fail("INTERNAL_ERROR", "Upload failed", 500);
  }
}, { route: "/api/resources/items", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student", "cr"], rateLimit: { keyPrefix: "resource-items-post", maxRequests: 20, windowMs: 60_000 } });

export const PATCH = withApiChain(async (req: NextRequest, { auth }) => {
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid body", 400);
  const { id, title, description, category, unitId, topicId } = parsed.data;
  const res = await querySpaceByResource(id);
  const classId = res?.classId ?? null;
  const spaceId = res?.spaceId ?? null;
  if (!spaceId || !classId) return fail("NOT_FOUND", "Resource not found", 404);
  const op: ResourceOperation = unitId !== undefined || topicId !== undefined ? "move" : "edit_metadata";
  const perm = await resolveResourcePermissions(auth, { classId, spaceId, operation: op });
  if (perm.grantedBy === "none") return fail("FORBIDDEN", `Missing ${op} permission`, 403);
  const row = await updateResource(id, {
    title, description, category, unitId, topicId,
  }, auth.userId);
  if (!row) return fail("NOT_FOUND", "Resource not found", 404);
  return ok(row);
}, { route: "/api/resources/items", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student", "cr"], rateLimit: { keyPrefix: "resource-items-patch", maxRequests: 30, windowMs: 60_000 } });

export const DELETE = withApiChain(async (req: NextRequest, { auth }) => {
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const parsed = DeleteSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION_ERROR", "id required", 400);
  const info = await querySpaceByResource(parsed.data.id);
  if (!info?.spaceId || !info?.classId) return fail("NOT_FOUND", "Resource not found", 404);
  const perm = await resolveResourcePermissions(auth, { classId: info.classId, spaceId: info.spaceId, operation: "delete" });
  if (perm.grantedBy === "none") return fail("FORBIDDEN", "Missing delete permission", 403);
  const res = await deleteResourcePermanent(parsed.data.id, auth.userId);
  if (!res.deleted) return fail("NOT_FOUND", "Resource not found", 404);
  return ok(res);
}, { route: "/api/resources/items", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student", "cr"], rateLimit: { keyPrefix: "resource-items-delete", maxRequests: 20, windowMs: 60_000 } });

async function querySpaceByResource(resourceId: string): Promise<{ spaceId: string; classId: string } | null> {
  const { query } = await import("@/lib/postgres");
  const { rows } = await query<{ space_id: string; class_id: string }>(
    `SELECT ri.space_id, rs.class_id FROM public.resource_items ri JOIN public.resource_spaces rs ON rs.id = ri.space_id WHERE ri.id = $1::uuid AND ri.is_active = TRUE`,
    [resourceId],
  );
  if (!rows.length) return null;
  return { spaceId: rows[0].space_id, classId: rows[0].class_id };
}
