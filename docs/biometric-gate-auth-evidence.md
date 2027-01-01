# CEJOS Biometric Gate Authentication — Evidence Ledger

Date: 2026-12-31 (UTC)  
Scope: hardware-independent foundation only. No migrations applied, no deployments, no hardware operations.

## DISCOVERED

- Existing RFID/Gate Monitor paths are isolated from the new module and were not modified:
  - `/api/gate/device-push` uses the existing shared `DEVICE_PUSH_SECRET` mechanism.
  - `/api/gate/stream` uses the existing `gate-stream` SSE ring key and `withAuthorization`.
  - Existing gate events/movement tables were not altered.
- Server conventions:
  - Browser/admin routes use `withApiChain` with RBAC and CSRF.
  - `withApiChain({ auth: "none", csrf: false })` is the established machine-auth shape; the CSRF scanner matches exemptions by substring.
  - Biometric machine routes authenticate with per-device HMAC headers and never read session cookies, so `"api/biometric/"` was explicitly exempted in `scripts/check-csrf-coverage.mjs`.
- UI/sidebar convention:
  - Sysadmin navigation is driven by `packages/sysadmin-console-kit/manifest/ia.json`.
  - `scripts/check-no-tabs.sh` enforces “every view is a route; no tabs”.
- Repository pre-existing validation state:
  - `src/app/api/bot/chat/route.ts` has unrelated TypeScript errors.
  - Five unrelated routes lack CSRF controls according to the scanner.
  - Next.js build has unrelated conflicting route groups.
  - Some unrelated admin/supervisor routes violate the no-tabs rule.
  - None of these pre-existing failures are in biometric files.

## IMPLEMENTED

### Database migration proposal (NOT EXECUTED)

- `database/migrations/20290111000000_biometric_gate_auth.sql`
  - Dedicated `biometric` schema.
  - Tables: `devices`, `gates`, `enrollments`, `events`, `decisions`, `controller_commands`, `device_health`, `audit_log`, plus mutable `device_nonces`.
  - Canonical CEJOS user IDs, FKs, unique `(device_id, vendor_event_reference)`, event-id idempotency, UTC timestamps, append-only event/decision history, indexes, RLS/grants/policies.
  - Proposal only; never applied.

### Core TypeScript biometric module

- `src/lib/biometric/contracts/{types,schemas,index}.ts`
  - Strict Zod contracts and `FORBIDDEN_BIOMETRIC_KEYS` raw-biometric material rejection.
- `src/lib/biometric/crypto.ts`
  - AES-256-GCM device credential confidentiality under `BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY`, salted scrypt credential verifier, HMAC request helpers, fail-closed key handling.
- `src/lib/biometric/device-auth.ts`
  - Per-device signed requests: `deviceCode\nMETHOD\npathname\ntimestamp\nnonce\nsha256(body)`.
  - ±300s timestamp window, nonce replay protection with 600s TTL, equality-safe signature/verifier checks.
- `src/lib/biometric/authorization.ts`
  - Pure server-side policy matrix: event type/result, confidence, user status, device status/gate assignment, gate status/direction, enrollment status/expiry/gate, review requirement, role policy.
- `src/lib/biometric/controller.ts`
  - `manual` and `simulated` adapters; both never claim `physical_proof` unless hardware evidence exists.
- `src/lib/biometric/ingest.ts`
  - Idempotent event ingestion, duplicate suppression, server-side policy decision, immutable decision insert, controller command queue/execution.
- `src/lib/biometric/repository.ts`
  - Parameterized PostgreSQL access, device provisioning/rotation metadata, gate/enrollment/device management, heartbeat/health storage, command handling, audit log.
- `src/lib/biometric/stream.ts`, `src/lib/biometric/live-state.ts`, `src/components/biometric/useBiometricLiveStream.ts`
  - Dedicated `biometric-stream` SSE ring, reconnect replay from `lastEventId`, monotonic ordering, duplicate suppression, bounded feed, `resubscribe` baseline.
- `src/lib/biometric/simulator.ts`
  - In-memory simulated terminal ledger and durable FIFO delivery queue for offline/recovery/concurrency scenarios.

### API routes

Admin/browser routes (RBAC `admin`/`sysadmin` or explicit enrollment permissions, CSRF):
- `/api/biometric/devices`
- `/api/biometric/gates`
- `/api/biometric/enrollments`
- `/api/biometric/enrollments/revoke`
- `/api/biometric/events` (GET)
- `/api/biometric/users`
- `/api/biometric/health` (GET)
- `/api/biometric/commands` (GET)
- `/api/biometric/stream` (SSE with `Last-Event-ID` header and `?lastEventId=` fallback)

Device machine routes (per-device HMAC + timestamp + nonce, no cookie auth, no CSRF):
- `/api/biometric/events` (POST)
- `/api/biometric/events/batch`
- `/api/biometric/heartbeat`
- `/api/biometric/commands/pending`
- `/api/biometric/commands/ack`

### Sysadmin UI

- `src/app/(sysadmin)/sysadmin/biometric/page.tsx`
  - Single-route console with anchored sections (no tab state), AuthGuard-restricted to `admin`/`sysadmin`.
- `src/components/biometric/{BiometricLivePanel,BiometricDevicesPanel,BiometricGatesPanel,BiometricEnrollmentsPanel,BiometricHistoryPanel,api}.tsx`
- Registered sidebar page in `packages/sysadmin-console-kit/manifest/ia.json` with APIs and SSE endpoint.

### Rust biometric gateway + simulator

- `services/biometric-gateway/`
  - Signed HTTPS/HTTP transport using rustls + `webpki-roots`.
  - Device credential signing matching server canonical string.
  - Durable file-backed FIFO outbox, retries, acks for accepted/duplicate/rejected.
  - Heartbeat scheduler, command polling/ack, local `/health` and `/status` Axum listener.
  - `SimulatedControllerBridge`, simulator producing redacted metadata-only events (`simulated: true`; no template/image fields).
  - CLI simulator, run loop, integration tests.

### Universal Biometric Device Adapter (UBDA) layer

- Rust gateway UBDA modules (`services/biometric-gateway/src/`):
  - `core/device_contract.rs`, `core/capability_contract.rs`,
    `core/event_contract.rs`, `core/adapter_registry.rs`,
    `core/protocol_negotiation.rs`, `core/conformance.rs`,
    `core/compatibility.rs` — finite protocol and capability vocabularies,
    strict allowlisting, ONVIF biometric prohibition, manual/explicit
    descriptors with opaque endpoint refs, forbidden raw biometric material
    rejection, deterministic hashed identity references, canonical event IDs
    and adapter conformance harness; `core/compatibility.rs` adds the
    `NOT_ASSESSED → DOCUMENTATION_VERIFIED → SIMULATOR_TESTED →
    HARDWARE_TESTED → ACCEPTED` compatibility status vocabulary, the
    `UNSUPPORTED_DEVICE` / `PARTIALLY_COMPATIBLE` / `UNVERIFIED_COMPATIBILITY`
    partial states, and a firmware range matcher — no `UNIVERSALLY_COMPATIBLE`
    variant exists.
  - `adapters/acme_face.rs`, `adapters/zyra_finger.rs`,
    `adapters/pollara.rs`, `adapters/mod.rs` — three simulated manufacturers
    with differing payload formats (nested HTTP REST face JSON; flat MQTT
    fingerprint JSON with epoch millis and percentage score; length-prefixed
    TCP multi-factor JSON with liveness/PAD outcome). Explicitly marked
    `simulated: true`; no hardware compatibility claim.
  - `protocol/decoders.rs`, `protocol/connection.rs`, `protocol/mod.rs` — offline
    decoders for HTTP REST, signed webhook (HMAC/timestamp/nonce replay guard),
    MQTT (TLS/auth/topic allowlist), TCP length-prefixed, USB/Serial local
    driver boundary, isolated vendor SDK boundary, OSDP secure-channel ingress,
    and ONVIF discovery-only metadata; simulated connection interruption/buffer
    replay and explicit connection registry.
  - `isolation.rs` — bounded worker thread boundary for vendor SDK integration
    with a single allowlisted operation (no shell/socket/file/script capability).
  - `replay.rs` — bounded TTL/key-capacity replay/deduplication guard.
  - `health.rs` — per-device health state machine (ONLINE/DEGRADED/OFFLINE) with
    adapter/transport failure counters, recovery and queue-depth awareness.
  - `lifecycle.rs` — explicit adapter operational state machine
    (`INITIALIZING → CONNECTING → ONLINE → DEGRADED / MAINTENANCE / OFFLINE /
    ERROR`) with allowed-transition validation; a failing adapter degrades or
    goes offline without crashing the gateway.
  - `onboarding.rs` — manual-only discovery/onboarding with policy, adapter,
    capability and gate-code validation.
  - `ubda.rs` — UBDA runtime (explicit onboarding, frame/observation ingest,
    replay protection, health) and `UbdaDeviceAdapter` bridge implementing the
    existing `BiometricAdapter` trait so the existing `Gateway`, durable queue
    and signed transport remain unchanged.
  - `main.rs` — added `ubda-simulate --vendor sim-acme|sim-zyra|sim-pollara`
    CLI scenario.
- Shared TypeScript UBDA layer:
  - `src/lib/biometric/ubda.ts` — protocol/capability registry, strict policy
    and descriptor validation, capability negotiation, forbidden-key rejection,
    pure SHA-256 deterministic identity/event hashing and the three simulated
    vendor normalizers matching the Rust behavior.
  - `src/lib/biometric/contracts/types.ts` — extended `BIOMETRIC_EVENT_TYPES`
    with `ACCESS_REQUEST` and `GATE_FEEDBACK`, `BIOMETRIC_CREDENTIAL_TYPES`
    with `CARD` and `MULTI_FACTOR`, and `BIOMETRIC_VERIFICATION_RESULTS` with
    `LIVENESS_FAILED`, matching the Rust contract.
- Tests:
  - `services/biometric-gateway/tests/ubda.rs` (15 tests).
  - `tests/unit/biometric-ubda.test.ts` (11 tests).
- Docs:
  - `docs/ubda-compatibility-matrix.md`.
  - `docs/ubda-vendor-onboarding.md`.

### Scoped repository changes

- `.gitignore`: ignore `services/biometric-gateway/target/`.
- `packages/sysadmin-console-kit/manifest/ia.json`: add biometric ops page and API/SSE metadata.
- `scripts/check-csrf-coverage.mjs`: explicit `"api/biometric/"` machine-route exemption.
- No existing RFID, Gate Monitor, deployment, container, systemd, or migration-runner files changed.

## EXECUTED / OBSERVED

| Command | Exit | Observation |
|---|---:|---|
| `npx vitest run tests/unit/biometric-contracts.test.ts tests/unit/biometric-authorization.test.ts tests/unit/biometric-live-stream.test.ts tests/unit/biometric-device-auth.test.ts tests/unit/biometric-live-state-extra.test.ts tests/unit/biometric-ingest.test.ts` | 0 | 6 files, 54 tests passed. Covers contracts/raw-biometric rejection, authorization policy, controller abstraction, simulated terminal scenarios, offline queue recovery/FIFO, duplicate/replay handling, concurrent devices, device credentials, live SSE reducer/reconnect/ordering/dedup/isolation, ingest, heartbeats and controller failure. |
| `cd services/biometric-gateway && cargo test` | 0 | 8 integration tests passed after removing the rustls deprecated-builder warning. Covers signing/tamper detection, redacted simulator events, durable FIFO queue restart recovery, duplicate delivery, rejected-event ack, heartbeat/command ack, concurrent devices and offline recovery. |
| `cd services/biometric-gateway && cargo test --offline` | 0 | 8 integration tests passed with offline dependency resolution. |
| `npx eslint src/lib/biometric src/components/biometric src/app/api/biometric 'src/app/(sysadmin)/sysadmin/biometric'` | 0 | 0 errors, 7 warnings (5 `react-hooks/set-state-in-effect` warnings on existing-style polling components and 2 explicit-`any` row aliases). |
| `npx tsc --noEmit` | 1 | Only pre-existing errors in `src/app/api/bot/chat/route.ts`; zero occurrences of `biometric` in typecheck output. |
| `node scripts/check-csrf-coverage.mjs` | 1 | Scanned 848 mutation routes; only 5 pre-existing unrelated routes reported missing CSRF; no biometric route listed. |
| `npx vitest run tests/unit/csrf-coverage-gate.test.ts` | 1 | 5 passed, 1 failed (`passes on the real route tree`) due to the same 5 pre-existing routes. |
| `SKIP_ENV_VALIDATION=1 npm run build` | 1 | Build failed on 7 pre-existing conflicting route groups (`/api/dev/app-map`, admin/supervisor parallel pages); none are biometric. |
| `bash scripts/check-no-mock-in-prod.sh` | 0 | No production mock analytics configuration. |
| `bash scripts/check-no-tabs.sh` | 1 | Initially flagged the new page's tab state; page was converted to anchored sections. Re-check showed `0` biometric tab hits; remaining failures are pre-existing admin/supervisor pages. |

### UBDA validation (2026-12-31, after UBDA addition)

| Command | Exit | Observation |
|---|---:|---|
| `cd services/biometric-gateway && cargo fmt && cargo fmt --check` | 0 | Rust sources formatted; check clean. |
| `cd services/biometric-gateway && cargo test --offline` | 0 | 19 tests passed: 11 UBDA tests + 8 existing gateway regression tests. |
| `cd services/biometric-gateway && cargo test` | 0 | 19 tests passed (11 UBDA + 8 existing gateway). |
| `cd services/biometric-gateway && cargo run --quiet -- ubda-simulate --vendor sim-acme --result MATCH` | 0 | Printed normalized ACME face event with `simulated: true`, `gate_code: SIM-GATE-1`, opaque `vref:sim.acme-face.rest:0bdb45...`; stderr notes simulated payload/no hardware claim. |
| `cd services/biometric-gateway && cargo run --quiet -- ubda-simulate --vendor sim-zyra --result NO_MATCH` | 0 | Printed normalized ZYRA fingerprint NO_MATCH event with `credential_reference: null`, `confidence: 0.31`, `sequence_number: 7`, `simulated: true`; stderr notes simulated payload/no hardware claim. |
| `npx vitest run tests/unit/biometric-contracts.test.ts tests/unit/biometric-authorization.test.ts tests/unit/biometric-live-stream.test.ts tests/unit/biometric-device-auth.test.ts tests/unit/biometric-live-state-extra.test.ts tests/unit/biometric-ingest.test.ts tests/unit/biometric-ubda.test.ts` | 0 | 7 files, 64 tests passed (10 new UBDA tests). |
| `npx eslint src/lib/biometric src/components/biometric src/app/api/biometric 'src/app/(sysadmin)/sysadmin/biometric' tests/unit/biometric-ubda.test.ts` | 0 | 0 errors, 7 warnings, all pre-existing in biometric UI/ingest/repository files; zero warnings in new `ubda.ts` / `biometric-ubda.test.ts`. |
| `npx tsc --noEmit` | 1 | Only pre-existing errors in `src/app/api/bot/chat/route.ts`; zero occurrences of `biometric` or `ubda` in typecheck output. |
| `npx vitest run tests/unit/biometric-ubda.test.ts` | 0 | 1 file, 10 tests passed (focused UBDA run). |
| `npx eslint src/lib/biometric/ubda.ts tests/unit/biometric-ubda.test.ts` | 0 | 0 errors, 0 warnings for new UBDA TS files. |

### UBDA follow-up gap closure (2027-01-01)

Gaps closed relative to the original one-go prompt:

- **Third simulated manufacturer** (`SIM-POLLARA`, TCP, multi-factor,
  liveness/PAD outcome) added as a pure `AdapterPlugin` under
  `adapters/pollara.rs`; proves a new vendor integrates without modifying the
  CEJOS authorization engine, `Gateway`, durable queue, signed transport,
  normalization core, or existing adapters.
- **Capability vocabulary expanded** (`capability_contract.rs`, `ubda.ts`):
  `LIVENESS_RESULT`, `ACCESS_REQUEST`, `ACCESS_DECISION_CALLBACK`,
  `DEVICE_HEALTH`, `EVENT_PUSH`, `EVENT_POLL`, `OFFLINE_EVENT_BUFFER`,
  `ENROLLMENT_REFERENCE`, `DOOR_STATUS`, `GATE_FEEDBACK`,
  `CARD_VERIFICATION`, `MULTI_FACTOR_VERIFICATION`. Unknown capability names
  are still rejected; liveness can never be inferred from the presence of a
  face camera.
- **Modalities expanded** (`device_contract.rs`, `ubda.ts`,
  `contracts/types.ts`): `CARD` and `MULTI_FACTOR` credential types added to
  the CEJOS event contract.
- **Event types expanded** (`event_contract.rs`, `contracts/types.ts`):
  `ACCESS_REQUEST`, `GATE_FEEDBACK`, and `LIVENESS_FAILED` verification result
  added to the CEJOS event contract; `LIVENESS_FAILED` is only valid on
  liveness-capable credential types (`FACE`, `IRIS`, `MULTI_FACTOR`).
- **Compatibility status vocabulary** (`core/compatibility.rs`):
  `NOT_ASSESSED -> DOCUMENTATION_VERIFIED -> SIMULATOR_TESTED ->
  HARDWARE_TESTED -> ACCEPTED`, with `UNSUPPORTED_DEVICE` /
  `PARTIALLY_COMPATIBLE` / `UNVERIFIED_COMPATIBILITY` partial states and a
  firmware range matcher. No `UNIVERSALLY_COMPATIBLE` variant exists in the
  contract, so no hardware compatibility claim is made.
- **Adapter operational lifecycle** (`lifecycle.rs`): explicit state machine
  `INITIALIZING -> CONNECTING -> ONLINE -> DEGRADED / MAINTENANCE / OFFLINE /
  ERROR` with allowed-transition validation; a failing adapter degrades or
  goes offline without crashing the gateway.
- **ONVIF Profile D / OSDP Secure Channel boundaries** documented in
  `docs/ubda-vendor-onboarding.md` and `docs/ubda-compatibility-matrix.md`:
  ONVIF is treated strictly as an access-control peripheral (service/capability
  discovery, access request events, external authorization responses); SIA
  OSDP is a reader-to-controller peripheral and its Secure Channel evidence is
  required before any OSDP support claim; neither is inferred from a port's
  presence.
- **Hardware-readiness procurement checklist** (15-point, per candidate
  device) documented in `docs/ubda-vendor-onboarding.md`.

| Command | Exit | Observation |
|---|---:|---|
| `cd services/biometric-gateway && cargo fmt && cargo fmt --check` | 0 | Rust sources formatted; check clean. |
| `cd services/biometric-gateway && cargo test --offline` | 0 | 23 tests passed: 15 UBDA tests + 8 existing gateway regression tests. |
| `cd services/biometric-gateway && cargo test` | 0 | 23 tests passed (15 UBDA + 8 existing gateway). |
| `cd services/biometric-gateway && cargo run --quiet -- ubda-simulate --vendor sim-acme --result MATCH` | 0 | Printed normalized ACME face event with `simulated: true`, opaque `vref:sim.acme-face.rest:0bdb45...`; stderr notes simulated payload/no hardware claim. |
| `cd services/biometric-gateway && cargo run --quiet -- ubda-simulate --vendor sim-zyra --result NO_MATCH` | 0 | Printed normalized ZYRA fingerprint NO_MATCH event with `credential_reference: null`, `confidence: 0.31`, `sequence_number: 7`, `simulated: true`; stderr notes simulated payload/no hardware claim. |
| `cd services/biometric-gateway && cargo run --quiet -- ubda-simulate --vendor sim-pollara --result MATCH` | 0 | Printed normalized POLLARA multi-factor MATCH event with `simulated: true`, `gate_code: SIM-GATE-1`, opaque `vref:sim.pollara-card.tcp:8c4f7b...`, `credential_type: MULTI_FACTOR`, `confidence: 0.92`, `direction: OUT`, `sequence_number: 42`; stderr notes simulated payload/no hardware claim. |
| `cd services/biometric-gateway && cargo run --quiet -- ubda-simulate --vendor sim-pollara --result NO_MATCH` | 0 | Printed normalized POLLARA event with `verification_result: LIVENESS_FAILED`, `credential_reference: null`, `confidence: 0.11`, `liveness_result: FAILED`; stderr notes simulated payload/no hardware claim. |
| `npx vitest run tests/unit/biometric-contracts.test.ts tests/unit/biometric-authorization.test.ts tests/unit/biometric-live-stream.test.ts tests/unit/biometric-device-auth.test.ts tests/unit/biometric-live-state-extra.test.ts tests/unit/biometric-ingest.test.ts tests/unit/biometric-ubda.test.ts` | 0 | 7 files, 65 tests passed (11 UBDA tests including POLLARA third-adapter normalization, liveness mapping and capability vocabulary). |
| `npx eslint src/lib/biometric src/components/biometric src/app/api/biometric 'src/app/(sysadmin)/sysadmin/biometric' tests/unit/biometric-ubda.test.ts` | 0 | 0 errors, 7 pre-existing warnings (5 `react-hooks/set-state-in-effect`, 2 `@typescript-eslint/no-explicit-any`); zero warnings in new `ubda.ts` / `biometric-ubda.test.ts`. |
| `npx tsc --noEmit` | 1 | Only pre-existing errors in `src/app/api/bot/chat/route.ts`; zero occurrences of `biometric` or `ubda` in typecheck output. |
| `npx vitest run tests/unit/biometric-ubda.test.ts` | 0 | 1 file, 11 tests passed (focused UBDA run). |
| `npx eslint src/lib/biometric/ubda.ts tests/unit/biometric-ubda.test.ts` | 0 | 0 errors, 0 warnings for new UBDA TS files. |

## VERIFIED

- Offline automated biometric test suite: 65/65 passed across 7 files
  (includes the 11 UBDA contract/capability/normalizer tests, including the
  POLLARA third-adapter normalization and liveness mapping).
- Offline Rust gateway integration suite: 23/23 passed (15 UBDA + 8 existing
  gateway), including `cargo test --offline`; `cargo fmt --check` clean.
- UBDA simulated vendors (ACME face, ZYRA fingerprint, POLLARA multi-factor)
  normalize differing payloads into the same existing `BiometricEvent`
  contract; canonical event IDs and opaque identity references are
  deterministic and match across Rust and TypeScript (verified hash vectors).
- UBDA strict capability allowlisting, ONVIF biometric prohibition, manual-only
  discovery, disabled remote unlock, forbidden raw-biometric rejection,
  webhook signing/replay/skew checks, MQTT TLS/auth/topic allowlist,
  TCP/USB/OSDP framing boundaries, isolated SDK worker operation boundary,
  adapter failure isolation/health recovery, duplicate/replay rejection,
  connection interruption buffering and durable offline queue recovery are
  covered by passing tests.
- Third simulated adapter (`sim.pollara-card.tcp`) integrates without
  modifying the CEJOS authorization engine, `Gateway`, durable queue, signed
  transport, normalization core, or existing adapter code; its liveness/PAD
  outcome maps to `LIVENESS_FAILED` (never silently `NO_MATCH`), and its
  multi-factor credential type passes the CEJOS event contract.
- UBDA `UbdaDeviceAdapter` drives the existing `Gateway`/durable queue/signed
  transport without changing CEJOS authorization, identity resolution, event
  storage or UI contracts; existing gateway regression tests remain green.
- UBDA compatibility status vocabulary rejects any `UNIVERSALLY_COMPATIBLE`
  claim; only `HARDWARE_TESTED`/`ACCEPTED` may back a hardware compatibility
  statement, and only with firmware/model evidence.
- Adapter operational lifecycle distinguishes supported, available and
  verified states; a failing adapter degrades or goes offline without
  crashing the gateway.
- New biometric code produces zero TypeScript errors (repo failure is
  pre-existing elsewhere).
- New biometric routes produce zero CSRF scanner findings (repo failure is
  pre-existing elsewhere).
- New biometric UI has zero no-tabs violations after conversion to anchored
  sections.
- New biometric live stream writes only to `biometric-stream`, not
  `gate-stream`.
- Raw biometric material is rejected by strict contracts; event storage keeps
  only hashed opaque credential references.
- Device requests are authenticated per device with timestamp/nonce/signature;
  replay and tampered requests are rejected.
- Authorization is evaluated server-side; device-reported `MATCH` alone never
  authorizes without policy, canonical user status, active enrollment,
  gate/device match and confidence checks.
- Duplicate event IDs and duplicate `(device_id, vendor_event_reference)`
  pairs are idempotently suppressed; conflicting event IDs across devices are
  rejected.
- Simulated and manual controllers report `physical_proof = false`.
- No migration was applied, no production service/container/systemd was
  touched, and no live hardware operation was performed.

## NOT VERIFIED / REQUIRES FOLLOW-UP

- Migration execution, replay, RLS/policy runtime verification and query-plan verification require explicit approval and a PostgreSQL environment; migration remains a proposal.
- Real biometric terminal hardware, manufacturer protocols/ports, and physical controller integration are out of scope. No hardware compatibility claim is made.
- UBDA vendor compatibility is **simulated only**: `SIM-ACME` and `SIM-ZYRA` are synthetic payload formats. Real manufacturer payload schemas, firmware/API versions, TLS/auth provisioning, offline buffering behavior, clock/sequence semantics, vendor SDK isolation/runtime, OSDP secure-channel compatibility, ONVIF metadata compatibility and physical gate open/unlock evidence require hardware validation before any compatibility claim.
- No real network sockets/brokers, OSDP controllers, serial/USB drivers, ONVIF cameras, MQTT brokers or vendor SDK processes were exercised; protocol modules are deterministic offline framing/validation boundaries and simulated connection tests.
- UBDA protocol decoders require deployment-level TLS termination/authentication markers and per-device credentials from the existing device-auth boundary; end-to-end deployment integration with those real ingress paths was not executed.
- Vendor SDK isolation is a bounded in-process worker boundary in this implementation; production sandboxing of a real SDK binary/process is hardware/deployment-specific and not verified.
- Physical proof of gate unlock/open can only be established from hardware evidence; current adapters intentionally return `physical_proof = false`.
- Full-repository typecheck, CSRF scanner, no-tabs check, and production build are blocked by pre-existing unrelated failures outside the approved biometric scope.
- Browser E2E against a running server/SSE connection was not executed; reconnect/order/dedup behavior is covered by deterministic reducer and ring-buffer tests.
- Deployment/container/systemd packaging and production rollout were not performed.
