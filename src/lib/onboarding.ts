/**
 * Onboarding & Training Progress Tracker
 * 
 * Unified catalog: derives step definitions from RoleConfig.onboarding.steps[]
 * for all 29 roles, with a legacy fallback (ROLE_STEPS) for backward compat
 * with existing onboarding_progress rows. The VALID_ONBOARDING_STEPS set
 * is the union of both catalogues so old completed rows remain valid.
 */

import { getSupabaseServiceClient } from "./dbClient";
import { ROLE_CONFIGS } from "@/config/roles";

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  targetPath: string;
  role: string;
}

/** Legacy hardcoded catalogue (kept for backward compat with existing DB rows). */
const ROLE_STEPS: Record<string, OnboardingStep[]> = {
  operator: [
    { id: "op_scan_overview", title: "Gate Scanner Overview", description: "Learn how to use camera and manual scan modes.", targetPath: "/gate/[gateId]", role: "operator" },
    { id: "op_online_resilience", title: "Network Resilience & Health Check", description: "Understand real-time server health, retry buttons, and online status.", targetPath: "/gate/[gateId]", role: "operator" },
  ],
  admin: [
    { id: "adm_dashboard", title: "Executive Dashboard", description: "Monitor real-time campus occupancy and gate metrics.", targetPath: "/admin", role: "admin" },
    { id: "adm_schedules", title: "Gate Access Schedules", description: "Configure night curfews and holiday overrides.", targetPath: "/admin/gates/schedule", role: "admin" },
  ],
  student: [
    { id: "stu_id_card", title: "Digital ID Card", description: "View and display your digital student ID for gate access.", targetPath: "/student/id", role: "student" },
    { id: "stu_pass_req", title: "Requesting Passes", description: "Apply for outstation or local leave passes.", targetPath: "/student/passes", role: "student" },
  ],
  parent: [
    { id: "par_presence", title: "Ward Presence Status", description: "Check real-time entry and exit timestamps of your ward.", targetPath: "/guardian/child-status", role: "parent" },
  ],
};

/** Build a flat catalogue of ALL valid step IDs (legacy + derived from RoleConfig). */
const buildValidSteps = (): Set<string> => {
  const s = new Set<string>();
  for (const steps of Object.values(ROLE_STEPS)) {
    steps.forEach(step => s.add(step.id));
  }
  for (const config of Object.values(ROLE_CONFIGS)) {
    config.onboarding?.steps?.forEach(step => {
      // Use target as the stable step ID; legacy steps use explicit ids
      const stepId = step.target;
      if (stepId) s.add(stepId);
    });
  }
  return s;
};

/** Closed universe of valid step IDs — client can't mark progress outside this. */
export const VALID_ONBOARDING_STEPS = buildValidSteps();

/** In-memory progress cache (populated by markStepCompleted). */
const inMemoryProgress = new Map<string, Set<string>>();

/**
 * Resolve the step catalogue for a given role.
 * 1. If RoleConfig has onboarding.steps[], derive from there.
 * 2. Else fall back to ROLE_STEPS (legacy hardcoded for 4 roles).
 * 3. Else return empty (no onboarding for this role).
 */
function resolveStepsForRole(role: string): OnboardingStep[] {
  // 1. Data-driven: RoleConfig.onboarding.steps[]
  const config = ROLE_CONFIGS[role as keyof typeof ROLE_CONFIGS];
  if (config?.onboarding?.steps?.length) {
    return config.onboarding.steps.map((step, idx) => ({
      id: step.target || `${role}_step_${idx + 1}`,
      title: step.title,
      description: step.body,
      targetPath: step.target ? `/${role}/${step.target}` : `/${role}`,
      role,
    }));
  }
  // 2. Legacy hardcoded
  if (ROLE_STEPS[role]) {
    return ROLE_STEPS[role];
  }
  // 3. No onboarding defined
  return [];
}

/**
 * F4: throw if step is not in the closed VALID_ONBOARDING_STEPS catalogue.
 * Called by /api/onboarding/complete before DB write.
 */
export function assertValidStep(step: string): void {
  if (!VALID_ONBOARDING_STEPS.has(step)) {
    throw new Error(`Invalid onboarding step: ${step}`);
  }
}

/**
 * Get the next recommended onboarding step for a user.
 * Returns the first step in their role's catalogue they haven't completed,
 * or null if all steps are complete / role has no onboarding.
 */
export async function getNextRecommendedStep(
  userId: string,
  role: string,
): Promise<OnboardingStep | null> {
  const steps = resolveStepsForRole(role);
  if (steps.length === 0) return null;

  const completed = await getUserCompletedSteps(userId);
  const completedSet = new Set(completed);

  for (const step of steps) {
    if (!completedSet.has(step.id)) {
      return step;
    }
  }
  return null;
}

/**
 * Get all completed onboarding step IDs for a user.
 * Queries public.onboarding_progress (UNIQUE user_id, step).
 */
export async function getUserCompletedSteps(userId: string): Promise<string[]> {
  const svc = getSupabaseServiceClient();
  const { data } = await svc
    .from("onboarding_progress")
    .select("step")
    .eq("user_id", userId)
    .eq("completed", true);
  return (data || []).map((r) => r.step);
}

/**
 * Mark an onboarding step as completed (idempotent).
 * Upserts into onboarding_progress with completed=true.
 * Caller must have validated the step via assertValidStep().
 */
export async function markStepCompleted(userId: string, step: string): Promise<void> {
  const svc = getSupabaseServiceClient();
  const { error } = await svc.from("onboarding_progress").upsert(
    {
      user_id: userId,
      step,
      completed: true,
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,step" },
  );
  if (error) {
    console.error("[onboarding] markStepCompleted failed:", error);
    throw error;
  }
  // Warm the in-memory cache
  const cache = inMemoryProgress.get(userId) || new Set();
  cache.add(step);
  inMemoryProgress.set(userId, cache);
}
