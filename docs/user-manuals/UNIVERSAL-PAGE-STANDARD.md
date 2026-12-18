# Universal Page Standard — JNTUH CEJ Campus Portal

**Status:** v1 (audit of public + auth + legal surfaces) · **Date:** 2026-12-18
**Scope of this pass:** public, authentication, legal, and exceptional-state pages.
Role consoles (student, faculty, hod, operator, staff, worker, caretaker, parent,
admin, sysadmin) are governed by their own workspaces and are out of scope here.

---

## 1. Audit Findings (existing architecture)

### Framework & routing
- Next.js App Router, `src/app/**` file-system routes, static + force-dynamic mix.
- Root `src/app/layout.tsx` owns global metadata, CSP nonce, PWA install prompt.
- Public marketing pages live in a `(home)` route group with their own
  `--home-*` dark Archway canvas; auth + legal pages use the light global
  graphite theme (`surface-card` / `bg-bg-surface` / `text-text-primary`).
- `src/app/loading.tsx` + per-route `loading.tsx` for skeleton states;
  `src/app/error.tsx` (root error boundary) and `src/app/global-error.tsx`
  (fatal/SSR) already exist.
- `src/app/not-found.tsx` — global 404 (Aquarium404 immersive state).
- `src/app/forbidden/page.tsx` — 403 state, client-side, uses `DrillDownNav`.

### Layouts found
| Layout | Where | Responsibility |
|---|---|---|
| Public marketing | `(home)/components/HomeRoot` + `HomeHeader`/`HomeFooter` | header/footer for `/` only |
| Auth (focused) | `login/page.tsx` (two-column cinematic card) | `/login` |
| Exceptional | `forbidden/`, `not-found.tsx`, `error.tsx`, `global-error.tsx` | 403 / 404 / 5xx |
| Authenticated app shell | `AuthGuard` + `DynamicHeader` + sidebar (per-console) | everything under role consoles |

### Missing routes (created in this pass)
| Route | Status before | Action |
|---|---|---|
| `/forgot-password` | forgot-password flow embedded inside `LoginForm` only; no standalone route | **created** |
| `/unauthorized` (401) | `reset-password` error path + API 401 envelope only; no dedicated page | **created** |
| `/session-expired` | session refresh loop in `authStore` silently re-login; no user-facing page | **created** |
| `/maintenance` | `src/lib/scheduled-jobs-data.ts` mentions maintenance jobs; no public page | **created** |
| `/offline` | `error.tsx` detects network errors inline; no standalone route | **created** |
| `/cookies` | referenced nowhere | **created** |
| `/account/export` | no export endpoint or page exists in `api/` | **created** (gated, requests export via `/support` ticket) |
| `/account/delete` | no deletion endpoint exists; DPDP deletion handled via DPO email per `/privacy` §5 | **created** (gated, routes to `/support` + DPO email) |
| HTTP status error routes (405/408/409/413/429/500/502/503/504) | not individually routed; `error.tsx` boundary covers 5xx client-side; API envelope carries codes | **documented** — see §5; not created as routes (Next.js App Router does not route on status code; `error.tsx` + `not-found.tsx` + API envelope are the correct layer) |

### Theme rule for new pages
All new public/legal/exceptional pages use the **light global theme**
(`bg-bg-base`, `surface-card bg-bg-surface`, `text-text-primary`) to match
`/privacy`, `/terms`, `/about`, `/help`, `/bootstrap`, `/reset-password`.
The dark Archway canvas is reserved for `/` and `/login` only.

---

## 2. Universal Mandatory Page Baseline

Every application in this family ships these pages. Pages marked **(auth)**
require a valid session; the rest are public.

### A. Authentication & Identity
| Page | Route | Notes |
|---|---|---|
| Sign in | `/login` | two-column cinematic card; dark Archway canvas |
| Forgot password | `/forgot-password` | email form → `/api/auth/reset-password` |
| Reset password | `/reset-password?token=` | one-time token; light theme |
| Account activation (first login) | `/bootstrap` | unique ID + activation code + password set |
| Session expired | `/session-expired` | explains re-auth; links to `/login` |
| Access denied (401) | `/unauthorized` | distinct from `/forbidden` (403) |
| Forbidden (403) | `/forbidden` | pre-existing; role-scoped message |

### B. Core (authenticated)
Already exist under role consoles: `/settings`, `/settings/password`,
`/settings/notifications`, `/support`, `/help`. Not recreated here.

### C. Legal & Compliance
| Page | Route | Public? |
|---|---|---|
| Privacy policy | `/privacy` | yes (pre-existing) |
| Terms of service | `/terms` | yes (pre-existing) |
| Cookie policy | `/cookies` | yes (created) |
| About the portal | `/about` | yes (pre-existing) |
| Data export | `/account/export` | auth — requests via support ticket |
| Account deletion | `/account/delete` | auth — requests via support ticket + DPO email |

### D. Exceptional States
| State | Where it lives |
|---|---|
| 404 (unknown route) | `src/app/not-found.tsx` (global, pre-existing) |
| 403 | `/forbidden` (pre-existing) |
| 401 | `/unauthorized` (created) |
| 500 / render error | `src/app/error.tsx` boundary (pre-existing) |
| Fatal / SSR crash | `src/app/global-error.tsx` (pre-existing) |
| Network offline | `/offline` (created) — links from `error.tsx` retry path |
| Planned maintenance | `/maintenance` (created) — served by ops, not auto-routed |
| Session expired | `/session-expired` (created) |

> HTTP status codes 405/408/409/413/429/502/503/504 are **API envelope codes**
> in this application (`src/lib/apiErrors.ts`), not page routes. They surface in
> the API `{ success: false, error: { code, message } }` envelope and are
> rendered by `friendlyApiError()` in the consuming client. There is no Next.js
> App Router mechanism to register routes per status code; the correct layer is
> the API envelope + `error.tsx` boundary. Do **not** create `/404`, `/500`,
> etc. as directory routes — that would shadow the real `not-found.tsx` and
> `error.tsx` handlers.

---

## 3. Layout Contracts

### L-1 · Auth layout (focused)
- `min-h-[100dvh]` grid, `bg-bg-base` canvas.
- `ContextSituationBar` for role/purpose/status context (used by
  `/reset-password`, `/forgot-password`, `/session-expired`, `/unauthorized`).
- `surface-card bg-bg-surface` container for the form.
- `DrillDownNav` at top for "Related Pages" links.
- No app sidebar, no console header.

### L-2 · Legal page layout (document)
- `mx-auto max-w-3xl px-4 py-12` centered column.
- Breadcrumb JSON-LD via `breadcrumbJsonLd()` + `organizationJsonLd()` script tags.
- `buildPageMetadata({ title, description, path })` for `<title>`.
- Numbered `<section>` blocks with `lucide-react` icon + `<h2>`.
- Back-to-home link at top (`<Link href="/">`).

### L-3 · Exceptional-state layout
- Full-viewport `min-h-dvh flex items-center justify-center bg-bg-base`.
- `ContextSituationBar` (roleLabel = "Exception", statusTone per severity).
- Recovery guidance: one primary action button + one secondary link.
- No technical stack-trace detail for ordinary users.

### L-4 · Maintenance / Offline (system)
- `min-h-dvh` centered; icon + title + ETA/contact line + retry or wait action.
- `noindex` via `NOINDEX_METADATA`.

---

## 4. Route Inventory (this pass)

| Route | Layout | Auth | Metadata | Status |
|---|---|---|---|---|
| `/login` | L-1 (dark) | public | `Sign in · COLLEGE.shortName` | pre-existing |
| `/forgot-password` | L-1 | public | `NOINDEX` | **created** |
| `/reset-password` | L-1 | public (token) | `NOINDEX` | pre-existing |
| `/bootstrap` | L-1 | public (invite token) | `NOINDEX` | pre-existing |
| `/session-expired` | L-1 | public (shows current session) | `NOINDEX` | **created** |
| `/unauthorized` | L-1 | public | `NOINDEX` | **created** |
| `/forbidden` | L-1 | auth-aware (client) | `NOINDEX` | pre-existing |
| `/privacy` | L-2 | public | indexed | pre-existing |
| `/terms` | L-2 | public | indexed | pre-existing |
| `/cookies` | L-2 | public | indexed | **created** |
| `/about` | L-2 | public | indexed | pre-existing |
| `/help` | L-2 | public | noindex | pre-existing |
| `/account/export` | L-1 (auth) | auth | `NOINDEX` | **created** |
| `/account/delete` | L-1 (auth) | auth | `NOINDEX` | **created** |
| `/maintenance` | L-4 | public | `NOINDEX` | **created** |
| `/offline` | L-4 | public | `NOINDEX` | **created** |

---

## 5. What was NOT created (and why)

- **`/404`, `/500`, `/502` … status-code routes** — Next.js App Router has
  no per-status-code route. `not-found.tsx` + `error.tsx` + API envelope are
  the correct layer. Creating `src/app/404/page.tsx` would shadow the global
  `not-found.tsx` handler and break deep-link 404s.
- **Data export / deletion API endpoints** — no `api/account/export` or
  `api/account/delete` route exists yet. The pages request these actions via
  a `/support` ticket (matching how `/privacy` §7 routes DPDP rights to the
  DPO). Adding the API routes is a separate backend task; the pages must not
  call non-existent endpoints.
- **Registration / OTP / 2FA / account-recovery routes** — not in scope for
  public+auth+legal; the activation flow is `/bootstrap` (invite code), not
  self-service registration.
- **Cookie consent banner** — the `/cookies` policy page documents what
  cookies are used; a consent-management UI is a separate feature and is not
  built here (the app is institutional, not ad-targeted).

---

## 6. Verification (run after this pass)

- `npx tsc --noEmit` → 0
- `npx eslint src/app/forgot-password src/app/session-expired src/app/unauthorized src/app/maintenance src/app/offline src/app/cookies src/app/account` → 0
- `npx next build` → 0; new routes appear in the build manifest as `ƒ` (dynamic) or `○` (static)
- No new webpack tracing warnings referencing the new files
