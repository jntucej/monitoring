---
name: monitoring-dashboard-qa
description: "Use when QA-ing UCEJ monitoring dashboards per role."
version: 1.0.0
author: akarsh
license: Apache-2.0
platforms: [macos]
metadata:
  hermes:
    tags: [qa, dashboard, browser, monitoring, ucej, commit-hygiene, git]
    homepage: https://monitor.ucej.in
    related_skills: [gate-server, computer-use, e2e-testing]
---

# Monitoring Dashboard QA + Commit Hygiene

## When to Use

Reach for this skill when:
- The user asks to "test all the dashboards" / QA the UCEJ gate-monitoring app
  per role (admin, supervisor, student variants).
- The user hands over per-role login credentials and wants a dashboard report.
- You are adding new files to the `monitoring` repo and the working tree is
  dirty with unrelated changes.

Class of task: log into the live gate-monitoring app as each role, verify the
rendered console (route, headings, nav, theme, role-specific routing), and write
a QA report — OR add new files to the `monitoring` repo while the working tree
is full of unrelated dirty changes. Server-side (SSH/deploy) QA lives in the
`gate-server` skill; this one is the **browser + git** side.

## 1. Dashboard QA (browser)

**Tool choice:** use `browser_exec` (real headless Chromium), not
`computer_use`/CUA, for page content. CUA is for native apps + browser
chrome only. The user may still say "use my CUA" meaning "drive my machine" —
the reliable path for DOM-level dashboard QA is the browser tool; note the
switch if the user explicitly wants a pixel capture instead.

**Procedure (one role per pass):**

1. **Break any sticky session first** — open a fresh tab: `new_tab("https://monitor.ucej.in/login")`. The app's session cookie is **HttpOnly + sticky**: `/api/auth/logout` (even when it returns 200) and `document.cookie` clearing do **not** evict it — after any login, the next `goto_url("/login")` just redirects back into the still-logged-in account's console. A new tab (isolated cookie jar) is the only reliable reset between accounts. Do this before the *first* login too, so you start clean.
2. `goto_url("https://monitor.ucej.in/login")`, `wait_for_load()`.
3. Read the form once: `#identifier` (username/roll) + `#password`, submit is
   `button[type=submit]`.
4. **Force the input values** — `fill_input` often silently no-ops on this login page (fields read empty at submit time, so the form bounces back to `/login` with no error and you misdiagnose it as a bad credential). Set the native value + dispatch React events via JS, then verify the value actually landed **before** submitting:
   ```js
   (()=>{ function setVal(sel,val){ const el=document.querySelector(sel);
     const d=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value');
     d.set.call(el,val); el.dispatchEvent(new Event('input',{bubbles:true}));
     el.dispatchEvent(new Event('change',{bubbles:true})); }
     setVal('#identifier', <IDENT>); setVal('#password', <PWD>); }())
   ```
   Then `js("({id:document.querySelector('#identifier').value, pwLen:document.querySelector('#password').value.length})")` — only submit if `id` matches.
5. Click submit, `wait_for_load()`, **wait ~3-4s** — dashboards render lazily;
   an immediate capture can show an empty route.
6. Verify via a `js(...)` read: `location.href`, `h1/h2/h3` text, nav links,
   `document.documentElement.getAttribute('data-theme')`, and any role-specific
   markers (e.g. sakuga controls for female students, day-scholar vs hosteller
   dashboard title).
7. **Disambiguate a bounce to `/login`.** If the submit lands back on the
   login page, read the inline alert: `js("[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent.trim())")`:
   - `"Invalid username or password"` → the credentials are wrong / account not seeded. **Do NOT conclude "session hijack"** without re-confirming from a fresh tab — a sticky session from a prior account masquerades as this exact symptom.
   - `"Account is DISABLED"` → account exists but is admin-disabled; report as a distinct finding, not a credential failure.
   - No alert + you just came from another login → you never cleared the session; go back to step 1.
8. Record pass/fail against that role's expectation. For the next role, go
   back to step 1 (new tab), never just a `goto_url` in the same tab.

**Credentials are user-supplied per task** (see `computer-use` "Credentials in
web/dashboard QA"). Do not persist them to memory, files, or chat.

**Multi-account runs:** with 15+ roles, batch 3–4 per `browser_exec` call but
always keep the new-tab reset + forced-fill + verify-before-submit steps per
account. A `js("document.querySelector('button[type=submit]').click()")` on a
page that is still mid-transition can throw — wrap the submit in a guard or
re-check `location.pathname` first.

**Theme/routing checks that recur:**
- Male day-scholar → graphite theme, **no** sakuga VFX.
- Female student → sakuga theme + SakugaControls must be present.
- Hosteller → hosteller dashboard (curfew/residence), not day-scholar.
- A hosteller landing on a "DAY SCHOLAR DASHBOARD" or a female student with no
  sakuga element is a **routing/theme bug** — flag it, don't paper over it.

## 2. The QA report

Write to `docs/dashboard-qa-report-<YYYY-MM-DD>.md` in the repo. One section
per role: identifier, landed route, headings, nav, theme, visible content, and
a verdict. End with a summary table (Role | Identifier | Dashboard | Theme |
Verdict) and a **Blocker/Anomaly** section for any fail. The user expects the
report, not just a chat summary.

## 3. Committing new files to `monitoring` (dirty tree)

The `monitoring` working tree is frequently full of unrelated modified/deleted
files (dozens). **Never** `git add .` or commit the tree as-is.

- Copy the source files into their destination, then `git add` **only the
  explicit paths**: `git add docs/plan/gate-monitoring/foo.tsx docs/…/bar.html`.
- Verify the staged set first: `git status --porcelain | grep '^A'` should show
  exactly your files.
- Commit, then confirm the unrelated dirty count is unchanged:
  `git status --porcelain | wc -l` before and after.
- Push to the current branch (often `fix/ui-standardization-and-polish`).

**Where new design/spec artifacts go:** `docs/plan/gate-monitoring/` — that is
the gate-monitoring implementation-plan dir. A standalone self-contained
`export default App()` .tsx or recreation .html is a spec artifact, not wired
source; commit it there and note in the message it is "not yet wired into
src/".

## 4. Pitfalls

- **Lazy render:** first `page_info()` after login often shows the right route
  but zero headings/nav. Always wait ~3-4s and re-capture before judging a
  dashboard "empty".
- **Dirty-tree commit:** a plain `git add -A` drags in 50+ unrelated changes.
  Explicit pathspec, staged-set verification, and before/after dirty-count are
  the three guards.
- **Confusing CUA with browser:** page content → `browser_exec`; native apps /
  browser chrome → `computer_use`. Don't CUA a DOM you can read in JS.
- **Over-generalizing a fail:** a wrong dashboard title or missing theme is a
  real app bug to report, not something to "fix" in the QA pass.
- **Sticky HttpOnly session masquerades as bad credentials:** after any
  successful login, `goto_url("/login")` in the *same tab* redirects back into
  that account's console. `/api/auth/logout` returns 200 but does not clear
  the HttpOnly cookie; `document.cookie` clearing can't touch HttpOnly
  either. The symptom is "next account's login bounces to `/login` with the
  previous account's console title still in the DOM". **Reset with
  `new_tab(url)` (fresh cookie jar) before every account, or before the first
  login.** This is why a FACULTY/STAFF/OPERATOR retest after a WORKER/PARENT
  session initially looked like a credential failure when it was session
  hijack — clean retest proved the credentials were genuinely rejected.
- **`fill_input` no-ops on the login page:** the helper can silently fail to
  land a value (the React/Next hydration timing means the input's value
  property stays empty even after the call). Verify with
  `js("document.querySelector('#identifier').value")` **before** clicking
  submit; if empty, fall back to the forced native-setter + `input`/`change`
  dispatch shown in step 4 of §1.
- **A bounce to `/login` with no visible alert is ambiguous:** re-read
  `[role=alert]` after the redirect. "Invalid username or password" and
  "Account is DISABLED" are two different findings — a disabled account is not
  a credential problem, and conflating them misreports the blocker.
- **`js(...).click()` on a transitioning page throws:** after a forced-fill
  submit, the next `js` call can hit a page that is mid-navigation and the
  prototype getter throws (`'set' on 'HTMLInputElement.prototype'` no longer
  resolvable). Guard: check `location.pathname === '/login'` and re-run the
  forced fill before re-clicking.

## 5. Local dev login-loop (browser bounces back to /login)

When the user runs the app locally (`npm run dev` on :3000) and login
"succeeds" but the browser keeps redirecting to `/login`, the cause is almost
always the **client-side zustand persist race**, not the API:

- `login()` stores the JWT in `sessionStorage` (`auth.token`) and sets
  `authenticated: true` in-memory, but the `persist` middleware writes
  `authenticated` to `localStorage` (`mycampus-auth`) asynchronously.
- On the full-page navigation to `/admin`, the fresh page rehydrates from
  `localStorage` where `authenticated` is still `false` (stale), so
  `onRehydrateStorage` computes `authenticated = Boolean(token && false)` =
  `false` → `AuthGuard` 302s back to `/login`.
- **Verify the API layer first** with `curl` (login → session with Bearer
  token). If both return `success: true`, the server is fine and the bug is
  the client persist race — do not chase DB columns or JWT secrets.
- The server-side 500s that *look* like auth failures are missing-column
  errors in `/api/auth/session` (see `campus-os-erp-delivery` local DB gaps).
  Check `.next/dev/logs/next-development.log` for `Auth:Session] Error:
  column "..." does not exist` to disambiguate a real 500 from the client
  race.
