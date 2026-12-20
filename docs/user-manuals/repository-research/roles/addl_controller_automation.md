# Additional Controller (Automation) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Exam branch automation coordination; manages automated exam pipelines, scripts, scheduled jobs, and integrations for exam processing.
- **Responsibilities:** Oversee automated exam pipelines (scripts, scheduled jobs), integration with worker jobs for exam processing, monitor automation health.
- **Institutional Position:** Tier 4 exam authority (automation).
- **Scope of Authority:** Automated exam pipeline and scheduled job oversight.

## 2. Access and Permissions
- **Authorized modules:** exam_console, worker/jobs (exam-related).
- **UI routes:** /sysadmin/cron (shared), /exam-branch/* automation surfaces.
- **Capabilities:** exam automation pipeline management, scheduled job monitoring for exam tasks.

## 10. Operational Procedures
1. Login as addl_controller_automation.
2. Monitor /sysadmin/cron for exam-related scheduled jobs.
3. Review automation logs for exam processing pipelines.
4. Trigger/verify automated exam tasks (e.g., mark entry imports, result generation prep).

## 11. Notifications and Statuses
- Automation job success/failure, pipeline health metrics.

## 12. Role Restrictions
- Cannot manually process marks or results (separation of duties).

## 10. Related Roles
- worker (ops-agent), addl_controller_academic, addl_controller_results.

## 11. Verification Requirements
- Automation pipeline health, scheduled job completion.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/addl_controller_automation.yaml`, `worker/jobs/*` exam-related jobs.
