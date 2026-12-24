// src/lib/identity/workspace-resolver.ts
//
// Central workspace resolution engine (Phase C).
// Computes distinct eligible workspace instances from active, valid assignments
// and resolves the default workspace. Implements the 0/1/N rule:
//   0 → NO_ACCESS
//   1 → SINGLE (direct dashboard, no switcher)
//   N → MULTIPLE (default dashboard + switcher)

export type WorkspaceState = "NO_ACCESS" | "SINGLE" | "MULTIPLE";

export interface WorkspaceInstance {
  id: string;          // stable workspace id, e.g. "faculty:IT" or "student"
  role: string;        // base role key
  scopeType: string;   // institution | department | ...
  scopeId: string | null;
  label: string;       // display label
}

export interface WorkspaceResolution {
  state: WorkspaceState;
  workspaces: WorkspaceInstance[];
  active: WorkspaceInstance | null;
  defaultWorkspaceId: string | null;
}

/**
 * Map a role + scope to a distinct workspace instance id.
 * Consolidates assignments that belong to the same workspace experience
 * (e.g. Faculty teaching across departments → one Faculty workspace).
 */
export function workspaceIdFor(role: string, scopeType: string, scopeId: string | null): string {
  // Leadership appointments get their own scoped instance per scope.
  const scopedRoles = new Set(["hod", "principal", "vice_principal", "dean", "chief_warden"]);
  if (scopedRoles.has(role) && scopeId) {
    return `${role}:${scopeId}`;
  }
  // Faculty collapses to one workspace regardless of teaching departments.
  if (role === "faculty") return "faculty";
  // Student collapses to one workspace.
  if (role === "student") return "student";
  // Sysadmin / admin / operator collapse to one workspace.
  if (role === "sysadmin" || role === "admin" || role === "operator" || role === "supervisor") return role;
  // Default: role:scope (or role:institution).
  return `${role}:${scopeId ?? "institution"}`;
}

export function labelFor(role: string, scopeId: string | null): string {
  const base: Record<string, string> = {
    student: "Student", faculty: "Faculty", hod: "HOD", principal: "Principal",
    vice_principal: "Vice Principal", admin: "Admin", sysadmin: "Sysadmin",
    operator: "Operator", supervisor: "Supervisor", dean: "Dean",
  };
  const name = base[role] ?? role;
  return scopeId ? `${name} — ${scopeId}` : name;
}

export interface AssignmentRow {
  role: string;
  scope_type: string;
  scope_id: string | null;
  status: string;
  valid_from: string | Date;
  valid_until: string | Date | null;
}

export function isActiveAssignment(a: AssignmentRow, now: Date = new Date()): boolean {
  if (a.status !== "active") return false;
  const from = new Date(a.valid_from);
  if (from > now) return false;
  if (a.valid_until) {
    const until = new Date(a.valid_until);
    if (until < now) return false;
  }
  return true;
}

export function resolveWorkspaces(assignments: AssignmentRow[], now: Date = new Date()): WorkspaceInstance[] {
  const eligible = assignments.filter((a) => isActiveAssignment(a, now));
  const map = new Map<string, WorkspaceInstance>();
  for (const a of eligible) {
    const id = workspaceIdFor(a.role, a.scope_type, a.scope_id);
    if (!map.has(id)) {
      map.set(id, {
        id,
        role: a.role,
        scopeType: a.scope_type,
        scopeId: a.scope_id,
        label: labelFor(a.role, a.scope_id),
      });
    }
  }
  return Array.from(map.values());
}

export function resolveWorkspaceState(workspaces: WorkspaceInstance[]): WorkspaceState {
  if (workspaces.length === 0) return "NO_ACCESS";
  if (workspaces.length === 1) return "SINGLE";
  return "MULTIPLE";
}

export function pickActive(
  workspaces: WorkspaceInstance[],
  preferredId: string | null | undefined,
): WorkspaceInstance | null {
  if (workspaces.length === 0) return null;
  if (preferredId) {
    const found = workspaces.find((w) => w.id === preferredId);
    if (found) return found;
  }
  // Fallback: prefer a non-admin workspace if present, else first.
  const nonAdmin = workspaces.find((w) => w.role !== "sysadmin" && w.role !== "admin");
  return nonAdmin ?? workspaces[0];
}

export function resolve(
  assignments: AssignmentRow[],
  preferredId: string | null | undefined,
  now: Date = new Date(),
): WorkspaceResolution {
  const workspaces = resolveWorkspaces(assignments, now);
  const state = resolveWorkspaceState(workspaces);
  const active = pickActive(workspaces, preferredId);
  return {
    state,
    workspaces,
    active,
    defaultWorkspaceId: active?.id ?? null,
  };
}
