//! Visitor domain: pre-registration, check-in/out lifecycle, host linkage.
//!
//! Mirrors the real `visitor_logs` + `visitor_pre_registrations` schema
//! (database/schema.sql) and the check-in/out transition rules the app enforces.
//!
//! Security invariants (rule 12): every transition is server-authoritative.
//! - No duplicate active check-in for the same user.
//! - No check-out without a prior check-in.
//! - No negative occupancy from visitor churn.

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Visitor log status, matching `visitor_logs.status CHECK ('active','completed')`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum VisitorStatus {
    Active,
    Completed,
}

/// A visitor check-in/out record (visitor_logs row).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct VisitorLog {
    pub id: u128,
    pub user_id: u128,
    pub check_in_at: i64,
    pub check_out_at: Option<i64>,
    /// The host user the visitor is registered with (NULL for self/unknown).
    pub host_user_id: Option<u128>,
    pub purpose: Option<String>,
    pub status: VisitorStatus,
}

/// A pre-registration (visitor_pre_registrations).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PreRegistration {
    pub name: String,
    pub email: String,
    pub phone: Option<String>,
    pub purpose: Option<String>,
    pub visit_date: i64, // yyyymmdd
}

impl PreRegistration {
    /// Invariants: name + email required (schema), email must look valid.
    pub fn validate(&self) -> Result<(), DomainError> {
        if self.name.trim().is_empty() {
            return Err(DomainError::Invariant("visitor name required".into()));
        }
        // Minimal email sanity (full validation lives at the API boundary in U5.1).
        if !self.email.contains('@') {
            return Err(DomainError::Invariant("visitor email invalid".into()));
        }
        Ok(())
    }
}

/// The state of a visitor's presence (drives check-in/out legality).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum VisitorPresence {
    /// Not currently checked in (fresh, or previously completed).
    Out,
    /// Currently checked in (open log).
    In,
}

/// A visitor check-in request.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct CheckIn {
    pub user_id: u128,
    pub host_user_id: Option<u128>,
    pub at: i64,
}

/// A visitor check-out request.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct CheckOut {
    pub user_id: u128,
    pub at: i64,
}

/// Outcome of a check-in attempt.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CheckInResult {
    /// Created a new open log.
    CheckedIn,
    /// Already in — duplicate rejected (no double-count).
    Duplicate,
}

/// Outcome of a check-out attempt.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CheckOutResult {
    /// Closed the open log.
    CheckedOut,
    /// No open log to close.
    NoOpenLog,
    /// The close time precedes the open time (clock skew / invalid).
    InvalidTime,
}

/// The visitor lifecycle state machine, kept in memory so it is testable
/// without a DB. A real source (U5.1, SQLx) feeds/updates this.
#[derive(Debug, Clone, Default)]
pub struct VisitorState {
    /// user_id -> open check-in log (None if not currently in).
    open_logs: std::collections::HashMap<u128, VisitorLog>,
    closed_logs: Vec<VisitorLog>,
    next_id: u128,
}

impl VisitorState {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn presence(&self, user_id: u128) -> VisitorPresence {
        if self.open_logs.contains_key(&user_id) {
            VisitorPresence::In
        } else {
            VisitorPresence::Out
        }
    }

    /// Attempt a check-in. Fails-closed on a malformed request; a duplicate is
    /// reported (never counted twice).
    pub fn check_in(&mut self, req: &CheckIn) -> Result<CheckInResult, DomainError> {
        if req.user_id == 0 {
            return Err(DomainError::Invariant("visitor user_id required".into()));
        }
        if self.open_logs.contains_key(&req.user_id) {
            return Ok(CheckInResult::Duplicate);
        }
        self.next_id += 1;
        let log = VisitorLog {
            id: self.next_id,
            user_id: req.user_id,
            check_in_at: req.at,
            check_out_at: None,
            host_user_id: req.host_user_id,
            purpose: None,
            status: VisitorStatus::Active,
        };
        self.open_logs.insert(req.user_id, log);
        Ok(CheckInResult::CheckedIn)
    }

    /// Attempt a check-out. Fails-closed when there is no open log or the close
    /// time precedes the open time.
    pub fn check_out(&mut self, req: &CheckOut) -> Result<CheckOutResult, DomainError> {
        if req.user_id == 0 {
            return Err(DomainError::Invariant("visitor user_id required".into()));
        }
        let open = self
            .open_logs
            .get(&req.user_id)
            .cloned()
            .ok_or(DomainError::Invariant("no open log to close".into()))?;
        if req.at < open.check_in_at {
            return Ok(CheckOutResult::InvalidTime);
        }
        let mut closed = open;
        closed.check_out_at = Some(req.at);
        closed.status = VisitorStatus::Completed;
        self.open_logs.remove(&req.user_id);
        self.closed_logs.push(closed);
        Ok(CheckOutResult::CheckedOut)
    }

    /// How many visitors are currently checked in (occupancy input).
    pub fn visitors_in(&self) -> usize {
        self.open_logs.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn check_in_then_out() {
        let mut s = VisitorState::new();
        assert_eq!(
            s.check_in(&CheckIn {
                user_id: 5,
                host_user_id: Some(9),
                at: 100
            })
            .unwrap(),
            CheckInResult::CheckedIn
        );
        assert_eq!(s.presence(5), VisitorPresence::In);
        assert_eq!(
            s.check_out(&CheckOut {
                user_id: 5,
                at: 200
            })
            .unwrap(),
            CheckOutResult::CheckedOut
        );
        assert_eq!(s.presence(5), VisitorPresence::Out);
        assert_eq!(s.visitors_in(), 0);
    }

    #[test]
    fn duplicate_check_in_rejected_not_counted() {
        let mut s = VisitorState::new();
        assert_eq!(
            s.check_in(&CheckIn {
                user_id: 5,
                host_user_id: None,
                at: 100
            })
            .unwrap(),
            CheckInResult::CheckedIn
        );
        assert_eq!(
            s.check_in(&CheckIn {
                user_id: 5,
                host_user_id: None,
                at: 150
            })
            .unwrap(),
            CheckInResult::Duplicate
        );
        assert_eq!(s.visitors_in(), 1); // still one open log
    }

    #[test]
    fn check_out_without_open_log_fails_closed() {
        let mut s = VisitorState::new();
        assert!(s
            .check_out(&CheckOut {
                user_id: 5,
                at: 200
            })
            .is_err());
    }

    #[test]
    fn check_out_before_check_in_is_invalid_time() {
        let mut s = VisitorState::new();
        s.check_in(&CheckIn {
            user_id: 5,
            host_user_id: None,
            at: 100,
        })
        .unwrap();
        assert_eq!(
            s.check_out(&CheckOut { user_id: 5, at: 50 }).unwrap(),
            CheckOutResult::InvalidTime
        );
        // still open
        assert_eq!(s.presence(5), VisitorPresence::In);
    }

    #[test]
    fn zero_user_id_rejected() {
        let mut s = VisitorState::new();
        assert!(s
            .check_in(&CheckIn {
                user_id: 0,
                host_user_id: None,
                at: 100
            })
            .is_err());
    }

    #[test]
    fn pre_registration_validation() {
        let ok = PreRegistration {
            name: "A".into(),
            email: "a@b.co".into(),
            phone: None,
            purpose: None,
            visit_date: 20261202,
        };
        assert!(ok.validate().is_ok());
        let bad = PreRegistration {
            name: "A".into(),
            email: "no-at".into(),
            phone: None,
            purpose: None,
            visit_date: 0,
        };
        assert!(bad.validate().is_err());
    }
}
