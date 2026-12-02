//! `gate-rbac` — server-authoritative access-policy engine.
//!
//! Faithful mirror of `src/middleware/authorization.ts` +
//! `src/lib/authContext.ts` + `src/middleware/entityAuthorization.ts`.
//!
//! Invariants (rule 12): the frontend's RBAC checks are advisory ONLY. This
//! engine is the single source of truth for "may I?". Postgres RLS is a
//! defense-in-depth second layer; this engine is the first.

pub mod decision;
pub mod policy;
pub mod postgres;
pub mod role_registry;
