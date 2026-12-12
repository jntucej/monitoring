# Workflow Catalog

## 1. Gate Entry/Exit
- **Actor:** Operator/Security Guard
- **Start:** Person approaches gate terminal
- **Flow:** Terminal scan (RFID/biometric/OTP) → `processPunch()` → dedup (processed_events) → monotonic check → debounce 300s → ledger upsert → occupancy flip → notification
- **Result:** `current_presence_state` = IN_CAMPUS/OFF_CAMPUS; `first_in_at`/`last_out_at` updated
- **Audit:** FACE_TIME_UPDATED outbox event

## 2. Face-Time Reconciliation
- **Actor:** System (cron every 1 min)
- **Flow:** `evaluateFaceTime()` reads ledger row + catalog policy → checks ON_CAMPUS_BUNKING / PROXY_RISK / LATE_CHECKIN → upserts flags → clears resolved flags
- **Result:** `presence_reconciliation_flags` rows created/updated
- **Audit:** RECONCILIATION_FLAG_RAISED outbox event

## 3. Anomaly Action (Closed Loop)
- **Actor:** HOD/Supervisor/Admin/Principal
- **Flow:** POST /api/anomalies/[id]/action { RESOLVE|AUTO_HEAL|FORWARD|DISMISS } → `withOutboxTransaction` → status update → audit entry
- **Result:** Flag status changed; audit_trail entry created
- **Audit:** anomaly_action audit entry (isNotedAudit=true)

## 4. Emergency Muster
- **Actor:** Principal/Admin/Supervisor
- **Flow:** POST /api/muster/start → snapshot all PRESENT people (incl. uncategorized) → muster_roll_entries created → field check-in (QR/1-tap) → tally → POST /api/muster/[id]/close
- **Result:** muster_events (ACTIVE → ALL_CLEAR); safe_count, needs_assistance_count updated
- **Audit:** muster_start, muster_checkin, muster_close audit entries

## 5. Silence Ticker (Deadline Sweep)
- **Actor:** System (cron every 1 min)
- **Flow:** `tickSilenceWatches()` → SELECT overdue deadline_watches → UPDATE status=BREACHED → DEADLINE_BREACHED outbox event
- **Result:** Escalation chain triggered

## 6. Gate Reconcile (Unmatched Scans)
- **Actor:** System (cron every 5 min)
- **Flow:** SELECT manual gate logs → match against users table → auto-resolve or create operator alert
- **Result:** AUTO_MATCHED or OPERATOR_PROMPT resolution

## 7. Leave/Pass Management
- **Actor:** Student (hosteller) / Faculty / Staff
- **Flow:** Apply leave/pass → approval chain → mid-day exit recorded → gate punch on return
- **Result:** Attendance/exemption updated

## 8. Attendance Commit
- **Actor:** Faculty / HOD
- **Flow:** Mark period attendance → ATTENDANCE_COMMITTED → reconciliation engine cross-checks
- **Result:** Attendance records + anomaly flags

## 9. Visitor Management
- **Actor:** Security/Operator
- **Flow:** Register visitor → issue pass → gate IN/OUT → check-out
- **Result:** Visitor log maintained

## 10. Worker Shift Management
- **Actor:** Supervisor
- **Flow:** Assign shift → check-in at post → coverage tracking → short shift flag
- **Result:** Guard post coverage logs

## 11. Notifications
- **Actor:** System
- **Flow:** Outbox event → dispatch-notifications cron → in-app/email/SMS fan-out
- **Result:** User notifications delivered

## 12. Audit History
- **Actor:** Any authorized role
- **Flow:** Query audit_trail → filter by actor/action/date
- **Result:** Immutable audit log view
