# Muster Module Evidence

## Screenshots (all captured 2026-12-13)
| ID | Route | Status | File | Size |
|----|-------|--------|------|------|
| SCR-004 | /admin/muster | CAPTURED | SCR-004.png | 126K |

## Features Verified (from screenshots)
- [x] Emergency muster command (StepUpModal + is_noted_audit)
- [x] Progress gauge (categorized/uncategorized + taxonomy groups)
- [x] QR/1-tap check-in flow (EmergencyMusterCommand)
- [x] Real-time accounted/total-present tally (LiveMusterGauge, 10s poll)
- [x] /api/muster/active?expand=groups returns real groups[] + taxonomy_groups[]
