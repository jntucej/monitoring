# Role-Doc Refresh Ledger (2026-12-25)

Goal: every role doc + the blueprint reflect the current live state (multi-role users,
workspace switcher, auto-grouping, gap notifications, agent-page consolidation).
A role doc is STALE if it still implies single-role login, no workspace switcher,
no appointment/scope model, or pre-auto-grouping class data.

| Doc | Status | Note |
|---|---|---|
| docs/roles-allocation-blueprint.md | DONE (new) | roles, allocations, gap register, agent page, notifications |
| docs/roles/README.md | DONE | add multi-role + workspace-switcher + auto-grouping + agent model |
| docs/roles/_overview.md | DONE | 28/29 taxonomy outdated; add dual-role + appointment layer |
| docs/ROLE_OPERATIONS.md | DONE (1336-route snapshot 2026-12-25; superseded 583-route 2026-11-17) | regenerate role→route tallies; note multi-role resolution |
| docs/feature-context-by-role.md | DONE | add workspace-switch + agent data-entry capabilities |
| docs/roles/*.md (24 role files) | DONE (append section) | per-role: dashboard, endpoints, data-update logic, accountability |
| Agent page consolidation | DONE | remove white /sysadmin/bot, wire dark AgentCommandCenter as the one agent surface; drop "rule agent" (regex tool-infer) into one agent; backend = agent tool gateway |

Live-facts to reflect (verified this session):
- Dual-role users exist (e.g. JADI AKARSH = student+sysadmin); /api/me/workspaces returns MULTIPLE; ProfileSwitcher/WorkspaceSwitcher render the switcher; PATCH /api/me/active-context persists the chosen workspace.
- Auto-grouping: 1524 CURRENT students → class_id + class_rosters (source AUTO_GROUPED); 29 active classes.
- Gap notifications (block_key): gap-hod-<dept>(9), gap-faculty-<class>(27), gap-timetable-<class>(27), gap-unclassified(9). Auto-resolve via NOT EXISTS.
- 0 HOD appointments (appointments table empty); faculty 22 (7/22 have dept, 2/22 in classes); 0 verified guardian_links; 6 hostellers / 1 room.
- Agent surfaces: /sysadmin/bot (white, old) vs /sysadmin/agent-command-center (dark, new). "Rule agent" = inferAgentTool regex in /api/bot/chat. Backend agent tool gateway = src/lib/agent/toolGateway.ts.
- Tiers (src/server/policy/roles.ts): PUBLIC/SELF/APPROVER/OPERATOR/ADMIN/SYSADMIN/MESS_INCHARGE/APP.
