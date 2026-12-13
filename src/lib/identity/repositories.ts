/**
 * Repository interfaces + deterministic in-memory implementations.
 *
 * Services depend on these interfaces. The mock repo is the only concrete
 * implementation for now (AUTH_MODE=mock). A Postgres repo will replace it
 * later without touching services.
 */

import type {
  InstitutionalUser,
  ExternalIdentity,
  IdentitySession,
  AuditEvent,
  ImportBatch,
  IdentityProvider,
  Role,
  Permission,
} from "./types";
import { seedDataset } from "./mock-data";
import type { UserQuery } from "./schemas";

// ── Interfaces ───────────────────────────────────────────────────────

export interface UserRepo {
  list(q: UserQuery): Promise<{ items: InstitutionalUser[]; total: number }>;
  get(id: string): Promise<InstitutionalUser | null>;
  create(user: InstitutionalUser): Promise<InstitutionalUser>;
  update(id: string, patch: Partial<InstitutionalUser>): Promise<InstitutionalUser | null>;
}

export interface IdentityRepo {
  listAll(): Promise<ExternalIdentity[]>;
  listByUser(userId: string): Promise<ExternalIdentity[]>;
  findBySubject(provider: string, externalSubject: string): Promise<ExternalIdentity | null>;
  link(id: ExternalIdentity): Promise<ExternalIdentity>;
  unlink(id: string): Promise<ExternalIdentity | null>;
}

export interface SessionRepo {
  listAll(): Promise<IdentitySession[]>;
  listByUser(userId: string): Promise<IdentitySession[]>;
  revoke(id: string): Promise<IdentitySession | null>;
  revokeAllForUser(userId: string): Promise<number>;
}

export interface AuditRepo {
  list(type?: AuditEvent["type"]): Promise<AuditEvent[]>;
  append(event: AuditEvent): void;
}

export interface ImportRepo {
  list(): Promise<ImportBatch[]>;
  get(id: string): Promise<ImportBatch | null>;
  upsert(batch: ImportBatch): Promise<ImportBatch>;
}

export interface ProviderRepo {
  list(): Promise<IdentityProvider[]>;
  get(id: string): Promise<IdentityProvider | null>;
  update(id: string, patch: Partial<IdentityProvider>): Promise<IdentityProvider | null>;
}

export interface RoleRepo {
  list(): Promise<Role[]>;
  get(id: string): Promise<Role | null>;
  create(role: Role): Promise<Role>;
  update(id: string, patch: Partial<Role>): Promise<Role | null>;
  permissions(): Promise<Permission[]>;
  permissionsFor(roleId: string): Promise<Permission[]>;
  setPermissions(roleId: string, permissionIds: string[]): Promise<Permission[]>;
  addPermission(roleId: string, permissionId: string): Promise<Permission[] | null>;
  removePermission(roleId: string, permissionId: string): Promise<Permission[] | null>;
  usersFor(roleId: string): Promise<InstitutionalUser[]>;
}

// ── In-memory implementations ───────────────────────────────────────

export class InMemoryIdentityRepos {
  private seed = seedDataset();
  /** Deterministic role → permission-id join (the mock "grant" table). */
  private rolePerms = new Map<string, Set<string>>();

  constructor() {
    const grants: Record<string, string[]> = {
      admin: ["*"],
      faculty: ["view_users", "view_audit", "export_audit", "view_sessions", "view_providers"],
      staff: ["view_users", "view_sessions"],
      supervisor: ["view_users", "view_sessions", "revoke_sessions"],
      student: ["view_sessions"],
    };
    for (const role of this.seed.roles) {
      const wanted = grants[role.roleKey] ?? [];
      const ids = wanted.includes("*")
        ? this.seed.permissions.map((p) => p.id)
        : this.seed.permissions.filter((p) => wanted.includes(p.key)).map((p) => p.id);
      this.rolePerms.set(role.id, new Set(ids));
    }
  }

  private countUsersForRole(roleKey: string): number {
    return this.seed.users.filter((u) => u.role === roleKey).length;
  }

  private withCounts(role: Role): Role {
    return {
      ...role,
      permissionCount: this.rolePerms.get(role.id)?.size ?? 0,
      assignedUserCount: this.countUsersForRole(role.roleKey),
    };
  }

  user: UserRepo = {
    list: async (q) => {
      let items = [...this.seed.users];
      if (q.q) {
        const s = q.q.toLowerCase();
        items = items.filter(
          (u) =>
            u.fullName.toLowerCase().includes(s) ||
            u.email.toLowerCase().includes(s) ||
            u.institutionalId.toLowerCase().includes(s)
        );
      }
      if (q.role) items = items.filter((u) => u.role === q.role);
      if (q.department) items = items.filter((u) => u.department === q.department);
      if (q.status) items = items.filter((u) => u.status === q.status);

      const sorters: Record<UserQuery["sort"], (a: InstitutionalUser, b: InstitutionalUser) => number> = {
        name: (a, b) => a.fullName.localeCompare(b.fullName),
        created_at: (a, b) => a.createdAt.localeCompare(b.createdAt),
        last_login: (a, b) => (a.lastLoginAt ?? "").localeCompare(b.lastLoginAt ?? ""),
      };
      items.sort(sorters[q.sort] ?? sorters.name);
      if (q.order === "desc") items.reverse();

      const total = items.length;
      const start = (q.page - 1) * q.limit;
      return { items: items.slice(start, start + q.limit), total };
    },
    get: async (id) => this.seed.users.find((u) => u.id === id) ?? null,
    create: async (user) => {
      this.seed.users.push(user);
      return user;
    },
    update: async (id, patch) => {
      const u = this.seed.users.find((x) => x.id === id);
      if (!u) return null;
      Object.assign(u, patch, { updatedAt: new Date().toISOString() });
      return u;
    },
  };

  identity: IdentityRepo = {
    listAll: async () => [...this.seed.identities],
    listByUser: async (userId) => this.seed.identities.filter((i) => i.userId === userId),
    findBySubject: async (provider, externalSubject) =>
      this.seed.identities.find(
        (i) =>
          i.provider === provider &&
          i.externalSubject === externalSubject &&
          i.linkStatus !== "unlinked"
      ) ?? null,
    link: async (id) => {
      const existing = this.seed.identities.find((i) => i.id === id.id);
      if (existing) {
        Object.assign(existing, id);
        return existing;
      }
      this.seed.identities.push(id);
      return id;
    },
    unlink: async (id) => {
      const i = this.seed.identities.find((x) => x.id === id);
      if (!i) return null;
      i.linkStatus = "unlinked";
      i.unlinkedAt = new Date().toISOString();
      return i;
    },
  };

  session: SessionRepo = {
    listAll: async () => [...this.seed.sessions],
    listByUser: async (userId) => this.seed.sessions.filter((s) => s.userId === userId),
    revoke: async (id) => {
      const s = this.seed.sessions.find((x) => x.id === id);
      if (!s) return null;
      s.status = "revoked";
      return s;
    },
    revokeAllForUser: async (userId) => {
      let n = 0;
      for (const s of this.seed.sessions) {
        if (s.userId === userId && s.status === "active") {
          s.status = "revoked";
          n++;
        }
      }
      return n;
    },
  };

  audit: AuditRepo = {
    list: async (type) => (type ? this.seed.audit.filter((a) => a.type === type) : [...this.seed.audit]).reverse(),
    append: (event) => {
      this.seed.audit.push(event);
    },
  };

  import: ImportRepo = {
    list: async () => [...this.seed.imports].reverse(),
    get: async (id) => this.seed.imports.find((b) => b.id === id) ?? null,
    upsert: async (batch) => {
      const existing = this.seed.imports.find((b) => b.id === batch.id);
      if (existing) Object.assign(existing, batch);
      else this.seed.imports.push(batch);
      return batch;
    },
  };

  provider: ProviderRepo = {
    list: async () => [...this.seed.providers],
    get: async (id) => this.seed.providers.find((p) => p.id === id) ?? null,
    update: async (id, patch) => {
      const p = this.seed.providers.find((x) => x.id === id);
      if (!p) return null;
      Object.assign(p, patch);
      return p;
    },
  };

  role: RoleRepo = {
    list: async () => this.seed.roles.map((r) => this.withCounts(r)),
    get: async (id) => {
      const role = this.seed.roles.find((r) => r.id === id);
      return role ? this.withCounts(role) : null;
    },
    create: async (role) => {
      this.seed.roles.push(role);
      this.rolePerms.set(role.id, new Set());
      return this.withCounts(role);
    },
    update: async (id, patch) => {
      const role = this.seed.roles.find((r) => r.id === id);
      if (!role) return null;
      Object.assign(role, patch);
      return this.withCounts(role);
    },
    permissions: async () => [...this.seed.permissions],
    permissionsFor: async (roleId) => {
      const ids = this.rolePerms.get(roleId) ?? new Set<string>();
      return this.seed.permissions.filter((p) => ids.has(p.id));
    },
    setPermissions: async (roleId, permissionIds) => {
      const valid = new Set(this.seed.permissions.map((p) => p.id));
      this.rolePerms.set(roleId, new Set(permissionIds.filter((id) => valid.has(id))));
      const role = this.seed.roles.find((r) => r.id === roleId);
      if (role) role.permissionCount = this.rolePerms.get(roleId)!.size;
      return this.role.permissionsFor(roleId);
    },
    addPermission: async (roleId, permissionId) => {
      if (!this.seed.roles.some((r) => r.id === roleId)) return null;
      if (!this.seed.permissions.some((p) => p.id === permissionId)) return null;
      const set = this.rolePerms.get(roleId) ?? new Set<string>();
      set.add(permissionId);
      this.rolePerms.set(roleId, set);
      const role = this.seed.roles.find((r) => r.id === roleId);
      if (role) role.permissionCount = set.size;
      return this.role.permissionsFor(roleId);
    },
    removePermission: async (roleId, permissionId) => {
      if (!this.seed.roles.some((r) => r.id === roleId)) return null;
      const set = this.rolePerms.get(roleId);
      if (set) set.delete(permissionId);
      const role = this.seed.roles.find((r) => r.id === roleId);
      if (role) role.permissionCount = set?.size ?? 0;
      return this.role.permissionsFor(roleId);
    },
    usersFor: async (roleId) => {
      const roleKey = this.seed.roles.find((r) => r.id === roleId)?.roleKey;
      return this.seed.users.filter((u) => u.role === roleKey);
    },
  };
}
