// src/lib/faculty/changeset.ts
// Change-set versioning for faculty missions.
// Each change-set is bound to a mission with an immutable hash. Faculty
// confirmation binds to a specific version+hash. Any modification to an
// approved change-set invalidates the previous authorization (new version,
// new hash, re-confirmation required).

import { query } from "@/lib/postgres";
import { createHash } from "crypto";
import type {
  FacultyChangeSet,
  ConfirmationPayload,
} from "./types";

/** Raw snake_case row shape returned by the faculty_change_sets columns. */
interface ChangeSetRow {
  id: string;
  mission_id: string;
  version: number;
  change_hash: string;
  changes: unknown;
  prior_version_id: string | null;
  confirmed: boolean;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
}

/** Compute a deterministic hash of a change-set's content.
 * Object keys are sorted recursively so nested arrays/objects hash the same
 * regardless of the order in which they were serialized. */
export function computeChangeSetHash(changes: Record<string, unknown>): string {
  const canonicalize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonicalize);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, entry]) => [key, canonicalize(entry)]),
      );
    }
    return value;
  };

  const canonical = JSON.stringify(canonicalize(changes));
  return createHash('sha256').update(canonical).digest('hex');
}

/** Create the initial version of a change-set for a mission. */
export async function createChangeSet({
  missionId,
  changes,
  priorVersionId,
}: {
  missionId: string;
  changes: Record<string, unknown>;
  priorVersionId: string | null;
}): Promise<FacultyChangeSet> {
  const changeHash = computeChangeSetHash(changes);

  // Determine next version number
  const versionRes = await query<{ max_version: number }>(
    `SELECT COALESCE(MAX(version), 0) AS max_version
       FROM public.faculty_change_sets
      WHERE mission_id = $1::uuid`,
    [missionId],
  );
  const version = (versionRes.rows[0]?.max_version ?? 0) + 1;

  const { rows } = await query<ChangeSetRow>(
    `INSERT INTO public.faculty_change_sets
       (mission_id, version, change_hash, changes, prior_version_id, confirmed)
     VALUES ($1::uuid, $2, $3, $4::jsonb, $5::uuid, FALSE)
     ON CONFLICT (mission_id, version) DO NOTHING
     RETURNING id, mission_id, version, change_hash, changes,
               prior_version_id::text, confirmed, confirmed_by::text,
               confirmed_at, created_at`,
    [missionId, version, changeHash, JSON.stringify(changes), priorVersionId ?? null],
  );

  return mapChangeSetRow(rows[0]);
}

/** Create a new version of an existing change-set (invalidates prior confirmation). */
export async function createChangeSetRevision({
  missionId,
  priorVersionId,
  changes,
}: {
  missionId: string;
  priorVersionId: string;
  changes: Record<string, unknown>;
}): Promise<FacultyChangeSet> {
  // Mark the prior version as superseded (it stays confirmed but is no longer
  // the active version). The new version requires fresh confirmation.
  const changeHash = computeChangeSetHash(changes);

  const versionRes = await query<{ max_version: number }>(
    `SELECT COALESCE(MAX(version), 0) AS max_version
       FROM public.faculty_change_sets
      WHERE mission_id = $1::uuid`,
    [missionId],
  );
  const version = (versionRes.rows[0]?.max_version ?? 0) + 1;

  const { rows } = await query<ChangeSetRow>(
    `INSERT INTO public.faculty_change_sets
       (mission_id, version, change_hash, changes, prior_version_id, confirmed)
     VALUES ($1::uuid, $2, $3, $4::jsonb, $5::uuid, FALSE)
     ON CONFLICT (mission_id, version) DO NOTHING
     RETURNING id, mission_id, version, change_hash, changes,
               prior_version_id::text, confirmed, confirmed_by::text,
               confirmed_at, created_at`,
    [missionId, version, changeHash, JSON.stringify(changes), priorVersionId],
  );

  return mapChangeSetRow(rows[0]);
}

/** Get the latest (unconfirmed or confirmed) change-set for a mission. */
export async function getLatestChangeSet({
  missionId,
}: {
  missionId: string;
}): Promise<FacultyChangeSet | null> {
  const { rows } = await query<ChangeSetRow>(
    `SELECT id, mission_id, version, change_hash, changes,
            prior_version_id::text, confirmed, confirmed_by::text,
            confirmed_at, created_at
       FROM public.faculty_change_sets
      WHERE mission_id = $1::uuid
      ORDER BY version DESC
      LIMIT 1`,
    [missionId],
  );
  if (rows.length === 0) return null;
  return mapChangeSetRow(rows[0]);
}

/** Get a specific change-set version.
 *
 * NOTE: unscoped — for internal callers (confirm/execute flows) that already
 * established ownership upstream. External/agent callers MUST use
 * {@link getChangeSetForOwner} instead, or they can read any faculty's
 * change-set by guessing its UUID (IDOR). */
export async function getChangeSetById({
  changeSetId,
}: {
  changeSetId: string;
}): Promise<FacultyChangeSet | null> {
  const { rows } = await query<ChangeSetRow>(
    `SELECT id, mission_id, version, change_hash, changes,
            prior_version_id::text, confirmed, confirmed_by::text,
            confirmed_at, created_at
       FROM public.faculty_change_sets
      WHERE id = $1::uuid`,
    [changeSetId],
  );
  if (rows.length === 0) return null;
  return mapChangeSetRow(rows[0]);
}

/** Get a change-set version ONLY if it belongs to a mission owned by
 *  {@link ownerId} (the faculty member). Returns null otherwise — a
 *  non-owner and a missing change-set are indistinguishable, so the route
 *  cannot be used to enumerate another faculty member's change-sets.
 *
 *  Ownership chain: faculty_change_sets.mission_id → faculty_missions.id,
 *  faculty_missions.faculty_id = ownerId. */
export async function getChangeSetForOwner({
  changeSetId,
  ownerId,
}: {
  changeSetId: string;
  ownerId: string;
}): Promise<FacultyChangeSet | null> {
  const { rows } = await query<ChangeSetRow>(
    `SELECT cs.id, cs.mission_id, cs.version, cs.change_hash, cs.changes,
            cs.prior_version_id::text, cs.confirmed, cs.confirmed_by::text,
            cs.confirmed_at, cs.created_at
       FROM public.faculty_change_sets cs
       JOIN public.faculty_missions m ON m.id = cs.mission_id
      WHERE cs.id = $1::uuid
        AND m.faculty_id = $2::uuid`,
    [changeSetId, ownerId],
  );
  if (rows.length === 0) return null;
  return mapChangeSetRow(rows[0]);
}

/** Confirm a change-set. Binds faculty identity to version+hash.
 * Returns false if the change-set hash doesn't match (stale change-set). */
export async function confirmChangeSet({
  changeSetId,
  expectedHash,
  facultyId,
  facultyName,
  ipAddress,
  userAgent,
}: {
  changeSetId: string;
  expectedHash: string;
  facultyId: string;
  facultyName: string | null;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ ok: boolean; changeSet?: FacultyChangeSet; reason?: string }> {
  const cs = await getChangeSetById({ changeSetId });
  if (!cs) {
    return { ok: false, reason: 'CHANGE_SET_NOT_FOUND' };
  }

  if (cs.confirmed) {
    return { ok: false, reason: 'ALREADY_CONFIRMED', changeSet: cs };
  }

  // Hash must match exactly — confirms the faculty is authorizing this exact
  // version of the change-set, not a later modification.
  if (cs.changeHash !== expectedHash) {
    return { ok: false, reason: 'STALE_CHANGE_SET', changeSet: cs };
  }

  const confirmedAt = new Date().toISOString();

  // The confirmed = FALSE guard is the arbiter under concurrency: if two
  // confirms race past the check above, only one UPDATE matches a row. Trust
  // its rowCount rather than reporting success for both.
  const { rowCount } = await query(
    `UPDATE public.faculty_change_sets
       SET confirmed = TRUE,
           confirmed_by = $2::uuid,
           confirmed_at = $3
     WHERE id = $1::uuid AND confirmed = FALSE`,
    [changeSetId, facultyId, confirmedAt],
  );

  if (!rowCount) {
    return { ok: false, reason: 'ALREADY_CONFIRMED', changeSet: cs };
  }

  return {
    ok: true,
    changeSet: {
      ...cs,
      confirmed: true,
      confirmedBy: facultyId,
      confirmedAt,
    },
  };
}

/** Build a confirmation payload for audit binding. */
export function buildConfirmationPayload({
  missionId,
  changeSetId,
  changeSetVersion,
  changeHash,
  facultyId,
  facultyName,
  ipAddress,
  userAgent,
}: {
  missionId: string;
  changeSetId: string;
  changeSetVersion: number;
  changeHash: string;
  facultyId: string;
  facultyName: string | null;
  ipAddress?: string;
  userAgent?: string;
}): ConfirmationPayload {
  return {
    missionId,
    changeSetId,
    changeSetVersion,
    changeHash,
    facultyId,
    facultyName,
    confirmedAt: new Date().toISOString(),
    ipAddress,
    userAgent,
  };
}

/** Check whether a change-set version is stale (a newer confirmed version exists). */
export async function isChangeSetStale({
  changeSetId,
}: {
  changeSetId: string;
}): Promise<boolean> {
  const cs = await getChangeSetById({ changeSetId });
  if (!cs) return true;
  if (cs.confirmed) {
    // A confirmed change-set can still be superseded by a newer version.
    const latest = await getLatestChangeSet({ missionId: cs.missionId });
    return Boolean(latest && latest.id !== cs.id && latest.confirmed);
  }
  return false;
}

function mapChangeSetRow(
  row: ChangeSetRow,
): FacultyChangeSet {
  return {
    id: row.id,
    missionId: row.mission_id,
    version: row.version,
    changeHash: row.change_hash,
    changes: row.changes as Record<string, unknown>,
    priorVersionId: row.prior_version_id ?? null,
    confirmed: row.confirmed,
    confirmedBy: row.confirmed_by ?? null,
    confirmedAt: row.confirmed_at ?? null,
    createdAt: row.created_at,
  };
}
