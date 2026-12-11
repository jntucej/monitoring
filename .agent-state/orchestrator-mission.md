# GATE MONITOR — FULL SYSTEM VERIFICATION ORCHESTRATOR

## MISSION

Perform a complete, evidence-driven verification of the existing Gate Monitor project on the local Mac.

The mission is to discover, initialize, run, test, verify, document, and capture visual evidence for EVERY existing feature, module, route, API, database migration, and user role.

Do not assume that a feature works because its UI exists.

Prove functionality through actual execution and recorded evidence.

**Execution mode:** Autonomous, persistent, closed-loop.

**Priority:** Correctness > completeness > speed.

**Scope:** Entire existing Gate Monitor repository.

**Environment:** Local Mac only.

---

## 1. NON-NEGOTIABLE RULES

1. Never connect to, modify, restart, migrate, deploy, or run commands against production.
2. Never access production databases, credentials, or real institutional personal data.
3. Never modify UniversityOS or other independent projects.
4. Never delete existing functionality to make tests pass.
5. Never silently change database schemas, API contracts, role permissions, or existing identifiers.
6. Never mark an untested feature as working.
7. Never fabricate successful test results or screenshots.
8. Never replace real application functionality with hardcoded success responses.
9. Use realistic synthetic university data for local verification.
10. Preserve all existing Git changes. Never discard user work.
11. Inspect existing infrastructure and migration tooling before executing commands.
12. Do not introduce unnecessary frameworks, infrastructure, dependencies, or architectural redesigns.

Production isolation is mandatory, including environment variables, Docker contexts, connection strings, tunnels, and credentials.

If production isolation cannot be established, STOP the affected operation.

---

## 2. AGENT ORCHESTRATION

First discover all available agents, agent profiles, skills, and tools.

Use existing specialized agents rather than recreating their capabilities.

Assign agents to these responsibilities:

### Agent A — Repository Intelligence
- Discover complete repository structure.
- Identify frontend, backend, services, packages, and dependencies.
- Discover every application route and navigation entry.
- Identify existing test suites and scripts.
- Identify incomplete, disabled, hidden, and experimental modules.
- Produce a complete feature inventory.

### Agent B — Backend & Database
- Discover all backend modules and endpoints.
- Inspect database schemas and migration files.
- Build migration dependency order.
- Inspect authentication and authorization.
- Verify data models, validations, error handling, and API responses.
- Identify broken or unimplemented backend functionality.

### Agent C — RBAC & Role Verification
Discover EVERY existing role from the actual source code.

Include, where implemented:
- Admin
- Sysadmin
- Operator
- HOD
- Student
- Principal
- Faculty
- Staff
- Visitor
- Worker
- Hostel and examination-related roles
- Every additional discovered role.

For each role:
- Verify authentication or local test authentication.
- Verify accessible routes.
- Verify permissions.
- Verify allowed operations.
- Verify forbidden operations.
- Verify dashboards and KPIs.
- Verify profile information.
- Verify data visibility and escalation hierarchy.

Do not assume that the listed roles are exhaustive.

### Agent D — Frontend & UI
- Discover every route and component.
- Start the local frontend.
- Verify loading, empty, error, success, and populated states.
- Check responsive layouts.
- Verify forms, tables, dialogs, filters, search, charts, maps, and navigation.
- Verify actual backend data representation.
- Capture screenshots of working interfaces.

### Agent E — End-to-End Testing
- Build test scenarios from the feature inventory.
- Execute functional workflows.
- Verify API-to-UI consistency.
- Test permissions and negative cases.
- Test state changes and persistence.
- Record failures with reproducible steps.

### Agent F — Evidence & Documentation
- Maintain the feature registry.
- Capture screenshots.
- Organize test logs.
- Generate coverage reports.
- Document defects and unresolved items.
- Verify that every claimed result has evidence.

The orchestrator owns agent coordination, dependency resolution, integration, checkpoints, and final acceptance.

Agents must share findings through persistent files rather than repeatedly passing large context between themselves.

---

## 3. PHASE 1 — COMPLETE REPOSITORY DISCOVERY

Before changing anything:

1. Identify the actual repository root.
2. Inspect Git status and current branch.
3. Identify uncommitted user changes.
4. Read project documentation and existing architecture decisions.
5. Discover all packages and applications.
6. Discover all frontend routes.
7. Discover all backend endpoints.
8. Discover all database migrations.
9. Discover all roles and permissions.
10. Discover all background workers and scheduled tasks.
11. Discover all existing tests.
12. Discover required environment variables.

Produce:

- repository-map.md
- architecture.md
- feature-inventory.md
- route-inventory.md
- api-inventory.md
- database-inventory.md
- role-inventory.md
- dependency-inventory.md

Do not begin implementation until the inventory is sufficiently complete.

Unknown functionality must be explicitly recorded.

---

## 4. PHASE 2 — FEATURE REGISTRY

Create a persistent registry covering every discovered feature.

Every feature must have:

- Unique feature ID
- Feature name
- Module
- Associated routes
- Associated roles
- Backend endpoint
- Database dependencies
- Required permissions
- UI components
- Dependencies
- Test scenarios
- Execution status
- Evidence references
- Defect references

Use these statuses:

- DISCOVERED
- NOT_IMPLEMENTED
- BLOCKED
- READY
- RUNNING
- PASSED
- FAILED
- PARTIALLY_WORKING
- NOT_APPLICABLE

Never convert DISCOVERED into PASSED without execution evidence.

---

## 5. PHASE 3 — LOCAL ENVIRONMENT INITIALIZATION

Start the complete required application stack on the Mac.

First inspect existing scripts and infrastructure.

Determine whether the project requires:

- Frontend server
- Backend server
- PostgreSQL
- Redis
- Background workers
- Message/event infrastructure
- Object storage
- Other required services

Requirements:

1. Use isolated local configurations.
2. Create or identify a dedicated test database.
3. Verify database connectivity.
4. Verify Redis connectivity if required.
5. Verify all required services are healthy.
6. Verify application logs.
7. Verify service dependencies.
8. Verify that the frontend and backend communicate correctly.

Do not automatically start unrelated infrastructure.

Record actual ports, service names, versions, and health checks.

---

## 6. PHASE 4 — DATABASE MIGRATIONS

Discover every migration file.

Build the correct dependency graph and execution order.

Before execution:

- Inspect each migration.
- Identify destructive operations.
- Identify irreversible operations.
- Identify schema dependencies.
- Confirm the target is the isolated local test database.
- Preserve existing local user data.

Then:

1. Initialize the isolated test database.
2. Apply migrations in dependency order.
3. Verify migration history.
4. Check resulting tables, indexes, constraints, and relationships.
5. Check seed data.
6. Verify rollback procedures where supported.
7. Record migration errors.

Do not blindly execute every SQL file.

Migration execution must use the project's actual migration tooling.

If a migration is destructive or its target is uncertain, isolate that operation for review.

Produce a migration execution report.

---

## 7. PHASE 5 — REALISTIC SYNTHETIC DATA

Generate realistic, internally consistent synthetic university data.

Use the existing data models and business rules.

Cover:

- Students
- Faculty
- Staff
- Administrators
- Departments
- Courses
- Attendance
- OTP gate events
- RFID events, if implemented
- Visitors
- Workers
- Hostel records
- Examination records
- Notifications
- Audit events
- Escalations
- Dashboard KPI data

Use sufficient records to expose pagination, search, filtering, charts, and dashboard behaviour.

Prefer approximately 3,000 synthetic student/member records if supported by the actual schema and infrastructure.

Create realistic relationships between records.

Generate:
- Normal activity
- Missing data
- Pending records
- Rejected records
- Failed events
- Historical events
- Edge cases
- Permission-sensitive records

Synthetic data only.

No production personal data.

---

## 8. PHASE 6 — ROLE-BY-ROLE TESTING

For every discovered role:

1. Establish a test identity.
2. Authenticate using the local test mechanism.
3. Open its dashboard.
4. Verify navigation.
5. Verify role-specific KPIs.
6. Verify tables and records.
7. Test filters and search.
8. Test permitted actions.
9. Test prohibited actions.
10. Test cross-role data isolation.
11. Test profile settings.
12. Test logout/session behaviour where implemented.

Record each role independently.

Verify hierarchy and escalation behaviour against actual authorization rules.

Do not confuse hiding a UI element with enforcing backend authorization.

---

## 9. PHASE 7 — COMPLETE FEATURE TESTING

Test every feature discovered in the registry.

For each feature, execute:

DISCOVER → INITIALIZE → EXECUTE → VERIFY → CAPTURE → DOCUMENT.

Test:

- Create operations
- Read operations
- Update operations
- Delete operations
- Form validation
- Authentication
- Authorization
- API responses
- Database persistence
- Error handling
- Loading states
- Empty states
- Notifications
- Search
- Filtering
- Sorting
- Pagination
- Export functionality
- Dashboard calculations
- Real-time updates where implemented
- Background jobs where implemented

For each successful operation, verify the resulting data in the appropriate backend or database layer.

For each failed operation, capture the error and identify the root cause.

Do not claim success based only on HTTP 200 responses.

---

## 10. PHASE 8 — UI VISUAL VERIFICATION

This phase is mandatory.

For every application route:

1. Open the actual running application.
2. Select the appropriate test role.
3. Populate the interface with synthetic data.
4. Verify the displayed values.
5. Verify the layout.
6. Verify navigation.
7. Verify interactions.
8. Capture a screenshot.

Capture:

- Full-page screenshots.
- Important dashboard screenshots.
- Role-specific screenshots.
- Tables with populated data.
- Forms and dialogs.
- Charts and analytics.
- Maps where implemented.
- Empty and error states.
- Mobile and desktop layouts.

Screenshots must come from the actual running application.

Do not generate mock screenshots or illustrative substitutes.

Use descriptive filenames containing feature ID, role, route, and viewport.

Link every screenshot to its corresponding feature registry entry.

---

## 11. PHASE 9 — INTEGRATION VERIFICATION

Verify the complete execution chain:

User Action
→ Frontend
→ API
→ Authorization
→ Application Logic
→ Database
→ Response
→ Frontend State
→ Rendered UI

For each important workflow, establish that:

- The frontend sends the expected request.
- The backend executes the correct operation.
- Authorization is enforced.
- The database contains the expected result.
- The response is correct.
- The UI displays the resulting state correctly.

Identify stale data, inconsistent KPIs, missing records, incorrect role visibility, and broken event propagation.

---

## 12. PHASE 10 — CLOSED-LOOP REPAIR

Use this execution cycle:

DISCOVER
→ TEST
→ IDENTIFY FAILURE
→ CLASSIFY
→ FIX
→ RETEST
→ REGRESSION TEST
→ UPDATE EVIDENCE

Prioritize:

P0 — Data corruption, security, authorization failures.
P1 — Critical feature or workflow failures.
P2 — Incorrect functionality or UI representation.
P3 — Visual defects and usability issues.
P4 — Minor improvements.

For every defect:

- Record reproducible steps.
- Identify the root cause.
- Identify affected modules.
- Implement the smallest safe correction.
- Run relevant tests.
- Run regression tests.
- Update the registry.

Limit each defect to three automated repair attempts.

After three unsuccessful attempts, document the blocker and continue with independent tasks.

Never weaken a test or remove functionality just to achieve a passing result.

---

## 13. PHASE 11 — PERSISTENT EXECUTION

Maintain persistent execution state.

Use checkpoints after each major phase.

Maintain:
- Current phase
- Completed tasks
- Remaining tasks
- Active agents
- Blockers
- Test results
- Changed files
- Last successful checkpoint
- Next executable action

On interruption or context reset:

1. Read the latest checkpoint.
2. Read the feature registry.
3. Read the outstanding task queue.
4. Inspect Git status.
5. Resume from the last verified state.
6. Do not repeat completed work unnecessarily.

Do not stop merely because one feature fails.

Continue all independent tasks.

Continue until every discovered feature has a terminal status and every possible test has been executed.

Stop only for:
- Production isolation uncertainty.
- Potential destructive data loss.
- Security-sensitive actions requiring approval.
- Missing indispensable credentials or user input.
- An environment failure preventing further execution.
- Explicit user cancellation.

Never claim completion when unresolved blockers remain.

---

## 14. PHASE 12 — FINAL EVIDENCE DIRECTORY

Create the following structure inside the repository:

artifacts/gate-monitor-audit/

    README.md

    00-executive-summary/
        final-report.md
        coverage-summary.md
        overall-status.md

    01-discovery/
        repository-map.md
        architecture.md
        feature-inventory.md
        route-inventory.md
        api-inventory.md
        role-inventory.md
        database-inventory.md

    02-environment/
        environment-report.md
        services-health.md
        startup-logs/
        dependency-report.md

    03-database/
        migration-inventory.md
        migration-execution.md
        schema-verification.md
        database-test-results.md

    04-synthetic-data/
        data-generation-report.md
        seed-validation.md
        test-data-summary.md

    05-role-testing/
        admin/
        sysadmin/
        operator/
        hod/
        principal/
        student/
        faculty/
        staff/
        visitor/
        worker/
        other-discovered-roles/

    06-feature-testing/
        feature-registry.csv
        individual-feature-reports/
        api-tests/
        integration-tests/
        regression-tests/

    07-ui-evidence/
        desktop/
        tablet/
        mobile/
        dashboards/
        forms/
        tables/
        analytics/
        maps/
        errors/
        empty-states/

    08-defects/
        defect-register.md
        critical/
        major/
        minor/
        unresolved/

    09-test-logs/
        frontend/
        backend/
        database/
        browser/
        automation/

    10-checkpoints/
        execution-state.json
        completed-tasks.json
        pending-tasks.json
        agent-findings/

    11-final-verification/
        acceptance-matrix.md
        feature-coverage.md
        role-coverage.md
        screenshot-index.md
        final-signoff.md

Adapt folder names to the discovered actual roles and features. Never create empty folders merely to imply coverage.

---

## 15. FINAL ACCEPTANCE CRITERIA

The project is complete only when:

- Every repository module is inventoried.
- Every route is accounted for.
- Every API is accounted for.
- Every migration has a documented status.
- The isolated local environment is verified.
- Synthetic data is generated and validated.
- Every discovered role is tested.
- Every discovered feature has a terminal status.
- All executable test scenarios have results.
- UI screenshots exist for applicable routes.
- Backend-to-UI data consistency is verified.
- Defects and blockers are documented.
- Regression tests are executed after fixes.
- The evidence directory is complete.
- The final report accurately distinguishes passed, failed, blocked, and untested functionality.

Provide the final report with:

1. Total features discovered.
2. Features passed.
3. Features failed.
4. Features partially working.
5. Features blocked.
6. Features not implemented.
7. Roles tested.
8. Routes tested.
9. APIs tested.
10. Migrations applied and verified.
11. Screenshots captured.
12. Critical defects.
13. Remaining work.
14. Exact local startup and test commands.

## FINAL EXECUTION DIRECTIVE

Begin with repository reconnaissance.

Use the available agents to collect evidence in parallel.

Keep context usage low by sharing compact findings and persistent checkpoints.

Do not redesign the project.

Do not spend time creating new infrastructure unless necessary to execute the existing system.

Do not stop at planning or documentation.

Actually initialize, execute, test, verify, repair, capture, and document the existing Gate Monitor application.

**Continue autonomously until the complete verification process reaches its terminal state.**
