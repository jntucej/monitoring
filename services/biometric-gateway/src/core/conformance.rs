use serde::{Deserialize, Serialize};

use crate::core::adapter_registry::normalize_checked;
use crate::core::event_contract::{
    validate_event, AdapterDescriptor, NormalizationContext, RawObservation,
};
use crate::core::AdapterPlugin;

#[derive(Debug, Clone)]
pub struct ConformanceCase {
    pub name: String,
    pub raw: RawObservation,
    pub expect_success: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ConformanceReport {
    pub adapter_id: String,
    pub cases_passed: usize,
    pub events_validated: usize,
}

/// Reusable adapter conformance harness used during vendor onboarding and in
/// automated tests. A new adapter passes when it declares a valid manifest,
/// normalizes every positive sample to contract-valid CEJOS events, and rejects
/// every negative sample without panicking.
pub fn run_adapter_conformance(
    plugin: &dyn AdapterPlugin,
    context: &NormalizationContext,
    cases: &[ConformanceCase],
) -> Result<ConformanceReport, Vec<String>> {
    let mut failures = Vec::new();
    let descriptor = plugin.descriptor();
    if let Err(message) = crate::core::adapter_registry::validate_adapter_descriptor(&descriptor) {
        failures.push(format!("descriptor: {message}"));
    }
    if descriptor.adapter_id != context.adapter_id {
        failures.push(format!(
            "context adapter_id '{}' does not match descriptor '{}'",
            context.adapter_id, descriptor.adapter_id
        ));
    }
    if cases.is_empty() {
        failures.push("conformance suite requires at least one case".into());
    }
    let mut cases_passed = 0usize;
    let mut events_validated = 0usize;
    for case in cases {
        match plugin.normalize(context, &case.raw) {
            Ok(events) => {
                if !case.expect_success {
                    failures.push(format!("{}: expected rejection but normalized", case.name));
                    continue;
                }
                if events.is_empty() {
                    failures.push(format!("{}: returned no events", case.name));
                    continue;
                }
                let mut ok = true;
                for event in &events {
                    if let Err(err) = validate_event(event, context) {
                        failures.push(format!("{}: contract violation: {err}", case.name));
                        ok = false;
                    }
                    events_validated += 1;
                }
                if ok {
                    cases_passed += 1;
                }
            }
            Err(err) => {
                if case.expect_success {
                    failures.push(format!("{}: normalization failed: {err}", case.name));
                } else {
                    cases_passed += 1;
                }
            }
        }
    }
    if failures.is_empty() {
        Ok(ConformanceReport {
            adapter_id: descriptor.adapter_id,
            cases_passed,
            events_validated,
        })
    } else {
        Err(failures)
    }
}

/// Convenience helper for tests: normalize with validation through registry
/// lookup semantics.
pub fn check_positive(
    plugin: &dyn AdapterPlugin,
    context: &NormalizationContext,
    raw: &RawObservation,
) -> Result<usize, String> {
    normalize_checked(plugin, context, raw)
        .map(|events| events.len())
        .map_err(|e| e.to_string())
}

pub fn descriptor_for_test(plugin: &dyn AdapterPlugin) -> AdapterDescriptor {
    plugin.descriptor()
}
