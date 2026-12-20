/* eslint-disable */
/**
 * Centralized Authentication Context for Gate Monitoring System
 *
 * This module provides a secure, server-side authentication context that:
 * - Derives identity from trusted Supabase session
 * - Validates account status
 * - Provides role-based authorization
 * - Prevents client-side identity spoofing
 */

import { supabase } from './dbClient';
import { Role, AccountStatus } from './types';
import { verifyAccessToken } from './auth-token';
import { query } from './postgres';
import { isPrivileged, isSuperAdmin } from './roles';

// ── Issue issue-382: user-level cache (not context-level) ──────────────────────
// Never cache the full AuthContext keyed by token — that would honour stale
// sessions after a password change for the full TTL. Instead, cache only the
// DB user row for a short window (30 s) so repeated requests within the same
// second share one DB round-trip, but a password change (which bumps
// session_version) is detected on the very next request beyond 30 s.
// Token-side session_version is ALWAYS compared to the live DB value —
// never to a cached version.
const USER_ROW_TTL_MS = 30_000;

interface CachedUserRow {
  id: string;
  role: Role;

  /** Multi-roles of the user */
  roles?: Role[];

  status: AccountStatus;
  email: string;
  session_version: number;
  unique_id: string | null;
  login_identifier: string | null;
  location_id: string | null;
  department_id: string | null;
  employee_id: string | null;
  password_must_change: boolean;
  handle: string | null;
  supervised_locations: string[] | null;
  cachedAt: number;
}

const userRowCache = new Map<string, CachedUserRow>();

async function getUserRowCached(userId: string): Promise<CachedUserRow | null> {
  const now = Date.now();
  const cached = userRowCache.get(userId);
  if (cached && now - cached.cachedAt < USER_ROW_TTL_MS) return cached;

  const res = await query(
    `SELECT u.id, u.role, u.status, u.email, u.session_version, u.unique_id,
            u.login_identifier, u.location_id, u.department_id, ed.employee_id,
            u.password_must_change,
            u.handle, u.supervised_locations
     FROM public.users u
     LEFT JOIN public.employee_details ed ON ed.user_id = u.id
     WHERE u.id = $1 AND u.deleted_at IS NULL LIMIT 1`,
    [userId],
  );
  if (res.rows.length === 0) return null;

  const row = res.rows[0] as CachedUserRow;
  row.cachedAt = now;
  userRowCache.set(userId, row);
  return row;
}

/**
 * Evict the cached user row so the next request fetches fresh data.
 * Call this after any write that bumps session_version (password change,
 * role update, account deactivation) so the session is invalidated immediately.
 */
export function invalidateAuthCache(userId: string): void {
  userRowCache.delete(userId);
}

/**
 * Authenticated User Context
 *
 * Contains all trusted identity information derived from:
 * 1. Supabase session token
 * 2. Database lookup
 * 3. Server-side validation
 */
export interface AuthContext {
  /** The authenticated user ID from Supabase session */
  authUserId: string;

  /** The user ID from public.users table (should match authUserId) */
  userId: string;

  /** The user's role from public.users table */
  role: Role;

  /** Multi-roles of the user */
  roles?: Role[];

  /** The user's account status from public.users table */
  status: AccountStatus;

  /** The user's email from public.users table */
  email: string;

  /** The user's login identifier (employee ID, roll number, etc.) */
  loginIdentifier?: string;

  /** The user's gate ID (for operators) */
  gateId?: string;

  /** The user's department ID (for HOD/faculty scoping) */
  departmentId?: string;

  /** The user's employee ID (for staff) */
  employeeId?: string;

  /** Whether the user is authenticated */
  isAuthenticated: boolean;

  /** Whether the user has an active account */
  isActive: boolean;

  /** The user's active session handle/token for single-session enforcement */
  handle?: string;

  /**
   * Whether the user has 2FA enabled. MFA/2FA was removed from the
   * architecture (20261216000000); the column no longer exists on users,
   * so this is always false — kept only for source compatibility of the
   * two downstream consumers that still read it.
   */
  twoFactorEnabled: boolean;

  /** Whether the user must change their password before proceeding */
  passwordMustChange: boolean;

  /** The user's supervised gate IDs (uuid[]), when a supervisor/warden supervises gates */
  supervisedGates?: string[] | null;
}

/**
 * Placeholder kept for source compatibility of downstream consumers that
 * still read `twoFactorEnabled`. MFA has been removed from the architecture;
 * this always returns `false`.
 */
export async function isMfaRequiredForPrivileged(): Promise<boolean> {
  return false;
}

// export const isMfaRequiredForAdmin = isMfaRequiredForPrivileged;

/**
 * Create an authenticated context from a Supabase session token
 *
 * @param token - Supabase access token
 * @returns AuthContext with validated user information
 */
export async function createAuthContext(token: string): Promise<AuthContext> {
  // Validate token using self-hosted JWT verification
  let userId: string | null = null;
  const payload = await verifyAccessToken(token);
  if (payload && payload.sub) {
    userId = payload.sub;
  }

  if (!userId) {
    console.error('[AUTH] createAuthContext: JWT verify failed, token=', token?.slice(0, 40));
    throw new Error('UNAUTHORIZED: Invalid or expired token');
  }

  // Issue issue-382: use the short-TTL user row cache. The session_version check
  // below is ALWAYS performed — we compare the token's embedded version
  // against the (possibly freshly-fetched) DB value so a password change
  // is caught within at most USER_ROW_TTL_MS (30 s).
  const profile = await getUserRowCached(userId);
  if (!profile) {
    console.error('[AUTH] createAuthContext: user profile not found for userId=', userId);
    throw new Error('UNAUTHORIZED: User profile not found');
  }

  // Invalidate JWT tokens if session_version has been incremented.
  // This is the critical check — it must compare the token's version
  // to the live (or recently cached) DB version.
  if (
    payload &&
    typeof (payload as any).session_version === 'number' &&
    typeof profile.session_version === 'number' &&
    (payload as any).session_version !== profile.session_version
  ) {
    // Evict the cache so the next request re-fetches the DB row.
    invalidateAuthCache(userId);
    throw new Error('UNAUTHORIZED: Session invalidated');
  }

  // NOTE (Issue #5): the MFA gate was removed from here — it's the wrong layer.
  // This context creation must never fail on MFA state, otherwise the
  // enrollment endpoints themselves become unreachable (lockout trap).
  // Enforcement now lives in `withAuthorization` (middleware) and at login.

  // Issue issue-541: Log role drift if token payload role differs from DB role
  if (payload && payload.role && payload.role !== profile.role) {
    console.warn("[auth] JWT role drift detected — utilizing authoritative DB role", {
      userId: profile.id,
      jwtRole: payload.role,
      dbRole: profile.role,
    });
  }

  // Return the validated context
  
  let roles: Role[] = [profile.role as Role];
  try {
    const rolesRes = await query<{ role: string }>(
      "SELECT role FROM user_roles WHERE user_id = $1",
      [profile.id]
    );
    const dbRoles = rolesRes.rows.map(r => r.role as Role);
    for (const r of dbRoles) {
      if (!roles.includes(r)) roles.push(r);
    }
  } catch {
    // user_roles table may not exist yet in certain test/bootstrap states
  }

  return {
    authUserId: userId || profile.id,
    userId: profile.id,
    role: profile.role as Role,
    roles,
    status: profile.status as AccountStatus,
    email: profile.email,
    loginIdentifier: profile.unique_id || profile.login_identifier || undefined,
    gateId: profile.location_id ?? undefined,
    departmentId: profile.department_id ?? undefined,
    employeeId: profile.unique_id || profile.employee_id || undefined,
    isAuthenticated: true,
    isActive: profile.status === 'ACTIVE',
    handle: profile.handle || undefined,
    twoFactorEnabled: false,
    passwordMustChange: profile.password_must_change === true,
    supervisedGates: profile.supervised_locations,
  };
}

/**
 * Require an authenticated user with active status
 *
 * @param token - Supabase access token
 * @returns AuthContext with validated user information
 * @throws Error if user is not authenticated or not active
 */
export async function requireAuthenticatedUser(token: string): Promise<AuthContext> {
  const context = await createAuthContext(token);

  if (!context.isAuthenticated) {
    throw new Error('UNAUTHORIZED: Authentication required');
  }

  if (!context.isActive) {
    throw new Error('ACCOUNT_INACTIVE: Account is not active');
  }

  return context;
}

/**
 * Require a specific role for authorization
 *
 * @param token - Supabase access token
 * @param requiredRole - The required role or roles
 * @returns AuthContext with validated user information
 * @throws Error if user doesn't have the required role
 */
export async function requireRole(token: string, requiredRole: Role | Role[]): Promise<AuthContext> {
  const context = await requireAuthenticatedUser(token);
  const requiredRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];

  if (!requiredRoles.includes(context.role)) {
    throw new Error('FORBIDDEN: Insufficient permissions');
  }

  return context;
}

/**
 * Require any of the specified roles for authorization
 *
 * @param token - Supabase access token
 * @param requiredRoles - Array of acceptable roles
 * @returns AuthContext with validated user information
 * @throws Error if user doesn't have any of the required roles
 */
export async function requireAnyRole(token: string, requiredRoles: Role[]): Promise<AuthContext> {
  return requireRole(token, requiredRoles);
}

/**
 * Require a specific permission (placeholder for future permission system)
 *
 * @param token - Supabase access token
 * @param permission - The required permission
 * @returns AuthContext with validated user information
 * @throws Error if user doesn't have the required permission
 */
export async function requirePermission(token: string, permission: string): Promise<AuthContext> {
  // For now, we'll just check if the user is an admin or system admin
  // In the future, this would check a proper permission system
  const context = await requireAuthenticatedUser(token);

  if (context.role !== 'admin' && context.role !== 'sysadmin') {
    throw new Error('FORBIDDEN: Insufficient permissions');
  }

  return context;
}

/**
 * Validate that a user can access a specific student
 *
 * @param token - Supabase access token
 * @param studentId - The student ID to validate
 * @returns AuthContext with validated user information
 * @throws Error if user cannot access the student
 */
export async function validateStudentAccess(token: string, studentId: string): Promise<AuthContext> {
  const context = await requireAuthenticatedUser(token);

  // Check if the user is the student themselves
  if (context.role === 'student' && context.userId === studentId) {
    return context;
  }

  // Check if the user is a parent accessing their child
  if (context.role === 'parent') {
    const { data: student, error: studentError } = await supabase
      .from('student_details')
      .select('guardian_id')
      .eq('user_id', studentId)
      .single();

    if (studentError || !student) {
      throw new Error('FORBIDDEN: Student not found');
    }

    if (student.guardian_id !== context.userId) {
      throw new Error('FORBIDDEN: Not your child');
    }

    return context;
  }

  // Operators can only access students for gate verification
  if (context.role === 'operator') {
    // Operators can access minimal student information for gate verification
    // This would be validated at the API level
    return context;
  }

  // Admins and system admins can access students based on RLS. Principal
  // (and its former warden responsibilities, now consolidated into it) may
  // also access student records for hostel oversight.
  if (['admin', 'sysadmin', 'principal'].includes(context.role)) {
    return context;
  }

  throw new Error('FORBIDDEN: Insufficient permissions');
}

/**
 * Validate that a user can access a specific gate
 *
 * @param token - Supabase access token
 * @param gateId - The gate ID to validate
 * @returns AuthContext with validated user information
 * @throws Error if user cannot access the gate
 */
export async function validateGateAccess(token: string, gateId: string): Promise<AuthContext> {
  const context = await requireAuthenticatedUser(token);

  // Operators can only access gates they're assigned to
  if (context.role === 'operator') {
    if (!context.gateId || context.gateId !== gateId) {
      throw new Error('FORBIDDEN: Not assigned to this gate');
    }
  }


  // Admins and system admins can access all gates
  if (['admin', 'sysadmin'].includes(context.role)) {
    return context;
  }

  return context;
}

/**
 * Validate that a user can perform an operation on a specific resource
 *
 * @param token - Supabase access token
 * @param resourceType - The type of resource (user, student, gate, etc.)
 * @param resourceId - The ID of the resource
 * @param operation - The operation to perform (read, update, delete, etc.)
 * @returns AuthContext with validated user information
 * @throws Error if user cannot perform the operation
 */
export async function validateResourceOperation(
  token: string,
  resourceType: string,
  resourceId: string,
  operation: string
): Promise<AuthContext> {
  const context = await requireAuthenticatedUser(token);

  switch (resourceType) {
    case 'user':
      return validateUserOperation(context, resourceId, operation);
    case 'student':
      return validateStudentAccess(token, resourceId);
    case 'gate':
      return validateGateAccess(token, resourceId);
    case 'pass':
      return validatePassOperation(token, resourceId, operation);
    case 'log':
      return validateLogOperation(token, resourceId, operation);
    default:
      throw new Error('FORBIDDEN: Invalid resource type');
  }
}

/**
 * Validate user operations
 */
async function validateUserOperation(
  context: AuthContext,
  userId: string,
  operation: string
): Promise<AuthContext> {
  // Users can access their own information
  if (context.userId === userId) {
    // Users can only perform certain operations on themselves
    if (operation === 'update' && context.role !== 'admin' && context.role !== 'sysadmin') {
      return context;
    }
    if (operation === 'read') {
      return context;
    }
  }

  // Admins and system admins can perform operations on other users
  if (['admin', 'sysadmin'].includes(context.role)) {
    // System admins can update roles
    if (operation === 'role:update' && context.role !== 'sysadmin') {
      throw new Error('FORBIDDEN: Only system admins can update roles');
    }
    return context;
  }

  throw new Error('FORBIDDEN: Insufficient permissions');
}

/**
 * Validate pass operations
 */
async function validatePassOperation(
  token: string,
  passId: string,
  operation: string
): Promise<AuthContext> {
  const context = await requireAuthenticatedUser(token);

  // Get the pass to validate ownership
  const { data: pass, error: passError } = await supabase
    .from('location_passes')
    .select('student_id')
    .eq('id', passId)
    .single();

  if (passError || !pass) {
    throw new Error('NOT_FOUND: Pass not found');
  }

  // Students can access their own passes
  if (context.role === 'student') {
    const { data: student, error: studentError } = await supabase
      .from('users')
      .select('id')
      .eq('id', context.userId)
      .eq('role', 'student')
      .single();

    if (studentError || !student) {
      throw new Error('FORBIDDEN: Student not found');
    }

    if (student.id !== pass.student_id) {
      throw new Error('FORBIDDEN: Not your pass');
    }

    return context;
  }

  // Parents can access their children's passes
  if (context.role === 'parent') {
    const { data: student, error: studentError } = await supabase
      .from('student_details')
      .select('user_id, guardian_id')
      .eq('user_id', pass.student_id)
      .single();

    if (studentError || !student) {
      throw new Error('FORBIDDEN: Student not found');
    }

    if (student.guardian_id !== context.userId) {
      throw new Error('FORBIDDEN: Not your child');
    }

    return context;
  }

  // Admins and system admins can access passes based on RLS
  if (['admin', 'sysadmin'].includes(context.role)) {
    return context;
  }

  throw new Error('FORBIDDEN: Insufficient permissions');
}

/**
 * Validate log operations
 */
async function validateLogOperation(
  token: string,
  logId: string,
  operation: string
): Promise<AuthContext> {
  const context = await requireAuthenticatedUser(token);

  // Get the log to validate access
  const { data: log, error: logError } = await supabase
    .from('movement_logs')
    .select('location_id, operator_id')
    .eq('id', logId)
    .single();

  if (logError || !log) {
    throw new Error('NOT_FOUND: Log not found');
  }

  // Operators can only access logs for gates they're assigned to
  if (context.role === 'operator') {
    if (!context.gateId || context.gateId !== log.location_id) {
      throw new Error('FORBIDDEN: Not assigned to this gate');
    }
    return context;
  }


  // Admins and system admins can access all logs
  if (['admin', 'sysadmin'].includes(context.role)) {
    return context;
  }

  throw new Error('FORBIDDEN: Insufficient permissions');
}

/**
 * Get minimal student information for gate verification
 *
 * @param token - Supabase access token
 * @param roll - Student roll number
 * @returns Minimal student information for gate verification
 */
export async function getGateStudentInfo(token: string, roll: string) {
  const context = await requireRole(token, ['operator', 'admin']);

  const formattedId = roll.trim().toUpperCase();

  // 1. Query users table with student_details
  const { data: userRecord } = await supabase
    .from('users')
    .select('*')
    .or(`unique_id.eq.${formattedId},id.eq.${formattedId}`)
    .maybeSingle();

  if (userRecord) {
    if (userRecord.status && userRecord.status.toLowerCase() !== 'active') {
      throw new Error('INACTIVE_STUDENT: User account is not active');
    }
    const { data: sDetailsData } = await supabase
      .from('student_details')
      .select('*')
      .eq('user_id', userRecord.id)
      .maybeSingle();
    const sDetails = sDetailsData || {};
    return {
      id: userRecord.id,
      roll: userRecord.unique_id,
      uniqueId: userRecord.unique_id,
      name: userRecord.name,
      fullName: userRecord.name,
      personType: userRecord.role || 'student',
      department: sDetails.department_id || userRecord.department_id,
      year: sDetails.year,
      section: sDetails.section,
      photo: userRecord.photo_url,
      hostelBlock: sDetails.hostel_block,
      roomNumber: sDetails.room_number,
    };
  }

  throw new Error('NOT_FOUND: Student/Person not found');
}
