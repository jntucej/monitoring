// src/app/api/faculty/ai/intake/route.ts
// POST /api/faculty/ai/intake — faculty supplies attendance statuses or marks
// scores for a prepared mission. The intake data is merged into a NEW
// immutable change-set version; the previous version stays confirmed-but-
// superseded and the mission returns to AWAITING_CONFIRMATION so the faculty
// must re-confirm against the new hash.
//
// Body (attendance): { mission_id, kind: "attendance", entries: [{personId, status}] }
// Body (marks):      { mission_id, kind: "marks", scores: [{studentId, score}] }

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { getFacultyMission } from "@/lib/faculty/mission";
import { getLatestChangeSet } from "@/lib/faculty/changeset";
import {
  mergeAttendanceStatuses,
  mergeMarkScores,
  type IntakeAttendanceEntry,
  type IntakeMarkEntry,
} from "@/lib/faculty/intake";
import type { AuthContext } from "@/lib/authContext";

interface IntakeBody {
  mission_id?: string;
  kind?: "attendance" | "marks";
  entries?: IntakeAttendanceEntry[];
  scores?: IntakeMarkEntry[];
}

async function handlePost(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;

  let body: IntakeBody | null;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  if (!body?.mission_id || typeof body.mission_id !== "string") {
    return fail("VALIDATION_ERROR", "mission_id is required", 400);
  }
  if (body.kind !== "attendance" && body.kind !== "marks") {
    return fail("VALIDATION_ERROR", "kind must be 'attendance' or 'marks'", 400);
  }

  const mission = await getFacultyMission({ missionId: body.mission_id, auth });
  if (!mission) {
    return fail("NOT_FOUND", "Mission not found", 404);
  }
  if (!["VALIDATING", "NEEDS_CORRECTION", "AWAITING_CONFIRMATION"].includes(mission.status)) {
    return fail(
      "MISSION_NOT_INTAKABLE",
      `Mission is ${mission.status}; intake is only allowed before execution`,
      409,
    );
  }

  const latest = await getLatestChangeSet({ missionId: mission.id });
  if (!latest) {
    return fail("NO_CHANGE_SET", "Mission has no prepared change-set", 409);
  }

  // Pull the prepared draft from the latest change-set (the authoritative
  // stored proposal), not from mission.extracted_data which may be stale.
  const draft = latest.changes as Record<string, unknown>;

  if (body.kind === "attendance") {
    return intakeAttendance(auth, mission.id, draft, body.entries ?? []);
  }
  return intakeMarks(auth, mission.id, draft, body.scores ?? []);
}

async function intakeAttendance(
  auth: AuthContext,
  missionId: string,
  draft: Record<string, unknown>,
  entries: IntakeAttendanceEntry[],
) {
  const sessions = Array.isArray(draft.sessions)
    ? (draft.sessions as Array<Record<string, unknown>>)
    : [];
  if (sessions.length === 0) {
    return fail("NO_SESSIONS", "Change-set has no sessions to intake into", 400);
  }

  // Resolve the enrolled roster per class in one pass, then merge in memory.
  const classIds = sessions
    .map((s) => (typeof s.class_id === "string" ? s.class_id : typeof s.classId === "string" ? s.classId : null))
    .filter((id): id is string => typeof id === "string");

  const { rows: rosterRows } = await query<{ class_id: string; user_id: string }>(
    `SELECT c.id::text AS class_id, u.id::text AS user_id
       FROM public.classes c
       JOIN public.student_details sd
         ON sd.department = c.department_id
        AND sd.year = c.year
        AND coalesce(NULLIF(trim(sd.section), ''), 'A') = c.section
       JOIN public.users u
         ON u.id = sd.user_id AND u.role = 'student' AND u.deleted_at IS NULL
      WHERE c.id = ANY($1::uuid[])`,
    [classIds],
  );

  const rosterByClassId = new Map<string, Set<string>>();
  for (const row of rosterRows) {
    if (!rosterByClassId.has(row.class_id)) rosterByClassId.set(row.class_id, new Set());
    rosterByClassId.get(row.class_id)!.add(row.user_id);
  }

  const merged = mergeAttendanceStatuses(sessions, entries, rosterByClassId);
  if (!merged.ok) {
    return fail("INTAKE_REJECTED", merged.reason, 400);
  }

  return commitIntake(auth, missionId, { ...draft, sessions: merged.changes });
}

async function intakeMarks(
  auth: AuthContext,
  missionId: string,
  draft: Record<string, unknown>,
  scores: IntakeMarkEntry[],
) {
  const subjects = Array.isArray(draft.subjects)
    ? (draft.subjects as Array<Record<string, unknown>>)
    : [];
  if (subjects.length === 0) {
    return fail("NO_SUBJECTS", "Change-set has no subjects to intake into", 400);
  }

  // Resolve max_marks per (class, subject) so scores are bounded by the
  // institution's configured maximum, not an invented default.
  const subjectKeys = subjects
    .map((s) => {
      const classId = typeof s.classId === "string" ? s.classId : null;
      const subjectCode = typeof s.subjectCode === "string" ? s.subjectCode : null;
      return classId && subjectCode ? `${classId}:${subjectCode}` : null;
    })
    .filter((k): k is string => typeof k === "string");

  const { rows: maxRows } = await query<{ class_id: string; subject_code: string; max_marks: string }>(
    `SELECT DISTINCT ON (class_id, subject_code)
            class_id::text AS class_id,
            subject_code,
            max_marks::text
       FROM public.marks
      WHERE (class_id::text || ':' || subject_code) = ANY($1::text[])
      ORDER BY class_id, subject_code, max_marks DESC`,
    [subjectKeys],
  );

  const maxScoreBySubject = new Map<string, number>();
  for (const row of maxRows) {
    maxScoreBySubject.set(`${row.class_id}:${row.subject_code}`, Number(row.max_marks));
  }

  const merged = mergeMarkScores(subjects, scores, maxScoreBySubject);
  if (!merged.ok) {
    if (merged.reason.startsWith("SCORE_OUT_OF_RANGE")) {
      return fail("INTAKE_REJECTED", merged.reason, 400);
    }
    return fail("INTAKE_REJECTED", merged.reason, 400);
  }

  return commitIntake(auth, missionId, { ...draft, subjects: merged.changes });
}

/** Create a new change-set version and move the mission back to
 * AWAITING_CONFIRMATION. The old version stays in the table (confirmed or
 * not) for the audit trail; only the newest version is confirmable. */
async function commitIntake(
  auth: AuthContext,
  missionId: string,
  changes: Record<string, unknown>,
) {
  const result = await withTransaction(async (client) => {
    const missionRes = await client.query<{ id: string; status: string }>(
      `SELECT id::text, status FROM public.faculty_missions
        WHERE id = $1::uuid AND faculty_id = $2::uuid
        FOR UPDATE`,
      [missionId, auth.userId],
    );
    const mission = missionRes.rows[0];
    if (!mission) throw new Error("MISSION_NOT_FOUND");

    const versionRes = await client.query<{ max_version: number }>(
      `SELECT COALESCE(MAX(version), 0)::int AS max_version
         FROM public.faculty_change_sets
        WHERE mission_id = $1::uuid`,
      [missionId],
    );
    const version = (versionRes.rows[0]?.max_version ?? 0) + 1;

    const changeSetRes = await client.query<{ id: string; change_hash: string }>(
      `INSERT INTO public.faculty_change_sets
         (mission_id, version, change_hash, changes, prior_version_id, confirmed)
       VALUES ($1::uuid, $2, $3, $4::jsonb, $5::uuid, FALSE)
       ON CONFLICT (mission_id, version) DO NOTHING
       RETURNING id::text, change_hash`,
      [missionId, version, computeHash(changes), JSON.stringify(changes),
       (await client.query<{ id: string }>(
         `SELECT id::text FROM public.faculty_change_sets
          WHERE mission_id = $1::uuid ORDER BY version DESC LIMIT 1`,
         [missionId],
       )).rows[0]?.id ?? null],
    );
    const row = changeSetRes.rows[0];
    if (!row) throw new Error(`CHANGE_SET_VERSION_CONFLICT: ${missionId} v${version}`);

    await client.query(
      `UPDATE public.faculty_missions
          SET change_set_id = $2::uuid,
              extracted_data = $3::jsonb,
              proposed_changes = $3::jsonb,
              status = 'AWAITING_CONFIRMATION',
              updated_at = NOW()
        WHERE id = $1::uuid`,
      [missionId, row.id, JSON.stringify(changes)],
    );

    return { changeSetId: row.id, version, changeHash: row.change_hash };
  }, { currentUserId: auth.userId, currentRole: auth.role });

  return ok({
    missionId,
    changeSetId: result.changeSetId,
    changeSetVersion: result.version,
    changeHash: result.changeHash,
    message: "Intake merged. Re-confirm the new change-set version to execute.",
  });
}

// Local hash helper to avoid importing the full changeset module just for the
// hash function in the transaction (keeps the import graph small).
import { createHash } from "crypto";
function computeHash(changes: Record<string, unknown>): string {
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
  return createHash("sha256").update(JSON.stringify(canonicalize(changes))).digest("hex");
}

export const POST = withApiChain(handlePost, {
  route: "/api/faculty/ai/intake",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_intake", maxRequests: 30 },
});