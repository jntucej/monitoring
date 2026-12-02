//! Device adapter domain: biometric/RFID terminal push events, lifecycle, and
//! the security guards that stop duplicate + replay + malformed events
//! (rule 16).
//!
//! Mirrors `POST /api/gate/device-push` (ADMS/biometric terminals) +
//! `POST /api/operator/gate/device-health`.
//!
//! Invariants:
//! - A device event must carry a serial + a subject (device_user_id).
//! - Same (serial, subject, direction) within the dedup window = duplicate.
//! - Event timestamp in the future (beyond clock skew) = replay/stale, reject.
//! - Device lifecycle: Online -> Degraded -> Offline, with alert on Down.

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Direction, matching the device-push `direction` (IN/OUT).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum DeviceDirection {
    In,
    Out,
}

impl DeviceDirection {
    /// Parse the device's raw direction token. Non-"OUT" => IN (matches the
    /// app's `direction === "OUT" ? "OUT" : "IN"` normalization).
    pub fn parse(raw: &str) -> Self {
        if raw.eq_ignore_ascii_case("out") || raw == "1" {
            DeviceDirection::Out
        } else {
            DeviceDirection::In
        }
    }
}

/// A normalized device push event.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceEvent {
    pub device_serial: String,
    pub device_user_id: String,
    pub direction: DeviceDirection,
    /// Event timestamp (unix secs). For replay detection.
    pub at: i64,
    pub gate_id: Option<u128>,
}

impl DeviceEvent {
    /// Normalize a raw device payload (JSON/form) into a typed event,
    /// fail-closed on missing serial/subject. Mirrors the device-push body
    /// parsing (`device_serial`/`SN`, `device_user_id`/`PIN`).
    pub fn from_raw(
        serial: &str,
        subject: &str,
        direction_raw: &str,
        at: i64,
        gate_id: Option<u128>,
    ) -> Result<Self, DomainError> {
        if serial.trim().is_empty() {
            return Err(DomainError::Invariant("device_serial required".into()));
        }
        if subject.trim().is_empty() {
            return Err(DomainError::Invariant("device_user_id required".into()));
        }
        Ok(Self {
            device_serial: serial.trim().to_string(),
            device_user_id: subject.trim().to_string(),
            direction: DeviceDirection::parse(direction_raw),
            at,
            gate_id,
        })
    }
}

/// Device lifecycle status (device-health `status`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum DeviceHealth {
    Online,
    Degraded,
    Offline,
}

impl DeviceHealth {
    pub fn parse(raw: &str) -> Option<Self> {
        match raw.to_uppercase().as_str() {
            "ONLINE" => Some(Self::Online),
            "DEGRADED" => Some(Self::Degraded),
            "DOWN" | "OFFLINE" => Some(Self::Offline),
            "RECOVERED" => Some(Self::Online),
            _ => None,
        }
    }

    /// Does this status resolve open alerts (only RECOVERED/ONLINE does)?
    pub fn resolves_alerts(&self) -> bool {
        matches!(self, Self::Online)
    }

    /// Severity of an alert when the device transitions to this status.
    pub fn alert_severity(&self) -> Option<&'static str> {
        match self {
            Self::Offline => Some("high"),
            Self::Degraded => Some("medium"),
            Self::Online => None,
        }
    }
}

/// The dedup + replay guard. Tracks recent (serial, subject, direction) keys.
/// A key repeated within `window_secs` is a duplicate; an event with
/// `at > now + skew` is a replay/stale.
#[derive(Debug, Clone)]
pub struct EventGuard {
    window_secs: i64,
    clock_skew_secs: i64,
    /// key -> last-seen `at`
    seen: std::collections::HashMap<(String, String, DeviceDirection), i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum EventVerdict {
    Accept,
    Duplicate,
    Replay,
    Malformed,
}

impl EventGuard {
    pub fn new(window_secs: i64, clock_skew_secs: i64) -> Self {
        Self {
            window_secs,
            clock_skew_secs,
            seen: std::collections::HashMap::new(),
        }
    }

    /// Evaluate a normalized event. Pure + in-memory; U8.1 persists the guard
    /// state to Redis for multi-instance dedup.
    pub fn evaluate(&mut self, ev: &DeviceEvent, now: i64) -> EventVerdict {
        // Replay: event far in the future.
        if ev.at > now + self.clock_skew_secs {
            return EventVerdict::Replay;
        }
        let key = (
            ev.device_serial.clone(),
            ev.device_user_id.clone(),
            ev.direction,
        );
        let within = self
            .seen
            .get(&key)
            .map(|last| ev.at - *last < self.window_secs)
            .unwrap_or(false);
        if within {
            return EventVerdict::Duplicate;
        }
        self.seen.insert(key, ev.at);
        EventVerdict::Accept
    }
}

/// A device-lifecycle record (per gate + device).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct DeviceLifecycle {
    pub gate_id: u128,
    pub device_serial: String,
    pub status: DeviceHealth,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ev(serial: &str, subj: &str, dir: DeviceDirection, at: i64) -> DeviceEvent {
        DeviceEvent {
            device_serial: serial.into(),
            device_user_id: subj.into(),
            direction: dir,
            at,
            gate_id: None,
        }
    }

    #[test]
    fn first_event_accepted_then_duplicate() {
        let mut g = EventGuard::new(300, 60);
        assert_eq!(
            g.evaluate(&ev("sn1", "u1", DeviceDirection::In, 100), 100),
            EventVerdict::Accept
        );
        assert_eq!(
            g.evaluate(&ev("sn1", "u1", DeviceDirection::In, 150), 150),
            EventVerdict::Duplicate
        );
    }

    #[test]
    fn opposite_direction_not_duplicate() {
        let mut g = EventGuard::new(300, 60);
        g.evaluate(&ev("sn1", "u1", DeviceDirection::In, 100), 100);
        assert_eq!(
            g.evaluate(&ev("sn1", "u1", DeviceDirection::Out, 150), 150),
            EventVerdict::Accept
        );
    }

    #[test]
    fn replay_future_event_rejected() {
        let mut g = EventGuard::new(300, 60);
        // at is 1000s in the future beyond skew
        assert_eq!(
            g.evaluate(&ev("sn1", "u1", DeviceDirection::In, 5000), 100),
            EventVerdict::Replay
        );
    }

    #[test]
    fn malformed_missing_serial_rejected() {
        assert!(DeviceEvent::from_raw("", "u1", "IN", 100, None).is_err());
        assert!(DeviceEvent::from_raw("sn1", "", "IN", 100, None).is_err());
        assert!(DeviceEvent::from_raw("sn1", "u1", "IN", 100, None).is_ok());
    }

    #[test]
    fn direction_normalization() {
        assert_eq!(DeviceDirection::parse("IN"), DeviceDirection::In);
        assert_eq!(DeviceDirection::parse("out"), DeviceDirection::Out);
        assert_eq!(DeviceDirection::parse("1"), DeviceDirection::Out);
        assert_eq!(DeviceDirection::parse("x"), DeviceDirection::In);
    }

    #[test]
    fn health_parses_and_alerts() {
        assert_eq!(DeviceHealth::parse("DOWN"), Some(DeviceHealth::Offline));
        assert_eq!(DeviceHealth::parse("RECOVERED"), Some(DeviceHealth::Online));
        assert_eq!(DeviceHealth::parse("bogus"), None);
        assert!(DeviceHealth::Online.resolves_alerts());
        assert!(!DeviceHealth::Offline.resolves_alerts());
        assert_eq!(DeviceHealth::Offline.alert_severity(), Some("high"));
        assert_eq!(DeviceHealth::Online.alert_severity(), None);
    }
}
