# Baseline (sa-2)

## Test baseline
- `npx jest tests/gate --silent`: **55 suites, 303 tests — all passed** (6.85s).
- `npx tsc --noEmit`: **119 errors total**, all in:
  - src/components/sysadmin/BastionSysAdminDashboard.tsx (107)
  - src/components/sysadmin/SentinelSysAdminDashboard.tsx (12)
  - No errors in touched-area (gate/auth/lib) files.

## Mock-pinning tests
- GlassContext mocks (fake glass context): tests/gate/ui/scan-viewfinder.test.tsx, tests/gate/ui/operator-stats.test.tsx, tests/gate/integration/gate-desk-flow.test.tsx
- Repo-level mock helpers: tests/gate/helpers/mocks.ts (installRepoMocks) used across gate service/route tests; tests/gate/helpers/fixtures.ts (TEST_OPERATOR/STUDENT/GATE/SCAN) pin fake UUIDs/values.
- No direct imports of src/lib/mockData in tests. src/lib/mockData.ts (MockDataGenerator) consumed only by src/lib/websocket.ts (mockMode/isMockFallback). Tests relying on websocket mock data may need updates if migration removes mock generator.

## Auth model
- Token: HS256 JWT via jose. Signing key from AUTH_JWT_SECRETS (kid:secret ring) or legacy AUTH_JWT_SECRET (kid "legacy"). verifyAccessToken validates. Claims include sub/id, role, account_status, session_version, etc.
- Routes wrapped by withApiChain: auth "user" (default) runs withAuthorization → withRateLimit (user-scoped) → CSRF → body validation → handler. auth "none" for public (only login observed) runs IP/key rate-limit.
- requiredRole/requiredPermission passed to withAuthorization; resolveEffectiveRole may adjust role. Self-scope checks in authContext (getUserRowCached, session_version compare).
- Rate-limit: withRateLimit user-scoped via verified x-user-id (authenticated) or IP/key (public).
- Trusted headers: withAuthorization injects x-user-id/x-user-role/x-user-email after JWT verify; routes read these (trusted within process). Some routes default role to "sysadmin"/"principal" when header missing — flag below.
- SSE endpoints: occupancy/stream, chat/groups/[groupId]/stream (read token from query/cookie since EventSource can't set Authorization). Need auth review during migration.

## Security flags
- x-user-role trust with fallback defaults: src/app/api/parents/route.ts:58, config/navigation/route.ts:87, config/roles/route.ts:61, admin/ldap/sync/route.ts:12, admin/alerts/rules/route.ts:39, admin/tables/route.ts:10, passes/[passId]/route.ts:71 default "principal". If reached without withAuthorization, role spoofing risk. Verify these routes are wrapped.
- SSE token in query string (occupancy/stream, chat stream) may leak via logs/referrer — review.
- ~648 routes do not use withApiChain (legacy withAuthorization/withRateLimit direct); migration should standardize. Many under src/app/api/principal/*, faculty/*, caretaker/*, mess/*, home/*.
- Mock fallback in websocket.ts (isMockFallback/mockMode) could mask real data absence in UI.