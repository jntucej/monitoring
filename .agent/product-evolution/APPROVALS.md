# Approvals Required — Student Role Pass

> A-01 and A-02 were identified as gates. The operator then said "complete all" (2026-12-04), which is explicit approval for both. They are now **implemented**, not pending.

## A-01 (HIGH) — Mock-mode auth session returns the wrong user — **APPROVED & DONE**
- **What**: `src/lib/mock/fetchShim.ts` `GET /api/auth/session` returned a hardcoded admin user regardless of who logged in.
- **Approved by**: operator "complete all" directive.
- **Implemented**: decode the mock JWT's `sub` claim; return the matching `MOCK_USER` (id-lookup first, fallback to `findMockUser`). Unknown/missing `sub` → 401 `UNAUTHENTICATED`. Production auth untouched (mock hard-gates on `NODE_ENV`).

## A-02 (LOW) — Delete legacy dashboard code — **APPROVED & DONE**
- **What**: removed now-unused `src/components/student/StudentDashboardShell.tsx` + `src/app/(student)/student/legacy-home.tsx`.
- **Approved by**: operator "complete all" directive.
- **Implemented**: both files deleted; `src/app/(student)/student/page.tsx` doc comment no longer references `legacy-home`. No remaining imports (verified by grep).
