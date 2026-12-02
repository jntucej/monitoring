//! `gate-rbac` — server-authoritative access-policy engine.
//!
//! Mirrors the decisions in `src/middleware/authorization.ts`
//! (`withAuthorization`) + `src/lib/authContext.ts`
//! (`requirePermission`, `validateResourceOperation`, `getGateStudentInfo`)
//! + `src/middleware/entityAuthorization.ts` (`resolveEffectiveRole` / delegation).
//!
//! Invariants (rule 12, 3 in DECISIONS.md): the frontend's RBAC checks are
//! advisory ONLY. This engine is the single source of truth for "may I?".

pub mod decision;
pub mod policy;
