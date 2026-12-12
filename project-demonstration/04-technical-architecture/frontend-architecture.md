# Frontend Architecture

## Stack
- Next.js 14+ (App Router)
- TypeScript (strict)
- Tailwind CSS
- React Server Components + Client Components
- Framer Motion (animations)

## Structure
```
src/
├── app/
│   ├── (admin)/         # Admin shell routes
│   ├── (approver)/      # Principal/VP/HOD routes
│   ├── (supervisor)/    # Supervisor routes
│   ├── (sysadmin)/      # Sysadmin routes
│   ├── (operator)/      # Operator/Worker routes
│   ├── (person)/        # Person routes
│   ├── (student)/       # Student routes
│   └── (ops)/           # Operations
├── components/
│   ├── monitoring/      # Infographics (SegmentedPresenceBar, LiveAnomalyWatch, etc.)
│   ├── presence/        # Presence components
│   ├── admin/           # Admin shared
│   └── shared/          # Shared UI
├── hooks/
│   ├── useCatalog.ts    # Catalog client (TTL 60s)
│   └── useFaculty*.ts   # Faculty-specific
└── lib/
    ├── monitoring/
    │   └── reference-contracts.ts  # RecordRef, ClosedLoopRecord, SEMANTIC
    └── presence/
        ├── reconciliation-engine.ts  # evaluateFaceTime
        ├── gate-punch-processor.ts   # processPunch
        └── silence-ticker.ts         # tickSilenceWatches
```

## Key Infographics (click-to-navigate, not decoration)
- `SegmentedPresenceBar` — PRESENT/ABSENT/ON_PASS/UNMATCHED/UNCATEGORIZED
- `HierarchicalTaxonomyBars` — Department/block drill-down
- `DivergingAnomalySlaBar` — Open anomalies by type + SLA
- `SlaBottleneckDelegationStrip` — Per-stage p50/p90 + delegates
- `MusterProgressGauge` — Ring + Categorized/Uncategorized groups
- `LiveAnomalyWatch` — Polls `/api/anomalies?status=OPEN`
- `LiveMusterGauge` — Polls `/api/muster/active?expand=groups`
