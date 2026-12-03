//! Notification use-cases: recipient resolution + role-aware delivery.
//!
//! Composes gate-domain::notification with RBAC: only privileged roles can
//! broadcast to All/Role; a user can only target themselves. Mirrors the
//! app's notification authority (admins/sysadmin broadcast; self for others).

use gate_domain::notification::{
    resolve_deliveries, Delivery, DeliveryProcessor, Notification, Preferences, RecipientType,
};
use gate_rbac::decision::Decision;

use crate::AppResult;

/// Can this role send to this recipient scope? Fail-closed.
pub fn may_send(role: &str, recipient_type: &RecipientType) -> Decision {
    let allowed = match recipient_type {
        RecipientType::All => matches!(role, "admin" | "sysadmin" | "principal"),
        RecipientType::Role | RecipientType::Department => {
            matches!(role, "admin" | "sysadmin" | "principal" | "warden")
        }
        RecipientType::Parent => matches!(role, "admin" | "sysadmin" | "parent" | "guardian"),
        // Any authenticated role may send to a specific user; the route
        // additionally scopes self/others via RBAC resource checks.
        RecipientType::User => true,
    };
    if allowed {
        Decision::Allow
    } else {
        Decision::DenyPermission
    }
}

/// Resolve + enqueue notifications. Returns the delivery processor seeded with
/// the resolved deliveries. `hour` is the current local hour for quiet-hours.
pub fn fan_out(
    notif: &Notification,
    targets: &[String],
    prefs_for: impl Fn(&str) -> Preferences,
    hour: u32,
    max_attempts: u32,
) -> AppResult<DeliveryProcessor> {
    notif.validate().map_err(crate::AppError::Domain)?;
    let mut processor = DeliveryProcessor::new(max_attempts);
    for target in targets {
        let prefs = prefs_for(target);
        let deliveries: Vec<Delivery> = resolve_deliveries(notif, target.clone(), &prefs, hour);
        processor.enqueue(deliveries);
    }
    Ok(processor)
}

/// A role-aware broadcast (resolve the role's member targets, then fan out).
/// In-memory here; U12.1 resolves role members from Postgres.
pub fn broadcast_to_role(
    notif: &Notification,
    role_members: &[String],
    max_attempts: u32,
) -> AppResult<DeliveryProcessor> {
    if notif.recipient_type != RecipientType::Role {
        return Err(crate::AppError::Domain(
            gate_domain::DomainError::Invariant(
                "recipient_type must be Role for broadcast_to_role".into(),
            ),
        ));
    }
    fan_out(
        notif,
        role_members,
        |_| Preferences::default_all(),
        12,
        max_attempts,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use gate_domain::notification::{Channel, Priority};

    fn notif() -> Notification {
        Notification {
            id: "n1".into(),
            r#type: "alert".into(),
            priority: Priority::High,
            title: "Gate down".into(),
            message: "G1".into(),
            recipient_type: RecipientType::Role,
            recipient_id: "warden".into(),
            channels: vec![Channel::InApp],
        }
    }

    #[test]
    fn all_broadcast_restricted() {
        assert_eq!(may_send("sysadmin", &RecipientType::All), Decision::Allow);
        assert_ne!(may_send("student", &RecipientType::All), Decision::Allow);
        assert_eq!(
            may_send("student", &RecipientType::All),
            Decision::DenyPermission
        );
    }

    #[test]
    fn fan_out_resolves_targets() {
        let p = fan_out(
            &notif(),
            &["w1".into(), "w2".into()],
            |_| Preferences::default_all(),
            12,
            3,
        )
        .unwrap();
        assert_eq!(p.queue.len(), 2);
    }

    #[test]
    fn broadcast_must_be_role_scope() {
        let mut n = notif();
        n.recipient_type = RecipientType::User;
        assert!(broadcast_to_role(&n, &["w1".into()], 3).is_err());
    }

    #[test]
    fn quiet_hours_suppress_delivery() {
        // a user in quiet hours gets 0 deliveries for a non-critical notif
        let p = fan_out(
            &notif(),
            &["w1".into()],
            |_| Preferences {
                channels: vec![],
                muted_types: vec![],
                quiet_hours: Some((0, 24)),
            },
            5,
            3,
        )
        .unwrap();
        assert_eq!(p.queue.len(), 0);
    }
}
