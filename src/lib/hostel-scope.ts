// src/lib/hostel-scope.ts
// Block + gender scoped hostel data isolation.
//
// A user with `users.assigned_hostel` set may only see that block.
// (`users.hostel_block` does not exist in the schema; the block's gender
// lives on `hostel_buildings.gender`, the student's on `student_details`.)
// Gender scope comes from `users.hostel_scope` when present,
// otherwise from the block's `hostel_buildings.gender`. Privileged roles
// (admin / sysadmin / principal) see every block and every gender. Anyone
// else with no block and no gender scope sees nothing (fail-closed).

import { query } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

export const HOSTEL_PRIVILEGED_ROLES = new Set([
  "admin",
  "sysadmin",
  "principal",
]);

// Non-privileged staff roles that act on hostel tickets/passes and therefore
// must be constrained by the block + gender scope resolver.
export const HOSTEL_SCOPED_ROLES = new Set([
  "caretaker",
  "deputy_warden",
  "hostel_manager",
  "chief_warden",
]);

export function isHostelScopedRole(role: string): boolean {
  return HOSTEL_SCOPED_ROLES.has(role);
}

export type HostelGender = "boys" | "girls";
export type HostelGenderScope = HostelGender | "both";

export interface HostelScope {
  isPrivileged: boolean;
  /** false → scoped role with no block/gender assigned; sees nothing. */
  allowed: boolean;
  /** null when privileged (all blocks) or gender-only scope. */
  block: string | null;
  gender: HostelGenderScope;
}

export interface StudentHostelInfo {
  block: string | null;
  /** null means unknown or mixed building (no gender restriction). */
  gender: HostelGender | null;
}

function normalizeToken(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/** Map a student's gender to the hostel scope bucket. */
export function mapStudentGenderToScope(
  gender: string | null | undefined,
): HostelGender | null {
  const g = normalizeToken(gender);
  if (g === "male" || g === "m" || g === "boy" || g === "boys") return "boys";
  if (g === "female" || g === "f" || g === "girl" || g === "girls") return "girls";
  return null;
}

/** Map a hostel building's gender to a scope bucket. Mixed → both. */
export function mapBuildingGenderToScope(
  gender: string | null | undefined,
): HostelGenderScope | null {
  const g = normalizeToken(gender);
  if (g === "mixed" || g === "both" || g === "coed" || g === "co-ed") return "both";
  return mapStudentGenderToScope(g);
}

/** Normalize an explicit users.hostel_scope value. */
export function normalizeGenderScope(
  scope: string | null | undefined,
): HostelGenderScope | null {
  const s = normalizeToken(scope);
  if (s === "boys" || s === "girls" || s === "both") return s;
  return null;
}

/** DB gender value matching a boys/girls scope (null for "both"). */
export function scopeToStudentGender(
  scope: HostelGenderScope,
): "male" | "female" | null {
  if (scope === "boys") return "male";
  if (scope === "girls") return "female";
  return null;
}

/** Build StudentHostelInfo from an embedded student_details row. */
export function studentInfoFromDetails(
  details:
    | { hostel_block?: string | null; gender?: string | null }
    | null
    | undefined,
): StudentHostelInfo {
  const block =
    details?.hostel_block && details.hostel_block.trim()
      ? details.hostel_block.trim()
      : null;
  return {
    block,
    gender: mapStudentGenderToScope(details?.gender),
  };
}

/** Pure scope check used by every hostel/pass read and write path. */
export function scopeAllowsStudent(
  scope: HostelScope,
  student: StudentHostelInfo,
): boolean {
  if (scope.isPrivileged) return true;
  if (!scope.allowed) return false;

  if (scope.block) {
    if (
      !student.block ||
      student.block.trim().toUpperCase() !== scope.block.trim().toUpperCase()
    ) {
      return false;
    }
  }

  if (scope.gender !== "both") {
    // Fail closed when the student's gender cannot be determined.
    if (!student.gender || student.gender !== scope.gender) return false;
  }

  return true;
}

/**
 * Resolve the caller's hostel scope (block + gender).
 *
 * Privileged roles get an unrestricted scope. Scoped roles get their block
 * (users.assigned_hostel) and gender (explicit users.hostel_scope, else
 * derived from the block's building gender). A scoped role with neither is
 * `allowed: false`.
 */
export async function resolveHostelScope(auth: AuthContext): Promise<HostelScope> {
  // admin / sysadmin always see every block and gender.
  if (auth.role === "admin" || auth.role === "sysadmin") {
    return { isPrivileged: true, allowed: true, block: null, gender: "both" };
  }

  const { rows } = await query<{
    assigned_hostel: string | null;
    hostel_scope: string | null;
  }>(
    `SELECT assigned_hostel, hostel_scope
       FROM public.users
      WHERE id = $1::uuid
      LIMIT 1`,
    [auth.userId],
    { currentRole: auth.role, currentUserId: auth.userId },
  );

  const user = rows[0];
  if (!user) {
    if (HOSTEL_PRIVILEGED_ROLES.has(auth.role)) {
      return { isPrivileged: true, allowed: true, block: null, gender: "both" };
    }
    return { isPrivileged: false, allowed: false, block: null, gender: "both" };
  }

  const rawBlock = user.assigned_hostel;
  const block = rawBlock && rawBlock.trim() ? rawBlock.trim() : null;

  let gender: HostelGenderScope | null = normalizeGenderScope(user.hostel_scope);
  if (!gender && block) {
    const { rows: buildingRows } = await query<{ gender: string | null }>(
      `SELECT gender FROM public.hostel_buildings WHERE UPPER(code) = UPPER($1) LIMIT 1`,
      [block],
      { currentRole: auth.role, currentUserId: auth.userId },
    );
    gender = mapBuildingGenderToScope(buildingRows[0]?.gender);
  }

  // Principal and security supervisor are campus-wide unless explicitly
  // assigned a block or gender.
  if ((auth.role === "principal" || auth.role === "supervisor") && !block && !gender) {
    return { isPrivileged: true, allowed: true, block: null, gender: "both" };
  }

  if (!block && !gender) {
    return { isPrivileged: false, allowed: false, block: null, gender: "both" };
  }

  return {
    isPrivileged: false,
    allowed: true,
    block,
    gender: gender ?? "both",
  };
}

/**
 * Resolve the hostel block the caller is allowed to see.
 *
 * - null      → privileged; may see every block
 * - string    → scoped to that block code
 * - undefined → not privileged and no assigned hostel; may see nothing
 */
export async function allowedHostelBlock(
  auth: AuthContext,
): Promise<string | null | undefined> {
  const scope = await resolveHostelScope(auth);
  if (scope.isPrivileged) return null;
  if (!scope.allowed) return undefined;
  return scope.block ?? undefined;
}

async function resolveStudentHostel(
  column: "user_id" | "roll",
  value: string,
): Promise<StudentHostelInfo> {
  if (!value) return { block: null, gender: null };
  const predicate = column === "user_id" ? "sd.user_id = $1::uuid" : "UPPER(sd.roll) = UPPER($1)";
  const { rows } = await query<{
    hostel_block: string | null;
    student_gender: string | null;
    building_gender: string | null;
  }>(
    `SELECT sd.hostel_block,
            sd.gender AS student_gender,
            hb.gender AS building_gender
       FROM public.student_details sd
       LEFT JOIN public.hostel_buildings hb
              ON UPPER(hb.code) = UPPER(sd.hostel_block)
      WHERE ${predicate}
      LIMIT 1`,
    [value],
  );
  const row = rows[0];
  if (!row) return { block: null, gender: null };
  const block = row.hostel_block && row.hostel_block.trim() ? row.hostel_block.trim() : null;
  const buildingGender = mapBuildingGenderToScope(row.building_gender);
  const gender: HostelGender | null =
    mapStudentGenderToScope(row.student_gender) ??
    (buildingGender === "boys" || buildingGender === "girls" ? buildingGender : null);
  return { block, gender };
}

/** Resolve a student's hostel block + gender from `student_details`. */
export async function resolveStudentHostelByUserId(
  userId: string | null | undefined,
): Promise<StudentHostelInfo> {
  if (!userId) return { block: null, gender: null };
  return resolveStudentHostel("user_id", userId);
}

/** Resolve a student's hostel block + gender from `student_details` by roll. */
export async function resolveStudentHostelByRoll(
  roll: string | null | undefined,
): Promise<StudentHostelInfo> {
  if (!roll) return { block: null, gender: null };
  return resolveStudentHostel("roll", roll);
}
