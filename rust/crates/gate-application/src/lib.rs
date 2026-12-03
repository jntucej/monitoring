//! `gate-application` — use-cases. Orchestrates domain + rbac, but stays
//! framework-agnostic (no Axum). The `interfaces` crate turns these into HTTP.

pub mod attendance;
pub mod audit;
pub mod device;
pub mod identity;
pub mod kpi;
pub mod lockdown;
pub mod notification;
pub mod reporting;

use gate_domain::DomainError;
use gate_rbac::decision::Decision;

/// A use-case result. `Ok` means the action was authorized + executed in-memory;
/// persistence happens in infrastructure (U4). This is the seam where the
/// "untrusted action → validator → authorization → execution → audit" chain
/// (rule 15) will plug in for AI actions in U7.
pub type AppResult<T> = Result<T, AppError>;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("rbac denied: {0}")]
    RbacDenied(Decision),
    #[error("domain: {0}")]
    Domain(#[from] DomainError),
}

/// Evaluate a gated action end-to-end: RBAC decision first (authoritative),
/// then the domain rule. Denials short-circuit and never reach domain logic.
pub fn gate_action(decision: Decision, domain: Result<(), DomainError>) -> AppResult<bool> {
    match decision {
        Decision::Allow => match domain {
            Ok(()) => Ok(true),
            Err(e) => Err(AppError::Domain(e)),
        },
        d @ Decision::DenyAuth | d @ Decision::DenyPermission | d @ Decision::DenyInactive => {
            Err(AppError::RbacDenied(d))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allow_and_ok_executes() {
        assert!(gate_action(Decision::Allow, Ok(())).unwrap());
    }

    #[test]
    fn deny_short_circuits_before_domain() {
        let r = gate_action(
            Decision::DenyPermission,
            Err(DomainError::Invariant("never reached".into())),
        );
        match r {
            Err(AppError::RbacDenied(Decision::DenyPermission)) => {}
            _ => panic!("expected RbacDenied"),
        }
    }
}
