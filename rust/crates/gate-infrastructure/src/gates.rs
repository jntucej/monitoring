//! Gates data access.
//!
//! `GateSource` is the injectable seam: an in-memory source for tests/offline,
//! a Postgres source (SQLx) for production (wired in U4.1 against the real
//! `gates` table). The interfaces layer only sees this trait.

use gate_domain::gate::Gate;
use serde::{Deserialize, Serialize};

/// A list of gates, matching the TS `GET /api/gates` `{ success, data }` shape
/// at the domain level (the interface layer wraps it).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GateList {
    pub gates: Vec<Gate>,
}

/// Injected gate data source.
pub trait GateSource: Send + Sync {
    fn list(&self) -> Result<GateList, String>;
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

impl GateSource for MemoryGateSource {
    fn list(&self) -> Result<GateList, String> {
        Ok(GateList {
            gates: self.gates.clone(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn memory_source_lists_gates() {
        let src = MemoryGateSource::new(vec![Gate {
            id: 1,
            gate_code: "G1".into(),
            name: "Main".into(),
            location: "East".into(),
            gate_type: "main".into(),
            is_active: true,
        }]);
        let list = src.list().unwrap();
        assert_eq!(list.gates.len(), 1);
        assert_eq!(list.gates[0].gate_code, "G1");
    }
}
