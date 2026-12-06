# Gate Monitor — Role Intelligence & Full-Stack Audit

## Purpose

This directory contains role-by-role, page-by-page audits of Gate Monitor.
Each audit traces the complete chain:

ROLE → USER → PERMISSIONS → DASHBOARD → PAGE → UI → ACTION → API → BACKEND → DATABASE → RESPONSE → NAVIGATION

## Rules

- **One role, one page per audit.** No scope creep.
- Evidence-based: every claim is tagged `VERIFIED`, `PARTIALLY VERIFIED`, `UNVERIFIED`, `MISSING`, or `BROKEN`.
- No source-code changes during audit.
- No live destructive testing.
- Reports are Markdown; findings are actionable but not prescriptive.

## Progress Tracker

| Role   | Page / Area        | UI | Backend | RBAC | Navigation | Status     |
| ------ | ------------------ | -- | ------- | ---- | ---------- | ---------- |
| Admin  | Role Definition    | —  | —       | ✅   | —          | ✅ Done     |
| Admin  | Dashboard (overview) | ✅  | ✅     | ✅   | ✅         | ✅ Done     |
| Admin  | User Management    | ✅ | ✅      | ⚠️   | ✅         | ✅ Done     |
| Admin  | Page Inventory (65) | ✅ | ✅      | ✅   | ✅         | ✅ Done     |
| Admin  | Security Findings  | —  | —       | ✅   | —          | ✅ Done     |
| Admin  | Navigation Map     | —  | —       | —    | ✅         | ✅ Done     |
| Admin  | 62 remaining pages | ⬜ | ⬜      | ⬜    | ⬜         | ⬜ Pending |
| Sysadmin | Dashboard         | ⬜ | ⬜      | ⬜    | ⬜         | ⬜ Pending |
| Principal | Dashboard         | ⬜ | ⬜      | ⬜    | ⬜         | ⬜ Pending |

## File Map

```
docs/role-audit/
├── README.md                          ← this file
├── audit-progress.md                  ← progress tracker + findings
├── roles/
│   └── admin/
│       ├── role-definition.md         ← Admin role key, hierarchy, permissions
│       ├── dashboard-audit.md         ← /admin/overview deep audit
│       ├── user-management-audit.md   ← /admin/users deep audit
│       ├── page-inventory.md          ← all 79 admin routes + auth model
│       ├── navigation.md              ← full navigation Mermaid graph
│       ├── security-findings.md       ← U-01/U-02/D-02/L-03 investigation
│       └── role-overview.md           ← final completeness report
│   ├── sysadmin/
│   └── principal/
└── cross-role/
    ├── permission-matrix.md
    ├── route-matrix.md
    └── data-visibility.md
```
