# Dashboard-First Role Consolidation — OpenCode Skill

Use this skill when the application has too many role-specific pages and needs a coherent dashboard/workspace structure.

## Install

Copy this folder to:

```text
<repo>/.opencode/skills/dashboard-first-role-consolidation/
```

## Run prompt

```text
Use @dashboard-first-role-consolidation.

Our application has too many pages created for individual roles. Audit the
existing routes and role-page duplication, then consolidate them into a small
set of meaningful, task-oriented dashboards and shared domain workspaces.
Users should navigate through those dashboards, contextual sections and
record inspectors to complete their work.

Redesign the existing pages directly. Reuse and merge duplicate functionality.
Keep standalone routes only for substantial tasks that genuinely need them.
Preserve all existing capabilities, route compatibility and RBAC behavior.
Do not create another dashboard/page for every role. Implement the new
navigation, routes, UI and required local API changes, then test complete
journeys for representative roles. Do not deploy or touch production.
```

## Safety

This skill allows autonomous UI, route, navigation, component and safe local API work. Changes to RBAC policy, role definitions, authentication, production, destructive migrations, secrets or infrastructure require explicit approval. For Gate Monitor, work only in an explicitly isolated development environment.
