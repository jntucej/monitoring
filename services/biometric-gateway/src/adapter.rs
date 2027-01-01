use chrono::{DateTime, Utc};
use serde_json::Map;
use uuid::Uuid;

use crate::model::BiometricEvent;

/// A hardware adapter converts vendor observations into CEJOS event contracts.
/// Real device/vendor adapters are explicitly out of scope for this foundation;
/// only the simulator ships here and it makes no hardware compatibility claims.
pub trait BiometricAdapter: Send {
    fn name(&self) -> &str;
    fn poll(&mut self, now: DateTime<Utc>) -> Vec<BiometricEvent>;
}

/// Deterministic hardware-free terminal simulator.
#[derive(Debug, Clone)]
pub struct SimulatedTerminal {
    device_code: String,
    gate_code: String,
    sequence: u64,
    pending: Vec<BiometricEvent>,
}

impl SimulatedTerminal {
    pub fn new(device_code: impl Into<String>, gate_code: impl Into<String>) -> Self {
        Self {
            device_code: device_code.into(),
            gate_code: gate_code.into(),
            sequence: 0,
            pending: Vec::new(),
        }
    }

    fn next_reference(&mut self) -> (String, u64) {
        self.sequence += 1;
        (
            format!("sim-{}-{}", self.device_code, self.sequence),
            self.sequence,
        )
    }

    pub fn simulate_verification(
        &mut self,
        credential_reference: &str,
        verification_result: &str,
        confidence: f64,
        direction: &str,
    ) -> BiometricEvent {
        let (vendor_ref, seq) = self.next_reference();
        let event_id = format!("sim-{}", Uuid::new_v4().simple());
        let mut metadata = Map::new();
        metadata.insert(
            "adapter".into(),
            serde_json::Value::String(self.name().into()),
        );
        metadata.insert("simulated".into(), serde_json::Value::Bool(true));
        BiometricEvent {
            event_id,
            vendor_event_reference: vendor_ref,
            gate_code: self.gate_code.clone(),
            event_type: "VERIFICATION".into(),
            verification_result: Some(verification_result.into()),
            credential_type: Some("FINGERPRINT".into()),
            credential_reference: if verification_result == "MATCH" {
                Some(credential_reference.to_string())
            } else {
                None
            },
            confidence: Some(confidence),
            direction: Some(direction.into()),
            sequence_number: Some(seq),
            captured_at: Utc::now(),
            metadata: Some(metadata),
        }
    }

    pub fn queue_verification(
        &mut self,
        credential_reference: &str,
        verification_result: &str,
        confidence: f64,
        direction: &str,
    ) -> BiometricEvent {
        let event = self.simulate_verification(
            credential_reference,
            verification_result,
            confidence,
            direction,
        );
        self.pending.push(event.clone());
        event
    }
}

impl BiometricAdapter for SimulatedTerminal {
    fn name(&self) -> &str {
        "simulated-terminal"
    }

    fn poll(&mut self, _now: DateTime<Utc>) -> Vec<BiometricEvent> {
        std::mem::take(&mut self.pending)
    }
}
