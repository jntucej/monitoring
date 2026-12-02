//! Postgres-backed data access for the RBAC engine (SQLx, runtime API).
//!
//! The policy engine (`policy::decide`) is sync + pure, so it consumes a sync
//! `OwnershipSource` + `RoleRegistry` snapshot. These helpers load the real
//! data from `gate_monitor` (async, app-layer side) into that snapshot. This
//! keeps the engine testable offline while the I/O stays async where it
//! belongs. Uses the *runtime* SQLx API (no `query!` macros) so it compiles
//! without a live `DATABASE_URL`.
//!
//! Isolation (rule 10): pool comes from the same `.env` compose uses; creds
//! are never logged. Live tests are gated behind `GATE_DB_URL`.

use sqlx::postgres::{PgPool, PgRow};
use sqlx::types::Uuid;
use sqlx::Row;

use crate::role_registry::{Role, RoleRegistry};

/// Load `config_roles_registry` into an in-process snapshot the engine uses.
pub async fn load_role_registry(pool: &PgPool) -> Result<RoleRegistry, sqlx::Error> {
    let rows = sqlx::query(
        "SELECT code, display_name, is_privileged, is_super, is_active \
         FROM public.config_roles_registry",
    )
    .fetch_all(pool)
    .await?;
    let roles: Vec<Role> = rows
        .iter()
        .map(|r| Role {
            code: r.try_get("code").unwrap_or_default(),
            display_name: r.try_get("display_name").unwrap_or_default(),
            is_privileged: r.try_get("is_privileged").unwrap_or(false),
            is_super: r.try_get("is_super").unwrap_or(false),
            is_active: r.try_get("is_active").unwrap_or(true),
        })
        .collect();
    Ok(RoleRegistry::new(roles))
}

/// Fetch the student id a gate pass belongs to (scoped-resource check).
pub async fn fetch_pass_owner(pool: &PgPool, pass_id: &str) -> Result<Option<String>, sqlx::Error> {
    let row: Option<PgRow> = sqlx::query("SELECT student_id FROM public.gate_passes WHERE id = $1")
        .bind(Uuid::parse_str(pass_id).ok())
        .fetch_optional(pool)
        .await?;
    Ok(row
        .and_then(|r| r.try_get::<Uuid, _>("student_id").ok())
        .map(|uuid| uuid.to_string()))
}

/// Fetch the author user id of a log entry (scoped-resource check).
pub async fn fetch_log_author(pool: &PgPool, log_id: &str) -> Result<Option<String>, sqlx::Error> {
    let row: Option<PgRow> = sqlx::query("SELECT author_id FROM public.scan_logs WHERE id = $1")
        .bind(Uuid::parse_str(log_id).ok())
        .fetch_optional(pool)
        .await?;
    Ok(row
        .and_then(|r| r.try_get::<Uuid, _>("author_id").ok())
        .map(|uuid| uuid.to_string()))
}
