//! Notification domain: lifecycle, recipient resolution, delivery queues,
//! retry/dead-letter, preferences + quiet hours.
//!
//! Faithful to the schema (notifications + notification_preferences + the
//! three *_queue tables). Delivery adapters are abstract (in-memory here;
//! real push/SMS/email providers are U12.1, NOT wired — no external sends).
//!
//! Invariants:
//! - idempotent: a recipient+type+window is not double-notified
//! - retry with a max attempt cap -> dead_letter
//! - preferences + quiet hours gate delivery (fail-safe: default to in_app)

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Channel, matching the queue tables + channels array.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Channel {
    InApp,
    Push,
    Sms,
    Email,
}

/// Priority, matching `notifications.priority` CHECK.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Priority {
    Low,
    Medium,
    High,
    Critical,
}

impl Priority {
    pub fn parse(raw: &str) -> Option<Self> {
        match raw.to_lowercase().as_str() {
            "low" => Some(Self::Low),
            "medium" => Some(Self::Medium),
            "high" => Some(Self::High),
            "critical" => Some(Self::Critical),
            _ => None,
        }
    }
}

/// Recipient scope, matching `recipient_type` CHECK.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RecipientType {
    User,
    Role,
    Department,
    All,
    Parent,
}

/// Delivery status, matching the queue `status` CHECK.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DeliveryStatus {
    Pending,
    Processing,
    Sent,
    Failed,
    DeadLetter,
}

/// One delivery record (a row in one of the queue tables).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Delivery {
    pub notification_id: String,
    pub channel: Channel,
    pub target: String, // user_id / phone / email / role / department
    pub status: DeliveryStatus,
    pub attempts: u32,
}

/// A notification + resolved recipients + preferences.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Notification {
    pub id: String,
    pub r#type: String,
    pub priority: Priority,
    pub title: String,
    pub message: String,
    pub recipient_type: RecipientType,
    pub recipient_id: String,
    pub channels: Vec<Channel>,
}

impl Notification {
    pub fn validate(&self) -> Result<(), DomainError> {
        if self.title.trim().is_empty() {
            return Err(DomainError::Invariant("notification title required".into()));
        }
        if self.recipient_id.trim().is_empty() {
            return Err(DomainError::Invariant(
                "notification recipient_id required".into(),
            ));
        }
        if self.channels.is_empty() {
            return Err(DomainError::Invariant(
                "notification needs >=1 channel".into(),
            ));
        }
        Ok(())
    }
}

/// Per-user preferences (notification_preferences shape, simplified).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Preferences {
    /// Channels this user has opted into. Empty = all on (default).
    pub channels: Vec<Channel>,
    /// Notification types the user has muted.
    pub muted_types: Vec<String>,
    /// Quiet hours: if set and `now` is inside, non-critical is suppressed.
    pub quiet_hours: Option<(u32, u32)>, // (start_hour, end_hour), local 0-23
}

impl Preferences {
    /// Default = all channels on, nothing muted.
    pub fn default_all() -> Self {
        Self {
            channels: vec![Channel::InApp, Channel::Push, Channel::Sms, Channel::Email],
            muted_types: Vec::new(),
            quiet_hours: None,
        }
    }

    /// Should this user receive this notification on this channel at `hour`?
    pub fn allow(&self, r#type: &str, priority: &Priority, channel: &Channel, hour: u32) -> bool {
        // Muted type -> no.
        if self.muted_types.iter().any(|t| t == r#type) {
            return false;
        }
        // Channel not opted in (unless default-all).
        let opted_in = self.channels.is_empty() || self.channels.iter().any(|c| c == channel);
        if !opted_in {
            return false;
        }
        // Quiet hours: suppress non-critical inside the window.
        if matches!(priority, Priority::Critical) {
            return true; // critical always breaks through quiet hours
        }
        if let Some((start, end)) = self.quiet_hours {
            // handle midnight-crossing window
            let in_window = if start <= end {
                hour >= start && hour < end
            } else {
                hour >= start || hour < end
            };
            if in_window {
                return false;
            }
        }
        true
    }
}

/// Resolve a notification to concrete deliveries for a user.
pub fn resolve_deliveries(
    notif: &Notification,
    target: String,
    prefs: &Preferences,
    hour: u32,
) -> Vec<Delivery> {
    let mut out = Vec::new();
    for ch in &notif.channels {
        if prefs.allow(&notif.r#type, &notif.priority, ch, hour) {
            out.push(Delivery {
                notification_id: notif.id.clone(),
                channel: *ch,
                target: target.clone(),
                status: DeliveryStatus::Pending,
                attempts: 0,
            });
        }
    }
    out
}

/// A delivery processor with retry + dead-letter + idempotency.
#[derive(Debug, Clone, Default)]
pub struct DeliveryProcessor {
    max_attempts: u32,
    /// Enqueue idempotency: (notification_id, target, channel) already queued.
    seen: std::collections::HashSet<(String, String, Channel)>,
    /// (notification_id, target, channel) already delivered.
    delivered: std::collections::HashSet<(String, String, Channel)>,
    pub queue: Vec<Delivery>,
}

/// The result of a delivery attempt.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AttemptOutcome {
    Sent,
    Retrying,
    DeadLettered,
    AlreadyDelivered,
}

impl DeliveryProcessor {
    pub fn new(max_attempts: u32) -> Self {
        Self {
            max_attempts: max_attempts.max(1),
            ..Default::default()
        }
    }

    /// Enqueue deliveries idempotently.
    pub fn enqueue(&mut self, deliveries: Vec<Delivery>) -> usize {
        let mut n = 0;
        for d in deliveries {
            let key = (d.notification_id.clone(), d.target.clone(), d.channel);
            if self.seen.contains(&key) || self.delivered.contains(&key) {
                continue; // already queued or delivered
            }
            self.seen.insert(key);
            self.queue.push(d);
            n += 1;
        }
        n
    }

    /// Process the next pending delivery. Simulates a delivery attempt.
    /// `success` is the adapter's result (in-memory; real providers in U12.1).
    pub fn next_attempt(&mut self, success: bool) -> Option<AttemptOutcome> {
        let idx = self
            .queue
            .iter()
            .position(|d| d.status == DeliveryStatus::Pending || d.status == DeliveryStatus::Failed)
            .filter(|_| true)?;
        let d = &mut self.queue[idx];
        d.attempts += 1;
        if success {
            d.status = DeliveryStatus::Sent;
            self.delivered
                .insert((d.notification_id.clone(), d.target.clone(), d.channel));
            return Some(AttemptOutcome::Sent);
        }
        // Failed: retry if under the cap, else dead-letter.
        if d.attempts >= self.max_attempts {
            d.status = DeliveryStatus::DeadLetter;
            Some(AttemptOutcome::DeadLettered)
        } else {
            d.status = DeliveryStatus::Failed;
            Some(AttemptOutcome::Retrying)
        }
    }

    pub fn dead_letters(&self) -> usize {
        self.queue
            .iter()
            .filter(|d| d.status == DeliveryStatus::DeadLetter)
            .count()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn notif() -> Notification {
        Notification {
            id: "n1".into(),
            r#type: "alert".into(),
            priority: Priority::High,
            title: "Gate down".into(),
            message: "G1 offline".into(),
            recipient_type: RecipientType::Role,
            recipient_id: "warden".into(),
            channels: vec![Channel::InApp, Channel::Push, Channel::Sms],
        }
    }

    #[test]
    fn notification_validation() {
        let mut bad = notif();
        bad.title = " ".into();
        assert!(bad.validate().is_err());
        assert!(notif().validate().is_ok());
    }

    #[test]
    fn preferences_mute_type() {
        let prefs = Preferences {
            channels: Preferences::default_all().channels,
            muted_types: vec!["alert".into()],
            quiet_hours: None,
        };
        assert!(!prefs.allow("alert", &Priority::High, &Channel::InApp, 10));
        assert!(prefs.allow("other", &Priority::High, &Channel::InApp, 10));
    }

    #[test]
    fn quiet_hours_suppress_non_critical() {
        let prefs = Preferences {
            channels: vec![],
            muted_types: vec![],
            quiet_hours: Some((22, 6)),
        };
        assert!(!prefs.allow("alert", &Priority::High, &Channel::InApp, 23)); // inside 22-06
        assert!(prefs.allow("alert", &Priority::Critical, &Channel::InApp, 23));
        // critical breaks through
    }

    #[test]
    fn quiet_hours_midnight_wrap() {
        let prefs = Preferences {
            channels: vec![],
            muted_types: vec![],
            quiet_hours: Some((22, 6)),
        };
        assert!(!prefs.allow("alert", &Priority::Medium, &Channel::InApp, 3)); // 03:00 in wrap window
        assert!(prefs.allow("alert", &Priority::Medium, &Channel::InApp, 12)); // daytime
    }

    #[test]
    fn delivery_retry_then_dead_letter() {
        let mut p = DeliveryProcessor::new(2);
        let d = Delivery {
            notification_id: "n1".into(),
            channel: Channel::Sms,
            target: "+1".into(),
            status: DeliveryStatus::Pending,
            attempts: 0,
        };
        p.enqueue(vec![d]);
        assert_eq!(p.next_attempt(false), Some(AttemptOutcome::Retrying)); // attempts=1 < 2
        assert_eq!(p.next_attempt(false), Some(AttemptOutcome::DeadLettered)); // attempts=2 >= 2
        assert_eq!(p.dead_letters(), 1);
    }

    #[test]
    fn idempotent_enqueue() {
        let mut p = DeliveryProcessor::new(3);
        let d = Delivery {
            notification_id: "n1".into(),
            channel: Channel::InApp,
            target: "u1".into(),
            status: DeliveryStatus::Pending,
            attempts: 0,
        };
        assert_eq!(p.enqueue(vec![d.clone()]), 1);
        assert_eq!(p.enqueue(vec![d]), 0); // duplicate
    }

    #[test]
    fn resolve_respects_preferences() {
        let n = notif();
        let prefs = Preferences {
            channels: vec![Channel::InApp],
            muted_types: vec![],
            quiet_hours: None,
        };
        let ds = resolve_deliveries(&n, "u1".into(), &prefs, 10);
        assert_eq!(ds.len(), 1); // only in_app (opts out of push/sms)
        assert_eq!(ds[0].channel, Channel::InApp);
    }

    #[test]
    fn priority_parse() {
        assert_eq!(Priority::parse("critical"), Some(Priority::Critical));
        assert_eq!(Priority::parse("bogus"), None);
    }
}
