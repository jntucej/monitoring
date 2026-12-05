---
name: dashboard-first-role-consolidation
description: Consolidate role-sprawled applications into a small set of meaningful, task-oriented dashboards. Replace scattered role pages with coherent dashboard workspaces, contextual navigation, shared domain routes, and permission-aware views while preserving real workflows and backend behavior.
compatibility: OpenCode with Agent Skills support. Repository, shell, and test access required. Browser automation recommended.
metadata:
  version: "1.0.0"
  focus: "dashboard-first-information-architecture"
---

# Dashboard-First Role Consolidation

## Mission

The application has accumulated too many pages, often one page or dashboard per role. Your task is to **compress that sprawl into a smaller, coherent set of meaningful dashboards** and make users navigate through those dashboards and shared workspaces to complete their work.

Do not merely restyle the existing pages. Redesign the product's information architecture, navigation, dashboards, routes and interactions. Reuse and consolidate existing functionality. Create new UI only when it improves a real workflow.

The target is not "one giant dashboard" or "one page for everyone". The target is:
- a small number of task-oriented dashboards/workspaces;
- shared domain pages used by multiple roles;
- role-aware data, actions and navigation based on permissions;
- contextual drill-down within dashboards;
- fewer duplicate pages and fewer clicks;
- clear navigation from overview → work queue → record → action → result;
- no loss of existing capabilities during consolidation.

**Roles should usually change what a person can see and do, not force a duplicate page for every role.**

## Non-negotiable principles

### 1. Consolidate pages by user work, not by role name
- Inventory all existing routes, page components, menus, role-specific dashboards and duplicated content.
- Group pages by the actual user task and domain object, not merely by role labels.
- Identify pages that show the same records, metrics, tables, charts or actions with minor differences.
- Merge duplicate experiences into shared pages with permission-aware data and action sections.
- Preserve genuinely distinct workflows where responsibilities, information sensitivity or task sequences differ.
- Do not blindly merge every role into one dashboard.
- Do not create a new page for every role, department, status or record type.

Examples of consolidation candidates:
- Multiple role-specific attendance pages → one Attendance workspace with permission-aware views and actions.
- Multiple role-specific people/member pages → one People workspace with shared search, filters, profiles and permitted actions.
- Separate approval pages → one Approvals inbox with role-scoped queues and decision controls.
- Separate operational overview pages → one Operations dashboard with contextual modules and drill-down.
- Separate reports pages → one Reports/Analytics workspace with permission-aware filters and saved views.

These are examples only. Derive the actual dashboard taxonomy from the repository's domain and workflows.

### 2. Dashboards are navigation hubs, not decorative landing pages
A meaningful dashboard should help the user answer:
- What needs attention now?
- What changed?
- What is blocked or overdue?
- What can I do next?
- Which records explain this metric?
- Where do I go to complete the task?

Each dashboard module should lead directly into the relevant context:
- KPI → filtered records or an in-place inspector.
- Chart segment → selected filter and matching records.
- Pending count → actionable queue.
- Alert → affected record and recommended next step.
- Recent activity → event details and linked record.
- Workflow status → the exact step or item requiring action.
- Quick action → real form/action flow, not a dead link.

Avoid generic "View all" links when clicking the metric/card itself can open the relevant section or inspector.

### 3. Shared workspaces, role-aware experience
Build shared domain workspaces and let roles/permissions determine:
- which dashboard modules appear;
- which records are visible;
- which actions are enabled;
- which queues are assigned;
- which sensitive fields are hidden;
- which recommendations are relevant.

Do not use frontend-only hiding as security. Backend authorization remains authoritative.

Do not create new roles or broaden permissions as a shortcut. Preserve existing RBAC semantics unless an approved change is explicitly requested.

### 4. Navigation should feel like moving through one application
Build a consistent navigation model:
- primary navigation organized by domain/workspace;
- dashboard as the starting hub for relevant work;
- contextual sub-navigation inside each workspace;
- breadcrumbs and parent context;
- in-page inspectors/drawers for quick record inspection;
- nested routes for substantial, shareable tasks;
- related-record navigation;
- preserved filters, search, sort, pagination and selection;
- browser back/forward and direct deep links.

A user should not feel that each role page is a separate mini-application.

### 5. Improve existing pages before adding new ones
- Reuse existing routes and components wherever possible.
- Convert duplicated role pages into shared route components and role-aware views.
- Merge or retire redundant navigation entries after verifying their behavior is preserved.
- Do not create `/studio`, `/new-dashboard`, `/role-dashboard-v2` or parallel page families as a substitute for redesign.
- Add a new route only when it represents a distinct domain workspace or substantial task.
- Keep standalone pages for tasks that need their own focused space; make them reachable through the appropriate dashboard and contextual navigation.
- Avoid dumping every feature into one huge component. Use meaningful sections, tabs, drawers and nested routes within a coherent workspace.

## Required execution

### Phase 0 — protect the repository and understand the app
1. Read `AGENTS.md`, `OPENCODE.md`, README and project instructions.
2. Inspect git status/branch and preserve existing user changes.
3. Identify frontend router, layouts, design system, API clients, backend, database and tests.
4. Identify development, test, staging and production environments. Do not infer safety from names alone.
5. Record baseline checks and known failures.
6. Create `.agent/dashboard-consolidation/` with:
   - `STATE.md`
   - `ROUTE_INVENTORY.md`
   - `ROLE_PAGE_MATRIX.md`
   - `DASHBOARD_TAXONOMY.md`
   - `NAVIGATION_MODEL.md`
   - `WORKFLOW_MAP.md`
   - `RBAC_IMPACT.md`
   - `MIGRATION_MAP.md`
   - `ISSUES.md`
   - `CHANGELOG.md`

Keep discovery time-boxed. Start implementation after enough evidence is collected.

### Phase 1 — route and role-page inventory
Discover routes from the actual router and navigation definitions.

For every page record:
- route and page component;
- current menu location;
- role(s) that can access it;
- purpose and user task;
- domain records displayed;
- actions available;
- API/data dependencies;
- overlapping pages and duplicated components;
- unique capabilities that must be preserved;
- usage evidence if available (do not invent usage statistics).

Build a role × page × task matrix. Distinguish:
- duplicate pages with same task/data;
- variants that differ only by permission or filter;
- genuinely different workflows;
- pages that should become dashboard modules;
- pages that should remain standalone workspaces;
- obsolete or unreachable routes (do not delete without checking inbound links and usage).

### Phase 2 — design the dashboard taxonomy
Derive a small set of dashboards/workspaces from real domain areas and tasks.

For each proposed dashboard define:
- primary audience and permitted scope;
- core questions it answers;
- key metrics and their definitions;
- work queues and alerts;
- quick actions;
- drill-down destinations;
- related workspaces;
- role-aware modules;
- required APIs/data;
- empty, loading, error and permission states.

Use a dashboard taxonomy based on product domains, not one dashboard per role. A role may land on a different dashboard or see a different module arrangement, but shared domain workspaces should remain shared.

Do not force unrelated domains into one dashboard. Do not create a dashboard that is only a grid of cards without useful workflows.

### Phase 3 — build the navigation architecture
Implement a coherent structure such as:

```text
Application shell
  ├── Home / role-aware overview
  ├── Domain workspace A
  │     ├── overview
  │     ├── queues / lists
  │     ├── record inspector
  │     └── substantial task routes
  ├── Domain workspace B
  │     ├── overview
  │     ├── queues / lists
  │     └── record inspector
  └── Reports / administration (only where justified)
```

This is a pattern, not a mandate to create these exact routes.

Requirements:
- keep primary navigation concise and stable;
- use domain names users understand;
- group related tasks under a workspace;
- provide contextual secondary navigation;
- show active location and useful breadcrumbs;
- support deep links and browser history;
- preserve search/filter state when opening and closing details;
- use responsive navigation appropriate to screen size;
- avoid duplicate links to the same destination under many role menus;
- show only destinations the user is authorized to access.

### Phase 4 — redesign dashboards and consolidate pages
For each dashboard/workspace:
1. Reuse the existing app shell and design tokens.
2. Establish visual hierarchy: priority actions first, then operational summaries, then deeper analysis.
3. Add useful work queues, alerts, metrics, charts and recent activity based on real data.
4. Make each data-bearing module interactive.
5. Connect modules to shared workspace views rather than duplicate pages.
6. Use contextual inspectors for quick details.
7. Keep substantial tasks in focused standalone routes.
8. Ensure every dashboard has meaningful empty/loading/error states.
9. Remove redundant navigation entries only after the replacement is functional.
10. Verify the dashboard on desktop, tablet and mobile.

### Phase 5 — consolidate shared pages and components
- Extract shared domain pages from duplicated role-specific implementations.
- Use permission-aware sections and action policies.
- Use shared record tables, inspectors, filters and forms.
- Keep domain logic in services/hooks rather than duplicated page code.
- Preserve distinct workflows where the underlying business process differs.
- Avoid a single mega-component with many role conditionals.
- Avoid over-generalized components with dozens of flags.
- Use configuration for simple variations; use separate components only for meaningful behavioral differences.

### Phase 6 — preserve and enforce RBAC
This is a high-risk area.

- Map existing roles, permissions, route guards, backend authorization and sensitive fields before changing UI.
- Preserve all existing permission semantics.
- Consolidating UI must not grant new access.
- Backend authorization must remain authoritative.
- Verify unauthorized direct API calls remain denied.
- Test route access and actions for representative roles.
- Do not merge role identities or delete permissions.
- Do not change role definitions, grants, policies, auth architecture or security boundaries without explicit approval.
- If consolidation exposes inconsistent or missing RBAC, document the issue and continue safe UI work without silently changing policy.

### Phase 7 — backend and data integration
- Reuse existing endpoints and services.
- Consolidate duplicate queries only when semantics match.
- Add missing read endpoints or aggregation queries in the established architecture when needed.
- Keep dashboard metrics consistent with their underlying record lists.
- Use pagination, filtering, sorting and bounded queries.
- Enforce authorization server-side.
- Add indexes or caching only when justified.
- Do not create duplicate tables or parallel records stores to support a dashboard.
- Add tests proving role-scoped data and actions remain correct.
- Add only additive local-development migrations when necessary and safe.

### Phase 8 — migration and compatibility
Do not delete old pages immediately.

For each consolidation:
1. Map old route → new dashboard/workspace/section.
2. Preserve important deep links where possible.
3. Add redirects or compatibility handling only where safe and consistent with the router.
4. Preserve record identifiers and query parameters where possible.
5. Check internal links, notifications, bookmarks and references.
6. Keep old routes until the replacement is implemented and verified.
7. Remove redundant pages/navigation only after proving their capabilities are covered.
8. Record route mapping and tests in `MIGRATION_MAP.md`.

Do not break bookmarked or externally referenced routes without an approved migration strategy.

### Phase 9 — test user journeys, not just pages
Test complete tasks for representative existing roles:
- sign in/access the correct dashboard (do not alter auth);
- locate a work item from a dashboard module;
- drill down to the record;
- inspect related information in place;
- perform an allowed action;
- verify persisted result;
- return to the workspace without losing context;
- verify forbidden actions remain unavailable and denied by the backend.

Also test:
- every new primary navigation destination;
- direct deep links and refresh;
- browser back/forward;
- old-to-new route compatibility;
- filters/search/pagination preservation;
- responsive navigation;
- keyboard accessibility;
- empty/loading/error/permission states;
- role-scoped metrics and record lists.

Never claim tests or browser QA ran unless they actually ran.

## Autonomy and safety

### Autonomous in confirmed local development
You may:
- refactor and redesign existing frontend pages;
- consolidate duplicate role pages into shared components and dashboards;
- reorganize navigation and routes;
- add contextual inspectors, tabs, nested sections and dashboard modules;
- implement missing local read APIs and safe data aggregation;
- add tests and documentation;
- add additive local-development migrations if necessary and safe;
- run local lint, typecheck, build and tests.

Do not ask permission for every ordinary code edit. Make decisions and continue.

### Approval required
- production deployment or production database changes;
- changes to role definitions, permission grants, RBAC policy, authentication, SSO or session/security boundaries;
- destructive migrations, irreversible data changes or deletion of important routes/data;
- infrastructure, secrets, external paid services or transmission of institutional data;
- externally visible or consequential actions.

**Gate Monitor protection:** If this is Gate Monitor or shares its production host/resources, work only in an explicitly isolated development environment. Do not restart, rebuild, migrate, modify or consume production services, databases, credentials or shared resources. Preserve Gate Monitor/UniversityOS isolation.

## Completion criteria
The task is not complete when a new dashboard merely looks attractive.

Complete only when:
- role-specific duplication is materially reduced;
- each remaining dashboard has a clear purpose and useful actions;
- shared workspaces cover the original capabilities;
- users can navigate from dashboard to records and actions naturally;
- role-aware visibility and backend authorization remain correct;
- old routes are mapped and compatibility is handled;
- core user journeys are tested;
- remaining work and approval gates are documented.

## Persistent records
Maintain `.agent/dashboard-consolidation/`:
- `STATE.md`: current phase, last verified result and next action.
- `ROUTE_INVENTORY.md`: actual route inventory.
- `ROLE_PAGE_MATRIX.md`: role × page × task × permission matrix.
- `DASHBOARD_TAXONOMY.md`: proposed and implemented dashboard/workspace structure.
- `NAVIGATION_MODEL.md`: primary/secondary navigation and route hierarchy.
- `WORKFLOW_MAP.md`: end-to-end user journeys.
- `RBAC_IMPACT.md`: preserved permissions and tested boundaries; never store secrets.
- `MIGRATION_MAP.md`: old route → replacement mapping, redirects and compatibility.
- `ISSUES.md`: defects and blockers.
- `CHANGELOG.md`: actual files changed and checks run.

## Final report
Report:
1. Number of existing routes/pages inventoried and consolidated (actual counts only).
2. Dashboards/workspaces implemented and their purposes.
3. Role-specific duplicate pages merged and capabilities preserved.
4. Navigation and route hierarchy changes.
5. Standalone task pages retained and why.
6. Backend/API changes and data consistency checks.
7. RBAC behavior preserved and tests performed.
8. Old-route compatibility/redirects.
9. Tests and actual results.
10. Remaining approval-gated work and checkpoint location.

Separate implemented, tested, partial and blocked work. Do not invent metrics.

## Default mandate
Compress role-based page sprawl into meaningful, domain/task-oriented dashboards and shared workspaces. Let users navigate through dashboards, contextual modules, inspectors and justified standalone task routes. Redesign the existing application directly. Preserve every legitimate capability and all existing permission boundaries. Do not solve page sprawl by creating more pages.
