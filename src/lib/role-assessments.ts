/**
 * Role Assessments — per-role knowledge-verification infrastructure.
 * 
 * Tables: role_assessments (catalogue) + role_assessment_progress (per-user).
 * Mirrors onboarding_progress pattern: closed catalogue, UNIQUE(user_id, assessment_id),
 * monotonic completion, async completion API.
 * 
 * Migration: 20280102000002_role_assessments.sql
 */

import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";

export interface RoleAssessment {
  id: string;
  role_key: string;
  assessment_id: string;
  title: string;
  description: string | null;
  version: number;
  is_active: boolean;
  passing_score: number;
  time_limit_min: number | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string | null;
}

export interface RoleAssessmentProgress {
  id: string;
  user_id: string;
  assessment_id: string;
  role_key: string;
  status: "not_started" | "in_progress" | "passed" | "failed" | "expired";
  score: number | null;
  started_at: string | null;
  completed_at: string | null;
  attempt_count: number;
  last_attempt_at: string | null;
  created_at: string;
  updated_at: string | null;
}

let cachedAssessments: Map<string, RoleAssessment[]> | null = null;
let cacheTs = 0;
const CACHE_TTL_MS = 60_000;

/** Fetch active assessments for a role (cached). */
async function fetchAssessmentsForRole(roleKey: string): Promise<RoleAssessment[]> {
  const now = Date.now();
  if (cachedAssessments && cachedAssessments.has(roleKey) && now - cacheTs < CACHE_TTL_MS) {
    return cachedAssessments.get(roleKey) || [];
  }
  try {
    const { rows } = await query<RoleAssessment>(
      `SELECT * FROM public.role_assessments
         WHERE role_key = $1 AND is_active = TRUE
         ORDER BY assessment_id`,
      [roleKey],
    );
    if (!cachedAssessments) cachedAssessments = new Map();
    cachedAssessments.set(roleKey, rows);
    cacheTs = now;
    return rows;
  } catch {
    return [];
  }
}

/** Get all active assessments for a role (catalogue). */
export async function getAssessmentsForRole(roleKey: string): Promise<RoleAssessment[]> {
  return fetchAssessmentsForRole(roleKey);
}

/** Get a single assessment by (role_key, assessment_id). */
export async function getAssessment(roleKey: string, assessmentId: string): Promise<RoleAssessment | null> {
  try {
    const { rows } = await query<RoleAssessment>(
      `SELECT * FROM public.role_assessments
         WHERE role_key = $1 AND assessment_id = $2 AND is_active = TRUE
         LIMIT 1`,
      [roleKey, assessmentId],
    );
    return rows[0] || null;
  } catch {
    return null;
  }
}

/** Get a user's progress for all assessments of their role. */
export async function getUserAssessmentProgress(userId: string, roleKey: string): Promise<RoleAssessmentProgress[]> {
  try {
    const { rows } = await query<RoleAssessmentProgress>(
      `SELECT * FROM public.role_assessment_progress
         WHERE user_id = $1 AND role_key = $2
         ORDER BY assessment_id`,
      [userId, roleKey],
    );
    return rows;
  } catch {
    return [];
  }
}

/** Get a user's progress for a specific assessment. */
export async function getUserAssessmentProgressOne(
  userId: string,
  assessmentId: string,
): Promise<RoleAssessmentProgress | null> {
  try {
    const { rows } = await query<RoleAssessmentProgress>(
      `SELECT * FROM public.role_assessment_progress
         WHERE user_id = $1 AND assessment_id = $2
         LIMIT 1`,
      [userId, assessmentId],
    );
    return rows[0] || null;
  } catch {
    return null;
  }
}

/**
 * Start an assessment attempt (idempotent).
 * Creates/updates progress row with status=in_progress.
 */
export async function startAssessmentAttempt(
  userId: string,
  roleKey: string,
  assessmentId: string,
): Promise<RoleAssessmentProgress> {
  const now = new Date().toISOString();
  const { rows } = await query<RoleAssessmentProgress>(
    `INSERT INTO public.role_assessment_progress (user_id, assessment_id, role_key, status, started_at, attempt_count, last_attempt_at, created_at, updated_at)
       VALUES ($1, $2, $3, 'in_progress', $4, 1, $4, $4, $4)
       ON CONFLICT (user_id, assessment_id) DO UPDATE SET
         status = 'in_progress',
         attempt_count = role_assessment_progress.attempt_count + 1,
         last_attempt_at = EXCLUDED.last_attempt_at,
         updated_at = EXCLUDED.updated_at
       RETURNING *`,
    [userId, assessmentId, roleKey, now],
  );
  return rows[0];
}

/**
 * Complete an assessment attempt.
 * Validates score against passing_score, sets status=passed/failed.
 * Idempotent: can only complete once (status becomes passed/failed).
 * Returns the updated progress row.
 */
export async function completeAssessmentAttempt(
  userId: string,
  assessmentId: string,
  score: number,
  authUserId: string,
): Promise<{ progress: RoleAssessmentProgress; assessment: RoleAssessment } | null> {
  const { rows: progRows } = await query<RoleAssessmentProgress>(
    `SELECT * FROM public.role_assessment_progress
       WHERE user_id = $1 AND assessment_id = $2
       LIMIT 1`,
    [userId, assessmentId],
  );
  const progress = progRows[0];
  if (!progress) return null;

  // Fetch assessment for passing_score
  const assessment = await getAssessment(progress.role_key, assessmentId);
  if (!assessment) return null;

  const passed = score >= assessment.passing_score;
  const newStatus = passed ? "passed" : "failed";
  const now = new Date().toISOString();

  // Only allow completion if not already passed/failed (monotonic)
  if (progress.status === "passed" || progress.status === "failed") {
    return { progress: { ...progress, status: newStatus, score }, assessment };
  }

  const { rows } = await query<RoleAssessmentProgress>(
    `UPDATE public.role_assessment_progress
        SET status = $1,
            score = $2,
            completed_at = $3,
            updated_at = $3
      WHERE user_id = $4 AND assessment_id = $5
      RETURNING *`,
    [newStatus, score, now, userId, assessmentId],
  );

  // Audit
  await addAudit({
    action: "assessment_completed",
    userId: authUserId,
    details: {
      user_id: userId,
      assessment_id: assessmentId,
      role_key: progress.role_key,
      score,
      passed,
    },
  });

  return { progress: rows[0], assessment };
}

/** Clear cache (call after admin updates role_assessments). */
export function clearAssessmentCache(): void {
  cachedAssessments = null;
  cacheTs = 0;
}
