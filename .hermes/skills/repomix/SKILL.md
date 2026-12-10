---
name: repomix
description: "Pack a repo for AI. Use when asked for repomix output."
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [repomix, codebase, ai-context, repo-pack, xml]
    category: software-development
---

# Repomix — Repo-to-File Packer

## Before running: check for repo-local configs

Some repos (e.g. `jntucej/monitoring`) ship their own repomix setup: one or more `repomix*.json` configs + a `repomix*.sh` runner script at the repo root. If present, ALWAYS run the repo's own script or `repomix -c <config>` rather than ad-hoc `npx repomix` — it encodes the team's exact include/exclude policy, the correct output path, and any compression settings the team has decided on.

Detection (one grep before any ad-hoc run):
```bash
ls repomix*.json repomix*.sh 2>/dev/null
# also:
find . -maxdepth 2 -name 'repomix*.json' -not -path '*/node_modules/*'
```

- `repomix-frontend.sh` present → run it for a frontend slice. It invokes `repomix -c repomix.frontend.json` and prints a per-slice file-count breakdown.
- `repomix-operator.sh` present → run it for an operator slice.
- Only `repomix.config.json` → that's the canonical full-repo pack config; run `repomix -c repomix.config.json`.
- No repomix config at all → fall through to the generic procedure below.

**Pitfall:** running `npx repomix` ad-hoc in a repo that already ships a curated config produces an output that disagrees with what the team's CI / tooling expects. Always prefer the repo's own runner when one exists.

## When to Use
- User asks for a "repomix" file, pack, digest, or single-file codebase summary.
- User wants to feed a codebase into an AI tool and needs a compact representation.
- User asks to "pack the repo" or "make an AI-friendly version of the repo."
- User asks for a pack of ONLY specific file paths (one role's frontend slice, one feature's components) — use the positive `include`-filter config method (the "Positive `include` filter" subsection) for a named layer, or the post-hoc extraction recipe in `references/slice-extract.md` for an arbitrary file list.

**What `sysadmin panel` means for `jntucej/monitoring`:** The user's "sysadmin panel" = route pages under `src/app/(sysadmin)` only — NOT `src/components/sysadmin` (shared UI components) or `src/app/api/sysadmin` (API routes). To pack just this slice, run from the repo root:

```bash
npx repomix src/app/\(sysadmin\)
```

The parentheses in the path must be backslash-escaped in bash. This produces `repomix-output.xml` in cwd with only the ~104 `.tsx` page files. Verify with `grep -c '<file path=' repomix-output.xml`.

npx repomix --include "src/app/(admin)/**,src/app/api/admin/**,src/components/admin/**" --output /Users/akarsh/Desktop/admin-repomix.xml
```

The `--include` CLI flag (v1.19.0+) accepts a quoted glob list and is the
fastest path for a multi-tree named slice (e.g. "admin frontend + endpoints").
It bypasses the config-level include/ignore dance entirely. Always quote the
pattern (parentheses in `(admin)` are shell-special) and verify the file count
in the pack summary before handing off. Output to `~/Desktop/` when the user
wants a concrete artifact path.

If a repo ships its own repomix config (check with `ls repomix*.json repomix*.sh`), prefer that over ad-hoc `npx repomix` — it encodes the team's include/exclude policy.

Pack a repository into a single file suitable for AI context. The tool is
`repomix` (npm package `repomix`). All examples use `npx repomix@latest`.

## Core Command

```bash
npx repomix@latest --remove-comments --remove-empty-lines --compress \
  --output repomix-output.xml
```

- `--remove-comments` strips line/block comments (saves tokens on verbose files).
- `--remove-empty-lines` collapses blank lines.
- `--compress` gzips the output (`.xml` stays, content is compressed).
- `--output PATH` — where to write (default `repomix-output.xml` in cwd).

## Subsetting: pack only a slice of the repo

Repomix has **no `--include` / `--exclude` flags** that work the way users
expect. The `--ignore PATTERN` CLI flag is *additive* — it adds patterns to
the ignore list but does NOT disable the ignore lists already loaded from
`repomix.config.json` and `.repomixignore` / `.ignore` files. In practice,
passing `--ignore` for a dir that the config already includes does not
exclude it; the config wins.

For "pack ONLY a slice, exclude everything else" requests (the user wants a
pack of just the principal frontend, just the API layer, etc.), use the
inverse of the pattern above: add the whole subtree (`src/**`) to
`ignore.customPatterns`, then re-include the slice with `!` negation
patterns:

```jsonc
// repomix.config.json — ignore.customPatterns:
"src/**",
"!src/app/(approver)/principal/**",
"!src/components/principal/**",
"!src/config/roles/principal.ts"
```

Negation (`!`) patterns DO reliably re-include files excluded by positive
patterns when both sit in the **same** `customPatterns` list. What is
unreliable is negating a rule that lives in a *different* source (`.gitignore`,
`.repomixignore`, default patterns) — see the three-source gotcha below.

Verify the slice by decompressing the output and counting file entries —
see the verification recipe in the three-source gotcha section.

### Gotcha: `ignore` rules live in THREE places; cross-source re-inclusion fails

Besides `repomix.config.json`'s `ignore.customPatterns`, the same rules
often exist in a checked-in `.repomixignore` and (in git repos) in
`.gitignore`. `useDotIgnore` / `useGitignore` toggles in the config gate
only the dot-ignore and gitignore sources — **`useGitignore` does NOT gate
`ignore.customPatterns` from `repomix.config.json`**: those patterns are
always honored, regardless of the toggle. If a rule (e.g. `docs/**`,
`*.md`) appears in any one of the three sources, it silently excludes the
matching files. A `!` negation in one source does NOT reliably undo a
blanket positive in another — the only way to include files matched by a
rule in source X is to remove the rule from source X (or, for slice
subsetting, to put the positive and its `!` negations together in the
same source's list, where negation does work). Removing the rule from
only one source leaves the others still excluding the files — always
strip the rule from **every** source that carries it before packing,
unless you are doing the same-list slice recipe instead.

### The reliable way to subset: edit `repomix.config.json`

#### Positive `include` filter — the preferred method for a named slice

When the user wants a named layer (the frontend, the API layer, the UI,
only `.tsx` pages) the most reliable path is a **positive `include` filter**
in the config, not negative `customPatterns`. A top-level `"include"` array
limits the pack to the matching files, while `ignore.useDefaultPatterns`
still excludes node_modules/build artifacts/binaries. This is how the
monitoring repo packs its frontend: `repomix.frontend.json` carries

```jsonc
{
  "include": ["src/app/**/*.tsx", "src/components/**/*.tsx", "src/app/**/*.css"],
  "ignore": {
    "useGitignore": false, "useDotIgnore": false, "useDefaultPatterns": true,
    "customPatterns": ["src/app/api/**", "src/app/bootstrap/**", /* per-tree excludes */]
  }
}
```

then runs `repomix -c repomix.frontend.json` (local binary) and verifies
by decompressed-entries check. A positive include plus targeted
per-tree excludes beats same-list `!` negation: the include is the single
source of truth for what's in, so there is no cross-source re-inclusion
fight and no need to enumerate every exclusion. Use a **dedicated config
file** (not the repo's main `repomix.config.json`) so the main pack
stays unmodified; the dedicated config + a small runner script can sit
untracked in the repo root (`repomix -c <file>` re-runs it on demand).
If the repo already ships a dedicated slice config + runner script,
reuse them verbatim instead of hand-editing the main config.

#### Negative exclusion (no include list)
When you only need to drop subtrees and keep everything else, add the
directories/files you want EXCLUDED to `ignore.customPatterns`. Excluding
works; to keep only a slice, use the subtree-exclude + negation pattern
shown below. For pure exclusion (drop tests/, worker/, database/), just
add the positive patterns:

```jsonc
// repomix.config.json — add to ignore.customPatterns:
"tests/**",
"worker/**",
"database/**",
"scripts/**",
"k8s/**",
"src/server/**",
"src/middleware/**"
```

Then:
```bash
repomix --output repomix-ui.xml   # or npx repomix@latest; locally-installed repomix is faster
```

This produces a pack containing only the remaining dirs (e.g. `src/app`,
`src/components`, `src/hooks`, `src/stores`, `src/lib`, root config files).

### Config-level `exclude` array (simpler alternative)

Repomix's config also accepts a top-level `"exclude": [...]` array that
works alongside `"include": [...]` — it subtracts from the include set
before packing. This is simpler than the `ignore.customPatterns`
three-source dance when you just need to drop a subtree from a
positive-include pack:

```jsonc
{
  "include": ["src/app/**/*.tsx", "src/components/**/*.tsx"],
  "exclude": ["src/app/api/**", "src/lib/**"],
  "removeHeadComments": true,
  "removeEmptyLines": true,
  "output": { "path": "repomix-ui.xml" }
}
```

Run with `repomix --config repomix-ui.json`. The `exclude` array does
NOT fight the three-source ignore stack — it is a direct filter on the
included file set. Prefer this over `ignore.customPatterns` for
one-off slice packs; use `ignore.customPatterns` only when you need
to modify the repo's standing config.

**Excluding works; re-including specific files often does NOT — and ONLY
across sources.** A blanket positive rule can be undone by a `!` negation
*in the same list* (that is how slice-subsetting works: `src/**` plus
`!src/app/(approver)/principal/**` in one `customPatterns` array). But a
negative (`!`) rule in one source does not reliably undo a blanket positive
in another:

1. `repomix.config.json` → `ignore.customPatterns`
2. `.repomixignore` (loaded when `ignore.useDotIgnore` is true; the
   config's `useDotIgnore` does NOT gate the `.repomixignore` file itself,
   only the generic `.ignore` handling)
3. `.gitignore` (loaded when `ignore.useGitignore` is true)

A `!file.md` pattern appended to `customPatterns` while `*.md` / `**/*.md`
also exist elsewhere (or even in the same list) silently keeps the file
excluded. Toggling `useDotIgnore` to false still left the file excluded
in one run because the `.gitignore` layer and the config layer both
contribute. The reliable procedure:

1. Find EVERY source of the blanket rule:
   ```bash
   grep -n '\.md' repomix.config.json .repomixignore .gitignore
   ```
2. Remove the blanket rules (`*.md`, `**/*.md`, `docs/**`) from each
   source you must touch — do NOT rely on cross-source negation. If the
   repo has a blanket `docs/**` in `customPatterns`, deleting the doc
   files you want requires removing that line, and it drags in every
   other doc in the repo — accept that trade-off or add back-targeted
   exclusions for the docs you do NOT want.
3. If the target files sit in a subtree the user wants wholesale (e.g.
   `docs/**` is the blanket rule and the user wants specific docs in the
   pack), deleting those files from disk before packing is not an option
   — the correct move is to remove the blanket rule from the source that
   carries it, then add back-targeted exclusions for the parts of the
   subtree the user does NOT want. Cross-source negation is not a
   substitute for this.
4. Re-run and VERIFY by decompressing the actual output:
   ```python
   import gzip, re
   data = open('repomix-output.xml','rb').read()
   if data[:2] == b'\x1f\x8b': data = gzip.decompress(data)
   text = data.decode('utf-8','replace')
   files = re.findall(r'<file path="([^"]+)"', text)
   print(len(files), [f for f in files if f.startswith('docs/')])
   ```
   The file-summary notes section lists the active custom ignore
   patterns — grep it to see which source actually won.
5. Revert tracked files (`git checkout -- repomix.config.json
   .repomixignore`) only after you have a pack that verified-contains
   what you want; keep the output self-excluded by adding its own name to
   `customPatterns` so subsequent runs in the repo don't pack it.

Never trust "it should be in the config now" — the only proof is the
decompressed pack's `<file path=...>` entries.

**Blanket rules in `.repomixignore` beat `useDotIgnore: false` in a
config file.** A top-level `.repomixignore` in the repo root is
loaded by repomix directly (it is the dot-ignore file itself, not
governed by the `useDotIgnore` toggle). Blanket rules like `*.md`,
`**/*.md`, `docs/**` in that file will silently exclude target files
even when the config file has `useDotIgnore: false`.

Before any positive-include pack, check for and handle this file:

```bash
# Find every source carrying the blanket rule
grep -n 'md\|docs' .repomixignore .gitignore repomix.config.json 2>/dev/null

# If .repomixignore has the blanket rules, temporarily rename it
mv .repomixignore .repomixignore.bak
npx repomix --config /tmp/repomix-slice.json -o /tmp/slice.md --style markdown
mv .repomixignore.bak .repomixignore
```

Always restore the file after packing. Verify the output contains the
target files before deleting the temp config.

**Same-source negation IS the supported slice recipe.** For "pack only
these paths" requests where other top-level files and directories may
remain in the pack, the working pattern is: add the parent subtree
(`src/**`) to `customPatterns`, then append `!<path>` for each keep
path, all in the same list. Verify with the decompressed-entries check —
a slice pack of 130 principal files out of a 2,300-file repo is the
expected shape (~3 MB compressed).

For a pure-slice request (ONLY the listed files, no root config files,
no other directories), use the post-hoc extraction recipe in
`references/slice-extract.md` instead — it is the reliable path and
avoids fighting the three-source ignore-rule stack.

### Pitfalls
- **`output` config field must be an object, not a string.** `"output": "repomix-operator.xml"` fails with `Invalid type: Expected Object but received "string"`. Use `"output": { "path": "repomix-operator.xml" }`.
- **`output.path` in config is often ignored** — repomix writes to `repomix-output.xml` in cwd regardless. Plan to `mv` after the run. Consistent in v1.18.0.
- `--no-default-patterns` strips built-in ignores (node_modules, .git, etc.)
  but does NOT stop `useDotIgnore`/`useGitignore` from loading `.repomixignore`
  and `.gitignore`. If you need a clean slate, use `--no-default-patterns
  --no-gitignore --no-dot-ignore` together.
- **`--include` CLI flag (v1.19.0+) DOES work** for a multi-tree named slice — `repomix --include "src/app/(admin)/**,src/app/api/admin/**,src/components/admin/**" --output ~/Desktop/admin-repomix.xml` packs exactly those trees (verified: 303 files / ~93k tokens). Quote the pattern (parentheses in `(admin)` are shell-special) and check the pack-summary file count before handoff. Prefer this over the config-level include dance for one-off slices; fall back to the config `"include"` array only if the CLI flag misbehaves on your version.
- After editing `repomix.config.json`, run from the repo root so the config
  is auto-loaded. From a different cwd, repomix may not find it.
- The `customPatterns` in config are gitignore-style patterns. `**` matches
  recursively; a bare `tests/` matches only the top-level `tests` dir.

## Remote pack (without cloning locally)

```bash
npx repomix@latest --remote 'https://github.com/owner/repo.git' \
  --remove-comments --remove-empty-lines --compress \
  --output repomix-remote.xml
```

- By default, repomix does NOT load the remote repo's `repomix.config.json`
  or `.repomixignore` (security: don't trust remote configs). Add
  `--remote-trust-config` to load them.
- Without `--remote-trust-config`, the remote pack uses only repomix's
  built-in default ignore patterns — so `node_modules`, `.next`, `coverage`
  etc. are still excluded, but repo-specific ignore rules are not.
- To pack a non-default branch: `--remote-branch feat/my-branch`.

## Output format

The output is a single XML file by default (`.xml`). The `--output` path extension does NOT control the format — repomix detects it by content, not by extension. To get plain-text/markdown output, use `--style markdown` (`--format` is the older flag name and may not exist in the installed version; confirm with `repomix --help | grep style` before running):

```bash
repomix --remove-comments --remove-empty-lines --style markdown \
  --output repomix-frontend.txt
```

- `.xml` (default): `<repomix>` wrapper with `<file_summary>`, `<directory_structure>`, `<files>` blocks.
- `.md` / `--format markdown`: flat file listing, no XML wrapper — easier to read in an editor or feed to an LLM.

## Locally-installed repomix

If `repomix` is already on PATH (installed via `npm i -g repomix`), use it directly instead of `npx repomix@latest` — it's faster and skips the npx fetch. Check first:

```bash
which repomix && repomix --version
```

If not found, fall back to `npx repomix@latest`.

### Repo-root invocation

When the repo has a `repomix.config.json`, run bare `repomix` from the repo
root so the config is auto-loaded (the `--input` flag does not exist in
recent versions — `--init` is the closest suggestion; config is picked up
from cwd). Pass `--output NAME` or `mv repomix-output.xml NAME` after.

A `--config <file>` argument requires the file to exist at the **exact
relative path you pass it** — always `cd` to the repo root first, then pass
the config path relative to cwd. From a different cwd, repomix will not
find the config.

### Running multiple packs in one session

When the user wants more than one pack (a full pack and a frontend
slice), run each sequentially with its own `--config` and `--output`
argument:

```bash
npx repomix@latest --config repomix.config.json --output repomix-output.xml
npx repomix@latest --config repomix.frontend.json --output repomix-frontend.xml
```

Each invocation is independent — no cross-pack contamination. Verify each
output's file count and token total from the pack summary on completion.

## Pitfalls
- **A pack is a snapshot — re-run before reusing or trusting it.** Packs go stale the moment the tree moves (feature merges, doc updates). If a user asks "is X in the pack?" or you are about to hand off / feed a pack, re-run repomix on the current tree first — and say plainly when a pack predates recent commits. Never answer questions about pack contents from a stale pack without re-packing.
- **`--config` needs the file at that exact relative path from the cwd.** `npx repomix --config repomix.frontend.json` run from outside the repo root fails with "Config file not found" even though the file exists. Always `cd` to the repo root (or pass an absolute path) before invoking; the terminal tool's `workdir` param works too, but a bare command run from the session cwd will not find the config.
- **Large repos**: a full repo with `src/`, `tests/`, `database/`,
  `scripts/` can easily produce 2,700+ files / 35M tokens / 10 MB
  compressed. For AI context, subset to the relevant dirs (usually
  `src/app` + `src/components` + `src/lib` + `src/hooks` = ~2,000 files
  / ~400K tokens).
- **Empty-output silent failure**: repomix exits 0 and prints "All
  Done!" even when zero files match the include patterns. A pack of
  `docs/roles/` in a repo that has `*.md` / `docs/**` in
  `.repomixignore` and `repomix.config.json`'s `customPatterns` will
  produce a ~40-line file with an empty `# Files` section and no error.
  **Always check the output line count** (or the file-entry count in
  the XML) before treating a pack as complete — a line count under
  ~100 for a directory that is expected to hold dozens of files is the
  tell-tale sign of a blanket-rule block. See the "reliable workaround
  for markdown packs" recipe in the Three-Source Rule subsection above.
- **Reliable workaround for a markdown pack of a doc subtree** (no
  config edits, no cross-source fights):

  **Method A — rename `.repomixignore`** (use when the pack must carry
  repo-root-relative paths):

  ```bash
  cat > /tmp/repomix-slice.json << 'EOF'
  {
    "include": ["docs/roles/*.md"],
    "output": { "filePath": "-", "style": "markdown", "files": true },
    "ignore": {
      "useGitignore": false, "useDotIgnore": false,
      "useDefaultPatterns": false, "customPatterns": []
    }
  }
  EOF
  mv .repomixignore .repomixignore.bak
  npx repomix --config /tmp/repomix-slice.json -o /tmp/slice.md
  mv .repomixignore.bak .repomixignore
  wc -l /tmp/slice.md   # sanity: non-trivial line count
  ```

  `.repomixignore` is read directly from the repo root by the repomix
  binary regardless of any config toggle — the rename is mandatory,
  not optional. Restore it even on a failed run.

  **Method B — run from the target subdirectory** (use when the user
  wants a pack of exactly one directory with no other files, or when
  renaming a tracked `.repomixignore` is risky). A `.repomixignore` in
  an ancestor is discovered only relative to the cwd, not the repo root,
  so packing from inside the subtree bypasses the root blanket rules
  without renaming anything:

  ```bash
  cd docs/roles
  npx repomix@latest --no-dot-ignore --no-gitignore --no-default-patterns \
    --output /path/to/repo/repomix-roles.xml
  ```

  Output file paths inside the pack are **relative to the subdirectory
  cwd** (`admin.md`, not `docs/roles/admin.md`). That is correct —
  verify the count, not the path shape:

  ```bash
  grep -c '<file path=' repomix-roles.xml   # must equal the dir's file count
  ```

  Use Method A when the pack must carry full repo-root-relative paths.
  Use Method B when the user wants a pack of exactly one directory with
  no other files, or when renaming a tracked `.repomixignore` is risky
  (restoring it can get skipped on a failed run).
- **Binary files**: repomix auto-detects and excludes binary files;
  the summary line reports how many were skipped.
- **Security scan**: repomix runs a quick secret scan by default and
  reports suspicious files. It does NOT block the pack — it just warns.
  Gitleaks/trivy findings in committed files will show up as "1 suspicious
  file(s) detected and excluded" — that file is excluded from the output.
- **`--compress`** changes the output encoding but keeps the `.xml`
  extension; the file is gzip-compressed XML. Verify with
  `file repomix-output.xml` (should say "gzip compressed data") or
  `gunzip -c repomix-output.xml | head` if you need to read it.
- **Config file precedence**: `repomix.config.json` (if present in cwd)
  is loaded automatically. Its `ignore.useDotIgnore` controls whether
  `.repomixignore` / `.ignore` are read; `ignore.useGitignore` controls
  `.gitignore`. Both default to `true` when the config is present.
  CLI flags like `--ignore` are additive on top of the config, not
  replacements.
- **npx version pinning**: always use `npx repomix@latest` — the tool
  updates frequently and older versions may not have the flags you need.
  If a specific version matters, pin: `npx repomix@0.2.x`.