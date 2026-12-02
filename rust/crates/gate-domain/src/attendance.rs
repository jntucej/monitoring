//! Attendance domain: scan -> attendance mapping, punctuality, aggregation,
//! idempotency (dedupe_key), and correction/dispute states.
//!
//! Faithful to `attendance_records` (schema.sql) + the faculty attendance
//! route's derived states + the attendance-verdict policy:
//! - daily status: INSIDE | OUTSIDE | ABSENT (from today's last scan direction)
//! - punctuality: ON_TIME | LATE | NOT_CHECKED_IN (late when in-time > threshold)
//! - dedupe_key UNIQUE -> idempotent ingestion (no double-count)
//! - weekly rollup: present/late/absent days, weekend handling

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Daily presence, derived from today's last scan direction.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Presence {
    Inside,
    Outside,
    Absent,
}

/// Punctuality for a day.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Punctuality {
    OnTime,
    Late,
    NotCheckedIn,
}

/// A derived per-day attendance record (what the faculty route computes).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DayAttendance {
    pub date: i64, // yyyymmdd
    pub presence: Presence,
    pub punctuality: Punctuality,
    pub hours: f64,
    pub is_weekend: bool,
}

/// The dedupe key for an attendance event: same (person, date, direction,
/// normalized-time) must not create a second record. Mirrors the schema's
/// `dedupe_key UNIQUE`.
pub fn dedupe_key(person_id: u128, date: i64, direction: &str, time_bucket: i64) -> String {
    format!("{person_id}:{date}:{direction}:{time_bucket}")
}

/// Punctuality decision: `time_in` within the on-time window, else late.
/// `on_time_until` is unix secs for that day; no check-in = NotCheckedIn.
pub fn punctuality(time_in: Option<i64>, on_time_until: i64) -> Punctuality {
    match time_in {
        None => Punctuality::NotCheckedIn,
        Some(t) => {
            if t <= on_time_until {
                Punctuality::OnTime
            } else {
                Punctuality::Late
            }
        }
    }
}

/// Derive today's presence from the last scan direction.
pub fn presence_from_last_direction(last: Option<&str>) -> Presence {
    match last {
        Some(d) if d.to_uppercase() == "IN" => Presence::Inside,
        Some(d) if d.to_uppercase() == "OUT" => Presence::Outside,
        _ => Presence::Absent,
    }
}

/// Weekly aggregation. Mirrors the faculty route's present/late/absent counts.
/// Weekends are skipped from the "expected days" denominator.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct WeeklySummary {
    pub present_days: u32,
    pub late_days: u32,
    pub absent_days: u32,
    pub expected_days: u32, // non-weekend days in the window
    /// Percentage against the expected days (0 if none).
    pub attendance_pct: f64,
}

/// Build a weekly summary from per-day records.
pub fn weekly_summary(days: &[DayAttendance], min_pct: f64) -> WeeklySummary {
    let expected_days = days.iter().filter(|d| !d.is_weekend).count() as u32;
    let present_days = days
        .iter()
        .filter(|d| {
            !d.is_weekend
                && d.punctuality != Punctuality::NotCheckedIn
                && d.presence != Presence::Absent
        })
        .count() as u32;
    let late_days = days
        .iter()
        .filter(|d| !d.is_weekend && d.punctuality == Punctuality::Late)
        .count() as u32;
    let absent_days = days
        .iter()
        .filter(|d| {
            !d.is_weekend
                && (d.presence == Presence::Absent || d.punctuality == Punctuality::NotCheckedIn)
        })
        .count() as u32;
    let attendance_pct = if expected_days == 0 {
        0.0
    } else {
        present_days as f64 / expected_days as f64 * 100.0
    };
    let _ = min_pct; // threshold applied by the verdict policy (U10.1)
    WeeklySummary {
        present_days,
        late_days,
        absent_days,
        expected_days,
        attendance_pct,
    }
}

/// An attendance ingest (idempotent). Tracks seen dedupe keys.
#[derive(Debug, Clone, Default)]
pub struct AttendanceLedger {
    seen: std::collections::HashSet<String>,
    pub events: Vec<AttendanceEvent>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttendanceEvent {
    pub person_id: u128,
    pub date: i64,
    pub direction: String,
    pub time: i64,
    pub dedupe_key: String,
}

impl AttendanceLedger {
    pub fn new() -> Self {
        Self::default()
    }

    /// Record an event idempotently. A repeated dedupe key is a no-op
    /// (returns `Duplicate`), never a second record.
    pub fn record(&mut self, ev: AttendanceEvent) -> Result<(), DomainError> {
        if ev.person_id == 0 {
            return Err(DomainError::Invariant(
                "attendance person_id required".into(),
            ));
        }
        if self.seen.contains(&ev.dedupe_key) {
            return Ok(()); // idempotent: silently ignore duplicates
        }
        self.seen.insert(ev.dedupe_key.clone());
        self.events.push(ev);
        Ok(())
    }

    /// Is this dedupe key already seen?
    pub fn is_duplicate(&self, key: &str) -> bool {
        self.seen.contains(key)
    }
}

/// A correction (amend) on a day's attendance.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Correction {
    pub person_id: u128,
    pub date: i64,
    pub to: Punctuality,
    pub reason: String,
    pub actor_role: String,
}

/// Corrections are restricted: only faculty (own roster) / sysadmin / hod.
/// Mirrors the `amend` + `lock` routes' authority.
pub fn may_correct(role: &str, own_roster: bool) -> bool {
    if role == "sysadmin" {
        return true;
    }
    // faculty / hod can correct their own roster only.
    own_roster && matches!(role, "faculty" | "hod" | "admin")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn punctuality_thresholds() {
        assert_eq!(punctuality(None, 100), Punctuality::NotCheckedIn);
        assert_eq!(punctuality(Some(90), 100), Punctuality::OnTime);
        assert_eq!(punctuality(Some(100), 100), Punctuality::OnTime); // boundary
        assert_eq!(punctuality(Some(101), 100), Punctuality::Late);
    }

    #[test]
    fn presence_from_direction() {
        assert_eq!(presence_from_last_direction(Some("IN")), Presence::Inside);
        assert_eq!(presence_from_last_direction(Some("out")), Presence::Outside);
        assert_eq!(presence_from_last_direction(None), Presence::Absent);
    }

    #[test]
    fn dedupe_key_stable() {
        let a = dedupe_key(5, 20261202, "IN", 3600);
        let b = dedupe_key(5, 20261202, "IN", 3600);
        assert_eq!(a, b);
        assert_ne!(a, dedupe_key(5, 20261202, "OUT", 3600));
    }

    #[test]
    fn ledger_is_idempotent() {
        let mut l = AttendanceLedger::new();
        let ev = AttendanceEvent {
            person_id: 5,
            date: 20261202,
            direction: "IN".into(),
            time: 3600,
            dedupe_key: dedupe_key(5, 20261202, "IN", 3600),
        };
        l.record(ev.clone()).unwrap();
        l.record(ev.clone()).unwrap(); // duplicate: no error, no second event
        assert_eq!(l.events.len(), 1);
        assert!(l.is_duplicate(&ev.dedupe_key));
    }

    #[test]
    fn ledger_rejects_zero_person() {
        let mut l = AttendanceLedger::new();
        let ev = AttendanceEvent {
            person_id: 0,
            date: 20261202,
            direction: "IN".into(),
            time: 3600,
            dedupe_key: "0:20261202:IN:3600".into(),
        };
        assert!(l.record(ev).is_err());
    }

    #[test]
    fn weekly_summary_skips_weekends() {
        let days = vec![
            DayAttendance {
                date: 1,
                presence: Presence::Inside,
                punctuality: Punctuality::OnTime,
                hours: 8.0,
                is_weekend: false,
            },
            DayAttendance {
                date: 2,
                presence: Presence::Inside,
                punctuality: Punctuality::Late,
                hours: 8.0,
                is_weekend: false,
            },
            DayAttendance {
                date: 3,
                presence: Presence::Absent,
                punctuality: Punctuality::NotCheckedIn,
                hours: 0.0,
                is_weekend: false,
            },
            DayAttendance {
                date: 4,
                presence: Presence::Inside,
                punctuality: Punctuality::OnTime,
                hours: 8.0,
                is_weekend: true,
            }, // weekend: excluded
        ];
        let w = weekly_summary(&days, 75.0);
        assert_eq!(w.expected_days, 3); // weekend excluded
        assert_eq!(w.present_days, 2); // on-time + late both count as present
        assert_eq!(w.late_days, 1);
        assert_eq!(w.absent_days, 1);
        assert!((w.attendance_pct - 2.0 / 3.0 * 100.0).abs() < 1e-9);
    }

    #[test]
    fn corrections_authority() {
        assert!(may_correct("sysadmin", false));
        assert!(may_correct("faculty", true));
        assert!(!may_correct("faculty", false)); // not own roster
        assert!(!may_correct("student", true));
    }
}
