# Frontend Interaction Autopilot (OpenCode)

This is the stronger successor to `frontend-deep-drilldown` (v1). It is designed for an existing application whose pages contain passive metrics, infographics, diagrams, cards, charts, and reference components that need to become genuinely interactive.

## Install

Copy `frontend-interaction-autopilot/` into the repository:

```text
<repo>/.opencode/skills/frontend-interaction-autopilot/
  SKILL.md
```

Or install it in your OpenCode global skills directory if you want it available across repositories.

## Run prompt

```text
Use @frontend-interaction-autopilot.

Work directly through the existing application, page by page. Do not just audit,
write a plan, or create a new studio area. Open each real page, trace its data,
and improve that page in place. Turn passive metrics, charts, infographics,
diagrams, nodes, maps, timelines, cards, and tables into useful interactions:
click to inspect, filter, expand, drill down, navigate to related records, and
perform real actions.

Build complete flows, preserve parent context and browser navigation, and reduce
unnecessary clicks. If a flow needs data, implement the required local-development
endpoint, validation, persistence/migration, typed client, and tests using the
repository's existing architecture. Do not add roles or duplicate pages to make
the work look bigger. Add a route only when a real user task requires a distinct
destination. Continue implementing and testing until all high-value existing
pages are improved. Do not deploy or touch production.
```

## Important boundaries

- The skill permits autonomous local-development backend/API and additive schema work when needed for a complete feature.
- It does not authorize production deployment, production database changes, auth/RBAC policy changes, destructive migrations, or infrastructure changes.
- For Gate Monitor, use an explicitly isolated development environment. Do not touch its production stack, database, or shared resources.
