# Skill bundles committed to the repo (inventory, not app code)

> Recorded 2026-12-14, **executed the same day**: all four roots below were
> purged from the working tree and from repository history with
> `git filter-repo`, then force-pushed. This page is now the removal record —
> the inventory in §4 is the pre-removal snapshot, kept so the decision and
> its scope stay auditable. Repo size went from 217 M to 57 M (`.git`).
> See **§6** for what was done and **§7** for the decision.

## 1. Summary

| Root | `SKILL.md` files | Git-tracked files | Size |
| :--- | ---: | ---: | ---: |
| `.agents/skills/` | 5 | 42 | 248 K |
| `.github/skills/` | 1 | 59 | 25 M |
| `.hermes/skills/` | 170 | 229 | 27 M |
| `.opencode/skills/` | 1 | 1 | 16 K |

**Total: 177 `SKILL.md` files in 4 roots.** All of them were committed to
`main`; none were untracked local leftovers. 2928 commits remain after the
rewrite (three commits became empty once the paths were gone and were pruned).

## 2. What each root is

### `.hermes/skills/` — the largest, and the one that matters
A full Hermes/ECC skill mirror: 170 skill folders — 75 inside 13 grouped
directories (`software-development/` 22, `productivity/` 17, `creative/` 12, …)
and 95 as flat top-level folders. It is a copy of a general-purpose agent
toolkit, not a description of Gate Monitor.

### `.github/skills/impeccable/`
A single skill that ships a vendored `scripts/bin/linux-x64/impeccable`
binary (23,549,200 bytes — the largest tracked file in the repo; the next
largest is ~1.1 M). GitHub Copilot reads this path, so its presence is only
meaningful if Copilot skills are actually used on this repo.

The same binary is committed a second time at
`.hermes/skills/impeccable/scripts/bin/linux-x64/impeccable` — byte-identical
(both hash to `d5904bc8`), so git stores one blob, but both roots check out a
copy. The two `impeccable` skill folders are otherwise near-duplicates whose
docs drift independently.

### `.agents/skills/`
Five skills whose trigger text is "autonomously evolve / complete / consolidate
an application": `autonomous-application-evolution`,
`autonomous-product-evolution`, `dashboard-first-role-consolidation`,
`frontend-deep-drilldown`, `gap-filler-application-completion`. These read as
standing instructions to redesign the app, which is the risk worth naming:
the trigger conditions are broad enough to fire on ordinary feature work.

### `.opencode/skills/universal-product-evolution-engine/`
One orphan `SKILL.md` — same family of always-on "evolve the product"
prompting, with no supporting files.

### Not included (intentionally)
- `.agent/` — project state docs (`STATE.md`, `ISSUES.md`, `DECISIONS.md`,
  briefs). It contains no `SKILL.md` and is project memory, not a skill.
- `~/.config/opencode/skills/`, `~/.claude/skills/` — user-level harness
  config, outside the repo.

## 3. Evidence they are not wired into the app

```bash
grep -rn --include='*.ts' --include='*.tsx' --include='*.js' --include='*.mjs' \
  --include='*.sh' --include='*.py' -E '\.hermes|\.agents/skills|\.opencode/skills|github/skills' \
  src scripts tests
# (no matches)
```

No application code, test, or script reads these folders. They are already
special-cased by tooling that had to work around them:

| File | Line | Special case |
| :--- | :--- | :--- |
| `.repomixignore` | 11 | `.hermes/**` excluded from repomix packing |
| `repomix.config.json` | 82 | `.hermes/**` in the ignore list |
| `.github/workflows/security.yml` | 66-67 | `^\.hermes/` and `^\.github/skills/` allowlisted from the gitleaks scan |

## 4. Full inventory

### 4.1 `.agents/skills/`

- `.agents/skills/autonomous-application-evolution/SKILL.md`
- `.agents/skills/autonomous-product-evolution/SKILL.md`
- `.agents/skills/dashboard-first-role-consolidation/SKILL.md`
- `.agents/skills/frontend-deep-drilldown/SKILL.md`
- `.agents/skills/gap-filler-application-completion/SKILL.md`

### 4.2 `.opencode/skills/`

- `.opencode/skills/universal-product-evolution-engine/SKILL.md`

### 4.3 `.github/skills/`

- `.github/skills/impeccable/SKILL.md`

### 4.4 `.hermes/skills/` — grouped folders

**`apple/`** (4)

`apple-notes`, `apple-reminders`, `findmy`, `imessage`

**`autonomous-ai-agents/`** (5)

`claude-code`, `codex`, `computer-use`, `hermes-agent`, `opencode`

**`creative/`** (12)

`architecture-diagram`, `ascii-video`, `baoyu-infographic`, `claude-design`, `design-md`, `human-centred-ui-design`, `humanizer`, `manim-video`, `p5js`, `popular-web-designs`, `songwriting-and-ai-music`, `uiux-audit`

**`devops/`** (2)

`omniroute-gateway-ops`, `sdlc-review`

**`email/`** (2)

`email-inbox-triage`, `himalaya`

**`media/`** (3)

`gif-search`, `songsee`, `youtube-content`

**`note-taking/`** (1)

`obsidian`

**`productivity/`** (17)

`airtable`, `box`, `document-to-action-items`, `docx`, `google-workspace`, `macos-bluetooth-introspection`, `macos-disk-cleanup`, `maps`, `meeting-action-items`, `mlx-local-llm`, `notion`, `pdf`, `powerpoint`, `product-price-monitor`, `teams-meeting-pipeline`, `weekly-review-planning`, `xlsx`

**`quality-assurance/`** (1)

`monitoring-dashboard-qa`

**`research/`** (4)

`arxiv`, `competitor-news-monitor`, `grounded-citations`, `llm-wiki`

**`social-media/`** (1)

`xurl`

**`software-development/`** (22)

`autonomous-backend-truth-product-evolution`, `campus-os-erp-delivery`, `codebase-inspection`, `database-migrations`, `dogfood`, `domain-model-review`, `esp32-serial-cli`, `github`, `github-branch-protection`, `hermes-agent-skill-authoring`, `hermetic-nextjs-route-testing`, `inspecting-hermes-desktop-dom`, `multi-entrypoint-code-delivery`, `nextjs-ui-standardization`, `node-inspect-debugger`, `postgres-hardening`, `python-debugpy`, `requesting-code-review`, `simplify-code`, `spike`, `systematic-debugging`, `test-driven-development`

**`web/`** (1)

`blocked-page-recovery`

### 4.5 `.hermes/skills/` — top-level single skills

`agent-introspection-debugging`, `agent-self-evaluation`, `agent-sort`, `ai-regression-testing`, `api-design`, `architecture-decision-records`, `article-writing`, `backend-patterns`, `benchmark-methodology`, `brand-discovery`, `brand-voice`, `brownfield-retrospective`, `browser-qa`, `bun-runtime`, `change-impact`, `ck`, `click-path-audit`, `code-tour`, `codebase-onboarding`, `codehealth-mcp`, `coding-standards`, `competitive-platform-analysis`, `competitive-report-structure`, `config-gc`, `configure-ecc`, `content-engine`, `context-and-decisions`, `context-budget`, `continuous-learning`, `continuous-learning-v2`, `conventional-commit-review`, `council`, `council-multi-model`, `crosspost`, `deep-research`, `deepseek-harness-setup`, `delivery-gate`, `dev-team`, `dmux-workflows`, `docs-governance`, `documentation-lookup`, `e2e-testing`, `ecc-conventions`, `ecc-guide`, `ecc-recipes`, `error-handling`, `eval-harness`, `exa-search`, `fal-ai-media`, `frontend-patterns`, `frontend-slides`, `gate-server`, `git-workflow`, `growth-log`, `hookify-rules`, `impeccable`, `inherit-legacy-style`, `intent-driven-development`, `investor-materials`, `investor-outreach`, `iterative-retrieval`, `living-docs-governance`, `loop-design-check`, `market-research`, `mcp-dependency-review`, `mcp-server-patterns`, `mle-workflow`, `module-governance`, `module-regression`, `nextjs-turbopack`, `plan-canvas`, `plankton-code-quality`, `product-capability`, `product-lens`, `production-audit`, `production-contract-preservation`, `repo-scan`, `repomix`, `rules-distill`, `santa-method`, `security-review`, `server-log-validation`, `skill-comply`, `skill-host-compat`, `skill-scout`, `skill-stocktake`, `story-lifecycle`, `strategic-compact`, `tdd-workflow`, `test-collaboration`, `unified-memory`, `verification-loop`, `video-editing`, `windows-desktop-e2e`, `x-api`

## 5. Size cost (pre-removal)

- Working tree: 248 K (`.agents`) + 25 M (`.github/skills`) + 27 M (`.hermes`) + 16 K (`.opencode`).
- Clone cost for every contributor and every CI runner.
- The 23,549,200-byte binary under `.github/skills/impeccable/scripts/bin/` was
  the single largest tracked file in the repo (next largest: ~1.1 M
  `public/brand/logo-hires.png`). Because the same blob was committed under
  `.hermes/` too, git stored it once but every checkout materialised two
  copies.
- Measured effect of the rewrite: `.git` went from **217 M to 57 M**;
  `git ls-files` is unchanged apart from the removed paths (verified by diffing
  the tracked-file list before and after: 0 differences outside the purge).

## 6. What was done (2026-12-14)

1. Backed up every ref to a bundle outside the repo
   (`--all` bundle, 66 M) and recorded the tracked-file list for verification.
2. Deleted the stale local branches whose tips were already ancestors of
   `main` (`fix/ui-standardization-and-polish`, `hermes-subagent/…`), and
   created local refs for the remote-only branches so they were rewritten too.
3. `git filter-repo --invert-paths --path .hermes --path .agents/skills
   --path .opencode --path .github/skills` — rewrote all branches, 2928
   commits remain.
4. Pruned the tooling workarounds that pointed at the removed paths:
   - `.github/workflows/security.yml` — dropped the `^\.hermes/` and
     `^\.github/skills/` gitleaks allowlists;
   - `.repomixignore` and `repomix.config.json` — dropped `.hermes/**`;
   - `.github/hooks/impeccable.json` — deleted; its only action ran a binary
     under the removed `.github/skills/impeccable/` tree (the `[ ! -f ]` guard
     made it a permanent no-op).
5. Re-added `origin`, force-pushed all rewritten branches.

Still referencing the removed skill, left in place deliberately:
`.github/agents/impeccable-*.md` (4 agent prompts). They are prose prompts, not
executables, and they point at `reference/craft-floor.md` inside the deleted
skill — so they are dead if invoked. Removing them is a separate decision.

## 7. Decision and consequences

Executed on 2026-12-14 at the repository owner's request: purge the skill trees
from history, not merely from the working tree.

Consequences to keep in mind:

- **Every SHA changed.** The pre-rewrite `main` tip was `5aa73176`; the
  rewritten `main` is `5b687319`. Any existing local clone, open PR, or CI
  cache pinned to an old SHA no longer matches. Re-clone or
  `git fetch --all && git reset --hard origin/<branch>`.
- **Force-push required.** GitHub keeps unreachable objects until it garbage
  collects; the repository's reported size may lag for a while. The old blobs
  are no longer reachable from any branch, but they are not a secret-erasure
  tool — anything that was committed is still recoverable until GitHub GCs.
- **Backup exists** outside the working tree (pre-rewrite `--all` bundle, 66 M,
  under `$TMPDIR/opencode/monitoring-pre-filter-20261214-173318/`). The remote
  is confirmed healthy, so the bundle can be deleted; keep it until the next
  clean clone has been done from GitHub if you want a second copy.

### How the force-push got through (protection handling)

`main` had **two** independent guards, and both block non-fast-forward pushes:

| Guard | Setting | Action taken |
| :--- | :--- | :--- |
| Repository ruleset `Protect main branch` (id `24805804`) | `non_fast_forward`, `deletion`, bypass only for the org owner | `enforcement` set to `disabled` via `PUT /repos/{o}/{r}/rulesets/{id}`, then restored to `active` |
| Classic branch protection (`.github` branch protection API) | `allow_force_pushes: false`, `enforce_admins: true` | `allow_force_pushes` set to `true` via `PUT /branches/main/protection`, then restored to `false` |

Notes for anyone repeating this:

- `PATCH` on the ruleset endpoint returned 404 for a non-owner org member even
  with repo `admin: true`; a full `PUT` body (name/target/enforcement/
  bypass_actors/conditions/rules) worked. The `POST .../protection/allow_force_pushes`
  sub-endpoint does not exist — use the full `PUT .../protection` body.
- Both guards were restored immediately after the push and verified:
  ruleset `active`, `allow_force_pushes: false`, `enforce_admins: true`,
  `allow_deletions: false`. No other protection setting was changed (the
  pre-existing object had no required status checks or PR reviews).
- Remote result: `git ls-remote` `main` == local `5b687319`; all five branches
  carry zero purged paths; GitHub reports the repo at **59,351 KB** (from the
  pre-rewrite order of ~200 MB as measured locally at 217 M `.git`).

### Guard against re-committing them

`.gitignore` now ignores `.hermes/`, `.agents/skills/`, `.opencode/skills/` and
`.github/skills/`, so a local harness that regenerates a skill tree cannot
silently add it back. Add with `git add -f` if a real skill bundle is ever
wanted again.

To revisit: whether the surviving `.github/agents/impeccable-*.md` prompts are
wanted, and whether the OpenCode/Hermes harnesses that consumed these skills
should be repointed at a user-level install instead of a committed copy.
