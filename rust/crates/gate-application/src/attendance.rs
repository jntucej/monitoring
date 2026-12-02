//! Attendance use-case: ingest a scan into an attendance event idempotently,
//! derive punctuality, and gate corrections by role.

use gate_domain::attendance::{
    dedupe_key, may_correct, punctuality, AttendanceEvent, AttendanceLedger, Correction,
    Punctuality,
};
use gate_rbac::decision::Decision;

use crate::{AppError, AppResult};

/// Ingest a scan into the attendance ledger (idempotent via dedupe_key).
pub fn ingest_scan(
    ledger: &mut AttendanceLedger,
    person_id: u128,
    date: i64,
    direction: &str,
    time: i64,
    on_time_until: i64,
) -> AppResult<Punctuality> {
    let key = dedupe_key(person_id, date, direction, time);
    let ev = AttendanceEvent {
        person_id,
        date,
        direction: direction.to_string(),
        time,
        dedupe_key: key,
    };
    ledger.record(ev).map_err(AppError::Domain)?;
    Ok(punctuality(Some(time), on_time_until))
}

/// Apply a correction (amend). Role-gated; fails closed for unauthorized roles.
pub fn apply_correction(role: &str, own_roster: bool, _corr: &Correction) -> AppResult<Decision> {
    if may_correct(role, own_roster) {
        Ok(Decision::Allow)
    } else {
        Err(AppError::RbacDenied(Decision::DenyPermission))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ingest_is_idempotent() {
        let mut l = AttendanceLedger::new();
        let p1 = ingest_scan(&mut l, 5, 20261202, "IN", 3600, 4000).unwrap();
        let p2 = ingest_scan(&mut l, 5, 20261202, "IN", 3600, 4000).unwrap(); // duplicate
        assert_eq!(p1, Punctuality::OnTime);
        assert_eq!(p2, Punctuality::OnTime); // same result, no new event
        assert_eq!(l.events.len(), 1);
    }

    #[test]
    fn late_detection() {
        let mut l = AttendanceLedger::new();
        let p = ingest_scan(&mut l, 5, 20261202, "IN", 9000, 4000).unwrap();
        assert_eq!(p, Punctuality::Late);
    }

    #[test]
    fn correction_role_gate() {
        let c = Correction {
            person_id: 5,
            date: 20261202,
            to: Punctuality::OnTime,
            reason: "device fault".into(),
            actor_role: "faculty".into(),
        };
        assert!(apply_correction("faculty", true, &c).is_ok());
        assert!(apply_correction("faculty", false, &c).is_err()); // not own roster
        assert!(apply_correction("sysadmin", false, &c).is_ok());
    }
}
