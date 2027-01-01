# CEJOS UBDA — Compatibility Matrix

Date: 2027-01-01 (UTC)  
Scope: Universal Biometric Device Adapter (UBDA) architecture and the three
simulated reference adapters. **No physical hardware or manufacturer SDK has
been validated. Simulated entries below are contract-conformance references,
not vendor compatibility claims.**

## Adapter / integration matrix

| Integration | Protocol | Modalities | Adapter | Status | Evidence |
|---|---|---|---|---|---|
| `SIM-ACME` simulated face terminal | `HTTP_REST` | Face | `sim.acme-face.rest` | **Simulated only** — tested against synthetic nested JSON | Rust `tests/ubda.rs`; TS `biometric-ubda.test.ts` |
| `SIM-ZYRA` simulated fingerprint terminal | `MQTT` | Fingerprint | `sim.zyra-fp.mqtt` | **Simulated only** — tested against synthetic flat JSON | Rust `tests/ubda.rs`; TS `biometric-ubda.test.ts` |
| `SIM-POLLARA` simulated multi-factor terminal | `TCP` | Multi-factor (fp+card, liveness) | `sim.pollara-card.tcp` | **Simulated only** — tested against synthetic length-prefixed JSON | Rust `tests/ubda.rs`; TS `biometric-ubda.test.ts` |
| Generic webhook source | `WEBHOOK` | Per adapter | Protocol decoder only | Decoder/framing tested; no vendor adapter | `protocol_decoders_enforce_auth_framing_and_scope` |
| Generic MQTT broker ingress | `MQTT` | Per adapter | Protocol decoder only | Decoder tested with TLS/auth/topic allowlist | same test |
| Generic TCP/IP ingress | `TCP` | Per adapter | Protocol decoder + third simulated adapter | Length-prefixed framing tested; POLLARA demonstrates TCP adapter | same test |
| USB/Serial local driver boundary | `USB_SERIAL` | Per adapter | Protocol decoder only | Driver-authorized framing tested | same test |
| Manufacturer SDK host | `VENDOR_SDK` | Per adapter | Isolated worker boundary | In-process simulated isolated worker tested; real SDKs not integrated | same test; `src/isolation.rs` |
| OSDP-compatible access-control panel | `OSDP` | Per adapter | Protocol decoder only | Requires secure-channel marker; no controller commands sent | same test |
| ONVIF camera metadata | `ONVIF` | None | Discovery metadata decoder only | Biometric verification fields/capabilities rejected | same test; `capability_contract.rs` |

## Protocol support summary

| Protocol | Ingress decoder | Active outbound connection | Notes |
|---|---|---|---|
| `HTTP_REST` | Yes | No (device pushes over existing signed gateway transport) | Per-device HMAC boundary; strict path/method/content-type |
| `WEBHOOK` | Yes | No | HMAC-SHA256 over timestamp, nonce, payload; ±300s skew; nonce replay guard |
| `MQTT` | Yes | No broker connection opened | TLS + per-device auth attributes required; explicit topic allowlist; retained/wildcards rejected |
| `TCP` | Yes | No | 2-byte big-endian length prefix; payload bound; authentication flag required |
| `USB_SERIAL` | Yes | No | Requires local driver authorization marker and fixed `BIOMETRIC:` envelope |
| `VENDOR_SDK` | Yes | Isolated worker only | Allowlisted `ExtractCanonicalEvent` operation; bounded payload; no shell/socket/file/script capability |
| `OSDP` | Yes | No | Only secure-channel authenticated ingress; does not emit arbitrary OSDP commands |
| `ONVIF` | Yes | No active network scan | `camera_discovery` metadata only; biometric capabilities forbidden |

## Capability matrix

| Capability | Policy allowlisted | ACME | ZYRA | POLLARA | Notes |
|---|---:|---:|---:|---:|---|
| `FACE_VERIFICATION` | Yes | Yes | No | No | Biometric verification; rejected for ONVIF |
| `FINGERPRINT_VERIFICATION` | Yes | No | Yes | No | Biometric verification; rejected for ONVIF |
| `PALM_VERIFICATION` | Yes | No | No | No | Contract defined; no adapter |
| `IRIS_VERIFICATION` | Yes | No | No | No | Contract defined; no adapter |
| `CARD_VERIFICATION` | Yes | No | No | No | Contract defined; CARD credential type |
| `MULTI_FACTOR_VERIFICATION` | Yes | No | No | Yes | POLLARA exercises fp+card combined flow |
| `LIVENESS_RESULT` | Yes | No | No | Yes | `LIVENESS_FAILED` outcome; never inferred from a face camera alone |
| `ACCESS_REQUEST` | Yes | No | No | Yes | Access-control flow; no physical unlock |
| `ACCESS_DECISION_CALLBACK` | Yes | No | No | Yes | Callback boundary only; never auto-grants |
| `DEVICE_HEALTH` | Yes | No | No | No | Contract defined |
| `EVENT_PUSH` / `EVENT_POLL` | Yes | No | No | No | Contract defined; push/poll distinction |
| `OFFLINE_EVENT_BUFFER` | Yes | No | No | No | Contract defined; existing durable queue |
| `ENROLLMENT_REFERENCE` | Yes | No | No | No | Contract defined; enrollment remains a separate workflow |
| `DOOR_STATUS` | Yes | No | No | No | Contract defined |
| `GATE_FEEDBACK` | Yes | No | No | No | New event type `GATE_FEEDBACK` validated |
| `CONFIDENCE_SCORE` | Yes | Yes | Yes | Yes | Normalized to `0..=1` |
| `DIRECTION_DETECTION` | Yes | Yes | Yes | Yes | `IN` / `OUT` / `UNKNOWN` |
| `OFFLINE_BUFFERING` | Yes | Yes | Yes | Yes | Existing durable FIFO queue |
| `EVENT_SEQUENCE` | Yes | Yes | Yes | Yes | ZYRA/POLLARA supply sequence; ACME optional |
| `TAMPER_REPORTING` | Yes | No | No | No | Unknown/unsupported capability rejected in negotiation |
| `DOOR_STATE` | Yes | No | No | No | Existing event type |
| `HEARTBEAT` | Yes | Yes | Yes | Yes | Existing gateway heartbeat path |
| `REMOTE_UNLOCK` | Defined but disabled | No | No | No | Policy `allow_remote_unlock=true` is rejected by default |
| `OSDP_SECURE_CHANNEL` | Yes | No | No | No | Protocol boundary only |
| `ONVIF_DISCOVERY` | Yes | No | No | No | Discovery metadata only |

## Compatibility status vocabulary

The UBDA layer never reports `UNIVERSALLY_COMPATIBLE`. Supported status values:

| Status | Meaning | When reported |
|---|---|---|
| `NOT_ASSESSED` | No adapter manifest claimed the model yet | Default for unknown devices |
| `DOCUMENTATION_VERIFIED` | Adapter manifest exists; documentation read | Adapter registered but not yet conformance-tested |
| `SIMULATOR_TESTED` | Conformance suite passes against simulated payload | All three simulated adapters today |
| `HARDWARE_TESTED` | Verified against exact model/firmware; no universality claim | Only after physical hardware evidence |
| `ACCEPTED` | Passed CEJOS release gate | Only with documented hardware evidence |

Partial states a device may report (never silently conflated with compatibility):

- `UNSUPPORTED_DEVICE` — no adapter or no policy match.
- `PARTIALLY_COMPATIBLE` — adapter supports some advertised capabilities but not all.
- `UNVERIFIED_COMPATIBILITY` — firmware or behavior not yet confirmed.

## Security constraints (enforced and tested)

| Constraint | Owner | Evidence |
|---|---|---|
| Unknown capability rejected | `device_contract.rs`, `ubda.ts` | Rust + TS tests |
| Device capability must be policy-allowed and adapter-supported | `capability_contract.rs`, `adapter_registry.rs`, `protocol_negotiation.rs`, `ubda.ts` | Rust + TS tests |
| ONVIF cannot advertise biometric verification | `adapter_registry.rs`, `ubda.ts` | Rust + TS tests |
| Active network discovery forbidden | `CapabilityPolicy::validate`, `onboarding.rs` (manual-only), `ubda.ts` | Rust + TS tests |
| Remote unlock disabled by default | `CapabilityPolicy::validate` | Rust test |
| Raw biometric material (`template`, `image`, `frame`, `embedding`, `fingerprint`, data URIs) rejected | `event_contract.rs`, adapters, `ubda.ts` | Rust + TS tests |
| Opaque identity references; vendor tokens hashed with SHA-256 | `event_contract.rs`, adapters, `ubda.ts` | Rust + TS tests (deterministic hashes) |
| Gate assignment comes from CEJOS context, not vendor payload | `event_contract.rs`, adapters | Rust test (`gate_hint` ignored) |
| Duplicate/replayed event rejected; queue idempotent across restart | `replay.rs`, `ubda.rs`, `queue.rs` | Rust tests |
| Signed webhook timestamp/nonce/signature enforcement | `protocol/decoders.rs` | Rust test |
| MQTT TLS/auth/topic allowlist; retained/wildcard rejected | `protocol/decoders.rs` | Rust test |
| Isolated SDK worker has allowlisted operation only | `isolation.rs` | Rust test |
| LIVENESS_FAILED requires a liveness-capable credential type | `event_contract.rs` | Rust test |
| New event types `ACCESS_REQUEST`, `GATE_FEEDBACK` validated | `event_contract.rs` | Rust test |

## Hardware validation required before any vendor claim

The following are deliberately **NOT VERIFIED** and must be completed against
real hardware before a manufacturer is marked compatible:

- Confirm real payload schema/field semantics against captured device traffic.
- Verify clock behavior, sequence-number semantics and offline buffering.
- Verify TLS/certificate or network topology, device authentication provisioning
  and credential rotation on the physical device.
- Verify firmware/API version boundaries and vendor SDK licensing/runtime
  isolation.
- Verify ONVIF Profile D access-control peripheral functions: service/capability
  discovery, access request events, external authorization responses and
  granted/denied feedback; do not claim biometric verification from ONVIF.
- Verify SIA OSDP Secure Channel (OSDP-A/B) reader-to-controller behavior
  against a real controller; do not claim OSDP support from the presence of an
  RS485 port alone.
- Capture hardware evidence for unlock/door-open (`physical_proof` remains
  `false` until then).
- Validate site-specific capability negotiation against the deployment policy.
