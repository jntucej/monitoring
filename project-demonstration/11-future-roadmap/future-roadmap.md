# Future Roadmap

## Phase 2: Hardware Cutover
- [ ] H0201 serial driver for Debian gateways
- [ ] RFID/biometric/OTP protocol parser
- [ ] NTP time-sync on gateways
- [ ] Offline buffer batch sync (monotonic guard ready)
- [ ] Firmware version reporting

## Phase 3: Real-Time Upgrades
- [ ] SSE stream for `/api/muster/active` (replace 10s polling)
- [ ] WebSocket push for anomaly watch (replace manual refresh)
- [ ] Live gate feed via SSE

## Phase 4: Shell Upgrades (8 GB Target)
- [ ] `/supervisor/shifts` → mount shift-live/history widgets
- [ ] `/sysadmin/kernel` → mount kernel-health/outbox/audit widgets
- [ ] Consolidate ghost panels

## Phase 5: Mobile & GIS
- [ ] PWA for operator/supervisor (offline check-in)
- [ ] GIS integration for campus map (already in `gis-data/`)
- [ ] Push notifications (service worker)

## Phase 6: Analytics & ML
- [ ] Anomaly prediction (trend-based)
- [ ] Face-time forecasting (weekly)
- [ ] Occupancy optimization (room scheduling)

## Phase 7: Scale & HA
- [ ] Multi-tenant (beyond `cej`)
- [ ] Read replicas for analytics
- [ ] Kubernetes (already in `k8s/`)
