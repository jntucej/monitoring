---
name: github-branch-protection
description: "Configure GitHub branch protection and rulesets via gh API."
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [github, gh, branch-protection, rulesets, security]
    category: software-development
    related_skills: [github]
---

# GitHub Branch Protection & Rulesets

Configure and manage GitHub repository rulesets and branch protection via `gh api`.

## CRITICAL: `gh api` silently drops rules — use `curl` instead

`gh api` with `--input JSON` or `-f key=value` accepts the request (HTTP 201/200) but silently drops the entire `rules` array, returning a ruleset with **0 rules**. This is a confirmed `gh` CLI bug, not a payload error. **Always verify** by re-fetching and checking `.rules | length` after every POST/PUT.

**Working method — `curl` directly:**

```bash
OWNER_REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
TOKEN=$(gh auth token)

curl -s -X POST "https://api.github.com/repos/${OWNER_REPO}/rulesets" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Accept: application/vnd.github+json" \
  -d '{
    "name": "Protect main branch",
    "target": "branch",
    "enforcement": "active",
    "conditions": {
      "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] }
    },
    "rules": [
      { "type": "deletion" },
      { "type": "non_fast_forward" },
      { "type": "pull_request", "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false
      }}
    ],
    "bypass_actors": []
  }'

# Verify: confirm rules count > 0
curl -s "https://api.github.com/repos/${OWNER_REPO}/rulesets" \
  -H "Authorization: Bearer ${TOKEN}" \
  | python3 -c "import json,sys; [print(r['name'],'rules:',len(r['rules'])) for r in json.load(sys.stdin)]"
```

If verification shows 0 rules, the `gh api` path was used — recreate with `curl`.

## Rules Reference
- `non_fast_forward`: Blocks force-pushes (`git push --force`). No `parameters` key — omit it.
- `deletion`: Prevents branch deletion. No `parameters` key — omit it.
- `pull_request`: Forces all updates to go through PRs before merge. `parameters.required_approving_review_count` sets the approval threshold (0 = PR required, no reviewer count).
- `bypass_actors`: Set to empty `[]` so no users or roles can bypass the rules.

## Pitfalls
- **`target_pattern` is NOT a valid field.** Use `conditions.ref_name.include` with `"~DEFAULT_BRANCH"`. Passing `target_pattern` causes a 422 or is silently ignored.
- **`~DEFAULT_BRANCH` is a magic ref** that resolves to the current default branch at evaluation time. Use it rather than hardcoding `main` so it survives renames.
- **Rule types without parameters** (`deletion`, `non_fast_forward`) must omit the `parameters` key entirely — sending `{}` causes a 422.
