---
name: github
description: "GitHub via gh CLI: PRs, issues, reviews, repos, auth."
version: 2.0.0
author: Ben Barclay (benbarclay), Hermes Agent
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [github, gh, git, pull-requests, issues, code-review, repos, auth, ci]
    category: software-development
    related_skills: [codebase-inspection, requesting-code-review]
---

# GitHub

Work GitHub end to end with the `gh` CLI (REST fallback where noted): auth,
issues, the PR lifecycle, issue-to-PR delivery, code review, and repo
management. This skill consolidates six former skills; each workflow lives
complete in its reference file — ALWAYS read the matching reference before
starting that workflow, the body below only routes.

## Routing

| Task | Read first |
|---|---|
| Auth broken / new machine / token or SSH setup / gh login | `references/auth.md` |
| Create, triage, label, assign, close issues | `references/issues.md` |
| Branch, commit, open PR, watch CI, merge | `references/pr-workflow.md` |
| Carry an ISSUE to a verified PR (full delivery loop); also audit-driven delivery (pasted findings list) | `references/issue-to-pr.md` |
| Review someone's PR: diffs, inline comments, verdict | `references/code-review.md` |
| Clone/create/fork repos, remotes, releases | `references/repo-management.md` |

Supporting assets: `scripts/gh-env.sh` + `scripts/git-credential-token.py`
(auth helpers), `templates/` (PR bodies, bug report, feature request),
`references/ci-troubleshooting.md`, `references/conventional-commits.md`,
`references/github-api-cheatsheet.md`, `references/review-output-template.md`.

## Core discipline (applies to every workflow)

- **Preflight once per session:** `gh auth status` — if it fails, go to
  `references/auth.md` before anything else.
- **Before committing, check for untracked files** (`git status --short`).
  Untracked inventory/audit files that are part of the repo's normal
  content (not scratch artifacts) should be included in the commit —
  an untracked doc that a future session can't see is a dead source.
- **Long-running operations** (git pull, large builds, npm install):
  when the terminal tool yields a session to background, the operation is
  still running. Use `process_manage` to poll/wait for it before
  proceeding. Do not assume it succeeded or failed just because the tool
  returned a session ID — check the exit code and output first.
- **Push discipline — prefer rebase over merge on feature branches.** If a direct push is rejected with "non-fast-forward" or " Updates were rejected because the tip of your current branch is behind its remote counterpart", the remote has diverged since the last fetch. Rebase locally (`git pull --rebase origin <branch>`) then push; do not force-push unless the user explicitly asked for it.
- **Non-interactive git commands that open an editor:** when a git
  operation would open an interactive editor (rebase --continue, rebase,
  commit without -m, etc.), set `GIT_EDITOR=true` to skip the editor step
  and keep the default message, or use the explicit `-m` flag to bypass
  it entirely. A stuck editor in a background/foreground process can only
  be killed and re-run; it cannot be steered from outside.
- **Non-fast-forward rejection after a successful commit** means the local `HEAD` advanced but the remote moved independently between `fetch` and `push`. Always `git pull --rebase origin <branch>` before pushing — even if the last fetch was minutes ago, another process may have pushed in the interim.
- Prefer `gh` over raw REST; drop to `gh api` only for endpoints the
  porcelain lacks (the cheatsheet lists them).
- Never report CI green without checking `gh pr checks` yourself; never
  claim merged without verifying `state,mergedAt`.
- Read full context before writing: `gh issue view --comments` /
  `gh pr view --comments` — decisions live in threads, not titles.
- Sweep for duplicates before creating anything:
  `gh pr list --search` / `gh issue list --search`.

## Verification

- The workflow's own reference file defines done for that task.
- Cross-cutting: every claim about remote state (CI, merge, release,
  issue state) is backed by a fresh `gh` read, never memory.
