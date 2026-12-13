# Muster Module Evidence

## Screenshots (all captured 2026-12-13)
| ID | Route | Role | Status | File | Size |
|----|-------|------|--------|------|------|
| SCR-004 | /admin/muster | admin | CAPTURED | SCR-004.png | 126K |
| SCR-011 | /principal/muster | principal | CAPTURED | SCR-011.png | 170K |

## Features Verified (from screenshots)
- [x] Emergency muster command (StepUpModal + is_noted_audit)
- [x] Progress gauge (categorized/uncategorized + taxonomy groups)
- [x] QR/1-tap check-in flow (EmergencyMusterCommand)
- [x] Real-time accounted/total-present tally (LiveMusterGauge, 10s poll)
- [x] /api/muster/active?expand=groups returns real groups[] + taxonomy_groups[]
- [x] Principal muster is Noted audit (quorum-gated)
