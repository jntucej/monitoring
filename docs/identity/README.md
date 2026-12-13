# Identity & Access Management (IAM)

The `/identity` module is the College IAM surface of the Gate Monitor application: institutional
accounts, provisioning, CSV import, roles and permissions, external identity providers, SSO
configuration, sessions, audit, and module settings.

> **Current mode: mock.** The module runs entirely against deterministic in-memory repositories
> (`AUTH_MODE=mock`). No Google, Keycloak, or OIDC tenant is contacted, no client secret is stored,
> and the mock login endpoint does not establish a real authenticated session. See
> [`security.md`](./security.md) for the exact boundary, and
> [`migration-proposal.md`](./migration-proposal.md) for the Postgres schema that has **not** been
> applied.

---

## 1. Module map

| Route | Page | What it does |
|---|---|---|
| `/identity` | Overview | Live counts from `/dashboard/summary`, status cards that deep-link into filtered user lists, recent activity that links into audit, and a 9-tile module nav grid. |
| `/identity/users` | Users | Filterable directory (`?status=`, `?role=`, `?q=`), row selection, bulk activate / deactivate through the provisioning bulk-update commit API. |
| `/identity/users/[id]` | User detail | Institutional profile, role reassignment, linked external identities (link / unlink), per-user sessions with revoke-all, and that user's audit trail. |
| `/identity/provisioning` | Provisioning | Create a user (lands in `provisioned`), plus a pending-approval queue with single and bulk activation. |
| `/identity/imports` | Import & Sync | Four-step CSV wizard (upload → validate → preview → commit), import history, and an honest mock no-op directory sync panel. |
| `/identity/roles` | Roles | Role catalogue with live permission and assignment counts, and role creation. |
| `/identity/roles/[id]` | Role detail | Grouped permission matrix with dirty-state save, and the users currently holding the role. |
| `/identity/providers` | Providers | Provider list, enable / disable, test-connection, and validation. |
| `/identity/sso` | SSO configuration | PKCE / redirect / scope configuration surface and identity matching state. |
| `/identity/sessions` | Sessions & devices | All sessions across users with status filter, masked session ids, per-session revoke. |
| `/identity/audit` | Audit & security | Append-only event log with type filter, per-event detail, and CSV export. |
| `/identity/settings` | Settings | Module-level policy toggles and mode disclosure. |

Shared UI lives in `src/components/identity/`:

- `IdentityShell` — sidebar / mobile drawer / breadcrumbs, with a link back to Gate Monitor.
- `identity-primitives` — page header, status badge, stat card, empty / error states, confirm dialog.
- `IdentityDataTable` — sortable table with a controlled `sortDir` arrow.

Data access in the browser goes through `src/hooks/useIdentityApi.ts`
(`useIdentityApi<T>(path)` → `{ data, loading, error, reload }`, plus `useIdentityMutate`), and the
reactive cache lives in `src/stores/identityStore.ts`.

## 2. Layer boundaries

```
src/lib/identity/
  types.ts         domain entities + the IdentityEvent union
  events.ts        typed in-process pub/sub (not window events)
  schemas.ts       Zod input contracts for every mutating route
  mock-data.ts     deterministic seed — 30 users, 8 sessions, providers, roles, imports
  repositories.ts  repository interfaces + InMemoryIdentityRepos
  services.ts      business logic, actor attribution, event emission, `repos` singleton
  envelope.ts      { success, data, meta } / { success:false, error } response helpers
  index.ts         public re-exports
```

Services never talk to HTTP, and routes never talk to repositories directly for anything that has
business rules. Swapping `InMemoryIdentityRepos` for a Postgres implementation is the intended
production step and should not require changes above `repositories.ts`.

### Response envelope

This module uses its own envelope, deliberately separate from the project-wide `ok/err` helpers:

```ts
{ success: true, data: T, meta: { requestId } }
{ success: false, error: { code, message, details }, meta: { requestId } }
```

Helpers: `ok`, `created`, `bad`, `notFound`, `validationError`, `forbidden`, `unauthorized`.
Note `ok(data, status)` — the second argument is an **HTTP status**, not meta.

## 3. API surface

All routes are `dynamic = "force-dynamic"` and live under `src/app/api/v1/identity/`. Every route
except `POST /auth/login/mock` and `POST /auth/oidc/callback` requires a valid Gate Monitor session
and, except `GET /auth/session` and `POST /auth/logout`, a specific IAM capability. See
[Authorization](#32-authorization).

| Area | Routes |
|---|---|
| Auth (mock) | `GET /auth/session`, `GET /auth/config`, `POST /auth/login/mock`, `POST /auth/logout`, `GET /auth/providers`, `POST /auth/oidc/callback`, `POST /auth/identity/match` |
| Dashboard | `GET /dashboard/summary`, `GET /dashboard/activity`, `GET /dashboard/security` |
| Users | `GET/POST /users`, `GET/PATCH /users/[id]`, `POST /users/[id]/{activate,deactivate,suspend}`, `GET/POST /users/[id]/roles`, `DELETE /users/[id]/roles/[roleId]`, `GET /users/[id]/identities`, `POST /users/[id]/identities/link`, `DELETE /users/[id]/identities/[identityId]`, `GET /users/[id]/sessions`, `POST /users/[id]/sessions/revoke` |
| Provisioning | `POST /provisioning/imports/{validate,preview,commit}`, `GET /provisioning/imports`, `GET /provisioning/imports/[id]`, `GET /provisioning/imports/[id]/errors`, `POST /provisioning/bulk-update/{preview,commit}`, `POST /provisioning/sync/{preview,commit}` |
| Roles | `GET/POST /roles`, `GET/PATCH /roles/[id]`, `GET/POST/PUT/DELETE /roles/[id]/permissions`, `GET /roles/[id]/users`, `GET /permissions` |
| Providers | `GET/POST /providers`, `GET/PATCH /providers/[id]`, `POST /providers/[id]/{enable,disable,test-connection,validate}` |
| Sessions | `GET /sessions` (`?status=`, returns `{ items, total, filtered }`), `POST /sessions/[id]`, `POST /sessions/revoke-all` |
| Audit | `GET /audit/events` (`?type=`, `?target=`, `?actor=`), `GET /audit/events/[id]`, `GET /audit/export` |
| Settings | `GET/PATCH /settings` |

Every mutating route validates its body with a Zod schema from `schemas.ts` and returns
`validationError(...)` with the issue list on failure. Dynamically segmented handlers use the
Next 16 signature:

```ts
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // ...
}
```

### 3.2 Authorization

The IAM module is a **capability of the existing administrative roles**, not a new organizational
role. No role was added to `src/lib/roles.ts`; the grant table is keyed by the role strings already
registered there, and every other role resolves to an empty grant list.

| Surface | Capability | Sysadmin | Admin | Everyone else |
|---|---|---|---|---|
| Overview, user directory, role/user read | `view_users` | Full | Full | — |
| Account lifecycle (create, edit, suspend, activate, link) | `manage_users` | Full | Full | — |
| Provisioning | `provision_users` | Full | Full | — |
| Imports & sync | `manage_imports` | Full | Full | — |
| Roles — create / edit | `manage_roles` | Full | — | — |
| Permission grants | `manage_permissions` | Full | — | — |
| Providers — read | `view_providers` | Full | — | — |
| SSO / provider configuration | `manage_sso` | Full | — | — |
| Provider diagnostics | `diagnostics` | Full | — | — |
| Sessions — read | `view_sessions` | Full | Read-only | — |
| Sessions — revoke | `revoke_sessions` | Full | — | — |
| Audit — read | `view_audit` | Full | Read-only | — |
| Audit — export | `export_audit` | Full | — | — |
| IAM settings | `manage_settings` | Full | — | — |

Enforcement is server-side: `withIamAuth(permission, handler)` in `src/lib/identity/authz.ts`
resolves the app session (`requireAuthenticatedUser`), returns `401 UNAUTHORIZED` without one and
`403 FORBIDDEN` without the capability, then hands the actor to the handler so audit events record
the person who acted. The permission-filtered sidebar and the page-level
`IdentityRouteGuard` are UX only. The sidebar is also filtered on the sysadmin/admin console
surfaces: sysadmin sees all ten IAM entries, admin sees Overview, User Directory, User
Provisioning, Import History and Audit History.

Permutations are covered by `tests/unit/identity-authz.test.ts` for every registered role
(sysadmin, admin, principal, hod, faculty, staff, student, operator, …) — non-privileged roles get
403 on a representative read and write.

### Permission identifiers

Reused from the existing catalogue in `mock-data.ts`: `view_users`, `manage_users`,
`provision_users`, `view_providers`, `manage_sso`, `diagnostics`, `view_audit`, `export_audit`,
`view_sessions`, `revoke_sessions`. Added: `manage_imports`, `manage_roles`, `manage_permissions`,
`manage_settings`. Nothing was renamed.

## 4. Data model (mock entities)

`InstitutionalUser` — `id`, `institutionalId`, `email`, `fullName`, `role`, `department`,
`designation`, `user_type`, `status`, `academicYear`, `phone`, `externalReference`, `lastLoginAt`,
`createdAt`, `updatedAt`.

`AccountStatus` is `active | inactive | suspended | pending_approval | provisioned | deactivated`.

Related entities: `ExternalIdentity` (provider, `externalSubject`, `verifiedEmail`, link status),
`IdentitySession` (masked session id, device, browser, activity / expiry, status), `Role` +
`Permission`, `IdentityProvider`, `ImportBatch`, `AuditEvent`.

## 5. Domain events

The bus is a small typed pub/sub in `src/lib/identity/events.ts` — deliberately **not** window
events and **not** a global store.

| Event | Emitted when |
|---|---|
| `identity.user.created` | A user is provisioned |
| `identity.user.updated` | Profile / status fields change |
| `identity.user.activated` / `.deactivated` / `.suspended` | Lifecycle transitions |
| `identity.user.role.assigned` / `.removed` | Role membership changes |
| `identity.external_identity.linked` / `.unlinked` | External identity changes |
| `identity.authentication.succeeded` / `.failed` | Mock login outcomes |
| `identity.session.revoked` | Single session or revoke-all |
| `identity.import.started` / `.completed` / `.failed` | CSV commit lifecycle |
| `identity.provider.updated` / `.validated` | Provider configuration changes |

Every event carries `eventId`, `eventType`, `timestamp`, `actorId`, `targetId`, `correlationId`,
`payload`, and `source`. Subscriber exceptions are caught so one bad listener cannot break a write
path or starve other listeners; `subscribeAll` is backed by a dedicated wildcard set so it also
receives event types registered later.

### Reactivity — what is real and what is not

The event bus is **in-process and server-side**. A browser client cannot receive an event across
the network, so UI "reactivity" today comes from:

1. an explicit `reload()` / refetch after each successful mutation, and
2. Zustand cache invalidation when the client-side store observes an event in the same process.

There is no SSE or websocket channel in this module yet. Multi-client live updates are future work
and should not be described as working. Also note that `bindIdentityEvents()` keeps a module-global
subscription list, so repeated mounts unsubscribe each other; it is safe for the current
single-shell usage but should become a reference-counted binding before it is used in several
independent subtrees.

## 6. Seed data (deterministic)

`seedDataset()` builds, with no randomness:

- 30 users — 16 students, 6 faculty, 5 staff, 3 admin — across departments, with a mix of
  `active`, `provisioned`, `pending_approval`, `suspended`, and `inactive` states.
- 8 sessions tied to active users, with `active`, `expired`, and `revoked` statuses.
- External identities in `linked`, `unlinked`, and `conflict` states, so the link / unlink and
  matching paths have real rows to render.
- Providers, roles with permission and assignment counts, permissions grouped by category, and
  import batches.

Because the seed is deterministic, screenshots and tests are reproducible.

### Dataset sizes

`datasetForSize()` (`src/lib/identity/scenarios.ts`) scales the base 30-record
seed deterministically to three sizes — **small** (30, the raw seed), **medium**
(120), and **performance** (400). Scaling replicates + renumbers the type
blocks, keeps every `id` and `email` unique, and grows import/audit history
proportionally. No randomness, so a given size always yields the same records.

### Mock scenarios (blueprint §11)

The module ships a controllable, deterministic failure & success simulator —
`src/lib/identity/scenarios.ts` + `GET /api/v1/identity/scenarios` +
`/identity/scenarios` (Diagnostics, Security group). Twelve named scenarios:

| # | Scenario | Outcome | Code |
|---|----------|---------|------|
| 1 | Successful Google login | success | `OK` |
| 2 | Unknown Google account | failure | `UNKNOWN_ACCOUNT` |
| 3 | Inactive institutional account | failure | `ACCOUNT_INACTIVE` |
| 4 | Suspended account | failure | `ACCOUNT_SUSPENDED` |
| 5 | Missing email | failure | `MISSING_EMAIL` |
| 6 | Duplicate institutional email | failure | `DUPLICATE_EMAIL` |
| 7 | Identity linking conflict | conflict | `IDENTITY_ALREADY_LINKED` |
| 8 | Successful CSV import | success | `OK` |
| 9 | Partial import failure | failure | `PARTIAL_REJECTED` |
| 10 | Bulk user update | success | `OK` |
| 11 | Session revocation | success | `OK` |
| 12 | Provider connection failure | failure | `PROVIDER_UNAVAILABLE` |

Each scenario mirrors the guards the real service layer enforces
(`services.ts`): verified-email match, single-link-per-subject,
active-status gating. The endpoint is read-only (`view_users`), so it never
mutates the live directory — it only simulates.

## 7. Tests

`tests/unit/identity.test.ts` covers event-bus delivery isolation and event shape, correlation ids,
user listing / filtering, creation, suspension, import commit behaviour, mock-login rejection for
unknown and inactive accounts, and schema validation.
`tests/unit/identity-authz.test.ts` covers the permission matrix for every registered role, the
`withIamAuth` contract (401 / 403 / actor threading / cookie auth / authenticated-only routes), and
route-level allow/deny for admin and sysadmin.
`tests/unit/identity-scenarios.test.ts` covers the §11 scenario engine: the 12-scenario catalog,
deterministic dataset scaling (30 / 120 / 400, unique ids + emails), per-scenario outcome + code
stability, duplicate-email detection, and full-suite idempotence.

## 8. Known limitations

- Mock identity login: `GET /auth/session` returns a fixed `usr-admin-001` record. The module is
  still gated by the real Gate Monitor session, but its own login is not authentication. See
  `security.md`.
- Capabilities are role-wide, not scoped per department or campus; the mock repositories do not
  model data-level scoping.
- In-memory repositories: state resets on server restart and is per-process.
- Role permission grants come from a fixed seed map, not a real grant table.
- Directory sync (`/provisioning/sync/*`) is an explicit, honest no-op while no IdP is connected.
- Overview's linked / unlinked cards deep-link to `/identity/sso`, because the users API has no
  `linked` filter yet.
- User detail resolves its `id` from `usePathname()` rather than reading Next route params.
