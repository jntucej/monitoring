# Skill bundles committed to the repo (inventory, not app code)

> Recorded 2026-12-14. Scope: every `SKILL.md` under the repository root
> (excluding `node_modules/` and `.next/`). This is an inventory only —
> nothing was deleted. See **§7 Decision** for why they are still here.

## 1. Summary

| Root | `SKILL.md` files | Git-tracked files | Size |
| :--- | ---: | ---: | ---: |
| `.agents/skills/` | 5 | 42 | 248 K |
| `.github/skills/` | 1 | 59 | 25 M |
| `.hermes/skills/` | 170 | 229 | 27 M |
| `.opencode/skills/` | 1 | 1 | 16 K |

**Total: 177 `SKILL.md` files in 4 roots.** All of
them are committed to `main`; none are untracked local leftovers.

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

## 5. Size cost

- Working tree: 248 K (`.agents`) + 25 M (`.github/skills`) + 27 M (`.hermes`) + 16 K (`.opencode`).
- Clone cost for every contributor and every CI runner.
- The 23,549,200-byte binary under `.github/skills/impeccable/scripts/bin/` is
  the single largest tracked file in the repo (next largest: ~1.1 M
  `public/brand/logo-hires.png`). Because the same blob is committed under
  `.hermes/` too, git stores it once but every checkout materialises two
  copies.
- Deleting the files in a normal commit removes them from the working tree
  and future clones' *checkout*, but the blobs stay in history. Real size
  recovery needs a history rewrite (`git filter-repo`) — a separate,
  explicitly approved operation, never run as part of routine hygiene.

## 6. If these are ever removed

Order matters, because the tooling workarounds reference the paths:

1. Delete the four roots.
2. Drop the `.hermes/**` entries from `.repomixignore` and
   `repomix.config.json`.
3. Drop the `^\.hermes/` and `^\.github/skills/` allowlist entries from
   `.github/workflows/security.yml` so gitleaks scans those paths if they
   ever come back.
4. Re-run `npm run test:ci` (the paths are not referenced by any gate, so a
   green run is the expected outcome).

## 7. Decision

Kept in place on 2026-12-14. The requested outcome was to **document** the
inventory rather than delete committed files: removing 177 files, including a
25 M vendored binary, is a repository-content decision with history
implications, so it stays reversible and visible here instead of happening
as an incidental cleanup during unrelated work.

To revisit: confirm whether anyone actually loads these (Copilot skills for
`.github/skills`, an OpenCode/Hermes profile for the rest), then delete or
keep per §6.
