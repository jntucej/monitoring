//! Live gate activity: the snapshot the `/api/gate/stream` SSE endpoint
//! broadcasts, plus the per-user gate scope used to keep operators and
//! supervisors from seeing cross-gate activity.
//!
//! Mirrors the TS stream's `fetchGateData()`:
//!   gate rows (active only) + scan counts from `movement_logs` in the last
//!   5 minutes → `{ gateId, status, name, location, isOnline, recentScans }`
//!
//! `GateActivitySource` is the injectable seam (memory for tests, Postgres in
//! production). The SSE transport lives in `gate-interfaces`; this crate never
//! knows about Axum.

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use sqlx::postgres::PgPool;
use sqlx::Row;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GateActivity {
    pub gate_id: String,
    pub status: String,
    pub name: String,
    pub location: String,
    pub is_online: bool,
    pub recent_scans: i64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GateActivitySnapshot {
    pub gates: Vec<GateActivity>,
    pub total_active: i64,
    pub total_scans: i64,
}

impl GateActivitySnapshot {
    /// Empty snapshot (offline default): no gates, zero activity.
    pub fn empty() -> Self {
        Self::default()
    }
}

/// Injected activity source.
#[async_trait]
pub trait GateActivitySource: Send + Sync {
    /// Current activity. `gate_ids`: `None` = all gates (campus-wide), an
    /// empty slice = fail-closed (nothing visible), otherwise filter.
    async fn snapshot(&self, gate_ids: Option<&[String]>) -> Result<GateActivitySnapshot, String>;

    /// Resolve the caller's visible gate scope from `public.users`.
    /// `None` = campus-wide, `Some(vec)` = exactly those gates (possibly none).
    async fn gate_scope_for_user(
        &self,
        user_id: &str,
        role: &str,
    ) -> Result<Option<Vec<String>>, String>;
}

/// In-memory source for tests / offline builds.
pub struct MemoryGateActivitySource {
    snapshot: GateActivitySnapshot,
}

impl MemoryGateActivitySource {
    pub fn new(snapshot: GateActivitySnapshot) -> Self {
        Self { snapshot }
    }

    pub fn empty() -> Self {
        Self {
            snapshot: GateActivitySnapshot::empty(),
        }
    }
}

#[async_trait]
impl GateActivitySource for MemoryGateActivitySource {
    async fn snapshot(&self, gate_ids: Option<&[String]>) -> Result<GateActivitySnapshot, String> {
        match gate_ids {
            None => Ok(self.snapshot.clone()),
            Some(ids) => {
                let gates: Vec<GateActivity> = self
                    .snapshot
                    .gates
                    .iter()
                    .filter(|g| ids.iter().any(|id| id == &g.gate_id))
                    .cloned()
                    .collect();
                Ok(GateActivitySnapshot {
                    total_active: gates.iter().filter(|g| g.status == "active").count() as i64,
                    total_scans: gates.iter().map(|g| g.recent_scans).sum(),
                    gates,
                })
            }
        }
    }

    async fn gate_scope_for_user(
        &self,
        _user_id: &str,
        _role: &str,
    ) -> Result<Option<Vec<String>>, String> {
        Ok(None)
    }
}

const ACTIVITY_SQL: &str = "\
SELECT g.id, g.gate_code, g.name, g.location, g.is_active,
       (SELECT COUNT(*) FROM public.movement_logs ml
         WHERE ml.gate_id = g.id
           AND ml.timestamp >= NOW() - INTERVAL '5 minutes') AS recent_scans
  FROM public.gates g
 WHERE g.is_active = TRUE
   AND ($1::uuid[] IS NULL OR g.id = ANY($1::uuid[]))
 ORDER BY g.gate_code ASC";

/// Postgres-backed activity source.
pub struct PgGateActivitySource {
    pool: PgPool,
}

impl PgGateActivitySource {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl GateActivitySource for PgGateActivitySource {
    async fn snapshot(&self, gate_ids: Option<&[String]>) -> Result<GateActivitySnapshot, String> {
        // Fail-closed: an empty scope means "nothing visible", not "all".
        if matches!(gate_ids, Some(ids) if ids.is_empty()) {
            return Ok(GateActivitySnapshot::empty());
        }
        let scoped: Option<Vec<sqlx::types::Uuid>> = gate_ids.map(|ids| {
            ids.iter()
                .filter_map(|id| sqlx::types::Uuid::parse_str(id).ok())
                .collect()
        });

        let rows = sqlx::query(ACTIVITY_SQL)
            .bind(scoped)
            .fetch_all(&self.pool)
            .await
            .map_err(|e| format!("gate activity query failed: {e}"))?;

        let mut gates = Vec::with_capacity(rows.len());
        for r in &rows {
            let id: sqlx::types::Uuid = r.try_get("id").map_err(|e| e.to_string())?;
            let is_active: bool = r.try_get("is_active").map_err(|e| e.to_string())?;
            let recent_scans: i64 = r.try_get("recent_scans").map_err(|e| e.to_string())?;
            let active = recent_scans > 0;
            gates.push(GateActivity {
                gate_id: id.to_string(),
                status: if active {
                    "active".into()
                } else {
                    "idle".into()
                },
                name: r.try_get("name").map_err(|e| e.to_string())?,
                location: r.try_get("location").map_err(|e| e.to_string())?,
                is_online: is_active && active,
                recent_scans,
            });
        }

        let total_active = gates.iter().filter(|g| g.status == "active").count() as i64;
        let total_scans = gates.iter().map(|g| g.recent_scans).sum();
        Ok(GateActivitySnapshot {
            gates,
            total_active,
            total_scans,
        })
    }

    async fn gate_scope_for_user(
        &self,
        user_id: &str,
        role: &str,
    ) -> Result<Option<Vec<String>>, String> {
        if role != "operator" && role != "supervisor" {
            return Ok(None);
        }
        let uid = match sqlx::types::Uuid::parse_str(user_id) {
            Ok(uid) => uid,
            // Non-UUID sub (legacy token): no resolvable scope → fail closed.
            Err(_) => return Ok(Some(vec![])),
        };

        if role == "operator" {
            let row = sqlx::query("SELECT gate_id FROM public.users WHERE id = $1")
                .bind(uid)
                .fetch_optional(&self.pool)
                .await
                .map_err(|e| format!("operator scope query failed: {e}"))?;
            let gate: Option<sqlx::types::Uuid> = match row {
                Some(r) => r.try_get("gate_id").map_err(|e| e.to_string())?,
                None => None,
            };
            Ok(Some(gate.map(|g| vec![g.to_string()]).unwrap_or_default()))
        } else {
            let row = sqlx::query("SELECT supervised_gates FROM public.users WHERE id = $1")
                .bind(uid)
                .fetch_optional(&self.pool)
                .await
                .map_err(|e| format!("supervisor scope query failed: {e}"))?;
            let gates: Option<Vec<sqlx::types::Uuid>> = match row {
                Some(r) => r.try_get("supervised_gates").map_err(|e| e.to_string())?,
                None => None,
            };
            Ok(Some(
                gates
                    .unwrap_or_default()
                    .into_iter()
                    .map(|g| g.to_string())
                    .collect(),
            ))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> GateActivitySnapshot {
        GateActivitySnapshot {
            gates: vec![
                GateActivity {
                    gate_id: "g1".into(),
                    status: "active".into(),
                    name: "Main".into(),
                    location: "East".into(),
                    is_online: true,
                    recent_scans: 7,
                },
                GateActivity {
                    gate_id: "g2".into(),
                    status: "idle".into(),
                    name: "Back".into(),
                    location: "West".into(),
                    is_online: false,
                    recent_scans: 0,
                },
            ],
            total_active: 1,
            total_scans: 7,
        }
    }

    #[tokio::test]
    async fn memory_source_all_gates() {
        let src = MemoryGateActivitySource::new(sample());
        let snap = src.snapshot(None).await.unwrap();
        assert_eq!(snap.gates.len(), 2);
        assert_eq!(snap.total_active, 1);
        assert_eq!(snap.total_scans, 7);
    }

    #[tokio::test]
    async fn memory_source_scopes_to_ids() {
        let src = MemoryGateActivitySource::new(sample());
        let snap = src.snapshot(Some(&["g2".to_string()])).await.unwrap();
        assert_eq!(snap.gates.len(), 1);
        assert_eq!(snap.gates[0].gate_id, "g2");
        assert_eq!(snap.total_active, 0);
        assert_eq!(snap.total_scans, 0);
    }

    #[tokio::test]
    async fn memory_source_empty_scope_returns_nothing() {
        let src = MemoryGateActivitySource::new(sample());
        assert!(src.snapshot(Some(&[])).await.unwrap().gates.is_empty());
    }
}
