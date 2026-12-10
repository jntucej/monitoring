---
name: hermetic-nextjs-route-testing
description: "Test Next.js routes with DB calls via jest mocks."
version: 0.1.0
author: Hermes Agent
license: MIT
platforms: [macos, linux]
metadata:
  hermes:
    tags: [nextjs, jest, testing, hermetic, api-routes, postgres, mocking, transaction]
    related_skills: [tdd-workflow, database-migrations]
---

# Hermetic Testing for Next.js API Routes with Postgres

Unit-test Next.js route handlers that call a shared DB pool (`query`, `withTransaction`) without a live database, by mocking the pool module and scripting results in the exact call order the route issues them.

## When to Use

- The route imports `query` / `withTransaction` from a shared lib (e.g. `@/lib/postgres`)
- The route's response status depends on multiple sequential DB results (refresh rotation: UPDATE → SELECT → [INSERT | revoke])
- You want a hermetic jest test under `--selectProjects node` or a Vitest test (`npx vitest run <file>`) with no DB dependency

## Core Rules

1. **Route both `query` and `withTransaction` through one mock (`jest.fn` or `vi.fn`).** The real pool's `client.query` IS the pool's `query`, so `withTransaction` should call `fn({ query })` where `query` is the same mock. This lets you script all DB calls in one flat array. Never give `withTransaction` its own fake client unless you maintain a 2D results array. For Vitest, hoist `const mockQuery = vi.fn()` above `vi.mock("@/lib/postgres", () => ({ query: (...args: unknown[]) => mockQuery(...args) }))` before importing the route or helper under test.

2. **Re-script the array at the top of every `it` block.** `jest.clearAllMocks()` in `beforeEach` resets `mockImplementation`. A script set up in `beforeAll` is lost on the first `beforeEach` run.

3. **Count the route's exact call sequence before building the script.** Variable-branch paths (reuse vs. success) issue different numbers of queries. A script that's too short silently returns `{ rows: [], rowCount: 0 }` for unscripted calls, producing the wrong status code with no error. `Cannot read properties of undefined (reading 'X')` on a destructuring line inside the route means the SELECT result was consumed by the wrong call position — off-by-one in the script.

4. **Run the full test shard, not just the new file.** A new mock can break an existing test file that imports the same pool lib. The signal that all mock shapes line up is the whole shard green, not the one file you added.

## Mocking Pattern

```ts
// pool module — single shared jest.fn
//
// TWO valid shapes, pick based on how the route consumes withTransaction:
//
// SHAPE A (route calls withTransaction(fn) and fn uses client.query):
//   The jest.mock factory runs before `import` binding, so capture the mock
//   in a closure variable; withTransaction reads it lazily at call time.
//   `jest.requireActual` inside the factory returns the REAL pool — that
//   reintroduces the database the test is escaping. `require` is not
//   defined in the ts-jest ESM module scope. Use the closure getter.
//
//   let mockQuery: jest.Mock;
//   jest.mock('@/lib/postgres', () => ({
//     get query() { return mockQuery; },
//     withTransaction: async (fn: any) => fn({ query: mockQuery }),
//   }));
//   mockQuery = jest.fn();
//   // ... route's withTransaction calls receive { query: mockQuery } —
//   // all calls (top-level and in-transaction) flow through one flat
//   // scriptQueries() array.
//
// SHAPE B (route calls withTransaction directly and the real pool's
//   client.query is NOT the same function as pool.query — e.g. the pool
//   wraps BEGIN/COMMIT and hands out a raw pg client):
//   Mock withTransaction as its own jest.fn and drive it with
//   mockImplementationOnce(fn => fn(fakeClient)) in the test body.
//   fakeClient.query is a separate jest.fn that shifts from its own
//   results array, INDEPENDENT of the top-level query mock. Never reuse
//   the top-level scriptQueries array for in-transaction calls in this
//   shape — the call count will be wrong.
//
// Before writing the mock, read the route: if `await withTransaction(
// async (client) => { await client.query(...) })` is present, it's
// Shape B. If the route only ever calls `query(...)` at top level and
// the real pool's withTransaction just wraps it, it's Shape A.
let mockQuery: jest.Mock;
jest.mock('@/lib/postgres', () => ({
  get query() { return mockQuery; },
  withTransaction: async (fn: any) => fn({ query: mockQuery }),
}));
mockQuery = jest.fn();

// auth helpers — fixed payloads per test
jest.mock('@/lib/auth-token', () => ({
  verifyRefreshToken: jest.fn(),
  signAccessToken:  jest.fn(async () => 'at_minted'),
  signRefreshToken: jest.fn(async () => 'rt_minted'),
}));

// flat script helper
function scriptQueries(results: Array<{ rows: any[]; rowCount: number }>) {
  (query as jest.Mock).mockImplementation(async () =>
    results.shift() ?? { rows: [], rowCount: 0 }
  );
}

// per-test:
const mockAuth = jest.requireMock('@/lib/auth-token');
mockAuth.verifyRefreshToken.mockResolvedValue({ sub: 'user-1', role: 'operator' });
scriptQueries([
  { rows: [{ id: 'user-1', status: 'ACTIVE', session_version: 1 }], rowCount: 1 },  // users lookup
  { rows: [], rowCount: 0 },                                                       // UPDATE consume (0 = not found)
  { rows: [graceRow], rowCount: 1 },                                                // SELECT existing
  { rows: [], rowCount: 1 },                                                       // INSERT new session
  { rows: [], rowCount: 1 },                                                       // UPDATE successor_hash
]);
const res = await refreshPOST(makeReq(token));
```

## Request Shim

Reuse the existing NextRequest helper in the test tree — do not re-create it:

```ts
import { NextRequest as ShimNextRequest } from '../helpers/next-server';
function makeReq(token: string) {
  return new ShimNextRequest('http://x/api/auth/refresh', {
    method: 'POST',
    cookies: { refresh_token: token },
    headers: { 'content-type': 'application/json' },
  }) as any;
}
```

## Verification

```bash
npx jest --config tests/gate/jest.config.mjs --selectProjects node \
  tests/gate/auth/refresh-grace-reuse.test.ts
# then the full shard:
npx jest --config tests/gate/jest.config.mjs --selectProjects node
```
