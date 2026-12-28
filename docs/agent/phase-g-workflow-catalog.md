# CEJOS — Phase G Workflow Catalog (G5)

See `phase-g-verification.md` §G5. The catalog
(`task-orchestrator.ts :: buildDefaultWorkflowCatalog`) bundles common
READ-only university workflows into narrow composite operations:
`attendance.class_summary`, `timetable.user_schedule`,
`students.authorized_class_overview`. Each matches by deterministic intent
(no LLM), runs its reads through the gateway (parallel within a batch),
aggregates server-side, and returns a compact DTO. Reads only; writes stay on
the draft/approval path. Extend by adding a `Workflow` entry — no new
infrastructure.
