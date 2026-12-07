# Navigation Map — UPEE

## Top-level navigation hierarchies

### Student
/student/dashboard
  → Attendance (/student/attendance)
  → Today's classes (/student/today-class)
  → Assignments (/student/assignments)
  → Exams (/student/exams)
  → Marks (/student/marks)
  → Profile (/student/profile)
  → Passes (/student/passes)
  → History (/student/history)
  → Notifications (/student/notifications)
  → Fees (/student/fees)

### Admin
/admin/overview
  → Users (/admin/users)
  → Gates (/admin/gates)
  → Alerts (/admin/alerts)
  → Passes (/admin/passes)
  → Analytics (/admin/analytics/*)
  → Attendance (/admin/attendance)
  → ...

### Operator
/operator (desk) → assigned gate claim → /operator/gate-records, /operator/stats, /operator/transactions, /operator/exceptions

### Sysadmin
/sysadmin → Sentinel dashboard (mock) + sub-routes (/sysadmin/gates, /sysadmin/students, /sysadmin/audit, ...)

## Shared navigation primitives
- `DrillDownNav` — quick-jump links (used on student/admin dashboards)
- `EntityInspector` — contextual detail drawer
- `HoverPreview` / `MetricPreview` — hover detail
- `Breadcrumbs` — present on some pages

## Missing / inconsistent
- Not every page has breadcrumbs or back navigation.
- Deep-link preservation of filters/selected record is partial.
- Permission-aware nav is enforced at route level via `AuthGuard` (good).
