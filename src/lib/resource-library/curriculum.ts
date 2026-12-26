/* ───────────────────────────────────────────────────────────────────────
 * src/lib/resource-library/curriculum.ts
 * Units and topics management within a resource space.
 * Idempotent, ordering-preserving, never deletes resources on topic/unit
 * removal (units/topics set NULL on resource items instead).
 * ─────────────────────────────────────────────────────────────────────── */

import { query } from "@/lib/postgres";

export interface UnitRow {
  id: string;
  space_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TopicRow {
  id: string;
  space_id: string;
  unit_id: string | null;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateUnitInput { spaceId: string; name: string; sortOrder?: number; createdBy?: string; }
export interface UpdateUnitInput { name?: string; sortOrder?: number; isActive?: boolean; }
export interface CreateTopicInput { spaceId: string; unitId?: string; name: string; sortOrder?: number; createdBy?: string; }
export interface UpdateTopicInput { name?: string; unitId?: string | null; sortOrder?: number; isActive?: boolean; }

export async function listUnits(spaceId: string): Promise<UnitRow[]> {
  const { rows } = await query<UnitRow>(
    `SELECT id, space_id, name, sort_order, is_active, created_by, created_at, updated_at
       FROM public.resource_units
      WHERE space_id = $1::uuid
      ORDER BY sort_order, created_at`,
    [spaceId],
  );
  return rows;
}

export async function createUnit(input: CreateUnitInput): Promise<UnitRow> {
  const { rows } = await query<UnitRow>(
    `INSERT INTO public.resource_units (space_id, name, sort_order, created_by)
     VALUES ($1::uuid, $2, $3, $4)
     RETURNING id, space_id, name, sort_order, is_active, created_by, created_at, updated_at`,
    [input.spaceId, input.name, input.sortOrder ?? 0, input.createdBy ?? null],
  );
  return rows[0];
}

export async function updateUnit(unitId: string, input: UpdateUnitInput): Promise<UnitRow | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.name !== undefined) { sets.push(`name = $${params.push(input.name)}`); }
  if (input.sortOrder !== undefined) { sets.push(`sort_order = $${params.push(input.sortOrder)}`); }
  if (input.isActive !== undefined) { sets.push(`is_active = $${params.push(input.isActive)}`); }
  if (!sets.length) return null;
  sets.push(`updated_at = NOW()`);
  params.push(unitId);
  const { rows } = await query<UnitRow>(
    `UPDATE public.resource_units SET ${sets.join(", ")} WHERE id = $${params.length}::uuid
     RETURNING id, space_id, name, sort_order, is_active, created_by, created_at, updated_at`,
    params,
  );
  return rows[0] ?? null;
}

export async function listTopics(spaceId: string, unitId?: string): Promise<TopicRow[]> {
  const params: unknown[] = [spaceId];
  let sql = `SELECT id, space_id, unit_id, name, sort_order, is_active, created_by, created_at, updated_at
               FROM public.resource_topics
              WHERE space_id = $1::uuid`;
  if (unitId !== undefined) { params.push(unitId); sql += ` AND unit_id = $${params.length}`; }
  sql += ` ORDER BY sort_order, created_at`;
  const { rows } = await query<TopicRow>(sql, params);
  return rows;
}

export async function createTopic(input: CreateTopicInput): Promise<TopicRow> {
  const { rows } = await query<TopicRow>(
    `INSERT INTO public.resource_topics (space_id, unit_id, name, sort_order, created_by)
     VALUES ($1::uuid, $2::uuid, $3, $4, $5)
     RETURNING id, space_id, unit_id, name, sort_order, is_active, created_by, created_at, updated_at`,
    [input.spaceId, input.unitId ?? null, input.name, input.sortOrder ?? 0, input.createdBy ?? null],
  );
  return rows[0];
}

export async function updateTopic(topicId: string, input: UpdateTopicInput): Promise<TopicRow | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.name !== undefined) { sets.push(`name = $${params.push(input.name)}`); }
  if (input.unitId !== undefined) { sets.push(`unit_id = $${params.push(input.unitId ?? null)}`); }
  if (input.sortOrder !== undefined) { sets.push(`sort_order = $${params.push(input.sortOrder)}`); }
  if (input.isActive !== undefined) { sets.push(`is_active = $${params.push(input.isActive)}`); }
  if (!sets.length) return null;
  sets.push(`updated_at = NOW()`);
  params.push(topicId);
  const { rows } = await query<TopicRow>(
    `UPDATE public.resource_topics SET ${sets.join(", ")} WHERE id = $${params.length}::uuid
     RETURNING id, space_id, unit_id, name, sort_order, is_active, created_by, created_at, updated_at`,
    params,
  );
  return rows[0] ?? null;
}

export async function deleteTopic(topicId: string): Promise<void> {
  await query(`DELETE FROM public.resource_topics WHERE id = $1::uuid`, [topicId]);
}

export async function deleteUnit(unitId: string): Promise<void> {
  // Topics remain, pointing to null unit; resources remain pointing to null unit/topic.
  await query(`UPDATE public.resource_topics SET unit_id = NULL WHERE unit_id = $1::uuid`, [unitId]);
  await query(`DELETE FROM public.resource_units WHERE id = $1::uuid`, [unitId]);
}
