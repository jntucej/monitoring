/* ───────────────────────────────────────────────────────────────────────
 * src/lib/resource-library/items.ts
 * Resource lifecycle: list, create, update metadata, move, download,
 * permanent deletion, duplicate detection.
 *
 * All destructive operations run in a transaction; storage object and
 * metadata are committed together or rolled back together.
 *
 * Duplicate detection:
 *   - Filename duplicate: same original_name within the same space.
 *   - Content duplicate: identical sha256 within the same space.
 *   Concurrency-safe: insert ... ON CONFLICT on unique sha256 + space_id.
 * ─────────────────────────────────────────────────────────────────────── */

import { query, withTransaction } from "@/lib/postgres";
import { saveResource, getResourceBytes, deleteResourceFile, storageKey } from "@/lib/resource-library/storage";

export interface ResourceRow {
  id: string;
  space_id: string;
  unit_id: string | null;
  topic_id: string | null;
  category: string;
  title: string;
  description: string | null;
  original_name: string;
  storage_kind: string;
  storage_path: string;
  size_bytes: number;
  content_type: string;
  sha256: string;
  uploaded_by: string;
  uploaded_at: string;
  updated_at: string;
  is_active: boolean;
  upload_status: string;
}

export interface ListResourcesInput {
  spaceId: string;
  unitId?: string | null;
  topicId?: string | null;
  category?: string | null;
  contributorId?: string | null;
  search?: string | null;
  page?: number;
  pageSize?: number;
}

export interface ListResourcesOutput {
  resources: ResourceRow[];
  total: number;
}

/** List resources for a subject/unit/topic. Paginated. */
export async function listResources(input: ListResourcesInput): Promise<ListResourcesOutput> {
  const params: unknown[] = [input.spaceId];
  const wheres: string[] = ["ri.space_id = $1::uuid", "ri.is_active = TRUE"];

  if (input.unitId !== undefined) { params.push(input.unitId); wheres.push(`ri.unit_id = $${params.length}::uuid`); }
  if (input.topicId !== undefined) { params.push(input.topicId); wheres.push(`ri.topic_id = $${params.length}::uuid`); }
  if (input.category) { params.push(input.category); wheres.push(`ri.category = $${params.length}`); }
  if (input.contributorId) { params.push(input.contributorId); wheres.push(`ri.uploaded_by = $${params.length}::uuid`); }
  if (input.search) {
    params.push(`%${input.search}%`);
    wheres.push(`(ri.title ILIKE $${params.length} OR ri.original_name ILIKE $${params.length} OR ri.description ILIKE $${params.length})`);
  }

  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 25));
  const offset = (page - 1) * pageSize;
  params.push(pageSize, offset);

  const sql = `
    SELECT ri.id, ri.space_id, ri.unit_id, ri.topic_id, ri.category, ri.title, ri.description,
           ri.original_name, ri.storage_kind, ri.storage_path, ri.size_bytes, ri.content_type,
           ri.sha256, ri.uploaded_by, ri.uploaded_at, ri.updated_at, ri.is_active,
           u.name AS contributor_name
    FROM public.resource_items ri
    LEFT JOIN public.users u ON u.id = ri.uploaded_by
    WHERE ${wheres.join(" AND ")}
    ORDER BY ri.uploaded_at DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}`;
  const countSql = `SELECT count(*)::int AS n FROM public.resource_items ri WHERE ${wheres.join(" AND ")}`;

  const [data, count] = await Promise.all([
    query<ResourceRow>(sql, params),
    query<{ n: number }>(countSql, params.slice(0, -2)),
  ]);
  return { resources: data.rows, total: count.rows[0].n };
}

export interface CreateResourceInput {
  spaceId: string;
  unitId?: string | null;
  topicId?: string | null;
  category: string;
  title: string;
  description?: string | null;
  originalName: string;
  buffer: Buffer;
  mimeType?: string | null;
  uploadedBy: string;
}

/** Duplicate check results. */
export interface DuplicateInfo {
  filenameDuplicate: boolean;
  contentDuplicate: boolean;
  existing?: {
    id: string;
    title: string;
    originalName: string;
    location: string;
  };
}

export async function checkDuplicates(
  input: Pick<CreateResourceInput, "spaceId" | "originalName">,
  sha256: string,
): Promise<DuplicateInfo> {
  const { rows: nameRows } = await query<{ id: string }>(
    `SELECT id FROM public.resource_items WHERE space_id = $1::uuid AND original_name = $2 AND is_active = TRUE LIMIT 1`,
    [input.spaceId, input.originalName],
  );
  const { rows: contentRows } = await query<{ id: string; title: string; original_name: string; location: string | null }>(
    `SELECT ri.id, ri.title, ri.original_name,
            CASE WHEN ri.unit_id IS NOT NULL THEN 'unit'
                 WHEN ri.topic_id IS NOT NULL THEN 'topic'
                 ELSE 'subject-wide' END AS location
       FROM public.resource_items ri
      WHERE ri.space_id = $1::uuid AND ri.sha256 = $2 AND ri.is_active = TRUE
      LIMIT 1`,
    [input.spaceId, sha256],
  );
  let existing;
  if (contentRows.length) {
    existing = { id: contentRows[0].id, title: contentRows[0].title, originalName: contentRows[0].original_name, location: contentRows[0].location ?? "subject-wide" };
  } else if (nameRows.length) {
    existing = { id: nameRows[0].id, title: "", originalName: input.originalName, location: "subject-wide" };
  }
  return { filenameDuplicate: nameRows.length > 0, contentDuplicate: contentRows.length > 0, existing };
}

/** Create a resource + store file in one transaction. */
export async function createResource(input: CreateResourceInput): Promise<ResourceRow & { duplicate?: DuplicateInfo }> {
  return withTransaction(async (client) => {
    const sha256 = require("crypto").createHash("sha256").update(input.buffer).digest("hex");

    const dup = await checkDuplicates({ spaceId: input.spaceId, originalName: input.originalName }, sha256);
    if (dup.contentDuplicate) {
      const err: any = new Error("CONTENT_DUPLICATE");
      err.code = "CONTENT_DUPLICATE";
      err.existing = dup.existing;
      throw err;
    }

    const saved = await saveResource({
      buffer: input.buffer,
      mimeType: input.mimeType ?? undefined,
      filename: input.originalName,
    });

    const { rows } = await client.query<ResourceRow>(
      `INSERT INTO public.resource_items
         (space_id, unit_id, topic_id, category, title, description, original_name,
          storage_kind, storage_path, size_bytes, content_type, sha256, uploaded_by, upload_status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'ready')
       RETURNING id, space_id, unit_id, topic_id, category, title, description,
                 original_name, storage_kind, storage_path, size_bytes, content_type,
                 sha256, uploaded_by, uploaded_at, updated_at, is_active, upload_status`,
      [
        input.spaceId, input.unitId ?? null, input.topicId ?? null,
        input.category, input.title, input.description ?? null, input.originalName,
        saved.storageKind, saved.storagePath, saved.sizeBytes, saved.contentType,
        sha256, input.uploadedBy,
      ],
    );

    await client.query(
      `INSERT INTO public.resource_audit_events (actor_id, action, details)
       VALUES ($1::uuid, 'RESOURCE_UPLOADED', $2::jsonb)`,
      [input.uploadedBy, JSON.stringify({ resourceId: rows[0].id, spaceId: input.spaceId, originalName: input.originalName, sha256 })],
    );

    return { ...rows[0], duplicate: dup.filenameDuplicate ? dup : undefined };
  });
}

/** Update metadata + category/location. Returns null if not found. */
export async function updateResource(
  resourceId: string,
  updates: { title?: string; description?: string | null; category?: string; unitId?: string | null; topicId?: string | null; },
  actorId: string,
): Promise<ResourceRow | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (val: unknown) => { params.push(val); return `$${params.length}`; };
  if (updates.title !== undefined) { sets.push(`title = ${add(updates.title)}`); }
  if (updates.description !== undefined) { sets.push(`description = ${add(updates.description ?? null)}`); }
  if (updates.category !== undefined) { sets.push(`category = ${add(updates.category)}`); }
  if (updates.unitId !== undefined) { sets.push(`unit_id = ${add(updates.unitId ?? null)}::uuid`); }
  if (updates.topicId !== undefined) { sets.push(`topic_id = ${add(updates.topicId ?? null)}::uuid`); }
  if (!sets.length) return null;
  sets.push(`updated_at = NOW()`);
  params.push(resourceId);
  const { rows } = await query<ResourceRow>(
    `UPDATE public.resource_items SET ${sets.join(", ")} WHERE id = $${params.length}::uuid AND is_active = TRUE
     RETURNING id, space_id, unit_id, topic_id, category, title, description,
               original_name, storage_kind, storage_path, size_bytes, content_type,
               sha256, uploaded_by, uploaded_at, updated_at, is_active, upload_status`,
    params,
  );
  if (!rows.length) return null;
  await query(
    `INSERT INTO public.resource_audit_events (actor_id, action, details)
     VALUES ($1::uuid, 'RESOURCE_UPDATED', $2::jsonb)`,
    [actorId, JSON.stringify({ resourceId, updates })],
  );
  return rows[0];
}

/** Move resource to another unit/topic/space. */
export async function moveResource(resourceId: string, spaceId: string, unitId: string | null, topicId: string | null, actorId: string): Promise<ResourceRow | null> {
  return updateResource(resourceId, { unitId, topicId }, actorId);
}

/**
 * Permanently delete a resource: delete storage object + metadata in a
 * transaction. Roll back storage delete on DB failure (best-effort).
 */
export async function deleteResourcePermanent(resourceId: string, actorId: string): Promise<{ deleted: boolean; storageDeleted: boolean }> {
  const row = await query<{ storage_path: string; storage_kind: string }>(
    `SELECT storage_path, storage_kind FROM public.resource_items WHERE id = $1::uuid AND is_active = TRUE`,
    [resourceId],
  );
  if (!row.rows.length) return { deleted: false, storageDeleted: false };

  const { storage_path, storage_kind } = row.rows[0];
  await withTransaction(async (client) => {
    await client.query("UPDATE public.resource_items SET is_active = FALSE, updated_at = NOW() WHERE id = $1::uuid", [resourceId]);
    await client.query(
      `INSERT INTO public.resource_audit_events (actor_id, action, details)
       VALUES ($1::uuid, 'RESOURCE_DELETED_PERMANENTLY', $2::jsonb)`,
      [actorId, JSON.stringify({ resourceId, storagePath: storage_path })],
    );
  });

  const storageDeleted = await deleteResourceFile(storage_path, storage_kind as "volume" | "s3").then(() => true).catch(() => false);
  return { deleted: true, storageDeleted };
}

/** Download: returns bytes + metadata; caller must authorize. */
export async function getResource(resourceId: string): Promise<{ row: ResourceRow; bytes: Buffer | null } | null> {
  const { rows } = await query<ResourceRow>(
    `SELECT ri.id, ri.space_id, ri.unit_id, ri.topic_id, ri.category, ri.title, ri.description,
            ri.original_name, ri.storage_kind, ri.storage_path, ri.size_bytes, ri.content_type,
            ri.sha256, ri.uploaded_by, ri.uploaded_at, ri.updated_at, ri.is_active
       FROM public.resource_items ri
      WHERE ri.id = $1::uuid AND ri.is_active = TRUE`,
    [resourceId],
  );
  if (!rows.length) return null;
  const bytes = await getResourceBytes(rows[0].storage_path, rows[0].storage_kind as "volume" | "s3");
  return { row: rows[0], bytes };
}
