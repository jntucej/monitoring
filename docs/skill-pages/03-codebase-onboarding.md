# Skill Page 3/4 — Codebase Onboarding (applied to jntucej/monitoring)

Applying the `codebase-onboarding` skill (recon → architecture map → entry
points → conventions → starter guide) to this repo, which is **large,
multi-role, and already heavily documented** — so the onboarding task is
*synthesis*, not discovery.

## Phase 1 — Reconnaissance (already run, anchors recorded)

| Signal | Finding |
|---|---|
| Package manifest | `package.json` → `mycampus@1.0.0`, 44 direct deps |
| Framework | Next.js (App Router) — `next.config.*`, `src/app/**` |
| Entry points | `src/app/` (613 `page.tsx`), `src/app/api/` (1060 `route.ts`), `worker/` (ops-agent), `rust/` (protected-host baseline) |
| Top-level dirs | `src/`, `tests/`, `docs/` (30+ files), `worker/`, `rust/`, `packages/admin-console-kit/`, `scripts/` |
| Tooling | `tsconfig.json`, `jest.config.js` (+ `tests/gate/jest.config.mjs`), `playwright.config.ts`, `vitest` (for `tests/ai`), `.eslintrc`-style lint, `docker-compose` |
| Role model | 36 roles + 1 legacy; 25 with dedicated UI; tiered (sysadmin 100 → admin 80–90 → principal 60 → …) |
| Existing agent guide | `CLAUDE.md` = `@AGENTS.md` = a 9-line auto-generated "this is not the Next.js you know" warning. **Not a real onboarding guide.** |

## The gap this skill closes

The repo has *a lot* of docs (role-audit, security, runbooks, 30+ `docs/*.md`)
but **no single entry-point onboarding map** — a new dev (or an agent) has to
read 10+ files to know where to start. `CLAUDE.md` is just the Next.js
caveat. The onboarding deliverable is a **starter `CLAUDE.md` / `ONBOARDING.md`**
that synthesizes the scattered docs into one navigable map.

## Phase 2–4 — What the onboarding guide must contain

1. **Architecture map (30 lines):** the 3 layers — Web App (`src/app`, App
   Router, role shells in route groups `(admin)/(student)/(approver)/
   (sysadmin)`), Server (`src/server/` services + `src/app/api/` BFF routes,
   `withApiChain`/`withMutationGuard` auth wrappers), Ops (`worker/`
   ops-agent + `rust/` protected-host). One paragraph each.
2. **Key entry points (the 5 files to open first):**
   - `src/app/layout.tsx` + `src/app/(admin)/admin/layout.tsx` (shell).
   - `src/lib/api-chain.ts` + `src/lib/mutation-guard.ts` (the auth choke
     points — *every* route goes through these; understand them before
     writing a route).
   - `src/lib/authContext.ts` + `src/middleware/authorization.ts` (JWT →
     `AuthContext`, trusted-header rewrite).
   - `src/stores/authStore.ts` (client role/session state).
   - `tests/gate/jest.setup.ui.ts` (the test-env shims — why `structuredClone`
     / `TextEncoder` / heroui ESM needed the `transformIgnorePatterns` fixes).
3. **Conventions (the rules that bite):**
   - Routes are wrapped in `withApiChain`/`withMutationGuard` — never export a
     raw `GET`/`POST` (that's the ADM-B2-02 class of bug).
   - Self-scope by `auth.userId`, never a client `studentId`/`userId` param
     (the STU-S1 class of bug).
   - Student app gets ~80% of effort (8-pillar rule); a page missing any pillar
     is incomplete.
   - Test env: `jose`, `@heroui`, `@aws-sdk` are ESM — they live in
     `transformIgnorePatterns`; don't "clean up" the list.
4. **Starter `CLAUDE.md`** (the actual deliverable): replace the 1-line
   `@AGENTS.md` with a real onboarding CLAUDE.md that *includes* the
   auto-generated Next.js warning (don't delete it — `next dev` re-adds it)
   plus the architecture map + entry points + conventions above.

## Per-page verification checklist
- [ ] The CLAUDE.md/ONBOARDING.md references only files that exist (spot-check
      each path with `ls`/grep — no dead links).
- [ ] The 5 entry-point files named are the ones a new dev actually needs
      (cross-check against the role-audit FINAL report's "deepest strengths").
- [ ] Conventions section cites a *real* commit/finding (e.g. ADM-B2-02, STU-S1)
      so the rule has teeth, not just prose.
- [ ] `next dev`'s auto-added Next.js block is preserved in the new CLAUDE.md
      (the AGENTS.md caveat says removing it just re-creates the change).

## What this page is NOT
- Not re-documenting the 30 existing `docs/*.md`. It's a *map to them* + the
  5 entry points + the 4 conventions that actually bite. Verify every referenced
  path exists before push.
