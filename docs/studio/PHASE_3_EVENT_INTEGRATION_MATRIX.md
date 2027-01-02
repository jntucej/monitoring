# CEJ Studio — Phase 3 Event Integration Matrix

Maps every canonical Studio event type to its **real** publisher(s), the
consumers that subscribe, the transport, and whether the type is live or
dormant. No event type is fabricated; dormant types are labelled honestly.

## Event contract

- **Schema:** `src/lib/studio/events.ts` (`STUDIO_EVENT_SCHEMA_VERSION = 1`).
- **Transport:** SSE `/api/sysadmin/studio-events` (ring buffer + 5s poll of
  `public.studio_events`), consumed client-side by `useStudioEvents`.
- **Persistence:** `public.studio_events` (dedup on `dedup_key`), monotonic
  `id` watermark added by migration `20290118000000`.
- **Publisher helper:** `persistStudioEvent` + `recordStudioSseEvent`
  (`src/lib/studio/studioEvents.ts`).
- **Semantics:** an event is a *notification* that a read model may be stale.
  It is **not** an authorization to execute anything. Consumers re-fetch through
  the auth-gated `studioClient`.

## Matrix

| Event type | Status | Publisher(s) | Trigger | Consumer(s) | Dedup key |
|---|---|---|---|---|---|
| `brainstorm.board.updated` | **Live** | brainstorm save route | board PUT succeeds | ControlStudio (via reload), ActivityTimeline | `event.id` (UUID) |
| `mission.created` | **Live** | `/api/sysadmin/autopilot` `create-mission` | mission created by AUTOPILOT control plane | ActivityTimeline, (ControlStudio reload on health) | `mission-created:<missionId>` |
| `knowledge.gap.recorded` | **Live** | group-chat `clusterAbstention` | abstention cluster reaches ≥3 (gap card) | ActivityTimeline, knowledge-graph refresh | `gap:<clusterId>:<count>` |
| `knowledge.gap.recorded` | **Live** | dev harness `trigger_knowledge_gap` | harness injects 3 clustered abstentions | ActivityTimeline | `gap:<clusterId>:3` |
| `knowledge.gap.recorded` | **Live** | outbox relay (`KNOWLEDGE_GAP_CARD`, `KB_CONFIRMED`) | relay marks an outbox row SENT | ActivityTimeline | `outbox:<rowId>` |
| `agent.manifest.updated` | **Dormant** | — (no real write source; `agent_manifests` is seeded / read-only here) | — | ControlStudio (subscriber present, no emitter) | — |
| `policy.verification.failed` | **Dormant** | — (`policy_verification_runs` is written by external CI, not this app) | — | ControlStudio (subscriber present, no emitter) | — |
| `system.health.changed` | **Dormant** | — (health is *derived* in the Reliability Center, not emitted by a mutation) | — | ControlStudio, ReliabilityWorkspace (subscribers present, no emitter) | — |

## Publisher wiring (files)

| Publisher | File | Mechanism |
|---|---|---|
| Outbox → studio mapping (pure) | `src/lib/studio/studioEventPublishers.ts` | `studioEventFromOutbox(eventType, payload, outboxId)` |
| Outbox relay emission | `src/workers/outbox-relay.ts` | `emitStudioEventForRow` after row marked SENT (fire-and-forget) |
| Group-chat abstention | `src/app/api/chat/groups/[groupId]/messages/route.ts` | `clusterAbstention` emits at gap-card threshold |
| Dev harness | `src/app/api/harness/route.ts` | `trigger_knowledge_gap` case |
| Mission creation | `src/app/api/sysadmin/autopilot/route.ts` | `create-mission` case |
| Brainstorm save | `src/app/api/sysadmin/brainstorm/route.ts` | pre-existing (Phase 2) |

## Consumer wiring (files)

| Consumer | File | Subscribed types |
|---|---|---|
| ControlStudio | `src/components/sysadmin/control-studio/ControlStudio.tsx` | `policy.verification.failed`, `agent.manifest.updated`, `system.health.changed` |
| ActivityTimeline | `src/components/cejos/studio/ActivityTimeline.tsx` | `brainstorm.board.updated`, `mission.created`, `knowledge.gap.recorded` |
| ReliabilityWorkspace | `src/components/cejos/studio/ReliabilityWorkspace.tsx` | `system.health.changed` |

## Idempotency & ordering

- **Server:** `studio_events.dedup_key` is UNIQUE; `persistStudioEvent` uses
  `ON CONFLICT (dedup_key) DO NOTHING`, so a re-published event is recorded once.
- **Client:** `EventDedup` (`src/lib/studio/events.ts`) drops a duplicate event
  id or an out-of-order (lower SSE sequence) event, so a reconnect replay is a
  no-op.
- **Watermark:** the SSE poll keys on the monotonic `id` (migration
  `20290118000000`); a client resumes with `Last-Event-ID` and the ring buffer
  replays the gap.

## Dormant-type policy

`agent.manifest.updated`, `policy.verification.failed`, and
`system.health.changed` have **no real write source** in this codebase. They are
exposed in `DORMANT_STUDIO_EVENT_TYPES` (`studioEventPublishers.ts`) and labelled
dormant in the UI rather than emitting fabricated events. Subscribers remain
wired so the types light up automatically if a real publisher is added later.

## Test coverage

- `tests/unit/studio-event-publishers.test.ts` (11/11) — outbox mapping,
  entityId fallback, dedup key, dormant labels.
- `tests/unit/studio-events.test.ts` (6/6) — EventDedup idempotency, type
  contract, schema version.
- `tests/unit/studio-events-route.test.ts` (2/2) — poll keys on monotonic `id`,
  role gate.
