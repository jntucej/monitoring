# IAM migration proposal — **NOT APPLIED**

Status: **proposal only.** Nothing in this document has been run against any database. The IAM
module currently runs on deterministic in-memory repositories, and the schema below exists so the
mock repositories can be replaced by a Postgres implementation without rediscovering the model.

Proposed file name: `database/migrations/20271225000012_identity_iam.sql`
(next free number after `20271225000011_branch_regulation_bindings.sql`).

Do not apply this until the model has been reviewed, because it changes how institutional identity
relates to the existing `public.users` table.

---

## 1. Guiding decisions

1. **`public.users` stays the canonical institutional account.** It already holds `id`, `unique_id`
   (roll number / employee id), `name`, `email`, `role`, `status`, `auth_provider`,
   `session_version`, and is referenced by most of the rest of the schema. Creating a parallel
   `identity_users` table would fork the identity of every person in the system.
2. **New tables attach to `users.id`.** External identities, sessions, audit, imports, providers,
   roles, and permissions are additive.
3. **No destructive change.** Every operation is `CREATE ... IF NOT EXISTS` or
   `ADD COLUMN IF NOT EXISTS`. Nothing is dropped or renamed, so the migration can be applied to a
   live database without a data backfill window.
4. **No secrets in the database.** `identity_providers` stores no client secret value, only a
   reference to the environment variable that holds it.

## 2. Column additions to `public.users`

The IAM model needs a handful of fields the current table does not have. `unique_id` maps to the
module's `institutionalId` and `name` maps to `fullName`, so no rename is required.

```sql
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS user_type          TEXT,
  ADD COLUMN IF NOT EXISTS designation        TEXT,
  ADD COLUMN IF NOT EXISTS academic_year      TEXT,
  ADD COLUMN IF NOT EXISTS external_reference TEXT,
  ADD COLUMN IF NOT EXISTS last_login_at      TIMESTAMPTZ;

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_user_type_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_user_type_check
  CHECK (user_type IS NULL OR user_type IN ('student','faculty','staff','admin','other'));
```

### Account status mismatch — needs a decision before applying

The IAM module models `active | inactive | suspended | pending_approval | provisioned |
deactivated`. The database currently allows only
`ACTIVE | LOCKED | SUSPENDED | DISABLED | DEPROVISIONED` (uppercase).

Two options:

- **A (recommended):** extend the database check with `'PROVISIONED'` and `'PENDING_APPROVAL'`,
  and treat `INACTIVE` as `DISABLED`. Mapping lives in the Postgres repository, the API keeps
  its lowercase union.
- **B:** change the IAM domain union to the database vocabulary. This touches every page and test
  in the module.

This proposal assumes **A**, without applying it:

```sql
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_status_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_status_check
  CHECK (status IN ('ACTIVE','LOCKED','SUSPENDED','DISABLED','DEPROVISIONED','PROVISIONED','PENDING_APPROVAL'));
```

## 3. New tables

```sql
-- ── External identities (Google / Keycloak / generic OIDC) ────────────
CREATE TABLE IF NOT EXISTS identity_external_identities (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider         TEXT NOT NULL CHECK (provider IN ('google','keycloak','oidc')),
  external_subject TEXT NOT NULL,
  verified_email   TEXT NOT NULL,
  link_status      TEXT NOT NULL DEFAULT 'linked'
                     CHECK (link_status IN ('linked','unlinked','conflict')),
  linked_at        TIMESTAMPTZ,
  unlinked_at      TIMESTAMPTZ,
  last_auth_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider, external_subject)
);
CREATE INDEX IF NOT EXISTS idx_identity_external_user
  ON identity_external_identities (user_id);

-- ── Sessions ──────────────────────────────────────────────────────────
-- Only a hash of the session token is stored; the raw token never persists.
CREATE TABLE IF NOT EXISTS identity_sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_token_hash TEXT NOT NULL UNIQUE,
  device            TEXT,
  browser           TEXT,
  ip_hash           TEXT,
  status            TEXT NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active','revoked','expired')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_activity_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL,
  revoked_at        TIMESTAMPTZ,
  revoked_by        UUID REFERENCES public.users(id)
);
CREATE INDEX IF NOT EXISTS idx_identity_sessions_user
  ON identity_sessions (user_id, status);
CREATE INDEX IF NOT EXISTS idx_identity_sessions_expiry
  ON identity_sessions (expires_at) WHERE status = 'active';

-- ── Append-only audit ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS identity_audit_events (
  event_id       UUID PRIMARY KEY,
  event_type     TEXT NOT NULL,
  actor_id       UUID REFERENCES public.users(id) ON DELETE SET NULL,
  target_id      UUID,
  correlation_id TEXT,
  payload        JSONB NOT NULL DEFAULT '{}'::jsonb,
  source         TEXT NOT NULL DEFAULT 'api',
  occurred_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_identity_audit_occurred
  ON identity_audit_events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_identity_audit_type
  ON identity_audit_events (event_type, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_identity_audit_target
  ON identity_audit_events (target_id, occurred_at DESC);

-- ── Import batches ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS identity_import_batches (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name       TEXT NOT NULL,
  total_rows      INTEGER NOT NULL DEFAULT 0,
  created_count   INTEGER NOT NULL DEFAULT 0,
  updated_count   INTEGER NOT NULL DEFAULT 0,
  unchanged_count INTEGER NOT NULL DEFAULT 0,
  rejected_count  INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  review_count    INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','running','completed','partial','failed')),
  actor_id        UUID REFERENCES public.users(id) ON DELETE SET NULL,
  executed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS identity_import_row_errors (
  id         BIGSERIAL PRIMARY KEY,
  batch_id   UUID NOT NULL REFERENCES identity_import_batches(id) ON DELETE CASCADE,
  row_number INTEGER NOT NULL,
  field      TEXT NOT NULL,
  reason     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_identity_import_errors_batch
  ON identity_import_row_errors (batch_id);

-- ── Providers ─────────────────────────────────────────────────────────
-- client_secret_env names an environment variable. The secret itself is
-- never stored here.
CREATE TABLE IF NOT EXISTS identity_providers (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_key     TEXT NOT NULL UNIQUE
                     CHECK (provider_key IN ('google','keycloak','oidc')),
  display_name     TEXT NOT NULL,
  issuer           TEXT,
  client_id        TEXT,
  client_secret_env TEXT,
  scopes           TEXT[] NOT NULL DEFAULT '{}',
  pkce_enabled     BOOLEAN NOT NULL DEFAULT true,
  status           TEXT NOT NULL DEFAULT 'configured'
                     CHECK (status IN ('simulated','configured','unavailable')),
  metadata         JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_validated_at TIMESTAMPTZ,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Roles & permissions ───────────────────────────────────────────────
-- role_key deliberately reuses the existing institutional role keys so this
-- table does not become a second source of truth for roles.
CREATE TABLE IF NOT EXISTS identity_roles (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_key    TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT,
  is_system   BOOLEAN NOT NULL DEFAULT false,
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS identity_permissions (
  id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  perm_key TEXT NOT NULL UNIQUE,
  label    TEXT NOT NULL,
  category TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS identity_role_permissions (
  role_id       UUID NOT NULL REFERENCES identity_roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES identity_permissions(id) ON DELETE CASCADE,
  granted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  granted_by    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  PRIMARY KEY (role_id, permission_id)
);

-- ── Module settings ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS identity_settings (
  id                        BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  local_login_enabled       BOOLEAN NOT NULL DEFAULT true,
  sso_required              BOOLEAN NOT NULL DEFAULT false,
  auto_provision_on_first_login BOOLEAN NOT NULL DEFAULT false,
  session_max_age_minutes   INTEGER NOT NULL DEFAULT 480,
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by                UUID REFERENCES public.users(id) ON DELETE SET NULL
);
```

## 4. Access control

All `identity_*` tables are service-role only. Row level security is enabled and no permissive
policy is granted to `anon` or `authenticated`; the API layer performs authorization with the
session's role and then writes with the service role.

```sql
ALTER TABLE identity_external_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_sessions            ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_audit_events        ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_import_batches      ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_import_row_errors   ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_providers           ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_roles               ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_permissions         ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_role_permissions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_settings            ENABLE ROW LEVEL SECURITY;
```

`identity_audit_events` is append-only by convention: no `UPDATE` or `DELETE` path is exposed, and a
trigger can enforce it if the service role is ever shared with other features.

## 5. Rollback

Every statement is additive, so the rollback is a clean drop of the objects introduced here:

```sql
DROP TABLE IF EXISTS identity_import_row_errors, identity_import_batches,
                     identity_role_permissions, identity_permissions, identity_roles,
                     identity_settings, identity_providers, identity_sessions,
                     identity_audit_events, identity_external_identities;
ALTER TABLE public.users
  DROP COLUMN IF EXISTS user_type,
  DROP COLUMN IF EXISTS designation,
  DROP COLUMN IF EXISTS academic_year,
  DROP COLUMN IF EXISTS external_reference,
  DROP COLUMN IF EXISTS last_login_at;
```

Constraint changes on `users.status` are not reverted automatically and must be reviewed manually.

## 6. Work required after approval

1. Write `PostgresIdentityRepos` implementing `UserRepo`, `IdentityRepo`, `SessionRepo`,
   `AuditRepo`, `ImportRepo`, `ProviderRepo`, `RoleRepo`, and the settings repo.
2. Add the status and `userType` mapping layer (database uppercase ↔ domain lowercase).
3. Seed `identity_roles` and `identity_permissions` from the current `src/lib/roles.ts` registry and
   the IAM permission seed, so there is one role vocabulary rather than two.
4. Move event persistence from the in-process bus to `identity_audit_events`, keeping `event_id` and
   `correlation_id` intact.
5. Add SSE or a broadcast channel so browser clients see other clients' changes.
