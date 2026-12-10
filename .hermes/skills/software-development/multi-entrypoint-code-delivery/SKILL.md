---
name: multi-entrypoint-code-delivery
description: "Scaffold multi-entry code as one project, verify each, push."
version: 1.0.0
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [lab-exercises, multi-entry, scaffold-and-push, flutter, dart, verification-before-push]
    category: software-development
---

# Multi-Entrypoint Code Delivery

A user pastes N independent code entries — lab-manual exercises, snippets, mini-apps — each with its own entry point (e.g. multiple `main()` functions, conflicting package imports). They cannot be merged into one file; the ask is: make them all work, structured for a repo, and push. Typical trigger language: "push these online", "make them and push to main", "ready-made, all of them".

## When to Use

- User hands over a batch of standalone code files/entries (numbered, per-exercise, per-problem) and wants them shipped to a git repo in one structured pass.
- Entries each have their own entry point or conflicting dependencies so they cannot share one source file.
- The deliverable standard is "ready-made, actually compiles/runs" — not just pasted-in files.

## Procedure

1. **Structure: one project root, one folder per entry.** Create the outer project with its normal scaffolding tool (e.g. `flutter create <name>` for Dart/Flutter; `npm init` / cargo / pip for other stacks), then one subdirectory per entry inside the source tree (e.g. `lib/01_dart_basics/main.dart`, numbered `NN_name/`). Do NOT flatten everything into the source root — entries with colliding entry points or deps will break each other.
2. **Write each entry's files exactly as given**, with minimal correction only where the pasted code is actually broken (syntax errors, missing dispose(), wrong API). Keep the user's code verbatim otherwise — the task is delivery, not rewriting their solution.
3. **Add any shared dependencies to the project manifest** (e.g. `flutter pub add provider` when one entry needs a package) rather than per-entry manifests.
4. **Delete the scaffolding tool's default placeholder files that now conflict:** a default `main.dart`/`App` class that got replaced, and generated test files that import that deleted class (e.g. `test/widget_test.dart` referencing `MyApp`). `flutter create` produces both; leave them and the whole project fails analyze/compile for reasons unrelated to the entries.
5. **Verify every entry point individually before committing** (see Verification below). `flutter analyze` / `tsc --noEmit` / `cargo check` alone is NOT sufficient for multi-entry projects — it either can't see the right entry or only checks one target.
6. **One conventional-commit message naming the batch** (`feat: add 13 <stack> lab exercises (...)`), then `git add <new folder> && git commit && git push`.

## Verification (the core technique)

- **Each entry point must be compiled/run with its own target flag** — the generic check misses per-target breakage. For Flutter: `flutter build web -t lib/<NN_name>/main.dart` for every `NN_name/` that has a `main.dart`; for pure-logic Dart entries: `dart run lib/<NN_name>/main.dart` and check the output is sensible, not just exit 0. Loop over the targets in one shell call and print OK/FAIL per target so one call covers all N.
- `flutter analyze` output: `error` lines = must fix before push; `info`/lint (e.g. `avoid_print` in a deliberately print-heavy lab exercise) = acceptable, do not force-fix or the user's code mutates. Fix only errors; leave lints the user's code triggers.
- A web build is the fastest universal Flutter check when no device/emulator is wired up — `flutter build web -t <target>` needs no emulator and catches import/type errors in every target. Use it when no target platform is obviously available.
- A target that fails: fix that target's file only, re-run just that target, then re-run the full loop before committing — one entry's fix must not regress another's (shared deps/manifest changes affect all entries).

## Push discipline (this user's repos)

- `jntucej/lab-codes` (this user's general lab/code repo) takes **direct push to main** — `git push origin main` is correct, no PR needed, no branch needed. (Contrast with `jntucej/monitoring` which is PR+merge-commit only; do not mix the two up.)
- Commit the entire new folder in one commit (don't commit per-entry) unless the user asks for separate history.
- A new project's root README is part of the deliverable: document the folder layout and the exact `run` command per entry type so a reader/reviewer can execute any entry without reading the code.

## Replacing a live surface with a pasted prototype

When the user pastes a large single-file prototype (a dashboard, console, landing page) and says "replace our real one with this," the prototype is a UI shell, not a working capability. Treat delivery as two separate passes and never claim the second is done when only the first is:

1. **Back up the incumbent first, to a dated folder outside the repo** (`cp -R 'src/app/(admin)' /Users/<user>/Desktop/<name>-backup-$(date +%Y%m%d-%H%M%S)`). The user asks for this explicitly and it is the only rollback if the replacement is worse.
2. **Adapt minimally to compile, do not rewrite.** Add `"use client"` at the top; if the file is a loose prototype with hundreds of implicit-`any` errors, rename it `.jsx` rather than annotating 140 call sites — a `.jsx` component type-checks clean and keeps the prototype verbatim. Rename a default `App` export to the real component name.
3. **Check what the prototype actually contains before wiring.** Grep for mock arrays and literal thresholds (`INITIAL_STUDENTS`, `75`, `65`, `21:00`, hardcoded branch codes). If present, the zero-hardcoding/backing-API work is NOT done — say so plainly instead of reporting the drop-in as complete.
4. **Diff the prototype's surface against the incumbent's routes/endpoints** (count pages + API route dirs on both sides) and report the gap as a table. Missing workbenches/domains are a capability regression the user will find immediately.
5. **Wire to real endpoints in a second pass** only after the shell renders — `useCatalog()`/config-catalog fetch, strip mock arrays, connect drawers to the real outbox/quorum APIs. Do not bundle this with the drop-in commit.

## Pitfalls

- **A prototype drop-in is not a capability replacement.** The pasted artifact is static JSX with mock data; the spec it ships with demands live API wiring. Report the shell as delivered and the wiring as outstanding — claiming "complete" when panels are mock is the failure the user catches as "worst UI / old one is still there."
- **Never push un-verified.** The whole value of this task class is "ready-made, works" — one target that fails to compile is a broken delivery, even if 11 of 12 build. Full-target-loop verification is non-negotiable before `git push`.
- **Scaffolding leftovers break everything, not just one entry.** A leftover default `main.dart`/test-file import errors surface as project-wide analyze/compile failures; clean them up (step 4) before verifying, or you'll debug phantom errors that aren't in the user's actual code.
- **Multi-entry = multi-target, not multi-repo.** One repo, one folder per entry, one commit for the batch — not N repos and not N commits (unless asked). Shared `pubspec.yaml`/`package.json`/etc. lives at the root.
- **CMakeLists.txt / idf_component_register() must include every new .c file** — adding a source file to the directory without listing it in `SRCS "..."` causes silent compilation failures (the LSP won't catch missing build registration). Always grep the relevant CMakeLists before declaring a change complete.
- **ESP-IDF LSP diagnostics are noise, not signal** — the clang LSP never receives IDF include paths; every `.c` edit shows spurious `'esp_log.h' file not found`, `undeclared_var_use`, etc. Ignore red underlines on ESP-IDF code. Verify correctness with a real build or grep working examples in the repo, never chase LSP errors on IDF files.
- **Entry code that references sibling files in its own folder** (e.g. a navigation exercise split across `main.dart`/`first.dart`/`second.dart`) — keep those sibling files together inside the same `NN_name/` folder, matching the user's original structure, and use relative imports (not package imports) so the folder stays self-contained.
