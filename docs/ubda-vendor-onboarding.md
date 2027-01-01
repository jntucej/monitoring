# CEJOS UBDA — Vendor Onboarding Guide

Date: 2027-01-01 (UTC)

This guide explains how to add a new biometric device manufacturer to the
Universal Biometric Device Adapter (UBDA) layer without changing CEJOS
authorization, identity resolution, event storage, existing RFID/Gate Monitor
infrastructure, `/api/gate/stream`, or the Gate Monitor UI.

> The existing adapters (`sim.acme-face.rest`, `sim.zyra-fp.mqtt`,
> `sim.pollara-card.tcp`) are **simulated reference implementations**. They
> make no hardware compatibility claim. A real manufacturer is not supported
> until its adapter passes conformance tests **and** hardware validation.

## What a new manufacturer must provide

A new manufacturer integration consists only of:

1. A Rust `AdapterPlugin` implementation (vendor payload → normalized
   `BiometricEvent`) under
   `services/biometric-gateway/src/adapters/<vendor>.rs`.
2. A capability mapping (supported capabilities and modalities) for the
   descriptor.
3. Contract/conformance tests covering valid, invalid, raw-biometric and
   replay cases.
4. Hardware validation evidence from real devices (captured payloads, protocol
   and auth behavior, firmware versions, physical gate evidence if unlock proof
   is desired).

No changes are required to CEJOS authorization, canonical identity resolution,
database event storage, or UI contracts. Normalized events reuse the existing
`BiometricEvent` model and the existing gateway queue/transport.

Adding a **third simulated adapter** (`sim.pollara-card.tcp`) required no
changes to the CEJOS authorization engine, `Gateway`, queue, transport,
normalization core, or existing adapter code — it is a pure
`AdapterPlugin` implementation registered through the same registry.

## Capability vocabulary (strict allowlist)

The `DeviceCapability` enum is closed; unknown names are rejected. Current
vocabulary:

- **Verification:** `FACE_VERIFICATION`, `FINGERPRINT_VERIFICATION`,
  `PALM_VERIFICATION`, `IRIS_VERIFICATION`, `CARD_VERIFICATION`,
  `MULTI_FACTOR_VERIFICATION`.
- **Presentation/liveness:** `LIVENESS_RESULT` (never inferred from a face
  camera; the device must explicitly report a liveness outcome).
- **Access-control flow:** `ACCESS_REQUEST`, `ACCESS_DECISION_CALLBACK`,
  `DOOR_STATUS`, `GATE_FEEDBACK`.
- **Data/telemetry:** `DEVICE_HEALTH`, `EVENT_PUSH`, `EVENT_POLL`,
  `OFFLINE_EVENT_BUFFER`, `ENROLLMENT_REFERENCE`, `CONFIDENCE_SCORE`,
  `DIRECTION_DETECTION`, `OFFLINE_BUFFERING`, `EVENT_SEQUENCE`,
  `TAMPER_REPORTING`, `DOOR_STATE`, `HEARTBEAT`.
- **Disabled by policy:** `REMOTE_UNLOCK` (policy must keep
  `allow_remote_unlock: false`).
- **Protocol boundaries:** `OSDP_SECURE_CHANNEL`, `ONVIF_DISCOVERY`.

Capability negotiation returns distinct states — a capability is
**supported** (in the adapter manifest), **available** (advertised by the
device and allowed by policy), or **verified** (exercised by tests). The
gateway never reports `UNIVERSALLY_COMPATIBLE`; the highest honest status is
`HARDWARE_TESTED` with firmware/model evidence, and only `ACCEPTED` after a
CEJOS release gate.

## Step-by-step onboarding

### 1. Define the device descriptor

Device registration is explicit/manual. There is no active network scan.

```rust
let descriptor = DeviceDescriptor {
    device_code: "VENDOR-DEVICE-01".into(),
    vendor: "VENDOR_NAME".into(),
    model: "MODEL".into(),
    firmware_version: Some("1.2.3".into()),
    protocol: ProtocolKind::HttpRest, // or Webhook, Mqtt, Tcp, UsbSerial, VendorSdk, Osdp, Onvif
    endpoint_ref: Some("endpoint:site1-gate1".into()), // opaque; never a URL
    modalities: vec![DeviceModality::Face],
    capabilities: vec![
        "FACE_VERIFICATION".into(),
        "LIVENESS_RESULT".into(),
        "CONFIDENCE_SCORE".into(),
        "DIRECTION_DETECTION".into(),
    ],
};
descriptor.validate()?;
```

Rules:

- `device_code` must be a safe slug (`A-Za-z0-9._:-`, 3–80 chars).
- `endpoint_ref` is an opaque deployment reference, not a network URL.
- Every capability must be one of the finite `DeviceCapability` vocabulary.
- Every modality must be one of `FACE`, `FINGERPRINT`, `PALM`, `IRIS`,
  `CARD`, `MULTI_FACTOR`.
- Protocol kind must be one of `HTTP_REST`, `WEBHOOK`, `MQTT`, `TCP`,
  `USB_SERIAL`, `VENDOR_SDK`, `OSDP`, `ONVIF`.
- ONVIF is discovery/metadata only and cannot advertise biometric verification
  capabilities.
- Active network discovery and remote unlock are rejected by policy.

### 2. Implement the adapter plugin

Implement `AdapterPlugin` in `src/adapters/<vendor>.rs`:

```rust
use crate::core::adapter_registry::{AdapterError, AdapterPlugin};
use crate::core::capability_contract::DeviceCapability;
use crate::core::device_contract::ProtocolKind;
use crate::core::event_contract::{
    canonical_event_id, metadata_map, opaque_identity_reference, parse_json_payload,
    AdapterDescriptor, NormalizationContext, RawObservation,
};
use crate::model::BiometricEvent;

pub struct VendorAdapter;

impl AdapterPlugin for VendorAdapter {
    fn descriptor(&self) -> AdapterDescriptor {
        AdapterDescriptor {
            adapter_id: "vendor.protocol".into(),
            vendor: "VENDOR_NAME".into(),
            protocol: ProtocolKind::HttpRest,
            adapter_version: "0.1.0".into(),
            supported_capabilities: vec![
                DeviceCapability::FaceVerification,
                DeviceCapability::LivenessResult,
                DeviceCapability::ConfidenceScore,
                DeviceCapability::DirectionDetection,
            ],
        }
    }

    fn normalize(
        &self,
        context: &NormalizationContext,
        raw: &RawObservation,
    ) -> Result<Vec<BiometricEvent>, AdapterError> {
        let root = parse_json_payload(raw, context)?; // enforces size + forbidden material
        // Validate vendor schema/version, map result/direction/confidence.
        // Use canonical_event_id(...), opaque_identity_reference(adapter_id, vendor_token),
        // metadata_map(...) and context.gate_code.
        // let _ = (root, canonical_event_id, metadata_map, opaque_identity_reference);
        todo!("map vendor payload to BiometricEvent")
    }
}
```

Requirements:

- **Never** trust a gate code, device code, or credential reference from the
  vendor payload for authority; use `context.gate_code` / `context.device_code`.
- **Never** emit raw biometric material (`template`, `image`, `frame`,
  `embedding`, `fingerprint`, etc.) or data URIs; `parse_json_payload` rejects
  them and metadata is scalar-only (strings ≤ 512 chars).
- Hash vendor subject tokens with `opaque_identity_reference`; do not expose the
  raw token in `credential_reference`, metadata or logs.
- Emit canonical `event_id` with `canonical_event_id` so retries/restarts are
  idempotent.
- Use adapter-owned vendor event id as `vendor_event_reference`.
- Map confidence to `0.0..=1.0`; reject out-of-range values.
- If the device reports a liveness/PAD outcome, map `liveness_fail` to
  `verification_result: "LIVENESS_FAILED"` (never silently `NO_MATCH`).
  `LIVENESS_FAILED` is only valid on `FACE`, `IRIS` or `MULTI_FACTOR`
  credential types — the contract rejects it elsewhere.
- Access-control flows (`ACCESS_REQUEST`, `ACCESS_DECISION_CALLBACK`,
  `GATE_FEEDBACK`) map to the same event types; they do **not** grant access.
- Keep payload/version checks strict; reject unsupported versions/events.
- Add `"simulated": false` (or your real provenance metadata) only when the
  adapter is a validated real integration. Reference adapters use `"simulated": true`.

### 3. Register the plugin

Register at startup via `AdapterRegistry::register` (see
`adapters::register_simulated_vendors`). Duplicate `(vendor, protocol)` or
`adapter_id` registrations are rejected. Validate adapter descriptors through
the registry so unsafe slugs, empty capabilities and ONVIF biometric claims are
rejected.

For lifecycle metadata add the descriptor with `AdapterLifecycle::register`,
then transition states through the explicit state machine:
`INITIALIZING -> CONNECTING -> ONLINE`, then `DEGRADED` / `MAINTENANCE` /
`OFFLINE` / `ERROR` as observed. `ONLINE` and `DEGRADED` accept events;
`OFFLINE`, `MAINTENANCE` and `ERROR` do not.

### 4. Add protocol decoder support if needed

Protocol decoders live in `src/protocol/decoders.rs` and are offline,
deterministic and bounded:

- `HTTP_REST`: requires per-device auth marker, `POST`, exact path, JSON
  content type, bounded body.
- `WEBHOOK`: HMAC-SHA256 over `timestamp\nnonce\npayload`, ±300s skew
  (configurable), nonce replay guard.
- `MQTT`: TLS required, per-device auth, explicit topic allowlist (supports
  `{device}` placeholder), retained/wildcard messages rejected.
- `TCP`: 2-byte big-endian length prefix, exact length match, bounded payload.
  `sim.pollara-card.tcp` demonstrates a length-prefixed JSON TCP payload.
- `USB_SERIAL`: local driver authorization marker and `BIOMETRIC:` envelope.
- `VENDOR_SDK`: bytes pass to an isolated `IsolatedVendorSdk` worker through
  the allowlisted `ExtractCanonicalEvent` operation; no shell, URL, socket,
  file path or arbitrary script is exposed.
- `OSDP`: secure-channel authenticated ingress only, fixed `OSDP1:` envelope;
  the gateway does not emit arbitrary OSDP commands.
- `ONVIF`: `camera_discovery` metadata only; biometric verification fields
  rejected.

If your manufacturer uses one of these protocols, implement only the vendor
payload normalization adapter. Do not add arbitrary command execution or
unrestricted discovery.

#### ONVIF Profile D boundary

Treat ONVIF strictly as an **access-control peripheral** integration:
service/capability discovery, access request events, and external
authorization responses where the controller actually implements them. The
UBDA gateway opens no ONVIF service, performs no active network scan, and the
`OnvifDecoder` accepts only `camera_discovery` metadata with no biometric
verification fields. Claiming ONVIF Profile D conformance requires evidence
against a real device.

#### OSDP Secure Channel boundary

Treat SIA OSDP as a **reader-to-controller** peripheral protocol, separate
from IP device APIs. The UBDA gateway only accepts OSDP ingress that has
already been decrypted/authenticated over a secure channel (the
`secure_channel` attribute must be `true`); it never sends OSDP commands and
never claims OSDP support from the mere presence of an RS485 port.

### 5. Write conformance tests

Add tests under `services/biometric-gateway/tests/` using
`core::conformance::run_adapter_conformance` with at least:

| Case | Expectation |
|---|---|
| Valid `MATCH` payload | Accepted; normalized event validates; opaque reference emitted |
| Valid `NO_MATCH` payload | Accepted; no credential reference emitted |
| Valid `LIVENESS_FAILED` payload (face/iris/multi-factor) | Accepted; `verification_result == LIVENESS_FAILED`; no credential reference |
| `LIVENESS_FAILED` on a non-liveness credential type | Rejected |
| Raw template/image/frame/embedding field | Rejected |
| Data URI payload | Rejected |
| Malformed JSON | Rejected |
| Wrong schema/version | Rejected |
| Wrong event/kind | Rejected |
| Out-of-range confidence | Rejected |
| Oversized payload | Rejected |

Also add integration coverage for duplicate/replayed events, unknown capability
rejection, device health degradation on adapter failure and offline queue
recovery through the existing `Gateway`/`DurableQueue` path.

Mirror the normalized shape in the shared TypeScript contracts
(`src/lib/biometric/ubda.ts`) and add Vitest cases if the adapter affects shared
contract validation.

### 6. Hardware validation (mandatory before claiming support)

Collect, against real hardware, per candidate device:

1. Manufacturer and exact model.
2. Firmware version.
3. Official SDK/API documentation.
4. Supported event delivery method (HTTP/webhook/MQTT/TCP/serial/SDK/OSDP).
5. Supported modalities.
6. On-device matching support.
7. Liveness/PAD support where applicable — **do not infer from the presence
   of a face camera**; capture the device's explicit liveness outcome.
8. Device identity and authentication method (TLS cert, HMAC, per-device
   secret).
9. Event identifier and timestamp behavior (UTC normalization, clock drift).
10. Offline event buffer behavior (capacity, ordering, replay on reconnect).
11. Third-party integration licensing and redistribution restrictions.
12. Enrollment and identity-reference mapping (opaque reference only).
13. Network and electrical requirements.
14. Gate controller compatibility (separate interface; not part of UBDA).
15. Firmware-specific conformance test results.

Protocol-specific evidence:

- **MQTT:** real broker behavior, retained/wildcard handling, reconnect and
  message-expiry semantics under authenticated connections.
- **TCP/IP vendor protocol:** length-prefixed framing against captured device
  traffic; do **not** declare a LAN port API-compatible without a working
  adapter.
- **OSDP:** SIA OSDP Verified product listing or controller documentation;
  secure-channel key exchange evidence.
- **ONVIF Profile D:** actual service/capability discovery and access request
  event evidence from the device.

Record exact commands, exit codes, observed output and hardware evidence in the
evidence ledger. Label items IMPLEMENTED / EXECUTED / OBSERVED / VERIFIED
honestly.

### 7. Onboard in CEJOS

Use the existing CEJOS biometric device/gate/enrollment APIs and sysadmin
console. Assign the gate through CEJOS; the adapter cannot override it. Keep
existing RFID readers, ingestion and Gate Monitor code/tables untouched.

## Validation commands

```bash
cd services/biometric-gateway
cargo fmt --check
cargo test --offline
cargo run -- ubda-simulate --vendor sim-acme --result MATCH
cargo run -- ubda-simulate --vendor sim-zyra --result NO_MATCH
cargo run -- ubda-simulate --vendor sim-pollara --result MATCH

cd ../..
npx vitest run tests/unit/biometric-ubda.test.ts
```

## Out of scope / forbidden by policy

- Active network discovery or scanning of devices.
- Remote unlock through UBDA policy (`allow_remote_unlock` must remain false).
- Arbitrary protocol/shell/SDK command execution.
- Raw biometric image/template storage in ordinary events or logs.
- Modifying existing RFID infrastructure, Gate Monitor tables, or
  `/api/gate/stream`.
- Claiming hardware compatibility without hardware evidence.
- Reporting `UNIVERSALLY_COMPATIBLE` — no such status exists in the contract.
