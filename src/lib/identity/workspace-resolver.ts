// src/lib/identity/workspace-resolver.ts
//
// Central workspace resolution engine (Phase C).
// Computes distinct eligible workspace instances from active, valid assignments
// (user_assignments, appointments, teaching_assignments, org memberships) and
// resolves the default workspace. Implements the 0/1/N rule:
//   0 → NO_ACCESS
//   1 → SINGLE (direct dashboard, no switcher)
//   N → MULTIPLE (default dashboard + switcher)

export type WorkspaceState = "NO_ACCESS" | "SINGLE" | "MULTIPLE";

export interface WorkspaceInstance {
  id: string;
  role: string;
  scopeType: string;
  scopeId: string | null;
  label: string;
}

export interface WorkspaceResolution {
  state: WorkspaceState;
  workspaces: WorkspaceInstance[];
  active: WorkspaceInstance | null;
  defaultWorkspaceId: string | null;
}

export interface AssignmentRow {
  role: string;
  scope_type: string;
  scope_id: string | null;
  status: string;
  valid_from: string | Date;
  valid_until: string | Date | null;
}

const scopedRoles = new Set(["hod", "principal", "vice_principal", "dean", "chief_warden"]);

export function workspaceIdFor(role: string, scopeType: string, scopeId: string | null): string {
  if (scopedRoles.has(role) && scopeId) return `${role}:${scopeId}`;
  if (role === "faculty") return "faculty";
  if (role === "student") return "student";
  if (role === "sysadmin" || role === "admin" || role === "operator" || role === "supervisor") return role;
  return `${role}:${scopeId ?? "institution"}`;
}

export function labelFor(role: string, scopeId: string | null): string {
  const base: Record<string, string> = {
    student: "Student", faculty: "Faculty", hod: "HOD", principal: "Principal",
    vice_principal: "Vice Principal", admin: "Admin", sysadmin: "Sysadmin",
    operator: "Operator", supervisor: "Supervisor", dean: "Dean",
    staff: "Staff", caretaker: "Caretaker", guard: "Guard",
  };
  const name = base[role] ?? role;
  return scopeId ? `${name} — ${scopeId}` : name;
}

export function isActiveAssignment(a: AssignmentRow, now: Date = new Date()): boolean {
  if (a.status !== "active") return false;
  const from = new Date(a.valid_from);
  if (isNaN(from.getTime())) return false;
  if (from > now) return false;
  if (a.valid_until) {
    const until = new Date(a.valid_until);
    if (isNaN(until.getTime())) return false;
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
      map.set(id, { id, role: a.role, scopeType: a.scope_type, scopeId: a.scope_id, label: labelFor(a.role, a.scope_id) });
    }
  }
  return Array.from(map.values());
}

export function resolveWorkspaceState(workspaces: WorkspaceInstance[]): WorkspaceState {
  if (workspaces.length === 0) return "NO_ACCESS";
  if (workspaces.length === 1) return "SINGLE";
  return "MULTIPLE";
}

export function pickActive(workspaces: WorkspaceInstance[], preferredId: string | null | undefined): WorkspaceInstance | null {
  if (workspaces.length === 0) return null;
  if (preferredId) {
    const found = workspaces.find((w) => w.id === preferredId);
    if (found) return found;
  }
  const nonAdmin = workspaces.find((w) => w.role !== "sysadmin" && w.role !== "admin");
  return nonAdmin ?? workspaces[0];
}

export function resolve(assignments: AssignmentRow[], preferredId: string | null | undefined, now: Date = new Date()): WorkspaceResolution {
  const workspaces = resolveWorkspaces(assignments, now);
  const state = resolveWorkspaceState(workspaces);
  const active = pickActive(workspaces, preferredId);
  return { state, workspaces, active, defaultWorkspaceId: active?.id ?? null };
}
