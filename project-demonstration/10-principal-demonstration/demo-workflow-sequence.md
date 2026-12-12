# Demo Workflow Sequence

## Primary Flow (15 min)
1. Login → Principal dashboard (`/principal/people/presence`)
2. Show 5-role presence matrix (first-in, last-out, net face time)
3. Click a department → HierarchicalTaxonomyBars drill
4. Switch to Admin → `/admin/movements` (rings + heatmap)
5. Open `/admin/anomalies` → show LiveAnomalyWatch → click a type filter
6. Resolve one anomaly (closed-loop action)
7. Open `/admin/muster` → show MusterProgressGauge (categorized/uncategorized)
8. Switch to Supervisor → `/supervisor/gates/monitoring` → show gate feed
9. Open `/sysadmin/kernel` → show terminal heartbeats
10. Show audit trail (`/principal/audit`)
11. Run build command (exit 0)

## Secondary Flow (if time)
12. `/admin/attendance/reconciliation` → bunking/proxy/late flags
13. `/admin/staff` → staff presence KPIs
14. `/vice-principal/movements` → VP-scoped view

## Fallback (if live fails)
- Show `principal-presentation.pptx` slides 1–24
- Use screenshots from `07-application-evidence/screenshots/`
- Walk through `architecture-overview.md`
