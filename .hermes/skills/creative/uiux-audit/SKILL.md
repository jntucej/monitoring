---
name: uiux-audit
category: creative
description: "Evidence-based read-only UI/UX audit of multi-role web apps."
version: "1.0"
author: "Hermes Agent"
license: "MIT"
metadata:
  hermes:
    tags: [uiux, audit, accessibility, responsive, design-system, frontend]
    related_skills: [click-path-audit, design-md, browser-qa, systematic-debugging]
---

# /uiux-audit — Large-scale, evidence-driven UI/UX audit

## When to Use

Trigger when the user asks for a **comprehensive UI/UX / design / accessibility audit** of an
existing, multi-route, multi-role web application and wants a structured findings register,
responsive + WCAG review, and a prioritized remediation roadmap — *audit-only*, no code changes
during the audit. Not for single-component fixes (use `/click-path-audit` or `/systematic-debugging`),
for authoring new design tokens from scratch (use `/design-md`), or picking a style for a one-off
artifact (use `/claude-design` / `/popular-web-designs`). For apps under ~20 pages, a single
`execute_code` + `browser_exec` pass is cheaper than the parallel-auditor machinery.

For an existing app with N roles × M routes, the audit is **read-only**, **evidence-gated** (every finding cites a file path, a code line, or a live-observation/screenshot), and **consolidated from parallel read-only subagents** into one findings register. Never mark untested pages as passed.

## Phase 0 — Recon (before dispatching anything)

1. **Framework + route map.** `find src/app -name page.tsx | wc -l` and read `scripts/role-inventory.json` if it exists (authoritative role → leaves contract; note `unclaimed` routes). Otherwise `find src/app -name route.ts -o -name page.tsx`.
2. **Existing design/a11y artifacts** the team already wrote — these are your baseline, not a rewrite target:
   - `docs/ux-panel-results.md` (UX-swarm panel report: per-role completion %, top pains)
   - `.github/skills/impeccable/reference/*.md` (team's own design skill)
   - `DESIGN.md`, `tailwind.config.{js,ts}`, `app/globals.css` or `:root` CSS custom properties (design tokens)
   - `scripts/verify-all-roles.ts`, `tests/a11y.spec.ts`, `tests/ux-preflight.spec.ts`
3. **Live instance reachability.** `curl -s -m 8 https://<prod>/ -o /dev/null -w '%{http_code}\n'`. Note which pages render publicly and which 302 → `/login?next=…` (client-side AuthGuard).
4. **Credentials.** `ls scripts/smoke-creds.json storage-state 2>/dev/null` — if creds are only on the remote host, you can only inspect the public shell + login + redirect behavior; do NOT attempt to log in. Note this as a coverage limit in the final report.

## Phase 1 — Evidence gathering (direct sweeps + bounded subagents)

Run deterministic static sweeps and the live 8-viewport probe **directly** before spawning subagents — they are faster, never hit iteration caps, and give exact file:line counts:

1. **Static code sweeps (`search_files`):**
   - **Token & class-name drift:** compare `globals.css` `@theme` tokens against component usage; use `search_files` for undefined shadcn/legacy tokens (`text-foreground`, `bg-primary`, `bg-muted`) and mangled Tailwind classes (`ringfocus-ring`, `focus:disabled:`, `hover:\s*hover:`).
   - **Shared primitives (`ui/button`, `ui/input`, `ui/modal`, `shell/*`):** check for `focus:outline-none` paired with a broken/missing ring class, custom-element/theme forks that drop `aria-invalid`/`aria-describedby`/`ref`/`variant`, mobile fixed elements overlapping headers, and drawers missing `aria-label`/focus-trap/focus-return.
   - **Fail-open nav & silent errors:** check sidebar `when(ctx)` predicates for `catch { return true }` (fail-open) and data loaders for `catch { /* ignore */ }`.
   - **Destructive actions:** use `search_files` for native `window.confirm(` / `confirm(` on high-risk ops (DB restore, delete, force-logout) instead of an accessible `Modal` with typed confirmation.
2. **Live 8-viewport DOM probe (single `browser_exec` call):** loop `cdp("Emulation.setDeviceMetricsOverride", width=w, height=800, deviceScaleFactor=1, mobile=(w < 768))` over `[320, 375, 430, 768, 1024, 1280, 1440, 1920]` on public/login routes and measure `scrollWidth > clientWidth`, `<44px` touch targets, `h1` count, `img` without `alt`, unlabeled inputs, and skip-link presence.

If the app is too large for direct reading alone, dispatch **waves of at most 3** bounded subagents (`delegate_task` caps at 3 concurrent children). Keep each subagent's scope tight (1–2 directories or ~10–15 files) so it finishes well before `max_iterations` and writes its output early.

Standard wave-1 split (adapt to the app):

| Auditor | Scope | Output |
|---|---|---|
| design-system | shared layout, design tokens, public shell + login, existing design artifacts | `evidence/design-system.json` + `evidence/public-shell.md` |
| top-pain roles | highest-completion-loss roles from `docs/ux-panel-results.md` + their login/AuthGuard | `evidence/top-pain.json` + `evidence/top-pain.md` |
| admin / sysadmin | largest, most complex UI surface (often the most recent additions: backup/maintenance/recovery) | `evidence/admin-sysadmin.json` |

Wave 2 (after wave 1 returns): student + guardian + parent portals, responsive @ 320/375/430/768/1024/1280/1440/1920, a11y (WCAG 2.2 AA).

**Each subagent task MUST include:**
- "READ-ONLY. Do not modify any source file. Do not commit. Do not push."
- The exact JSON path it writes to (under `~/.hermes/cache/uiux-audit/evidence/`).
- The live-prod URL + the instruction to **capture screenshots** of public surfaces but **NOT attempt to log in**.
- The output schema: `{id, route_or_component, file, defect, severity: P0-P3, evidence, fix, wcag_criterion?}`.
- An explicit severity rubric: P0 = security-exposure-in-UI or broken critical workflow; P1 = major usability defect / broken primary interaction / severe responsive failure; P2 = inconsistency / a11y issue on common flow; P3 = cosmetic. "Do not inflate severity."

## Phase 2 — Consolidate

1. Merge `evidence/*.json` into one array. Dedupe by `(route, defect)` — a finding reported by two auditors is one finding, not two.
2. Sort by severity, then by route.
3. **Every finding must have evidence** — a file path, a code line, or a screenshot. No evidence → drop it or re-open that specific route for targeted evidence.
4. Write the final report to `docs/UIUX-AUDIT-<scope>.md` with the 9 deliverables the user asks for: exec summary, page-by-page (with inspection status + reasons for uninspected pages), findings register, responsive audit, a11y audit, design-system audit, workflow analysis, prioritized roadmap, implementation specs.

## Pitfalls

- **Authed pages without creds.** The live prod redirects to `/login?next=…` for every authed route — you can only screenshot the public shell + login + redirect behavior. Code-reading of the route files + the existing UX-swarm report is your evidence for the authed surface. Never claim "I inspected /admin/dashboard" without a session. Note the coverage limit in the report.
- **`browser_exec` helper API shape.** `new_tab(url)` and `goto_url(url)` return a plain **URL string**, not a dict — `r.get('url')` raises `AttributeError: 'str' object has no attribute 'get'`. Use `goto_url(url); wait_for_load(); print(page_info())` — `page_info()` returns the `{url, title, w, h, sx, sy, pw, ph}` dict. For DOM text use `js("document.title")` etc.; prefer text-first over the screenshot-driven workflow.
- **`delegate_task` caps at 3 concurrent.** A 5-auditor plan fails with `Too many tasks: 5 provided, but max_concurrent_children is 3`. Dispatch in waves of 3. Results are delivered only BETWEEN turns — end the turn, and when they re-enter, spawn the next wave.
- **Do NOT log in.** No local creds → do not attempt. Even if a storage-state file exists in the repo, the harness is built for the remote host's path; using it here would be guessing.
- **The UX-swarm report is the baseline, not the target.** It already lists top pains (operator lockdown-banner overlap, staff duplicate notifications, oie 'Today' label, caretaker empty-state lacks CTA, worker raw event codes, exam-branch 403 dead-end, transactions indefinite loading). Your audit should **verify** each against current code AND find new ones, not just restate them.
- **Audit-only, by explicit user constraint.** All writes go under `cache/uiux-audit/evidence/` and `docs/UIUX-AUDIT-*.md`. No edits to `src/`, no `git add`/`commit`. The final report ends with "Wait for approval before implementing fixes."

## Deliverable shape (the 9 documents)

- **A. Executive summary** — overall quality, top-3 risks, most problematic pages
- **B. Page-by-page** — every route with inspection status (`inspected` / `code-only` / `uninspected: <reason>`)
- **C. Findings register** — the deduped, severity-sorted JSON with human-readable rows
- **D. Responsive audit** — per-viewport (320/375/430/768/1024/1280/1440/1920)
- **E. Accessibility audit** — WCAG 2.2 AA criteria cited
- **F. Design-system audit** — tokens, reusable components, inconsistencies
- **G. Workflow analysis** — key user workflows + their usability blockers
- **H. Prioritized roadmap** — 6 buckets: critical / high-impact UX / visual consistency / responsive / a11y / polish
- **I. Implementation specs** — for every P0-P1: what, where, how to validate

## When NOT to use this skill

- A single page or component has a specific broken interaction → use `/click-path-audit` (state-behavior focused) or `/systematic-debugging`
- You need to author new design tokens from scratch → use `/design-md`
- You need to pick a visual style for a one-off artifact → use `/claude-design` or `/popular-web-designs`
- The app is small (< 20 pages) → a single pass with `execute_code` + `browser_exec` is cheaper than the parallel-auditor machinery