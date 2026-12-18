# Learner (read-only) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Read-only learner audience: browse courses/resources/progress, take knowledge assessments; no write to academic records.
- **Responsibilities:** View-only access to dashboard, courses, progress, assessments, resources.
- **Institutional Position:** Tier 1 read-only audience role.
- **Scope of Authority:** Self-view (own learner data) only.

## 2. Access and Permissions
- **Authorized modules:** learner_dashboard, courses, progress, assessments, resources.
- **Capabilities (view):** learner.dashboard.view, courses.view, progress.view, assessments.view, resources.view.
- **Capabilities (take):** assessments.take.
- **Capabilities (write):** none.

## 4. Navigation
- /learner/* (view-only learner console).

## 4. Page-by-Page Instructions
### /learner
- Purpose: learner dashboard (view-only).
### /learner/courses
- Purpose: course browsing (view).
### /learner/resources
- Purpose: resource access (view).
### /learner/progress
- Purpose: progress view.
### /learner/assessments
- Purpose: view assessments and take them (assessments.take).

## 6. Operational Procedures
1. Login as learner.
2. Browse courses, view progress, take knowledge assessments.
3. No write actions available (read-only).

## 7. Notifications and Statuses
- Assessment results, progress updates.

## 8. Errors and Troubleshooting
- N/A.

## 9. Role Restrictions
- Read-only: no write to academic records (security caps absent → denied).

## 10. Related Roles
- student (full access).

## 11. Verification Requirements
- View-only enforcement, assessment taking without write.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/read_only_learner.yaml`, `src/lib/roles.ts` (ROLES.LEARNER='learner'), `src/config/roles/learner.ts`, migration `20280102000001_role_registry_final_end_state.sql`.