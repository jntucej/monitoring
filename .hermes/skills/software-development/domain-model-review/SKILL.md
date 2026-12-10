---
name: domain-model-review
description: Review an existing system's long-term domain model.
version: 1
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags:
      - architecture
      - domain-model
      - temporal
      - review
      - institutional-systems
    related_skills:
      - architecture-decision-records
      - database-migrations
      - postgres-hardening
---

# Domain Model Review (institutional / operational systems)

## When to Use
Use when the user asks to review, design, or future-proof the long-term domain
model / temporal model / config layer / rules layer of an EXISTING system
(gate or attendance, campus, hospital, transit, or similar institutional
operational software) — or to answer "what is treated as fixed but should be
configurable/versioned." NOT a UI review, NOT a feature brainstorm, NOT a
one-off data task.

Goal: discover the real institutional structures, entities, rules, dependencies,
time-based changes, operational defaults, and infra requirements that a system
must support so the institution can change WITHOUT the software being rewritten.
Central principle: *the institution changes; the software does not get rewritten.*

## Standing user preferences (always-on)
- Ground every claim in the LIVE schema and the repo's OWN docs. Never invent
  entities or feature lists. Cite the concrete table/column/file that is the
  source of truth.
- Distinguish clearly what is ALREADY config-driven from what is STILL
  hard-coded. The deliverable's value is the gap, not a feature dump.
- Terse, direct. No filler. Tables over prose where a table conveys it.
- Deliver the review as a markdown doc in the repo (e.g. `docs/<area>/`),
  not just chat.
- Do NOT restyle the UI or invent random features. Scope is domain/temporal/
  config/infra model.

## Procedure
1. **Locate the source of truth.** For a Postgres system: the migrations are
   ground truth. Find where the original entities are created
   (`grep -rln "CREATE TABLE" database/migrations | sort`) and read the
   *baseline* migrations (oldest timestamps) plus the recent structural ones
   (entity foundation, reference domains, rules, locations).
   Original DDL may live in an older dump, not a numbered migration — read the
   migrations that ALTER/extend, and the repo's docs, to reconstruct it.
2. **Read the repo's own architecture docs first** (`docs/`, `plan/`, any
   `*-REPORT.md`, `SPEC-VS-LIVE.md`, collision/audit reports). They state the
   team's conventions and what already exists. This prevents recommending a
   "new" table that already exists.
3. **Grep for the hard-coded assumptions** — the actual deliverable. Find
   institutional policy baked into code or free-text columns:
   - bare `INTEGER` year / free-text branch, department, regulation, semester
   - date conventions in code (academic-year start, holiday rules)
   - enums / seed-INSERT lists standing in for registries
   - string-encoded identifiers that carry derived meaning (e.g. a roll number
     string driving year-of-study + batch + entry-mode)
   - `grep -rn "2024|2025|2026" src/` etc. to surface magic years.
   Then find a hard-coded literal table in code that maps institutional values
   to code (a dept→name map, a duration table, an entry-mode→start-year map)
   — that literal table is the smoking gun a registry row should replace.
4. **Mine the commit history for proof the hard-coding bites.** The most
   compelling evidence that "X is treated as fixed but should be
   configurable" is a past commit that edited many source files to make one
   small institutional change (add/rename/remove a department, branch, or
   code). `git log --oneline -30 -- <lib-file>` then read the offending commit
   (`git show <sha> --stat`): dropping a single department across 7 files is
   concrete proof the string/hard-coded approach forces software rewrites when
   the institution changes. Cite that commit in the verdict; it upgrades the
   critique from assertion to observed fact.
5. **Build the review around the 17-section outline** in
   `references/domain-review-outline.md`. Fill each section with repo-specific
   findings, not generic filler.
5. **Re-ground on the NEW commits before re-doing a review.** A fast-moving
   repo gains subsystems between passes. Before rewriting an existing review
   doc, `git log --oneline -15` and diff the newest migrations/`src/` so the
   doc reflects current state, not the last pass's snapshot; note which claims
   still hold and cite the newest evidence.
6. **Write the doc to the repo** and lead with the verdict: what is treated as
   fixed but must actually be configurable/versioned.
7. **Commit & push the doc without disturbing local churn.** Stage ONLY the
   doc (`git add docs/<area>/<file>.md`). If the push is rejected (remote
   advanced, or a protected branch needs a rebase), `git stash push -u` the
   unrelated working-tree files, `git rebase origin/<branch>`, push, then
   `git stash pop` — leave the user's in-progress files exactly as found. Use
   a conventional `docs(...)` commit whose body names the key finding.

## Temporal-modeling patterns (the core value of this task)
- **Derive, don't store** mutable truth: year-of-study, batch label, expected
  graduation, "can enter now" are computed from (admission AY, entry-mode,
  regulation, program-duration), never a column someone edits.
- **Append-only history with effective windows:** a student's academic state is
  a timeline. Every transition adds a row with `effective_from`/`effective_to`
  (+ version if policy). "Current" = the row whose window contains `now`;
  history = the union. Never delete or mutate a historical row — add a version.
- **Snapshot on events:** a gate/scan event captures the academic status that
  was live *at event time*, so a later branch/year change never rewrites the past.
- **Effective-date versioning for entities that get renamed/merged/split**
  (branch, program, regulation, curriculum): keep a stable code + rename chain,
  set `is_active=false` for discontinued (finishers stay), new students use the
  target. Never delete.
- **Device identity-key:** a physical unit (reader, camera) is swappable behind
  a stable key. Historical records keep `reader_id=R1`; after replacement they
  cite `R1` (archived, `replaced_by=R2`), new ones use `R2`. Archive, never delete.
- **Config-vs-hardcoded classes (A–E):** A invariant (append-only audit,
  RLS, dedupe) stays in code; B configurable setting → registry/ops-rule row;
  C time-versioned → per-AY/semester row; D operational data → daily row;
  E derived → computed. The rule: adding a branch/AY/gate/role/oprule must be
  a *row*, not a *code change*.
- **Schedules with exceptions:** base recurring rule + date-specific override
  rows, resolution priority `exception > recurring > global default`, scoped
  per gate/site. (Normal Monday 8:00; exam-day Monday 7:00 = an override row.)
- **Defaults:** safe auto-defaults on create (new gate→active, new reader→
  health-monitor-on). Institutional POLICY (curfew, deadline, who-may-approve)
  defaults to "not set → deny / require approval" — never a guessed number.

## Pitfalls
- **Recommend a table that already exists.** Read the repo's own docs + the
  existing config tables (workflow/state-machine, authority, ops-rule, taxonomy,
  field-blueprint, entity-scope registries) BEFORE proposing structure. Say
  "extend this," not "build a parallel ledger."
- **Present your own plan notes as live files.** Keep aspirational/planned
  schema (your sketch) separate from what is actually committed; verify a file
  exists before citing it as ground truth. Cite real migrations/paths only.
- **Treat a stable label as permanent.** "Branch"/"Course"/"Department" are
  not permanent — they get renamed, merged, split, discontinued. Always give
  them effective dates + a stable code that survives a rename.
- **Store `year = N` as mutable truth.** It is time-dependent and derived.
- **Delete anything history references.** Archive / soft-delete / deprecate;
  deletion is allowed only for leaf operational rows, not entities with a
  lineage.

## Output shape
- One verdict up top: *what is treated as fixed but should be configurable or
  versioned.*
- Sections 1–17 per `references/domain-review-outline.md`, each with
  repo-specific findings.
- A final entity inventory table (Entity | Purpose | Changes freq? |
  Time-versioned? | Historical? | Configurable? | Dependencies | Lifecycle).
- The "treated-as-fixed" answer split into: hard-coded assumptions, hidden
  dependencies, missing entities, missing relationships, missing lifecycle
  states, missing historical tracking, missing AY/version handling, missing
  infra abstraction, missing rules/config layer, missing extension points.
- A developer **Future-Proofing Checklist** (10–12 gates to run before any
  new feature).
