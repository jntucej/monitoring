//! Device push use-case: ingest a normalized device event, run it through the
//! dedup + replay guard, map the device subject to an institutional user, and
//! produce a scan + audit entry. The guard state is in-memory here; U8.1
//! persists it to Redis for multi-instance dedup.

use gate_domain::device::{DeviceEvent, EventGuard, EventVerdict};
use gate_rbac::decision::Decision;

use crate::{AppError, AppResult};

/// Maps a device subject id to an institutional user id. Injected (Postgres
/// `device_user_mappings` in U8.1).
pub trait DeviceMapper: Send + Sync {
    fn resolve(&self, device_serial: &str, device_user_id: &str) -> Option<String>;
}

/// In-memory mapper for tests / offline.
#[derive(Default)]
pub struct MemoryDeviceMapper {
    map: Vec<(String, String, String)>, // (serial, device_user_id, user_id)
}

impl MemoryDeviceMapper {
    pub fn new(map: Vec<(String, String, String)>) -> Self {
        Self { map }
    }
}

impl DeviceMapper for MemoryDeviceMapper {
    fn resolve(&self, serial: &str, subject: &str) -> Option<String> {
        self.map
            .iter()
            .find(|(s, d, _)| s == serial && d == subject)
            .map(|(_, _, u)| u.clone())
    }
}

/// The result of ingesting a device event.
#[derive(Debug, Clone, PartialEq)]
pub enum IngestResult {
    /// Accepted; produced a scan for user `user_id`.
    Accepted {
        user_id: String,
        verdict: EventVerdict,
    },
    /// Duplicate / replay / malformed — rejected, no scan.
    Rejected {
        verdict: EventVerdict,
        reason: String,
    },
}

/// Ingest a normalized device event. The RBAC `decision` is the caller's
/// base authorization (device-push is a system/terminal-authenticated path,
/// so this is typically `Decision::Allow` from the device token check).
pub fn ingest_device_event(
    decision: Decision,
    guard: &mut EventGuard,
    mapper: &dyn DeviceMapper,
    ev: &DeviceEvent,
    now: i64,
) -> AppResult<IngestResult> {
    if decision != Decision::Allow {
        return Err(AppError::RbacDenied(decision));
    }
    let verdict = guard.evaluate(ev, now);
    match verdict {
        EventVerdict::Accept => {
            let user_id = mapper
                .resolve(&ev.device_serial, &ev.device_user_id)
                .ok_or(AppError::RbacDenied(Decision::DenyPermission))?;
            Ok(IngestResult::Accepted { user_id, verdict })
        }
        EventVerdict::Duplicate => Ok(IngestResult::Rejected {
            verdict,
            reason: "duplicate".into(),
        }),
        EventVerdict::Replay => Ok(IngestResult::Rejected {
            verdict,
            reason: "replay/stale".into(),
        }),
        EventVerdict::Malformed => Ok(IngestResult::Rejected {
            verdict,
            reason: "malformed".into(),
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use gate_domain::device::DeviceDirection;

    fn mapper() -> MemoryDeviceMapper {
        MemoryDeviceMapper::new(vec![("sn1".into(), "101".into(), "user-7".into())])
    }

    fn ev(subj: &str, dir: DeviceDirection, at: i64) -> DeviceEvent {
        DeviceEvent {
            device_serial: "sn1".into(),
            device_user_id: subj.into(),
            direction: dir,
            at,
            gate_id: None,
        }
    }

    #[test]
    fn accept_produces_user() {
        let mut g = EventGuard::new(300, 60);
        let r = ingest_device_event(
            Decision::Allow,
            &mut g,
            &mapper(),
            &ev("101", DeviceDirection::In, 100),
            100,
        )
        .unwrap();
        assert_eq!(
            r,
            IngestResult::Accepted {
                user_id: "user-7".into(),
                verdict: EventVerdict::Accept
            }
        );
    }

    #[test]
    fn duplicate_rejected_no_scan() {
        let mut g = EventGuard::new(300, 60);
        ingest_device_event(
            Decision::Allow,
            &mut g,
            &mapper(),
            &ev("101", DeviceDirection::In, 100),
            100,
        )
        .unwrap();
        let r = ingest_device_event(
            Decision::Allow,
            &mut g,
            &mapper(),
            &ev("101", DeviceDirection::In, 130),
            130,
        )
        .unwrap();
        assert!(matches!(r, IngestResult::Rejected { .. }));
    }

    #[test]
    fn replay_rejected() {
        let mut g = EventGuard::new(300, 60);
        let r = ingest_device_event(
            Decision::Allow,
            &mut g,
            &mapper(),
            &ev("101", DeviceDirection::In, 9999),
            100,
        )
        .unwrap();
        assert!(matches!(r, IngestResult::Rejected { reason, .. } if reason == "replay/stale"));
    }

    #[test]
    fn unknown_subject_fails_closed() {
        let mut g = EventGuard::new(300, 60);
        let r = ingest_device_event(
            Decision::Allow,
            &mut g,
            &mapper(),
            &ev("999", DeviceDirection::In, 100),
            100,
        );
        assert!(r.is_err()); // unmapped subject -> deny
    }

    #[test]
    fn not_authorized_rejected() {
        let mut g = EventGuard::new(300, 60);
        let r = ingest_device_event(
            Decision::DenyPermission,
            &mut g,
            &mapper(),
            &ev("101", DeviceDirection::In, 100),
            100,
        );
        assert!(r.is_err());
    }
}
