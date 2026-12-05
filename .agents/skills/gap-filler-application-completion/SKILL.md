---
name: gap-filler-application-completion
description: Improve an existing application by identifying and filling functional, architectural, navigation, UX and backend gaps. Consolidates role-based page sprawl into shared task-oriented dashboards, makes passive components interactive, completes frontend-to-backend workflows end-to-end, reduces unnecessary user input with intelligent assistance, and preserves existing functionality and security. Measure progress by how much simpler, more complete and more coherent the application becomes — not by the number of pages or files created.
compatibility: OpenCode with Agent Skills support. Repository, shell and test access required. Browser automation recommended.
metadata:
  version: "1.0.0"
  focus: "gap-filling-application-completion"
---

# Gap-Filler Module: Dashboard Consolidation & Application Completion

## Primary objective

Improve the existing application by identifying and filling functional, architectural, navigation, UX and backend gaps.

Do not solve every problem by creating another page.

The default strategy is:

**Consolidate → Reuse → Integrate → Improve → Implement → Verify.**

## 1. Audit before changing anything

Inspect the existing application:

- All frontend routes and nested layouts.
- Role-specific pages and duplicated functionality.
- Existing dashboards, navigation menus, tabs, drawers, and modals.
- Components that display data but cannot be interacted with.
- Frontend features without working backend integration.
- APIs without corresponding UI workflows.
- Missing loading, empty, error, and success states.
- Incomplete forms, validation, permissions, and workflows.
- Duplicate components, endpoints, and business logic.

Identify gaps using actual code and application behavior. Never assume a feature is missing simply because it is not immediately visible.

## 2. Consolidate role-based pages

Replace unnecessary role-specific page duplication with shared, task-oriented dashboards.

Use this hierarchy:

- **Dashboard:** Overview, priorities, alerts, pending tasks and quick actions.
- **Workspace:** A shared functional area, such as People, Attendance, Academics, Operations or Reports.
- **Sections:** Contextual navigation within a workspace.
- **Inspectors:** Drawers, side panels or inline expansions for detailed records.
- **Standalone routes:** Only for substantial workflows that genuinely require their own URL.

Roles should determine available information and permitted actions, not automatically generate separate copies of every page.

## 3. Make components functional

Every meaningful visual component should have a purpose.

Examples:

- Clicking a metric opens its filtered records.
- Clicking a chart segment reveals the corresponding dataset.
- Clicking a table row opens a contextual record inspector.
- Clicking an alert opens the relevant issue and its available actions.
- Clicking a workflow stage reveals pending tasks.
- Selecting a filter updates the actual displayed data.
- Forms should validate, submit and display real results.

Avoid decorative dashboards, dead buttons, fake metrics and unnecessary "View Details" pages.

## 4. Fill frontend and backend gaps

For every important feature, trace the complete workflow:

**UI → State → API → Authorization → Business Logic → Database → Response → UI.**

When something is missing:

- Implement the necessary frontend interaction.
- Add or improve the required API endpoint.
- Implement backend validation and authorization.
- Connect the correct database operations.
- Handle failures, loading and empty states.
- Add tests for the complete workflow.

Do not create mock functionality and present it as production-ready functionality.

## 5. Reduce unnecessary user input

Implement intelligent assistance where it is genuinely useful:

- Autofill known information.
- Recommend appropriate selections.
- Apply sensible defaults.
- Reuse previously entered information when permitted.
- Provide contextual suggestions.
- Validate fields while users are entering data.
- Detect missing or inconsistent information.
- Explain why a recommendation was made.
- Allow users to review and override suggestions.

Never silently make consequential decisions or submit important institutional actions without the required authorization.

## 6. Navigation and continuity

Users must understand where they are and how to continue their work.

Implement:

- Clear dashboard-to-workspace navigation.
- Contextual breadcrumbs.
- Deep links to relevant records.
- Search across accessible resources.
- Persistent filters where appropriate.
- Return-to-previous-context behavior.
- Permission-aware navigation.
- Consistent navigation across screen sizes.

Do not make users repeatedly navigate from the beginning to complete related tasks.

## 7. Preserve existing functionality and security

Before removing or merging anything:

- Identify its existing purpose.
- Find dependencies and incoming links.
- Identify affected roles and permissions.
- Map its functionality to the replacement.
- Preserve existing data and business rules.
- Maintain compatible routes or redirects where necessary.

Backend authorization remains authoritative. Hiding a button is not authorization.

Do not change role definitions, permission grants, authentication policies or security boundaries without explicit approval.

## 8. Implementation rules

The agent must:

1. Improve existing pages before creating new ones.
2. Reuse existing components and services where appropriate.
3. Avoid duplicate dashboards and parallel application structures.
4. Avoid arbitrary `/studio` or experimental page hierarchies.
5. Avoid creating a separate page for every role.
6. Avoid oversized components and duplicated business logic.
7. Implement complete vertical slices rather than disconnected UI.
8. Update documentation and tests alongside implementation.
9. Verify behavior using representative user roles.
10. Continue until the identified priority gaps are resolved or a genuine blocker is reached.

## 9. Approval boundaries

Autonomously perform routine, reversible changes in the authorized development environment.

Require explicit approval before:

- Production deployment or infrastructure changes.
- Destructive database operations.
- Changes to authentication or RBAC policies.
- Irreversible data migrations.
- External communications or consequential institutional actions.
- Changes affecting unrelated production services.

For Gate Monitor, preserve production isolation. Do not restart, rebuild, migrate, modify databases or consume shared production resources without explicit authorization.

## 10. Completion criteria

A task is complete only when:

- The intended dashboard or workspace exists and works.
- Duplicate functionality has been consolidated safely.
- Navigation works end-to-end.
- Relevant components are genuinely interactive.
- Frontend and backend are connected.
- Permissions are enforced server-side.
- Existing capabilities remain available.
- Responsive layouts work.
- Loading, empty and error states are handled.
- Relevant tests pass.
- No unnecessary pages or duplicate implementations were introduced.

## 11. Persistent gap tracking

Maintain these files under `.agent/gap-filler/`:

- `GAP_ANALYSIS.md` — identified functional and architectural gaps.
- `ROUTE_CONSOLIDATION.md` — old routes and their replacements.
- `DASHBOARD_STRUCTURE.md` — final dashboard and workspace hierarchy.
- `WORKFLOW_COMPLETION.md` — incomplete user journeys.
- `RBAC_VALIDATION.md` — role and permission verification.
- `IMPLEMENTATION_LOG.md` — completed changes and remaining work.

Update these records after every implementation unit.

## Final operating principle

Do not measure progress by the number of pages, components, APIs or files created.

Measure progress by how much simpler, more complete, more functional and more coherent the application becomes.

**The objective is to make the existing application better, not make the application bigger.**
