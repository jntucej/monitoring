//! Gates data access.
//!
//! `GateSource` is the injectable seam: an in-memory source for tests/offline,
//! a Postgres source (SQLx) for production. The interfaces layer only sees the
//! trait, so it never depends on the database driver.
//!
//! SQLx uses the *runtime* query API (no `query!` macros) so this compiles
//! without a live `DATABASE_URL`; the pool is created lazily from config.

use async_trait::async_trait;
use gate_domain::gate::{uuid_to_u128, Gate};
use serde::{Deserialize, Serialize};
use sqlx::postgres::PgPoolOptions;
use sqlx::{PgPool, Row};

/// A list of gates, matching the TS `GET /api/gates` `{ success, data }` shape
/// at the domain level (the interface layer wraps it).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GateList {
    pub gates: Vec<Gate>,
}

/// Injected gate data source.
#[async_trait]
pub trait GateSource: Send + Sync {
    async fn list(&self) -> Result<GateList, String>;
}

/// In-memory source for tests / offline builds.
pub struct MemoryGateSource {
    gates: Vec<Gate>,
}

impl MemoryGateSource {
    pub fn new(gates: Vec<Gate>) -> Self {
        Self { gates }
    }
}

#[async_trait]
impl GateSource for MemoryGateSource {
    async fn list(&self) -> Result<GateList, String> {
        Ok(GateList {
            gates: self.gates.clone(),
        })
    }
}

/// Postgres-backed source against `public.gates`.
pub struct PgGateSource {
    pool: PgPool,
}

impl PgGateSource {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Build from a connection URL without connecting yet (lazy). Returns `None`
    /// if the URL cannot be parsed into a pool configuration. This keeps `app()`
    /// synchronous while still using a real SQLx pool.
    pub fn from_url(database_url: &str) -> Option<Self> {
        PgPoolOptions::new()
            .max_connections(5)
            .connect_lazy(database_url)
            .ok()
            .map(|pool| Self { pool })
    }
}

#[async_trait]
impl GateSource for PgGateSource {
    async fn list(&self) -> Result<GateList, String> {
        let rows = sqlx::query(
            "SELECT g.id, g.gate_code, g.name, g.location, g.type, g.is_active, \
                    (g.is_active AND EXISTS ( \
                        SELECT 1 FROM public.movement_logs ml \
                         WHERE ml.gate_id = g.id \
                           AND ml.timestamp >= NOW() - INTERVAL '5 minutes' \
                    )) AS is_online \
               FROM public.gates g \
              ORDER BY g.gate_code ASC",
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| e.to_string())?;

        let gates = rows
            .iter()
            .filter_map(|r| {
                let id: sqlx::types::Uuid = r.try_get("id").ok()?;
                Some(Gate {
                    id: uuid_to_u128(&id.to_string()).unwrap_or(0),
                    gate_code: r.try_get("gate_code").ok()?,
                    name: r.try_get("name").ok()?,
                    location: r.try_get("location").ok()?,
                    gate_type: r.try_get("type").ok()?,
                    is_active: r.try_get("is_active").ok()?,
                    is_online: r.try_get("is_online").ok()?,
                })
            })
            .collect();

        Ok(GateList { gates })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn memory_source_lists_gates() {
        let src = MemoryGateSource::new(vec![Gate {
            id: 1,
            gate_code: "G1".into(),
            name: "Main".into(),
            location: "East".into(),
            gate_type: "main".into(),
            is_active: true,
            is_online: true,
        }]);
        let list = src.list().await.unwrap();
        assert_eq!(list.gates.len(), 1);
        assert_eq!(list.gates[0].gate_code, "G1");
    }

    #[tokio::test]
    async fn lazy_pool_from_url_is_constructible() {
        // No connection is attempted; this only validates we can build the pool.
        assert!(PgGateSource::from_url("postgres://u:p@127.0.0.1:5432/db").is_some());
    }
}
