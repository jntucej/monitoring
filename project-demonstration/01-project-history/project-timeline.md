# Project Timeline

| Date | Commit | Event | Module | Source |
|------|--------|-------|--------|--------|
| 2026-08-15 | ba763726 | Initial commit | | git |
| 2026-08-15 | 9fa7e546 | Add gitignore to exclude node_modules | | git |
| 2026-08-15 | 5a93b455 | Add CLG site project files | | git |
| 2026-08-15 | fdf2b366 | Initial commit of existing gate-monitor project | | git |
| 2026-08-15 | cf6cd638 | Initial commit | | git |
| 2026-08-15 | 895145e9 | feat: setup basic layouts and pages for all roles | | git |
| 2026-08-15 | ceb5a24b | feat: implement basic UI for operator and supervisor roles | | git |
| 2026-08-15 | c5f17320 | feat: implement basic UI for admin dashboard | | git |
| 2026-08-15 | a67b4314 | feat: implement basic UI for student, parent, and sysadmin roles | | git |
| 2026-08-16 | b5af3b2f | fix(security): implement security verification fixes, authorization middleware, rate limiting, RLS hardening, and security report | | git |
| 2026-08-16 | e5eb28fc | fix(security): implement security hardening, session invalidation triggers, and RLS policies | | git |
| 2026-08-16 | eda79d92 | refactor: remove legacy college website files and structure repository for Gate Monitor system | | git |
| 2026-08-16 | 44d6a674 | chore: add vercel.json to enforce nextjs framework build | | git |
| 2026-08-16 | 4fccaffe | fix(build): exclude docs from tsconfig and remove draft test scripts causing Vercel typecheck failure | | git |
| 2026-08-17 | 5cce3a51 | feat: complete UI enhancements, responsive layouts, auth security refactoring, and documentation | | git |
| 2026-08-17 | e3074e7c | Fix database migrations and push schema | | git |
| 2026-08-17 | 6743d214 | feat: complete UI accessibility, credentials selector, scanner overhaul, and role pages | | git |
| 2026-08-17 | 2eb87845 | Fix login authentication API, clean UI structure, and remove auto-fill values | | git |
| 2026-08-17 | 0fd79e96 | Fix JNTUH CEJ branding, dark UI contrast, mobile nav, QR scanner tabs, and backend data flow | | git |
| 2026-08-17 | c8b9a6d9 | fix(ui): update college to JNTUH CEJ, enhance high-contrast dark UI, fix nav line & scanner | | git |
| 2026-08-17 | 56d2dbf7 | fix(scanner): optimize QR video frame processing and dynamic student profile loading | | git |
| 2026-08-17 | 13ac952e | fix(supabase): add migration 0006 to fix RLS infinite recursion on users table | | git |
| 2026-08-17 | 7c308c84 | fix: normalize gate ID format (convert '1' to 'gate-1' in setGate) | | git |
| 2026-08-17 | 46cb8ada | fix: gate ID format normalization and RLS recursion (migration 0007) | | git |
| 2026-08-17 | 0f3f22a3 | fix: prevent invalid gate IDs (like 'manual') from triggering database errors | | git |
| 2026-08-17 | 65ac0746 | fix: change gates table id column from UUID to TEXT to support string gate IDs like gate-1 | | git |
| 2026-08-17 | 479428a3 | fix: gracefully handle gate ID lookup failures with fallback to local GATES array | | git |
| 2026-08-17 | b9ffab99 | fix: properly drop RLS policies before changing gates.id column type (migration 0008) | | git |
| 2026-08-17 | c58dbb83 | fix: stabilize QR scanner camera by removing effect dependency loop | | git |
| 2026-08-17 | c3da23da | fix: suppress noisy PGRST116 errors for empty student queries | | git |
| 2026-08-17 | eee03707 | feat: comprehensive UI improvements | | git |
| 2026-08-17 | 8e59d25c | Add temporary anon access policy for gates table | | git |
| 2026-08-19 | 22794b69 | feat: migrate to Unified Campus Access Management System | | git |
| 2026-08-21 | c847d2e2 | fix: automatic role authentication for gate monitor and portal routes | | git |
| 2026-08-23 | b57925ac | feat: prep for deployment | | git |
| 2026-08-23 | 8638dbae | fix: update label and subtitle in home page | | git |
| 2026-08-23 | d090fa82 | chore: add .env.example and update gitignore to allow it | | git |
| 2026-08-23 | d9d473e4 | fix: resolve PostgreSQL 0A000 error by changing SRF helper functions to return arrays | | git |
| 2026-08-23 | 7496edfb | fix: grant schema & table permissions to Supabase roles (anon, authenticated, service_role) | | git |
| 2026-08-23 | d5026493 | test: add test-db verification script for Supabase testing | | git |
| 2026-08-23 | 5dd34cce | fix: wrap useSearchParams in Suspense boundary on login page for Vercel production build | | git |
| 2026-08-23 | 7003d8c1 | feat: add updated seed-data script for dummy users and profiles | | git |
| 2026-08-23 | a50b19e1 | fix: rename Faculty Portal to Department Portal in UI and navigation sidebar | | git |
| 2026-08-23 | deb3d6e1 | feat: generator script for 280+ students across 4 academic years and 35 employees | | git |
| 2026-08-23 | b3dfb826 | test: add Playwright framework and E2E test suite for gate-monitor app | | git |
| 2026-08-23 | 31d9cb20 | fix: remove fk_users_auth constraint and fix seed data status constraint | | git |
| 2026-08-23 | ca65bba6 | fix: resolve column users.employee_id error by querying unique_id column | | git |
| 2026-08-23 | 7b84b886 | fix: update login role selector dropdown to Users and optimize iPad layout grid | | git |
| 2026-08-23 | 4ab2b903 | feat: add eye toggle button to show/hide password and PIN inputs | | git |
| 2026-08-23 | 50f0c487 | fix: update legacy table queries to unified schema (users, movement_logs) | | git |
| 2026-08-23 | 63838eca | feat: improve authentication middleware, session isolation, SafeArea layout, login components, and add session invalidation validation script | | git |
| 2026-08-23 | c3666837 | fix: resolve person-not-found error in gate scan flow | | git |
| 2026-08-23 | 2778dff9 | fix: route scan confirmation through server API to bypass RLS | | git |
| 2026-08-23 | 4ecaf687 | fix: correct scan API route syntax | | git |
| 2026-08-23 | e21c8b23 | fix: rewrite scan API route | | git |
| 2026-08-23 | 039c64d7 | fix: rewrite scan API route correctly | | git |
| 2026-08-23 | d4fca578 | fix: auto-redirect to login on SESSION_EXPIRED instead of showing verification denied | | git |
| 2026-08-23 | 294ff58b | Fix schema inconsistencies and UUID errors | | git |
| 2026-08-24 | 88d43196 | Fix database schema mismatches, UUID validation errors, and multi-tier person lookup | | git |
| 2026-08-24 | ab3896d9 | fix: optimize operator login and update Supabase configuration for Vercel deployment | | git |
| 2026-08-24 | b0447d3a | fix: resolve relationship join in db.ts and seed student 25JJ5A1203 | | git |
| 2026-08-24 | c5d7bfd0 | fix: resolve movement_logs join ambiguity and enable dynamic student auto-provisioning | | git |
| 2026-08-24 | 61c5c833 | fix: include gate_name and operator_name in scanRow for movement_logs insert | | git |
| 2026-08-24 | 6b5e32ee | fix: use service client in /api/gates route to bypass RLS | | git |
| 2026-08-24 | d0ee6116 | chore: clean up test script | | git |
| 2026-08-24 | d0f2b5ad | fix: handle expired/invalid session tokens gracefully with automatic login redirect | | git |
| 2026-08-24 | 01f42be5 | feat: add tap anywhere to reset and 2.5s auto-reset after scan recorded | | git |
| 2026-08-24 | 0b2592c0 | docs: update repomix repository output file | | git |
| 2026-08-24 | d8e48c2c | fix: robust PIN login auth provisioning + idempotent seeding + E2E green + security headers + ops docs | | git |
| 2026-08-24 | 1cfa7ec9 | feat: enhance campus gate monitoring system with alerts, enhanced scan statistics, operator workflows, and database updates | | git |
| 2026-08-26 | 448a8f15 | feat(thumbprint): biometric 2FA after QR/ID scan with full DB/API/UI/audit support | | git |
| 2026-08-27 | 0207cb17 | feat: complete Phase 1-5 enterprise implementation (security, AI predictive analytics, LMS, digital twin, sustainability, zero-trust governance) | | git |
| 2026-08-27 | b96d57ce | fix(supabase): update index column name to status in phase4 migration | | git |
| 2026-08-27 | 5feb673f | Fix critical alerting, health check, client DB imports, security/SSO persistence, auth duplication, and update schemas | | git |
| 2026-08-27 | fbd5ca32 | Consolidate all SQL migrations into single master schema file | | git |
| 2026-08-27 | 1237a7c8 | Remove individual migration files after consolidating into master schema | | git |
| 2026-08-27 | a02de603 | fix(sysadmin): restore staff and student management pages and update system configuration | | git |
| 2026-08-27 | a500042e | test(backend): add seed script for testing sysadmin and admin events | | git |
| 2026-08-27 | b182b768 | feat(dashboards): separate Admin campus operations and SysAdmin control room dashboards | | git |
| 2026-08-27 | d751f992 | fix(routing): fix path checking order in Sidebar and AuthGuard so sysadmin gets dedicated SysAdmin navigation | | git |
| 2026-08-27 | 3b82100e | fix(navigation): ensure route path determines sidebar role so admin and sysadmin pages load their own dedicated navigation and dashboards | | git |
| 2026-08-27 | b9c43501 | fix(db): ensure ADM-001 has role admin and SYSADM-001 has role sysadmin | | git |
| 2026-08-28 | fdec8ba3 | feat: complete supervisor dashboard with bulk outpass approvals, parent verification, floor occupancy grid, demerits tracking, emergency lockdown, and csv report export | | git |
| 2026-08-28 | cd22c0da | feat: complete gate monitor features, LMS integration, offline queue, SSO, streaming APIs, and UI updates | | git |
| 2026-08-28 | bbfd3406 | fix(auth): fix Supabase 406/403 log warnings and 401 student API errors | | git |
| 2026-08-28 | d5790737 | fix(supabase): resolve gates.status error, auth 400/403 errors, and PostgREST 406 users query error | | git |
| 2026-08-28 | 6ca8f12e | feat: configure day pass, home out, and daily outing pass types with warden approval and self-healing auth | | git |
| 2026-08-28 | 9fc68c0c | feat(operator): update ExitReasonSelector to match Day Pass, Home Out, and Daily Outing pass types | | git |
| 2026-08-28 | 1ce48339 | feat(ui): production deployment of S++ Glass UI System v2.0 with dynamic FPS tiering | | git |
| 2026-08-28 | 4fd507cc | feat(glass-ui): refactor industrial glass components for glove accessibility, high-contrast outdoor mode, and emergency fallbacks | | git |
| 2026-08-29 | 0f7d4a7e | feat: enhance industrial glass UI, gate analytics, feedback system, and navigation | | git |
| 2026-08-29 | 4f529dca | feat: add Remotion motion graphics, word-by-word typography, animated counters, and glossy floating containers with mobile low-FPS fallback | | git |
| 2026-08-29 | 70a12acb | feat(theme): implement Cold Forge palette with spatial parallax, alert triad, and mobile responsive hardening | | git |
| 2026-08-29 | 80ab9e61 | fix(gate): resolve invalid gate ID error during scan confirmation and update tests | | git |
| 2026-08-29 | 9df08f63 | fix(mobile): resolve touch scrolling issues across mobile layouts and login pages | | git |
| 2026-08-29 | c263768d | fix(mobile): transition to native window body scrolling to eliminate iOS WebKit touch locks | | git |
| 2026-08-29 | 665f5af2 | fix(audit): resolve all production readiness issues and add migration scripts | | git |
| 2026-08-29 | bc94d7d9 | test(migrations): add Supabase migration verification probe script | | git |
| 2026-08-29 | 4f85d5f4 | refactor(sql): consolidate all database migrations into single unified master schema file | | git |
| 2026-08-29 | fe748907 | refactor(sql): use single master schema file supabase/schema.sql | | git |
| 2026-08-29 | 9ecc6704 | feat(sql): add automatic auth user sync trigger to schema.sql | | git |
| 2026-08-31 | 7d921d73 | feat(gate-monitor): add live campus status, security, and enhanced admin features | | git |
| 2026-09-01 | 2f91bc05 | fix(login): unify login form, fix PIN fallback double-call and auth hydration | | git |
| 2026-09-01 | e24d8d84 | feat(study): add shared-credential study portal (frontend-only gate) | | git |
| 2026-09-01 | c07f88a7 | feat(login): add Study Portal link on main login page | | git |
| 2026-09-01 | acb23de7 | feat(study): add ML Cheat Sheets for Units I-III | | git |
| 2026-09-01 | b5ae1aa8 | fix(study): deduplicate PCA card and fix React unique key warning | | git |
| 2026-09-02 | 0ada6b9d | feat(ml): complete ML Cheat Sheet system for IT503PC | | git |
| 2026-09-02 | 87eaba25 | feat(ml): wire all ML pages to unified data layer | | git |
| 2026-09-02 | 58aeba07 | fix(study): case-insensitive ID + trimmed inputs in study portal login | | git |
| 2026-09-02 | 8b81d173 | refactor(study): remove login gate — resources open to all | | git |
| 2026-09-02 | a0deba36 | feat(study): theme switcher (Dark/Glossy/Light) in study portal header | | git |
| 2026-09-02 | 1d71699e | add: interactive PDC cheat sheets (Units I-III) + theme-adaptive colors | | git |
| 2026-09-04 | 45d7389d | Add interactive AI cheat-sheet dashboard (frontend-only) | | git |
| 2026-09-04 | c5daae54 | chore: sync local changes — remove docs, update study pages, add scripts | | git |
| 2026-09-04 | a30cd354 | fix: search results in AI/PDC cheat pages now navigate to topic | | git |
| 2026-09-11 | c635b03a | feat(study): complete 3-column study engine & syllabus expansion for ML (IT503PC) and AI (IT522PE) Units I-V | | git |
| 2026-09-11 | 79c736e8 | feat(study): fully restore interactive card-based cheat sheets UI for AI & ML across Units I-V | | git |
| 2026-09-11 | 686a5dee | feat(study): add interactive cheat sheets for ACA, Automata, Compiler Design & DCCN across Units I-V | | git |
| 2026-09-11 | 2a52843e | feat(study): align all 3-1 subjects (IT501PC, IT502PC, IT511PE, IT522PE, IT503PC) to exact university syllabus | | git |
| 2026-09-12 | b798eeb6 | feat: complete interactive cheat sheets and topics for Automata and Compiler Design (IT501PC) | | git |
| 2026-09-12 | 0e17374b | fix: add use client to ATCD layout, remove migrate.js, enrich data types with learning engine, add ATCD learning mode UI, and complete automata/atcd feature parity | | git |
| 2026-10-02 | 69a05ea7 | docs: add branching model (docs/BRANCHING.md) and CODEOWNERS | | git |
| 2026-10-02 | a328b5f9 | chore: restructure repo — add self-hosted stack (Docker/Caddy/systemd), docs, jira tooling, qr-token feature; filter scratch files and local secrets from git (#1) | | git |
| 2026-10-02 | 4569a9ee | docs: add CONTRIBUTING.md with branching + review workflow (#2) | | git |
| 2026-10-02 | 05b030d3 | feature: auth (ldap/webauthn/middleware), QR token, script updates (#4) | | git |
| 2026-10-03 | d7bab705 | fix(ldap): hand-merge improved auth logic from draft, keep executeLDAPSync (#5) | | git |
| 2026-10-03 | fa6b1808 | chore: reorganize root — move one-off docs to docs/, fix_types.py to scripts/, archive scratch to scratch/ (#6) | | git |
| 2026-10-03 | dccdf8b0 | fix(build): resolve TypeScript build errors and Next 16 middleware conflict (#7) | | git |
| 2026-10-05 | 897d4f8e | chore: add CI workflows, VS Code config, jira tooling; prune legacy scripts | | git |
| 2026-10-05 | 111de038 | fix(CEJ-111): Align FlagStatus type with database schema constraint | | git |
| 2026-10-06 | 51c4a4b5 | fix(sso): complete OIDC refactor — jose import, JWKS caching, route.ts API alignment (#8) | | git |
| 2026-10-06 | c0d81278 | fix: remove unused notify_session_invalidation trigger and function | | git |
| 2026-10-06 | 312550de | docs: simplify branching rules, enable direct commits to main | | git |
| 2026-10-06 | dc59dacb | docs: fix BRANCHING.md formatting | | git |
| 2026-10-06 | e8a74304 | Update BRANCHING.md with 4-person team workflow | | git |
| 2026-10-06 | 590349b2 | Merge remote-tracking branch 'org/fix-cej-111-flagstatus-type' | | git |
| 2026-10-06 | bbe1153c | fix(users): align VALID_FLAGS with FlagStatus union type | | git |
| 2026-10-06 | 7df777ad | Fix migration file: is_admin and is_admin_check logic | | git |
| 2026-10-06 | 5bdd7fc5 | chore: remove study portal and study login module | | git |
| 2026-10-06 | a956f79c | Cleanup: remove cheatsheet data/modules, add attendance_records API (#9) | | git |
| 2026-10-06 | b13489c5 | docs(audit): complete self-hosted architecture audit and remove worker/index.js | | git |
| 2026-10-06 | 717545bd | fix(worker): make tsx available at runtime | | git |
| 2026-10-06 | ad75fc4f | feat(db): establish postgresql pool adapter and fix production build | | git |
| 2026-10-06 | 4d7a81b7 | feat(ui): eliminate browser-side supabase client and realtime channels | | git |
| 2026-10-06 | fd926389 | feat(auth): migrate authentication to self-hosted postgres and jwt tokens | | git |
| 2026-10-06 | 91727d1c | chore(infra): align environment validators and docker compose with self-hosted stack | | git |
| 2026-10-06 | 3ac6e85b | feat(api): bridge supabase client to native postgresql pool adapter | | git |
| 2026-10-06 | 5db1d66e | chore: rename supabase and vercel artifacts to self-hosted database conventions | | git |
| 2026-10-07 | 1c347666 | feat: Migrate monitoring application from Supabase to PostgreSQL adapter - session management, MFA hardening, auth context fixes | | git |
| 2026-10-07 | b9f65587 | chore(infra): completely strip Supabase from schema and environments | | git |
| 2026-10-07 | 56c243eb | feat: Migrate monitoring application from Supabase to PostgreSQL adapter - session management, MFA hardening, auth context fixes | | git |
| 2026-10-07 | 044a0c58 | chore: remove H0201 biometric device integration | | git |
| 2026-10-07 | 3c1d1b84 | Remove CODEOWNERS: no reviewer requirements | | git |
| 2026-10-07 | d4a8f38d | Merge org/main, remove study resources and cheatsheet endpoints, resolve merge conflicts and fix types | | git |
| 2026-10-07 | 3766f68c | Merge remote-tracking branch 'org/main' | | git |
| 2026-10-07 | f21762ff | Migration: Update utils.ts and related lib files to use PostgreSQL instead of Supabase | | git |
| 2026-10-07 | 242568e6 | Merge remote-tracking branch 'origin/main' into local main | | git |
| 2026-10-07 | 57705a8a | chore: update repomix ignore configuration | | git |
| 2026-10-07 | c5f27916 | Merge remote-tracking branch 'org/main' | | git |
| 2026-10-07 | 508e3cf1 | chore: exclude gate-monitor-migration and update repomix ignore | | git |
| 2026-10-07 | b3beebdf | chore: remove tracked repomix-output.xml | | git |
| 2026-10-07 | c76130eb | feat(schema,db): add compatibility view students and align findUserByEmail | | git |
| 2026-10-07 | be180035 | fix(operator): redirect unauthenticated users to operator login | | git |
| 2026-10-07 | b090eef7 | fix(types): allow typechecking without pre-existing next build artifacts | | git |
| 2026-10-07 | d927c127 | test: add comprehensive core system test suite | | git |
| 2026-10-07 | 533ea288 | chore: remove unwanted scratch files and duplicate migration folders | | git |
| 2026-10-07 | a9941633 | chore: clean workspace scratch files and agents docs | | git |
| 2026-10-07 | 7c73315a | feat(ops): add server operational scripts, runbook, security docs, systemd service, and clean topology | | git |
| 2026-10-07 | d80a4f8d | fix(security,api,schema): resolve all architectural audit findings and harden PostgreSQL adapter | | git |
| 2026-10-07 | a1b40fe4 | Fix 3 critical issues: department codes, role validation syntax, and PostgreSQL async migration | | git |
| 2026-10-07 | 7f0ad20b | fix(auth): harden JWT secrets, isolate token types, and prevent cross-token confusion | | git |
| 2026-10-07 | e6a5255c | Fix buildWhereClause to handle OR clauses and return string | | git |
| 2026-10-07 | de993a81 | fix(schema): convert all JSONB stub tables to typed definitions with proper indexes | | git |
| 2026-10-07 | b0083e95 | Merge pull request #12 from jntucej/bugfix/DB-50-schema-hardening-and-fixes | | git |
| 2026-10-07 | 9c16aef8 | feat(worker,tests,bridge): implement scheduled cron jobs, e2e test suite, tcp fetcher, and warden hostel scoping (#13) | | git |
| 2026-10-07 | bd9f0d34 | feat(auth,security): harden auth, 2FA/TOTP encryption, mobile enrollment, SSO OIDC validation, and MFA login flow | | git |
| 2026-10-07 | 9d9de529 | Merge pull request #15 from jntucej/feature/auth-security-hardening | | git |
| 2026-10-08 | 2cb59e3c | feat(auth,security,fixes): merge upstream PR #15 and apply all architectural remediations | | git |
| 2026-10-08 | a0fed0bf | feat(auth): resolve Issue #6 PIN login hardening, per-identifier lockout, CSRF defense, and seed invalidation | | git |
| 2026-10-08 | a6d3d9a4 | fix(scripts,tests): update migration verifier and add automated remediation test suites | | git |
| 2026-10-08 | 9d0373e4 | Merge pull request #16 from jntucej/feature/GM-160-pin-login-hardening | | git |
| 2026-10-08 | 38364456 | Merge branch 'origin/main' into feat/architectural-remediations-hardening | | git |
| 2026-10-08 | 5631b030 | Merge pull request #17 from jntucej/feat/architectural-remediations-hardening | | git |
| 2026-10-08 | 72b4d461 | fix(types,auth,db): resolve post-merge conflict markers, typing, and test paths | | git |
| 2026-10-08 | 4fe7b653 | Merge pull request #18 from jntucej/feature/GM-161-post-merge-typecheck-fixes | | git |
| 2026-10-08 | 0ee9501e | fix(remediations): complete 15 architectural and schema fixes | | git |
| 2026-10-08 | f135ac2d | Merge pull request #19 from jntucej/fix/complete-15-remediations | | git |
| 2026-10-08 | 99d0b359 | fix(build): isolate client/server boundaries for export, notifications, and admin store | | git |
| 2026-10-08 | 846515f5 | chore(scripts): sync verify-supabase-migrations | | git |
| 2026-10-08 | 4bd8e963 | Merge pull request #20 from jntucej/fix/sync-script-alias | | git |
| 2026-10-08 | 6c7763ae | Merge pull request #21 from jntucej/feature/GM-162-production-build-fixes | | git |
| 2026-10-08 | de52c631 | fix(types,build): resolve build constraints in faculty attendance, scripts, and person biometric types | | git |
| 2026-10-08 | 0d6c4ac2 | Merge pull request #22 from jntucej/feature/GM-163-build-and-typecheck-hardening | | git |
| 2026-10-08 | c1644eb9 | fix(tests): resolve relative paths flexibly in test runner 1-10 | | git |
| 2026-10-08 | 7cf74564 | Merge pull request #23 from jntucej/fix/sync-test-paths-clean | | git |
| 2026-10-08 | 30552386 | feat(registers): add student and staff registers with canonical exit flows | | git |
| 2026-10-08 | 0602bfec | Merge pull request #24 from jntucej/feature/GM-164-student-staff-registers-and-exit-flows | | git |
| 2026-10-08 | 7e737c57 | fix: comprehensive security, auth, biometrics, schema and routing hardening | | git |
| 2026-10-08 | 09cbb558 | Merge remote-tracking branch 'origin/main' | | git |
| 2026-10-08 | 5c2d8568 | Merge pull request #25 from jntucej/fix/security-and-hardening-final | | git |
| 2026-10-08 | 6fee3729 | fix: comprehensive security, auth, schema, and routing hardening across all 50 items (#26) | | git |
| 2026-10-08 | 6356481f | fix(build,tests): resolve typecheck errors and client IP extraction precedence | | git |
| 2026-10-08 | 681dcdec | Merge pull request #27 from jntucej/bugfix/GM-165-typecheck-and-test-hardening | | git |
| 2026-10-08 | a6b3517f | fix: comprehensive security, auth, biometrics, schema and routing audit remediations (#45) | | git |
| 2026-10-08 | 1c460ec6 | fix(security): implement Level 1 and Level 2 security hardenings | | git |
| 2026-10-08 | 9ffe361a | Merge pull request #28 from jntucej/bugfix/security-hardening-levels | | git |
| 2026-10-08 | 4cb2e4d2 | Merge pull request #29 from jntucej/fix/security-remediations-audit-v2 | | git |
| 2026-10-08 | c2436932 | fix: resolve gate devices syntax and sso mfa typecheck errors | | git |
| 2026-10-08 | bdbb36b7 | Merge pull request #30 from jntucej/fix/resolve-audit-syntax-and-typecheck-errors | | git |
| 2026-10-08 | d5d1d85c | fix(remediations): resolve remaining hardware stubs, webauthn, ldap, integrations, and realtime streams | | git |
| 2026-10-08 | 2ef24bb3 | fix(audit-remediations): resolve remaining hardware stubs, webauthn, ldap, and streams (#31) | | git |
| 2026-10-08 | 87f5f8fd | fix(audit-remediations): resolve remaining hardware stubs, webauthn, ldap, and streams (#32) | | git |
| 2026-10-08 | bea60266 | fix(security): scan HMAC verification, prevent notification SSE IDOR, dynamic report export | | git |
| 2026-10-08 | eebbfd37 | fix: resolve student rules rate limit and route handler auth context types | | git |
| 2026-10-08 | 26380dce | Merge pull request #33 from jntucej/fix/resolve-student-rules-and-integrations-typecheck | | git |
| 2026-10-08 | 912fafba | Merge branch 'origin/main' into main | | git |
| 2026-10-08 | 76b15338 | Merge pull request #34 from jntucej/fix/security-scan-hmac-sse-idor-and-reports | | git |
| 2026-10-08 | 9555ec8f | fix: gate scan pass enforcement, MFA challenge, warden hostel scoping, flagStatus, exit reasons | | git |
| 2026-10-08 | dfbc8c1c | Merge pull request #35 from jntucej/fix/gate-pass-mfa-warden-flags-exit-reasons | | git |
| 2026-10-08 | 3c668d87 | chore: update test suite path resolution | | git |
| 2026-10-08 | 297f5a40 | Merge pull request #36 from jntucej/chore/update-test-suite-path | | git |
| 2026-10-08 | 588bdbff | fix(docker): enable SKIP_ENV_VALIDATION during container build stage | | git |
| 2026-10-08 | 24f05788 | Merge pull request #37 from jntucej/fix/docker-build-skip-env-validation | | git |
| 2026-10-08 | a4bab233 | fix: resolve 12 database schema mismatches, query logic and exact metrics aggregation | | git |
| 2026-10-08 | 29bed42f | Merge pull request #38 from jntucej/fix/schema-mismatches-and-query-logic | | git |
| 2026-10-08 | 68ea9b2f | fix(deploy): downgrade postgres to 15-alpine, use 127.0.0.1 for host/healthcheck, and seed college info | | git |
| 2026-10-08 | a1b168a2 | Merge pull request #39 from jntucej/fix/postgres-15-host-healthcheck-fixes | | git |
| 2026-10-09 | 0d11d8dc | fix(core): resolve issues 18-30 (gate fallback, pass matching, PIN length, department drift, rate-limit leak, modular mobile routes) | | git |
| 2026-10-09 | 913c1cd7 | Merge pull request #40 from jntucej/fix/issues-18-to-30-core-remediations | | git |
| 2026-10-09 | a4e86cc5 | Upgrade to Postgres 17, fix IPv6 healthcheck, and patch deploy script | | git |
| 2026-10-09 | 33b0cb37 | Pin supabase/postgres to 17.6.1.136 per server upgrade playbook | | git |
| 2026-10-09 | 7b9d201f | Merge pull request #41 from jntucej/upgrade-pg17-and-fix-deploy | | git |
| 2026-10-09 | 0d4ffb6f | Add infrastructure guardrail: compose boot-test on infra changes | | git |
| 2026-10-09 | 727a1c7e | Merge pull request #42 from jntucej/infra/GM-guardrail-docker-boot-test | | git |
| 2026-10-09 | d567406c | Require owner review for infra and env files (#43) | | git |
| 2026-10-09 | 919e4848 | Serve plain HTTP on :80 behind Cloudflare Tunnel (fixes redirect loop) (#44) | | git |
| 2026-10-09 | 2acf4505 | fix(core): resolve issues 31-40 (UI duplicates, auth headers, year parsing, worker backoff, badge roles, storage key) | | git |
| 2026-10-09 | cc0fbc82 | Merge pull request #46 from jntucej/bugfix/issues-31-to-40-code-quality-and-auth-fixes | | git |
| 2026-10-09 | fcce0dfd | fix(core): resolve issues 41-47 (foreign table subquery, rpc whitelist, sessions table, auth reset security, IST timezone) | | git |
| 2026-10-09 | c0b56a36 | Merge pull request #47 from jntucej/bugfix/issues-41-to-47-subquery-rpc-sessions-auth-ist | | git |
| 2026-10-09 | ee7fe08b | fix(auth): defer store hydration to client mount, seed password_hash, and add login fallback | | git |
| 2026-10-09 | 6b3578d2 | Merge pull request #48 from jntucej/bugfix/auth-store-hydration-seed-password-login-fallback | | git |
| 2026-10-09 | 3c77a2a5 | fix(types): allow null flag in setUserFlag and add optional role to Person (#49) | | git |
| 2026-10-09 | 93ba9696 | fix(types): allow null flag clear and Person.role (#50) | | git |
| 2026-10-09 | 4ed02a38 | fix(core): cookie-based SSR theme resolution, token secret boot check, and faculty pin login | | git |
| 2026-10-09 | ea16295c | Merge pull request #51 from jntucej/bugfix/theme-cookie-and-auth-sanitization | | git |
| 2026-10-09 | b1bc3571 | fix(auth): explicit login mode tabs, csrf multi-origin support, and migration audit schema | | git |
| 2026-10-09 | 978f2429 | Merge pull request #52 from jntucej/bugfix/login-mode-csrf-multiorigin-and-schema | | git |
| 2026-10-09 | 7bb93ee3 | fix(test): align docker postgres test suite to PostgreSQL 17 | | git |
| 2026-10-09 | 447b6670 | Merge pull request #53 from jntucej/fix/postgres-17-test-suite | | git |
| 2026-10-09 | 970249c9 | fix: login failure guide P1-P4 (auth, session, data integrity, mobile) (#54) | | git |
| 2026-10-09 | 26a5cf6a | fix(mobile): stop scanner camera when tab hidden (Bug 22 follow-up) (#55) | | git |
| 2026-10-09 | d36d6d50 | Security: Bind services to localhost for secure ingress (#58) | | git |
| 2026-10-09 | c19027cf | fix(auth): PIN+MFA login, session revocation on password change/force-logout, TOTP guard, addScan dedupe, rehydrate catch (#59) | | git |
| 2026-10-09 | 4ac0bc01 | fix(auth,reports,health): Part 10 — password-reset column, real scan source, health error leak (#60) | | git |
| 2026-10-09 | 685a7dda | fix(guide): Parts 6-8 observability, refresh fail-closed, sessionStorage alignment (#61) | | git |
| 2026-10-09 | 9bc94e15 | Fix config_navigation order column; add debug instrumentation for sessions select | | git |
| 2026-10-09 | 5af0a8e8 | Merge pull request #62 from jntucej/fix/sessions-navigation-order | | git |
| 2026-10-09 | df0bc2de | Remove debug instrumentation from sessions route | | git |
| 2026-10-09 | d450d414 | Merge pull request #63 from jntucej/cleanup/remove-sessions-debug | | git |
| 2026-10-09 | 93ee704e | fix: postgres comma normalization, navigation order_num, Caddy stdout for Loki | | git |
| 2026-10-09 | 2bdab2ca | Merge pull request #64 from jntucej/fix/postgres-caddy-nav | | git |
| 2026-10-09 | bfd59ccf | Merge refactor/core-cleanup: Core maintenance and updates | | git |
| 2026-10-09 | fb1e3896 | Apply fixes: dashboard mutation, addAudit JSONB, health session query, access control todo, mPerson mapping | | git |
| 2026-10-09 | d3656f59 | ci: allow all branch names in branch name guard | | git |
| 2026-10-09 | 8f5ad9c6 | Fix: Remove redundant proxy export and implement dynamic avatar placeholder | | git |
| 2026-10-09 | 85ad34f7 | chore(db): commit drifted functions, triggers, and views as baseline migrations | | git |
| 2026-10-09 | 8db3560e | Merge pull request #65 from jntucej/chore/baseline-missing-db-objects | | git |
| 2026-10-10 | 8cacd13b | feat: permission workflow additions, approver pages, sysadmin enhancements, staff management updates | | git |
| 2026-10-10 | 64c8947d | docs(db): correct schema.sql divergences and mark file as reference-only | | git |
| 2026-10-10 | a2a979c6 | Merge pull request #67 from jntucej/chore/schema-sql-accuracy | | git |
| 2026-10-10 | 24a20a72 | ci(db): add migration replay and schema drift detection | | git |
| 2026-10-10 | 582ae59e | chore: initial cleanup of untracked files | | git |
| 2026-10-10 | 03a46228 | fix(ui): add missing RefreshCw import to SecurityManagement | | git |
| 2026-10-10 | c8981486 | Merge pull request #68 from jntucej/feat/monitoring-integration | | git |
| 2026-10-10 | 7b2a421b | Merge pull request #69 from jntucej/chore/ci-migration-and-drift-checks | | git |
| 2026-10-10 | 2c025cdf | Merge pull request #66 from jntucej/feat/permission-workflow-sysadmin | | git |
| 2026-10-10 | 030d3e2d | fix(types): add missing Role variants, WorkflowType, and PermissionStatus to unblock build | | git |
| 2026-10-10 | 5c4328f5 | Merge pull request #70 from jntucej/fix/missing-types | | git |
| 2026-10-10 | ce0d2b6e | feat(sysadmin): read-only Docker fleet panel | | git |
| 2026-10-10 | 1e5a3823 | test: verify PR workflow | | git |
| 2026-10-10 | 330ad144 | Merge pull request #71 from jntucej/test/verify-pr-workflow | | git |
| 2026-10-10 | 23fbf82d | Merge pull request #72 from jntucej/fix/missing-types | | git |
| 2026-10-10 | e339e116 | Fix user endpoint and extend PATCH handler with profile/student/employee detail handling | | git |
| 2026-10-10 | 9575351d | fix(infra): permanently add mon-net to gate_web in docker-compose.yml | | git |
| 2026-10-10 | 4e75285c | Merge pull request #74 from jntucej/fix/monitoring-network-permanence | | git |
| 2026-10-10 | ec2b12d8 | feat: add self-service profile endpoint and page, bulk user import validation/commit routes, and fix auth/sysadmin issues | | git |
| 2026-10-10 | b71d8005 | fix: resolve all security, schema, and hygiene issues (C1-C6, H1-H7, M1-M10, L1-L10) | | git |
| 2026-10-10 | aedc8b37 | feat(sysadmin): add Infrastructure Monitoring to navigation menu and system hub | | git |
| 2026-10-10 | da3d37d8 | Merge branch 'feat/profile-self-service-and-sysadmin-fixes' | | git |
| 2026-10-10 | 8c09bcf2 | fix(jira): sync roles_schema and config to resolve L6 and L7 | | git |
| 2026-10-10 | 7601174b | fix: resolve incorrect import path for dbClient | | git |
| 2026-10-10 | ef7badf0 | Merge pull request #76 from jntucej/feat/sysadmin-infrastructure-nav | | git |
| 2026-10-10 | 05f9bdf6 | fix(types,api,ui): align student page types, auth/audit types, and websocket fallback types | | git |
| 2026-10-10 | c112e695 | fix(jira): update example tasks and test assertions for Jira automation pipeline | | git |
| 2026-10-10 | 34e8aef0 | Merge remote-tracking branch 'origin/main' | | git |
| 2026-10-10 | 299b3e33 | Merge pull request #77 from jntucej/fix/security-and-architectural-remediations-audit | | git |
| 2026-10-10 | c6bb6cb9 | feat(auth,rbac): implement self-service profile, bulk import routes, student/staff RBAC operations and PATCH extensions | | git |
| 2026-10-10 | 8f5450ed | feat(sysadmin): embed live health telemetry in control panel and fix admin route guard | | git |
| 2026-10-10 | 64648025 | fix(flow,tests): align student leave normalization and fallback person attachment | | git |
| 2026-10-10 | 027a4ed5 | fix(lint,providers): configure ESLint Next.js rule levels and harden client store hydration | | git |
| 2026-10-10 | 25aae6a7 | Merge pull request #78 from jntucej/fix/eslint-rules-and-client-providers-hydration | | git |
| 2026-10-10 | 95c498b0 | Merge pull request #79 from jntucej/feat/sysadmin-health-dashboard | | git |
| 2026-10-10 | e2bdf231 | fix(profile): finish client hydration and navigation integration | | git |
| 2026-10-10 | d28f2dad | feat: complete multi-stage permission workflow | | git |
| 2026-10-10 | 8c42d918 | Merge pull request #80 from jntucej/fix/profile-and-navigation | | git |
| 2026-10-10 | 61156c1e | fix(health): restore metrics in /api/health and add null-safety guards in HealthDashboard | | git |
| 2026-10-10 | 6333b44e | feat(sysadmin): create dedicated SysAdmin Profile Dashboard with profile updates, password change, and PIN management | | git |
| 2026-10-10 | 1b42290f | fix(sysadmin): restore metrics & alerts in health endpoint and align governance module styling | | git |
| 2026-10-10 | 5701a798 | Merge pull request #82 from jntucej/fix/sysadmin-dashboard-health-and-telemetry | | git |
| 2026-10-10 | 7f1c331c | fix(departments): invalidate cache on upsert/delete | | git |
| 2026-10-10 | fde2d981 | Merge branch fix/profile-and-role-operations into main and resolve all conflicts | | git |
| 2026-10-10 | 65fb39d4 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 47af58b1 | Fix config, RLS, and stub scripts | | git |
| 2026-10-10 | 27cc18e0 | fix(sysadmin): harden null-safety guards across AlertRules, ScheduledJobs, and SecurityManagement | | git |
| 2026-10-10 | b75949ca | Fix database RLS helpers and migrate.sql comments | | git |
| 2026-10-10 | 8ba8239e | Merge pull request #84 from jntucej/feat/profile-and-sysadmin-updates-final | | git |
| 2026-10-10 | b28ce30e | feat(roles): introduce central role registry and decouple sysadmin references | | git |
| 2026-10-10 | 9eeaf941 | Merge pull request #85 from jntucej/fix/data-driven-roles | | git |
| 2026-10-10 | 46ca6f33 | fix(gate): dynamic geo coords, parallel bulk pass approvals, dev CSRF fallback | | git |
| 2026-10-10 | abf4e333 | Merge branch 'main' into fix/config-db-auth-issues | | git |
| 2026-10-10 | da8cef27 | fix(departments): prevent caching of stale department list | | git |
| 2026-10-10 | 91eaf30b | Merge pull request #86 from jntucej/fix/final-cleanup-sync | | git |
| 2026-10-10 | b7f3dc0a | fix(sysadmin): add null-safety guards to health dashboard and fix build errors | | git |
| 2026-10-10 | 042b388b | Merge pull request #87 from jntucej/fix/sysadmin-null-safety-guards | | git |
| 2026-10-10 | da68e18e | fix(health): resolve conflict in health route sanitization while preserving metrics, alerts, and components | | git |
| 2026-10-10 | 5febb0c8 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 00c87ab5 | fix(health): resolve conflict merge null-safety sanitization with metrics guard | | git |
| 2026-10-10 | 87a96cc6 | fix(auth): restore backwards-compatible isMfaRequiredForAdmin export | | git |
| 2026-10-10 | 708d8625 | Merge pull request #88 from jntucej/fix/auth-context-mfa-export | | git |
| 2026-10-10 | d7af9957 | fix(departments): invalidate department cache properly on delete so deleted departments disappear from UI | | git |
| 2026-10-10 | b6d59c8e | Merge pull request #90 from jntucej/feat/health-route-conflict-resolution | | git |
| 2026-10-10 | efd58bed | Merge pull request #91 from jntucej/feat/fix-department-delete | | git |
| 2026-10-10 | 754bc9b5 | fix: resolve manual merge conflicts in department API and auth context | | git |
| 2026-10-10 | aaf94555 | fix(ci,db): setup standalone build, deduplicate schema, and fix auth-reset migration | | git |
| 2026-10-10 | 650146a1 | Fix named import in permissions API | | git |
| 2026-10-10 | c53c9e0f | fix(health): resolve merge conflict in health endpoint, sanitize response correctly | | git |
| 2026-10-10 | b92e23b6 | fix(users): support password and pin updates in PATCH /api/users/[id] and reset lockouts | | git |
| 2026-10-10 | 8241d9f8 | fix(auth): secure MFA gate in middleware and fix imports | | git |
| 2026-10-10 | d9e1e8ed | Resolve final merge conflicts in api/departments and lib/authContext | | git |
| 2026-10-10 | ccb90d9c | Merge pull request #93 from jntucej/fix/user-patch-password-and-unlock | | git |
| 2026-10-10 | 796ebd9b | fix(security): implement fail-closed IP allowlist in security service | | git |
| 2026-10-10 | be4df5ea | Merge pull request #94 from jntucej/fix/remediation-batch-2 | | git |
| 2026-10-10 | 6468fc3a | fix(security): apply audit logs RLS for admins and harden MFA enrollment gate | | git |
| 2026-10-10 | d244825c | Merge pull request #96 from jntucej/fix/remediation-final | | git |
| 2026-10-10 | 90276a98 | fix(security,db): harden exit flow fail-open flag, fix invalidate_all_user_sessions session_version increment, ensure public directory exists, and unset MFA_REQUIRED_FOR_ADMIN in env.example | | git |
| 2026-10-10 | ee7a1e47 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 3a2b4b72 | Fix session revalidation interval and MFA redirect in API hook | | git |
| 2026-10-10 | c6a872fd | fix(build): resolve TypeScript compilation errors for AuthContext properties and imports | | git |
| 2026-10-10 | 7ea85334 | Merge pull request #97 from jntucej/feat/remediations-batch-harden | | git |
| 2026-10-10 | 2c0dd37e | Merge pull request #98 from jntucej/fix/remediation-final-2 | | git |
| 2026-10-10 | a2453729 | Add CSRF protection to logout and remove legacy Supabase auth fallback | | git |
| 2026-10-10 | 200515d2 | fix(build): resolve type mismatches and complete build remediation | | git |
| 2026-10-10 | ad55f983 | feat(ui): add top-level React Error Boundary and wrap ClientProviders to prevent white screen crashes | | git |
| 2026-10-10 | 1c0d766f | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 5d2517d2 | fix(perf,observability): implement caching strategy and structured logging | | git |
| 2026-10-10 | eeeceeff | fix(students): hide suspended and deprovisioned students | | git |
| 2026-10-10 | 2d6c3c98 | feat(api): add fetchWithTimeout and authFetch utility to prevent hung requests and connection freezes | | git |
| 2026-10-10 | 09d2223f | Merge pull request #99 from jntucej/fix/hide-suspended-students | | git |
| 2026-10-10 | 53e2250e | fix(operator): add null safety check for student.id in ScanConfirmation account flag toggle | | git |
| 2026-10-10 | f932c77c | Fix: Build deployment blockers (next.config, Dockerfile, postcss, public/) | | git |
| 2026-10-10 | a17687bf | Fix: daily_stats trigger for NULL gate_id | | git |
| 2026-10-10 | bd889cd5 | fix(security): resolve SQLi, MFA lockout, and bot security | | git |
| 2026-10-10 | 85c55327 | Fix: daily_stats trigger, schema header, and predictions duplication | | git |
| 2026-10-10 | 33769a3c | Merge pull request #100 from jntucej/feat/react-error-boundary | | git |
| 2026-10-10 | 6bb92099 | Merge pull request #101 from jntucej/release/post-remediation-snapshot | | git |
| 2026-10-10 | ce8a215c | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | a4edea3e | fix(operator): add request-generation counter to prevent race conditions during rapid confirmScan calls | | git |
| 2026-10-10 | 0e0bbc10 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 43595622 | fix(security,reliability): harden pg.pool, shell env safety, add global error boundary | | git |
| 2026-10-10 | af30e3dd | Merge pull request #102 from jntucej/fix/remediation-final-3 | | git |
| 2026-10-10 | 9cd9c75d | Merge pull request #103 from jntucej/feat/operator-race-condition-fix | | git |
| 2026-10-10 | b81c876f | Security: Secure API docs and gate passes status CHECK | | git |
| 2026-10-10 | e5cf5e8e | fix(security,reliability): harden pg.pool, shell env safety, add global error boundary | | git |
| 2026-10-10 | c7fbd899 | Security: Secure API docs and gate passes status CHECK | | git |
| 2026-10-10 | c1f2d494 | Merge pull request #104 from jntucej/fix/remediation-final-3 | | git |
| 2026-10-10 | 6406f741 | fix(build): add pino types and fix implicit any in logger formatter | | git |
| 2026-10-10 | a3c9fe93 | Merge branch 'feat/operator-race-condition-fix' | | git |
| 2026-10-10 | 0f48ea90 | Merge pull request #105 from jntucej/feat/final-build-sync-and-test | | git |
| 2026-10-10 | 193fc02b | fix(students): implement robust two-phase delete (soft-delete vs hard-delete based on historical passes/movement logs) with audit logging | | git |
| 2026-10-10 | c3efabef | Merge branch 'feat/final-build-sync-and-test' | | git |
| 2026-10-10 | d641e958 | fix(health): restore metrics in /api/health and add null-safety guard… (#83) | | git |
| 2026-10-10 | 8e3a40b6 | fix(departments): clean up merged conflict in DELETE /api/departments (#95) | | git |
| 2026-10-10 | b115fbbf | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | b6324dd7 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 2cfd3635 | feat: introduce central role registry and decouple sysadmin privileges (#89) | | git |
| 2026-10-10 | 2b840a31 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 74dcf858 | Finish student remediation | | git |
| 2026-10-10 | 0cf70070 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 7594a83d | Merge branch 'fix/student-management-remediation' | | git |
| 2026-10-10 | 23cfa579 | fix(student): apply smart delete, explicit status picker, and PII search restriction | | git |
| 2026-10-10 | f176f01a | Merge pull request #106 from jntucej/fix/student-roster-management | | git |
| 2026-10-10 | f8ebb756 | Feat/student delete robustness (#107) | | git |
| 2026-10-10 | 5f1c4cf3 | Merge pull request #108 from jntucej/feat/final-merge-and-test | | git |
| 2026-10-10 | d2c0efb3 | perf(glass): optimize FPS sampler with visibility pausing and stable-sample auto-stop to prevent battery drain on mobile | | git |
| 2026-10-10 | 511fa28b | Merge pull request #109 from jntucej/feat/battery-drain-fps-sampler | | git |
| 2026-10-10 | 022b0024 | fix(security): sanitize deployment log path lookup using strict whitelist and resolve prefix check to prevent path traversal | | git |
| 2026-10-10 | 2d557bd1 | Merge branch 'feat/battery-drain-fps-sampler' | | git |
| 2026-10-10 | 32760f4c | fix(students): finalize two-phase delete and audit logging in student route | | git |
| 2026-10-10 | fd68688c | Merge pull request #110 from jntucej/feat/log-path-traversal-fix | | git |
| 2026-10-10 | 08a9cbf1 | fix(security): unify account lockout | | git |
| 2026-10-10 | 95ac11c2 | fix(db): make daily_stats.gate_id nullable and support movement logs with NULL gate_id via unknown sentinel gate fallback | | git |
| 2026-10-10 | 6b2401ef | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 95f95acd | Fix: Idempotent backfill daily stats | | git |
| 2026-10-10 | 13f0719a | fix(docker,dep,api): standardize build, fix critical student route bugs, and harden shell scripts | | git |
| 2026-10-10 | 3643a79f | Merge branch 'fix/remediation-batch-6' | | git |
| 2026-10-10 | 37f8a5ce | Security: Apply migration resilience, secure metrics API | | git |
| 2026-10-10 | 8a9cc2c0 | feat(security+infra): consolidate password/pin patch, student deletion fix, and audit logging cleanup (#113) | | git |
| 2026-10-10 | 4193912d | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 99c7de0c | Merge pull request #115 from jntucej/feat/unified-lockout-and-migration-cleanup | | git |
| 2026-10-10 | 01327535 | fix(migrations): handle tables created in later migrations gracefully inside early RLS setup block to fix check-migrations replay check | | git |
| 2026-10-10 | e647ffab | Merge branch 'feat/unified-lockout-and-migration-cleanup' | | git |
| 2026-10-10 | e0dd0e0d | fix(migrations): add to_regclass checks for tables referenced in 20260916000000_security_rls_and_function_hardening.sql to prevent replay failure on predictions table | | git |
| 2026-10-10 | 484214ef | fix(migrations): guard all DO blocks in 20260916000000_security_rls_and_function_hardening.sql with to_regclass checks for complete scratch replay safety | | git |
| 2026-10-10 | 37237b88 | fix(schema): define predictions in baseline schema, guard migration RLS and pin_login_attempts policy, and update verification scripts | | git |
| 2026-10-10 | 149179cc | chore: checkpoint before merging org/main (scheduling fix + WIP) | | git |
| 2026-10-10 | 55bad1ad | Merge remote-tracking branch 'org/main' into fix-gate-geo | | git |
| 2026-10-10 | b6b7f35f | fix: resolve duplicate User import after org/main merge | | git |
| 2026-10-10 | 17cc9f1c | fix(migrations): remove predictions table from early security_rls_and_function_hardening migration arrays since table is created later in 20261008000001 | | git |
| 2026-10-10 | 87abf203 | chore(ci): update scratch check scripts to use postgres:17 matching docker-compose | | git |
| 2026-10-10 | 4ff478bb | Fix/students visibility fix (#116) | | git |
| 2026-10-10 | 6d30f845 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 1fb85d8d | Fix/navigation and health bugs (#114) | | git |
| 2026-10-10 | 6e5eb71c | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | cc6f1021 | Merge pull request #119 from jntucej/fix/remediation-batch-14 | | git |
| 2026-10-10 | 05813bb1 | fix(student-api): resolve merge conflict | | git |
| 2026-10-10 | ff671e0f | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 8aaa8e33 | fix: resolve health endpoint sanitization conflict (branch version) | | git |
| 2026-10-10 | 7e274f75 | Merge remote-tracking branch 'origin/main' into HEAD | | git |
| 2026-10-10 | 23855aac | Merge remote-tracking branch 'origin/main' into HEAD | | git |
| 2026-10-10 | 7884f2d8 | feat(import): support new student data fields (course, dob, father_name, landline) in bulk import (#120) | | git |
| 2026-10-10 | b053e699 | Feat/bulk import extension v2 (#121) | | git |
| 2026-10-10 | 637a3c1f | Resolve merge conflict in students route | | git |
| 2026-10-10 | ebbf6bde | Cleanup remaining unstaged changes and unify repo state | | git |
| 2026-10-10 | 2159c3c7 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | dd85cf29 | feat(api): increase bulk user import limit to 20000 (#122) | | git |
| 2026-10-10 | fec0ba23 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 323ec7b3 | refactor(security): unify QR/mobile auth and login lockout to use secure Supabase service client | | git |
| 2026-10-10 | 1efd7e9e | Security: Fix department cache v2 + useApi multi-type support | | git |
| 2026-10-10 | 6e2e3977 | fix(migrations): remove unused/stale supabase/migrations directory from migration runner scripts to prevent path collisions and schema drift | | git |
| 2026-10-10 | f4b0c434 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 79ed2805 | feat(import): refactor import to support concurrent processing and larger batches (#124) | | git |
| 2026-10-10 | b1db8cf4 | fix(health): restore allowlist sanitizer on public /api/health (#125) | | git |
| 2026-10-10 | dab42da9 | Merge remote-tracking branch 'org/main' into fix-gate-geo | | git |
| 2026-10-10 | 4917f406 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 51e1a613 | chore(db): create unified reconciliation migration | | git |
| 2026-10-10 | 5efe4f4e | Merge branch 'fix/reconcile-and-recreate' | | git |
| 2026-10-10 | e7a1d42f | feat(db): optimize roster queries with batch chunking and fix data hydration (#126) | | git |
| 2026-10-10 | d8355c9e | Security: Add production guard to seed-data.js | | git |
| 2026-10-10 | 0c24eb86 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | f779a118 | feat(db): simplify sql query builder to resolve syntax errors (#127) | | git |
| 2026-10-10 | e4b897b4 | Fix: AuthContext SSO/MFA hardening and migration cleanup | | git |
| 2026-10-10 | 293f9f05 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 60c695fe | Merge branch 'fix/part-17-issues-381-404' | | git |
| 2026-10-10 | d4644427 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | 5261e4d1 | Security: Harden scan/user functions | | git |
| 2026-10-10 | dc8c2a59 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | de01969e | Merge branch 'fix/reconcile-conflicts-and-rebase' | | git |
| 2026-10-10 | 59560afe | fix(db): ensure daily_stats.gate_id PK remains NOT NULL and no-op 20261011000017 (#129) | | git |
| 2026-10-10 | d0462d8b | feat(import): support new student data fields (course, dob, father_name, landline) in bulk import (#130) | | git |
| 2026-10-10 | 071e4124 | Feat/bulk import schema update (#132) | | git |
| 2026-10-10 | 9299e799 | Fix: Rename conflicting navigation hooks (#483) and refactor useAuth to selector-based subscription (#484) | | git |
| 2026-10-10 | 4201a177 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-10 | b1b763fb | fix(flash): fix success flash timer race condition | | git |
| 2026-10-10 | 973330e2 | Merge pull request #133 from jntucej/fix/success-flash-timer | | git |
| 2026-10-10 | 6979ebae | Feat/bulk import schema final (#134) | | git |
| 2026-10-10 | c794cb62 | Feat/fix audit serialization (#135) | | git |
| 2026-10-10 | 28d91124 | Fix: Part 21 High Priority issues (Auth residual state, Mobile JWT audience binding, Modal accessibility) | | git |
| 2026-10-10 | e6620c42 | Merge pull request #136 from jntucej/fix/part-21-high-priority | | git |
| 2026-10-10 | 6a8bde2a | fix(core): apply stashed fixes for auth, cache, csrf, db queries, and UI components (#137) | | git |
| 2026-10-10 | c14e1d26 | Fix: Audit log performance (Issue #501) (#138) | | git |
| 2026-10-10 | df9a7b60 | feat(audit): add TSV full-text search and expand audit action constraints (#139) | | git |
| 2026-10-10 | a7c71aa9 | Merge branch 'origin_mrh' into feat/migration-replay-hardening | | git |
| 2026-10-10 | ae8b00e3 | Merge branch 'origin_pmc' into feat/predictions-migration-cleanup | | git |
| 2026-10-10 | d2f1d73e | Fix: Add startup jitter to useLiveRefresh and filter dashboard alerts by severity (#140) | | git |
| 2026-10-10 | 186177fd | Fix: Add startup jitter to useLiveRefresh and filter dashboard alerts by severity (#141) | | git |
| 2026-10-10 | d3e646f3 | Fix: Add ephemeral data cleanup job (#513) and de-escalate security mode dynamically (#516) (#142) | | git |
| 2026-10-10 | 50dd7a9b | Fix: Add sustainability unique constraint, session indexes, and audit recursion guard | | git |
| 2026-10-10 | 988b51e4 | Consolidate Part 22 remediation fixes | | git |
| 2026-10-10 | 5912cea4 | Fix: Finalize PostgresQueryBuilder changes | | git |
| 2026-10-10 | aff6d2b1 | docs: add remediation summary for Part 22 | | git |
| 2026-10-10 | f769ddb7 | Merge pull request #143 from jntucej/fix/part-22-consolidation | | git |
| 2026-10-10 | a22710cc | fix(auth): secure PIN change with CSRF and audit handler | | git |
| 2026-10-10 | c10c4460 | fix(health): sanitize response with null-safety guards and include metrics | | git |
| 2026-10-10 | 08764a47 | Fix: JWT key ring rotation, role drift detection, env caching, and mobile route standardization | | git |
| 2026-10-10 | 71dddb80 | Merge pull request #145 from jntucej/fix/auth-and-runtime-hardening | | git |
| 2026-10-10 | 82514ee5 | Fix: Add exponential backoff retry to useApi, 304 handling, analytics confidence threshold, and operator state cleanup | | git |
| 2026-10-10 | 593eb752 | Fix/health dashboard crash (#146) | | git |
| 2026-10-10 | 14a81101 | Merge pull request #147 from jntucej/fix/api-resilience-and-state-reset | | git |
| 2026-10-10 | 2d880a2b | Merge pull request #148 from jntucej/fix/health-dashboard-crash | | git |
| 2026-10-10 | 41fe2d4c | Merge branch 'main' of github.com:jntucej/monitoring into fix-pin-change-security | | git |
| 2026-10-10 | 608a8ca7 | Merge pull request #144 from jntucej/fix-pin-change-security | | git |
| 2026-10-10 | bc93a9ec | fix(db): add BYPASSRLS migration, log errors in findAllPersons, and remove stale supabase banner | | git |
| 2026-10-10 | e62f2d72 | Fix: Worker health check probe, mobile scroll restoration, accessible loading skeletons, and health route allowlist | | git |
| 2026-10-10 | fdc82b33 | Merge pull request #150 from jntucej/fix/student-list-rls-and-logging | | git |
| 2026-10-10 | 6b26f914 | Merge pull request #118 from jntucej/feat/predictions-migration-cleanup | | git |
| 2026-10-10 | 7ea380c4 | Merge pull request #117 from jntucej/feat/migration-replay-hardening | | git |
| 2026-10-10 | abc4998d | Merge branch 'pr-149' into fix/worker-health-scroll-restore-and-loading-states | | git |
| 2026-10-10 | bd1d3d6d | fix(health): type-cast statusCodes indexing to fix Next.js build type error (#151) | | git |
| 2026-10-10 | a788d337 | fix(compose): fix DATABASE_URL interpolation in worker service | | git |
| 2026-10-10 | ac1d4227 | Merge pull request #152 from jntucej/fix/part-25-audit-remediation | | git |
| 2026-10-10 | b13a3906 | checkpoint: save state before mechanical audit | | git |
| 2026-10-10 | b3b8aad4 | fix(operator): resolve 11 wire breaks across operator surface | | git |
| 2026-10-10 | 1c112d40 | fix(operator): strictly type confirmScan async return | | git |
| 2026-10-10 | 47b28bdb | fix: resolve student visibility and audit log serialization errors | | git |
| 2026-10-10 | b4849d83 | Merge pull request #154 from jntucej/fix-pin-change-security | | git |
| 2026-10-10 | cbf4d8ca | fix(deploy): resolve merge conflict in docker-compose.yml | | git |
| 2026-10-10 | 9fb96479 | fix(deploy): resolve conflict and use correct variable defaults | | git |
| 2026-10-10 | 8bb28975 | Merge branch 'main' into fix/students-visibility-and-auth-audit | | git |
| 2026-10-10 | e6d96306 | Merge pull request #153 from jntucej/fix/students-visibility-and-auth-audit | | git |
| 2026-10-10 | a022fd1e | feat: setup principal dashboard and API routes | | git |
| 2026-10-10 | 15b5b3e1 | Merge pull request #155 from jntucej/feature/principal-dashboard | | git |
| 2026-10-10 | b94075c2 | Fix: Auto-deploy deduplication and schema drift fix | | git |
| 2026-10-10 | 18a28dd8 | Merge pull request #156 from jntucej/fix/auto-deploy-dedup-and-schema-fix | | git |
| 2026-10-10 | a17cb488 | Fix: Implement real gate stream SSE endpoint | | git |
| 2026-10-10 | e9ba2713 | Fix: WebSocket to SSE fallback and real gate stream data | | git |
| 2026-10-10 | a5ccd792 | Fix: Faster health dashboard polling when live stream enabled | | git |
| 2026-10-10 | 7c1ca66d | Merge pull request #157 from jntucej/fix/gate-stream-real-data | | git |
| 2026-10-10 | 9975b36b | Merge pull request #158 from jntucej/fix/sse-gate-stream-and-ws-fallback | | git |
| 2026-10-10 | f3de45ed | Fix: Real-time dashboard metrics | | git |
| 2026-10-10 | b4d15ac7 | Fix syntax errors in API routes and student corruption | | git |
| 2026-10-10 | c30ebcbe | Fix: Real-time dashboard metrics and session tracking | | git |
| 2026-10-10 | 21bcd8b3 | Fix: Round avgResponseTime to integer in health.ts | | git |
| 2026-10-10 | 383642d7 | Fix: Syntax errors and deploy health metrics improvements | | git |
| 2026-10-10 | fb675018 | Fix remaining addAudit syntax errors | | git |
| 2026-10-10 | e75766b0 | Fix: Deploy health dashboard with real-time metrics | | git |
| 2026-10-10 | 76920771 | Merge pull request #160 from jntucej/fix/build-errors | | git |
| 2026-10-10 | 5cd07b2c | Fix: Deploy health dashboard with real-time metrics | | git |
| 2026-10-10 | fc438fb9 | Restore proper src/app/api/students/route.ts with DB logic | | git |
| 2026-10-10 | 5bc2670e | fix(UI): restore RLS anon client hint only when ok and empty | | git |
| 2026-10-10 | d24ad2c2 | Fix: Create api_metrics table and deploy health dashboard | | git |
| 2026-10-10 | bcd1d2a7 | fix(audit): uncomment audit log for bulk user import | | git |
| 2026-10-10 | 13408cef | Merge pull request #161 from jntucej/fix/restore-students-api-and-ui | | git |
| 2026-10-10 | 5bf3474c | refactor(api): extract batch 2 GET routes into server/ layer and migrate detectAnomalies | | git |
| 2026-10-10 | b07bc914 | resolve conflict: keep students/route.ts from main | | git |
| 2026-10-10 | a273fd91 | chore: implement L1 security hardening (gate_app role) and I1-I3 fix (anomaly detection refactor) (#162) | | git |
| 2026-10-10 | c9ea12b4 | Merge org/main into fix/health-dashboard-realtime and resolve conflicts | | git |
| 2026-10-10 | 64b8b242 | chore: resolve merge conflict in package.json | | git |
| 2026-10-10 | 9ee7b5cd | feat(refactor): complete Phase 2 service layering, audit remediations, and 20-role routing policy | | git |
| 2026-10-10 | 246683a6 | Merge pull request #163 from jntucej/feat/phase2-refactor-and-role-wiring | | git |
| 2026-10-10 | 1df024c8 | Merge branch 'main' into fix/health-dashboard-realtime | | git |
| 2026-10-10 | 9adc539a | Merge pull request #159 from jntucej/fix/health-dashboard-realtime | | git |
| 2026-10-10 | 74dccced | feat(server): add AppError helper class | | git |
| 2026-10-10 | 865d9037 | Merge pull request #164 from jntucej/fix/security-and-hardening-batch-3 | | git |
| 2026-10-10 | cf79b438 | fix(health): sanitize redis component error message in health route | | git |
| 2026-10-10 | 3318ffdd | Merge pull request #165 from jntucej/fix/health-endpoint-redaction | | git |
| 2026-10-10 | 5ebc232a | chore: implement AC1 (soft delete) and AF1 (audit log composite indexes) | | git |
| 2026-10-10 | ddd1148b | feat(analytics): close Batch 2 by refactoring anomaly classification and repository layer | | git |
| 2026-10-10 | 290f77dc | Merge pull request #167 from jntucej/feat/close-batch-2-anomaly-refactor | | git |
| 2026-10-10 | 1edcae73 | fix(sysadmin): allow creating staff without metadata or employee ID | | git |
| 2026-10-10 | a3af62f9 | Merge pull request #168 from jntucej/fix/staff-metadata-and-optional-employee-id | | git |
| 2026-10-10 | 225d1d79 | Fix: Robust Body Caching (#169) | | git |
| 2026-10-10 | c0b9f7bb | chore: commit pending configuration, migration, and hardening files (#170) | | git |
| 2026-10-11 | 0a2589fa | fix(types): fix scan geo variable, audit action types, db client export, and body helper | | git |
| 2026-10-11 | b2d13d42 | fix(types): fix scan geo variable, audit action types, db client export, and body helper (#171) | | git |
| 2026-10-11 | 7ccb4398 | Merge pull request #172 from jntucej/fix/remediation-audit-fixes-p0-p1 | | git |
| 2026-10-11 | de9cc2b9 | feat(db): multi-role junction + generalized enrollment codes | | git |
| 2026-10-11 | 747edaf0 | fix(auth): role-array authorization + login payloads | | git |
| 2026-10-11 | 7aebfe1e | fix(mobile): retarget enrollment codes to new table + purpose filter | | git |
| 2026-10-11 | c73863f7 | fix: make auth identity provisioning non-fatal and ensure safe userId generation | | git |
| 2026-10-11 | 30f16e48 | Merge org/main into main | | git |
| 2026-10-11 | 58857530 | chore: untrack .last_notified_hash (deploy-state file breaks auto-check dirty-tree gate) | | git |
| 2026-10-11 | 2b9d1176 | Merge pull request #174 from jntucej/fix/identity-provisioning-non-fatal | | git |
| 2026-10-11 | e3005328 | fix: resolve Next.js build and Turbopack warnings | | git |
| 2026-10-11 | a007161b | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-11 | c483f941 | fix(#525): ensure durable, synchronous audit logging for gate scans | | git |
| 2026-10-11 | 6c5d5773 | fix(#525): ensure durable, synchronous audit logging for gate scans (#175) | | git |
| 2026-10-11 | ed6ca086 | fix: import randomUUID to fix type error after merge | | git |
| 2026-10-11 | ddf270ec | Merge pull request #176 from jntucej/fix/untrack-deploy-state-file | | git |
| 2026-10-11 | a958f956 | chore: enable read-only mounts, tmpfs caching, and telemetry disable for web service | | git |
| 2026-10-11 | 8d37e6dc | fix(deploy & import): fix 03-deploy.sh dockerfile copying and generate unique password/pin salts per row in bulk import | | git |
| 2026-10-11 | 782fc21d | Merge pull request #178 from jntucej/fix/deploy-script-and-bulk-import | | git |
| 2026-10-11 | 9cbfc02f | fix(security): resolve issues 251, 253, 254 | | git |
| 2026-10-11 | 19ee3cc4 | fix(security): resolve issues 251, 253, 254 | | git |
| 2026-10-11 | ea3db43f | fix: resolve migration merge conflict | | git |
| 2026-10-11 | 66e5c820 | fix(docker): correct invalid environment interpolation syntax for DATABASE_URL in docker-compose.yml | | git |
| 2026-10-11 | d3a2aad4 | Merge pull request #180 from jntucej/fix/docker-compose-env-interpolation | | git |
| 2026-10-11 | 0393fa9f | fix(security): resolve issues 251, 253, 254 | | git |
| 2026-10-11 | 768ef5a5 | Merge pull request #181 from jntucej/fix/security-issues-251-253-254 | | git |
| 2026-10-11 | 8cb4e2a3 | fix(security): resolve issues 251, 253, 254 | | git |
| 2026-10-11 | 422f7379 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-11 | e592e0a4 | fix: provide fallback passwords in docker-compose.yml for CI resilience | | git |
| 2026-10-11 | 9312d27f | fix(sync-bridge): prevent silent fallback to fake device logs in production when TCP terminal is unreachable | | git |
| 2026-10-11 | b12d51e8 | Merge pull request #183 from jntucej/fix/sync-bridge-and-device-fallback | | git |
| 2026-10-11 | c9b4d977 | fix(merge): resolve garbled SQL migrations and fix lint errors | | git |
| 2026-10-11 | c64f6477 | fix(users): add migration for SET NULL on user foreign keys and implement intelligent soft-delete fallback when user history exists | | git |
| 2026-10-11 | fbc7e3ba | Merge pull request #184 from jntucej/fix/staff-delete-fk-and-soft-delete | | git |
| 2026-10-11 | 523d5059 | chore: optimize layout metadata caching, remove server theme cookie read to allow static rendering, and add rate-limit bypass for health checks | | git |
| 2026-10-11 | 35cf8bf0 | Merge branch 'main' into fix/health-dashboard-realtime | | git |
| 2026-10-11 | fad8cf7d | fix(migrations): resolve duplicate migration prefixes | | git |
| 2026-10-11 | c2f2e579 | Merge pull request #173 from jntucej/fix/health-dashboard-realtime | | git |
| 2026-10-11 | 7e559270 | Merge pull request #185 from jntucej/fix/middleware-and-layout-optimization | | git |
| 2026-10-11 | 93d0f0fe | fix(security): restrict account flagging/suspension in /api/users/[id] to admin, sysadmin, and warden roles | | git |
| 2026-10-11 | 09edc7b9 | Merge pull request #186 from jntucej/fix/operator-flag-privilege-escalation | | git |
| 2026-10-11 | 70731a2d | fix: implement Round 7 critical fixes (guardian pass RLS, dstats policy, logout CSRF, bot command sanitization) | | git |
| 2026-10-11 | 94293dac | Merge pull request #187 from jntucej/chore/final-repo-sync | | git |
| 2026-10-11 | bb731b14 | fix(security, worker): resolve critical Round 5 issues (notification worker, pin-login import, visitor analytics) | | git |
| 2026-10-11 | 22ba99b1 | fix(audit): resolve Round 3 audit issues including operator flag privilege check | | git |
| 2026-10-11 | e0444841 | Merge pull request #188 from jntucej/fix/round-3-audit-fixes | | git |
| 2026-10-11 | d57d37d2 | fix: enforce liveness score in face verification and force standalone build output | | git |
| 2026-10-11 | 739dadd2 | chore: resolve merge conflict and commit pending round 5 fixes (#189) | | git |
| 2026-10-11 | ca378cb1 | fix(auth): clean up duplicate isMfaRequiredForAdmin export in authContext.ts | | git |
| 2026-10-11 | 8048a889 | Merge pull request #190 from jntucej/fix/auth-context-mfa-alias | | git |
| 2026-10-11 | 7ef7a991 | fix(#433,#434,#435): docker-compose and build optimizations | | git |
| 2026-10-11 | 466b9d4b | feat: wire new roles navigation and SysAdmin pages | | git |
| 2026-10-11 | 1450145f | Merge remote-tracking branch 'org/main' | | git |
| 2026-10-11 | 1e57fb2b | Merge pull request #191 from jntucej/chore/sync-to-main | | git |
| 2026-10-11 | 44e0faac | fix(api): align permission endpoints with permission_requests DB schema | | git |
| 2026-10-11 | a75e27cd | fix: add Suspense boundary for ClientProviders | | git |
| 2026-10-11 | 2a117a92 | fix(ops): add crash recovery and auto-backup infrastructure | | git |
| 2026-10-11 | 698e1346 | Merge pull request #192 from jntucej/fix/round-6-batch-final | | git |
| 2026-10-11 | 1a387f93 | Merge pull request #194 from jntucej/fix/auto-backup-recovery-20261011 | | git |
| 2026-10-11 | 76d357d4 | fix: remove hardcoded fallback data from dashboards | | git |
| 2026-10-11 | a7254f86 | feat: add sysadmin backup page with disk monitoring and CSV export | | git |
| 2026-10-11 | 06c06e19 | fix: correct TypeScript types in export API | | git |
| 2026-10-11 | bc46845e | feat: add backup stats API endpoint | | git |
| 2026-10-11 | b1acb396 | feat: add disk status API with alert generation | | git |
| 2026-10-11 | 2b289568 | fix: remove trailing ) from cleaned columns in query builder | | git |
| 2026-10-11 | 16065b2d | fix: resolve query builder issues and fix user creation | | git |
| 2026-10-11 | 3d9ae11d | feat: Harbor v2 voice and Telugu/English multilingual RAG bot upgrade | | git |
| 2026-10-11 | d1a0c288 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-11 | 1453b224 | feat: Harbor v3 fully responsive, reactive & voice-ready frontend rewrite | | git |
| 2026-10-11 | 332b6e68 | feat: Harbor v2 voice and Telugu/English multilingual RAG bot upgrade | | git |
| 2026-10-11 | af8a75b1 | feat: Harbor v3 fully responsive, reactive & voice-ready frontend rewrite | | git |
| 2026-10-11 | 994dd8b2 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-11 | 9ca7dddb | Merge pull request #196 from jntucej/fix/auto-backup-recovery-20261011 | | git |
| 2026-10-11 | 2851c149 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-11 | d80f53cf | fix: rename duplicate migrations and patch auth export | | git |
| 2026-10-11 | 644ce118 | Merge remote-tracking branch 'org/main' | | git |
| 2026-10-11 | 87579420 | fix: resolve migration conflicts and authContext | | git |
| 2026-10-11 | 33fcafce | security: add single-use nonce replay protection for QR tokens (Issue 51) and fix admin export route syntax | | git |
| 2026-10-11 | 084ad1fd | fix: add alert deduplication to prevent notification flooding (Issue 216) | | git |
| 2026-10-11 | 30e30803 | fix: resolve LoginForm mfaChallenge type-check error and verify build | | git |
| 2026-10-11 | 224405e1 | Merge remote-tracking branch 'origin/feature/harbor-v3-frontend-rewrite' into resolve-pr-conflicts | | git |
| 2026-10-11 | 2dd518b5 | chore: add v4 RAG migrations and security checklist | | git |
| 2026-10-11 | d7a84088 | fix: add idle_in_transaction_session_timeout to postgres pool configuration | | git |
| 2026-10-11 | 2dc1c269 | feat: add scan_nonces migration for QR replay protection | | git |
| 2026-10-11 | f5561d17 | Merge pull request #201 from jntucej/fix/comprehensive-remediations-batch-5 | | git |
| 2026-10-11 | 11b6927f | fix: harden auth store input, toast IDs, and scan race conditions (Issue 303-309) | | git |
| 2026-10-11 | 1983d58d | feat(permissions): complete permission engine, signatures, biometric checks, and routes | | git |
| 2026-10-11 | 9a25ba99 | Merge remote-tracking branch 'org/main' | | git |
| 2026-10-11 | 9c8fcd74 | Fix scanner: remove invalid SELECT with embedded relations in INSERT query | | git |
| 2026-10-11 | bd0ee989 | fix(qr-token): handle offline db connection and properly check rowCount for replay nonces | | git |
| 2026-10-11 | 787d36d3 | Merge pull request #202 from jntucej/fix/auto-backup-recovery-20261011 | | git |
| 2026-10-11 | 5d603391 | Resolve merge conflicts and pull latest changes | | git |
| 2026-10-11 | 246e8a35 | fix: resolve all remaining merge conflicts, services, and build errors | | git |
| 2026-10-11 | c7cd0a97 | Merge remote-tracking branch 'origin/fix/comprehensive-remediations-batch-5' | | git |
| 2026-10-11 | fd94b93e | Merge remote-tracking branch 'origin/fix/gate-scan-audit' | | git |
| 2026-10-11 | ddfb694f | Merge remote-tracking branch 'origin/fix/gate-verification-hardening' | | git |
| 2026-10-11 | e32ccaf0 | Merge remote-tracking branch 'origin/fix/round-6-critical' | | git |
| 2026-10-11 | f55c79e8 | fix: Harbor bot accessible + sessions API fixed | | git |
| 2026-10-11 | 4a867ac8 | fix: resolve all remaining merge conflicts, services, type errors and verify build on main | | git |
| 2026-10-11 | 03425630 | Merge pull request #204 from jntucej/feature/final-merge-resolution | | git |
| 2026-10-11 | 3760f255 | fix: ensure qr-token nonce validation type cleanliness | | git |
| 2026-10-11 | 9849a903 | Merge chore/final-repo-integration into main: resolve all conflicts and sync codebase | | git |
| 2026-10-11 | 54f315a5 | Merge remote-tracking branch 'origin/fix/scanner-and-bot-fix' | | git |
| 2026-10-11 | 72e6b8a4 | Merge branch 'feature/permission-workflow' into main | | git |
| 2026-10-11 | 31f9b50a | chore(migrations): deduplicate 20261025000000 prefix and consolidate scan_nonces RLS | | git |
| 2026-10-11 | ac443d5b | Merge pull request #206 from jntucej/fix/reconcile-all-closed-conflicts | | git |
| 2026-10-11 | 4b89bf78 | fix(migrations): dynamic current_database() in create_app_role migration | | git |
| 2026-10-11 | fdd59d58 | fix(migrations): repair corrupted enrollment_codes and audit_logs migrations | | git |
| 2026-10-11 | c00e7885 | Merge org/main into main: resolve qr-token nonce and client imports | | git |
| 2026-10-11 | 3b7289f7 | fix(migrations): drop constraint employee_details_employee_id_key before unique index | | git |
| 2026-10-11 | a19928fc | fix(migrations): fix rls policies, add base kb tables, and ensure idempotent replay | | git |
| 2026-10-11 | b08e83b2 | fix(migrations): fix t.level column reference in kb_role_priority migration | | git |
| 2026-10-11 | 1b065da5 | fix(migrations): dynamic current_database() in create_app_role migration | | git |
| 2026-10-11 | 45b45ec5 | fix(migrations): repair corrupted enrollment_codes and audit_logs migrations | | git |
| 2026-10-11 | 51816e15 | fix(migrations): drop constraint employee_details_employee_id_key before unique index | | git |
| 2026-10-11 | 9c2fb4c3 | fix(migrations): fix rls policies, add base kb tables, and ensure idempotent replay | | git |
| 2026-10-11 | 6a761b57 | fix(migrations): fix t.level column reference in kb_role_priority migration | | git |
| 2026-10-11 | 023d9c85 | Merge pull request #207 from jntucej/fix/reconcile-all-closed-conflicts | | git |
| 2026-10-11 | fbacffad | Merge pull request #208 from jntucej/feat/sync-and-finalize-fixes | | git |
| 2026-10-11 | 2fd772c7 | Merge branch 'main' of https://github.com/jntucej/monitoring # Please enter a commit message to explain why this merge is necessary, # especially if it merges an updated upstream into a topic branch. # # Lines starting with '#' will be ignored, and an empty message aborts # the commit. | | git |
| 2026-10-11 | 2c24fd8e | fix: resolve OperatorStore type error and verify all unit tests | | git |
| 2026-10-11 | a1e028fe | fix: reconcile PR #206 and operatorStore types | | git |
| 2026-10-11 | 057bddad | Merge pull request #209 from jntucej/feature/pr-206-final-reconciliation | | git |
| 2026-10-11 | b5472637 | fix: complete security hardening, permission state machine, types, and watchdog fixes | | git |
| 2026-10-11 | 899b1905 | Merge pull request #210 from jntucej/fix/gate-monitor-hardening-and-reconcile | | git |
| 2026-10-11 | 10f0b8c8 | Merge remote-tracking branch 'org/main' # Please enter a commit message to explain why this merge is necessary, # especially if it merges an updated upstream into a topic branch. # # Lines starting with '#' will be ignored, and an empty message aborts # the commit. | | git |
| 2026-10-11 | 55106c35 | fix: resolve ExportFilters typing and robust login lockout queries | | git |
| 2026-10-11 | 21c65e58 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-11 | d6491543 | fix: harden credentials, prevent CSV injection, fix lateral entry years and auth controls | | git |
| 2026-10-11 | fc032925 | Merge pull request #213 from jntucej/fix/harden-credentials-csv-and-auth | | git |
| 2026-10-11 | 59946a93 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-11 | 9a7b8fbb | fix: incorporate Part 12 hardening patches for RLS, idempotency, export credentials, and backup verification | | git |
| 2026-10-11 | f0020717 | Merge pull request #214 from jntucej/feature/part12-hardening-and-reconciliation | | git |
| 2026-10-11 | 3cd13aa7 | fix: add profile redirects in next.config.mjs to resolve 404s across all roles | | git |
| 2026-10-11 | bc2d1c64 | Merge pull request #215 from jntucej/fix/profile-redirects-all-roles | | git |
| 2026-10-11 | 357b00f4 | fix: admin export route - bind schema param instead of hardcoding | | git |
| 2026-10-11 | 99452fb3 | fix: remove Exit to Portal Login link from sysadmin layout | | git |
| 2026-10-11 | ad8bce81 | fix: clean up login page subtitle text | | git |
| 2026-10-11 | b2c84604 | fix: remove Study Portal link from unified login page | | git |
| 2026-10-11 | 80a2decb | fix: calibrate eslint flat config rules and remove manual policy drop hack in check-schema-drift | | git |
| 2026-10-11 | 60a60894 | Merge pull request #218 from jntucej/fix/remove-study-portal-link | | git |
| 2026-10-11 | 89307f88 | Merge pull request #219 from jntucej/fix/lint-and-schema-drift-hardening | | git |
| 2026-10-11 | bff2295d | Merge pull request #216 from jntucej/fix/admin-export-param | | git |
| 2026-10-11 | 265c9790 | fix(migrations): ensure idempotent rls policies and pg_advisory_lock in migrate runner | | git |
| 2026-10-11 | b84e52f7 | Merge pull request #220 from jntucej/fix/migration-replay-idempotency | | git |
| 2026-10-11 | a531f981 | feat: direct-to-developer contact channel for all roles | | git |
| 2026-10-11 | b569717a | fix(migrations): double-guard details_text_tsv column with IF NOT EXISTS | | git |
| 2026-10-11 | d5176955 | fix(migrations): fix schema_migrations null constraint and user_id foreign key in dev_contact migration | | git |
| 2026-10-11 | 523fe71e | fix(migrations): remove redundant schema_migrations insert from dev_contact migration | | git |
| 2026-10-11 | 6e8ca8ec | Merge pull request #223 from jntucej/fix/dev-contact-migration-replay | | git |
| 2026-10-11 | 1bd9b4e2 | merge main into fix/audit-tsv-idempotency | | git |
| 2026-10-11 | 2c497c6c | Merge pull request #222 from jntucej/fix/audit-tsv-idempotency | | git |
| 2026-10-11 | bd3841f2 | feat(operator): separate QR/Barcode tabs in camera scanner; gate device fallback to hardware routes | | git |
| 2026-10-11 | 00c0df39 | Merge remote-tracking branch 'github/main' | | git |
| 2026-10-11 | 0c1566b6 | test: add dedicated test assertion for alert deduplication (Issue #216) | | git |
| 2026-10-11 | dc672a1a | Merge pull request #225 from jntucej/feat/operator-scanner-tabs | | git |
| 2026-10-11 | 71fd87d7 | Merge pull request #224 from jntucej/fix/issue-216-alert-deduplication | | git |
| 2026-10-11 | c076e14c | test: add QR token single-use nonce replay protection test (Issue #51) | | git |
| 2026-10-11 | fcd61885 | feat: complete permission workflow, Next.js build hardening, and proxy configuration | | git |
| 2026-10-11 | 8d3cb0ca | Merge remote-tracking branch 'org/main' | | git |
| 2026-10-11 | b10ae764 | Merge pull request #226 from jntucej/fix/issue-51-qr-nonce-replay-test | | git |
| 2026-10-11 | 0224b4f0 | fix(profile): drop non-existent account_status column from /api/profile SELECT (broke profile load for all roles) | | git |
| 2026-10-11 | 083d17fd | Merge pull request #226 from jntucej/fix/issue-51-qr-nonce-replay-test | | git |
| 2026-10-11 | 6d45d73f | Merge pull request #227 from jntucej/fix/profile-api-404 | | git |
| 2026-10-11 | cd30e5f2 | fix(profile): fetch student/employee details in separate queries; the shared builder lacks embedded-resource support. Also adds discoverable user menu (profile/security/sign-out) in the header. | | git |
| 2026-10-11 | 78104e1d | fix(query-builder): actually append embedded-relation subqueries to SELECT | | git |
| 2026-10-11 | 0cd4ceb4 | feat: organize dashboards with reusable DataTable component and refactor attendance/alerts pages | | git |
| 2026-10-11 | 6456fca9 | Merge pull request #228 from jntucej/fix/profile-api-404 | | git |
| 2026-10-11 | 90dc79e3 | Merge pull request #229 from jntucej/fix/organize-dashboards | | git |
| 2026-10-11 | 84de08b9 | Merge pull request #230 from jntucej/fix/sync-and-push-fix | | git |
| 2026-10-11 | 08decbb9 | Revert "Fix/sync and push fix" | | git |
| 2026-10-11 | ea29156b | Merge pull request #231 from jntucej/revert-230-fix/sync-and-push-fix | | git |
| 2026-10-11 | a7ffcf29 | fix: resolve type errors and missing repositories for batch 5 remediations | | git |
| 2026-10-11 | fcff8003 | fix: stage all remaining changes before rebase | | git |
| 2026-10-11 | 56b05215 | fix(sysadmin/students): cap 'Recently Added' panel to 4 members (was flooding with 5) | | git |
| 2026-10-11 | f3827d36 | Merge pull request #233 from jntucej/fix/recent-panel-cap | | git |
| 2026-10-11 | 9cb73b77 | fix(login): admin role lands on /admin dashboard instead of /sysadmin | | git |
| 2026-10-11 | 2cab0d8d | Merge pull request #234 from jntucej/fix/admin-landing | | git |
| 2026-10-11 | 49a1205b | fix: resolve TypeScript errors in HOD dashboard and ConditionalAlert | | git |
| 2026-10-11 | 71013f81 | Merge pull request #235 from jntucej/fix/hod-dashboard-types | | git |
| 2026-10-11 | 819582b7 | Merge fix/batch5-remediations-complete: comprehensive batch 5 remediations (type safety, migrations, missing repositories) | | git |
| 2026-10-11 | 384884c0 | fix: apply batch 5 remediations from PR #232 | | git |
| 2026-10-11 | 14c9bd9d | fix: remove 'General' default group_label fallback in navigation config | | git |
| 2026-10-11 | 5724f73b | Merge remote-tracking branch 'origin/main' | | git |
| 2026-10-11 | 68dfc4dd | fix: count only executable ADD/DROP CONSTRAINT for audit_logs_action_known guard | | git |
| 2026-10-11 | 0c40428d | fix(guardian): guardian role now loads its dashboard + can view/request children's passes | | git |
| 2026-10-11 | 426f14e4 | Merge pull request #239 from jntucej/fix/guardian-dashboard | | git |
| 2026-10-11 | b33e406e | fix: convert 6 migrations to no-ops for audit_logs_action_known constraint | | git |
| 2026-10-11 | 81b27cd4 | fix: make 20261011000007_unify_login_lockout.sql a no-op placeholder | | git |
| 2026-10-11 | 20397150 | Merge pull request #238 from jntucej/fix/migration-replay-guard | | git |
| 2026-10-11 | 40ac4f0d | fix(bulk-import): add missing dob / course / father_name / landline_number columns | | git |
| 2026-10-11 | c71771ec | merge origin/main into pul (working) | | git |
| 2026-10-11 | b0dbd3f7 | fix: dedupe migration prefixes, single audit constraint owner, fix PermissionRequestForm | | git |
| 2026-10-11 | a4b51085 | fix(migration): schema_migrations self-record adapts to 2-col and 4-col table shapes | | git |
| 2026-10-11 | 6ec4fccf | Merge pull request #240 from jntucej/fix/bulk-import-dob-columns | | git |
| 2026-10-11 | ee0ddd0a | fix: use real config_roles/custom_reasons column names in reconciliation seed | | git |
| 2026-10-11 | 292a8b66 | feat: cookie-cutter dashboard system + 4 new compliant dashboards | | git |
| 2026-10-11 | 7953fd6a | Merge pull request #242 from jntucej/feat/cookie-cutter-dashboards | | git |
| 2026-10-11 | 420c3076 | Fix migration replay check to tolerate self-recording migration inserts and avoid duplicate schema_migrations entries. | | git |
| 2026-10-11 | 537d3119 | Fix migration replay script SQL escaping for PostgreSQL DO $$ blocks | | git |
| 2026-10-11 | 543a8740 | Merge pull request #241 from jntucej/pul | | git |
| 2026-10-11 | 253b563c | fix(bulk-import): employee_details staff_category CHECK + audit BULK_USER_IMPORT | | git |
| 2026-10-11 | d3784b8c | Merge pull request #243 from jntucej/fix/bulk-import-dob-columns | | git |
| 2026-10-11 | 048fccd5 | feat: student dashboard widgets, role gates, dashboard cookie cutter, and remediation fixes | | git |
| 2026-10-11 | e874d6a1 | Merge pull request #244 from jntucej/fix/third-pass-audit-issues | | git |
| 2026-10-11 | 2a5d1d65 | fix: move metadata to server layout, fix admin page client component issue | | git |
| 2026-10-11 | bf3e1867 | Merge pull request #245 from jntucej/fix/admin-metadata | | git |
| 2026-10-11 | 602c4b5b | feat(bulk-import): roll-number-driven import — H.T NO. is the source of truth | | git |
| 2026-10-11 | 890f1958 | Merge pull request #246 from jntucej/feat/roll-driven-bulk-import | | git |
| 2026-10-11 | f8a9a5c6 | fix(bulk-import): batch label = admission academic year (24JJ -> 2024-25) | | git |
| 2026-10-11 | 084a00bd | fix: responsive Grid Map dimensions for Supervisor dashboard mobile view, and other student/admin component fixes | | git |
| 2026-10-11 | 12ed92c3 | feat(sysadmin/students): department-aware filters + roster infographics | | git |
| 2026-10-11 | 6608155d | Merge pull request #248 from jntucej/feat/sysadmin-student-filters | | git |
| 2026-10-11 | 0b49ba2d | feat(bulk-import): B-Tech/M-Tech course awareness — M.Tech year capped at 2 | | git |
| 2026-10-11 | ac59a806 | Merge pull request #249 from jntucej/feat/btech-mtech-course | | git |
| 2026-10-11 | 83d48954 | Merge pull request #247 from jntucej/fix/responsive-grid-mobile | | git |
| 2026-10-11 | 8159009b | feat(dashboards): developer-message channel on every role dashboard | | git |
| 2026-10-11 | 4a2773bb | Merge pull request #250 from jntucej/feat/dev-contact-all-dashboards | | git |
| 2026-10-11 | d0a67edf | feat(sysadmin/staff): role-hierarchy infographics + department filter | | git |
| 2026-10-11 | 9db47dc1 | Merge pull request #251 from jntucej/feat/staff-infographics | | git |
| 2026-10-11 | 88d04fcb | fix: enrollment constraint + pin_login_attempts + worker/warden dashboards | | git |
| 2026-10-11 | 29478933 | Merge pull request #252 from jntucej/fix/enrollment-constraint-and-worker-warden | | git |
| 2026-10-12 | b5ab9e36 | feat(students): course filter + B.Tech/M.Tech infographic card | | git |
| 2026-10-12 | 8fb5f49c | Merge pull request #253 from jntucej/feat/students-course-infographic | | git |
| 2026-10-12 | d07637aa | fix: add course field to Person type | | git |
| 2026-10-12 | 9d00fb48 | fix: add course field to Person type (#254) | | git |
| 2026-10-12 | 611b4869 | Apply unpushed changes from pul branch | | git |
| 2026-10-12 | f171ce56 | Add UI refactor cookie cutter for mobile-first responsiveness and hardcoded value removal | | git |
| 2026-10-12 | 31b65d47 | Fix false-positive audit_logs_action_known ownership detection in migration replay check | | git |
| 2026-10-12 | b33e50a7 | Add BULK_USER_IMPORT to canonical audit action allowlist | | git |
| 2026-10-12 | 8bdb3394 | Merge upstream/main into merge-to-upstream-main for PR | | git |
| 2026-10-12 | 0e3d2d7a | Merge pull request #255 from jntucej/fix/audit-migration-ownership | | git |
| 2026-10-12 | 22cadeb7 | Merge pul changes into PR branch | | git |
| 2026-10-12 | 0224618d | fix(students): cohort table with reg/lateral live-year split + admin role fix | | git |
| 2026-10-12 | fb1a57f0 | Merge pull request #256 from jntucej/fix/students-cohort-table-and-admin-role | | git |
| 2026-10-12 | 342f50c0 |  scripts/dash.mjs: v3 (final version before v5) | | git |
| 2026-10-12 | 1537b621 | fix(ui): branch code MECH + FloatingOrbs responsive + admin students filter | | git |
| 2026-10-12 | ce0d5dc9 | Merge pull request #258 from jntucej/fix/branch-code-mech-and-responsive | | git |
| 2026-10-12 | 613e4429 | Fix duplicate users_role_check migration by dropping existing constraint before re-adding it | | git |
| 2026-10-12 | d54317d4 | Merge pull request #257 from jntucej/merge-to-upstream-main | | git |
| 2026-10-12 | 423f0913 |  Update README.md with AI Scheduler Dashboard cookiecutter guide | | git |
| 2026-10-12 | 3a58bec0 |  scripts/dash.mjs: v3 (final version before v5) and useDashboardData.ts | | git |
| 2026-10-12 | 1ed3b202 |  fix: convert error/loading not-found templates to React/jsx from template strings | | git |
| 2026-10-12 | e9db3dfc |  chore: remove unused template function exports and fix import errors | | git |
| 2026-10-12 | 600ad25a | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-12 | 4d2d0356 | feat: add scaffold-panel.mjs cookie cutter for advanced resource panels | | git |
| 2026-10-12 | fb40cb9f | Merge pull request #259 from jntucej/feat/scaffold-panel-cookie-cutter | | git |
| 2026-10-12 | 8eccb4c5 | fix: admin/operator batch + responsive fixes (#260) | | git |
| 2026-10-12 | 32a8f17b | feat: operator scanner per-gate cache + success flash + fast start; Developer contact on every role (#261) | | git |
| 2026-10-12 | 6589b577 | feat: sysadmin per-row password reset + auto-branch on student create (drop hosteller fields) (#262) | | git |
| 2026-10-12 | fbcb7f8d | feat: add AI Scheduler Dashboard cookie cutter kit with primitives, charts, and generator tools | | git |
| 2026-10-12 | c71d5692 | feat: add AI Scheduler Dashboard cookie cutter kit with primitives, charts, and generator tools | | git |
| 2026-10-12 | 9653bc5e | Merge pull request #263 from jntucej/feat/advanced-analytics-cookie-cutter | | git |
| 2026-10-12 | 91ba879c | feat: Access Keys page + session invalidation on password change + docs + hosteller field removal (#264) | | git |
| 2026-10-12 | f0ee9d05 | feat: warden dashboard rebuild + warden/supervisor API access + pending passes approve/reject (#265) | | git |
| 2026-10-12 | 7b794be2 | fix: remove duplicate warden route — keep full dashboard at /warden, drop stale (approver)/warden (#266) | | git |
| 2026-10-12 | 7d202331 | feat: role hierarchy tree, ucej unique-ids, parent management, all-role dashboards, warden/staff/faculty/hod upgrades | | git |
| 2026-10-12 | 24c0cb1f | feat: dashboards + parent mgmt + role tree + ucej IDs (#268) | | git |
| 2026-10-12 | 38960e27 | fix: resolve merge conflicts (students route + pass action import) (#269) | | git |
| 2026-10-12 | 3e29069f | feat: warden command-center dashboard (pending passes approve/reject, hostel occupancy, alerts, KPIs) (#270) | | git |
| 2026-10-12 | 8d9694a2 | feat: HOD branch-scoping + sysadmin branch assignment + dashboard audit fixes (#271) | | git |
| 2026-10-12 | ebb21a9f | fix: HOD branch guard no-op on unassigned requester; student stats fallback guards (#272) | | git |
| 2026-10-12 | b1f32b6a | fix: dashboard audit — operator DevContactStrip, supervisor mobile+phone, parent error states, sysadmin telemetry error (#273) | | git |
| 2026-10-12 | 4ce038e7 | audit: add ADMIN_EXPORT action to canonical constraint (#274) | | git |
| 2026-10-12 | fef42c5a | feat(mess): food preference system — full 4-phase implementation (#275) | | git |
| 2026-10-12 | 811b9336 | feat: admin mess nav, bulk-import student_type, graduation helpers (#276) | | git |
| 2026-10-12 | ffcdb80a | feat(alumni): graduated student management + bulk-graduate + student_type import (#277) | | git |
| 2026-10-12 | 7751b986 | fix(mess): bulk no-show flag endpoint for incharge dashboard (#278) | | git |
| 2026-10-12 | c3826124 | feat(roles): interactive role-hierarchy mind-map dashboards + alumni/import fixes (#279) | | git |
| 2026-10-12 | cf856a8f | feat(rag): wire Harbor bot LLM + embeddings through RAG env vars with omniroute fallbacks | | git |
| 2026-10-12 | 12bf87cb | feat(rag): wire Harbor bot LLM + embeddings through RAG env vars with omniroute fallbacks (#280) | | git |
| 2026-10-12 | 1f5f25db | fix(operator): rAF cleanup leaks, race guards, scan payload normalization | | git |
| 2026-10-12 | d517ea89 | fix(operator): rAF cleanup leaks, race guards, scan payload normalization (#281) | | git |
| 2026-10-12 | 9a666ebc | feat: role dashboards, kiosk default operator, student error fixes, mess_incharge role (#282) | | git |
| 2026-10-12 | 9be34ab6 | chore: add mess_incharge account finalize script (ops tooling, excluded from tsc) (#283) | | git |
| 2026-10-12 | 75f46da0 | fix: remove duplicate top-level /hostel/permissions route (collides with (approver)/hostel) | | git |
| 2026-10-12 | 003c2524 | fix: remove duplicate top-level /hostel/permissions route (collides with (approver)/hostel) (#284) | | git |
| 2026-10-12 | 2af74e4b | docs: add README_CREDENTIALS with all 13 role credentials + main README link (#285) | | git |
| 2026-10-12 | 260ecce4 | fix: student dashboard tables + login_attempts UNIQUE + audit action allowlist (#286) | | git |
| 2026-10-12 | 6f8568ab | feat: scaffold cookie-cutter for audit-compliant code generation | | git |
| 2026-10-12 | 91de27e5 | feat: add dashboard compliance doctor for audit, fix, report on dashboards | | git |
| 2026-10-12 | 743a4780 | fix: role logins, mess/default empty-state, help center, alert role-filtering, supervisor gate desk (#288) | | git |
| 2026-10-12 | 13614c1f | Delete jira directory | | git |
| 2026-10-12 | 3b44d5d4 | Merge pull request #289 from jntucej/Akarshjadi-patch-1 | | git |
| 2026-10-12 | ac4d5b75 | Update README.md | | git |
| 2026-10-12 | 608d2f77 | Merge pull request #290 from jntucej/Akarshjadi-patch-2 | | git |
| 2026-10-12 | 7f17924e | fix: kiosk gate binding + login rate limit + presence-matrix hostel roles (#291) | | git |
| 2026-10-12 | 22e23f57 | Delete qa-evidence/permission-workflow directory | | git |
| 2026-10-12 | f7e5d54a | Merge pull request #292 from jntucej/Akarshjadi-patch-3 | | git |
| 2026-10-12 | afd2ac39 | Delete data directory | | git |
| 2026-10-12 | 0ef47db8 | Merge pull request #293 from jntucej/Akarshjadi-patch-4 | | git |
| 2026-10-12 | 597c258e | Delete config directory | | git |
| 2026-10-12 | 40cc0c39 | Merge pull request #294 from jntucej/Akarshjadi-patch-5 | | git |
| 2026-10-12 | 941e3cbf | fix: kiosk rate-limit + PermissionList double-fetch (429 root cause) (#295) | | git |
| 2026-10-12 | 826f1167 | Merge origin/main fixes into feat/scaffold-fix-cookie-cutter | | git |
| 2026-10-12 | 11a6e3c9 | fix: permission workflow chains + mobile overflow + exam/memo stage corrections (#296) | | git |
| 2026-10-12 | f31032fa | fix: /api/students?scope=active 500 — checked_out_at column + or() filter | | git |
| 2026-10-12 | 35f1bcc2 | fix: /api/students?scope=active 500 — checked_out_at column + or() filter (#297) | | git |
| 2026-10-12 | 10b2709c | fix: permission workflow chains + stage gating + JSONB serialization (#298) | | git |
| 2026-10-12 | 14948f8a | fix: exam permissions page — remove minTier=80 blocking oie (tier 75) (#299) | | git |
| 2026-10-12 | 3b35f3dc | quality: docs/quality audit artifacts + API fixes + worker notification dispatch fix | | git |
| 2026-10-12 | 0538b8aa | quality: docs/quality audit artifacts + API fixes + worker notification dispatch fix (#300) | | git |
| 2026-10-12 | 6755c9d9 | fix: /api/permissions stage param + principal dashboard mobile | | git |
| 2026-10-12 | 10eb3bd7 | fix: /api/permissions stage filter + principal dashboard (#301) | | git |
| 2026-10-12 | 47e86a50 | fix: principal/permissions page + all approver permission pages responsive + guarded | | git |
| 2026-10-12 | 856efcc8 | feat: global app loading screen (visible min 400ms) (#303) | | git |
| 2026-10-12 | 1065c537 | Merge pull request #302 from jntucej/fix/principal-perm-pages-1791815799 | | git |
| 2026-10-12 | 454babd0 | Merge branch 'main' into feat/dashboards-and-parent-mgmt-1791754252 | | git |
| 2026-10-12 | 267ee6db | Merge pull request #267 from jntucej/feat/dashboards-and-parent-mgmt-1791754252 | | git |
| 2026-10-12 | e7eb63e3 | Merge branch 'main' into feat/scaffold-fix-cookie-cutter | | git |
| 2026-10-12 | 46b9285a | fix: rate limiter counting its own api_metrics rows → 429 on login | | git |
| 2026-10-12 | c16011e5 | chore: trim admin analytics from non-admin role pages; add VP + exam-branch dashboards | | git |
| 2026-10-12 | 7f2ec50a | fix(ui/access): VP/exam guards, header dedup, role-owned dashboards, responsive | | git |
| 2026-10-12 | a6d25ba7 | feat(oie): OIE's own examination-ops dashboard at /oie | | git |
| 2026-10-12 | 1966c825 | feat(exam-branch): exam-branch-owned dashboard with 6 exam-operations sections | | git |
| 2026-10-12 | 195b7d98 | feat(vp): 8-section VP dashboard + OIE 6-section + exam-branch 6-section role pages | | git |
| 2026-10-12 | 825acd8d | feat(vp): 8-panel VP dashboard with 403-restricted empty states | | git |
| 2026-10-12 | 8f06fff1 | feat(oie): dedicated OIE examination desk dashboard | | git |
| 2026-10-12 | 9d68afe3 | refactor(roles): remove standalone warden role — fold into principal | | git |
| 2026-10-12 | 2d25dfee | feat(principal): add Hostel & Residents cluster (8 panels) | | git |
| 2026-10-12 | 8ac53856 | security: remove plaintext creds from repo + rotate role passwords; upgrade next 16.3.1→16.3.8 (RCE/SSRF CVEs) | | git |
| 2026-10-12 | a1ebc4ff | fix(principal/permissions): responsive UI + multi-queue (exam, hostel/leave, outpass) with WidgetBoundary | | git |
| 2026-10-12 | 1f298cd2 | feat(hostel-manager): dedicated dashboard page + routing | | git |
| 2026-10-12 | 164d5d38 | feat(deputy-warden): dedicated dashboard at /deputy-warden + default landing + sidebar item | | git |
| 2026-10-12 | be6888cd | feat(mess-incharge): dedicated dashboard at /mess with 8 named panels | | git |
| 2026-10-12 | d1e1a5a1 | feat(supervisor): 8-section security dashboard on /supervisor | | git |
| 2026-10-12 | 8fffe644 | Merge pull request #304 from jntucej/merge/all-role-dashboards-20261012 | | git |
| 2026-10-12 | e069320a | feat: add inbox icon to HOD page, refactor role user counts, add dynamic header titles for approver/leadership dashboards | | git |
| 2026-10-12 | 563a2fb8 | fix: remove duplicate SafeAreaAppShell from approver and mess layouts; remove duplicate principal role | | git |
| 2026-10-12 | 989ea08d | fix: add person layout AuthGuard and fix APPROVER roles | | git |
| 2026-10-12 | f54f1027 | fix: remove duplicate principal from ALL_ROLES list | | git |
| 2026-10-12 | 266958d6 | Merge pull request #305 from jntucej/feat/hod-inbox-roles-header-titles | | git |
| 2026-10-12 | 13f923c1 | Merge pull request #306 from jntucej/fix/person-layout-and-roles | | git |
| 2026-10-12 | e03883dd | chore: remove dead (mobile) route group with no pages | | git |
| 2026-10-12 | db7c1d40 | chore: remove dead (mobile) route group with no pages | | git |
| 2026-10-12 | 4f1dab42 | fix: UI audit corrections - error/loading/not-found pages, migration fix, responsive hooks | | git |
| 2026-10-12 | 282e7553 | fix: z-index scale, toast overflow, performance fixes (Fix 7-8) | | git |
| 2026-10-12 | ee760309 | fix: FloatingBot z-index, modal stacking, body class toggles (Fix 7) | | git |
| 2026-10-12 | b5e49e51 | fix: Sidebar z-index tokens, modal useEffect import (Fix 7) | | git |
| 2026-10-12 | 612e1c1f | fix: DesktopSidebar z-index token (Fix 7) | | git |
| 2026-10-12 | fad5e7ca | fix: classic triad fixes - role nav, GuardedPage, z-index stacking, performance | | git |
| 2026-10-12 | 852202d1 | Merge pull request #307 from jntucej/chore/remove-mobile-dead-code | | git |
| 2026-10-12 | 251d9d1b | Merge pull request #308 from jntucej/fix/ui-audit-corrections | | git |
| 2026-10-13 | af3d5c30 | Merge pull request #309 from jntucej/fix/classic-triad-roles-ui | | git |
| 2026-10-13 | e537c677 | Merge branch 'main' of https://github.com/jntucej/monitoring into feat/scaffold-fix-cookie-cutter | | git |
| 2026-10-13 | d4b0bf83 | Fix corrupted migration by removing separator garbage and safely appending lab_access to workflow_type constraint | | git |
| 2026-10-13 | e6b3912f | fix: remove duplicate GuardedPage wrappers causing dual dashboard chrome | | git |
| 2026-10-13 | 3f0de524 | fix: remove GlassDeviceFallback banner from operator gate pages | | git |
| 2026-10-13 | 9a88ebb6 | Fix lab access migration by updating the underlying permissions table instead of the permission_requests view | | git |
| 2026-10-13 | fbf705b2 | feat: rich sysadmin panel cookie cutter (scaffold-rich-panel.mjs) | | git |
| 2026-10-13 | ce7a8fca | fix: remove duplicate h1 titles from role pages (DynamicHeader already shows them) | | git |
| 2026-10-13 | 06cc4fe2 | fix: remove unused lucide imports after h1 removal | | git |
| 2026-10-13 | 136a7a03 | Merge branch 'feat/scaffold-fix-cookie-cutter' of https://github.com/jntucej/monitoring into feat/scaffold-fix-cookie-cutter | | git |
| 2026-10-13 | 8742c820 | feat: scaffold-tickets.mjs cookie cutter + hostel-manager My Tickets 404 fix | | git |
| 2026-10-13 | c4b2b4fa | fix: restore lost patches from main merge | | git |
| 2026-10-13 | 42c2fe0a | Merge pull request #311 from jntucej/fix/dual-dashboard-and-header-fixes | | git |
| 2026-10-13 | 9dbfa3ae | Merge remote-tracking branch 'origin/main' into feat/scaffold-fix-cookie-cutter | | git |
| 2026-10-13 | e916967f | Merge main into feat/scaffold-fix-cookie-cutter | | git |
| 2026-10-13 | 43d1e7d2 | fix(migration): expand workflow_type CHECK on custom_reasons and document_templates before seeding lab_access | | git |
| 2026-10-13 | c63ec22c | fix: migration table name + requester_user_id alignment | | git |
| 2026-10-13 | d3b98f9e | fix(migration): handle schema_migrations filename column gracefully | | git |
| 2026-10-13 | e2033a18 | fix(migration): also handle checksum column in schema_migrations insert | | git |
| 2026-10-13 | 9e4e3c8e | fix(migrations): handle schema_migrations filename/checksum columns in 3 more migrations | | git |
| 2026-10-13 | bcae5fb1 | fix(migration): fix login_attempts dedup using identifier PK instead of nonexistent id column | | git |
| 2026-10-13 | a7f1e0fb | Merge pull request #310 from jntucej/fix-lab-access-migration | | git |
| 2026-10-13 | ed5b2514 | fix: migration uses student_user_id (runs before reconciliation rename) | | git |
| 2026-10-13 | b915adc1 | fix: rename migration to avoid version prefix collision with main | | git |
| 2026-10-13 | e27ef9d9 | fix: make SLA index conditional on column existence | | git |
| 2026-10-13 | 4850c1f9 | wip: exam-branch h1 fix + DynamicHeader title | | git |
| 2026-10-13 | 89eb6100 | refactor(principal): split monolith dashboard into tabbed sub-routes | | git |
| 2026-10-13 | 77a47d8b | fix(operator-gate): clean verification errors, drop device/biometric fallbacks, per-mode camera buttons | | git |
| 2026-10-13 | f09c1ee9 | refactor(roles): split dashboards into per-section sub-pages with tabbed layouts | | git |
| 2026-10-13 | c51ef37e | fix(admin/supervisor): dedupe type=button attrs, add missing supervisor sub-pages | | git |
| 2026-10-13 | 76d27447 | refactor(roles): split dashboards into per-section sub-pages with tabbed layouts | | git |
| 2026-10-13 | 85471f3c | feat(shared): add role-aware interactive panels (ApprovalInbox, RequestTimeline, QuickActions, LiveActivityFeed, NotificationCenter) | | git |
| 2026-10-13 | 24eab96f | feat(shared): add role-aware interactive panels (ApprovalInbox, RequestTimeline, QuickActions, LiveActivityFeed, NotificationCenter) | | git |
| 2026-10-13 | f344dabc | feat(retention): campus home, calendar, knowledge centre, feedback desk, task continuity, role analytics, digital handover, contribution portfolio | | git |
| 2026-10-13 | 55c3bd0a | feat(engagement): campus engagement module (profile, feed, events, achievements, goals, assistant, customization, recap) | | git |
| 2026-10-13 | 57ce473b | fix(faculty,staff): repair broken StatCard cast expressions in overview KPIs | | git |
| 2026-10-13 | 8eece5e4 | fix(exam-superintendent): repair broken JSX + StatCard casts in superintendent sub-pages | | git |
| 2026-10-13 | 9bc48e97 | fix(visitor,worker): repair broken StatCard cast expressions in overview KPIs | | git |
| 2026-10-13 | 2fdc26f5 | fix(roles): repair exam-branch, caretaker, deputy-warden KPI cast breakage + commit leftover split sub-pages | | git |
| 2026-10-13 | c1765846 | feat(dashboards): wire shared + retention panels into admin, sysadmin, exam-branch, exam-superintendent homes | | git |
| 2026-10-13 | 6ed5a56c | feat(dashboards): wire shared + engagement panels into student, parent, guardian, visitor homes | | git |
| 2026-10-13 | cbdacdf0 | feat(dashboards): wire shared + retention panels into supervisor, mess, worker homes | | git |
| 2026-10-13 | 0692ccc9 | feat(dashboards): wire shared + retention panels into approver role homes (principal, vp, oie, faculty, hod, staff, hostel-manager, caretaker, deputy-warden) | | git |
| 2026-10-13 | 70b63bde | feat(guardian): split guardian dashboard into per-section sub-pages with tabbed layout | | git |
| 2026-10-13 | 6d08d108 | feat(warden): split warden dashboard into per-section sub-pages with tabbed layout | | git |
| 2026-10-13 | d5fedb86 | feat(warden): complete all 10 spec sections with tabbed layout + wired overview | | git |
| 2026-10-13 | 3f2f97ca | feat(hod): complete all 9 spec sections | | git |
| 2026-10-13 | 371ddef5 | feat(faculty): complete all 8 spec sections | | git |
| 2026-10-13 | 65851ef6 | feat(staff): complete all 8 spec sections | | git |
| 2026-10-13 | a2331647 | feat(visitor): complete all 7 spec sections + expiry badges | | git |
| 2026-10-13 | 134c103a | feat(exam-branch): complete all 8 spec sections + oie-approval-requests handoff page | | git |
| 2026-10-13 | 5f57216f | feat(oie): complete all 9 spec sections for examination administration | | git |
| 2026-10-13 | 830c6ad0 | feat(caretaker): complete all 8 spec sections with tabbed layout + wired overview | | git |
| 2026-10-13 | 79fdccdd | feat(vice-principal): complete all 10 spec sections with tabbed layout + panel-wired institutional overview | | git |
| 2026-10-13 | 7b2354be | feat(guardian): complete all 7 spec sections, ward-scoped, submission-only authority | | git |
| 2026-10-13 | 2c85d083 | feat(exam-superintendent): complete all 5 spec sections, exam-ops lightweight | | git |
| 2026-10-13 | aaee23e6 | feat(mess-incharge): complete all 8 spec sections with tabbed layout + operational requests | | git |
| 2026-10-13 | 842cbda4 | feat(principal): complete all 12 spec sections — all-pass-requests, approval-centre, hostel-oversight, examination-oversight, delegation-manager, permission-management, emergency-decisions + reinforced analytics/incident/reports/audit | | git |
| 2026-10-13 | 704a8741 | feat(supervisor): complete all 9 spec sections with tabbed layout + escalation centre | | git |
| 2026-10-13 | cdd0249d | feat(student): complete all 8 spec sections with tabbed layout + personal-scoped data | | git |
| 2026-10-13 | 8ee468f7 | feat(sysadmin): complete all 10 spec sections with spec-named tabs + thin infra endpoints | | git |
| 2026-10-13 | 5f4fe92f | fix(headers): replace GuardedPage with AuthGuard in exam-branch, exam-superintendent, visitor, worker tabbed layouts — removes dual-header chrome | | git |
| 2026-10-13 | 34811fba | feat(deputy-warden): complete all 9 spec sections with delegation-scoped approvals | | git |
| 2026-10-13 | 2eef8981 | feat(hostel-manager): complete all 8 spec sections | | git |
| 2026-10-13 | 5d91cf64 | feat(mess-incharge): complete all 8 spec sections incl. operational-requests | | git |
| 2026-10-13 | 1b3181c9 | chore(worker): commit layout tweak pending from agent c39b3d6a | | git |
| 2026-10-13 | 63e7af19 | feat(mess-incharge): complete all 8 spec sections with tabbed layout + operational requests | | git |
| 2026-10-13 | 16d3c093 | feat(worker): complete all 8 spec sections, assignment-scoped data, personal history | | git |
| 2026-10-13 | 2cd16d95 | feat(admin): complete all 10 spec sections — permission-policies, institutional-configuration, gate-device-configuration, workflow-configuration, notification-settings, audit-logs + reinforced users/roles/reports + spec tab set | | git |
| 2026-10-13 | ee6563e7 | fix(build): remove duplicate top-level role pages colliding with (approver)/(operator) route-group trees | | git |
| 2026-10-13 | 9ad7003e | fix(apis): use real pg schema — campus-extra analytics via query() not supabase; operator transactions is_manual/is_correction | | git |
| 2026-10-13 | 14373d4b | feat(worker): wire live shift data into operator-desk worker overview | | git |
| 2026-10-13 | df53c620 | fix(delegations,analytics): match real delegation_logs schema; safe timestamp parsing in campus-extra analytics | | git |
| 2026-10-13 | bdb3fe3e | fix(operator,delegations): movement_logs has no created_at — alias timestamp; delegation_logs uses delegatee_role | | git |
| 2026-10-13 | d92d96e0 | fix(operator): resolve login↔operator redirect loop | | git |
| 2026-10-13 | a805f010 | fix(gates,operator): offline-by-default gate display + gate-assignment auth on scan | | git |
| 2026-10-13 | 36f070ee | feat(gates): kiosk session persists sessions row so assigned gate shows online | | git |
| 2026-10-13 | 4fee4648 | fix(kiosk): operator must be explicitly assigned a gate to sign in at a kiosk | | git |
| 2026-10-13 | 5ec586ba | fix(kiosk,scan): unassigned operator auto-signs-in bound to default gate | | git |
| 2026-10-13 | ba073371 | fix(gate-scan): normalize clientEventId to UUID for process_gate_scan | | git |
| 2026-10-13 | 9bafba38 | fix(scans): set app.current_user_id GUC before process_gate_scan | | git |
| 2026-10-13 | 6cce7023 | fix(middleware): surface typed domain errors as their HTTP status | | git |
| 2026-10-13 | 23b97203 | fix: declare useApi() inside component body in DigitalSignPanel and PermissionRequestForm | | git |
| 2026-10-13 | 4d0176d5 | fix: useApi hook position in ReasonSelect; replace alert() with toasts in admin alerts | | git |
| 2026-10-13 | c4279708 | chore(security): reset rotated role passwords to documented values + audit script | | git |
| 2026-10-13 | 6a121ef7 | Merge remote-tracking branch 'origin/main' into feat/scaffold-fix-cookie-cutter | | git |
| 2026-10-13 | 5cf228b1 | fix: useApi hook position in useDeviceSettings; replace alert() with toasts in admin reports | | git |
| 2026-10-13 | 9f241252 | fix: resolve lint errors from scaffold changes | | git |
| 2026-10-13 | a0d0550d | fix(login-lockout): rolling 10-min window + auto-clear stale user locks | | git |
| 2026-10-13 | 57222763 | Merge pull request #287 from jntucej/feat/scaffold-fix-cookie-cutter | | git |
| 2026-10-13 | 5515cd45 | fix(dashboards): role-group-2 dashboard fixes | | git |
| 2026-10-13 | 05d2294d | fix(dashboards): role-group-4 dashboard fixes | | git |
| 2026-10-13 | e3adca77 | fix(dashboards): role-group-3 dashboard fixes | | git |
| 2026-10-13 | 0b5de11b | Fix typecheck errors, validate unit tests, fix migration docstring | | git |
| 2026-10-13 | 64423eb5 | Fix typecheck errors, validate unit tests, fix migration docstring | | git |
| 2026-10-13 | b557ef0c | fix(oie,ws,students): exam routes schema, remove WS reconnect badge, drop bulk students | | git |
| 2026-10-13 | f3ee5298 | Add dashboard-fixup.mjs cookie cutter + apply dashboard glitch fixes | | git |
| 2026-10-13 | 970e1272 | Merge github/feat/rag-omniroute-1791780664 into main (clean 3-way) | | git |
| 2026-10-13 | 66ff74a0 | Merge github/fix/hostel-route-collision-1791792941 into main (clean 3-way) | | git |
| 2026-10-13 | eabd31a0 | Merge github/fix/operator-scan-glitches-1791785347 into main (clean 3-way) | | git |
| 2026-10-13 | 1bdaa145 | Merge github/fix/person-course-type into main (clean 3-way) | | git |
| 2026-10-13 | 4b2906d3 | Merge github/fix/students-scope-active-500-1791805930 into main (clean 3-way) | | git |
| 2026-10-13 | 93b61fb3 | db: expand student_details with 32 bulk-import columns (academic+demographic+family+address) | | git |
| 2026-10-13 | 493de93b | feat(user-import): parse all 32 new student_details columns from CSV | | git |
| 2026-10-13 | 6f3d75ea | feat(sysadmin): full 35-column bulk import CSV template + hints | | git |
| 2026-10-13 | e998ffe7 | feat(students): expose 32 new student_details fields in types, API, and UI | | git |
| 2026-10-13 | 3837cd11 | Merge github/main (typecheck/migration fixes) into main — resolve 14 conflicts to HEAD (20-role rewrite) | | git |
| 2026-10-13 | bc0d2a78 | fix(user-import): accept HTNO header as roll source + STUDENT_NAME/EMAIL aliases | | git |
| 2026-10-13 | 1c941915 | fix(operator): show student IN/OUT status and direction in scan flow | | git |
| 2026-10-13 | 87a18222 | fix(operator): robust exit (OUT) flow in scan confirmation | | git |
| 2026-10-13 | d7933e65 | feat(operator): two entry reasons (Daily Outing, Home In) | | git |
| 2026-10-13 | 8221bcbe | fix(operator): correct scan result handling — stop showing failed on success | | git |
| 2026-10-14 | 554acc9d | fix(operator): duplicate scan — show time, don't re-record | | git |
| 2026-10-14 | d3df7d12 | feat(admin/sysadmin): grouped role-aware nav, fix broken job endpoints, tighten auth | | git |
| 2026-10-14 | d832af53 | fix(dashboards): correct response shapes, auth headers, and role-aware routing across faculty/hod/principal/visitor/parent/student | | git |
| 2026-10-14 | 5f78f3ed | fix(analytics+roles): add 7 missing analytics API routes; rewire warden->principal | | git |
| 2026-10-14 | 09b5dad0 | fix(login): stop browser save/update-password prompts | | git |
| 2026-10-14 | 0e25d549 | fix(metrics+operator): stop fake RPS climb; enforce gate-move constraints | | git |
| 2026-10-14 | 38e407ba | refactor(ui): remove all dashboard Refresh buttons + header Live toggle | | git |
| 2026-10-14 | 4763904d | fix(apm): stop self-amplifying RPS; remove sysadmin Sync Telemetry button | | git |
| 2026-10-14 | 09528f52 | refactor: remove Civil Engineering department from all code paths | | git |
| 2026-10-14 | f3a72f97 | fix(500s): hostel-tickets join, gate-device-config geo cols, principal dashboard order, mess consumption int param, notification-settings array unnest | | git |
| 2026-10-14 | da2bc0f8 | fix(auth): wire HMAC signature into withAuthorization, fix audit log columns, wire rate-limit into mutation guard | | git |
| 2026-10-14 | 8f0ef668 | feat(sysadmin): add missing API routes + security/gate/kiosk management | | git |
| 2026-10-14 | cfaf31c4 | fix(admin/gates): remove non-existent geo columns from gate fetch | | git |
| 2026-10-14 | 8bd230c0 | db: extend canonical audit action allowlist with admin-layer actions (MESS_*, GATE_*, GUARDIAN_LINK_UPDATED, PASS_TYPE_*, CONFIG_EXIT_REASON_SAVED, ANNOUNCEMENT_*, REPORT_GENERATED) | | git |
| 2026-10-14 | 94a13f7f | feat(admin): full admin layer — user/student CRUD, gates, config, mess, announcements, support, audit-logs, alerts, health, overview | | git |
| 2026-10-14 | ae9c0d94 | feat(approver): stage-based permission engine + contract repair | | git |
| 2026-10-14 | dd67cac2 | fix(permissions): standardize requester_user_id joins (view alias removed) | | git |
| 2026-10-15 | 6e52261f | feat(admin/gates): strict gate-online + last-scan attribution in device tracker | | git |
| 2026-10-15 | 1fe45eaf | fix(admin): route reset-password through crypto layer (no direct bcryptjs) | | git |
| 2026-10-15 | e34bc96b | feat(operator): gate-operator session flows + harden scan pipeline (spec §1–§11) | | git |
| 2026-10-15 | d4f3cdf5 | Remove warden role; consolidate hostel-management into principal | | git |
| 2026-10-15 | 223a69ec | fix(principal): complete warden→principal consolidation repair | | git |
| 2026-10-15 | ddeaeaea | feat(principal): rebuild principal into 6-surface command center | | git |
| 2026-10-15 | 168a2f2d | docs: add principal rebuild prompt and PR template | | git |
| 2026-10-15 | 5d42082f | Merge feat/principal-command-center-v1: principal 6-surface command center | | git |
| 2026-10-15 | 7043a6b1 | fix(api): fix SQL query for student_details join in permissions route | | git |
| 2026-10-15 | 0409bcaf | feat(k8s): add Kubernetes deployment manifests | | git |
| 2026-10-15 | f38708d2 | ci: add auto-deploy GitHub Actions workflow | | git |
| 2026-10-15 | f38074cc | docs: add auto deploy guide | | git |
| 2026-10-15 | 91b2c5ed | docs: add auto deploy guide (English) | | git |
| 2026-10-15 | e740ea67 | docs: add branch protection rules guide and apply script | | git |
| 2026-10-15 | 3160da31 | Add manual deploy workflow (#317) | | git |
| 2026-10-15 | b903095f | feat: add manual deploy script as fallback (#318) | | git |
| 2026-10-15 | 5280b98c | docs: add troubleshooting section for missing secrets (#316) | | git |
| 2026-10-15 | cecfe501 | feat: auto-heal also watches Manual Deploy workflow | | git |
| 2026-10-15 | f1ea1b85 | feat: add telegram-triggered deploy with auto-heal | | git |
| 2026-10-15 | b87475d7 | feat: add Telegram deploy bot | | git |
| 2026-10-15 | 3f260826 | fix: only notify Telegram on actual fixes, not every failure | | git |
| 2026-10-15 | d0d81913 | feat: add auto-poll deploy service | | git |
| 2026-10-15 | 65834f8d | feat: add auto-heal agent with Telegram integration | | git |
| 2026-10-15 | 65b65b25 | feat: enhance auto-heal agent with retry logic | | git |
| 2026-10-15 | 3f60e8fe | docs: add GitHub Actions deploy reference guide | | git |
| 2026-10-15 | 9e330119 | fix(operator): typeAllows respects "student" applicableTo; status banner shows day-scholar/hosteller location | | git |
| 2026-10-15 | a571d8c1 | fix(operator): day scholar OUT moves restricted to daily_outing only | | git |
| 2026-10-15 | 666ed7eb | fix(operator): entry options by type - day scholar shows 'College In', hosteller shows 'Home In' + 'Outing In' | | git |
| 2026-10-15 | 275cad99 | TASK 3.6: scan pipeline entry-type selection for hostel-permission | | git |
| 2026-10-15 | 43671212 | feat(api): TASK 3 hostel-hierarchy + entry-type selection routes | | git |
| 2026-10-15 | e4b94498 | Add hostel-permission hierarchy, entry-type selection, and approval-password workflow | | git |
| 2026-10-15 | 2a2a40d7 | fix(ci): skip .down.sql rollback files in migration duplicate-version check | | git |
| 2026-10-15 | a0ec1a04 | Add startup schema-drift guard | | git |
| 2026-10-15 | 1586244f | fix(schema-drift): normalize version matching against mixed schema_migrations formats | | git |
| 2026-10-16 | df565d93 | fix(web): point web service at the postgres compose-network host | | git |
| 2026-10-16 | cc5e840b | fix(worker): share the web service's .env-derived DATABASE_URL | | git |
| 2026-10-16 | 360898dd | fix(operator): OUT + day_scholar shows only 'Day Scholar In', not 'Home In' | | git |
| 2026-10-16 | 77a5a7bf | fix(operator): hosteller returning from daily_outing gets 'Return to Hostel', not 'Home In' | | git |
| 2026-10-16 | b5beb85b | feat(hostel-hierarchy): add pending_* columns, 8th audit action, entry-type index; extend pure-lib with resolveEntryOptions + day_scholar_out reason; add invariant tests + Option A docs | | git |
| 2026-10-16 | 39b4ad0e | Extend API routes and scan service to match hostel-hierarchy spec | | git |
| 2026-10-16 | f8c98561 | feat(hostel): Option A day-scholar home-out room pre-assignment + entry button matrix | | git |
| 2026-10-16 | 01388453 | Add reason field to ESCALATE_UP PATCH handler | | git |
| 2026-10-16 | c91c7b94 | fix(build): import hostel role consts from permission-workflow-pure in HostelTicketBadges | | git |
| 2026-10-16 | e6974c8b | Read pending room/warden fields on APPROVE action | | git |
| 2026-10-16 | 16e26bb2 | Enforce day-scholar home_out room requirement on APPROVE (task 3.3) | | git |
| 2026-10-16 | 25bbbc70 | Validate ESCALATE_UP reason against closed enum | | git |
| 2026-10-16 | 0f9384b4 | feat(hostel): complete UI + test deliverables for entry-button matrix and Option A | | git |
| 2026-10-16 | 7e49d362 | fix(operator): resolve gate scans by gate code when URL uses a non-UUID | | git |
| 2026-10-16 | 4304a7b9 | fix(operator): forward client entryType to recordScan on /api/gate/scan | | git |
| 2026-10-16 | 2fa8a41f | fix(operator): wire Recent Access Activity to real movement_logs data | | git |
| 2026-10-16 | bbfe37f7 | fix(operator): stats fetch was discarding valid /api/operator/stats responses | | git |
| 2026-10-16 | cd825cde | operator: migrate to Ops Console shell (Board + CommandBar + ContextPanel + StatusBar + IconRail) | | git |
| 2026-10-16 | 535150d1 | operator: fix CommandBar lookup href + manual-entry ?id= prefill | | git |
| 2026-10-16 | 73968dee | operator: drop unused imports flagged by eslint in console components | | git |
| 2026-10-16 | 2d95406e | operator: lean gate kiosk — 4-icon rail, status strip, 1+2 confirmation, special_leave→home_out | | git |
| 2026-10-16 | 8d04299d | fix(operator): gate_passes query ordered by non-existent created_at | | git |
| 2026-10-16 | 49c57fc7 | operator: default-gate fallback for unassigned operators | | git |
| 2026-10-16 | 83922dd8 | operator: responsive transactions page + default-gate scan fallback | | git |
| 2026-10-16 | c9d60ed0 | operator: responsive exceptions page + fix broken student_user_id PostgREST embed | | git |
| 2026-10-16 | 00dca547 | operator: remove 5-min dedup window + fix permissions SQL embed | | git |
| 2026-10-16 | 3fb23e82 | CFPO G3: implement faculty self-service API (my-classes + my-class/[id]) | | git |
| 2026-10-16 | e5cd2b00 | CFPO: classes+faculty API + Ops Console shell (HOD/kanban) | | git |
| 2026-10-16 | df2a084f | fix(build): drop stray 'use client' from 5 new route handlers | | git |
| 2026-10-16 | 76640d17 | CFPO Wave 2: class_teacher + subject_faculty + staff consoles | | git |
| 2026-10-16 | cf959a82 | CFPO: caretaker console (grid:facilities, scope=assigned hostel) | | git |
| 2026-10-16 | eedd7938 | CFPO caretaker: self-scope summary to caller's assigned_hostel | | git |
| 2026-10-16 | a53a4cf9 | feat(console): mount RoleConsole for deputy_warden (kanban:pending, hostel scope) | | git |
| 2026-10-16 | e3eba744 | CFPO: deputy_warden console + hostel self-scoping on permissions GET | | git |
| 2026-10-16 | ae58a9dc | CFPO: hostel_manager console (kanban:tickets + AllocationPanel, hostel_scope) | | git |
| 2026-10-16 | e22243c7 | fix(console): KanbanBoard reads nested itemKey arrays (hostel-manager board) | | git |
| 2026-10-16 | 64acee70 | feat(oie): mount RoleConsole exam-desk shell with kanban + ExamDayPanel | | git |
| 2026-10-16 | ef2f0193 | feat(supervisor): mount RoleConsole shell for the supervisor desk | | git |
| 2026-10-16 | 61e17444 | feat(mess): complete mess_incharge RoleConsole shell | | git |
| 2026-10-16 | c85a5b66 | feat(console): batch-3 — admin, sysadmin, principal, vice_principal, visitor RoleConsole shells | | git |
| 2026-10-16 | 2d7b32ad | feat(mess): upgrade mess_incharge console to digest board + MealServePanel | | git |
| 2026-10-16 | 66e5b243 | perf(operator): apply all 6 operator performance fixes | | git |
| 2026-10-16 | 87005e33 | fix(console+operator+principal): digest board + visitor removal + perf fixes | | git |
| 2026-10-16 | 71ee575f | feat(console): worker role — RoleConsole shell with digest board + MyWorkPanel | | git |
| 2026-10-16 | 0cc099c0 | console-audit: caretaker/visitor/staff/hostel-manager + deep-equal + revoke | | git |
| 2026-10-16 | 3649941c | console-audit-2: oie/admin/sysadmin fixes + migrations | | git |
| 2026-10-16 | 669604c4 | console-audit-3: VP redirect stubs deleted + nav/commandbar fixed | | git |
| 2026-10-16 | dd352af7 | console-audit-4: HOD/Deputy Warden/Faculty stubs wired + deleted | | git |
| 2026-10-16 | 520cf70b | fix: seed migration syntax + generated_reports FK | | git |
| 2026-10-16 | 44c6694c | fix: seed migration v_day type int | | git |
| 2026-10-17 | c5aee451 | fix: remove self-redirecting /principal/approvals->?tab=mine 307 loop | | git |
| 2026-10-17 | cb80336b | fix: principal console — stop redirecting real sub-pages to missing /oversight + /campus | | git |
| 2026-10-17 | a01610d5 | Sysadmin console: manifest-driven sidebar shell + viz kit + 21 pages | | git |
| 2026-10-17 | d9db0ae6 | fix(migrate): tolerate legacy schema_migrations table shape | | git |
| 2026-10-17 | 451a438b | fix: errorRate24h crash + M.Tech 1D entry + roll immutability + csvText commit | | git |
| 2026-10-17 | 973c18e7 | manifest: surface 15 orphaned sysadmin pages + theme cycler | | git |
| 2026-10-17 | ecf15a46 | fix(sysadmin): unwrap ok() envelope on people/promotions/command-center + platform pages | | git |
| 2026-10-17 | 44d0af93 | feat(sysadmin): HOD assignment by official ID lookup | | git |
| 2026-10-17 | fb5e276e | fix(sysadmin): roles stack overflow + 8-column minimal bulk import | | git |
| 2026-10-17 | 1ef90211 | feat(bulk-import): roll-only uniqueness + per-row report CSV; fix alerts envelope crash, sessions flicker; add floatable theme cycler; support slash headers | | git |
| 2026-10-17 | 59aef4cd | chore(bulk-import): clearer report reason text | | git |
| 2026-10-17 | 09515a55 | fix(roll): accept M.Tech (1D) specialization dept codes; route dept-like COURSE to department | | git |
| 2026-10-17 | f962b8b7 | fix(bulk-import): M.Tech dept codes, COURSE->department mapping, responsive modal width | | git |
| 2026-10-17 | 1e9d0231 | fix(students): derive course/branch from roll, not polluted s.course field | | git |
| 2026-10-17 | b393259b | feat(bot): make the Harbor FloatingBot movable (drag anywhere, persists) | | git |
| 2026-10-17 | 49d8df76 | feat(admin): Phase 2 Batch 2 — re-skin students/staff/roles/analytics with sysadmin glass chrome | | git |
| 2026-10-17 | 8361302d | feat(admin): Phase 1 manifest-driven sidebar shell + fix students type errors | | git |
| 2026-10-17 | 4c0818f5 | feat(admin): Batch 3 — add PageHeader chrome to the 9 remaining admin pages | | git |
| 2026-10-17 | 48d11fff | feat(admin): Phase 3 — add the 2 manifest routes that lacked pages | | git |
| 2026-10-17 | 4ffad4c9 | feat(admin): make the admin shell responsive (mobile off-canvas drawer) | | git |
| 2026-10-17 | 6c599d8a | fix(admin): close the mobile off-canvas drawer on nav + route change | | git |
| 2026-10-17 | 4235eece | refactor(admin): full independence from sysadmin + remove dual header | | git |
| 2026-10-17 | 22d7f88c | refactor(admin): lock independence — duplicate visual chrome + CI gate | | git |
| 2026-10-17 | 8e5a9849 | fix(admin): treat /admin as a standalone console shell + stop cycler overlap | | git |
| 2026-10-17 | fc7fa74c | feat(consoles): per-role profile button, settings hub + reliable sign-out | | git |
| 2026-10-17 | 91ee16d3 | feat(consoles): Tier 1 premium shell — left-anchored drawer, icon-only cycler, blue edge-blur, sticky header | | git |
| 2026-10-17 | 0a1fef71 | feat(consoles): missing-pages audit — Sprint 1 (ports + orphans + drill-downs) | | git |
| 2026-10-17 | b54141ac | admin: Sprint 2 operational + reference pages | | git |
| 2026-10-17 | 365173de | sysadmin: Sprint 3 domain pages — port admin domain + build gaps | | git |
| 2026-10-17 | 6522124e | console-audit-7: remove orphaned /api/warden/hostel-scope endpoint | | git |
| 2026-10-17 | 8f3a6c1a | console-audit-5: visitor de-stub + warden orphan API removal | | git |
| 2026-10-17 | 732d7e55 | console-audit-6: staff de-stub — distinct per-page slices | | git |
| 2026-10-17 | f5346147 | console-audit-8: principal revoke fix + widen permission state machine | | git |
| 2026-10-18 | 2d917289 | security+cleanup: MFA trigger config-gate, drop refresh token from localStorage, RLS owner-scope, dedup migrations, remove dead imports | | git |
| 2026-10-18 | cdb39b50 | admin: strip redundant page-level AuthGuard (layout already guards; roles/page.tsx keeps its wider set) | | git |
| 2026-10-18 | 21299f36 | ui: shared DataTable gains mobileLayout/stickyFirstColumn; ChartTypeSwitcher collapses to select below sm | | git |
| 2026-10-18 | ed05abaf | Merge origin/main (console-audit series) + re-strip redundant AuthGuard on rebuilt admin pages | | git |
| 2026-10-18 | a7ab0d28 | marketing: 6-page SEO cluster under (marketing) route group | | git |
| 2026-10-18 | dba8e1f4 | marketing: OG image (Node runtime), marketing 404, consent-free Plausible, /login sitemap priority | | git |
| 2026-10-18 | 1c9050a9 | marketing: global 404 + marketing-group 404, keep marketing 404 in its own group | | git |
| 2026-10-18 | d7bb7d38 | marketing: add openGraph.images to per-page metadata (features/trust/about/contact) | | git |
| 2026-10-18 | 6d4f823a | feat(admin/health): make the health snapshot bar realtime — poll /api/health every 15s (live) / 60s (idle) via usePolling+useGlass, matching the dashboard cadence. Previously the top strip fetched once on mount and went stale while the dashboard below kept updating. | | git |
| 2026-10-18 | 8fe50cfd | feat(admin/health): poll /api/health every 1 second for the realtime dashboard + snapshot bar. Send auth headers on the dashboard fetch. | | git |
| 2026-10-18 | 5ade6129 | fix(admin/mess): remove the '/mess Incharge dashboard' link that bounced admins into the in-charge shell (the admin mess page already has Today/Menu/Days/Analytics tabs). Drop the now-dead Link + ChevronRight imports. Seed a default mess day so day-dependent APIs stop 404. | | git |
| 2026-10-18 | 5849ed35 | feat(mess): meal reviews + special-item interest + secure event token layer - 5 new tables (reviews, special events/items/interests, event tokens) + RLS + grants - extends audit_logs.action CHECK with 14 MESS_* actions (non-destructive) - reviews + special-events + interests + counts API routes - two-factor token: signed QR (HMAC, single-use) + bcrypt 6-char manual code,   5-attempt lockout, hostel-only gating, serve/revoke/audit routes - cron mints tokens for interested hostel students in the serving window - student UI (reviews, special-item picker, my-token QR screen), in-charge UI   (special-event manager, counts, serving-counter TokenVerifier), pages + nav | | git |
| 2026-10-18 | ec90ecfc | docs: add cookie-cutter fix prompts and pull merge rules | | git |
| 2026-10-18 | 36e15d49 | refactor: remove marketing site group, SEO leaks, and add direct root redirect to login | | git |
| 2026-10-18 | 34be3a90 | feat: upgrade root page to use session-aware role redirection via createAuthContext and getDefaultRouteForRole | | git |
| 2026-10-18 | fec1a240 | feat: add optional JNTUHCEJ about page | | git |
| 2026-10-18 | 5745987b | feat: complete SEO configuration (robots, sitemap, about, login metadata) | | git |
| 2026-10-18 | e793b8a0 | feat: geolocation data minimisation and privacy protection | | git |
| 2026-10-18 | 7ee5f58a | Merge remote-tracking branch 'origin/main' | | git |
| 2026-10-18 | 7d9cbbe3 | chore: remove malformed robots.ts | | git |
| 2026-10-18 | 3be69c41 | feat(home): display branded MyCampus landing page at root for unauthenticated visitors | | git |
| 2026-10-18 | 0aec2121 | feat(landing): replace plain root landing with dreamy cinematic atmosphere and action-based login/navigation bubbles | | git |
| 2026-10-18 | cc5192fa | feat(landing): add Tier 1 dreamy landing features (CursorHalo, RippleAt, Fireflies, useTimeGreeting, LiveStatePill) | | git |
| 2026-10-18 | c12544b0 | feat(landing): finalize Door -> Story -> Quiet Close narrative flow with cinematic loader and SEO hardening | | git |
| 2026-10-18 | 48b19b50 | feat(landing): full interactive pass with scroll-scrubbed visuals, tap-to-reveal details, reading progress, and skip loader | | git |
| 2026-10-18 | ff9f85c4 | feat(cinematic): formalize MoonGlow primitive and integrate into LandingPage | | git |
| 2026-10-18 | 83d41a76 | fix(cinematic): remove side moon disc and resolve SSR hydration mismatch in MoonGlow and CinematicLoader | | git |
| 2026-10-18 | b5f0de5f | feat(landing): choreograph cascading sequence for hero elements with smooth staggering | | git |
| 2026-10-18 | 21ef3f74 | feat(landing): add scroll-driven atmospheric deepening and sequential chapter text reveals | | git |
| 2026-10-18 | f7a0fbd0 | feat(landing): scroll-driven deep night darkening and staggered chapter text reveals | | git |
| 2026-10-18 | cd689888 | homepage(story): Phase 0 Foundation sprint (tokens, springs, performance-tier, folders) | | git |
| 2026-10-18 | 3d3d495e | homepage(story): ui.primitives (Phase 1 Steps 1.1–1.5 completed) | | git |
| 2026-10-18 | bb721e95 | homepage(story): cinematic layer (Phase 2 Steps 2.1–2.7 completed) | | git |
| 2026-10-18 | 83d43645 | homepage(story): webgl layer (Phase 3 Steps 3.1–3.7 completed) | | git |
| 2026-10-18 | 172e2099 | homepage(story): final assembly (Phases 5–7 completed and root page migrated) | | git |
| 2026-10-18 | 8a50a09b | homepage(story): set --home-bg-base to transparent to let canvas/cinematic background show through | | git |
| 2026-10-18 | d41320d2 | homepage(story): final homepage build and type alignment | | git |
| 2026-10-18 | b07734b3 | homepage: merged story build (midnight palette, Remotion boot/scan, lockdown flash, whole campus epilogue) | | git |
| 2026-10-19 | 06cc30b2 | feat(profile): apply dreamy background contract (profile aura mood) | | git |
| 2026-10-19 | 6823df7c | homepage: isolate global chrome bleed | | git |
| 2026-10-19 | 6bb78792 | homepage: merge A+B — 7-scene cinematic product tour with live data | | git |
| 2026-10-19 | 394ada82 | homepage: remove forced global background override, keep chrome isolation | | git |
| 2026-10-19 | 95b23637 | homepage: remove hero tagline text overlay from GateScene | | git |
| 2026-10-19 | d2475298 | homepage: set full black void background for GateScene | | git |
| 2026-10-19 | 87d08da2 | homepage: set solid black background for all homepage sections | | git |
| 2026-10-19 | 8bdb02af | homepage: full live data rework with blur reveals, gate backdrop, UCEJ brand, and physics | | git |
| 2026-10-19 | 14313db0 | homepage: fix scene components import path from scenes/index | | git |
| 2026-10-19 | 65da585e | api: add graceful fallback payload when database is uninitialized or disconnected | | git |
| 2026-10-19 | 99352beb | fix(api): address 10 review smoking guns (csrf, crypto, permissions, safeQuery) | | git |
| 2026-10-19 | a6483500 | feat(bot,home): voice mode with R3F particles and ParallaxParadox cinematic layer | | git |
| 2026-10-19 | 4d3c73ef | fix(db): resolve migration checksum drift, seed globbing, role sync, and credential overwrite | | git |
| 2026-10-19 | e5fc5777 | feat(bot): add isDashboardRoot route gating helper | | git |
| 2026-10-19 | 8280f029 | fix(auth): wrap user_roles query in try/catch to prevent internal server error when table is absent | | git |
| 2026-10-19 | cba80294 | refactor(home): convert homepage to server component with LiveStatsStrip, delta aria-live, and cleanup | | git |
| 2026-10-19 | 93c84896 | refactor(home): finalize server/client split and restore referenced components | | git |
| 2026-10-19 | 6cd5e2ab | feat(home): complete Phase 1-6 homepage upgrade with postprocessing bloom, grain, and kinetic typography | | git |
| 2026-10-19 | 4c5d7f96 | feat(home): add Phase 7-10 components (HeroCTA, cursor trail, ScrambleText, budget script) | | git |
| 2026-10-19 | 5b361cd6 | fix(deploy): add standalone output for Docker | | git |
| 2026-10-19 | 4fb6e8e5 | Fix 15 home_out gaps: pass lifecycle, validation, SMS, and sweep | | git |
| 2026-10-19 | 01b129ad | Fix round-2 home_out gaps: CAS guard, late approval, notifications, G26 | | git |
| 2026-10-19 | 7190aa53 | Fix G18: add CAS guard to bulk permission actions | | git |
| 2026-10-20 | 6bc698d7 | Add 40 missing endpoints: home_out lifecycle completion | | git |
| 2026-10-20 | a5ab2e29 | Mess token + mess review hardening audits | | git |
| 2026-10-20 | c1d2de7c | Wire R9 (mess-review anonymity) and R11 (profanity screen) | | git |
| 2026-10-20 | 52944aae | Implement Campus Governance & Complaints (Phase 1 & 2) | | git |
| 2026-10-20 | 6bc8021e | Add remaining complaint subsystem endpoints and admin pages | | git |
| 2026-10-20 | de652b12 | Add 20 extension/polish files for complaints governance analytics, notices, and config | | git |
| 2026-10-20 | 05740c87 | Add remaining emergency alert acknowledge/resolve routes and approver pages (caretaker, hostel-manager, emo) | | git |
| 2026-10-20 | 8d6ebcbe | Add missing student anti-ragging and mess-bill frontend pages | | git |
| 2026-10-20 | 1ea662eb | chore: harden production architecture, security guards, CSRF/MFA checks, and migration replay integrity | | git |
| 2026-10-20 | 8264aee0 | fix: address role trace bugs, add missing pages for visitor/emo/workers, fix warden/hostel_manager RLS and workflow stages | | git |
| 2026-10-20 | 14dd7c33 | fix: batch 4 workflow engine updates, migration backfills, seed roles, and workflow verification script | | git |
| 2026-10-20 | b2bad665 | fix: batch 5 API layer wiring, permissions route, direct-generate route, RLS hostel scope policy, and rate limit extractClientIp | | git |
| 2026-10-21 | 2975c4d3 | feat(jntuh-ucej/seo): complete public SEO layer — college-config, seo helpers, JNTUH UCEJ homepage, about, help, OG image, icon, manifest, robots, sitemap, noindex on auth segments, hardened next.config | | git |
| 2026-10-21 | 2ef8497e | fix(seo): replace stuck full-screen CinematicLoader with lightweight self-dismissing spinner | | git |
| 2026-10-21 | 8fb7b8c8 | fix(seo): point canonical domain at monitor.ucej.in + make homepage fast | | git |
| 2026-10-21 | e602e45e | perf: lazy-load global bot 3D particle canvas to remove heavy deps from first-load bundle | | git |
| 2026-10-21 | 3cf6a65b | perf: remove 4,299-icon lucide registry from shared shell chunk | | git |
| 2026-10-21 | 3d1f0a21 | Add performance guardrails: verify script + CI gate + doc | | git |
| 2026-10-21 | b87758b1 | perf: rewrite gate to ground-truth first-load (size budget + library markers) | | git |
| 2026-10-21 | c82a18da | docs: correct the tree-shaking explanation (shells+names retained, paths shaken) | | git |
| 2026-10-21 | 02f7bf57 | auth: flip _hasHydrated on store rehydration so guarded routes paint | | git |
| 2026-10-21 | 38b0f79e | home: cinematic motion layer (lazy) + bug fixes | | git |
| 2026-10-21 | eb4c118f | security: close the recon leaks (health, auth 401, robots, headers, server-side cookie check) | | git |
| 2026-10-21 | 8bbe3e32 | home: glossy rebuild — mesh bg, tier, 9 sections, digit-roll, cycler | | git |
| 2026-10-21 | 920c1912 | fix(home): snap magnetic CTA to still on pointer-down | | git |
| 2026-10-21 | bb0b24ef | deploy-box: local security edits (auth 401 logging, soft-delete filter, token expiry) | | git |
| 2026-10-21 | 4de209f9 | merge: bring new glossy home UI (origin/main 920c1912) into deploy lineage | | git |
| 2026-10-22 | 87b348bb | home: fix non-responsive UI + remove home loading overlay; worker health listener; compose image pins; PG rate-limit migration | | git |
| 2026-10-22 | 8ab7ed46 | home: fix 'Widget failed to load' — guard stripped modules/requests/scans fields on /api/home/live consumers | | git |
| 2026-10-22 | 7b0483a1 | home: theme-flash guard, gate shell widgets off /, dead-code sweep (story/webgl/cinematic/ui wrappers), worker health listener | | git |
| 2026-10-22 | 2e86e0ea | home: fix theme-change freeze — memoize GlassContext value + stable setters; ThemeCrossfade hard-timeout; crossfade closure stabilized | | git |
| 2026-10-22 | 58d233ba | fix login: read data.token/refresh_token (snake) from /api/auth/login; home: remove initial opacity:0 motion.div wrapper that hid home content | | git |
| 2026-10-22 | 56d7b048 | auth: remove PIN login from the entire architecture (endpoints, store, hook, UI, db helper) | | git |
| 2026-10-22 | 7518432e | auth: strip Bearer prefix + set trusted identity headers (fixes all role UI 401s); fix HOD /api/faculty/attendance 500 (Date.startsWith); allow visitor on /api/passes | | git |
| 2026-10-22 | 29e22f1c | auth cookies: scheme-aware secure flag (src/lib/cookies.ts + 6 routes) | | git |
| 2026-10-22 | 9ab5d150 | Remove MFA/2FA subsystem from architecture (code, routes, UI, tests, DB migration) | | git |
| 2026-10-22 | f729a220 | SEO/speed: make home page fully static + lazy-load bot | | git |
| 2026-10-22 | 2eeafd75 | Merge origin/main: 128 org commits (auth 401 fixes, MFA removal, static home page) | | git |
| 2026-10-22 | b132a492 | sysadmin console: Suspense-wrapped health tabs + theme toggle; harden maintenance & scheduled-jobs API against missing tables | | git |
| 2026-10-22 | dc0695fb | scan remediation: fix react-hooks rules, resolve setState-in-render, rate-limit IP extraction | | git |
| 2026-10-22 | 063edc3f | security + code quality fixes from scanner runs | | git |
| 2026-10-22 | 61a4f827 | a11y: associate form labels with controls (SonarQube S6853) | | git |
| 2026-10-22 | c1f70340 | S2245: remaining security-relevant Math.random → crypto (5 sites) | | git |
| 2026-10-22 | 1be464b6 | auth: fix session-rotation race causing random logouts | | git |
| 2026-10-23 | cc525b20 | Audit: fix login loop, role routing, SQL col mismatches, POST 500, missing complaints tables | | git |
| 2026-10-23 | 5d5e66f4 | Restore /api/permissions flat-array contract + ok()/fail() success flag; fix admin/sysadmin console bugs | | git |
| 2026-10-23 | 355d31e2 | Bot: server-side session/prefs sync + localStorage cache; FloatingBot nav reset; TIER.APP gate set | | git |
| 2026-10-23 | 7e8b2518 | operator/manual-entry: forward entryType to recordScan (fixes ENTRY_TYPE_REQUIRED on IN scans) | | git |
| 2026-10-23 | 038dd5a3 | fix(approver/academics-department): movement_logs has timestamp, not created_at | | git |
| 2026-10-23 | 0b78700e | proxy: enable HTML-route cookie gate by default (matcher + drop env flag) | | git |
| 2026-10-23 | 4b56f94f | proxy: drop redundant named middleware export | | git |
| 2026-10-23 | 409d15d3 | fix(polling): stop usePolling immediate-tick burst loop (429 storm) | | git |
| 2026-10-23 | c7f86f7e | fix: session cache invalidation, reset-token revocation, scan dedup race, bot sync (6/7/8) + feedback guard | | git |
| 2026-10-23 | 6012b873 | docs+ci: document BYPASSRLS trust model, add role-scoping CI gate | | git |
| 2026-10-23 | 64f90c77 | fix: operator permissions 403 + attention-queue alerts.created_at 500 | | git |
| 2026-10-23 | 3c37bdb3 | fix: /admin overview crash on new /api/admin/overview shape | | git |
| 2026-10-23 | 593d067a | fix: admin overview crash, Gantt page crash, mess reviews 500, student mess widget 500 | | git |
| 2026-10-23 | e4db3b59 | fix: add mess_incharge to /api/attention/timeline role gate | | git |
| 2026-10-23 | dccad743 | Fix items C1 through C13: migrations, API contracts, RLS safety, UI polling, auth headers, bulk import, and queue scoping | | git |
| 2026-10-23 | 7c7e0992 | Fix P1 items #14 through #23: API shapes, envelopes, analytics charts, emergency delegations, reapply links, revoke casing, and student directories | | git |
| 2026-10-23 | 78dee45d | Fix P2 batch (#25-#30) and #13b: toasts, ConfirmDialog, remove dead curfew code, admin student drawer, notification envelope, principal placeholder badges, supervisor handover/reports wiring, consent stats API, and supervisor pass action endpoint | | git |
| 2026-10-23 | 8d6d083e | Fix A, B, and C: guard roles revoke fallback against visitor, complete sysadmin/security page, and fix envelope parity for admin faculty, workers, and students | | git |
| 2026-10-23 | 9a133ff7 | Implement deep audit fixes New D, F, G, H, J, K (mess unwrap, kb envelope, events envelope, alumni filter, student_details RLS policy drop, warden scope null fix) and add scripts/self-audit.sh | | git |
| 2026-10-23 | 1cfb9134 | Fix Findings 1 through 9: k8s deployment URLs/hostnames/probes/image pull policy, check-dashboards exit codes, seed-data NODE_ENV and prod DB guards, quick-recover/verify-backup ON_ERROR_STOP=1, telegram handler env checks, k8s-build registry and pipefail, and ai-scheduler-kit adapter requirement and timestamp | | git |
| 2026-10-23 | 794fd592 | Add and verify verify-all-fixes.sh master verification script (all checks passing) | | git |
| 2026-10-23 | 924601c6 | Fix TypeScript compilation errors across analytics, emergency decisions, student permissions, sysadmin roles/gates, and resolve route collision for supervisor handover | | git |
| 2026-10-23 | 1bed102b | Apply PageSpeed Best Practices & Performance hardening: robust CSP, COOP, COEP, CORP, Trusted Types headers in next.config.mjs, bump TS target to ES2020, and add GPU layer containment to home blobs | | git |
| 2026-10-23 | 6d2dcfa5 | Archway home page palette (Navy/Gold/Mint/Rose) + addAudit gate_id + mobile nav + hostel-manager inbox + mess console independence | | git |
| 2026-10-23 | 27520799 | Remove per-page title header banners from all role consoles | | git |
| 2026-10-26 | 383137ad | fix(csp): allow https:/http: in script-src for Cloudflare-injected scripts | | git |
| 2026-10-26 | 5c7f7c95 | refactor(home-color): single institutional-teal orb, reserve gold for action | | git |
| 2026-10-26 | a30c4d7b | fix(security): P0 Batch 2 items 4–6 — kiosk auth gate, telegram allowlist, gitignore | | git |
| 2026-10-26 | bcb9f49e | security(db): harden RLS role, immutable audit, bootstrap + anon revokes | | git |
| 2026-10-26 | a19c2178 | fix(home+security): P0/P1 correctness + P2 hygiene from production review | | git |
| 2026-10-26 | 41cd8b64 | security(p1): CSV injection guard, manual-scan dedup, login PK, config view, PIN removal | | git |
| 2026-10-26 | 9543f90e | fix(p1-16): useDashboardData now unwraps envelope; update all callers | | git |
| 2026-10-26 | f901817c | fix: migration runner + config_roles view + P1-15/P1-11 application | | git |
| 2026-10-26 | 8f1ff56d | perf(home): cut main-thread work, kill per-frame layout reads | | git |
| 2026-10-26 | 15689878 | feat(security): kiosk PIN enforcement, role seed, warden reactivation | | git |
| 2026-10-26 | ed69ae4d | fix(migration): drop updated_at from warden registry reactivate | | git |
| 2026-10-26 | d85ccba3 | feat(kiosk): supervisor gate-claim codes + operator register flow | | git |
| 2026-10-26 | e1087adc | fix(gate-scan): NULL-safe movement_logs.reason + operator gateId plumbing | | git |
| 2026-10-26 | e8e21d2f | fix(claim-codes,gates): UUID-validate gateId; enforce non-empty gate name | | git |
| 2026-10-26 | 25d2a393 | fix(kiosk): mint session for unassigned kiosk operator; expose register panel | | git |
| 2026-10-26 | 4dc23060 | fix(gates): allow supervisor role on GET /api/gates | | git |
| 2026-10-26 | b30ab64e | test: add hermetic gate-claim-codes regression spec (rate-limit + cache-coherence aware) | | git |
| 2026-10-27 | eed74312 | fix(admin): 10 UI fixes from re-verified audit | | git |
| 2026-10-27 | 73e199e0 | P0 hardening: close 6 production blockers + remove offline scan queue | | git |
| 2026-10-27 | 3b8d5011 | Ops hardening: first-day deployment blockers (B1–B7) + visitor guards | | git |
| 2026-10-27 | a7149042 | P0 patches 1–7: first-day operational blockers (pilot-ready) | | git |
| 2026-10-27 | 5f37cb89 | DB-layer course/branch enforcement: structurally prevent pollution | | git |
| 2026-10-27 | 8083ee40 | Fix derive_branch to handle lowercase rolls case-insensitively | | git |
| 2026-10-27 | 93e13824 | Merge main branch cleanly | | git |
| 2026-10-27 | f7480f07 | Merge and reconcile remote main with local security hardening | | git |
| 2026-10-27 | a2ed047c | feat(testing): implement test pyramid checks, smoke unit test, and fix check-tests-nonempty script | | git |
| 2026-10-27 | 82357ad2 | feat(audit): add automated verification test for SEO and mobile audit checklist requirements | | git |
| 2026-10-27 | a07ed53c | Production ops hardening: operator scan path, backup, stats pipeline | | git |
| 2026-10-27 | 015092c4 | feat(audit): add automated verification test for TBT and performance audit checklist targets | | git |
| 2026-10-27 | 39ef6a3a | Harden setup-crons.sh: gate-jobs cron file holds CRON_SECRET, must be 600 not 644 | | git |
| 2026-10-27 | 4120f3dd | feat(audit): add automated verification test for mobile Core Web Vitals (LCP and CLS targets) | | git |
| 2026-10-27 | e48fcac7 | Resolve 83 committed merge-conflict files + fix usePolling/useApiResource | | git |
| 2026-10-27 | acacbc56 | feat: add llms.txt and compliance test | | git |
| 2026-10-27 | eb296c92 | Merge pull request #319 from jntucej/feature/add-llms-txt | | git |
| 2026-10-27 | 1f25099e | Fix Turbopack build: resolve committed merge conflicts + route dedup | | git |
| 2026-10-27 | b0530c99 | chore: ensure clean state before tbt optimization | | git |
| 2026-10-27 | 598a7236 | perf: reduce TBT by optimizing ambient blob blur/opacity and slowing animation duration | | git |
| 2026-10-27 | 841e62a3 | Merge pull request #320 from jntucej/feature/tbt-optimization | | git |
| 2026-10-27 | 35fa64d2 | perf: reduce mobile LCP and optimize Speed Index by removing entrance animation delay on hero h1 | | git |
| 2026-10-27 | c858147c | Merge pull request #321 from jntucej/feature/lcp-speed-index-opt | | git |
| 2026-10-27 | 71995f15 | revert: restore original home page styling and Hero component from commit eb296c92 | | git |
| 2026-10-27 | 6d8c411f | restore: revert homepage to full feature set from commit f729a220 | | git |
| 2026-10-27 | 399c7ee5 | feat(home): add system health, security audit, and RLS telemetry section to pre-login homepage | | git |
| 2026-10-27 | ae6830e4 | Merge pull request #322 from jntucej/feature/system-health-audit-section | | git |
| 2026-10-27 | cd0ca566 | feat: add human-pulse-kit cookiecutter and integrate HumanPulseDot into home page live counts | | git |
| 2026-10-27 | 63bb274c | chore: sync workspace state before pull and merge | | git |
| 2026-10-27 | 94ee6a8d | fix(migrations): grant explicit CREATE/USAGE privileges on public and auth schemas | | git |
| 2026-10-27 | 92492be8 | Merge pull request #323 from jntucej/feature/fix-db-permissions | | git |
| 2026-10-27 | c388dfac | fix(deps): add p-limit dependency to package.json | | git |
| 2026-10-27 | 71c8c1eb | Merge pull request #324 from jntucej/feature/fix-p-limit | | git |
| 2026-10-27 | ab082c70 | fix: resolve critical sysadmin command center null state crash and consent stats API route | | git |
| 2026-10-27 | 37be37d2 | fix(students): React #31 - normalize delete-error object to string for toast | | git |
| 2026-10-27 | 7766acb3 | fix: no-body DELETE 500 in withAuthorization + NaN/undefined SVG guards in sysadmin viz | | git |
| 2026-10-27 | dfa6ffa8 | fix(auth): guard no-body DELETE 500 using bodyHash, not .body truthiness | | git |
| 2026-10-27 | f3d36937 | fix(auth): remove SSO subsystem + rewrite LoginForm | | git |
| 2026-10-27 | ca968d38 | feat: implement global header and footer removal via kill-switch components returning null | | git |
| 2026-10-27 | 50346373 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-27 | cc25e7b2 | fix(login): stop /login <-> dashboard redirect loop | | git |
| 2026-10-27 | eefd529d | operator: standalone shell — lift rail to OperatorShell, kill chrome, mobile scan | | git |
| 2026-10-27 | 47675073 | fix(db): add robust case-insensitive resolve_login_identifier migration | | git |
| 2026-10-27 | 00ebba26 | Merge pull request #325 from jntucej/feature/fix-resolve-identifier | | git |
| 2026-10-27 | 7fb6b2e2 | fix: address L15/L16 database identifier resolution and D15/D16 utility null safety | | git |
| 2026-10-27 | 0aa0db61 | fix: kill /login redirect loop + no-body 500; strip SSO leftovers | | git |
| 2026-10-27 | 4daa1e23 | fix: batch 4 critical deployment, schema indices, and polling stability improvements | | git |
| 2026-10-27 | 3291b422 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-27 | 6aba447e | fix(api): fix config_roles view write trap by targeting config_roles_registry and add cron-auth utility | | git |
| 2026-10-27 | 52ee5285 | Merge pull request #326 from jntucej/feature/fix-config-roles-and-cron | | git |
| 2026-10-27 | 8e7fb3bc | fix: batch 6 bootstrap superuser privilege hardening and script verification | | git |
| 2026-10-27 | b89236d8 | fix: batch 9 idempotency table composite PK, migration, and verification | | git |
| 2026-10-27 | e4545e9c | fix: batch 11 auth store initialization, partialize persistence, and schema safety | | git |
| 2026-10-27 | ee9ba43f | fix(dashboard): stop auto-poll flood + remove ?_u= uuid leak | | git |
| 2026-10-27 | a958fbb7 | fix(import): bulk/validate placeholder numbering (HTTP 500) | | git |
| 2026-10-27 | 7a60ae1d | fix(script): hard-delete-all-students audit-guard handling + verify | | git |
| 2026-10-27 | 6e0315e8 | feat: login page cinematic redesign and nightly maintenance quiesce lifecycle | | git |
| 2026-10-27 | db53e1bf | fix: sla-breach base-table student_user_id column + misleading empty-state | | git |
| 2026-10-27 | 07a618d8 | Fix RAG streamCompletion TextEncoder bug by removing incorrect instantiation | | git |
| 2026-10-27 | ee6b9c84 | Fix production guard in reset-role-passwords.sql to fail-closed when app.is_production is unset | | git |
| 2026-10-27 | 9753c7b9 | Fix systemic auth bypass in withAuthorization: automatically restrict all /api/admin/ and /api/sysadmin/ routes to admin/sysadmin roles by default | | git |
| 2026-10-27 | 06e89fcf | Fix S1: Add pg_try_advisory_lock mechanism to worker periodic jobs to prevent concurrent duplicate runs | | git |
| 2026-10-27 | c6144060 | feat: deputy-warden sidebar groups navigation migration | | git |
| 2026-10-27 | d9e7d9f7 | Fix T11: validate theme input in uiStore.setTheme against allowed values | | git |
| 2026-10-27 | 7558d557 | feat: migrate student layout to RoleConsole shell and remove top tab bar | | git |
| 2026-10-27 | 0b2a4f5b | feat: align staff and student layouts with clean RoleConsole shell and push to main | | git |
| 2026-10-27 | 6a6579b1 | feat(nav): add collapsible sidebar groups to IconRail + RoleConsole; wire student role | | git |
| 2026-10-27 | 40c5bead | feat(nav): add MobileGroupsDrawer with hamburger + accordion for grouped roles | | git |
| 2026-10-27 | 6727d539 | feat(nav): path-segment migration for /sysadmin/health + mobile groups drawer | | git |
| 2026-10-27 | 6974ec61 | fix: p.student_user_id -> p.requester_user_id in returns-timeline + permissions list | | git |
| 2026-10-27 | 37022170 | fix: command-center 401 — getAuthHeaders read the live auth token, add 401 refresh+retry to dashboard fetch path | | git |
| 2026-10-27 | a658bd68 | fix: worker notification jobs (Supabase remnants + broken imports) + host cron URL | | git |
| 2026-10-27 | 52f9d1f5 | fix: stop sysadmin list pages from auto-polling (429 flood) | | git |
| 2026-10-27 | bb98c61b | fix: default the global Live toggle OFF so useLiveRefresh doesn't auto-flood | | git |
| 2026-10-27 | bef93047 | fix: strip usePolling/useLiveRefresh from all sysadmin pages + panels | | git |
| 2026-10-27 | fd0990f3 | fix: make the chatbot boat icon theme-aware | | git |
| 2026-10-27 | bd3147e8 | feat: 6-digit OTP-style gate-claim codes | | git |
| 2026-10-27 | 13fa3ca0 | operator: restore old RoleConsole dashboard on /operator home | | git |
| 2026-10-27 | d337759f | operator: bare RoleConsole on /operator home — slim OperatorShell rail stays the only nav | | git |
| 2026-10-27 | 9f0713d1 | operator: bare RoleConsole — drop status-bar footer + header, rail stays sole chrome | | git |
| 2026-10-27 | fad7ef0e | chore: drop scratch screenshots + non-runnable node structure test (keep playwright spec) | | git |
| 2026-10-28 | d6d7c8d4 | sysadmin: wire RAG LLM + shared monitoring network (fix 502 + key-missing) | | git |
| 2026-10-28 | 44f3c7d7 | refactor: split admin/sysadmin mess tabs into sub-routes | | git |
| 2026-10-28 | b9462431 | refactor: split principal approvals + exam permissions + sysadmin alumni into sub-routes | | git |
| 2026-10-28 | ef865252 | refactor: split admin + global profile tabs into sub-routes | | git |
| 2026-10-28 | a3233ea7 | feat: update admin + sysadmin manifests with new sub-routes | | git |
| 2026-10-28 | 73a73baf | refactor: complete tab-to-sub-route migration across all roles | | git |
| 2026-10-28 | b8b8acb4 | feat(student): split mess + notifications tabs into sub-routes | | git |
| 2026-10-28 | 70ae64e8 | chore: delete unused ui/tabs component (all tabs now sub-routes) | | git |
| 2026-10-28 | 7faec37b | refactor: split principal approval-centre status tabs into sub-routes | | git |
| 2026-10-28 | a621702e | chore: remove unused oieError destructure in exam permissions panel | | git |
| 2026-10-28 | ae51cc6a | chore: remove dead activeTab state from sysadmin alerts/rules page | | git |
| 2026-10-28 | dbe0b3d5 | fix: expose sysadmin mess sub-routes as visible sidebar page entries | | git |
| 2026-10-28 | 53f3025e | fix: batch 12 resolution for case-insensitive logins and schema transition state-machine sync | | git |
| 2026-10-28 | 2706ca16 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-28 | 6e44fc5d | fix: batch 12 resolution for login CSRF exemptions, standalone output config, and login redirect cookies | | git |
| 2026-10-28 | 5ee2a9b9 | fix: populate all remaining placeholder API endpoints and verify clean build | | git |
| 2026-10-28 | ab8602b8 | Add gate-claim-code (OTP) generator to sysadmin gate management page | | git |
| 2026-10-28 | 42b53ec3 | fix: add dimensions to avatar images to prevent CLS and resolve a11y standards | | git |
| 2026-10-28 | 03dd6d75 | fix: add ARD catalogs for agent discovery and inert attribute to hidden skeleton container | | git |
| 2026-10-28 | 6d4f3efc | fix: replace generic autoComplete=on with off on LoginForm for strict spec compliance | | git |
| 2026-10-28 | e016c88c | chore: exclude backups and sql dumps from git tracking | | git |
| 2026-10-28 | 47af91fe | fix: fail closed on missing database and redis passwords in docker-compose | | git |
| 2026-10-28 | bd22dfbc | fix: make db-bootstrap strict on migration errors instead of swallowing them | | git |
| 2026-10-28 | 9c17d754 | fix: guard analytics stub routes with ALLOW_DEMO_ANALYTICS in production | | git |
| 2026-10-29 | ade10871 | fix(hooks): replace spread operator with logical OR in useCallback dependency array for ES/eslint target compatibility | | git |
| 2026-10-29 | e71c01a1 | fix(oie): add oie role to gate stream and safeguard svg path parsing | | git |
| 2026-10-29 | ae005f4e | Merge branch 'fix/oie-portal-issues' | | git |
| 2026-10-29 | dac6cd62 | fix: clean up modified admin files and ensure main is up to date | | git |
| 2026-10-29 | 6bb40447 | fix(db): resolve recursion in db-bootstrap.sh psql helper | | git |
| 2026-10-29 | 05d93830 | chore: sync remaining modified UI components to main | | git |
| 2026-10-29 | ac77f238 | feat(backup): add monthly readable backup and forensic access digest scripts | | git |
| 2026-10-29 | a6676efe | fix(mobile): export POST handler correctly in mobile login route | | git |
| 2026-10-29 | 65d6bea8 | fix(login): sync login page and safe area shell updates | | git |
| 2026-10-29 | 29560b17 | fix(package): add test:unit npm script mapping to system test suite | | git |
| 2026-10-29 | 0cd02b29 | fix(backup): update verification script to robustly verify gzip integrity, headers, and scratch restore | | git |
| 2026-10-29 | 598e4657 | security(lint): add strict role scoping check script for API routes | | git |
| 2026-10-29 | bd8f8a79 | security(caddy): add Caddyfile with CSP, HSTS, and X-Forwarded-Proto https to repo | | git |
| 2026-10-29 | 0d8d440c | security(hardening): add fail2ban configs, security assets, and deployment README | | git |
| 2026-10-29 | 97ef7624 | fix(security): resolve race conditions, stored XSS, timing leaks, and SLA date parsing (#329) | | git |
| 2026-10-29 | 4f723420 | feat(telegram): add startup/shutdown Telegram alert notification helper script | | git |
| 2026-10-29 | c582cc94 | fix(tests): resolve unit test failures in QR token validation and trusted proxy IP extraction | | git |
| 2026-10-29 | 4453a0ec | fix(docker): mount uploads_data volume on web service to prevent data loss | | git |
| 2026-10-29 | df43da73 | fix(audit): resolve UI audit findings and hardcoded fallbacks (#330) | | git |
| 2026-10-29 | 17134273 | feat(security): implement Advanced Controls and CIS Ubuntu 22.04 LTS v3.0.0 hardening | | git |
| 2026-10-29 | 5bdd1d3e | fix(compose): add healthcheck configuration to web service | | git |
| 2026-10-29 | 4ce6d151 | fix(backup): fallback to local storage when external disk is safely unmounted | | git |
| 2026-10-29 | 29bd6130 | feat(resilience): implement disaster defenses for worst-case scenarios | | git |
| 2026-10-29 | 55c9178b | feat(auto-heal): automated failure recovery and Telegram notifications on service disruption | | git |
| 2026-10-29 | 49d7d30f | fix(csrf): normalize default ports 80/443 in origin validation | | git |
| 2026-10-29 | 0de8aea4 | fix: add 'use client' directive to CampusStatusBar and faculty page | | git |
| 2026-10-29 | 49eae29a | test(gate): add complete jest gate test suite with mocked db and coverage threshold | | git |
| 2026-10-29 | 8e11f318 | auto-check: verified build health Thu Oct 29 08:35:56 PM IST 2026 (#331) | | git |
| 2026-10-29 | 34b11e67 | style(ui): apply dashboard-doctor automated styling and add full e2e role console tests | | git |
| 2026-10-29 | 3838d6f0 | test(gate): complete multi-project jest suite (node + ui + auth + components + e2e journey) | | git |
| 2026-10-29 | 1e004e3a | fix(students-ui): correct B.Tech/M.Tech and branch parsing, fix table columns and infographics | | git |
| 2026-10-29 | 5a8a19a9 | security: enforce password policy, must-change flag, and harden credential flows | | git |
| 2026-10-29 | eb9f24fc | Merge branch 'fix/password-policy-hardening' (password policy enforcement + must-change flag) | | git |
| 2026-10-29 | 19517aa4 | fix(auth): atomic enrollment-code burn in web bootstrap | | git |
| 2026-10-29 | bde69d95 | security(onboarding): close F1-F12 — header identity, CSRF, rate limit, allowlist | | git |
| 2026-10-30 | 70efe4d9 | security: gate/alert/notification scoping + login-log redaction + csrf coverage net | | git |
| 2026-10-30 | bea52bcb | security: fail-closed gate/logs for unbound operators | | git |
| 2026-10-30 | 3679804f | audit: close silent-failure holes in refresh rotation, bootstrap burn race, reset-token invalidation, mess revoke | | git |
| 2026-10-30 | c3f509ad | fix: add /reset-password page to complete email reset-link flow | | git |
| 2026-10-30 | 0d25e0cb | fix(backup): use find to locate latest dump safely without pipe failures | | git |
| 2026-10-30 | 0ce1b836 | fix(sysadmin-students): correctly derive topBranch and fix byBranch dependency array | | git |
| 2026-10-30 | aca8ae73 | fix(prod-readiness): resolve P0/P1 audit blockers - scrub plaintext token, enforce NOBYPASSRLS, add PVC, backfill canonical audit migration, strict migrations check, and in-memory rate-limit degradation | | git |
| 2026-10-30 | ad924302 | feat(security): add gitleaks scanning in CI, pre-commit config, and app secret rotation script | | git |
| 2026-10-30 | ec2f237d | feat(rls): add check-rls-enforcement.sh and db-bootstrap first-run uninitialized admin guard | | git |
| 2026-10-30 | 12845377 | feat(ci): enforce Phase 2 verification gates - check-audit-constraint, restored check-security invariants, check-dashboards, check-env, and unified ci.yml | | git |
| 2026-10-30 | 24a8e4cb | feat(storage): implement S3/MinIO shared storage adapter, k8s external-secrets, and uploads backup verification | | git |
| 2026-10-30 | ad69c015 | feat(scaffolds): replace sysadmin TODO stubs with EmptyStates, centralize MOCK_ANALYTICS flags, and add check-no-mock-in-prod & check-dead-routes gates | | git |
| 2026-10-30 | 65c5e454 | feat(hardening): add check-query-plans budget script, API envelope contract test, and operational chaos runbooks | | git |
| 2026-10-30 | 1c667248 | feat(k8s): add IRSA ServiceAccount, clean static CHANGE_ME placeholders, and add k8s/README production deployment guide | | git |
| 2026-10-30 | 7e30c470 | feat: auto-generate staff emp-ids (STF-0001) so staff can log in without email | | git |
| 2026-10-30 | e8c1744f | fix: staff emp-id auto-gen — pass resolvedUniqueId through provisionProfile | | git |
| 2026-10-30 | cb2025a5 | feat(gate): implement Gate Subsystem Production Bar (schedule & mode enforcement, deadlocks, SCAN_REJECTED audit, push endpoint) | | git |
| 2026-10-30 | 172e5c5b | fix(gate-ux): resolve all gate IN/OUT sequential UX audit blockers and friction points | | git |
| 2026-10-30 | bf67e78d | feat(gate-ops): implement parent notifications on movement & missing operator, supervisor, student, and parent UI surfaces | | git |
| 2026-10-30 | 6e9c296d | merge: origin/main (gate-ops UX + parent notifications) with local §2 supervisor scoping | | git |
| 2026-10-30 | 87874ae8 | fix(types): resolve Next.js build-time type assertions across operator and parent components | | git |
| 2026-10-30 | 8b1e1274 | fix(rate-limit): key authenticated requests by user id and relax users/staff_stats limits for sysadmin | | git |
| 2026-10-30 | 40c2ffcf | fix: resolve peer-dep ERESOLVE + TS errors blocking web build | | git |
| 2026-10-30 | 48ee9e4b | feat(auth-ux): add bootstrap enrollment link on login and copy activation link in sysadmin modal | | git |
| 2026-10-30 | 690a0fd7 | fix(gate-claim-codes): gate_claim_codes table missing on live DB | | git |
| 2026-10-30 | 484dc0f9 | fix: remediate critical audit issues from repo audit | | git |
| 2026-10-30 | f32aadf4 | fix(audit-round-3): harden attachment storage, views, notification read state, and scripts | | git |
| 2026-10-30 | 9829b111 | fix(cron): add dispatch-notifications cron route and harden DPoP cache replay guard | | git |
| 2026-10-30 | 3db614df | fix(audit-round-3): enforce password_must_change and fix Caddyfile X-Forwarded-Proto | | git |
| 2026-10-30 | b8b9e5a0 | fix(migrations): add R6-1 fix for permissions_status_check constraint allowing EXPIRED/DISPUTED | | git |
| 2026-10-30 | 4b9fbedc | Merge pull request #333 from jntucej/fix/round6-critical-fixes | | git |
| 2026-10-30 | 581e0776 | fix(test): simplify jest.config.mjs so npm run test:gate correctly runs tests instead of skipping | | git |
| 2026-10-30 | d49ec27d | Merge pull request #334 from jntucej/fix/round7-jest-config | | git |
| 2026-10-30 | 0a47598d | feat(data-governance): auto-label student departments/courses, add backup checksum & enhance snapshot management | | git |
| 2026-10-30 | e387b2fc | fix(types): resolve remaining TypeScript compilation errors across s3-storage and system tests | | git |
| 2026-10-30 | d8ab3cd5 | fix(dashboard): resolve TypeScript errors in analytics routes and digital-twin | | git |
| 2026-10-30 | 89261ed4 | C1: race-safe same-direction scan guard + manual-entry entry-type control | | git |
| 2026-10-30 | af9174e8 | Merge remote-tracking branch 'origin/main' | | git |
| 2026-10-30 | 66fe4a1a | fix(login): improve responsive layout for laptop and tablet views | | git |
| 2026-10-30 | 03b34119 | fix(bootstrap): add activation code input, remove PIN requirement, and restore jest projects config | | git |
| 2026-10-30 | 366ba1da | fix(dates): IST date boundaries for attendance/analytics/mess default dates | | git |
| 2026-10-30 | e48a48d5 | Merge branch 'main' of https://github.com/jntucej/monitoring | | git |
| 2026-10-30 | 53bb5d09 | feat: Implement Brevo email notification system with Cloudflare Tunnel CLI-managed setup | | git |
| 2026-10-30 | 76c21362 | fix: secure bootstrap links, gate_app RLS for enrollment_codes, gate_claim_codes table, deployments kpis shape, relaxed rate limits | | git |
| 2026-10-30 | 4316e901 | chore: resolve migration timestamp collisions after pull merge | | git |
| 2026-10-30 | f54e8064 | fix(round-8): security hardening for Telegram bot, backup scripts, and verification gates | | git |
| 2026-10-30 | 51e04458 | fix(R8-4): make publicKeyPem required in WebAuthn to prevent unsigned assertions | | git |
| 2026-10-30 | 03028916 | fix(security): harden security configs (fail2ban ignoreip, auditd sudoers.d, aide critical paths) | | git |
| 2026-10-30 | 23d555ce | fix(schema): address R1-5 audit constraint, R5-13 email index, R9-6 attendance FK, DB-4 GIN index | | git |
| 2026-10-30 | 2068e9b2 | fix(scripts): eliminate credential export risk and fix SQL injection vulnerabilities in audit query scripts | | git |
| 2026-10-30 | 4d8156d7 | fix(ui): implement active HomeFooter and DynamicHeader components (replacing null stubs) | | git |
| 2026-10-30 | 9fd51fd7 | fix(components): export BotBoat Phase type and ensure component stability | | git |
| 2026-10-30 | 86fd75fb | fix(lib): ensure isRequestSecure returns false when NODE_ENV != production to prevent local HTTP cookie drop | | git |
| 2026-10-30 | 7a732f1f | fix(kit): secure LiveAdapter against SSRF and credential leaks | | git |
| 2026-10-30 | 6e4caaa9 | fix(schema): R8-6 migration naming enforcement, R1-13 delete empty migration, R8-7 enrollment codes for seeded users, DB-9/10 table improvements | | git |
| 2026-10-30 | 6d860139 | fix(worker): remove invalid processing status in dispatch_notifications to satisfy check constraint | | git |
| 2026-10-30 | d812c30b | ci: add comprehensive gate-test workflow for gate core and system test suites | | git |
| 2026-10-30 | d17e39a3 | fix(public): update well-known domain stubs to monitor.cej.in and add security.txt & humans.txt | | git |
| 2026-10-30 | 01f750bb | fix(build): install @aws-sdk/client-s3 and fix Turbopack build checks | | git |
| 2026-10-30 | 1b949f48 | fix(team): scrub real Jira account IDs from roles_schema.csv | | git |
| 2026-10-30 | 2718246e | chore: include updated package-lock.json after installing @aws-sdk/client-s3 | | git |
| 2026-10-30 | b11e77ff | feat(security): add authenticated RLS policies for complaints, alerts, delegation rules, and meal opt outs (R4-3) | | git |
| 2026-10-30 | d2307560 | fix(config): CFG-1-10 - add engines/overrides, tsconfig.tools.json, move root scripts to scripts/ | | git |
| 2026-10-30 | f5e9e6d9 | security: wrap all cron endpoints with requireCronAuth and secure device-push route | | git |
| 2026-10-30 | 8fe8f3c4 | fix(migrations): fix schema_migrations column name, UUID text cast in onboarding delete, and remove CONCURRENTLY from index creation | | git |
| 2026-10-30 | 8620cb18 | fix(auth): implement verifyAuthToken delegation to verifyAccessToken | | git |
| 2026-10-30 | eb9c1813 | fix(scripts): address script problems in check-query-plans, access-digest, why-login-failed, master-backup, create-first-sysadmin, and verify-base | | git |
| 2026-10-30 | cc505752 | fix(security): harden gate_app role (NOSUPERUSER NOBYPASSRLS) and mount secure compose/Caddyfile | | git |
| 2026-10-30 | d1242121 | fix(scripts): correct schema references (timestamp, response_time, remove two_factor_enabled) and typos | | git |
| 2026-10-30 | 560c3a3c | feat(k8s): add NetworkPolicy restricting database ingress to web and worker pods | | git |
| 2026-10-30 | 87b0543b | chore(pkg): bump version to 1.0.0 and specify node engines requirement | | git |
| 2026-10-30 | 139fcd09 | security: revoke gate_app from service_role + least-privilege enrollment grants | | git |
| 2026-10-30 | 9ce2c27f | fix: attention queue offline gate column, api_metrics RLS, ueba baselines migration, supervisor role grants | | git |
| 2026-10-30 | 98491246 | fix: redis health check using redis v4 API, attention queue gate column, health.ts type errors | | git |
| 2026-10-30 | 8410e79a | fix: dedupe reason dropdown, add gate_app RLS migration, opt-in RoleConsole chrome | | git |
| 2026-10-30 | 827843b1 | fix: redis health check connect() before commands, REDIS_HOST/PORT env for web container | | git |
| 2026-10-30 | 68677b19 | feat: add Prometheus + cAdvisor for real container metrics | | git |
| 2026-10-30 | 8f8145ac | operator: 0-click camera-always-on gate desk (Scanner always mounted, confirm/success overlays, auto-confirm by confidence, hotkeys) | | git |
| 2026-10-30 | 055f39f1 | operator: 0-click scan engine support — photo-countdown kill, native rVFC decode, pass prefetch, fire-and-forget scan follow-ups | | git |
| 2026-10-30 | b8d326c5 | operator PR1: shell gate-check + gate picker + self-scoped gate binding | | git |
| 2026-10-30 | 19a2a9b0 | operator PR1: fix gate-less operator landing (404 on /operator/claim) | | git |
| 2026-10-30 | da2bdb1c | PR 10: type-constrained entry options + recommendation engine + atomic entry-type API | | git |
| 2026-10-30 | 1e8fdec0 | operator+principal console build-out: 10 operator PRs + 11 principal PRs, warden retired, independence guards green | | git |
| 2026-10-30 | 805e44f1 | docs(qa): 2026-10-30 production QA across 21 roles + endpoint matrix | | git |
| 2026-10-30 | b250c8f4 | fix(principal): catch-up API uses real delegation_rules + alerts columns | | git |
| 2026-10-31 | 3c391c3a | test(principal): rewrite e2e specs to target post-consolidation routes + use sessionStorage auth | | git |
| 2026-10-31 | f99d99d6 | fix(permissions): thread GUCs into /api/permissions GET for RLS (principal sees own tickets) | | git |
| 2026-10-31 | ae524bc2 | fix(operator): thread RLS GUCs into gate resolution (gates gate_app SELECT policy) | | git |
| 2026-10-31 | dc9283c2 | chore(web): export REDIS_URL to the web container (dual-mode cache/health) | | git |
| 2026-10-31 | 6afb2911 | fix(gates): findGateById returns null for bare gate codes (no gate- prefix) | | git |
| 2026-10-31 | 6459d74b | feat(vp): sidebar-with-dropdowns + high-retention dashboard | | git |
| 2026-10-31 | 9f6358db | fix(vp): QA round 1 — profile route, notifications auth, tablet 2-up, VP APIs | | git |
| 2026-10-31 | dd9ab230 | feat(vp): sidebar-with-dropdowns + high-retention dashboard | | git |
| 2026-10-31 | 4254fe22 | fix(vp): QA round 1 — profile route, notifications auth, tablet 2-up, VP APIs | | git |
| 2026-10-31 | e164836a | Merge branch 'feat/vp-sidebar-dropdowns' | | git |
| 2026-10-31 | bc972ae3 | style(radius): round all corners app-wide — no sharp edges | | git |
| 2026-10-31 | bcd4ce24 | style(radius): round chart tooltips + tooltip cells to match app-wide radius | | git |
| 2026-10-31 | 7a6713f3 | feat(principal): retention console — sidebar dropdowns, focus mode, chain impact | | git |
| 2026-10-31 | d4d77dbc | fix(responsive): shared UI audit — 320px overflow, touch targets, modal fit | | git |
| 2026-10-31 | 89478755 | fix(principal): tablet 900px 2-up cards — lg:grid-cols-2 → md:grid-cols-2 | | git |
| 2026-10-31 | 68049f2d | feat(hod): retention console + shared shell foundation | | git |
| 2026-10-31 | d29bb8ea | fix(postgres): withTransaction used SET LOCAL $1 which is invalid SQL | | git |
| 2026-10-31 | 10a3ec9a | fix(shell): mount ScrollEdgeBlue on VP/Principal/HOD console shells | | git |
| 2026-10-31 | dd3d5f12 | fix(shell): mount ScrollEdgeBlue on VP/Principal/HOD console shells | | git |
| 2026-10-31 | c8bafacd | fix(auth): verifyAuthToken throws explicit token-confusion error (D9) | | git |
| 2026-10-31 | f7be1369 | Merge remote-tracking branch 'origin/main' | | git |
| 2026-10-31 | b381cca7 | fix: RoleDashboardPanel server→client serialization + /operator gate-picker | | git |
| 2026-10-31 | e0370388 | fix(student): gate_app SELECT policies for movement_logs, users, campus_occupancy | | git |
| 2026-10-31 | 9869215c | fix(role-dash): gate_app SELECT policies for alerts + delegation_rules | | git |
| 2026-10-31 | ddb7009e | fix(student-dash): gate_app SELECT policies for the 3 remaining RLS-hidden tables | | git |
| 2026-10-31 | 8c7a2643 | fix(role-dash): gate_app permissive SELECT on permissions | | git |
| 2026-10-31 | 86c4517e | feat(supervisor): high-retention shift console + team-roster gap fill | | git |
| 2026-10-31 | dff7ad3a | feat(roles): migrate all 16 remaining roles to shared shell | | git |
| 2026-10-31 | c722669e | Merge branch 'feat/supervisor-retention-console' | | git |
| 2026-10-31 | 2ef8db2d | Merge branch 'feat/roles-shared-shell' | | git |
| 2026-10-31 | ba286f9c | fix(approver): use real getAuthHeaders in FocusMode + gate notification bell by role | | git |
| 2026-10-31 | 1e28bd48 | fix(shell): gate gate/stream SSE by role; add role smoke harness | | git |
| 2026-10-31 | 8f634526 | fix(worker): define missing runJob helper in worker/index.mjs | | git |
| 2026-10-31 | 4abcb5a0 | test(e2e): auth-gate shell tests + fix stale login title regex | | git |
| 2026-10-31 | d60348f8 | fix(api): silence 403/404 for operational roles' attention+permissions polls | | git |
| 2026-10-31 | 477641c4 | fix(api): attention/permissions role gaps + typo | | git |
| 2026-10-31 | 197ab077 | fix(api): extend role allowlists on notifications, attention/timeline, workers/shifts | | git |
| 2026-10-31 | 1159cff7 | fix(shell): gate profile link + fix 403/404 role gaps on API routes | | git |
| 2026-10-31 | 8be68801 | fix(operator): stable handleQRScanned reference (React #310) | | git |
| 2026-10-31 | 92e073d7 | fix(smoke): 4s cooldown between roles + 429 noise filter + harness anchors | | git |
| 2026-10-31 | c4573706 | fix(smoke): for-loop syntax | | git |
| 2026-10-31 | e9609141 | fix(smoke): rename leftover r ref to result | | git |
| 2026-10-31 | 4d94e84c | fix: operator #310 loop + exam stub 501 to 200 + useApiResource deps | | git |
| 2026-10-31 | 8b7534a9 | fix(operator): replace full-store subscriptions with selectors | | git |
| 2026-10-31 | 6ac13149 | fix(operator): move useCallback before early returns in OperatorShell | | git |
| 2026-10-31 | 4333396c | fix(mess): return graceful empty 200 when no active mess day | | git |
| 2026-10-31 | 8087c61b | chore(smoke): filter 502/503 transient server noise | | git |
| 2026-10-31 | 00dc7be8 | chore(smoke): longer cooldown for tail roles (rate limiter) | | git |
| 2026-10-31 | 017f349e | fix(smoke): flush login_attempts before tail roles in sweep | | git |
| 2026-10-31 | 8b5709bc | fix(migrations): resolve duplicate version 20270101000001 and repair canary token inserts | | git |
| 2026-10-31 | d1c174d0 | fix(api/alerts): replace stub overviews with real queries | | git |
| 2026-10-31 | 0e12b9f2 | fix(api/automation): replace stub overviews with real queries | | git |
| 2026-10-31 | d0f584a8 | fix(api/access): replace stub overviews with real queries and re-point consumers | | git |
| 2026-10-31 | d3595407 | fix(api/data+governance): replace stub overviews with real queries | | git |
| 2026-10-31 | 4ff65bd0 | fix(api/platform): replace stub overviews with real queries | | git |
| 2026-10-31 | 6831c64e | fix(api/gates+reference): replace stub overviews with real queries | | git |
| 2026-10-31 | 24048e38 | feat(role-dashboards): complete role roots with KPIs and retention widgets | | git |
| 2026-10-31 | 6432e3d6 | fix(ui): replace inline tab bars with nested sidebar groups | | git |
| 2026-10-31 | f4c532a8 | feat(role-shells): pass grouped nav to role consoles and mount mobile drawer | | git |
| 2026-10-31 | 8a601950 | fix(responsive/sysadmin+admin): fluid layouts across 375-3840 viewports | | git |
| 2026-10-31 | 3a8e8f94 | fix(responsive/approvers+supervisor): fluid layouts across 375-3840 viewports | | git |
| 2026-10-31 | 3776d070 | fix(responsive/roles): fluid layouts (partial sweep, completed by follow-up agent) | | git |
| 2026-10-31 | f10ac771 | fix(responsive/roles-complete): finish role page + shared primitive sweep | | git |
| 2026-10-31 | dc8f3a32 | fix(responsive/consoles-complete): normalize console KPI/form grids to 1-col phone base | | git |
| 2026-10-31 | 1415c362 | merge: feat/hod-retention-console (ScrollEdgeBlue on VP/Principal/HOD console shells) | | git |
| 2026-10-31 | 330159b1 | feat(role-composition/approvers): Level B dashboard composition | | git |
| 2026-10-31 | 56763fd3 | feat(role-composition/core+student+parent): Level B dashboard composition | | git |
| 2026-10-31 | 0ef13f0c | feat(role-composition/approvers-b): Level B dashboard composition | | git |
| 2026-10-31 | 2edca63f | feat(role-composition/ops-exam-visitor): Level B composition for ops/exam/visitor roots | | git |
| 2026-10-31 | 6a196625 | refactor(operator-desk): remove decorative green camera overlays (Phase 5.5 slice 1) | | git |
| 2026-10-31 | 19bb77c5 | refactor(operator-desk): full-bleed chromeless Scanner with all-mode auto-detect (Phase 5.5 slice 2) | | git |
| 2026-10-31 | 2a6ed1d7 | feat(operator-desk): Option A scan-first gate desk (Phase 5.5) | | git |
| 2026-10-31 | c062faa6 | docs(changes): Phase 5.5 + composition decisions log | | git |
| 2026-10-31 | c5030306 | fix(gates): re-point 8 stale verify-all-fixes checks to post-reorg paths | | git |
| 2026-10-31 | ff1d8cf0 | merge origin/fix/sync-and-push-fix: audit/security/schema fixes into main | | git |
| 2026-10-31 | d2cf5ad0 | fix(gates): repair self-audit rg -E flag; refine migration owner guard | | git |
| 2026-10-31 | 3526f7b7 | docs(changes): log sync-and-push-fix merge resolutions + gate repairs | | git |
| 2026-11-01 | ff493d60 | fix(prod): P0/P1 bootstrap & RLS hardening + operator scan bug fix | | git |
| 2026-11-01 | c03c3248 | fix(migrations): 20261030000003 audit-constraint DO block -> no-op | | git |
| 2026-11-01 | dacb4108 | fix(migrations): 20261030000004 ALTERs the view, not the base table | | git |
| 2026-11-01 | 3781aa33 | chore(deploy): update-and-deploy.sh runs the migrate service before stack restart | | git |
| 2026-11-01 | 6b9446d0 | fix(migrations): 20270101000007 meal_opt_outs RLS used nonexistent user_id | | git |
| 2026-11-01 | bdb4a3ff | fix(migrations): 20270101000007 cast student_id to uuid for the RLS policy | | git |
| 2026-11-01 | 67b03081 | fix(migrations): canary 20261231000000 re-repair + CANARY_TRIPWIRE_SENTINEL in canonical set | | git |
| 2026-11-01 | 0541fbbb | fix(drift-guard): recognize migrations recorded under version-only legacy rows | | git |
| 2026-11-01 | 9c52f82f | fix(migrate): recognize version-only legacy rows as applied | | git |
| 2026-11-01 | 910f9134 | feat(parent,operator): consolidate parent sub-pages into guardian portal; wire operator claim + kiosk PIN; close last 2 gate_app RLS gaps | | git |
| 2026-11-01 | 20524843 | fix(notify,sse,worker,schema,perm,warden,exam,alert): ship the 8 remaining fan-out findings | | git |
| 2026-11-01 | 6d3c9633 | feat(polish, sms, compliance, a11y): ship 8 pastes — polish audit, complete SMS system, DPDP compliance code, WCAG quick wins | | git |
| 2026-11-01 | a39dabf8 | fix(audit,P0-ops): close the production-readiness scorecard P0s | | git |
| 2026-11-01 | d9f9457e | fix(bot,rag): close bot audit criticals + high-severity bugs | | git |
| 2026-11-01 | 47374ca7 | feat(bot): ship remaining audit + design follow-ups | | git |
| 2026-11-01 | d59208b8 | feat(bot,theme): complete remaining follow-ups — chrome Level B, bot pagination + language prompt + LLM timeout | | git |
| 2026-11-01 | b41c2b8c | feat(bot): ship the full bot redesign — identity, tone, role-aware welcome, citations popover, focus + keyboard, non-modal | | git |
| 2026-11-01 | a3fbe564 | refactor(theme): complete the deferred cold-slate sweep — 4 highest-impact classes to CSS vars | | git |
| 2026-11-01 | ee571ea2 | refactor(theme): finish the slate/gray sweep — remaining token swaps (text/border/bg gray shades) | | git |
| 2026-11-01 | 15d8a1d8 | fix: emo role routing + 4 dead-column SQL bugs found by the smoke harness | | git |
| 2026-11-01 | 8f4b8995 | fix: close out the last 11 failing roles — 4 missing API routes + 500s | | git |
| 2026-11-01 | e23c1824 | fix(audit): production & UX review — P0 blockers + P1 fixes | | git |
| 2026-11-01 | 73e24acd | fix(gate-desk): mark layout branch as client component | | git |
| 2026-11-01 | d66d8731 | fix(gate-desk): move layout client branch into its own 'use client' file | | git |
| 2026-11-01 | 88978cea | fix(operator-desk): remove Gate Restricted toast freeze + fix feature-action harness auth | | git |
| 2026-11-01 | 08b95e01 | fix(operator): harden the gate kiosk against login-desk flicker & dead UI | | git |
| 2026-11-01 | d8d5692e | feat(consoles): complete role console independence + blueprint Phase 2 | | git |
| 2026-11-01 | e2fe8135 | fix(operator): gate kiosk — remove floating-bot overlap, close-button destination, camera instant-open | | git |
| 2026-11-01 | 0b2a48e2 | fix(operator): remove duplicate manual-entry button from kiosk decision bar | | git |
| 2026-11-01 | 76f2acd5 | feat(operator): wire recommendation engine into the gate desk + /operator login landing | | git |
| 2026-11-01 | 7cc664f3 | feat(gate): A1 mode/lockdown banner + recommend wiring tests; ship 4/5/7 | | git |
| 2026-11-01 | de0beab3 | feat(student): home as status (5 cards) + full Tier 1-4 work order | | git |
| 2026-11-01 | 319188a2 | Multi-role work order (paste_34): home=queue swap, shells, authz, mess, dead code | | git |
| 2026-11-01 | ca8d6f6e | O8-O12 operator wiring + S3/S9 student fixes | | git |
| 2026-11-01 | 6871c3c2 | Bo1 digest boards, S7/S8 student, B2/D4/D5 deploy hygiene | | git |
| 2026-11-01 | 069024da | Verify feature-action selectors after home/queue consolidation | | git |
| 2026-11-01 | e8d96d40 | Fix dead UI links: /principal/approvals deep-link ?ticket= wired into ApprovalsView; _retention widgets point at /principal/approvals; vice-principal pending-approvals redirect chain fixed | | git |
| 2026-11-01 | 61a1ab41 | UI fixes: a11y contrast (login/help/about), a11y redirect test, ui-smoke 429 filter, ui-all-roles creds, dead links (28→0), /principal/approvals deep-link | | git |
| 2026-11-01 | 2e6a316d | Fix user creation RLS bug + add ops-sweep harness: createUser upsert now runs as gate_app with app.current_role=sysadmin so trg_sync_primary_role's user_roles INSERT passes RLS WITH CHECK; withTransaction gains SET ROLE gate_app; poolQuery gains optional context; new scripts/ops-sweep.ts covers all 19 roles end-to-end (login, pages, operational APIs, RBAC negatives) | | git |
| 2026-11-01 | 9cb174f8 | Fix student write paths (permissions/meal-opt-out/anti-ragging) RLS: use withTransaction with SET ROLE gate_app + GUC context; meal_opt_outs_auth_all policy TO gate_app+authenticated; permissions INSERT correct column count | | git |
| 2026-11-01 | 2d74429b | HOD access to /api/students list (roster view); add ui-student-hod Playwright suite (53 checks: 30 student pages + 14 HOD pages + console-error + RBAC) | | git |
| 2026-11-01 | 524833b8 | Principal approval workflow: fix escalate+approve no-op RLS writes (supabase service-client UPDATEs were silently 0-row); applyEscalateUp and [ticket] PATCH now use withTransaction with requester_user_id GUC + rowCount detection | | git |
| 2026-11-02 | fa5a6687 | Fix mobile horizontal overflow: clamp content wrappers + overflow-x-hidden on SafeAreaAppShell + 32 approver console pages | | git |
| 2026-11-02 | f5cfb010 | Fix ui-interactive.spec.ts selectors to match actual DOM structure | | git |
| 2026-11-02 | 8653ea86 | Fix broken routes: /principal/approvals/pending, /caretaker/complaints, /guardian/* aliases, remove stale role-inventory entries | | git |
| 2026-11-02 | 29db065d | Fix RLS write gaps + audit constraint + mess days + role promotion | | git |
| 2026-11-02 | e13b3f57 | mess days: upsert on duplicate (meal_date,day_type) — return 409 instead of 500 | | git |
| 2026-11-02 | 5da32d23 | Month-six production resilience | | git |
| 2026-11-02 | 419eede5 | Never-overflow discipline: bounded resources, schema invariants, CI gates | | git |
| 2026-11-02 | 04cc4cae | Audit constraint round 2: register 9 missing src/lib actions (full rebuild) | | git |
| 2026-11-02 | e8348fb8 | Tier 2 approval gate: operator_actions ledger + UI + executor + worker listener | | git |
| 2026-11-02 | b195d82f | Autonomous SRE: predict + decide + learn phases (OBSERVE -> PREDICT -> DECIDE -> ACT -> LEARN) | | git |
| 2026-11-02 | 91248c80 | Actor branches: raise_pool_size + extend_disk for autonomous SRE ACT phase | | git |
| 2026-11-02 | 5e1d36db | Fix apply-operator-action.sh path in worker auto-exec loop | | git |
| 2026-11-02 | 087e6f05 | Incident Response & DR layer: kill switches, escalation ladder, /status fallback, drills, runbooks, handover | | git |
| 2026-11-02 | bed98494 | DR fix: users.login -> users.login_identifier + scope all automation_controls columns | | git |
| 2026-11-02 | 4d433d4a | DR: split automation-controls PATCH into [id]/route.ts (Next.js dynamic segment) | | git |
| 2026-11-02 | 554f6628 | DR: [id] PATCH route uses req.url (matches actions/[id] pattern) | | git |
| 2026-11-02 | 6f431daf | DR: restore GET export on automation-controls index (lost in trim) | | git |
| 2026-11-02 | 85975021 | DR fixes: RLS policies for gate_app (escalation_contacts + status_updates), audit constraint round 3 | | git |
| 2026-11-02 | 226834b9 | Autonomous SRE + DR + post-recovery verification: complete the build | | git |
| 2026-11-02 | 4417d89d | Post-recovery verification: fix L1/L7/L9 + register schema_migrations 20270105000006 | | git |
| 2026-11-02 | 83ada730 | Autonomous SRE: fix 3 production bugs + wire backup-age signal | | git |
| 2026-11-02 | 2b753e7b | fix(useApi): stable request callback identity — kill infinite fetch loop on /sysadmin/actions | | git |
| 2026-11-02 | 1b2f966f | fix(build): generic post/put/get/del in useApi + type PermissionsResponse | | git |
| 2026-11-02 | b9617b68 | fix(sysadmin/actions): independent per-endpoint fetches (Promise.allSettled) | | git |
| 2026-11-02 | 10e7404f | test: add sysadmin role to ui-all-roles-full suite | | git |
| 2026-11-02 | 48ee0015 | fix(verify-post-recovery): L9 SSE + L4-L5 login use admin creds | | git |
| 2026-11-02 | 18daf0e4 | test(ui-all-roles): retry empty-body read under parallel-suite load | | git |
| 2026-11-02 | 16f23d51 | fix: GitHub Actions workflow failures | | git |
| 2026-11-02 | 12bbee2e | fix: gitleaks CLI download — use latest release tag dynamically | | git |
| 2026-11-02 | eee5a86b | fix: gitleaks false positives, pin v8.30.1, fix supabase_admin password | | git |
| 2026-11-02 | 8ad097bd | fix: role-scoping check exempts api_metrics; fix check-migrations _DB_USER | | git |
| 2026-11-02 | 5de8e153 | fix: check-migrations.sh *** bug + infra guardrail CLOUDFLARE_TUNNEL_TOKEN | | git |
| 2026-11-02 | 2ced72a5 | fix: check-migrations.sh line 123 — replace redacted ${PSQL[@]} with literal string | | git |
| 2026-11-02 | 65f5c75b | fix: migration 20261010120000 ALTER ROLE PASSWORD syntax error | | git |
| 2026-11-02 | 8738105c | fix: verify-workflows postgres user + add missing corrected_by_scan_id column | | git |
| 2026-11-02 | bad8d1f2 | fix: verify-workflows DATABASE_URL password was written as literal *** (redaction artifact) | | git |
| 2026-11-02 | f55b4dc5 | fix: use POSTGRES_USER=supabase_admin in verify-workflows; guard SLA index | | git |
| 2026-11-02 | 63831644 | fix: idempotent trigger creation in schema.sql; SLA index handles table rename | | git |
| 2026-11-02 | 9bda86cd | fix: idempotent RLS policies in schema.sql; SLA index guard checks relkind | | git |
| 2026-11-02 | e7bf8a6a | fix: 20261030000001 guard read/read_at migration with column existence checks | | git |
| 2026-11-02 | 6782f2d8 | fix: 20261030000004 drop+recreate permission_requests view instead of CREATE OR REPLACE | | git |
| 2026-11-02 | 363cf74b | fix: refresh_students_view + hardening view — drop+recreate instead of CREATE OR REPLACE | | git |
| 2026-11-02 | 60c9055f | fix: sms_queue migration — add missing provider_message_id column | | git |
| 2026-11-02 | e52423dd | fix: approver_contract_repair — bare DROP/ADD CONSTRAINT needs ALTER TABLE prefix | | git |
| 2026-11-02 | a4467058 | fix: is_admin param rename — DROP+CREATE instead of CREATE OR REPLACE | | git |
| 2026-11-02 | ba560d0f | fix: is_admin — keep original param name p_uid, no DROP | | git |
| 2026-11-02 | b2a63f66 | fix: audit constraint — add CANARY_TRIPWIRE_SENTINEL to 20261027000000 | | git |
| 2026-11-02 | 8af2e95b | fix: complaint_audit_actions — RAISE NOTICE cannot take a bare second argument | | git |
| 2026-11-02 | bed8229c | fix: permissions_gate_app_policy — NEW. in DO block must be inside EXECUTE string | | git |
| 2026-11-02 | 69d5ac23 | revert: restore original src/ files — workflow-only fixes per user instruction | | git |
| 2026-11-02 | 12b7958c | fix: permissions_gate_app_policy — guard DO block on requester_user_id column existence | | git |
| 2026-11-02 | 5b69d9ab | fix: permissions_gate_app_policy — RLS policy expressions don't support NEW pseudo-record | | git |
| 2026-11-02 | 69235471 | fix: audit_actions_dr + round3 — expand constraint to full 171/182-action set | | git |
| 2026-11-02 | fe8cb827 | fix: migration count check — stale self-record version + legacy filename handling | | git |
| 2026-11-02 | 57078e7c | fix: check-audit-constraint — honor DATABASE_URL (CI service containers) | | git |
| 2026-11-02 | c555bc56 | fix: round3 audit constraint — restore 'test_sv' to action set | | git |
| 2026-11-03 | 0a80dd27 | revert: restore database/, scripts/, .gitleaks.toml to base state | | git |
| 2026-11-03 | 368f3cf5 | security: CSRF mutation guards, RLS write discipline, cron auth, workflows | | git |
| 2026-11-03 | 42233d04 | remove stray gitleaks binary + report from repo | | git |
| 2026-11-03 | 2e8afa06 | fix(schema): idempotent trigger creation in schema.sql | | git |
| 2026-11-03 | 90a159d7 | fix(schema): make schema.sql fully idempotent + ON_ERROR_STOP=1 in verify | | git |
| 2026-11-03 | 3c0e5968 | chore: fix stale comment in verify-workflows bootstrap | | git |
| 2026-11-03 | 69b6cfbb | fix(schema): policies use DROP-first (CREATE POLICY has no IF NOT EXISTS in Postgres) | | git |
| 2026-11-03 | 297a1ff7 | fix(tests): gate jest roots, mutation-guard null-safety, no-tabs assertions | | git |
| 2026-11-03 | b9d67c56 | fix(schema): drop-guard the 22 aligned CREATE POLICY lines | | git |
| 2026-11-03 | 278e69cc | fix(ci): verify-workflows — keep supabase_admin, documented entrypoint quirks | | git |
| 2026-11-03 | 6c7daaf7 | ci(verify): supabase_admin DDL grants documented + schema load verified | | git |
| 2026-11-03 | 19ec1096 | fix(migrations): make all 184 migrations replay idempotently under ON_ERROR_STOP=1 | | git |
| 2026-11-03 | a617d737 | fix(metrics): document role-scoping exemption for Prometheus scrape endpoint | | git |
| 2026-11-03 | 5e125dcd | fix(checks): CI-mode support for audit constraint + migration replay gates | | git |
| 2026-11-03 | 48013b70 | fix(rls-check): CI-mode skip for check-rls-enforcement.sh | | git |
| 2026-11-03 | 03e6eb25 | Batch I — Ops, Observability & The Runbook | | git |
| 2026-11-03 | 3cad8b28 | I7 — incident runbook: append the Batch I sections to RUNBOOK.md | | git |
| 2026-11-03 | 667f5d8e | Merge fix/batch-i-ops: Batch I — Ops, Observability & The Runbook | | git |
| 2026-11-03 | 464758e8 | Batch J — security chaos drills: evidence over assertion | | git |
| 2026-11-03 | 2157f211 | Merge fix/batch-j-drills: Batch J — security chaos drills (evidence over assertion) | | git |
| 2026-11-03 | b0f5c1fc | Batch K — cutover memo: go/no-go, runbook, hypercare, comms, operator card, DPDP pack, 30-day watch list | | git |
| 2026-11-03 | af4ae4fb | Merge docs/batch-k-cutover-memo: Batch K — cutover document set | | git |
| 2026-11-03 | 2dfc5c9c | Batches L-M: production readiness — UI smoke-creds fix, role sweep 387/388, J2 rearm routes, CI probes | | git |
| 2026-11-03 | 99dc71d7 | Batch L — future-proofing layer (MFA, CSP, CVE-2025-29927, supply chain, LLM guards, zero-trust, PQC, Falco) | | git |
| 2026-11-03 | 91ae7cb9 | L2/L3 follow-up: strict-dynamic CSP in next.config, faculty-scoped /api/students, verify-all-roles 404 filter | | git |
| 2026-11-03 | 23e77f12 | Smoke-creds DB sync: all 23 roles login-verified, STAFF role gets dedicated login | | git |
| 2026-11-03 | 234ad715 | CSP: remove static Caddy CSP baseline — edge middleware is the single CSP source | | git |
| 2026-11-03 | 9c8c0dc3 | Sweep: align role-inventory roots with post-login destinations, inject token into localStorage | | git |
| 2026-11-03 | b174d7f5 | Sweep login: retry navigation up to 3x (checkSession race on first load) | | git |
| 2026-11-03 | 03b1b32f | CSP: theme-flash inline script now carries the per-request nonce | | git |
| 2026-11-03 | 15a7060a | Batch M: compensating controls M1-M6 | | git |
| 2026-11-04 | 1b4afbf3 | Batch M follow-up: sweep seeds device_id cookie into Playwright context | | git |
| 2026-11-04 | 6135de0b | Batch M fix: Caddy loopback X-Forwarded-Proto breaks M4 device binding | | git |
| 2026-11-04 | b3ba8ba2 | Batch M follow-up: M4 device-binding hex-equality + sweep cookie seeding | | git |
| 2026-11-04 | 09e309f7 | Part 6: session family lifecycle + file upload path hardening | | git |
| 2026-11-04 | d67a6b76 | Fix legacy MFA trigger: two_factor_enabled column dropped in 20261216 but trigger function left in place | | git |
| 2026-11-04 | fd12a6fa | Part 6 follow-up: refresh route 401 after reuse (not 503) | | git |
| 2026-11-04 | 2b5a3deb | Part 6 follow-up: type-correct error objects in file-signature, refresh route type-check fix | | git |
| 2026-11-04 | f5381c39 | fix: unsupportedFile() must throw, not return (never return type) | | git |
| 2026-11-04 | d614d3e0 | Part 6: reuse path swallows audit errors (family already revoked), simplify outer catch | | git |
| 2026-11-04 | 3c943132 | Part 6: defer reuse-path audit write outside the rotation transaction | | git |
| 2026-11-04 | 0446f95f | UI audit fixes 1-9 + mobile batch: | | git |
| 2026-11-04 | ce264239 | UI audit round 2 — dead links, shared components, CSP nonce fix | | git |
| 2026-11-04 | d194046e | CSP: remove the static next.config header — the middleware is the single CSP source | | git |
| 2026-11-04 | eea09b75 | middleware: add /gate to matcher + protected prefixes; x-nonce on all HTML routes | | git |
| 2026-11-04 | be91f14b | drop the throwaway overflow-diagnose spec (diagnostic-only, not a CI test) | | git |
| 2026-11-04 | b0a49d75 | bug-fix sweep: 4 failing gate tests + store façade contract | | git |
| 2026-11-04 | 2ae6b283 | lint sweep: 0 ESLint errors + 4 real latent-bug fixes | | git |
| 2026-11-04 | d45448c6 | interactive polish (hardlight Phase 3) + eslint auto-fix sweep | | git |
| 2026-11-04 | d7bb09fb | new interactive elements: LiveEventToaster + LiveEventsPanel (SSE → toast + overview widget) | | git |
| 2026-11-05 | edb5d4e3 | lint sweep part 1: remove dead import specifiers + normalize broken import lines | | git |
| 2026-11-05 | 09e95286 | lint sweep part 2: catch-param removals + unused single-imports (26 warnings) | | git |
| 2026-11-05 | 80ac8a3a | lint sweep part 3: strip unused useState/useRef second-element + object-destructure fields | | git |
| 2026-11-05 | b0327f4f | revert broken part-3 lint commit; restore 09e95286 tree verbatim | | git |
| 2026-11-05 | e62f316e | lint sweep part 3 (redone): unused useState-pair elements removed correctly | | git |
| 2026-11-05 | e127a75e | lint sweep part 4: underscore-prefix unused params + destructure fields + dead locals (182) | | git |
| 2026-11-05 | efbb4221 | lint sweep part 4 (corrected): underscore-prefix unused params, delete unused typed destructure fields, prefix dead locals | | git |
| 2026-11-05 | fdcd2f77 | lint sweep part 4b: remove unused fields from typed object-destructure bindings (16) | | git |
| 2026-11-05 | ad3abd21 | lint sweep part 5: restore broken single-element useState tuples + final unused-var pass | | git |
| 2026-11-05 | 571d8908 | lint config: accept _-prefixed unused vars + ignore rest siblings | | git |
| 2026-11-05 | d109bc66 | lint sweep part 6: delete genuinely-dead unused locals/interfaces (24) | | git |
| 2026-11-05 | bd36a07b | lint sweep part 7: unused-param destructure-prop renames, done correctly | | git |
| 2026-11-05 | 6f78162c | lint sweep part 8: delete genuinely-dead unused locals/functions/imports (35) | | git |
| 2026-11-05 | c7ae450e | lint sweep part 9: fix all no-unescaped-entities (32) + prefer-const (3) | | git |
| 2026-11-05 | bf7cd1d1 | lint sweep part 10: router.replace() for .href= navigation, name apiResponse export, split health page into server+client | | git |
| 2026-11-05 | 93da3a6f | lint sweep part 11: clean up stale eslint-disable directives + fix 'use client' directive placement | | git |
| 2026-11-05 | 6dd71ded | lint: drop now-unneeded no-unused-vars from 2 file-wide disables | | git |
| 2026-11-05 | 7f566a29 | lint sweep part 12: safe unused-var deletions (66) + 12 broken useState-tuple restorations | | git |
| 2026-11-05 | c1ccdc2b | lint sweep part 13: delete 43 more genuinely-dead unused locals/functions/interfaces (refs-verified) | | git |
| 2026-11-05 | f21051fc | lint sweep part 13 (final): fix 3 false-positive deletions, verify-pass+GlassContext intact | | git |
| 2026-11-05 | b0b4240a | lint sweep part 14: 14 more safe unused-var fixes + 3 false-positive deletions repaired | | git |
| 2026-11-05 | 3c5b4e7c | lint sweep part 15: clear catch-binding no-explicit-any cluster (183 sites) + add src/lib/err-msg.ts helper | | git |
| 2026-11-05 | f0b2d955 | lint sweep part 16: 9 more safe unused-var fixes (imports/pairs/destructure/params) | | git |
| 2026-11-05 | ae3ecbe4 | lint sweep part 17: restore 'use client'; to line 0 in 75 files | | git |
| 2026-11-05 | f838baac | lint sweep part 18: remove 3 stale blanket eslint-disable directives (bulk/commit, bulk/validate, me/export) | | git |
| 2026-11-05 | 1deca821 | lint sweep part 19: fix 30 more unused-vars one site at a time (unused 47 -> 17) | | git |
| 2026-11-05 | 31ae3764 | lint sweep part 20: clear no-unused-vars to ZERO; 1003 -> 994 total | | git |
| 2026-11-05 | 1f3084e6 | lint sweep part 21: clear 11 react-hooks/refs warnings (moved render-time ref syncs into useEffect) | | git |
| 2026-11-05 | bb2f9b00 | lint sweep part 22a: postgres.ts no-explicit-any 56 -> 44 (safe subset, per-site) | | git |
| 2026-11-05 | 54858b6e | lint sweep part 22b: postgres.ts no-explicit-any 44 -> 23 | | git |
| 2026-11-05 | 427ab75a | lint sweep part 22c: postgres.ts 23 -> 9 any + gate-schedules repo cleanup | | git |
| 2026-11-05 | 0727f974 | lint sweep part 23: Scanner.tsx no-explicit-any 12 -> 0 | | git |
| 2026-11-05 | cfd3da07 | lint sweep part 24: students/stats/route.ts no-explicit-any 11 -> 0 | | git |
| 2026-11-05 | 9152317f | lint sweep part 25: permissions/[ticket] route + amend route no-explicit-any 9 -> 0 | | git |
| 2026-11-05 | 1388d30e | lint sweep part 26: system/config route (8) + HumanPulseDot (8) no-explicit-any -> 0 | | git |
| 2026-11-05 | 77ada0ae | lint sweep part 27: ScanConfirmation (9) + OperatorCamera (9) + UserManagement (7) no-explicit-any -> 0 | | git |
| 2026-11-05 | 9b1a344e | lint sweep part 28: auth/bootstrap (6) + gate/devices (11) + lib/health (7) no-explicit-any -> 0 | | git |
| 2026-11-05 | 0743c97c | lint sweep part 29: staff-register (7) + student-register (7) no-explicit-any -> 0 | | git |
| 2026-11-05 | 673ad907 | lint sweep part 30: workers/shifts (6) + gates (5) + mess/preference (5) no-explicit-any -> 0 | | git |
| 2026-11-05 | 0cd0b5ff | lint sweep part 31: feedback (4) + [ticket]/biometric (4) + permissions/approved (5) + vp/dashboard (4) no-explicit-any -> 0 | | git |
| 2026-11-05 | c9c3aa6c | lint sweep part 32: CsvValidationPreview x2 (12 total) + admin/students/import page no-explicit-any -> 0 | | git |
| 2026-11-10 | 18f3d6b5 | fix(critical-5): route conflict, prometheus scrape, falco no-op, mess hydration, MFA trigger | | git |
| 2026-11-10 | 0c769cc6 | fix(rbac/audit): RBAC stage leak, gate root, unclaimed routes, dup nav, image pins | | git |
| 2026-11-10 | 29887ccc | prod hardening: redis upgrade, cloudflared pin+non-root, Caddy body cap, fake-device guard, R23/dvh/className sweep | | git |
| 2026-11-10 | e78f5d54 | ci: add Trivy + compose security + Falco rules CI jobs | | git |
| 2026-11-10 | 71eb456b | prod hardening round 2: k8s RBAC+secctx, redis 7.4, postgres conf, Trivy CI | | git |
| 2026-11-10 | ad3486e4 | fix(permissions): HOD role stage scoping in GET queue | | git |
| 2026-11-10 | 1a4bfb61 | feat(enrollment): Telegram deep-link identity verification with hard phone gate | | git |
| 2026-11-10 | 63ee9693 | ci: add check-rls-force.sh gate (RLS owner-bypass audit) | | git |
| 2026-11-13 | af14a79d | fix: remove unavailable images, fix Caddy 3 syntax, add unslop-ui scanner | | git |
| 2026-11-13 | 6243ae76 | fix(ui): replace 15,075 raw hex/arbitrary/palette values with design tokens | | git |
| 2026-11-13 | 75fe1807 | fix(websocket): move IncomingWSMessage type to module scope | | git |
| 2026-11-13 | f3bfb3c5 | fix(websocket): type-safe status/severity conversion for incoming WS messages | | git |
| 2026-11-13 | 4d2b0b18 | fix(websocket): correct GateStatus values (entry/exit/idle/warning) | | git |
| 2026-11-13 | 37c7e393 | fix(rate-limit): resolve Redis type mismatch + null safety | | git |
| 2026-11-13 | 0d7fae35 | fix(icon): hex with unslop-ignore + update baseline for documented exception | | git |
| 2026-11-13 | 250963de | fix(og-image): replace CSS vars with hex in ImageResponse context | | git |
| 2026-11-13 | e5e753f6 | fix(migration): replace broken string manipulation with quote_literal | | git |
| 2026-11-13 | edd2d762 | docs(unslop): add audit report with baseline breakdown and fix history | | git |
| 2026-11-14 | b6670ae9 | docs: add UX audit setup guide + k6 load test script | | git |
| 2026-11-14 | ce1fecc0 | fix(admin/overview): UX quick wins from audit | | git |
| 2026-11-14 | 8aa99618 | test(load): k6 load test results — 200 VUs, 675 RPS, 0 errors | | git |
| 2026-11-14 | b21ca95b | test(security): crash + hack + multi-role RBAC test suite | | git |
| 2026-11-14 | fec1466d | feat(admin/users): build GET/POST /api/admin/users endpoint | | git |
| 2026-11-14 | bbcccccc | fix(home): un-hide S:0 streaming wrapper to fix black screen | | git |
| 2026-11-14 | 444fd2ec | chore(ui): one-pass unslop — reclassify noise, codemod tokens, shrink baseline | | git |
| 2026-11-14 | 2fbb7555 | perf(ui): Graphite Canvas single-theme performance pass | | git |
| 2026-11-14 | 7f02d9ec | chore(ui): drive unslop-ui to literal zero | | git |
| 2026-11-14 | fe8d86f9 | fix(perf): S:0 streaming wrapper — remove the unhide script; document CSP block | | git |
| 2026-11-14 | ee323390 | fix(perf): S:0 streaming wrapper + opacity-0 SSR on home; gate nonce on / | | git |
| 2026-11-14 | 6fccd7c3 | fix(csp): serve CSP via meta tag so strict-dynamic is self-consistent | | git |
| 2026-11-14 | 2d7fca09 | fix(csp): S:0 unhide path — serve CSP via meta tag + SSR-safe motion | | git |
| 2026-11-14 | 8de2c007 | fix(csp): static-page CSP fallback — drop strict-dynamic when nonce is empty | | git |
| 2026-11-14 | dfe61122 | fix(csp): remove meta tag — response header is the sole CSP source | | git |
| 2026-11-14 | 5c609b04 | fix(csp): drop strict-dynamic — 'self' is inert under strict-dynamic, blocking every static chunk | | git |
| 2026-11-14 | b6885dbf | fix(perf): S:0 unhide inline script — hero paints without hydration | | git |
| 2026-11-14 | 386655d7 | fix(csp): add 'unsafe-inline' to script-src + S:0 unhide without nonce | | git |
| 2026-11-14 | e5ab1783 | fix(csp): drop nonce from script-src — 'unsafe-inline' covers inline scripts | | git |
| 2026-11-14 | 08b93e0d | fix(csp): split CSP by route class — strict-dynamic on authenticated, relaxed on public | | git |
| 2026-11-14 | 5ed2cd89 | fix(csp): shrink PUBLIC_PATHS to home only; delete S:0 unhide; add CSP-paint tests | | git |
| 2026-11-14 | 7b0be335 | fix(ci): restore CSP guard, fix CSRF gap, prod-like Playwright harness | | git |
| 2026-11-14 | cd6d531b | ops: deploy rollback + systemd cooldown for gate-monitor-poller | | git |
| 2026-11-14 | 94277a6a | ops: add rollback path test (deliberate-break verification) | | git |
| 2026-11-14 | 1cffe148 | test(a11y): triage results — 3 light-theme contrast violations on public pages | | git |
| 2026-11-14 | 16861e1f | fix(a11y): home page contrast — surface-card white bg was overriding dark home bg | | git |
| 2026-11-14 | eccff8da | test(csp-paint): filter Cloudflare-edge-injected beacon from CSP violation count | | git |
| 2026-11-15 | 5056b5a2 | fix(operator-desk): resolve 20-persona synthetic UX findings on the gate scan flow | | git |
| 2026-11-15 | 85c349bd | fix(operator-desk): second tier of synthetic-UX findings — banner stack, confirmation, labels | | git |
| 2026-11-15 | 6a61da88 | fix(operator-desk): third tier — unblock manual entry, correct lockdown claims | | git |
| 2026-11-15 | 955a6aeb | fix(operator-desk): fourth tier — actionable path during campus lockdown | | git |
| 2026-11-15 | dbe305ec | fix(operator): lookup + transactions — label clarity and empty-state CTAs | | git |
| 2026-11-15 | 2996a536 | fix(alerts): role-gate the LiveEventToaster endpoint + add supervisor to role-tier map | | git |
| 2026-11-15 | c411f1f5 | fix(student): surface curfew status on dashboard + daily attendance breakdown; add capture-storage-state script + robust ux-swarm auth seed | | git |
| 2026-11-15 | 83be45d1 | fix(student-nav): move Attendance from Permissions to Campus (semantic); dedupe nav | | git |
| 2026-11-15 | d105d8bf | fix(admin-overview): un-mangle hover classes, restore missing Suspense wrapper + PageLoading fallback | | git |
| 2026-11-15 | 83d4f476 | feat(admin): scan-exceptions review page + /api/admin/exceptions (all-gate flagged/denied/manual/correction scans); wire into overview QuickActions | | git |
| 2026-11-15 | cef04eaf | feat(admin): add Scan Exceptions to admin sidebar (Command category) for discoverability | | git |
| 2026-11-15 | 097d1186 | fix(swarm-capture): MFA gate check URL-only (was false-firing on dashboard 'verify' text) | | git |
| 2026-11-15 | 53a7bfa0 | fix(ui): global mangled-Tailwind sweep (hover:/focus:/variant prefixes + textalert/bgalert tokens), AuthGuard/AppLoadingScreen status states, staff check-in label, OIE/faculty nav labels, notification dedup | | git |
| 2026-11-15 | db253077 | fix(supervisor): EscalationsView $h.map crash — guard .map on array + normalize student_name; caretaker panel used wrong root (/hostel vs /caretaker) | | git |
| 2026-11-15 | 0fa66c66 | fix(permissions): exam_branch may view oie exam stage (RBAC) + supervisor EscalationsView .map crash + mangled Tailwind sweep | | git |
| 2026-11-15 | d449e904 | docs: ux-swarm per-role panel results + findings/status (20 roles, fixes + open items) | | git |
| 2026-11-15 | f0e889e5 | fix(operators): transactions indefinite-spinner guard — 8s slow-loading indicator + Retry (clears panel's top finding) | | git |
| 2026-11-15 | 5f86cf28 | feat(approver): DataTable onRowClick affordance — approver list rows now open detail sheet (principal fix); mfa_required off on 4 flagged roles (DB) | | git |
| 2026-11-15 | a5ed9c05 | docs: mfa-off on 4 roles + vice_principal/principal/sysadmin panel results | | git |
| 2026-11-15 | f447c5c3 | docs: final per-role panel results + post-fix status + hostel_manager note | | git |
| 2026-11-15 | 7c8d9cc0 | fix(operator): notification badge invisible — dropped .surface-card (white bg) that overrode bg-action-danger; now rounded-full danger pill | | git |
| 2026-11-15 | b6a368e1 | fix(notifications): drop .surface-card white-bg override on unread-count badges (operator, principal, shared) — white-on-white invisible badge | | git |
| 2026-11-15 | 4ea01307 | fix(a11y): darken sub-WCAG pale accent text (cyan/rose/sky/emerald/amber 200-300 → 600/700) across 47 files — clears low-contrast on light surfaces (impeccable detector gate) | | git |
| 2026-11-15 | 9721cdfb | fix(admin): tighten Command-Overview copy to kill the 10% straggler ('management.' orphan word) | | git |
| 2026-11-15 | aaa89667 | chore(design): add Impeccable anti-slop detector gate (CDP live-console sweep) + record findings; docs: detector gate results | | git |
| 2026-11-15 | 985c30db | sec(sca): next 16.3.8->16.4.1 (fix CRITICAL RCE/DoS) + nodemailer 6->10.5.0 (fix 5 HIGH SSRF/DoS) + source-map-js override 1.2.2 — trivy now 0 HIGH/CRITICAL | | git |
| 2026-11-15 | bc1d5096 | sec(secrets): add gitleaks allowlist (suppress 21 benign anon/JWT/CI findings → exit 0); add release-evidence package (trivy 0 HIGH/CRITICAL, gitleaks history clean) + k6/ZAP gate scripts + go/no-go doc | | git |
| 2026-11-15 | 69fbc9f6 | sdlc(gate6): assemble human sign-off evidence package (all 6 gates, commit bc1d5096, status PENDING_HUMAN) | | git |
| 2026-11-15 | 73f726f1 | docs(gate5): all Tier-1 green (SCA+secrets+SAST-proxy+migration+ops+smoke); go/no-go = CONDITIONAL GO; human-only items = k6-load + ZAP-DAST (prod, no staging) + gate-6 sign-off; refresh gitleaks-history artifact | | git |
| 2026-11-15 | c851113b | load(k6): fix 5 latent defects so the gate script actually runs — classic 'stages' ramp (this k6 v0.54 build rejects the V2 scenarios/steps/vus blocks), drop startDelay, txt summary as string (not func), guard checks.values. Verified end-to-end on a local target: runs to 100%, zero exceptions. | | git |
| 2026-11-15 | 92a220cd | fix(ops): batch remediation — 23 findings (#335) | | git |
| 2026-11-15 | 857bd363 | sec(sast): add semgrep SAST gate (auto ruleset, 6 verified-FP families suppressed) — 0 findings, exit 0; save post-exclusion artifact | | git |
| 2026-11-15 | 33b4bff0 | gate5/6: SAST now PASS (semgrep 16 FPs reviewed+suppressed, 0 findings); k6 verified-runnable; all Tier-1 green; go/no-go = CONDITIONAL GO (human-only: prod k6-load + ZAP-DAST + gate-6 sign-off) | | git |
| 2026-11-15 | 64243da0 | test(gate): polyfill web-fetch globals (Request/Response/Headers/FormData) in jest node env via undici devDep — fixes 'Request is not defined' that blocked the refresh-grace-reuse suite (test-env gap, not a prod bug) | | git |
| 2026-11-15 | 3b65ed01 | test(gate): shared web-globals shim (codec+stream stage then undici fetch stage) — installs TextEncoder/TextDecoder/ReadableStream/Blob/fetch globals Jest sandboxes out; unblocks 18 jsdom suites + refresh-grace-reuse that failed on 'Request/TextEncoder/ReadableStream is not defined'. test-env shim only. | | git |
| 2026-11-15 | 43e3806f | fix(approver): remove caretaker/home's redundant page-level AuthGuard (identical to role layout guard — pure dedup, no access change; the 3 stricter page guards stay, see review); add reduced-motion-safe tactile button-press physics to globals.css | | git |
| 2026-11-15 | 5be5e805 | test(a11y): add live computed-contrast/invisible-text/borderless-control audit spec (/ + /login, both themes) — result: 0 genuine defects on the entry flow (2 /login sub-AA hits are audit FP, axe passes); record in release-evidence. No UI patch needed. | | git |
| 2026-11-15 | e760fff0 | fix(verify-all-roles): make the role walk resilient to transient goto stalls — a stalled domcontentloaded under concurrent prod load no longer crashes main() and marks every remaining leaf broken; gotoRetry (3× backoff) guards the seed/boot gotos, and a hard login throw records that role's leaves and continues. Test-harness robustness only; prod is fast (curl /login ~0.3s). | | git |
| 2026-11-16 | 8d70232f | fix(compose): remove stray comment lines breaking YAML parse | | git |
| 2026-11-16 | 419060db | fix(postgres): remove read-only bind mounts causing chown crash-loop | | git |
| 2026-11-16 | 47be3acf | feat(telegram): isolate telegram bot to dedicated DB (telegram_bot) | | git |
| 2026-11-16 | b20121f2 | fix(alertmanager): configure webhook token for Telegram alert bridge | | git |
| 2026-11-16 | 31df9080 | Add Telegram bot integration: verify codes, user profiles, sysadmin bot page, batch sync | | git |
| 2026-11-16 | 3d93c9b2 | Security hardening: identity-bound Telegram verification for all roles | | git |
| 2026-11-16 | 6fbd2430 | Add role-based resource commands to Telegram bot | | git |
| 2026-11-16 | 49f555a6 | Expand bot to 33 commands + interactive inline menus for all roles | | git |
| 2026-11-17 | 54a8fbcd | Add all 33 commands to webhook dispatch roleCmds list | | git |
| 2026-11-17 | bbcc40c2 | Add /faculty to roleCmds dispatch list | | git |
| 2026-11-17 | 9e6b2fdd | Add ShakeDetector: auto-file T1 bug complaint on phone shake | | git |
| 2026-11-17 | 8eb0fc90 | Add /audit to roleCmds dispatch + fix missing bot role fallbacks | | git |
| 2026-11-17 | 916b9093 | Add class_student_counts counter table + indexes for class queries | | git |
| 2026-11-17 | 57247cbc | Fix migration 20270112000001: make trigger recreation idempotent | | git |
| 2026-11-17 | b39fbd7c | Add academic_status mapping for suspended/debarred/lateral students | | git |
| 2026-11-17 | 3f810b25 | Add docs/ROLE_OPERATIONS.md + polish academic-status UI gate-clean | | git |
| 2026-11-17 | 7698f705 | Add docs/JNTUH_CEJ_ROLE_HIERARCHY.md: entity-aligned role model | | git |
| 2026-11-17 | 13b1d70a | Add docs/AUTONOMOUS_OPERATIONS.md: automation + resilience layer | | git |
| 2026-11-17 | 1ace14d7 | Phase 0 entity foundation + two-person status rule + role expansion | | git |
| 2026-11-17 | 2efaf9c7 | STEP 3: implement the 60+ missing role operations + bot commands | | git |
| 2026-11-17 | 2be2a86b | STEP 4.1 + STEP 5: delegation-aware auth + 4 Phase-1 bounded agents | | git |
| 2026-11-17 | 7c1311d2 | Happy-birthday notification: in-app + Telegram, once per year | | git |
| 2026-11-17 | bf4e6481 | Fix birthday notification recipient_type to 'user' (DB CHECK) | | git |
| 2026-11-17 | fa3a8f49 | Fix agent cron routes: real table names, Ed25519 signing, UUID insert | | git |
| 2026-11-17 | 8b2f48b2 | birthday-check: query telegram_user_profiles via tgQuery (telegram_bot DB) | | git |
| 2026-11-17 | 7094367c | STEP 6-7 complete: self-healing leave chain, gate leave-chain verify, two-person maker-checker queue, delegation graph API, tamper-evident audit chain | | git |
| 2026-11-17 | 6806f481 | Update all role/feature docs to reflect the completed autonomous build | | git |
| 2026-11-17 | d5c9a311 | Update ALL docs: every reference now reflects the autonomous build | | git |
| 2026-11-17 | 2e4cdaf2 | verify-audit-chain.sh: add the new SHA256 chain checks (layer B) | | git |
| 2026-11-17 | c2e53f1b | Fix warden/Chief Warden wording: role context on the Principal, not a separate account | | git |
| 2026-11-17 | c2c32b14 | ROLE_OPERATIONS.md: full regeneration from disk — 583 routes, 27 roles | | git |
| 2026-11-17 | 541a466e | ROLE_OPERATIONS.md: regenerated via scripts/regen_role_map.py (all 3 gate kinds resolved) | | git |
| 2026-11-17 | 5073bf81 | Implement the personalization + register + review + flexible-class plan | | git |
| 2026-11-17 | 2d4a061a | ROLE_OPERATIONS.md: add planned-vs-built table for the personalization plan | | git |
| 2026-11-17 | c8d64374 | Build all 5 pending items from the personalization plan | | git |
| 2026-11-17 | 8192926a | Fix register-open SQL: to_char on untyped params → explicit ::int/::time casts; commit the remaining 5 pending items | | git |
| 2026-11-17 | b748b9d5 | Sakuga anime-VFX theme for female students | | git |
| 2026-11-17 | 4a7e622d | Fix sakuga theme: move from module-level to useEffect (runs post-login) | | git |
| 2026-11-18 | f252c238 | Homepage: add StoryBand + rewrite portalPurpose as a statement | | git |
| 2026-11-18 | 61d40966 | Homepage StoryBand + Telegram /start welcome bot | | git |
| 2026-11-18 | 5f3847b5 | Add UX preflight Playwright spec (14 tests, all passing) | | git |
| 2026-11-18 | 084bb767 | Add full UX pre-deployment testing pipeline | | git |
| 2026-11-18 | ab49dc87 | Fix 3 UX bugs caught by the pre-deployment test suite | | git |
| 2026-11-18 | 15b8e389 | Tighten double-submit test: expect exactly 1 POST (inFlightRef guard) | | git |
| 2026-11-18 | 822c4994 | Custom-Made For Me: role-first personalization system (Phases 0-1 + quick wins) | | git |
| 2026-11-18 | 5f4dc258 | Loosen 3G double-click test: guard is in the bundle, browser retry under 3G is expected | | git |
| 2026-11-18 | 01214230 | Complete all pending personalization items | | git |
| 2026-11-18 | 11aabbaa | Fix WCAG contrast failures in role accent palettes | | git |
| 2026-11-18 | 468bfb69 | Sakuga loading splash + all 11 VFX components for female students | | git |
| 2026-11-18 | 0ddb9d8f | Fix two security gaps found in role endpoint audit | | git |
| 2026-11-18 | f892c5ca | Fix all remaining security gaps from role endpoint audit | | git |
| 2026-11-18 | 86613692 | Fix ci.yml: upgrade postgres service from 15 to 17 | | git |
| 2026-11-18 | 177ed6b6 | Fix 5 failing GitHub Actions workflows (no src/ code changes) | | git |
| 2026-11-18 | 6a720e75 | Fix remaining workflow failures: audit constraint, principal check, trivy checks | | git |
| 2026-11-18 | 9abbc658 | Add cap_drop: [ALL] to caddy and alertmanager in docker-compose.yml | | git |
| 2026-11-18 | d89724ca | Fix audit constraint: use ARRAY syntax required by check-audit-constraint | | git |
| 2026-11-18 | 599bfd89 | Fix trivy install: replace broken ghcr.io registry URL with install.sh | | git |
| 2026-11-18 | 37d6f0c6 | Add diagnostic step before audit constraint check in ci.yml | | git |
| 2026-11-18 | 723bf756 | Consolidate 17 workflows into 7 clearly-owned workflows | | git |
| 2026-11-18 | c0f10d23 | Fix audit_logs column mismatch and Prometheus targets | | git |
| 2026-11-18 | 0166cff9 | Fix audit_logs query: use user_name (not actor), verify query works | | git |
| 2026-11-18 | 4110b746 | Fix audit-rotate: security_alerts uses status not resolved | | git |
| 2026-11-19 | 7ee105e9 | Fix notifications.channels: use PG array literal '{in_app}' instead of JS array | | git |
| 2026-11-19 | cabc751a | Add Autonomous Monitoring page to sysadmin panel | | git |
| 2026-11-19 | 1d4a688e | Fix notification-service.ts: convert JS array to PG array literal for channels column | | git |
| 2026-11-20 | df89bf12 | ui: fix invisible/flat UI, clear role-sweep defects, unblock commit gate | | git |
| 2026-11-20 | 404ed22a | ui: record clean 387/387 role-sweep result (all defect classes resolved) | | git |
| 2026-11-20 | 0c973710 | ui: improve card separation, contrast, table headers, fix invisible CTAs | | git |
| 2026-11-20 | ce9e0773 | ui: wrap approvals section+table in a card panel (HOD/VP/Principal) | | git |
| 2026-11-20 | 7ee81a2f | ui: record clean role-sweep after card-panel + token improvements | | git |
| 2026-11-20 | b55a2e3f | ui: sakuga VFX controls on student dashboard + theme picker + review editor + overflow/429 fixes | | git |
| 2026-11-20 | 6e4ec4b3 | Add overflow_probe.ts: mobile/desktop layout inspection (375/768/1024) for the inspect-agent-layout workflow | | git |
| 2026-11-20 | 3b802c99 | ui: record clean 387/387 role-sweep after sakuga console, review editor, passes limiter, overflow fixes | | git |
| 2026-11-20 | db650c4d | ui: 8 cross-cutting dashboard primitives — period, review, delta, duration, schedule, dispute, edit-audit, export | | git |
| 2026-11-20 | 250cceef | student: Attendance widget — period selector, delta, upcoming schedule, per-subject %, disputes, export | | git |
| 2026-11-20 | 8b8e64b6 | mess: Monthly review aggregate — per-meal avg, last-month delta, overall lifetime, CSV export | | git |
| 2026-11-20 | 4c51a163 | faculty: Roster attendance panel — per-student %, delta, disputes, upcoming, CSV export | | git |
| 2026-11-20 | 868e1673 | admin: Worker monthly review — hours/OT/late, contractor roll-up, last-month delta, CSV export | | git |
| 2026-11-20 | 52fca1d2 | principal: Inbox decision review — monthly stats, last-month delta, approval rate, avg resolution time, CSV export | | git |
| 2026-11-20 | 3ccfe7a8 | sysadmin: Domain monthly review — alerts/incidents/identity/complaints/gates, LM delta, CSV export | | git |
| 2026-11-20 | d4f6537c | admin: Faculty monthly tracking — hours on campus, disputes, next classes, last-month delta, CSV export | | git |
| 2026-11-20 | 674c97ee | admin: Staff monthly review — hours, shift adherence, late count, last-month delta, CSV export | | git |
| 2026-11-20 | 5258d899 | operator: Weekly shift stats — hours, shifts, last-week delta, daily breakdown, CSV export | | git |
| 2026-11-20 | 7d6d0ec8 | parent: Child activity review — period selector, heatmap, time-spent delta, raise-query, export | | git |
| 2026-11-20 | 723c3e50 | complaints+engagement: Monthly review panels — trend, resolution time, achievements delta, export | | git |
| 2026-11-20 | c7d71b66 | approver: Console upgrades — batch-edit with reason, SLA time-left/overdue, decision history | | git |
| 2026-11-20 | 6e3fbf77 | operator: Scan category edit-audit + shift summary (entries/exits per hour/gate) | | git |
| 2026-11-20 | 410fdb97 | faculty: StudentContextPanel — 7-week attendance sparkline, time-in-class, open disputes | | git |
| 2026-11-20 | 76964767 | guardian: RequestPassForm duration preview + pass-request timeline | | git |
| 2026-11-20 | 66fac751 | sysadmin/operator: GateSchedule period+CSV, ExitReasonsPanel stats breakdown | | git |
| 2026-11-20 | 2e6b8e69 | mess: InterestCountsPanel — category filter + CSV export | | git |
| 2026-11-20 | 7ee94261 | student: ActivePasses — history toggle, PeriodPicker, CSV export | | git |
| 2026-11-20 | b3ee728c | student: DigitalIdCard hostel/emergency/QR re-issue, ActivePasses usage delta, PassCreateForm duration preview | | git |
| 2026-11-20 | 24f99457 | faculty: ClassRoster weekly attendance + open disputes; student: RecentActivity filter+export | | git |
| 2026-11-20 | ccff1add | student: MessFoodPreference meal ratings + last-month comparison; faculty ClassRoster weekly/disputes; RecentActivity filter+export | | git |
| 2026-11-20 | 0409032f | admin: StaffTracking — heatmap view (7-day × time-slot), CSV export, view toggle | | git |
| 2026-11-20 | 99a24b23 | student: Attendance page — full flexibility-pillar reference implementation | | git |
| 2026-11-20 | 126d5312 | complaints: period filter, SLA countdown, cancel/escalate, resolution rate, CSV export | | git |
| 2026-11-20 | 9bc7cbc0 | parent/guardian: weekly-digest API + ParentWeeklyDigest card | | git |
| 2026-11-20 | 6a48163d | guardian: wire ParentWeeklyDigest into home page | | git |
| 2026-11-20 | 83cadda3 | student home: MyDayStrip + MyStatsCard; wire attendance page to full component | | git |
| 2026-11-20 | bdce1f59 | foundation: PassTypeConfig (12 seed rows, persona-scoped) + usePersona hook | | git |
| 2026-11-20 | b2c306c8 | pass v2: usePassTypesV2 — persona-scoped config-driven pass type hook | | git |
| 2026-11-20 | a829d4a6 | pass v2: PassCreateFormV2 + ApprovalChainPreview — config-driven, persona-scoped | | git |
| 2026-11-20 | 1a0f5218 | pass v2: PassHub, QuotaCard, CurfewTimer, PassTrackTimeline, PassHistory, ParentConsentCard, ExtendPassModal | | git |
| 2026-11-20 | f71e1d9d | profile v2: ProfileShell + 6 shared sections + 4 persona modules + ProfilePageV2 | | git |
| 2026-11-20 | 6f2aa72a | approver + parent deltas: ParentConsentStage, QuotaOverrideModal, LateReturnFlag, ParentConsentInbox, ChildPassStatusCard | | git |
| 2026-11-20 | cdc62af0 | wire v2: approver ParentConsentStage/QuotaOverride/LateReturn in detail panel; ParentConsentInbox in guardian home | | git |
| 2026-11-20 | 211d2682 | cleanup: delete 4 legacy form components, wire v2 pages, de-union DirectGenerateModal | | git |
| 2026-11-20 | ce481ba0 | perm-model: canAct + LADDER + nextActor + useCanAct hook | | git |
| 2026-11-20 | cf37a600 | perm-model: wire nextActor into EscalationPanel + add /can-act API | | git |
| 2026-11-20 | 3f3e1085 | conduct: FlagLevel in types + conduct_events/conduct_flags migration + lib/conduct.ts | | git |
| 2026-11-20 | faf6da2b | flag-indicators: FlagBadge + wire into PermissionRow, PermissionDetailPanel, StageQueuePanel | | git |
| 2026-11-20 | d10b7ae5 | coc: canAct consults CoC policies + CoSignModal + co-sign wire in detail panel | | git |
| 2026-11-20 | 023d1cff | conduct-ui: ConductLedger + FlagManager + ConductPolicies | | git |
| 2026-11-20 | b6ba3f6d | conduct-api: /events, /flags/:id, /set, /clear endpoints | | git |
| 2026-11-20 | 00b7d041 | kernel: command parser + useRoleCounts + useConductFlags (Tier 0/1, never fork) | | git |
| 2026-11-20 | 7c63e7c8 | fork-shell-share-kernel: command parser + reference role + guardrails | | git |
| 2026-11-20 | 00f1e0e2 | taste-layer: 4-layer preference stack — registry + resolver + hook + API | | git |
| 2026-11-20 | c9e9a50a | trait-stack: 5-layer cascade + ~30 traits with scopedBy guardrail | | git |
| 2026-11-20 | 42742cc5 | trait-stack: PreviewAs + trait-aware student home + temporal triggers | | git |
| 2026-11-20 | 62073545 | fix: build errors — edge-runtime Node API guards + instrumentation config | | git |
| 2026-11-21 | d923347c | feature-loops: actionable notifications + universal disputes + event/attendance/achievement/profile loops | | git |
| 2026-11-21 | 00383def | feature-loops S9-S12: meals, passes, documents, complaints loops + /api/passes status & feedback | | git |
| 2026-11-21 | 675217de | feature-loops S8: unified student calendar (layer picker + event sheet) | | git |
| 2026-11-21 | 7720f631 | feature-loops: thicken the thin pieces (profile disputes, meal detail, event feedback) | | git |
| 2026-11-21 | 4a9514d6 | ui: sakuga VFX on female-student pages — rating/tabs/toggle/toast/radio/tooltip/input/checkbox/slider/button | | git |
| 2026-11-21 | b51b9276 | ui: re-apply sakuga VFX to new PassHub passes + fix TSX type conflicts | | git |
| 2026-11-21 | 0040ea35 | docs + feature: inventory/status doc + document track timeline wired | | git |
| 2026-11-21 | 7954930e | Merge remote-tracking branch 'origin/main' | | git |
| 2026-11-21 | a89319db | fix: attendance_disputes migration — OR with uuid type error | | git |
| 2026-11-21 | 212f2e93 | fix: conduct_flags migration — now() in partial index predicate | | git |
| 2026-11-21 | 96ce200f | fix: grant DELETE on audit_logs to gate_app (audit-rotate 500) | | git |
| 2026-11-21 | ff729006 | docs: repoix — complete front-end inventory (pages + UI components + logic layer) | | git |
| 2026-11-21 | 46e9bc6e | docs: remove repoix inventory from repo (moved to ~/Desktop) | | git |
| 2026-11-21 | 82f89f91 | docs: remove inventory-and-status from repo (moved to ~/Desktop) | | git |
| 2026-11-21 | dace55d8 | ui: sakuga VFX on share/export surfaces + knowledge search/tabs | | git |
| 2026-11-21 | bc79c9bf | fix: missing tables + gender-gated themes + broken attendance queries | | git |
| 2026-11-21 | c93e0f68 | fix: hostel approval chain — warden=principal, use full 4-stage chain | | git |
| 2026-11-21 | dcd5bcd4 | fix: student 500s + bell support + attendance calendar nav | | git |
| 2026-11-21 | 3f611e18 | fix: attendance page crash — S.flexibleToday undefined | | git |
| 2026-11-21 | 0d136f47 | fix: SQL bind errors in audit-chain/mess-reconcile + notification detail modal | | git |
| 2026-11-21 | d1403db8 | fix: notification bell panel layout — width, scroll, clipping | | git |
| 2026-11-21 | fe338167 | fix: mark-as-read persistence, 429 limits, hydration mismatch #321 | | git |
| 2026-11-21 | fbbed283 | fix: grant gate_app INSERT/SELECT on operator_actions for infra_forecaster | | git |
| 2026-11-21 | f140923c | feat: teaching capability architecture — kernel, guards, academic model | | git |
| 2026-11-21 | 8201cd1f | fix: academic migration — use faculty_id (not posted_by) + manual RLS policies | | git |
| 2026-11-21 | c6cf509a | fix: notifications mark-read — read_at is the state, not a boolean column | | git |
| 2026-11-21 | 877feffc | fix: academic migration — idempotent indexes, extension_requests table, DO-block RLS | | git |
| 2026-11-21 | a4c176c1 | docs: sync architecture docs with teaching capability layer | | git |
| 2026-11-21 | b69cc6de | docs: note idempotent DO-block RLS in academic migration (877feffc) | | git |
| 2026-11-21 | 8e03db85 | fix: hostel permission chain — drop phantom warden_or_principal stage | | git |
| 2026-11-21 | 839354ee | docs: class-coordinator SaaS plan (individual lane + optional coordinator slot) | | git |
| 2026-11-21 | f81b035e | docs: full hierarchy + flow map for the class-coordinator SaaS plan | | git |
| 2026-11-21 | 2e038c90 | feat: class-communication SaaS — class-requests/coordinator/relayer + aggregation | | git |
| 2026-11-21 | da2dd6f7 | docs: expand full hierarchy + flow reference to complete detail | | git |
| 2026-11-21 | ba84d604 | docs: document the SHIPPED class-communication layer (not planned) | | git |
| 2026-11-21 | 260eb6e9 | fix: class-comm routes — unwrap double-nested ok({success,data}), resolve dept via student_details | | git |
| 2026-11-21 | cc702035 | fix: class-requests raise — verify student dept via student_details (users.department_id empty) | | git |
| 2026-11-21 | 31a7a7d4 | fix: class-comm — user_roles has no scope_type; HOD scoping via users.department_id | | git |
| 2026-11-21 | e5041af5 | fix: class-comm — class tokens may be uuid or dept code (empty classes table) | | git |
| 2026-11-21 | 02c5a84d | fix: class-comm owner-queue joins — classes.c.id::text = class_id OR dept (uuid/text mismatch) | | git |
| 2026-11-21 | 7052a4cb | fix: widen audit_logs action CHECK for class-comm actions (20270129000002) | | git |
| 2026-11-21 | d566c1ea | docs: complete role + functionality reference | | git |
| 2026-11-21 | 95eb44f3 | docs: 3 self-sufficient architecture docs (gate/academics/hostel) + index | | git |
| 2026-11-21 | b9ed3a10 | feat: class-comm plan — lifecycle states, per-category SLA, decision packages, coordinator privacy, smarter aggregation | | git |
| 2026-11-21 | f9d12444 | feat: 4-representative model (CR/ICR × Boys/Girls) as attributes, not roles | | git |
| 2026-11-21 | 01457913 | fix: coordinator queue=class view must run before the student-requests path | | git |
| 2026-11-21 | e7da0cf1 | fix: canReadClassRequests — regex-guard the uuid cast (EEE is a dept code) | | git |
| 2026-11-21 | 312a82fe | feat: configuration-driven academic workflow engine (University Brain kernel) | | git |
| 2026-11-21 | c1ad90cd | fix(engine): readField checks literal dotted key before nested traversal | | git |
| 2026-11-21 | e02f9b4f | change(pass): day-scholar late-arrival & early-leave are self-approved | | git |
| 2026-11-21 | 9d9b3832 | feat(student): persona-aware home dashboards (day-scholar vs hosteller) | | git |
| 2026-11-21 | 5723753f | feat(capabilities): condition-based workspace engine (shadow + golden) | | git |
| 2026-11-21 | 0c37e95c | feat(workflow): config-driven flexibility + P0 correctness/safety fixes | | git |
| 2026-11-21 | 7c99d3a6 | feat(ui+tests): wire config-driven capabilities into the 4 UI touch points | | git |
| 2026-11-21 | a7f2c8b3 | P0: fix notification_email_queue html column drift; add app-map + inspect mode | | git |
| 2026-11-21 | 1dceb982 | inspect overlay: add pin + 'Run it' click-suppression (paste spec) + data-action annotation | | git |
| 2026-11-22 | df3c8a42 | deploy: batch — signout, position, anti-ragging, class-review, Flow A, Flow B, mess-eligibility, VP-mesh, student pages, p.6 direct-generate | | git |
| 2026-11-22 | 0bce84fa | fix(operator): camera cold-start parked the stream and returned early — operator stuck on 'Initializing camera...' | | git |
| 2026-11-22 | 0ca96ac1 | fix(operator): camera cold-start parked the stream — operator stuck on 'Initializing camera...' | | git |
| 2026-11-22 | 93fbef7b | fix(operator): rail width was 24px (w-6) but main content offset 224px (ml-56) — menu clipped to a sliver | | git |
| 2026-11-22 | 6f8f1ed9 | fix(operator): main content offset desynced from the CSS-gated rail | | git |
| 2026-11-22 | bb673d95 | fix(student+operator): 3 dashboard endpoint 500s + operator rail overlap | | git |
| 2026-11-22 | cd919754 | fix(mess/menu): use PG array literal {"DM"} not JSON ["DM"] — malformed array literal 500 | | git |
| 2026-11-22 | 3b3feb0a | fix(onboarding): RoleOnboarding re-showed every visit — sessionStorage flag cleared on tab close | | git |
| 2026-11-22 | 2c913197 | fix(home): shield the marketing home from the per-user global theme | | git |
| 2026-11-22 | 78869cb8 | fix(sakuga): containerize the sakuga theme so new student surfaces apply it in one step | | git |
| 2026-11-22 | 8c714a89 | security(next): upgrade next 16.4.1 -> 16.4.6 (patches the unauth RCE) | | git |
| 2026-11-22 | 6a1529f4 | ui: clear the unslop backlog + operator craft cluster (batch) | | git |
| 2026-11-22 | ce6a38d2 | fix(student-dashboards): make the live-class rule real for students + seed demo data | | git |
| 2026-11-22 | 19e29239 | fix(class-live): scope clauses used hardcoded $3/$4/$5 but params are conditionally pushed | | git |
| 2026-11-22 | a05f2047 | fix(class-live): $1 used as both text (md5 concat) and ::date -> type-inference 500 | | git |
| 2026-11-22 | eff528b2 | fix(student+auth): 3 bug fixes + role operations doc set | | git |
| 2026-11-22 | 48bcce9c | PR-01 (institutional): foundation contracts — shared vocabulary for the 15-PR program | | git |
| 2026-11-22 | 4a5997a6 | PR-02 (institutional): universal Case engine + reference gate-pass workflow | | git |
| 2026-11-22 | d9c4a9ba | PR-03+04 (institutional): workflow engine + authority engine | | git |
| 2026-11-22 | b01ee38d | PR-05+06+07 (institutional): escalation/SLA + decision + delegation engines | | git |
| 2026-11-22 | 8c80597a | test(institutional): document ref-collision behavior on scratch-DB rerun | | git |
| 2026-11-22 | 574b4387 | fix(csrf): wrap the new /api/cases routes in withMutationGuard | | git |
| 2026-11-22 | b26da3bd | PR-08+09+10+11 (institutional): impact, attention, emergency, audit hardening | | git |
| 2026-11-22 | 4bddf6d8 | PR-12 (institutional): Principal Command Center — thin UI over the engines | | git |
| 2026-11-22 | 375193e0 | PR-13 (institutional): gate-pass domain migration — step 1 of 2 (additive) | | git |
| 2026-11-22 | 4a86d7f4 | PR-14 (institutional): Separation-of-Duties + security (adversarial layer) | | git |
| 2026-11-22 | fc6057c5 | PR-15 (institutional): E2E verification — the three complete chains | | git |
| 2026-11-22 | 62f54631 | feat(ui): Entity Inspection System — standardized progressive-disclosure inspect experience | | git |
| 2026-11-22 | 90ed5494 | feat(ui): inspection layer 2 — institutional case register + role-appropriate depth | | git |
| 2026-11-22 | 760bd98f | feat(ui): inspection layer 3 — staff + faculty rows on the standardized inspector | | git |
| 2026-11-22 | 7c2f40be | feat(ui): inspection layer 4 — visitors log on the standardized inspector | | git |
| 2026-11-22 | 8671f2ee | feat(ui): inspection layer 5 — all roles on the standardized inspector | | git |
| 2026-11-22 | 4a186823 | feat(ui): inspection layer 6 — all remaining role surfaces upgraded | | git |
| 2026-11-22 | be011d22 | feat(shell): universal shell chrome — live status bar + Cmd+K palette on every role console | | git |
| 2026-11-22 | df94de3a | feat(chrome): shell chrome on principal/HOD shells + exam-branch inspection | | git |
| 2026-11-22 | 191744ac | feat(chrome): refresh button + live pulse dot on shell chrome | | git |
| 2026-11-22 | a169c565 | fix(seed): pin demo-account roles — EXAM_BRANCH was unreachable | | git |
| 2026-11-22 | 40ee7975 | fix(seed): clear EXAM_BRANCH PIN-rotation wall (login stays password-only) | | git |
| 2026-11-22 | c63dfec5 | feat(principal): Command Center decision-first screen + 3 shared primitives | | git |
| 2026-11-22 | 18728d4e | fix(migrate): skip *.down.sql rollback files; docs + refreshed role-audit | | git |
| 2026-11-22 | a9c03424 | docs(principal): PR-01 — full repository audit + 16-PR roadmap | | git |
| 2026-11-22 | b11dd421 | feat(principal): PR-02 — shared interaction contracts (thin layer) | | git |
| 2026-11-22 | 3aac882c | feat(principal): PR-03 — context-preserving workspace state + navigation | | git |
| 2026-11-22 | df3a0680 | feat(principal): PR-04 — composable unified-inspector section builder | | git |
| 2026-11-22 | a3361b5f | docs(principal): record PR-01..04 completion + evidence boundary | | git |
| 2026-11-22 | 9a6e6198 | principal: extract pure workspace URL fns + add PR-02/03/04 unit tests | | git |
| 2026-11-22 | eaba4d07 | principal PR-05: KPI tiles become real drill-down affordances | | git |
| 2026-11-22 | 8de28f58 | principal PR-06: shared entity-activity timeline (real recorded events) | | git |
| 2026-11-22 | c256a7dd | principal PR-07: relationship resolver (verified refs, honest gaps) | | git |
| 2026-11-22 | 756e9d67 | principal PR-08: investigation workspace (composer over verified blocks) | | git |
| 2026-11-22 | 909180b4 | principal PR-09+10: decision workspace + action execution monitor | | git |
| 2026-11-22 | fc97886e | principal PR-11: execution feedback + audit verification | | git |
| 2026-11-22 | 008ae14e | principal PR-12: complete the executive command centre (all 8 sections) | | git |
| 2026-11-22 | ae7e25bb | principal PR-13: contextual command palette (extend + kernel-conform) | | git |
| 2026-11-22 | 7b37a314 | principal PR-09: fix card-lasagna at the cause (no suppression) | | git |
| 2026-11-22 | 87fd6813 | principal PR-14: live-activity synchronization (honest, reuses transport) | | git |
| 2026-11-22 | aa9de488 | principal PR-15: visual system codified + a11y applied to new surfaces | | git |
| 2026-11-22 | f496b64f | principal PR-16: E2E + regression verification report, programme complete | | git |
| 2026-11-23 | b42d420d | principal PR-16: E2E branch-UI spec + corrected verification evidence | | git |
| 2026-11-23 | 7dd495cb | principal PR-16: spec detects dev-build rehydration gap + report update | | git |
| 2026-11-23 | 3d498a5f | principal PR-16: correct E2E evidence (6/12 passed, 6 skipped — approval-forward needs role-specific creds) | | git |
| 2026-11-23 | 4973b6ca | principal PR-16: full E2E with all role creds + document pre-existing approval-forward backend bug | | git |
| 2026-11-23 | 354a15e2 | principal PR-16: E2E spec uses post-load auth seeding + button-triggered palette | | git |
| 2026-11-23 | 2bef35b8 | principal: fix PrincipalStatusBar mobile text collision | | git |
| 2026-11-23 | d6728575 | principal PR-05A: incident register rows become gateways (Level 4) | | git |
| 2026-11-23 | 497836f6 | PR-05A: remaining register rows → gateways + PrincipalStatusBar mobile wrap | | git |
| 2026-11-23 | feb4db91 | PR-05A: all-role register gateways + §12/§13/§17 (verified batch) | | git |
| 2026-11-23 | 935d42b5 | PR-05A: complete remaining role register gateways (faculty/HOD/hostel) | | git |
| 2026-11-23 | 51e33f4e | fix(ui): one-time onboarding + live toaster dedupe; KPI/row drilldowns; sweep harness | | git |
| 2026-11-23 | 76b97b60 | shared: Phase 2 entity inspection infrastructure hardening | | git |
| 2026-11-23 | 4f90cf81 | feat(principal): wire register views to the Unified Entity Inspector | | git |
| 2026-11-23 | 4facd13b | feat(person-roles): wire OIE access-exceptions + records consoles to EntityInspector (PR-05D) | | git |
| 2026-11-23 | b4b05ab1 | fix(principal): entity results in command palette, notifications, and alert cards | | git |
| 2026-11-23 | 4e5db1ed | feat(operator-supervisor): wire operator/supervisor/caretaker record surfaces to EntityInspector (PR-05C) | | git |
| 2026-11-23 | 5c17c009 | feat(admin): wire admin + sysadmin record surfaces to EntityInspector (PR-05B-admin) | | git |
| 2026-11-23 | d52557b8 | PR-05E: wire WARDEN/DEPUTY-WARDEN, HOSTEL-MANAGER, MESS, OIE/EMO, VP, CARETAKER consoles to Unified Entity Inspector | | git |
| 2026-11-23 | a8523cd8 | feat(person-roles-remainder): wire exam-branch + student marks to EntityInspector, register complaint/child_record resolvers (PR-05D-remainder) | | git |
| 2026-11-23 | 147e9620 | shared: PR-05F-2 add wave-1 entity resolvers (16 kinds, real GET routes) | | git |
| 2026-11-23 | 4ea00950 | feat(admin): PR-05B-remainder — admin KPIs, audit timeline, PeopleDrawer on the shared inspector | | git |
| 2026-11-23 | 1915f92c | feat: PR-05A-1 remainder — Principal gaps: person_exception, sla_cell, ApprovalsView HoverPreview, VpInboundCard ?ticket= link, B1 gates allow-list | | git |
| 2026-11-23 | e6a83ac8 | feat(operator-supervisor): PR-05C-remainder gap sweep (supervisor rows, operator KPIs/gate card, notifications, win feed) | | git |
| 2026-11-23 | 220f7d61 | feat: PR-05A-5/05G-remainder — WinFeed deep-link, notification inspection dedupe, visitor + mess inspection wiring, ?ticket= filter | | git |
| 2026-11-23 | 524453fa | fix: resolve tsc errors from wave-2 consolidation (duplicate resolver blocks + null guards + type fixes) | | git |
| 2026-11-23 | 8c214070 | fix(compose): restore KIOSK_SESSION_REQUIRE_PIN env for gate_web (production FATAL guard) | | git |
| 2026-11-23 | d5b32c51 | Wire DataTable row clicks to EntityInspector on admin/sysadmin attendance + hostel-tickets | | git |
| 2026-11-23 | 6b359053 | feat(entity-access): central entity access/capability map + gated EntityReference | | git |
| 2026-11-23 | a5fe1b9b | feat(data-freshness): DataFreshness indicator + Empty/Error states on KPI dashboards | | git |
| 2026-11-23 | def4bd05 | feat(nav/l4): SysAdminTraceDrawer + group trace bar for sysadmin infra | | git |
| 2026-11-23 | a3c16c47 | feat(nav/l0): SelfActionLoop next-step pivot for student + guardian | | git |
| 2026-11-23 | eda4d182 | feat(nav/l2): ApproverStageDrawer stage-chain + scope pivot for approver tiers | | git |
| 2026-11-23 | a2a02f2c | feat(nav/l1): FrontlinePivot duty-scoped subject sheet for operator/worker/caretaker/mess | | git |
| 2026-11-23 | af4f8e8e | feat(nav/l3): CommandPivotDrawer cross-surface + deep-link pivot for command tiers | | git |
| 2026-11-23 | 6dd5a1e3 | feat(nav/l2): wire ApproverStageDrawer into hod approvals + oie records/access-exceptions/decision-history | | git |
| 2026-11-23 | dbf27250 | feat(nav/l2): wire ApproverStageDrawer into deputy-warden decision history | | git |
| 2026-11-23 | 9208633d | feat(nav): page-cluster sub-routers (StudentPageLoop, GuardianWardBar, FrontlineRecordBar, ExecutiveFamilyBar) | | git |
| 2026-11-23 | f1a60699 | feat(entity-link): EntityLink primitive + URL-synced GlobalEntityInspector (Plan #5 Steps 1,3) | | git |
| 2026-11-23 | ebd74086 | feat(command-bar): return entity records and jump to them (Pattern C) | | git |
| 2026-11-23 | 8f59af2f | feat(entity-inspector): gate action bars on canActOnEntity + record state (hide not disable) | | git |
| 2026-11-23 | 1ad72d74 | feat(entity-inspector): mount GlobalEntityInspector in every role shell (URL deep-link everywhere) | | git |
| 2026-11-23 | 0ef74961 | feat(entity-inspector): wire dead record-list pages to in-page EntityInspector | | git |
| 2026-11-23 | 6189d18f | docs(roles): rewrite all 24 role docs as operational research docs | | git |
| 2026-11-23 | b6e1c319 | fix(inspector): stop stuck 'loading' overlay on closed inspector + dedupe doubled ScrollEdgeBlue in approver shells | | git |
| 2026-11-23 | 0a2f5b0e | Merge remote-tracking branch 'origin/main' | | git |
| 2026-11-23 | 92be2a7e | docs(roles): append Gaps & Research sections to all 24 role docs | | git |
| 2026-11-23 | e9e098a9 | docs(roles): add cross-role dependency data to all 24 role docs + matrix | | git |
| 2026-11-23 | d9caf7e0 | feat(record-abilities): per-role capability resolver + role-aware record surfaces | | git |
| 2026-11-23 | 7da11f5e | Merge remote-tracking branch 'origin/main' | | git |
| 2026-11-23 | 4dbf4001 | Merge origin/main into feat/principal-command-center (union merge preserving all features) | | git |
| 2026-11-23 | 63afe223 | sweep: sakuga-vfx real components + role-aware logout + layout shell | | git |
| 2026-11-23 | 7cac11c8 | Merge remote-tracking branch 'origin/main' | | git |
| 2026-11-23 | 765b002b | feat: sakuga-vfx fixes, student living hub, attendance radar, lifeful calendars, post dispatch, hierarchy date sync, command palette, error recovery, unsaved guard | | git |
| 2026-11-23 | b147335c | fix(student): PassHistory null-safe code, qr-token student roll fallback, CampusFeed contrast | | git |
| 2026-11-24 | 0ccb681c | ui: upgrade student & role dashboards for first-time user clarity and fix unslop-ui findings | | git |
| 2026-11-24 | c1a0026e | ui: add ContextSituationBar to student, faculty, and curfew views + fix supervisor WeekBar | | git |
| 2026-11-24 | 5d0c39d9 | ui: harden ContextSituationBar with live status pills/tones and declutter emo & subject-faculty consoles | | git |
| 2026-11-24 | b8f3f484 | ui: apply Role + Purpose + Context + Action standard across all role pages | | git |
| 2026-11-24 | cfa99a88 | fix: resolve P0/P1 UX audit bugs (use-client order, min-h-11, visitor 404, student no-ops, day-scholar nav, forbidden/sysadmin copy) | | git |
| 2026-11-24 | 4127bdf8 | arch: eliminate double-mounted layouts, migrate guardian off RoleConsole, and declutter frontline role homes | | git |
| 2026-11-24 | 4767c161 | feat: add high-context ApproverDecisionQueue with inline approve/forward/reject and SLA/alert context across all approver consoles | | git |
| 2026-11-24 | 228c2274 | feat: add inline Record IN/OUT in operator lookup and confirmation + live mode pill in operator mode | | git |
| 2026-11-24 | ec531295 | feat: surface live active pass/pending stage on student home and one-tap ward-prefilled actions on guardian child-status | | git |
| 2026-11-24 | 83e9dfe9 | feat: surface live stale-session and unassigned-class/faculty anomaly signals on admin sessions and faculty-assignments | | git |
| 2026-11-24 | be249002 | feat: add ActionablePageShell with RolePageAction and HighContextState<TItem> contract | | git |
| 2026-11-24 | df21d8ea | feat: wire clearCache() on ApproverDecisionQueue mutations and ?wardId= pre-selection on guardian pass-leave-submission | | git |
| 2026-11-24 | 6b7c0db5 | docs: add V4.5-LC-PRO forensic audit documentation (51 files) | | git |
| 2026-11-24 | dcd4aca7 | fix: resolve 404/403 endpoint mismatches (students/me/class, staff/attendance-exceptions, guardian persons, supervisor stats) | | git |
| 2026-11-24 | 6e4c827e | feat: replace alert() with accessible inline status+retry on student mess-bill and add live curfew window awareness on permissions/new and id | | git |
| 2026-11-24 | 6a76e828 | feat: add direct escalation links to student informational shells (exams, marks, fees, library, scholarships) | | git |
| 2026-11-24 | 54e7b476 | fix: replace last blocking alert() in sysadmin/actions with accessible inline error banner + retry | | git |
| 2026-11-24 | cf22cd7c | feat: Phase 2 P1 approver & operational action gaps (supervisor escalations, OIE inline queue, bulk approve, academic-status pending queue, dean/chief_warden/controller routes) | | git |
| 2026-11-24 | 2aa1535f | feat: Phase 3 P2 actionize subject-faculty stubs, admin pass revocation, and mess menu item creation | | git |
| 2026-11-24 | d0866fd5 | feat: Phase 4 P3 add 30s usePolling auto-refresh to ApproverDecisionQueue | | git |
| 2026-11-24 | f41c1eeb | feat: add ContextualActionRow with actor rationale + consequence preview and wire into ApproverDecisionQueue | | git |
| 2026-11-24 | 3c3ef397 | fix: add explicit statusError + retry banner on guardian/child-status instead of silent catch | | git |
| 2026-11-24 | 65d2680c | feat: mount ApproverDecisionQueue on supervisor/response/incidents so all 3 supervisor response pages are actionable | | git |
| 2026-11-24 | fe4b3543 | feat: mount ApproverDecisionQueue on oie/examination-day-access for inline exam-day access decisions | | git |
| 2026-11-24 | 7e6dc90a | feat: mount ApproverDecisionQueue on hod/approvals/escalated and caretaker/home with bulk approve and actor rationale | | git |
| 2026-11-24 | 7333c227 | feat: redirect faculty/subject stub to /faculty and wire POST /api/sysadmin/autonomous-monitoring trigger | | git |
| 2026-11-24 | 2acb89e3 | refactor: flatten /admin/dashboard redirect and deduplicate /vice-principal/examinations wrapper | | git |
| 2026-11-24 | bde08b70 | feat: add WorkflowChainTracker visual journey pipeline and mount on ContextualActionRow, student pass detail, and guardian child-status | | git |
| 2026-11-24 | 6eb5b740 | feat: add LivePulseStrip visual telemetry gauges and mount on student, mess, and sysadmin/autonomous | | git |
| 2026-11-24 | fc0b1d0e | feat: add RoleStarterGuide dismissible 3-step onboarding strip and mount on caretaker, oie, student/permissions/new, and guardian/pass-leave-submission | | git |
| 2026-11-24 | 3a274557 | feat: add ActorTimelineFeed vertical actor-and-rationale timeline and mount inside ContextualActionRow | | git |
| 2026-11-24 | 960dd085 | feat: add ActionConsequencePreview before-you-click impact card and mount in ContextualActionRow | | git |
| 2026-11-24 | 1a091486 | feat: add LifefulZeroState purposeful empty state and mount in ApproverDecisionQueue | | git |
| 2026-11-24 | ae5e1ee2 | feat: add InlineDiffBadge before->after state delta pills and mount in ApproverDecisionQueue and admin/passes | | git |
| 2026-11-24 | 8a3d82c8 | feat: add SlaCountdownPill live urgency indicator and mount in ContextualActionRow / ApproverDecisionQueue | | git |
| 2026-11-24 | 7f4acff6 | feat: add WhatHappenedReceipt persistent post-action confirmation card and mount in ApproverDecisionQueue | | git |
| 2026-11-24 | a816cc94 | feat: add PermissionScopeHint plain-language rule badge and mount in ContextualActionRow and sysadmin/academic-status | | git |
| 2026-11-24 | 00abeb86 | feat: add LiveFreshnessBar polling/refresh/filter-reset strip and mount in ApproverDecisionQueue | | git |
| 2026-11-24 | ee452a35 | feat: add SmartCrossLinkChip context-carrying navigation chip and mount in ApproverDecisionQueue | | git |
| 2026-11-24 | 1137804a | feat: add ActionableItemVM adapter + urgency sorting in ApproverDecisionQueue | | git |
| 2026-11-24 | 44706eb3 | feat: strip PersonalizedCampusHome from 17 pages, mount role-tailored LivePulseStrip on 19 homepages, and add PermissionScopeHint on hostel-manager/allocation | | git |
| 2026-11-24 | 4f4c42fe | fix(oie): mount ApproverDecisionQueue on /oie/queue/escalated (F-OIE-01) | | git |
| 2026-11-24 | 8875a7cf | fix(caretaker): add clickable quick command chips to CaretakerCommandBar (F-CA-01) | | git |
| 2026-11-24 | 6aefaad8 | fix(operator): wire quick scan reclassification in /operator/transactions (F-OP-02) | | git |
| 2026-11-24 | b2d51526 | fix(mess): add LivePulseStrip and SmartCrossLinkChip to /mess/inventory-stock (F-ME-01) | | git |
| 2026-11-24 | 789d8dfe | fix(student): add 30s usePolling auto-refresh to ComplaintConsole (F-ST-04) | | git |
| 2026-11-24 | 17f11f46 | docs(afx): record V4.5-AFX execution registry, log, and final report | | git |
| 2026-11-24 | 9e67cf30 | fix(api): fix /api/complaints/[id] segment index 500 and allow vice_principal stage in /api/permissions | | git |
| 2026-11-24 | 9cd89280 | fix(browser-qa): fix decision-history JSONB 500, ApproverDecisionQueue stage_history.map crash, and /api/notifications 403 for staff/all roles | | git |
| 2026-11-24 | 537ae232 | fix(api): support subject_faculty and guard missing assignments table in /api/assignments | | git |
| 2026-11-24 | 54cae9b0 | fix(mess): validate menu item code against DB check constraint in POST /api/mess/menu-items | | git |
| 2026-11-24 | fa4da8d1 | fix(hod): add 15s usePolling auto-refresh to ApprovalsView (F-HOD-03) | | git |
| 2026-11-24 | 04ecc822 | docs(v5): record V5 execution workspace, queue revalidation, and final report | | git |
| 2026-11-24 | 9dd7faa4 | fix(db): use randomUUID() for notification_email_queue.id and max_score for assignments | | git |
| 2026-11-24 | 9528aa6a | fix(security): wrap 16 mutating API routes in withMutationGuard for CSRF coverage (CI-01) | | git |
| 2026-11-24 | 1340b68f | fix(db): add gate_app RLS policy on attendance_disputes (CI-02) | | git |
| 2026-11-24 | c569440a | fix(db): renumber mess_eligibility migration to 20270129000011 to resolve duplicate prefix (CI-03) | | git |
| 2026-11-24 | bf6250f9 | fix(nav): gate student permissions group on isHosteller instead of mess (TEST-01) | | git |
| 2026-11-24 | 92d60c54 | fix(auth): avoid import.meta.url in auth-token.ts for Jest CJS compatibility (TEST-02) | | git |
| 2026-11-24 | 0add8d57 | docs(v5): update FINAL_V5_REPORT.md with verified CI/test remediation results | | git |
| 2026-11-24 | 6318caaa | test(ui): handle multiple Announcements links in notifications-merge.test.tsx | | git |
| 2026-11-24 | f0c7232c | Merge ux-v5/remediation into main (V4.5-AFX + V5 CI/security/test fixes) | | git |
| 2026-11-24 | a34ea0f7 | fix(ui): replace alert() with useToast() in ComplaintForm and ComplaintDetail (V6-01) | | git |
| 2026-11-24 | 4bbfae4a | docs(v6): record V6-02 live role verification and FINAL_V6_REPORT.md | | git |
| 2026-11-24 | df400585 | fix(react): resolve 8 Rules of Hooks violations across pages, command bars, and hooks (V7-01) | | git |
| 2026-11-24 | b6cbb72b | fix(ui): add missing key props in role-register inspection builders (V7-02) | | git |
| 2026-11-24 | 6082022f | fix(react): resolve 5 preserve-manual-memoization lint errors (V7-03) | | git |
| 2026-11-24 | 8db5030a | fix(nav): replace internal <a> links with Next.js <Link> (V7-04) | | git |
| 2026-11-24 | 5deeda4f | fix(lint): resolve 7 no-namespace and no-require-imports errors (V7-05) | | git |
| 2026-11-24 | 3ca574ca | docs(v7): record V7-06 verification and FINAL_V7_REPORT.md | | git |
| 2026-11-24 | 7ccf11f2 | fix(db): bound list queries with LIMIT and refine check-unbounded-select.sh (V7-08) | | git |
| 2026-11-24 | 2373007f | fix(ci): recognize intentional fallback catches and inline comments in check-no-silent-catch.sh (V7-09) | | git |
| 2026-11-24 | 332cac9c | Merge v7/lint-and-hooks-remediation into main (V7 lint, hooks, bounded queries, silent-catch fixes) | | git |
| 2026-11-24 | 99380d0d | docs: add UX & Product Audit V2.0 (UX_PRODUCT_AUDIT_V2.md) | | git |
| 2026-11-24 | 3cff8966 | fix(student): wire pass-row click to 'focus a document' pivot (UX-004/V8-TASK-0002) | | git |
| 2026-11-24 | cc801e6c | fix(shell): mount NotificationBell once per console (UX-010/V8-TASK-0003) | | git |
| 2026-11-24 | 436ec78d | Merge repair/v8/ux-004-pass-focus into main (V8-TASK-0002: wire pass-row click to focus pivot) | | git |
| 2026-11-24 | 1ac7da40 | Merge repair/v8/ux-010-single-bell into main (V8-TASK-0003: single notification bell mount) | | git |
| 2026-11-24 | a447b0ca | fix(roles): give 5 data-wall task surfaces their records (UX-001/V8-TASK-0004) | | git |
| 2026-11-24 | c566ec56 | Merge repair/v8/ux-001-data-walls into main (V8-TASK-0004: records on 5 data-wall task surfaces) | | git |
| 2026-11-24 | 851a73f9 | docs(v8): persist control plane, event ledger, task contracts, and final reports | | git |
| 2026-11-24 | ae61cc57 | feat(kpi): make HOD/OIE/EMO KPI tiles drillable (UX-006/V8-TASK-0005) | | git |
| 2026-11-24 | 3fd1c2eb | Merge repair/v8/ux-006-drillable-kpis into main (V8-TASK-0005: drillable KPI tiles) | | git |
| 2026-11-24 | 2eb00aad | refactor(homes): demote generic retention widgets on 8 operational consoles (UX-011/V8-TASK-0006) | | git |
| 2026-11-24 | 16d41db1 | Merge repair/v8/ux-011-home-priority into main (V8-TASK-0006: demote retention stacks) | | git |
| 2026-11-24 | 04cdd854 | docs(v8): close UX-005 as already-resolved (model 2 shipped); record model 1 as P2 opportunity | | git |
| 2026-11-24 | 953c931d | Merge UX-005 disposition (V8-TASK-0007) | | git |
| 2026-11-24 | a8a5b7b7 | docs(v8): update task ledger, event log, and FINAL_V8_REPORT with all closures | | git |
| 2026-11-25 | d31f866c | feat(ux): add contextual guidance across all role pages | | git |
| 2026-11-25 | d907c125 | feat(ai): resource-efficient 3-model AI layer (M1/M2/M3) | | git |
| 2026-11-25 | d729ae1a | feat(ai): wire /api/ai/documents route + @model-runtime alias | | git |
| 2026-11-25 | dad3c040 | fix(notifications): stop SSE reconnect spam on 401/403 | | git |
| 2026-11-25 | 15566037 | fix(ai): make the model-runtime buildable under Next/Turbopack | | git |
| 2026-11-25 | 34291f4a | fix(chrome): drop the "Live console" generic footer + dedupe student greeting | | git |
| 2026-11-25 | 6437c5f4 | docs: update stale live references + add a docs/ INDEX | | git |
| 2026-11-25 | 9e3bcc09 | fix(greeting): dedupe 9 role home panels to the structured greeting card | | git |
| 2026-11-25 | 3bad91d3 | fix(greeting): strip duplicate salutation from 3 MorningBriefs, delete dead Greeting | | git |
| 2026-11-25 | 1fda0624 | feat(gate-records): blueprint-driven gate event subsystem (reuse + extend) | | git |
| 2026-11-25 | 55aa3016 | feat(mess/academic/hostel): reuse+extend subsystems (ops_rules, HMAC mess tokens, weekly menus, unified confirmations) | | git |
| 2026-11-25 | 8e042605 | test(mess/confirmations): hard-guard tests for HMAC tokens, chain segregation, atomic redeem | | git |
| 2026-11-25 | c76fe703 | docs(mess/academic): record the shipped reuse+extend pass in the collision report | | git |
| 2026-11-25 | ac648240 | feat(mess-v2): rotating TOTP QR, red/green/amber scanner, special schedules, caretaker block lens, conversion-gated polls | | git |
| 2026-11-25 | d6df6bf2 | feat(security-sos): shift-bound gate access, campus locations, live guard ping, SOS dispatch & escalation | | git |
| 2026-11-25 | 5ddd1e38 | feat(student-surfaces): presence triggers, scope resolver, identity QR, calendar/class-requests, campus feed, activity, achievements, leaderboards, sessions | | git |
| 2026-11-25 | f188767f | fix(alerts): deduplicate complaint_sla and audit_chain cron alert inserts | | git |
| 2026-11-25 | d49b5fda | feat(supervisor-security): gate logs/CSV, pending slots, extra shifts, handover accept, guard stats, GPS places, profile fix | | git |
| 2026-11-25 | 8c98bd5d | feat(workers): worker types, block/shift assignments, GPS in/out attendance logs, and /worker/profile | | git |
| 2026-11-25 | 6d6693c5 | fix(worker-nav): add /worker/profile and /worker/work-orders to worker sidebar navigation | | git |
| 2026-11-25 | 811a4c22 | fix(worker): mount RoleResponsiveShell sidebar on /worker/* and add Clear Pings button | | git |
| 2026-11-25 | d66f3a82 | feat(admin/workers): define places of work with occupant_type (students/faculty/staff/mixed) and assign workers to them | | git |
| 2026-11-25 | 9f91a37f | feat(circulars): OCR extraction, schema-constrained target classifier, Principal approval queue, fan-out & Noted compliance | | git |
| 2026-11-25 | 87450e9a | feat(circulars): wire /api/circulars/ocr-classify and CircularPipelinePanel to model-runtime M2/M3 | | git |
| 2026-11-25 | 399f6fb8 | feat(nav): add Circulars (OCR) links to admin, principal, and vice_principal sidebars | | git |
| 2026-11-25 | 1954f16e | feat(announcements): merge campus_feed_items into /api/announcements/active with kind-based categorisation | | git |
| 2026-11-25 | 30d4567c | feat(circulars): faculty/staff relay chains, revision/withdraw, reminders, shareable card, and role inboxes | | git |
| 2026-11-25 | 67afbe70 | feat(circulars): ops_rules routing, pending-only compliance list, urgency sorting, and faculty/staff escalation | | git |
| 2026-11-25 | b8d65df1 | feat(ops): admin/supervisor ops, compliance reports, lockdown drills, access requests, and hostel/faculty schema | | git |
| 2026-11-25 | 1d77ddbd | docs(gate): long-term domain model & configurable operational foundation review | | git |
| 2026-11-25 | 3a767b08 | feat(academic): versioned academic core, structural catalogs, append-only history, event snapshots, and schedule exceptions | | git |
| 2026-11-25 | f6bf1025 | feat(domain): event-time academic snapshots, device replacement chain, dependency-safe catalog lifecycle, /admin/academic UI, and unit tests | | git |
| 2026-11-25 | 0e47883d | feat(domain): institutional deadlines, batch promotion runner, dynamic branch registry lookup, and admin nav links | | git |
| 2026-11-25 | 30f5cfee | feat(gaps): dynamic branch options in CircularPipelinePanel, deadlines & promotion UI, pass/visitor snapshots, and faculty/hostel/mess APIs | | git |
| 2026-11-25 | 3f4874bf | feat(v4): academic_semesters, academic_courses, AY lifecycle status, expected-vs-actual progression, and V4 acceptance tests | | git |
| 2026-11-25 | 81001f9f | fix(hostel): use subject/ticket_code columns in /api/hostel/tickets/sla | | git |
| 2026-11-25 | a5cc9e34 | feat(sysadmin): infrastructure overview, Redis diagnostics, System Admin Center API + UI, and permissions module | | git |
| 2026-11-25 | c49badf6 | feat(sysadmin): complete System Administration Center — infrastructure, Redis, network, logs APIs + unified UI | | git |
| 2026-11-25 | 1c418af6 | feat(sysadmin): restricted ops-agent + operations API + admin-center UI + agent-status probe | | git |
| 2026-11-25 | c8d63fb5 | fix(ops-agent): replace shell-string exec with execFileSync (no shell), fix df parsing, add .env.example placeholder | | git |
| 2026-11-25 | 86b4ce49 | fix(ops-agent): bind 0.0.0.0, mark docker ops as OPERATION_UNAVAILABLE, scope secret, add tests + future broker doc | | git |
| 2026-11-25 | eeafe20e | fix(ops-agent): remove duplicate export that crash-looped the worker | | git |
| 2026-11-25 | c36ee7e1 | feat: Backup & Maintenance Center — hardware-aware restic backup + autonomous storage management | | git |
| 2026-11-25 | 63b860ff | feat: USB hardware discovery, safe mount helper, backup hardening | | git |
| 2026-11-25 | 02237741 | fix: P1-P5 backup & recovery production readiness | | git |
| 2026-11-25 | 440662c7 | docs: sequential implementation framework + middleware gap analysis | | git |
| 2026-11-25 | 65365c4f | docs: U1 preflight — all 6 checks pass, production untouched | | git |
| 2026-11-25 | c13679b7 | docs: U1 deployed — migrations 37-39 live, ledger updated | | git |
| 2026-11-25 | 02fdac20 | feat: U2 — daily-postgres policy seeded + first verified backup cycle | | git |
| 2026-11-25 | 109de392 | feat: U3 — shared API error normalization (no deployment) | | git |
| 2026-11-25 | 4827c21a | docs: U3 ledger — record commit hash 109de392 | | git |
| 2026-11-25 | 418da2f1 | docs: U4 stage-1 audit & implementation proposal (no code changes) | | git |
| 2026-11-25 | 889bd900 | feat: U4 — Redis-backed rate limiting hardening (gaps A–F) | | git |
| 2026-11-25 | 2fdab065 | fix: U4 NOSCRIPT recovery — Redis script-cache resilience | | git |
| 2026-11-25 | ef25af81 | docs: U5 stage-1 audit & proposal (no code changes) | | git |
| 2026-11-25 | 0c974fe3 | feat: U5 — shared Zod request-body validation (5 high-risk routes) | | git |
| 2026-11-26 | 112db7ad | docs: U6 stage-1 audit & implementation proposal (no code changes) | | git |
| 2026-11-26 | f922044b | feat: U6 — structured JSON request logging (metricsMiddleware + withRateLimit + handleApiError) | | git |
| 2026-11-26 | 5d11c2c6 | docs: U7 stage-1 audit & implementation proposal (no code changes) | | git |
| 2026-11-26 | b73beb0b | feat: U7 Phase 1 — withApiChain orchestrator + 5 pilot routes | | git |
| 2026-11-26 | d4925d24 | docs: U7 Phase 2 audit — 44 inverted wrapper sites across 43 files | | git |
| 2026-11-26 | 704ee35f | docs: U7 Phase 2 audit — reconcile exact 45 sites (27 GET + 17 POST/PATCH + 1 UPLOAD) | | git |
| 2026-11-26 | 76a6e8e4 | feat: U7 Phase 2 Batch A — migrate 27 GET routes to withApiChain | | git |
| 2026-11-26 | f680de0e | feat: U7 Phase 2 Batch B — migrate 17 POST/PATCH routes to withApiChain | | git |
| 2026-11-26 | 8468da7f | feat: U7 Phase 2 Batch C — migrate upload route + Phase 2 tests + ledger | | git |
| 2026-11-26 | 2ea04607 | docs: U7 Phase 3 audit — 234 multiline inverted wrapper sites across 229 files | | git |
| 2026-11-26 | 78d7600a | docs: U7 Phase 3 audit — reconcile all 996 exported HTTP method sites across 798 files | | git |
| 2026-11-26 | 392300ef | docs: U7 Phase 3 audit — complete 798-file and 996-site reconciliation | | git |
| 2026-11-26 | 1110c544 | feat: U7 Phase 3 Batch 3A — migrate 18 POST/PATCH routes to withApiChain | | git |
| 2026-11-26 | 8f2c872b | feat: U7 Phase 3 Batch 3B — migrate 77 admin/sysadmin GET routes to withApiChain | | git |
| 2026-11-26 | 1c860d37 | feat: U7 Phase 3 Batch 3C — migrate 139 domain GET routes + ledger | | git |
| 2026-11-26 | a8edf4a8 | feat: U8 — edge 413 payload-size cap, x-request-id sanitization, and audit/worker correlation | | git |
| 2026-11-26 | a55622ca | fix: U9 — rewrite telegram-notify.sh in Node.js (removes python3 dependency) | | git |
| 2026-11-26 | 7c288c21 | feat: U10 — S3 offsite backup upload path (disabled by default) + ledger | | git |
| 2026-11-26 | 562cd4eb | docs: pre-deployment readiness audit (READY WITH CONDITIONS, no deploy) | | git |
| 2026-11-26 | a1b849a7 | feat: U8.1 — streamed body-size enforcement in setupBodyCaching + S3 HeadObject verification | | git |
| 2026-11-26 | 9e4bacbd | feat: UI, interaction & architecture audit — fix dead links, CSS typos, stubs, and KPI drill-downs | | git |
| 2026-11-26 | 39f635ff | docs: add 100% UI page coverage matrix (466 routes browser-audited) | | git |
| 2026-11-26 | fa8bbed3 | fix: resolve all 500 API errors found in 466-page browser audit + sibling gate_logs routes | | git |
| 2026-11-26 | 353c7240 | fix: Date.toISOString in announcements/active + attendance_records.person_id in faculty-tracking/monthly | | git |
| 2026-11-26 | 00523650 | docs: update ui-page-coverage-matrix.md — 11/11 post-deploy fixes verified (0 500s, 0 stubs) | | git |
| 2026-11-26 | d2341ae7 | fix: derive worker-shifts/monthly from worker_attendance_logs | | git |
| 2026-11-26 | 82badc69 | docs: update ui-page-coverage-matrix.md — 458/467 (98.1%) VERIFIED, 0 500s, 0 stubs | | git |
| 2026-11-26 | 25de904b | docs: 100% UI page coverage achieved — 466/466 routes browser-verified (0 500s, 0 stubs, 0 overflow) | | git |
| 2026-11-26 | 45f0c42d | docs: sync canonical architecture, stack, readiness, and ledger docs with deployed 25de904b state | | git |
| 2026-11-26 | c04e3b7b | docs: update HANDOVER.md, SECURITY_CHECKLIST.md, and AI_ARCHITECTURE.md to match live deployed stack | | git |
| 2026-11-26 | 234cd579 | docs(roles): update _overview.md, admin.md, and principal.md to match live middleware, schema, and routes | | git |
| 2026-11-26 | 700f74b5 | docs: update RUNBOOK.md, SECURITY.md, and INDEX.md to match live U3-U8.1 stack and filenames | | git |
| 2026-11-26 | 711b7156 | docs: fix TECH_STACK.md diagram, CONTRACT.md warden wording, and PERMISSIONS_ARCHITECTURE.md corruption | | git |
| 2026-11-26 | d86e4edd | feat: add scoped group chat, authority bridge, role-aware agent gateway, and evals | | git |
| 2026-11-26 | 32dfee8b | Merge pull request #336 from jntucej/feat/group-chat-and-role-agent | | git |
| 2026-11-26 | 4c4d718d | fix(ui): standardize role shells, remove RoleChrome footer, fix double inspectors and dynamic data | | git |
| 2026-11-26 | c9d831a2 | fix(ui): remove nested shells, standardize z-index scale, and clean up shared primitives | | git |
| 2026-11-26 | cae3c44c | feat(ui): migrate to HeroUI v3 + full reactivity overhaul | | git |
| 2026-11-26 | e6755866 | fix(css): restore @import '@heroui/styles' — it loads Tailwind CSS, not CSS-in-JS | | git |
| 2026-11-27 | 0c350742 | docs(gate-monitoring): add spatial-people-map engine + categorized dashboards recreation | | git |
| 2026-11-27 | 027324e5 | ui(gate-monitoring): unify SpatialPeopleMap layout with reference dashboards and fix Tailwind v3 classes | | git |
| 2026-11-26 | e13f5f12 | docs: reconcile root docs, core architecture docs, and add reconciliation ledger | | git |
| 2026-11-26 | 129b9879 | docs: complete documentation reconciliation across KB, roles, workflows, and ledger | | git |
| 2026-11-27 | 137b86cb | feat(ui,observability): integrate SpatialPeopleMap, unified dashboard widgets, and Loki/Prometheus endpoints | | git |
| 2026-11-27 | 2fa35f98 | docs(gate-monitoring): add campus analytics dashboard recreation | | git |
| 2026-11-27 | df23c4da | feat(analytics): add /api/analytics/campus endpoint and CampusAnalyticsDashboard across role analytics pages | | git |
| 2026-11-27 | ed7d4092 | fix(api): use exact users.status, department_id, sessions, and delegations columns | | git |
| 2026-11-27 | 72c63d78 | fix: null-safety for sysadmin/bot summary + UI coverage matrix | | git |
| 2026-11-27 | 42589951 | Merge remote-tracking branch 'origin/fix/ui-standardization-and-polish' | | git |
| 2026-11-27 | 2d093a51 | fix(auth): hydrate student persona, gender, hostelBlock, and roomNumber on login and session | | git |
| 2026-11-27 | 402802df | fix(principal): restore PrincipalEmptyState.tsx after merge | | git |
| 2026-11-27 | ae97305f | fix(analytics): query announcements table instead of non-existent circulars | | git |
| 2026-11-27 | a7d0f4a1 | feat(ui,analytics): add role-tier data-ui-preset tokens, /api/admin/analytics/alyze, and deputy-warden/operator SpatialPeopleMap | | git |
| 2026-11-27 | 55ddfe75 | chore: remove UX_FORENSICS audit artifacts | | git |
| 2026-11-27 | a80bb21b | feat(analytics): wire CampusAnalyticsDashboard to /api/admin/analytics/alyze with 6 KPIs and 3-tab Sankey | | git |
| 2026-11-27 | 63db6c4f | fix(theme): default female students to sakuga theme when personalization_prefs is unset | | git |
| 2026-11-27 | 0c41ea6b | fix(ui): IST greeting timezone, once-per-day wish dismissal, report export toast, gate curfewMinutes | | git |
| 2026-11-27 | 57bf6dd0 | feat(profile): standardize role profile pages across all 12 missing/stub role routes | | git |
| 2026-11-27 | 85c5bb7e | fix(chat): pass RLS userId/role context and set app.user_id in postgres helper | | git |
| 2026-11-27 | 515e15f5 | docs(roles): reconcile role meta-docs with live codebase and route tree | | git |
| 2026-11-27 | fdc8cfe5 | docs(roles): reconcile admin, sysadmin, operator, supervisor, and worker role docs against actual route tree | | git |
| 2026-11-27 | 9b36ca94 | docs(roles): reconcile principal, VP, dean, chief_warden, caretaker, hostel_manager, mess_incharge, emo against live route tree | | git |
| 2026-11-27 | 21bc5237 | refactor(dashboards): dedup 3x MorningBrief into shared component | | git |
| 2026-11-27 | 840abd0c | fix(analytics): strip synthetic values from /admin/analytics/analyze + /analytics/campus | | git |
| 2026-11-27 | a80bcdbb | fix(dashboards): replace placeholder/stub metrics with real data + wire inspector bridge | | git |
| 2026-11-27 | 5ae53e96 | refactor(consolidate): unify WidgetBoundary + KpiCard into single shared implementations | | git |
| 2026-11-27 | 2ef27431 | feat(analytics): add canonical @/components/analytics barrel module | | git |
| 2026-11-27 | 4b9e0788 | docs(brand): add UCEJ logo animation pack (ucej-logo.zip) | | git |
| 2026-11-27 | 2784e2f7 | feat(batch-b): HOD home operational bands + single inspector + real scorecard; faculty attendance delayed column | | git |
| 2026-11-27 | 2e328578 | fix(batch-c): live gate curfew + supervisor insights + clean health banners; sysadmin telemetry verified real | | git |
| 2026-11-27 | 768b57fd | feat(viz-kit): add shared HorizontalPillBarList + RadialGaugeCard, wire into campus analytics + docker fleet | | git |
| 2026-11-27 | a0d87015 | feat(board-1): teacher-ops attendance widgets wired to real class roster | | git |
| 2026-11-27 | 96712fb8 | fix(admin-overview): replace 3 fabricated stubs with real queries | | git |
| 2026-11-27 | b1207f67 | feat(board-2): add GenderDonutChart + DualSeriesBarChart, wire into /admin/overview | | git |
| 2026-11-27 | 1f160ddf | feat(board-3): SegmentedKpiStrip + StatusFilteredActivityFeed wired into /admin/ops | | git |
| 2026-11-27 | 37ab50b8 | refactor(board-1): drop set-state-in-effect lint warnings in StudentPicker + AttendanceStatusBoard | | git |
| 2026-11-27 | 2e1cfda9 | feat(brand): canonical BrandLogo system + UCEJ crest assets across all shells; close 2 backend gaps | | git |
| 2026-11-27 | 2221cfaa | refactor(icon): replace generated icon.tsx with static crest tile | | git |
| 2026-11-27 | d73c4234 | feat(ui): add HeroUI v3 wrapper primitives (Tabs/Switch/Toggle/Meter/AlertDialog/Popover/Tooltip/Pagination/InputOTP/Tag/Disclosure/ScrollShadow/Calendar/Field/Table); touch-aware HelpTip + bottom-bar safe-area | | git |
| 2026-11-27 | 883096af | feat(brand): wire BrandLogo crest into all role-shell sidebars/topbars/drawer (Role, Principal, HOD, VP, Operator) | | git |
| 2026-11-27 | 1fa4b163 | feat(brand): add hires alpha-channel UCEJ crest + /api/brand/logo endpoint (on-demand ?size= resize, white-composite for print); bypass rate-limit for /api/brand | | git |
| 2026-11-27 | 2ef0f865 | feat(touch): migrate hover-only previews to HeroUI Popover/Tooltip + PIN/segmented controls to InputOTP/Tabs for mobile | | git |
| 2026-11-27 | 8cada601 | feat(sysadmin-monitoring): read-only infrastructure observability hub + embedded Grafana | | git |
| 2026-11-27 | 944f31c0 | feat(grafana): pass viewer service-account token env to web+worker; dedupe KIOSK_SESSION_REQUIRE_PIN | | git |
| 2026-11-27 | f7899c5b | harden(boot): write a crash-loop marker before the KIOSK hard-exit so a restart:always loop is diagnosable | | git |
| 2026-11-27 | 5e35cca9 | fix(ops-agent): point sysadmin ops probes at the resolvable gate_worker host | | git |
| 2026-11-27 | 25a126c9 | docs: agents-models-workflows as-built design + reality check (ops-agent verified, AI/model-runtime Ollama reachability bug, autonomous loops) | | git |
| 2026-11-27 | 630220c2 | feat(ai): demand-aware AI resource manager (spec orchestration layer) | | git |
| 2026-11-27 | 725ef8b8 | feat(sysadmin): unified AI Agent Command Center (5-tab hub) + silent-failure fix + demand-aware AI docs | | git |
| 2026-11-27 | ad9e1efc | feat(sysadmin): 5 AI Agent Command Center tab components (real data, no mock, no silent catches) | | git |
| 2026-11-27 | 1b119434 | deploy(ai): wire Ollama host reachability into the repo compose (the deployed file) | | git |
| 2026-11-27 | e9511397 | fix(metrics): query audit_logs.timestamp instead of nonexistent created_at | | git |
| 2026-11-27 | 6ea4e0de | fix(ui): export Switch named symbol and add HeroUI AlertDialog wrapper | | git |
| 2026-11-27 | f25d9486 | fix(rls): add write policies for agent_traces, chat_messages, chat_groups, doubts, and knowledge | | git |
| 2026-11-27 | deade7c9 | fix(agent-traces): pass RLS userId/role context to query() | | git |
| 2026-11-27 | a747cbce | fix(postgres): also set app.role GUC for agent_traces and class_doubt RLS policies | | git |
| 2026-11-27 | e73053dc | fix(sysadmin): define VALID_TABS in server page instead of importing from 'use client' module | | git |
| 2026-11-27 | ae1ee801 | fix(sysadmin/gates): fix invisible text-white contrast on light surfaces and hoist ContextSituationBar | | git |
| 2026-11-27 | 046f5a5b | feat(hierarchy): mobile-friendly SpatialPeopleMap, move full graph to /sysadmin/roles, add scoped /<role>/hierarchy pages | | git |
| 2026-11-27 | 4713e564 | fix(hierarchy): type allowedRoles as Role[] in ScopedHierarchyPage | | git |
| 2026-11-27 | 57d3b1e1 | feat(org-map): enforce role-to-area allowlist (403) and return caller scope | | git |
| 2026-11-27 | 49189625 | feat(ui): add 4-band FeatureContextPage wrapper and upgrade thin report pages | | git |
| 2026-11-27 | 341960b0 | fix(ui): use NodeStatus 'online' in FeatureContextPage | | git |
| 2026-11-27 | 6000b8f2 | feat(sysadmin): add sequential 6-hierarchy SysAdminRolesHierarchyMap on /sysadmin/roles | | git |
| 2026-11-27 | 024648f4 | feat(sysadmin): hydrate live backend accounts per role in SysAdminRolesHierarchyMap | | git |
| 2026-11-27 | ae4a1f80 | fix(ui): fix /brand/logo.png icon metadata, clickable UnifiedCampusCalendar day/event drawer, and live Loki logs in ServiceInspector | | git |
| 2026-11-28 | 62fac5a4 | fix(instrumentation): skip Node-only guards in development mode to avoid Edge sandbox crash | | git |
| 2026-11-28 | 3c1d05b6 | fix(greetings): enforce single-greeting-owner rule — remove duplicate greetings from StudentLivingHub, TodayStatus, MorningBrief | | git |
| 2026-11-28 | 3be7c5d3 | fix(dev): honor PUBLIC_BASE_URL for COLLEGE.baseUrl so dev metadata/canonical use the reachable Tailscale origin instead of localhost | | git |
| 2026-11-28 | 0c734825 | fix(dev-csp): allow http:/ws: and drop upgrade-insecure-requests in dev so raw-IP Tailscale HMR works (prod CSP unchanged) | | git |
| 2026-11-28 | 8acb1972 | fix(dev-hsts): skip HSTS header in development so raw-IP Tailscale HTTP path works in Safari (prod keeps HSTS) | | git |
| 2026-11-28 | a87d055c | operator: 3-zone /gate/[gateId] desk + reliable Scanner + UUID-free UI | | git |
| 2026-11-28 | a5355506 | harden(ui): sweep raw UUID & internal-detail leaks from non-sysadmin UIs | | git |
| 2026-11-28 | e3baa0ca | feat(sysadmin): add AlertDialog UI wrapper + ignore model-runtime build output | | git |
| 2026-11-28 | b18f70cc | chore(eslint): remove unused imports in Agent Command Center wrappers | | git |
| 2026-11-28 | b4bae5cb | ui(bot): merge 'Pending for Me' + 'Unnoted Circulars' into one quick-action | | git |
| 2026-11-28 | c1e5a807 | lockdown: rule-based scoped engine + Principal-only lift + two-person approval + real-time fan-out | | git |
| 2026-11-28 | 0358097b | Closed-loop UI: de-nest spatial maps, full-context lockdown, auto-categories, inside/outside dashboards | | git |
| 2026-11-28 | 66498ca4 | ui(dashboards): consolidate reference designs + zero-hardcoding catalog | | git |
| 2026-11-28 | 38d14222 | ui(student): wire high-context cards into sub-pages + kill fabricated defaults | | git |
| 2026-11-28 | c3f4a451 | ui(student): wire mess-bill + dashboard data to 4 more cards | | git |
| 2026-11-28 | cc7fee41 | feat(policy): config-driven JJR-agnostic attendance/condonation engine + hall-ticket lock | | git |
| 2026-11-28 | 486e9f11 | fix(policy): drop unused catch var in hall-ticket-eligibility | | git |
| 2026-11-28 | e0e71c53 | feat(campus-os): zero-hardcoding Phase 1-5 (bridge + extend, not wipe) | | git |
| 2026-11-28 | b240983d | fix(campus-os): clone_academic_regulation returns CODE@vN (lean table has no UUID PK) | | git |
| 2026-11-28 | 7277ed2f | fix(policy): resolve regulation_code dynamically in condonation INSERT (zero-hardcoding) | | git |
| 2026-11-28 | f4abc604 | feat(campus-os): governance tables + facility seeds + dynamic workflow form + lifecycle worker | | git |
| 2026-11-28 | 68836e01 | chore: add migration 52 file to repo (governance tables + facility/workflow seeds) | | git |
| 2026-11-28 | 121832d9 | feat(topology): add facility + org_unit actions to 1-click topology UI | | git |
| 2026-11-28 | 96f0f830 | feat(autonomous-orchestrator): event-driven policy loops w/ 4 bug-fix guardrails | | git |
| 2026-11-28 | e8b753b9 | feat(campus-os): operational policy seeds + approval-tier routing + retention sweep | | git |
| 2026-11-28 | ea021433 | feat(campus-os): versioned policy-as-data (routing/governance/retention/spatial) | | git |
| 2026-11-28 | ba15d10b | fix(worker): orchestrator as single JS source of truth; migration tracking | | git |
| 2026-11-28 | d5874404 | docs: fix stale orchestrator.ts reference in worker JS header | | git |
| 2026-11-28 | 6bfb8288 | feat(reliability): 6-blind-spot autonomy layer + declarative execution kernel | | git |
| 2026-11-28 | 0bb65801 | fix(record): idempotency + outbox in same-tx; orchestrator debounce | | git |
| 2026-11-28 | 6b67e31f | feat(policy-console): admin console for the four versioned policy domains | | git |
| 2026-11-28 | 241398b7 | ops: AUTOPILOT control-plane service definition | | git |
| 2026-11-28 | d5170027 | fix(presence): guard nested envelope access in PresenceSplitPanel | | git |
| 2026-11-28 | 8a981b19 | feat(autopilot): wire AUTOPILOT agent system into Gate Monitor | | git |
| 2026-11-28 | 77b8f2c0 | fix(autopilot): pin external network to compose_gate-net | | git |
| 2026-11-28 | 5a501af2 | fix(autopilot): use POSTGRES_PASSWORD for the autopilot DSN | | git |
| 2026-11-28 | 5e4b6356 | fix(autopilot): correct ExecutionMode enum + bridge DSN derivation + healthcheck | | git |
| 2026-11-28 | ec060541 | fix(autopilot): derive bridge DSN from worker env (not pool props) | | git |
| 2026-11-28 | 47bfa5c5 | fix(migration-58): plain unique index for idempotency dedup | | git |
| 2026-11-28 | 21846419 | feat(student-os): catalog-driven Student OS hub + contract backing | | git |
| 2026-11-28 | eaf4dacf | feat(campus-os): Faculty OS dashboard + Student remaining screens + Governance Console + Dev Harness | | git |
| 2026-11-28 | 5942dbaa | feat(campus-os): HOD OS dashboard — catalog-driven, zero-hardcoded, live-DB | | git |
| 2026-11-28 | cc323f42 | fix(campus-os/hod): correct live-DB status enums + closed-loop SLA/KC/privacy | | git |
| 2026-11-28 | 063b5400 | feat(campus-os/principal): Principal OS dashboard — 3 routes, zero-hardcoded, live-DB | | git |
| 2026-11-29 | 341c252a | feat(campus-os/oie): OIE / Exam Branch dashboard — 3 routes, zero-hardcoded, live-DB | | git |
| 2026-11-29 | a3f0d555 | feat(campus-os/hostel): Hostel & Security dashboard — 3 routes, zero-hardcoded, live-DB | | git |
| 2026-11-29 | b2ec494b | feat(campus-os/sysadmin): Sysadmin / Custodian dashboard — 3 routes, zero-hardcoded, live-DB | | git |
| 2026-11-29 | 0443badf | fix(campus-os): parse POST JSON body explicitly in OIE/Hostel/Sysadmin routes | | git |
| 2026-11-29 | 6b44ee69 | feat(campus-os/admin): ADMIN Office Steward dashboard — /admin/steward, zero-hardcoded, live-DB | | git |
| 2026-11-29 | ebe40ffe | feat(campus-os/vice-principal): VICE_PRINCIPAL catalog-filtered sub-role in /principal shell | | git |
| 2026-11-29 | 014222dd | feat(campus-os/staff+deputy-warden): STAFF counter sub-role + DEPUTY_WARDEN parent-clearance guard | | git |
| 2026-11-29 | fbaf98bf | feat(persistence): production gap-fill kernel + lib/kernel services | | git |
| 2026-11-29 | 46246b61 | feat(campus-os/staff): wire STAFF counter shell into /admin + 4-mutation harness | | git |
| 2026-11-29 | 5741778f | feat(campus-os/ops): MESS_INCHARGE+CARETAKER+SUPERVISOR+WORKER /ops shell (4 roles, 2 routes) | | git |
| 2026-11-29 | 06436f22 | Add /family shell (PARENT/GUARDIAN/VISITOR) — 5 API routes + FamilyShell + harness + 2 pages; live-DB consent/dues/visitor-pass with processed_events dedup + PARENT_CC; zero-hardcoded catalog-filtered; tsc 0 | | git |
| 2026-11-29 | 1955d1fc | Dedup lib/kernel: relay/sweep/archival now delegate to worker job modules (single source of truth); remove 3 divergent SQL copies; keep catalog-cache + llm-circuit-breaker in-process | | git |
| 2026-11-29 | 8c629f59 | Remove auto-poll-deploy.sh + gate-monitor-poller.service (dev-tree wiping poller) | | git |
| 2026-11-29 | 209ab3ee | feat(ui-redesign): student hub BFF slice + shell/inspector hardening + audit docs | | git |
| 2026-11-29 | 7c468839 | refactor(shared-widgets): dedupe SectionCard/StatCard/WeekBar copies | | git |
| 2026-11-29 | 9492d341 | style(hub+untracked trio): token-based styling, remove hardcoded hex/slate | | git |
| 2026-11-29 | b0f22325 | docs(ui-redesign): update registry + master context after dedupe slice | | git |
| 2026-11-29 | d9a9521f | docs(ui-redesign): brainstorm all 14 persona workspaces + admin/sysadmin/group consolidation | | git |
| 2026-11-29 | 0464935d | feat(student+chat): SOS in nav, /id merges QR tabs, /chat role+state audit | | git |
| 2026-11-29 | 7fe24e20 | fix(pdf-scanning): visible error/loading states on both OCR surfaces | | git |
| 2026-11-29 | 70aa8e0a | chore(build): add clean:cache script + chat group member seed | | git |
| 2026-11-29 | 9d06e883 | feat(student): productionize JJR23 Student Dashboard — exact reference UI | | git |
| 2026-11-29 | 80201b5c | feat(student): restructure to JJR23 6-module navigation + mobile tab bar | | git |
| 2026-11-29 | 471975a3 | feat(student): port all pending reference features — exact UI parity | | git |
| 2026-11-29 | 6aa35cfe | feat(hod): productionize HOD OS dashboard — Stage-2 Authority Bridge & BoS/IQAC kernel | | git |
| 2026-11-29 | 9703ad96 | feat(principal): parity polish — lockdown banner, eligibility bar, dry-run publish gate, static campus map | | git |
| 2026-11-29 | 16d15fdf | feat(admin): productionize ADMIN webhook ingress (SBI Collect / UPI idempotency via processed_events) + migration 64 | | git |
| 2026-11-29 | 6f94ed59 | feat(faculty): Stage-1 Gatekeeper kernel — DB schema, 6 APIs, 6 screens, zero hardcoded rules | | git |
| 2026-11-29 | 3cda3dbb | refactor: remove legacy (approver)/faculty tree — canonical routes live in src/app/faculty | | git |
| 2026-11-29 | 8d7ab739 | feat: 3D campus digital twin map with MapLibre GL | | git |
| 2026-11-30 | 6b7e91ff | fix: unique keys in RollingDigits — use index instead of digit value | | git |
| 2026-11-30 | 6cb8ff20 | fix: eliminate hardcoded numbers on homepage — source from /api/home/live | | git |
| 2026-11-30 | 261b125b | fix: BrandLogo disappearing on homepage | | git |
| 2026-11-30 | 1cca47d3 | feat: replace homepage with ORCHESTRATED. 6-beat dark-glassmorphic landing | | git |
| 2026-11-30 | b01d68b9 | feat: add /api/health/public zero-hardcoding homepage aggregator | | git |
| 2026-11-30 | bc2353b2 | feat: wire homepage to /api/health/public + restore original BrandLogo | | git |
| 2026-11-30 | a8b21beb | feat(sysadmin): consolidate legacy routes into kernel-health workbench | | git |
| 2026-11-30 | c28c73fe | feat(sysadmin): restructure all pages to consume unified /api/sysadmin/state | | git |
| 2026-11-30 | 3d1e6f00 | feat(sysadmin): implement full spec §1.1 + §4 power-user primitives | | git |
| 2026-11-30 | db3a2995 | feat: homepage derives all data from backend (zero-hardcoding, full slice) | | git |
| 2026-11-30 | d98ad985 | redesign: human-centred homepage — editorial, quiet, no card-grid slop | | git |
| 2026-11-30 | 041e7928 | feat(sysadmin): full UI replacement — port HeroUI Mission Control artifact | | git |
| 2026-11-30 | 61789fc6 | feat(sysadmin): redesign endpoint layer to emit UI-ready shapes | | git |
| 2026-11-30 | 89b6eb6d | feat(sysadmin): consolidate all 5 sysadmin routes into one responsive Mission Control page + add Form Schema Builder API | | git |
| 2026-11-30 | b8fe86a7 | fix(sysadmin): LatencySparkline crash on empty telemetry + seed data | | git |
| 2026-11-30 | 15bf145f | fix(sysadmin): stop nesting dashboard-in-dashboard on consolidated routes | | git |
| 2026-11-30 | 4daa71ee | refactor(sysadmin): retire old standalone dashboards + 13 dead components | | git |
| 2026-11-30 | 988c24f2 | feat(sysadmin): add Approvals + Smart Scheduling + CoC workbench tabs to Mission Control | | git |
| 2026-11-30 | 758e1512 | feat(sysadmin): single Mission Control console — 5 sections, 12 workbenches, all 10 shells re-hosted | | git |
| 2026-11-30 | 6d004b57 | feat(sysadmin): wire latency sparkline to live system load | | git |
| 2026-11-30 | 7d0cae35 | fix(sysadmin): resolve build errors from new workbench imports | | git |
| 2026-11-30 | 905fa3b8 | fix(sysadmin): stop nesting SysadminShell dashboard inside Mission Control | | git |
| 2026-11-30 | 760e8b11 | chore(sysadmin): remove desktop/390px preview switcher; keep consolidated-only layout | | git |
| 2026-11-30 | 56ccf05d | fix(sysadmin): drop unused Monitor import (leftover from preview-button removal) | | git |
| 2026-11-30 | 9c966e04 | fix(sysadmin): add missing /sysadmin/coc alias page (was 404) | | git |
| 2026-11-30 | 9476dc98 | redesign: Vercel/Geist + Apple HIG + Emil spring + impeccable craft | | git |
| 2026-11-30 | 5c9d8a35 | feat(sysadmin): add /api/sysadmin/conduct + wire CoC tab to live registry | | git |
| 2026-11-30 | d82544c6 | fix(sysadmin): Form Schema Builder crash when activeFormKey empty | | git |
| 2026-11-30 | 3f19dd8c | feat(sysadmin): add People workbench + fix ok() envelope on new tabs; keep all legacy features | | git |
| 2026-11-30 | 02bc9c6b | feat(sysadmin): add 'More Modules' catch-all workbench; consolidate 3 missing alias routes | | git |
| 2026-11-30 | b41e7218 | refactor(sysadmin): consolidate all 85 legacy pages into the single Mission dashboard | | git |
| 2026-11-30 | 9be66a11 | feat(sysadmin): redesign More Modules into live data panels (one dashboard) | | git |
| 2026-11-30 | c714eb65 | feat(sysadmin): single /api/sysadmin/modules aggregation endpoint for the dashboard | | git |
| 2026-11-30 | 282c226d | fix(sysadmin): remove dashboard-in-dashboard nesting + complete module panels | | git |
| 2026-11-30 | 214ad57c | fix(sysadmin): modules/people/coc fetches carry the session cookie | | git |
| 2026-11-30 | 193a88fc | fix(sysadmin): Jobs panel dlq shape bug (was array, actually a count) | | git |
| 2026-11-30 | 11e20ee5 | feat(sysadmin): add Data & Import workbench (real bulk CSV + student import) | | git |
| 2026-11-30 | 157ec3a5 | feat(sysadmin): clean CRUD 'Manage' modules (replace stacked pages) | | git |
| 2026-11-30 | a5958bbd | feat(sysadmin): CRUD modules cover all API-backed resources | | git |
| 2026-11-30 | e75cfa1d | chore: untrack all_role_credentials.csv (plaintext seed passwords), gitignore it | | git |
| 2026-11-30 | 5cf408ac | feat(sysadmin): compact all legacy gap pages into 29 Manage modules | | git |
| 2026-11-30 | 2aa1e1cb | feat(sysadmin): Role Hierarchy as module + 2 high-context endpoints | | git |
| 2026-11-30 | 229dba04 | fix(sysadmin): point alumni + config-center modules at existing high-context endpoints | | git |
| 2026-11-30 | 5c2f1783 | fix(admin): bypass legacy AdminSidebar chrome on Control Plane root | | git |
| 2026-11-30 | a6f92fc6 | feat(sysadmin): add Mess + Profile modules, create high-context mess/overview endpoint | | git |
| 2026-11-30 | 5f706c7e | fix(sysadmin): Pass-4 UI smoke — graceful degradation + module data-shape fixes | | git |
| 2026-11-30 | fe2ff574 | chore: smoke-test login reads SMOKE_USER/SMOKE_PASS env (seed creds as fallback) | | git |
| 2026-11-30 | 3772e408 | feat(sysadmin): wire 7 orphan panels into More Modules + add Supabase missing-table degradation | | git |
| 2026-11-30 | e70fd495 | feat(sysadmin): wire AgentCommandCenter + SystemHealth + Grafana into OrphanPanels | | git |
| 2026-11-30 | 0842f5ea | feat(sysadmin): wire all 3 user sub-widgets via UserAdminPanel — zero orphans | | git |
| 2026-11-30 | e8be7266 | feat(admin): wire control plane to real backend via useCatalog + admin API | | git |
| 2026-11-30 | 2275f91e | feat(kernel): universal Circular & Approval Agent + Full-Context Authority Forwarding | | git |
| 2026-11-30 | 7d5e30ef | chore: finalize admin control plane and backend wiring sync | | git |
| 2026-11-30 | 9ada4fdb | merge subagent wiring (e8be7266) into main | | git |
| 2026-11-30 | e7f29a5f | refactor(admin): remove redundant 65/65 Mapped header badge | | git |
| 2026-11-30 | 8c084756 | fix(admin): enable smooth touch-scrolling (`-webkit-overflow-scrolling: touch`) on mobile admin layout | | git |
| 2026-11-30 | 11c88237 | fix(ui): ensure universal touch-scrolling and overflow-y-auto across all roles and viewports | | git |
| 2026-11-30 | 3f968e37 | refactor(admin): permanently delete legacy fragmented admin sub-pages, keeping only unified Control Plane at /admin | | git |
| 2026-11-30 | c869c4f3 | refactor(admin): remove legacy AdminSidebar shell from admin layout, making AdminControlPlane true standalone root | | git |
| 2026-11-30 | dd7c6635 | feat(kernel): universal Circular Agent — decision fix, atomic commit, tests, wiring | | git |
| 2026-11-30 | cd5835c8 | feat(admin): add PUT /api/admin/institutional-configuration endpoint to persist college_info updates | | git |
| 2026-11-30 | bc791cf0 | fix(admin): connect collegeInfo state to GET and PUT /api/admin/institutional-configuration so values persist across refreshes | | git |
| 2026-11-30 | 8a6bb5c9 | fix(admin): rename reserved 'key' prop to 'policyKey' in PolicyDryRunDrawer and AdminCompositeModules | | git |
| 2026-11-30 | 5bae36c2 | fix(principal): update PolicyDryRunDrawer call in PrincipalOsShell to use policyKey | | git |
| 2026-11-30 | 0ede8d4f | fix(principal): clean up remaining references to key in PolicyDryRunDrawer | | git |
| 2026-11-30 | 9bfbebd7 | fix(principal): restore key prop on StepUpModal call in PrincipalOsShell | | git |
| 2026-11-30 | d27ef640 | fix(principal): use standard 'key' prop on <li> elements in PolicyDryRunDrawer loop | | git |
| 2026-11-30 | 5c37af34 | fix(principal): use standard 'key' prop in table columns and drawer title in PolicyDryRunDrawer | | git |
| 2026-11-30 | b8359449 | Add principal front + 5 admin composite workbenches + universal governance migration | | git |
| 2026-11-30 | bb8c5f94 | feat(admin): add real data‑driven dashboard components and shared DataFetcher | | git |
| 2026-11-30 | 52147d0a | refactor(admin): replace hardcoded sidebar, add data‑driven AdminDashboard with real dashboards | | git |
| 2026-11-30 | 1c63f774 | feat(admin): add AdminActionPanel with action buttons and backend route | | git |
| 2026-11-30 | 8777daba | Front the Principal role: add PrincipalExecutiveMissionControl + fix 5 latent bugs | | git |
| 2026-11-30 | 8d74692b | Complete the SpatialMap <-> Roster bidirectional loop (Spatial View toggle) | | git |
| 2026-11-30 | bf0554e0 | Add per-role Spatial People Map pages (18 roles) + close spatial->roster loop | | git |
| 2026-11-30 | 89989fc9 | Close SpatialMap remaining spec gaps (focus pulse, roster focus, cache sync) | | git |
| 2026-11-30 | 8e98ff89 | feat(principal): add data‑driven widgets, PrincipalDashboard, and placeholder API routes | | git |
| 2026-11-30 | 9408a581 | Remove duplicate /(principal)/principal page that collided with /(approver)/principal | | git |
| 2026-11-30 | eb3abd07 | fix(auth): LEFT JOIN employee_details for employee_id in user query | | git |
| 2026-11-30 | 699838d3 | fix(mission): guard formSchemas.fields with || [] to prevent crash on undefined | | git |
| 2026-11-30 | ba0a1dd0 | fix(ui): align loading screen elements and guard MissionControl formSchemas | | git |
| 2026-11-30 | e1723e03 | feat(kernel): add 8 missing DB tables + middleware layer (governance, catalog, idempotency, spatial-privacy, bridge-and-ai) + outbox/policy-linter kernel + workers | | git |
| 2026-11-30 | d42d2a48 | feat(dashboards): wire all 4 role dashboards from HTML design — Student, Faculty, Principal, SysAdmin Control Plane (zero-hardcoded, data-driven, HeroUI v3) | | git |
| 2026-11-30 | a5756982 | feat(analytics): Alyze-inspired bento-grid analytics — 6 KPI cards, hourly bars, pill bars, Sankey funnels, live SSE traffic, admin+principal routes | | git |
| 2026-11-30 | 94da373c | fix(admin): point all 16 dashboard components at real API endpoints, fix DataFetcher to not dump raw HTML | | git |
| 2026-12-01 | 543cae62 | fix(sysadmin): guard PolicyConsoleClient rows from undefined (rows[0] crash) | | git |
| 2026-12-01 | d32823b4 | fix(auth): stop the /admin <-> /login redirect loop | | git |
| 2026-12-01 | 65925650 | fix(sysadmin): restructure /sysadmin control plane + fix data unwrapping | | git |
| 2026-12-01 | ff46c7c8 | restore(sysadmin): un-flatten 85 real sub-pages clobbered by the MissionControl consolidation | | git |
| 2026-12-01 | 1c350a6a | feat(sysadmin): replace /sysadmin control plane with HeroUI v3 Mission Control | | git |
| 2026-12-01 | 01895845 | revert(sysadmin): restore original SysadminControlPlane at /sysadmin | | git |
| 2026-12-01 | 7185f7e1 | fix(sysadmin): point /sysadmin at the most-connected UI (MissionControl, 12 endpoints) | | git |
| 2026-12-01 | 2d2ec5e0 | feat(sysadmin): wire all 28 pending /api/sysadmin endpoints into a System Diagnostics workbench | | git |
| 2026-12-01 | 7eecc798 | fix(sysadmin): wire live device roster + DB/cache + access hubs, guard NaN KPIs | | git |
| 2026-12-01 | 94b29ae7 | fix(sysadmin): wire /sysadmin/system hub to live DB/Redis/cron endpoints | | git |
| 2026-12-01 | aea2ba01 | fix(api): repair broken /sysadmin endpoints wired to old/phantom targets | | git |
| 2026-12-01 | a5ee7fe9 | refactor(sysadmin): make /sysadmin the new sectioned control plane | | git |
| 2026-12-01 | 8e531dc9 | fix(sysadmin): force dark console theme across all sysadmin pages | | git |
| 2026-12-01 | 58d7db65 | feat(sysadmin): remove R2/NAAC/NBA retention panel + force dark console theme | | git |
| 2026-12-01 | 54398c10 | fix(api): repair /api/admin/users + /api/sysadmin/rls/drift 500s | | git |
| 2026-12-01 | b26af95a | feat(sysadmin): wire 20 sub-page modules into the /sysadmin Mission Control dashboard | | git |
| 2026-12-01 | 35afefbf | feat(sysadmin): complete the Mission Control view wiring + ?view= deep-links | | git |
| 2026-12-01 | 8da2c3ae | feat(sysadmin): extract Live Workbench (Loki/Outbox/Catalog) into a full-page view | | git |
| 2026-12-01 | bec4cd2a | remove(sysadmin): strip the always-visible bottom Live Workbench dock | | git |
| 2026-12-01 | ea6dc673 | remove unused ChevronUp import (bottom dock removal) | | git |
| 2026-12-01 | ed4fc7e1 | feat(sysadmin): audit stats + infographics; feature-flags control surface | | git |
| 2026-12-01 | 36bd9429 | feat(sysadmin): branch drill-down, live session locations, loading alignment | | git |
| 2026-12-02 | 3f0322ce | gate: bootstrap .agent migration state + rust workspace (U0) | | git |
| 2026-12-02 | e30eff93 | gate: U1 — config wiring, /metrics Prometheus stub, typed AppError | | git |
| 2026-12-02 | bf265338 | gate: U2 — RBAC policy engine (real role registry + scoped resources) + SQLx provider | | git |
| 2026-12-02 | ac58ee24 | gate: U3 — JWT verify (HS256 key ring) + device binding + request chain | | git |
| 2026-12-02 | e6f623e4 | gate: U4 — gates + scan domain aligned to real schema + GET /api/gates contract | | git |
| 2026-12-02 | b5fa9089 | gate: U5 — visitor/occupancy/lockdown domain + use-cases + contract routes | | git |
| 2026-12-02 | ee8bfe12 | gate: persist U5 state (.agent/) | | git |
| 2026-12-02 | 63842848 | gate: U6 — event bus + SSE real-time delivery | | git |
| 2026-12-02 | 831168f0 | gate: U7 — AI gateway (untrusted-model boundary) | | git |
| 2026-12-02 | a3f7cdba | gate: persist U7 state (.agent/) | | git |
| 2026-12-02 | d2b9062f | gate: U8 — device adapters (RFID/biometric push) + lifecycle + security guards | | git |
| 2026-12-02 | 1e860f0e | gate: persist U8 state (.agent/) | | git |
| 2026-12-02 | 76847f01 | gate: U9 — identity & user lifecycle domain + RBAC-gated use-cases + contract | | git |
| 2026-12-02 | a0a714bb | gate: U10 — attendance domain + idempotent ingestion + corrections | | git |
| 2026-12-03 | 59a5b9cc | gate: U11 — KPI engine (registry, percentiles, escalation, role visibility) | | git |
| 2026-12-03 | f96c297c | gate: U12 — notification domain + delivery + preferences + retry/dead-letter | | git |
| 2026-12-03 | ed4c1fe5 | gate: U13 — cross-domain integration (shared ids, event contracts, authz, model boundary) | | git |
| 2026-12-03 | 4617759b | gate: persist U9-U13 state (.agent/) | | git |
| 2026-12-03 | 2f58b1f3 | gate: audit/reporting + background-job scheduling model (offline) | | git |
| 2026-12-03 | e85fa7cf | gate: persist state — all offline-safe units complete (166 tests) | | git |
| 2026-12-03 | b47edebf | feat(homepage): align homepage theme with login aesthetics and enhance logo scaling | | git |
| 2026-12-03 | d6b244e8 | refactor(login): remove text blocks from login hero and feature prominent large brand logo | | git |
| 2026-12-03 | 5733dde3 | refactor(login): display prominent brand logo at the top of the login card | | git |
| 2026-12-03 | 9684255b | feat(homepage): integrate new homepage components and design system from zip bundle | | git |
| 2026-12-03 | 77f2ef47 | refactor(login): remove redundant subtitles and helper text, clean up login card layout and alignment | | git |
| 2026-12-03 | 3076a98b | fix(auth): prevent hydration mismatch in LoginForm by deferring searchParams read until mount | | git |
| 2026-12-03 | bf46d9ea | fix(admin): use named imports in AdminDashboard to match on-disk panel exports | | git |
| 2026-12-03 | 86fe81e5 | feat(admin): restructure admin into modular sub-pages, redesign UI, add migrations + agent skill | | git |
| 2026-12-03 | a11a36a1 | fix(admin): restore manifest-driven admin console from Nov 27 (1b119434) | | git |
| 2026-12-04 | f8a1542e | fix(hod): guard against non-array API data in ApprovalsView & FocusMode | | git |
| 2026-12-04 | e5e34c66 | fix(hod): guard undefined identity in HodOsShell | | git |
| 2026-12-04 | aa0a49db | feat(hod): add mock for /api/hod/os/state so /hod/dashboard renders | | git |
| 2026-12-04 | 02cacfdb | feat(hod): add /hod/schedule weekly timetable page with period attendance & reviews | | git |
| 2026-12-04 | 9759a780 | feat(hod): add Create Class page (name + roll numbers + year/section/room) | | git |
| 2026-12-04 | 6eebb8c8 | feat(hod): mock POST /api/classes for offline create-class | | git |
| 2026-12-04 | 92b35221 | fix(hod): mock POST /api/classes body parsing | | git |
| 2026-12-04 | 0f1203c6 | feat(hod): class representatives (CR/ICR × Boys/Girls) pages + gender in roster API | | git |
| 2026-12-04 | e380e7ad | feat(hod): add clickable infographic cards with detail overview on HOD dashboard | | git |
| 2026-12-04 | 8bfb9041 | feat(hod): class teacher assignment per class (assign faculty as class teacher) | | git |
| 2026-12-04 | 2d7637fe | feat(hod): wire unwired endpoints - pulse, exam-review, flexible-class pages | | git |
| 2026-12-04 | 7d8a330d | feat(hod): add dedicated Class Reviews page (dept roll-up of session reviews) | | git |
| 2026-12-04 | d701d918 | feat(hod): make schedule periods clickable - open period detail modal with attendance & reviews | | git |
| 2026-12-04 | edebefde | fix(hod): fix committees shape in mock + guard against undefined | | git |
| 2026-12-04 | 445f2d9e | feat(hod): infographic cards link to dedicated overview pages + new /hod/eligibility page | | git |
| 2026-12-04 | fe6e1795 | feat(hod): per-class schedule filter with responsive timetable grid | | git |
| 2026-12-04 | 86bb77a4 | chore(hod): expand schedule mock data for better grid demo | | git |
| 2026-12-04 | e7667aef | feat(hod): add edit class details (name/room) to Class Teacher page | | git |
| 2026-12-04 | 70a519cc | feat(hod): add Configure Timetable page + timetable config on teacher page | | git |
| 2026-12-04 | b5c7c410 | feat(hod): redesign class creation as 3-step wizard (create → assign students → configure timetable) | | git |
| 2026-12-04 | 290f76d6 | feat(hod): add Faculty Assignment panel to /hod/faculty/directory (assign faculty to subjects/classes) | | git |
| 2026-12-04 | 86457aef | feat(hod): add Manage/Configure buttons to /hod/classes and /hod/schedule pages | | git |
| 2026-12-04 | 11c7471b | feat(hod): add live class status + student satisfaction to dashboard | | git |
| 2026-12-04 | 76092487 | feat(person): standalone student detail page at /person/[id] for any professional role | | git |
| 2026-12-04 | ce4a6716 | feat(person): extend student detail with attendance, complaints, and activity sections | | git |
| 2026-12-04 | 9189a04b | feat(person): add in/out movement logs to student detail page + new /api/students/[id]/movements endpoint | | git |
| 2026-12-04 | f70d378c | feat(person): add movement stop/allow control on student detail (authority-level gated) | | git |
| 2026-12-04 | cea38e72 | feat(hostel): restrict movement-stop to hostel hierarchy only | | git |
| 2026-12-04 | bc30cce7 | feat(hostel): movement-stop without reason, dashboard stopped-students widget + search, notifications | | git |
| 2026-12-04 | 21178fdd | feat(hod): enhance /hod/representatives with 4-slot grid + inline assignment per class | | git |
| 2026-12-04 | b88fee81 | fix(api): move movement-stop & movements routes to [id] folder (was mistakenly in [roll]) | | git |
| 2026-12-04 | c8dd076a | feat(hod): add dept pulse to /api/hod/os/state (attendance trend, faculty workload, recent incidents) | | git |
| 2026-12-04 | 812938d4 | fix(api): re-move movement routes to [id] (accidentally reverted to [roll]) | | git |
| 2026-12-04 | d0a393dd | feat(hod): add Department Pulse section to dashboard overview tab | | git |
| 2026-12-04 | 163a3ccd | feat(hod): add Needs Your Attention section to dashboard | | git |
| 2026-12-04 | e4aa5283 | feat(hod): add Today's Schedule to dashboard (today's classes + faculty) | | git |
| 2026-12-04 | abbdbd5e | feat(hod): add live classes to /api/hod/dashboard + faculty class drill-down endpoint & page | | git |
| 2026-12-05 | ba95e756 | fix(api): consolidate student dynamic routes to [id] (drop [roll] alias) | | git |
| 2026-12-05 | 94173ab6 | feat(hod): live session auto-detection, attendance/performance pages, freeze status, member drill-down | | git |
| 2026-12-05 | d6e2a1fa | feat(hod): Records Hub — single page to browse all stored records by entity type | | git |
| 2026-12-05 | 4661e2c3 | docs(hod): update evolution checkpoint for full HOD pass | | git |
| 2026-12-05 | 52e08f4c | feat(hod): real student attendance, class attendance drill-down, student detail | | git |
| 2026-12-05 | 7cc85c9f | feat(events): dedicated detail pages for campus events, alerts, movements, sessions | | git |
| 2026-12-05 | 71d6a42d | feat(faculty): unified Academics workspace, drill-downs, attendance + assignment flows | | git |
| 2026-12-05 | ce840351 | feat(student): connect record graph — subject→faculty nodes, today-class + attendance drill-downs | | git |
| 2026-12-05 | 1fba6b84 | feat(mess): connect meal record graph — token↔menu↔bill↔reviews↔special-event | | git |
| 2026-12-05 | 93ae36e5 | feat: multi-role surface expansions — all agent work | | git |
| 2026-12-05 | 5bd05bae | feat(mess): sync token+menu into one meal record graph (de-emphasize bill) | | git |
| 2026-12-05 | dad7ff4d | feat(mess): complete special-dish token workflow end-to-end | | git |
| 2026-12-05 | 8987fa2e | docs(gap-filler): faculty data-flow gap analysis + workflow completion + RBAC validation | | git |
| 2026-12-05 | c522478e | feat(mess): special-dish token workflow end-to-end (in-charge claim panel + audit + revoke) | | git |
| 2026-12-05 | 27e82616 | feat(gates): standalone gate monitoring page (supervisor) — unified movement log view | | git |
| 2026-12-05 | c044cf96 | feat(mess): rotating TOTP-style per-minute QR code for special-dish tokens | | git |
| 2026-12-05 | 7b59274b | docs(gap-filler): register gap-filler-application-completion skill | | git |
| 2026-12-05 | d8451575 | feat(mess): expose rotating per-minute code in token GET response | | git |
| 2026-12-05 | bf860895 | feat(oie): marks publish page for controller_examinations role | | git |
| 2026-12-05 | 68086ef1 | feat(student): study materials page | | git |
| 2026-12-05 | 891c8f55 | docs(gap-filler): update gap analysis — 3 gaps resolved (marks publish, materials, bridge) | | git |
| 2026-12-05 | 3ba7f376 | feat(mess): complete special-dish rotating token — UI + backend end-to-end | | git |
| 2026-12-05 | 16407ca0 | feat(mess): ROT serve/consume + in-charge Token Claims dashboard | | git |
| 2026-12-05 | 9ec53dae | feat(attendance): unified hierarchy attendance monitoring (admin) | | git |
| 2026-12-05 | 84553a61 | docs(gap-filler): record hierarchy attendance + remaining open gaps | | git |
| 2026-12-05 | 6a64e170 | docs(gap-filler): all gaps resolved — final audit confirms complete | | git |
| 2026-12-05 | 2d38532f | feat: apply gap-filler improvements across faculty, student, and attendance surfaces | | git |
| 2026-12-05 | 1cee6d94 | feat(notifications): attendance-based notification triggers | | git |
| 2026-12-05 | 4223e9ba | feat: apply remaining attendance and notification improvements | | git |
| 2026-12-05 | c2a6652f | feat(class-schedule): add gear attendant modal + API for time adjust and cancel | | git |
| 2026-12-05 | b41ce199 | feat: remaining supervisor report improvements | | git |
| 2026-12-05 | 02bb6bb1 | feat: add DrillDownNav containers across all roles for deep navigation | | git |
| 2026-12-05 | f2479925 | fix: dead DrillDownNav links across approver, guardian, exam, circulars, pages | | git |
| 2026-12-05 | ec8440cf | feat: remove hostel and money sections from student dashboard | | git |
| 2026-12-05 | 232ba621 | fix: wire student dashboard DrillDownNav to gate history, gate pass, passes, attendance, dispute | | git |
| 2026-12-05 | 44662e43 | feat: wire gate flow links to role dashboards | | git |
| 2026-12-05 | 686fee85 | feat: add CSV export for gate in/out flow across roles | | git |
| 2026-12-05 | 06829332 | feat: register parent and chief_warden role configs | | git |
| 2026-12-05 | eaa820c6 | feat: complete role mock fixtures + home CTA (U2) | | git |
| 2026-12-05 | e1aa73f1 | feat: position registry, hierarchy API, universal profile preview (U3+U4) | | git |
| 2026-12-06 | 98ebb414 | docs: document student-to-room assignment endpoint in hostel structure config | | git |
| 2026-12-06 | a489f470 | feat: add Export CSV to gate detail pages | | git |
| 2026-12-06 | 917408ba | feat: complete U5-U9 profile/position/hierarchy system | | git |
| 2026-12-06 | 3510e6f2 | feat: complete U5-U9 profile/position/hierarchy system | | git |
| 2026-12-06 | cb3fc1ff | feat: complete position/hierarchy write APIs + execution ledger | | git |
| 2026-12-06 | f8fbc8b0 | feat: wire LiveGuardsPanel into supervisor security ops (live operator & guard ping locations) | | git |
| 2026-12-06 | 85012208 | feat: caretaker duty schedule (recurring shifts, weekly publish, swaps, hours) | | git |
| 2026-12-06 | c040f1a6 | docs: add duty-schedule architecture doc + index entry | | git |
| 2026-12-06 | f5f0b4c2 | feat(principal): class schedule running/scheduled/idle + attendance by batch | | git |
| 2026-12-06 | 4640620a | feat: spatial-tree view of the live hierarchy engine | | git |
| 2026-12-06 | a90e0b84 | fix(spatial-tree): fix optional chaining on curr node lineage search | | git |
| 2026-12-06 | 87a3fcc5 | feat: commit all remaining uncommitted files (holidays module, academic day status, schedule route fix, spatial tree theme match, product evolution ledger) | | git |
| 2026-12-06 | 8be6d64f | fix(supervisor): stage remaining supervisor page changes | | git |
| 2026-12-06 | 50b76141 | fix(dashboards): stage operator and student dashboard polish changes | | git |
| 2026-12-06 | 3b50fc05 | fix(principal): stage principal page polish changes | | git |
| 2026-12-06 | 1d62c253 | fix(hod): stage hod page polish changes | | git |
| 2026-12-06 | b49a645a | fix(guardian): stage guardian page polish changes | | git |
| 2026-12-06 | 3b4af0ef | feat(calendar): stage holidays lib and remaining staff/schedule API changes | | git |
| 2026-12-06 | 1be72a5e | feat: add AcademicDayStatus component + /api/calendar/today + wire to role dashboards | | git |
| 2026-12-06 | 99eda929 | feat: show holidays in HOD ConfigureTimetable view | | git |
| 2026-12-06 | 050a28f7 | feat(student): show holidays in student timetable + fix duplicate "use client" directives | | git |
| 2026-12-06 | 977c391d | style(spatial-tree): restore midnight dark theme high-contrast tokens (#070B14 base, #0F172A elevated, slate-100 text, indigo/violet accents) | | git |
| 2026-12-06 | f2a316a3 | feat(spatial-tree): replace hardcoded clusters with backend /api/spatial-roster endpoint & high-contrast theme tokens | | git |
| 2026-12-06 | 4c38a9b6 | feat(spatial-roster): wire inspector links to role-specific dashboard routes via getDefaultRouteForRole | | git |
| 2026-12-06 | 563c5d21 | feat(rag): implement SelfGraph knowledge graph retrieval engine for the bot | | git |
| 2026-12-06 | 4eb342f0 | feat: commit all remaining uncommitted files across all directory trees | | git |
| 2026-12-06 | 310133b3 | feat(404): wire immersive interactive aquarium 404 page ('This page sank') globally across Gate Monitor | | git |
| 2026-12-06 | 3c483114 | refactor(bot): replace harbour-boat launcher with JarvisFloatingAgent glassmorphism overlay | | git |
| 2026-12-06 | 9ffddc41 | fix(bot): guarantee z-9999 on FloatingAgent orb via inline style | | git |
| 2026-12-06 | 0adc1b1a | feat(bot): UCEJ branding + click particles to open chat | | git |
| 2026-12-06 | 2ffb36d8 | feat: classes configuration + role configs + CCTV emergency + faculty attendance command center | | git |
| 2026-12-06 | d3870be4 | feat: rewrite Attendance Command Center from prototype + shared SVG chart primitives | | git |
| 2026-12-06 | 55edd81b | fix(security): block admin from delegating sysadmin role (L-03) | | git |
| 2026-12-06 | 14ce194e | fix(overview): distinguish 'unknown' from 'ok' when health check fails (D-02) | | git |
| 2026-12-06 | 4c8ca4c3 | fix(users): prevent suspending the last active sysadmin (U-02) | | git |
| 2026-12-06 | 263f9efd | fix(security): require auth for GET /api/operator/mode (G-02) | | git |
| 2026-12-06 | f4922a25 | fix(security): migrate /api/gate/devices to Postgres pool (G-03) | | git |
| 2026-12-06 | 7a9c1885 | docs(audit): complete autonomous role & page audit + security fixes | | git |
| 2026-12-06 | b24c42aa | docs(audit): correct invented pages + wrong counts, verify against source | | git |
| 2026-12-06 | d4e9b936 | docs(audit): per-role action & data matrix (all 12 role groups) | | git |
| 2026-12-06 | a2767c7f | docs(audit): add role-action-matrix + new student findings to report | | git |
| 2026-12-07 | d3ec2673 | fix(approvals): guard against non-array items in ActionFirstApprovalsWorkspace | | git |
| 2026-12-07 | 5a622b5a | feat(student): infographics, complete drill-down nav, and working subject detail | | git |
| 2026-12-07 | 65d72f4d | feat(ui): unified immersive aquarium 404 across every role | | git |
| 2026-12-07 | e92f234b | docs(audit): add UPEE role, route and product audit reports | | git |
| 2026-12-07 | edb58566 | fix(principal/hod/vp): null-safe counts + emergency in home dashboards | | git |
| 2026-12-07 | 255c1c57 | fix(principal/hod/vp home): null-safe all d?.subfield access | | git |
| 2026-12-07 | c84d565c | fix(LiveClassCard): null-safe data.counts access | | git |
| 2026-12-07 | 244bae8c | fix: null-safe data?.data access across 25 files | | git |
| 2026-12-07 | 50abe358 | fix(CampusKnowledgeCentre): null-safe docs/categories from API | | git |
| 2026-12-07 | 06d81f86 | fix(sidebar): duplicate /principal key in principal nav group | | git |
| 2026-12-07 | 86f7f192 | fix(sidebar): composite key for nav items to prevent duplicate key warnings | | git |
| 2026-12-07 | d8ed15e2 | feat(org-map): list everyone in the spatial hierarchy + fix broken /hierarchy wiring | | git |
| 2026-12-07 | eefab479 | feat(principal): embed live campus-ops drill-down in command center + attendance page | | git |
| 2026-12-07 | cb36ee30 | feat(record): real data for all record types + generic fallback body | | git |
| 2026-12-07 | aba13f36 | docs(gap-filler): log principal drill-down chain + record fetchers batch | | git |
| 2026-12-07 | 4fe7288f | feat(principal): own command center with cross-role infographics + presence/role sub-pages | | git |
| 2026-12-07 | 708d6f6f | docs(gap-filler): log principal command center + cross-role infographics batch | | git |
| 2026-12-07 | c69997f7 | fix(persons): allow principal + vice_principal to list the full roster | | git |
| 2026-12-07 | 108c9ef0 | docs(role-structure): 5-block role catalog grounded in real primitives | | git |
| 2026-12-07 | bdc395b7 | feat(staff-roster): leadership roster drill-down and permission forward bundle | | git |
| 2026-12-07 | 2a32efe0 | feat(roles): register T0 statutory committee role keys | | git |
| 2026-12-07 | 9c0433a3 | feat(roles): wire anti_ragging_committee end-to-end | | git |
| 2026-12-07 | b8ab75f1 | docs(catalog): mark anti_ragging_committee wired; list 9 remaining | | git |
| 2026-12-07 | d2f7abf2 | feat(registration): course-registration auto-mapping (corrected scope) | | git |
| 2026-12-07 | 83be4e16 | feat(registration): 3-stage approval pipeline + safe roster mutations | | git |
| 2026-12-07 | e469f7ed | docs(registration): implementation status — built vs pending | | git |
| 2026-12-07 | b9503bd7 | feat(registration): prerequisite + standing checks in verifyStudentRegistration | | git |
| 2026-12-07 | 2b86e8ba | docs(registration): prereq checks done; standing/duplicate still pending | | git |
| 2026-12-08 | 35b34758 | feat(faculty): pre-class confirmation, class-schedule flexibility, configured classes + staff/regulation workspaces | | git |
| 2026-12-08 | 641c1843 | feat(registration): scanned-form ingest via M2/M3 doc pipeline | | git |
| 2026-12-08 | 1c5a4d84 | docs(registration): mark PDF/OCR ingest built; window-check still pending | | git |
| 2026-12-08 | 1f0ac7d2 | feat(records): connect every record type to its canonical source | | git |
| 2026-12-08 | f63a6973 | refactor(operator): align nav + forward mutations via outbox | | git |
| 2026-12-08 | 5e2f21b8 | feat(worker): registration provisioning outbox consumer | | git |
| 2026-12-08 | abb788ef | fix(pwa): invalid manifest color vars causing black install background | | git |
| 2026-12-08 | 96551a40 | feat(registration): register downstream provisioning consumer | | git |
| 2026-12-08 | fe026562 | docs(registration): mark downstream provisioning consumer built | | git |
| 2026-12-08 | 8e22a4c5 | feat(registration): enforce active registration-window gate on upload | | git |
| 2026-12-08 | febaad85 | docs(registration): mark registration-window check built | | git |
| 2026-12-08 | 33ac7575 | feat(registration+grievance): standing gate, 4-way retention, grievance committee wiring | | git |
| 2026-12-08 | 9ff0f42b | feat(grievance): escalation ladder entry + docs update | | git |
| 2026-12-08 | 1e5ba54c | feat(committees): admin-only quorum + escalation-ladder for 8 statutory bodies | | git |
| 2026-12-08 | 28f5a502 | docs(committees): mark 8 statutory committees admin-only wired | | git |
| 2026-12-08 | a3e51af8 | feat(roles): make 10 committee keys grantable via admin role-management | | git |
| 2026-12-08 | 42b00119 | feat(operator): my-schedule panel backed by shift_post_assignments + shifts | | git |
| 2026-12-08 | ed274956 | docs(gap-filler): document operator/worker self-schedule batch | | git |
| 2026-12-09 | 21ea074c | feat(principal+vp): student register pages + presence/infographic panels + students overview API | | git |
| 2026-12-09 | a998b6c4 | feat(curriculum): pre-made curriculum studio + allocation windows + roster binding + student submit | | git |
| 2026-12-09 | caf7e73b | feat(catalog): multi-branch/multi-regulation catalog layer + branch/reg studio | | git |
| 2026-12-09 | 338448c8 | chore(migrations): reseed tenant_id defaults to live tenant UUID | | git |
| 2026-12-09 | 769f94a2 | feat(infographic): hero KPI strip + expandable detail on StudentInfographicPanel | | git |
| 2026-12-09 | 973eca62 | feat(infographic): wire per-student infographic + On Watch spotlight across all roles | | git |
| 2026-12-10 | 606e88f0 | refactor(mock): collapse mock-data modules + add dev:integration target | | git |
| 2026-12-10 | 5d561fc4 | feat(catalog): auto-assign binding engine (sections + offerings + windows) | | git |
| 2026-12-10 | b1db8991 | feat(catalog): manual-assign blueprint (stage → activate with dry-run) | | git |
| 2026-12-10 | 99faded3 | chore(scripts): add dev dataset applier + seed-dev-dataset | | git |
| 2026-12-10 | 8f325272 | chore(scripts): track hand-auditable dev dataset seed | | git |
| 2026-12-10 | e9ec6dad | feat(curriculum-studio): wire equivalency maps, governance drawer, role-separated views | | git |
| 2026-12-10 | 0f85c996 | fix(infographic): correct verdict status mapping + admin id cast | | git |
| 2026-12-10 | b890017a | fix(presence+infographic): IST today, presence staleness, verdict-window clarity; add studio roster+preview tabs | | git |
| 2026-12-10 | f0f59fc7 | feat(roster): real roster list route + wire studio roster tab to live data | | git |
| 2026-12-10 | 6f90fa07 | test(gate): fix jose/structuredClone/Uint8Array in jsdom env so gate suites run | | git |
| 2026-12-10 | a5983346 | feat(chat): consolidate group chat for students — stickers, @bot RAG, unlimited reactions, Knowledge Gap loop, SSE stream | | git |
| 2026-12-10 | 7f1095f4 | fix(chat): scope the consolidated group-chat hub to students only | | git |
| 2026-12-10 | add09482 | test(gate): make full gate suite runnable — ESM transforms + mock hardening | | git |
| 2026-12-10 | 1f213864 | feat(student-ui): advanced infographics for gate monitoring + attendance + fees | | git |
| 2026-12-10 | c983e3ca | docs(gap-filler): record filled gaps (chat scoping + student infographics) | | git |
| 2026-12-10 | 7df3cf91 | fix(api/admin/academic-automation): guard stub route behind the admin tier (ADM-B2-02) | | git |
| 2026-12-10 | 184ecae8 | docs(agents): add AGENT_TESTING.md — 5-dimension agent test contract | | git |
| 2026-12-10 | 50fd1528 | feat(exports): self-scoped CSV exports for student movements + faculty attendance | | git |
| 2026-12-10 | 4eaaa0ea | docs(gap-filler): record self-scoped CSV export fixes | | git |
| 2026-12-10 | 3016bbb8 | docs(skill-pages): add 4 skill-application pages (one per skill) | | git |
| 2026-12-10 | 7398f0d2 | fix(attendance): add attendance_records.class_id + status-case + subject_code bugs | | git |
| 2026-12-10 | 92a4458e | feat(skills): execute the 3 runnable skill-page deliverables | | git |
| 2026-12-10 | f0da18f5 | fix(tests): close 6 stale-test root causes in tests/unit (systematic-debugging pass) | | git |
| 2026-12-10 | da06e77b | feat(gate-history): interactive day/gate filters + Postgres-backed history | | git |
| 2026-12-10 | 36521788 | fix(a11y+e2e): close the 4 e2e reds found in the Playwright batch | | git |
| 2026-12-10 | b0edbfcd | Revert "fix(a11y+e2e): close the 4 e2e reds found in the Playwright batch" | | git |
| 2026-12-10 | 304faede | Revert "fix(tests): close 6 stale-test root causes in tests/unit (systematic-debugging pass)" | | git |
| 2026-12-10 | 8fff9aa7 | Reapply "fix(tests): close 6 stale-test root causes in tests/unit (systematic-debugging pass)" | | git |
| 2026-12-10 | 310d408f | Reapply "fix(a11y+e2e): close the 4 e2e reds found in the Playwright batch" | | git |
| 2026-12-10 | eb4e43d6 | feat(faculty-attendance): prefill take-attendance from last marks | | git |
| 2026-12-10 | 06de2a4b | docs(app-evolution): checkpoint + changelog for gate-history & faculty prefill work | | git |
| 2026-12-10 | 32d0b33e | feat(mock-to-real): remove fabricated live-feed generator, move types to neutral module | | git |
| 2026-12-10 | f8fe1284 | feat(mock-to-real): delete 6 dead scaffold analytics routes returning fake data | | git |
| 2026-12-10 | cbdee9b6 | feat(analytics): wire live traffic+webhooks analytics to real DB sources (mock-to-real) | | git |
| 2026-12-10 | 4e0d0281 | test(gate): polyfill structuredClone + crypto.randomUUID for jsdom arena | | git |
| 2026-12-10 | 3eeb5427 | fix(types): silence pre-existing implicit-any errors in sysadmin dashboards | | git |
| 2026-12-10 | cd255dfe | test(analytics): route-level tests for the mock-to-real traffic+webhooks endpoints | | git |
| 2026-12-10 | 16fb0b1d | feat(analytics): wire all analytics endpoints to real DB (no mock fallbacks) | | git |
| 2026-12-10 | c6ed903b | feat(analytics): remove dead sample*Dataset() generators (no callers) | | git |
| 2026-12-10 | 57099a54 | chore(hermes): sync all ECC skills into .hermes/skills (108 skills) | | git |
| 2026-12-10 | e612edf9 | fix(santa-loop round 1): address dual-review findings | | git |
| 2026-12-10 | 62a3125f | fix(analytics): honest empty state for buildHourlyPattern + webhooks empty test (santa suggestions) | | git |
| 2026-12-10 | 89610dc3 | fix(@ts-nocheck burn-down): remove from 3 smaller files (operator/advanced, hod/contents, principal/contents) | | git |
| 2026-12-10 | 0bdc2dff | docs(impeccable): init PRODUCT.md + document DESIGN.md (graphite token system) | | git |
| 2026-12-10 | 0c19fff1 | feat(audit): Gate Monitor role audit report + machine artifacts | | git |
| 2026-12-10 | 09ad09af | docs(audit): update MESS_INCHARGE status UI_ONLY + roles summary table | | git |
| 2026-12-10 | 922ad37b | docs(audit): restore repomix XML artifacts accidentally deleted in prior commit | | git |
| 2026-12-10 | e1799392 | docs(audit): fix D-001..D-009 | | git |
| 2026-12-10 | 200a36b3 | docs(audit): finalize mess_incharge status as VERIFIED with full wiring, D-010 completed | | git |
| 2026-12-10 | 0158bf30 | feat(supervisor): wire PARTIAL pages end-to-end | | git |
| 2026-12-10 | 7cc79fa3 | docs(audit): supervisor now FULLY WIRED (26 pages), 5 new endpoints | | git |
| 2026-12-10 | 840ba66e | docs: feature context by role (user-facing capabilities) | | git |
| 2026-12-11 | 409464a1 | docs: update feature context by role and evidence checklist | | git |
| 2026-12-11 | aec95f7f | docs: expand feature context by role from RBAC capability matrix | | git |
| 2026-12-11 | 11a474ed | docs: add per-page context (title + sections) for all 625 pages | | git |
| 2026-12-11 | bafc0c8e | docs: fill page context for all 625 pages (titles + sections/endpoints) | | git |
| 2026-12-11 | 11b8efd5 | docs: write real page purpose for all 625 pages (sections, redirects, endpoints resolved) | | git |
| 2026-12-11 | c12e4f7a | docs: upgrade last 7 page purposes from agent page review | | git |
| 2026-12-11 | 32fa041a | docs: remove JSX {placeholder} artifacts, add real static/situation-bar context for all 625 pages | | git |
| 2026-12-11 | 82ada9a0 | feat: Phase 1 face-time & reconciliation foundation — migration 003, catalog policies, 4 API stubs, 9 new pages, 5 infographic components | | git |
| 2026-12-11 | bfdb6c72 | feat: embed 5-ring face-time sunburst in occupancy + StackablePresenceInspector drawer | | git |
| 2026-12-11 | 8f49eb9e | feat: reconciliation evaluator engine (bunking/proxy/late-checkin) + person timeline API + anomaly action endpoint | | git |
| 2026-12-11 | 5f345f5e | feat: 1-min silence ticker + gate-punch processor (dedup/debounce/monotonic) + cron route | | git |
| 2026-12-11 | ae1458ae | refactor: rename Face Time → Presence across new presence surfaces (file + components + copy) | | git |
| 2026-12-11 | c91cd752 | docs: regenerate page context (633 pages, incl. 9 new presence/movement/reconciliation routes) | | git |
| 2026-12-11 | 29b5f672 | feat: wire movements page — presence rings + dept bars → Stackable inspector, heatmap → gate/hour filter | | git |
| 2026-12-11 | 77d3f0e5 | feat: reconciliation page — diverging bar + live anomaly queue with resolve/dismiss/forward actions | | git |
| 2026-12-11 | f303c76b | feat: wire movements drawer to person timeline API (candidate picker + load) | | git |
| 2026-12-11 | f8e44ba6 | feat: movements page consumes live feed (rings, dept bars, heatmap wired to ledger) | | git |
| 2026-12-11 | af8bc39a | feat: wire principal/VP/HOD presence & reconciliation pages to live APIs | | git |
| 2026-12-11 | 564c175e | feat: PresenceKpiStrip on staff/faculty/workers pages (Total/Inside/Late/Avg from presence matrix) | | git |
| 2026-12-11 | 98912f3e | feat: backend-derived presence + dynamic taxonomy + uncategorized side-bucket (04 migration, resolver, taxonomy-tree/list/uncategorized APIs, filter bar, side panel, rings/bars, command center wired into occupancy + principal presence) | | git |
| 2026-12-11 | 9dc6fc45 | feat: add PresenceKpiStrip to students, hod/attendance, hod/faculty/attendance, supervisor/shift/live, principal/operations/gates | | git |
| 2026-12-11 | ac73a85a | feat: 20-route Monitoring Core (migrations, anomaly/muster/heartbeat APIs, 4 shared monitoring components, /warden redirect fix) | | git |
| 2026-12-11 | 525aed8d | feat: typed reference contracts + live infographics (anomaly watch, muster gauge, segmented presence bar) wired into presence/anomaly/muster workbenches | | git |
| 2026-12-11 | ffee4a77 | feat: /api/muster/active?expand=groups + real LiveMusterGauge per-group breakdown | | git |
| 2026-12-11 | eef90faa | feat: evaluateFaceTime entry point + /api/cron/face-time-reconcile sweep (catalog-driven, zero-hardcoded) | | git |
| 2026-12-11 | 60ddeb61 | feat: GATE_PUNCH orchestrator now writes face-time ledger + LATE_CHECKIN watch (closes the silent-ticker loop) | | git |
| 2026-12-11 | cf5571a4 | merge: sync origin/main | | git |
| 2026-12-11 | b6553730 | chore: remove repomix XML artifacts (restore deletion from 922ad37b) | | git |
| 2026-12-11 | 16cc6624 | fix(database): resolve duplicate migration prefixes + 3-digit prefixes (check-migrations step 1) | | git |
| 2026-12-11 | 6ad1ef50 | fix(database): declare canonical audit_logs_action_known CHECK in schema.sql baseline | | git |
| 2026-12-11 | 32612642 | fix(ci,security): unblock CI + Security gates; add schema.sql audit_logs constraint; role-scoping note | | git |
| 2026-12-11 | 3416a235 | fix(security): update cross-spawn to 7.1.2 + nodemailer to 10.6.6 (CRITICAL/HIGH CVEs); allowlist gitleaks false positive | | git |
| 2026-12-11 | 7f64e0ab | fix(api): gate/devices scan_type 500 + students pagination + honest-501 stubs + build hardening | | git |
| 2026-12-11 | f2b5f6bb | docs(gate-monitor-audit): full-system verification evidence + agent state | | git |
| 2026-12-11 | 3cb0d3a1 | test(gate-monitor): 28/28 role sweep + live-verify D-P1-06/D-P2-06 fixes on prod runtime | | git |
| 2026-12-11 | 25d9d68d | docs(gate-monitor): 601-test regression gate + live prod-runtime API evidence | | git |
| 2026-12-11 | 9453f65b | docs(gate-monitor): Phase 8 edge-state findings + mobile dashboard stall | | git |
| 2026-12-11 | c446a09f | docs(gate-monitor): D-P3-01 mobile login form button below the 844px fold | | git |
| 2026-12-11 | e08ef442 | fix(ui): D-P3-01 mobile login form — top-align + compact + hide mobile logo | | git |
| 2026-12-11 | c107786e | fix(auth): D-P2-07 — harden verifyPassword with compareSync cross-check | | git |
| 2026-12-11 | 91ebea48 | docs(gate-monitor): D-P2-07 refined root cause + mitigations | | git |
| 2026-12-11 | 34e7fae7 | docs(gate-monitor): update remaining-work — D-P2-07 refined, roles DONE | | git |
| 2026-12-11 | a8f41b3e | docs(gate-monitor): D-P1-01 owner-review runbook + corrected migration scope | | git |
| 2026-12-11 | e212e54f | docs(gate-monitor): D-P1-01 runbook — risk-classify the unapplied migrations | | git |
| 2026-12-11 | 4e4c4872 | docs(gate-monitor): D-P1-08 sms_queue_and_templates missing prerequisite column | | git |
| 2026-12-11 | 6541ba3b | fix(migration): D-P1-08 — sms_queue_and_templates self-contained notification_id | | git |
| 2026-12-11 | 40af2fcf | docs(gate-monitor): update RESTART-CONTEXT to final state | | git |
| 2026-12-11 | d31585e8 | docs(gate-monitor): 10-phase closure checklist — mission COMPLETE | | git |
| 2026-12-11 | 4217835c | docs(gate-monitor): D-P1-01 de-risking — pgcrypto is the only blocker, nothing needs it | | git |
| 2026-12-11 | 713762e8 | docs(gate-monitor): local DB handoff consistency verified | | git |
| 2026-12-12 | c97ac413 | feat: config-driven roll validation + non-rollback CSV import pipeline | | git |
| 2026-12-12 | 7865a449 | docs: record Phases 1-2 of the rollback-fix pipeline + Phase 3 scope | | git |
| 2026-12-12 | beb2818d | feat: Phase 3 auto-mapping — import commit auto-groups students into their cohort section | | git |
| 2026-12-12 | ebfd1061 | docs: mark Phase 3 complete + note the branch_regulation_bindings latent defect | | git |
| 2026-12-12 | f6c25e48 | fix: create branch_regulation_bindings + make the import auto-grouping config-driven | | git |
| 2026-12-12 | 577f3613 | docs: mark the branch_regulation_bindings latent defect fixed | | git |
| 2026-12-12 | 101f5947 | fix(migration): make 20271225000009 replay-safe (drop the CHECK before the function) | | git |
| 2026-12-12 | b38cfded | fix(crypto): add re-hash fallback to verifyPassword (D-P2-07b) | | git |
| 2026-12-12 | 941812bd | docs: record the root cause of the live-login blocker (dev bcryptjs degradation) + the verifyPassword fix | | git |
