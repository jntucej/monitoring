---
name: nextjs-ui-standardization
category: software-development
description: "Use when standardizing Next.js UI or migrating to HeroUI v3."
version: "1.0"
author: "Hermes Agent"
license: "MIT"
metadata:
  hermes:
    tags: [nextjs, heroui, tailwind-v4, react-aria, ui-standardization, z-index]
    related_skills: [uiux-audit, browser-qa, click-path-audit]
---

# Next.js UI Standardization & HeroUI v3 Migration

## When to Use

Use when refactoring or standardizing a multi-role Next.js + Tailwind v4 UI:
- Removing duplicate shells, guards, or inspectors across nested route layouts.
- Migrating hand-rolled `src/components/ui/` primitives to **HeroUI v3** (`@heroui/react` + `@heroui/styles`) with React Aria accessibility.
- Fixing z-index collisions, mobile breakpoints, or non-reactive state (`localStorage`, `.getState()` in render, `window.location.href`).
- Porting a standalone UI reference/prototype (mock state, hardcoded rules) into the repo's production stack — real API routes + catalog-driven policy kernel. **Read `references/porting-reference-prototype.md` first** (the full porting recipe: kernel-table reuse map, catalog/state route extensions, quorum + privacy guardrails, hook-order gotchas).

## Reference files

- `references/porting-reference-prototype.md` — end-to-end recipe for translating a UI reference prototype into live DB-backed screens. Includes a **multi-role fan-out** section: delegating several role dashboards to parallel subagents and recovering their worktree output after an iteration cap.

## Multi-role fan-out pitfall (subagents)

When delegating 4+ role dashboards to parallel subagents:
- Each subagent works in a git worktree under `<repo>/.worktrees/subagent-sa-*/`. They often hit the 60-iteration cap mid-build, leaving partial files in the worktree branch.
- `git worktree list` to find them, copy new files into the main repo with `shutil.copy2`, run `npx tsc --noEmit` (the subagent's hook/component prop names frequently don't match the actual repo interfaces), then `git worktree remove --force` + `git branch -D` to clean up.
- **After the copy-in, audit every auto-generated component's API fetch** for wrapped-vs-flat response-shape mismatches and URLs that don't exist (`find src/app/api -type d`), because `tsc` will not catch either (a `cachedFetch<T>` cast hides the shape mismatch; a missing endpoint only fails at runtime).
- **Never trust the subagent's "done" claim.** A subagent that says "created 10 components" may have created 3 and left 7 unwritten. Verify with `find <dir> -type f -name '*.tsx' | wc -l` and `tsc` before committing.
- After removing worktrees, the terminal backend's persisted cwd may point at the deleted worktree dir. Every subsequent `terminal` call fails with exit 126 (`cd: <path> does not exist`). Use `execute_code` subprocess calls (which don't inherit terminal cwd) or start a fresh local-backend session.
- If the existing route already has a `page.tsx` at the same path (e.g. `src/app/faculty/page.tsx` AND `src/app/(faculty)/faculty/page.tsx`), Next.js will error: "You cannot have two parallel pages that resolve to the same path." Always check for an existing top-level `src/app/<role>/` directory before creating a `(role)/<role>/` route group. If one exists, update the existing page in-place instead.


## Workflow

1. **Work strictly phase-by-phase.** Run `npm run typecheck` after every phase and `npm run lint` + `npm run build` at the end of major phases; wait for user confirmation between phases when requested.
2. **Keep framework upgrades in a separate Git worktree.** Never mix UI refactors with `next upgrade` in the same commit. Before running `npx next upgrade` in a fresh worktree, run `npm ci` first — `next upgrade` fails if `react` and `next/package.json` are missing from `node_modules`.
3. **Enforce single shell/guard/inspector per route tree.**
   - Never mount `<AuthGuard>`, `<Suspense>`, `<RoleResponsiveShell>`, or `<GlobalEntityInspector />` in a child `layout.tsx` when the parent route-group layout already provides them.
   - Never mount two competing inspectors/drawers on the same row click (e.g., `DetailSheet` + `StageDrawer`, or `ourInspection` + `mainInspection`).
4. **Standardize z-index layering across overlays:**
   - Sticky status banners: `z-20`
   - Floating launchers / mobile install prompts: `z-30`
   - Drawer/modal backdrops: `z-40`
   - Modals, drawers, and entity inspectors: `z-50`
   - Toast notifications (`Toast.Provider` / `ToastContainer`): `z-[60]`
5. **Standardize responsive shells & tables:**
   - Use `lg:` breakpoints consistently for desktop rails and `lg:hidden` top header bars for mobile triggers (never `absolute left-3 top-3` floating hamburgers that overlap `<PageHeader />`).
   - Place notification bells in the top flex bar alongside search/command triggers rather than `fixed right-6 top-6`.
   - Replace manual `md:hidden` card `<ul>` + `hidden md:block` `<DataTable>` pairs with `<DataTable mobileLayout="cards" ... />`.

## HeroUI v3 (`@heroui/react` + `@heroui/styles`) Rules

- **No `HeroUIProvider`:** HeroUI v3 uses React Aria Components + Tailwind v4 CSS directly; do not wrap the app in v2 `HeroUIProvider`.
- **CSS import order in `globals.css`:** do NOT put `@import "@heroui/styles";` at the top level. Its `:root { --background, --surface, --accent, ... }` defaults cascade before an app's `@theme inline` block and silently override the custom palette (symptom: build passes, HeroUI inputs/buttons look washed-out). Rely on `@heroui/react` loading HeroUI component CSS per-import; map the app's semantic tokens onto HeroUI variables inside the `@theme inline` block (and every dark/alternate theme block) — see `references/heroui-v3-css-cascade.md`.
- **Verify exact v3.2+ compound APIs** in `node_modules/@heroui/react/dist/components/*/index.d.ts` before writing wrappers (`Modal.Backdrop` / `Modal.Container` / `Modal.Dialog`, `Drawer.Backdrop` / `Drawer.Content` / `Drawer.Dialog`, `Select.Trigger` / `Select.Popover` + `ListBox` / `ListBoxItem`, `Card.Header` / `Card.Content`, `Chip`, `Toast.Provider` + `toast`).
- **Bridge `onClick` on HeroUI `Button`:** HeroUI `Button` uses React Aria `onPress` (`PressEvent`), and passing `React.MouseEventHandler<HTMLButtonElement>` directly to `onClick` fails TypeScript (`MouseEvent<FocusableElement>`). Forward `onPress={(e) => { onPress?.(); onClick?.(e as unknown as React.MouseEvent<HTMLButtonElement>); }}`.
- **Bridge Zustand toast stores to HeroUI `Toast.Provider`:** Track seen toast IDs in a `useRef<Set<string>>` and call `heroToast(...)` inside `useEffect` so existing `addToast()` callers render through HeroUI's accessible toast region without duplicate toasts.

## Reactive Data & Cache Invalidation Rules

When adding global cache invalidation or visibility-aware polling to a Next.js + Zustand app:

- **Keep the cached-fetch cache and the mutation-invalidation bus key-shaped the same.** In `useApiResource`, `cachedFetch` must store entries under the user-scoped `key` (`${userId}|${url}`), and `invalidateApiCache(prefixOrKeys)` must match prefixes against the URL portion after the `|` before deleting and triggering subscribers. If either side uses the raw `url`, user-scoped entries are missed and sibling KPIs/tables never refresh after a mutation.
- **Subscribe every mounted `useApiResource` hook to a per-URL listener set** so `invalidateApiCache()` can trigger immediate stale-while-revalidate background refreshes without waiting for the next poll interval.
- **Pause `usePolling` timers when `document.visibilityState === "hidden"`.** On refocus or `online`, refresh immediately only when `Date.now() - lastTickAt >= intervalMs`, otherwise schedule the remaining time, so returning to the tab does not duplicate a poll that fired seconds ago.
- **Throttle visibility/reconnect revalidation** (e.g., 5-second minimum gap) so the browser can't spam endpoints on rapid focus changes or flaky networks.
- **On every successful mutation (approve/reject/escalate, resolve, handover, focus-mode action), call `invalidateApiCache([...])` for every affected prefix** (`/api/permissions`, `/api/alerts`, `/api/principal/dashboard`, `/api/admin/overview`, etc.) so sibling KPIs, tables, `WeekBar` streaks, and sidebar badges update in real time without a manual reload.
- **Double-submit guard + error rollback:** set a `submitting`/`acting` state flag before the `fetch`, return early if the flag is already set, restore optimistic local state on non-`res.ok`, and surface `useUIStore().error` toasts.

## Overlay Migration Rules (HeroUI v3)

When migrating hand-rolled `role="dialog"` overlays to HeroUI `Drawer` / `Modal`:

- **Use the internal `Drawer` wrapper** (`src/components/ui/HeroDrawerPrimitive.tsx`) for React Aria focus trapping, Escape/backdrop dismissal, and focus restoration. The public `Drawer` (`src/components/ui/drawer.tsx`) should add responsive placement (bottom sheet on mobile, slide-over on desktop) via `useBreakpoint`.
- **Migrate one overlay at a time.** After each migration, run `npm run typecheck` and `npm run lint`; fix structural JSX errors immediately (mismatched closing tags, duplicate `aside`/`div` wrappers, unused `closeBtnRef`/`panelRef`) before proceeding.
- **For `EntityInspector` / `GlobalEntityInspector`:** bottom placement on mobile (`max-h-[85dvh]`) and right placement on desktop; `z-50` for the drawer, `z-40` for any residual backdrop. Replace `z-[80]` outliers.
- **For `CommandBar`:** top placement on desktop, bottom sheet on mobile. Call `useBreakpoint` at the top of the component, not inside a conditional render, to satisfy React's rules of hooks.

## Support Files

- `references/heroui-v3-css-cascade.md` — token-mapping recipe for keeping a custom Tailwind v4 palette authoritative over HeroUI v3 defaults, and how to verify which layer actually wins in the browser.

## Pitfalls

- **Never read `localStorage` or `.getState()` during render** for live counters/streaks (`WeekBar`, sidebars) — subscribe via reactive Zustand selectors (`useStore((s) => s.field)`) so same-tab mutations update immediately.
- **Guard global `keydown` shortcuts** against `INPUT`, `TEXTAREA`, `SELECT`, and `isContentEditable` targets so typing in forms never triggers navigation or focus-mode hotkeys.
- **Never use `window.location.href` for in-app navigation** after row clicks or notifications — use Next.js `router.push()`.
- **Retry `next build` once if a transient exit-1 occurs** after large multi-file refactors before assuming a build regression.
- **Never call `useBreakpoint` inside a conditional render** (`if (!open) return null; const isMobile = useBreakpoint(...)`). Hoist it to the top of the component so hook order is stable across renders; lint will flag the conditional call as `react-hooks/rules-of-hooks`.
- **When wrapping existing overlays in `HeroDrawer`, remove the inner `role="dialog"` / `aria-modal="true"` attributes and the hand-rolled backdrop div.** HeroUI's `Drawer.Backdrop` and `Drawer.Dialog` already carry the ARIA dialog semantics; duplicating them creates nested `role="dialog"` and breaks screen reader focus restoration.
- **When replacing a raw `<div onClick>` with a `<button>`, give it `type="button"` and a visible focus ring** (`focus-visible:ring-2 focus-visible:ring-action-primary`) so it does not trigger form submission and is keyboard-accessible.
- **Do not leave `closeBtnRef` / `panelRef` / `triggerRef`** in migrated HeroUI overlays — HeroUI's React Aria `Dialog` manages focus internally; stale refs cause TS2339 and lint `unused-vars`.
- **Never pass a custom prop named `key` to a child component** — `key` is a React reserved prop; accessing `props.key` in the child is always `undefined` and React logs "`key` is not a prop". Rename to a domain-specific name (e.g. `policyKey`) and update every call site in the same commit.
- **Verify the real response-body shape of any API before wiring a component to it — wrapped vs. flat.** This repo's API routes return a **wrapped** body `{ success, data: {...} }` via `ok(...)`, and `cachedFetch<T>` returns that whole body typed as `T`. A component that types the fetch as the *inner* shape (`{ rows, count }`) and then does `setRows(res.rows)` compiles fine (the cast lies) but sets state to `undefined`, and the next `rows[0]` / `rows.length` throws `undefined is not an object` at render. **Rule:** after a component first hits the endpoint, curl it with a real Bearer token and read the top-level keys; for `cachedFetch` consumers read `res?.data?.field`; for array fields guard with `Array.isArray(x) ? x : []` so the state can never be `undefined` on any code path (a missing key, a 4xx that resolves to `null`, or a shape drift all funnel into the same guard).
- **Auto-generated or subagent-authored dashboard components frequently point at endpoints that don't exist** (e.g. `/api/admin/sustainabilitydashboard` when the real route is `/api/admin/sustainability`). The fetch gets an HTML 404 page back and the component dumps the raw HTML as an "error" string, producing a wall of markup that looks like a total crash. **Rule:** before a component batch ships, `find src/app/api -type d` to enumerate the real endpoint tree, map every component's fetch URL to an existing one, and make the fetch helper throw a short `HTTP <status>` message instead of the response body. The `DataFetcher` shared component (if present) is the single place to fix the HTML-dump behavior so every consumer inherits it.
- **Verify a runtime client crash on the live page, not just the page's HTTP status.** `tsc --noEmit` proves nothing about `undefined is not an object` at render — it's a runtime error and type-checking passes while the bundle throws. After fixing a component, restart the dev server (stale Turbopack bundles keep serving the old code even after a file edit), reload the affected route in the browser, and confirm the crash signature is gone from the rendered DOM. A 200 on the route HTML is not proof the client render succeeded.
