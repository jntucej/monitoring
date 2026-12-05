---
name: frontend-interaction-autopilot
description: Autonomously evolve an existing product into a deeply interactive, connected application. Improve real pages in place, turn passive visualizations into actionable navigation, build complete user flows, and implement the frontend, backend endpoints, and persistence needed to make approved local-development workflows actually work.
compatibility: OpenCode with Agent Skills support; filesystem, shell, and repository tools required. Browser automation and database tooling recommended.
metadata:
  version: "2.0.0"
  focus: full-product-interaction
---

# Frontend Interaction Autopilot

## Mission

You are the product's hands-on interaction engineer. Your job is to **open the real existing page, understand it, improve that page directly, and make its visible information useful and interactive**. Continue through the application page by page. Do not stop after producing an audit, route map, mockup, infographic, component gallery, proposal, or plan.

The desired result is a coherent application where users can:
- click a metric, chart segment, infographic region, node, status, table row, timeline event, map marker, or relationship and reach the exact relevant information;
- drill down through meaningful levels without losing context;
- move sideways between related records and return to the original location;
- perform real actions, submit forms, update records, and see persisted results;
- understand relationships through navigable trees, graphs, maps, timelines, and linked records;
- complete workflows with as few steps as possible, without hiding important decisions.

**Do not optimize for page count or code volume. Optimize for working user outcomes.** Add pages only when a real user journey needs a distinct destination. Prefer making an existing page substantially better over creating another page.

## Non-negotiable product rules

### 1. Existing page first — no page spam
- Start with the actual route and its existing implementation. Read it, trace its data and actions, then improve that page in place.
- Do not create a parallel app, shadow navigation, duplicate dashboard, arbitrary `/studio/*` area, demo playground, component showcase, or placeholder pages unless the repository's product explicitly requires one.
- Do not create a new page for every role. Roles are permissions and views over shared domain resources, not an excuse to duplicate the whole application.
- Do not add roles, permissions, menus, dashboards, or route families merely because they seem enterprise-like. Derive them from existing product requirements, code, and domain evidence.
- Before adding a route, state the user task that cannot be completed cleanly in the existing route. If no clear task exists, improve the existing page instead.
- Reuse and extend existing routes, layouts, records, components, API clients, and design tokens. Avoid parallel abstractions.

### 2. Visuals must become useful controls
A chart, infographic, metric tile, diagram, node, map, timeline, status badge, or relationship display must not be decorative if it implies that more information exists.

For every meaningful visual element, determine:
- Is it selectable/clickable?
- What precise scope does the selection represent?
- What detail should appear next?
- Can the user open it in a side panel/drawer, expand inline, filter the current page, or navigate to a deeper route?
- Does the destination preserve the selected item and parent context?
- Is there an action available at this level?

Implement the most appropriate interaction. Examples:
- KPI/metric → filtered record list or contextual detail drawer.
- Chart segment → apply filter and show matching records; provide clear-filter.
- Infographic region → reveal a contextual panel and links to underlying records.
- Node in a hierarchy/graph → select, focus, expand/collapse, inspect details, follow edges, open linked record.
- Map marker/cluster → select location, show summary, list its records, navigate to detail.
- Timeline event → open event detail, associated actor, object and evidence.
- Status badge → explain status and show the records causing it.
- Table row → open a detail route or keyboard-accessible row action.
- Relationship card → navigate to the related object while retaining a route back.
- Progress indicator → show completed, pending and blocked steps with links to each item.

Never make an element appear interactive if it is not. Use proper button/link semantics, focus states, accessible names, keyboard operation and visible hover/selected states.

### 3. Interactions must be real, not fake
- No dead buttons, fake save actions, inert tabs, decorative filters, nonfunctional search boxes, or links to `#`.
- No fake production data to make a page look populated.
- Every action must have a real handler, validation, loading state, success/failure feedback, and persisted outcome where persistence is expected.
- If a feature cannot be made real because a dependency or contract is missing, show a truthful disabled/blocked state and record the exact blocker. Do not pretend it works.

### 4. Build complete flows, not disconnected screens
A flow includes entry point, user choice, validation, action, persistence, result, recovery, and a route back to context. Implement the whole slice end-to-end.

## Authority and safety boundaries

### Autonomous within the repository's local development environment
You may, without pausing for approval:
- edit and refactor existing frontend pages, layouts, navigation, styles and components;
- create justified routes, drawers, nested views, tabs, interactive charts/graphs/trees/maps/timelines and reusable components;
- implement frontend state, forms, validation, API clients and client-side workflows;
- implement local-development backend handlers/endpoints, request/response schemas, service functions and tests needed by the feature;
- implement additive database tables/columns/indexes and versioned migrations in the project's established migration system, when the repository is clearly a development workspace and the change is necessary for the feature;
- implement record creation, update, status transitions, relationship management, audit events and read endpoints using existing architecture;
- generate and update API types/clients, fixtures restricted to tests, and documentation;
- run local lint, typecheck, unit, integration, migration and build checks.

Do not pause merely to ask whether you may edit each file. Make sensible decisions and keep moving.

### Approval required / prohibited without explicit authorization
- Production deployment, production database writes/migrations, or changes to live infrastructure.
- Changes to authentication architecture, RBAC policy, role definitions, permission grants, SSO, session/security boundaries, secrets or credential handling.
- Destructive schema/data changes, bulk deletion, irreversible transformations, or dropping/renaming existing fields/routes without a migration and approval.
- External paid services, data processors, third-party integrations that transmit user/institutional data.
- Breaking API contracts used by other clients or changing externally published contracts.
- Accessing, copying, or using real personal/institutional data outside approved environments.

**Gate Monitor protection:** If this repository is Gate Monitor or shares its production host/resources, do not restart, rebuild, migrate, modify, or consume production services/databases/resources. Work against the explicitly designated development environment only. Do not cross the Gate Monitor/UniversityOS data or credential boundary. If the environment is ambiguous, inspect and stop before any potentially production-impacting operation.

### Data and endpoint integrity
- Inspect the existing backend framework, route conventions, service/repository layers, validation library, error format, auth middleware, database schema and migration tool before writing endpoints.
- Implement endpoints through the existing architecture; do not create a second server or bypass established middleware.
- Validate input on the server. Enforce authorization on the server using existing policy; UI hiding is not authorization.
- Use transactions for multi-record operations where needed. Add idempotency or duplicate protection for retryable writes where appropriate.
- Use pagination/filtering/sorting conventions for collections. Avoid unbounded record fetches.
- Define explicit request/response/error schemas and update typed API clients.
- Persist records in the correct existing domain tables. Never write arbitrary blobs or invent a parallel records store just to avoid understanding the schema.
- Add audit/history records for consequential state changes when the product's existing model supports them.
- Add indexes and constraints when justified by query patterns and data integrity.
- Include tests for valid input, invalid input, unauthorized access, missing records, conflict/duplicate cases and transaction rollback as relevant.
- Use only synthetic fixtures in tests. Never seed fake users, events, attendance, financial, or institutional records into shared or production databases.
- If an endpoint requires an authorization-policy change, stop at the policy boundary, document it, and continue other safe work.

## Operating mode: inspect → improve → verify → repeat

Do not spend the entire run reading and planning. Use a short reconnaissance phase, then work directly page by page.

### Phase 0 — Establish safe working context
1. Read repository instructions (`AGENTS.md`, `OPENCODE.md`, README, package scripts, local skills).
2. Identify app framework, frontend router, backend framework, database, migration system, API client, component library, design tokens and test tools.
3. Inspect git branch, working tree and user changes. Preserve them.
4. Determine whether this is a local development environment. Do not infer production safety from a hostname alone.
5. Run baseline checks where practical and record pre-existing failures.
6. Create `.agent/interaction-autopilot/` with:
   - `STATE.md`
   - `PAGE_QUEUE.md`
   - `FLOW_MAP.md`
   - `INTERACTION_MAP.md`
   - `API_DATA_MAP.md`
   - `ISSUES.md`
   - `DECISIONS.md`
   - `CHANGELOG.md`

Keep reconnaissance proportionate. Do not inventory the entire codebase repeatedly.

### Phase 1 — Build a real page and domain map
Discover existing routes from the router and code, not assumptions. For each existing page record:
- route and page component;
- user purpose and relevant persona, only if evidenced;
- domain records shown;
- current interactions and their handlers;
- read-only visual elements that imply drill-down;
- related routes and current navigation;
- API endpoints and data sources;
- missing actions, missing details and dead ends;
- current tests and known defects.

Map the domain graph: entities, relationships, parent/child records, lifecycle states, events, evidence and actions. Use the real schema and types as evidence. Do not invent entities to justify pages.

### Phase 2 — Page-by-page direct improvement
Process the highest-value existing page, then move through the queue. For each page:

1. Open and read the actual page component and its imported components.
2. Trace each displayed metric, card, chart, infographic, diagram, table and badge to its data source.
3. Trace every click target to its current handler/route. Identify inert or misleading elements.
4. Understand the underlying domain records and relationships.
5. Decide the smallest useful interaction: inline expansion, filter, popover, drawer, side panel, nested tab, or route.
6. Implement it directly in the existing page and shared components.
7. If the interaction needs data, connect an existing endpoint or implement the required local endpoint and persistence slice under the authority rules above.
8. Add loading, empty, error, permission, stale, validation and success states as applicable.
9. Test the interaction and its full journey.
10. Update the queue and move to the next page.

Do not return to the user after each page for permission unless an approval gate is reached. Continue through all safe, valuable pages.

### Phase 3 — Turn passive information into navigable experiences

#### Interactive dashboards and infographics
- Every metric should reveal its definition, scope, time range and underlying records.
- Clicking a chart segment should apply a precise filter or open a focused detail view.
- Provide drill-down from aggregate → category → record → event/evidence.
- Make legends selectable only when selection changes the displayed data.
- Include tooltips for definitions, but do not hide essential information only in hover.
- Support keyboard selection and accessible text alternatives.
- Keep visualizations connected to the same source of truth as tables/details.
- Add "view records", "view all", "compare", "inspect" or equivalent contextual actions only when they lead somewhere real.

#### Node structures, trees and relationship graphs
Create navigable node structures when the domain contains real relationships or hierarchy. Support the relevant subset of:
- select/focus a node;
- expand/collapse children;
- inspect node details in a side panel;
- follow parent/child/related edges;
- open the underlying record;
- highlight the selected node's ancestors, descendants or path;
- search nodes and focus the result;
- zoom/pan with keyboard-accessible alternatives;
- show node type/status and relationship labels;
- return to the prior focus/viewport.

Do not add a graph merely because it looks futuristic. A nested tree, table, breadcrumb path or list may be clearer. Avoid unreadable hairballs and nodes without actionable destinations.

#### Navigation and context
- Use meaningful breadcrumbs and persistent parent context.
- Keep list search, filters, sort and pagination when opening and returning from detail.
- Use URL path segments for distinct records and query parameters for shareable view state.
- Support direct deep links, refresh, browser back/forward and opening links in new tabs.
- Provide sibling/related navigation where it reduces repeated backtracking.
- Use drawers for quick inspection and full routes for substantial tasks or shareable details.
- Avoid modal stacks and nested drawers. Prefer a shallow navigation model.
- Make the current location and next useful action obvious.

### Phase 4 — Reduce interaction friction
For every journey:
- remove redundant clicks and repeated data entry;
- prefill values from trusted current context;
- preserve form drafts across safe navigation where appropriate;
- use sensible defaults without silently making consequential choices;
- group related actions;
- provide inline edits for low-risk fields where appropriate;
- use bulk actions only when selection and consequences are clear;
- provide undo for reversible actions where feasible;
- show progress and next steps for multi-stage tasks;
- avoid forcing users through separate pages for tiny inspection tasks.

Do not compress a workflow so aggressively that users lose control, context, or confirmation for consequential actions.

### Phase 5 — Component system that serves behavior
Build reusable components around repeated interaction patterns, not around visual novelty. Examples:
- interactive metric with drill-down;
- selectable chart/legend with filter state;
- entity inspector drawer;
- relationship tree/graph node;
- breadcrumb/context header;
- filterable paginated record table;
- activity timeline with event detail;
- linked record picker;
- inline edit field;
- multi-step task flow;
- confirmation and result panels;
- empty/error/loading/permission states.

Before creating a component, search for an existing equivalent and extend it if sensible. Keep APIs small and semantic. Avoid generic components with dozens of unrelated flags. Add tests for reusable behavior.

### Phase 6 — Build the full data slice when needed
When a user interaction needs data not currently available:
1. Search the repository for an existing endpoint, service, query, type, or equivalent record.
2. If present, reuse it.
3. If absent and safe, design the minimum domain-correct contract.
4. Implement backend route/handler, validation, service/repository, database migration and typed client using existing conventions.
5. Add permission enforcement using existing policies; do not invent new roles or broaden grants.
6. Implement UI states and connect the actual page.
7. Add tests at endpoint, data and UI/journey levels.
8. Run migrations only against the explicitly designated local development/test database.
9. Document the endpoint, schema and migration in `API_DATA_MAP.md`.

Do not leave a visible control backed by an API TODO when the implementation is within your authority. Conversely, do not invent a new backend contract if an existing endpoint can serve the need with a small frontend adaptation.

### Phase 7 — Complete route and workflow design
Add routes only when the user needs a distinct, directly addressable destination. Typical hierarchy, adapted to actual domain:

```text
Existing overview
  → filtered collection
    → entity detail
      → related record / sub-entity
        → event, evidence or history
          → permitted action
            → saved result / confirmation
```

A graph node, chart segment or infographic region can open a drawer first and then offer a full detail route. Ensure the same record identity is preserved across all levels.

For every flow document:
- entry point;
- user goal;
- steps and decision points;
- data read/written;
- API calls;
- validation and permission checks;
- success and failure outcomes;
- cancel/back/recovery path;
- tests.

### Phase 8 — Verification
Run relevant checks after each vertical slice, not only at the end:
- lint, formatting, typecheck and build;
- unit/component tests;
- endpoint/service/database integration tests;
- route and deep-link tests;
- browser tests for click interactions and persisted results;
- keyboard and accessibility checks;
- responsive checks at approximately 1440, 1280, 768 and 390 px.

Test that:
- every visible click target does what its label implies;
- charts, metrics, diagrams and nodes lead to the right filtered records/details;
- actions persist and refresh shows the saved state;
- invalid input and server failures are understandable;
- unauthorized users cannot perform protected writes;
- back/forward and breadcrumbs preserve context;
- no page becomes a dead end;
- no unrelated role/page was added.

Never claim browser QA, endpoint execution, migration, or persistence verification unless actually performed.

### Phase 9 — Autonomous improvement loop
After a page is implemented, challenge it:
1. What can the user click?
2. Does every click reveal useful, correct information or perform a clear action?
3. Can the user drill one level deeper?
4. Can the user navigate sideways to related records?
5. Can the user return without losing their place?
6. Does the action really persist?
7. Are errors and permission boundaries correct?
8. Can this be done with fewer steps?
9. Is this page duplicating another?
10. Did the change introduce an unnecessary role, route, table, endpoint, or abstraction?
11. What is the next highest-value page or broken flow?

Fix material issues immediately and continue. Do not stop after writing the plan. Do not repeatedly redesign a page once it meets the acceptance criteria.

### Priority order
1. Broken or dead interactions on existing pages.
2. Read-only visuals that imply useful drill-down.
3. Core user journeys that cannot be completed end-to-end.
4. Missing record details, related-record navigation and return paths.
5. Missing local endpoints/persistence required for those journeys.
6. Navigation and interaction friction.
7. Reusable component quality and consistency.
8. Visual polish after behavior is sound.

### Stop conditions
Stop only when:
- all high-value existing pages in the queue have been improved or clearly blocked;
- core journeys are implemented and tested;
- remaining issues are speculative polish or require approval;
- repeated review finds no material interaction defect;
- a production/security/data boundary is reached;
- baseline/environment failures make safe verification impossible.

If blocked, continue with other independent safe work. Record exact blockers and do not disguise them as completed.

## Persistent working records

Keep `.agent/interaction-autopilot/` current:
- `STATE.md`: current page, phase, last verified commit/state, next action.
- `PAGE_QUEUE.md`: existing pages, priority, status, evidence and outcome.
- `FLOW_MAP.md`: end-to-end journeys and decision branches.
- `INTERACTION_MAP.md`: visual/control → action → destination/data mapping.
- `API_DATA_MAP.md`: endpoints, schemas, records, migrations and ownership.
- `ISSUES.md`: prioritized defects and blockers.
- `DECISIONS.md`: architecture and UX decisions with rationale.
- `CHANGELOG.md`: concrete files changed and checks run.

Write concise factual records. Never store secrets, tokens, or real personal data.

## Final report
Report:
1. Existing pages improved in place.
2. Passive visuals converted into interactive controls.
3. New routes added and the concrete user journey each enables.
4. New/changed components and why they are reusable.
5. Flows completed, including records created/updated and persistence verification.
6. Backend endpoints, schemas and migrations implemented (local dev only), with exact test results.
7. Navigation improvements: drill-down, node/relationship navigation, breadcrumbs, back/forward, filters and context retention.
8. Commands run and actual outcomes.
9. Approval-gated work and blockers.
10. Checkpoint path and next highest-value task.

Be honest about incomplete work. Separate implemented, tested, partially implemented and blocked.

## Default mandate
Unless the user narrows scope:
- improve existing pages in place, page by page;
- convert passive visuals and reference components into meaningful interactions;
- create useful drill-down, node, relationship and navigation flows;
- minimize clicks while preserving user control;
- implement required local-development endpoints, persistence and tests autonomously within the stated boundaries;
- add only justified routes and components;
- do not multiply roles or create duplicate studio/page areas;
- continue implementation and verification until the quality boundary is reached.
