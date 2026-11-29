# Decisions Log

| # | Decision | Reason | Constraint |
|---|---|---|---|
| D1 | Treat `(approver)` as 14 persona workspaces, not one | 185 pages spanning principal/VP/HOD/faculty/…; flattening harms UX | preserve role access |
| D2 | Refine existing token system, no parallel design system | `globals.css` tokens are coherent; a new system would fragment | HeroUI v3 wrappers |
| D3 | Non-destructive consolidation: add workspace landings that link existing routes first | Canonical routes unverified; deleting risks lost functionality | no route deletion without proof |
| D4 | Detail via drawer/sheet + `?item=` deep links | Reduces navigation hops; matches existing `?tab/?type` usage | preserve URLs |
| D5 | Fix 3 `path` type errors by using already-imported `join` | Build/tsc were red; import-only fix, no architecture change | backend untouched otherwise |
| D6 | Keep Edge-runtime build warnings | Pre-existing, non-fatal; changing `auth-token`/`instrumentation` is infra risk | build exits 0 |
| D7 | Student slice first | Most self-contained; search + campus hub already in place | — |
| D8 | Guard unmodified single-char shortcuts in editable targets | Prevent typing hijack; `avoidInputs` was opt-in and unused | a11y |
| D9 | Use `min-h-dvh` over `min-h-screen` | Mobile browser chrome overflow | responsive |
| D10 | Document scope honestly; no false "complete" | 525-page redesign is multi-session | integrity |
| D11 | Student hub = single `/api/hub/student` BFF fetch, no parallel fetches | avoids waterfalls + 429 cascades; `partialErrors` degrade gracefully | no new API routes |
| D12 | Read-only consumers get a canonical link in the inspector footer, not approve/reject | student viewing own pass cannot approve it; no decorative controls | `itemHref`/`itemHrefLabel` optional props |
| D13 | Fix dead `/student/academics` link → `/student/marks` | route never existed; marks is the academics landing | no route deletion |
| D14 | Dedupe shared widgets by *identical shape*, not by name | `SectionCard` copies were byte-identical (md5); `StatCard` copies shared one prop shape (10 files) so a shared component is safe; `admin/StatCard` (glowing+modal) and `principal/StatCard` (linkable) differ in shape → kept; `WeekBar` copies are store-coupled → kept as thin persona wrappers over a shared `SessionWeekBar`; 16 role `*StatusBar` strips each bind to different gate/board data → not merged (would fake unification) | no visual regression; tsc+build green |

## Discovery snippet (regenerate inventory)
```bash
python3 - <<'PY'
import os
root="src/app"; rows=[]
for dp,_,fs in os.walk(root):
    if "page.tsx" in fs:
        rel=os.path.relpath(dp,root); rows.append("" if rel=="." else rel)
rows.sort(); print(len(rows))
PY
```

## Boundaries honored
- No DB schema, auth/authorization, API-contract, or infra changes.
- No git commit/push, no destructive operations.
- No fabricated data or dead controls.
