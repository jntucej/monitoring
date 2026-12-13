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
  listByUser(userId: string): Promise<ExternalIdentity[]>;
  link(id: ExternalIdentity): Promise<ExternalIdentity>;
  unlink(id: string): Promise<ExternalIdentity | null>;
}

export interface SessionRepo {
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
  permissions(): Promise<Permission[]>;
  usersFor(roleId: string): Promise<InstitutionalUser[]>;
}

// ── In-memory implementations ───────────────────────────────────────

export class InMemoryIdentityRepos {
  private seed = seedDataset();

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
    listByUser: async (userId) => this.seed.identities.filter((i) => i.userId === userId),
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
    list: async () => [...this.seed.roles],
    get: async (id) => this.seed.roles.find((r) => r.id === id) ?? null,
    permissions: async () => [...this.seed.permissions],
    usersFor: async (roleId) => this.seed.users.filter((u) => u.role === this.seed.roles.find((r) => r.id === roleId)?.roleKey),
  };
}
