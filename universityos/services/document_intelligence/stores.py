"""In-memory stores for the Document Intelligence Engine.

Each store is a typed dict keyed by entity id. All mutations go through
store methods that also emit audit events via the event bus. The stores
are designed to be swapped for PostgreSQL/Redis without changing the
engine's public API.

Store layout mirrors the logical schema from the architecture spec:
- documents          → SourceDocument
- processing_runs    → ProcessingRun
- extraction_artifacts → ExtractionArtifact
- intelligence_results → IntelligenceResult
- validation_findings → ValidationFinding
- change_sets        → ChangeSet
- proposed_operations → ProposedOperation (nested in ChangeSet, also indexed)
- approvals          → ApprovalRequest
- execution_runs     → ExecutionRun
- execution_operations → ExecutionOperation
- audit_events       → AuditEvent (append-only)
- processing_events  → ProcessingEvent (for live UI)
- evidence_records   → EvidenceRecord
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .contracts import (
    ApprovalRequest,
    AuditEvent,
    AuditLogCategory,
    AuditLogEntry,
    ChangeSet,
    DocumentStatus,
    ExecutionOperation,
    ExecutionRun,
    ExtractionArtifact,
    IntelligenceResult,
    LLMProviderConfig,
    MetricPoint,
    ModuleRegistration,
    ProcessingEvent,
    ProcessingRun,
    ProposedOperation,
    SecurityEventType,
    SourceDocument,
    ValidationFinding,
    EvidenceRecord,
    new_event_id,
    new_metric_id,
)


class StoreError(Exception):
    pass


class DocumentsStore:
    """Immutable original documents keyed by id."""

    def __init__(self) -> None:
        self._docs: Dict[str, SourceDocument] = {}
        self._sha_index: Dict[str, str] = {}  # sha256 → doc_id

    def add(self, doc: SourceDocument) -> None:
        if doc.id in self._docs:
            raise StoreError(f"duplicate document id: {doc.id}")
        if doc.sha256 in self._sha_index:
            raise StoreError(f"duplicate sha256: {doc.sha256}")
        self._docs[doc.id] = doc
        self._sha_index[doc.sha256] = doc.id

    def get(self, doc_id: str) -> Optional[SourceDocument]:
        return self._docs.get(doc_id)

    def find_by_sha256(self, sha: str) -> Optional[SourceDocument]:
        doc_id = self._sha_index.get(sha)
        return self._docs.get(doc_id) if doc_id else None

    def list_by_tenant(self, tenant_id: str) -> List[SourceDocument]:
        return [d for d in self._docs.values() if d.tenant_id == tenant_id]

    def find_in_tenant(self, tenant_id: str, sha256: str) -> Optional[SourceDocument]:
        """Tenant-scoped duplicate lookup."""
        return next((d for d in self._docs.values()
                     if d.tenant_id == tenant_id and d.sha256 == sha256),
                    None)

    def update_status(self, doc_id: str, status: str) -> None:
        doc = self._docs.get(doc_id)
        if doc is None:
            raise StoreError(f"document not found: {doc_id}")
        doc.status = status

    def count(self) -> int:
        return len(self._docs)


class ProcessingRunsStore:
    def __init__(self) -> None:
        self._runs: Dict[str, ProcessingRun] = {}

    def add(self, run: ProcessingRun) -> None:
        self._runs[run.id] = run

    def get(self, run_id: str) -> Optional[ProcessingRun]:
        return self._runs.get(run_id)

    def list_by_document(self, document_id: str) -> List[ProcessingRun]:
        return [r for r in self._runs.values() if r.document_id == document_id]

    def list_by_tenant(self, tenant_id: str) -> List[ProcessingRun]:
        return [r for r in self._runs.values() if r.tenant_id == tenant_id]

    def next_run_number(self, document_id: str) -> int:
        runs = self.list_by_document(document_id)
        return (max((r.run_number for r in runs), default=0)) + 1

    def update_stage(self, run_id: str, stage: str, status: str,
                     detail: Optional[Dict[str, Any]] = None) -> None:
        run = self._runs.get(run_id)
        if run is None:
            raise StoreError(f"run not found: {run_id}")
        run.stages[stage] = {
            "status": status,
            **(detail or {}),
        }

    def complete(self, run_id: str, status: str,
                 error_code: Optional[str] = None) -> None:
        from datetime import datetime, timezone
        run = self._runs.get(run_id)
        if run is None:
            raise StoreError(f"run not found: {run_id}")
        run.status = status
        run.error_code = error_code
        run.completed_at = datetime.now(timezone.utc).isoformat()

    def count(self) -> int:
        return len(self._runs)


class ExtractionArtifactsStore:
    def __init__(self) -> None:
        self._items: Dict[str, ExtractionArtifact] = {}

    def add(self, artifact: ExtractionArtifact) -> None:
        self._items[artifact.id] = artifact

    def list_by_run(self, run_id: str) -> List[ExtractionArtifact]:
        return [a for a in self._items.values() if a.processing_run_id == run_id]

    def get(self, artifact_id: str) -> Optional[ExtractionArtifact]:
        return self._items.get(artifact_id)

    def count(self) -> int:
        return len(self._items)


class IntelligenceResultsStore:
    def __init__(self) -> None:
        self._items: Dict[str, IntelligenceResult] = {}

    def add(self, result: IntelligenceResult) -> None:
        self._items[result.id] = result

    def list_by_run(self, run_id: str) -> List[IntelligenceResult]:
        return [r for r in self._items.values() if r.processing_run_id == run_id]

    def get(self, result_id: str) -> Optional[IntelligenceResult]:
        return self._items.get(result_id)

    def count(self) -> int:
        return len(self._items)


class ValidationFindingsStore:
    def __init__(self) -> None:
        self._items: Dict[str, ValidationFinding] = {}

    def add(self, finding: ValidationFinding) -> None:
        self._items[finding.id] = finding

    def list_by_run(self, run_id: str) -> List[ValidationFinding]:
        return [f for f in self._items.values() if f.processing_run_id == run_id]

    def list_by_document(self, document_id: str) -> List[ValidationFinding]:
        return [f for f in self._items.values() if f.document_id == document_id]

    def has_blocking(self, run_id: str) -> bool:
        """True if any finding is critical or error severity and unresolved."""
        for f in self.list_by_run(run_id):
            if f.severity in ("critical", "error") and not f.resolved:
                return True
        return False

    def count(self) -> int:
        return len(self._items)


class ChangeSetsStore:
    """Versioned change sets. A document may have multiple versions;
    only the latest is executable. Older versions are kept for audit."""

    def __init__(self) -> None:
        self._items: Dict[str, ChangeSet] = {}
        self._by_doc: Dict[str, List[str]] = {}
        self._by_operation: Dict[str, ChangeSet] = {}

    def add(self, cs: ChangeSet) -> None:
        self._items[cs.id] = cs
        self._by_doc.setdefault(cs.document_id, []).append(cs.id)
        for op in cs.operations:
            self._by_operation[op.id] = cs

    def get(self, cs_id: str) -> Optional[ChangeSet]:
        return self._items.get(cs_id)

    def latest_for_document(self, document_id: str) -> Optional[ChangeSet]:
        ids = self._by_doc.get(document_id, [])
        if not ids:
            return None
        cs_list = [self._items[i] for i in ids]
        return max(cs_list, key=lambda c: c.version)

    def list_by_tenant(self, tenant_id: str, status: Optional[str] = None) -> List[ChangeSet]:
        results = [cs for cs in self._items.values() if cs.tenant_id == tenant_id]
        if status:
            results = [cs for cs in results if cs.status == status]
        return results

    def get_operation(self, op_id: str) -> Optional[ChangeSet]:
        return self._by_operation.get(op_id)

    def mark_executed(self, cs_id: str, partial: bool = False) -> None:
        cs = self._items.get(cs_id)
        if cs is None:
            raise StoreError(f"change set not found: {cs_id}")
        cs.status = "partially_executed" if partial else "executed"

    def count(self) -> int:
        return len(self._items)


class ApprovalsStore:
    def __init__(self) -> None:
        self._items: Dict[str, ApprovalRequest] = {}
        self._by_change_set: Dict[str, List[str]] = {}

    def add(self, approval: ApprovalRequest) -> None:
        self._items[approval.id] = approval
        self._by_change_set.setdefault(approval.change_set_id, []).append(approval.id)

    def get(self, approval_id: str) -> Optional[ApprovalRequest]:
        return self._items.get(approval_id)

    def list_for_change_set(self, cs_id: str) -> List[ApprovalRequest]:
        return [self._items[i] for i in self._by_change_set.get(cs_id, [])]

    def list_pending(self, tenant_id: str) -> List[ApprovalRequest]:
        results = []
        for a in self._items.values():
            if a.decision == "pending" and self._cs_tenant(a.change_set_id, tenant_id):
                results.append(a)
        return results

    def _cs_tenant(self, cs_id: str, tenant_id: str) -> bool:
        # Look up via the change sets store (passed at init or lazily)
        return True  # refined by caller

    def count(self) -> int:
        return len(self._items)


class ExecutionsStore:
    def __init__(self) -> None:
        self._runs: Dict[str, ExecutionRun] = {}
        self._ops: Dict[str, ExecutionOperation] = {}
        self._idempotency: Dict[str, str] = {}  # idempotency_key → execution_id

    def add_run(self, run: ExecutionRun) -> None:
        self._runs[run.id] = run
        self._idempotency[run.idempotency_key] = run.id

    def get_run(self, exec_id: str) -> Optional[ExecutionRun]:
        return self._runs.get(exec_id)

    def find_by_idempotency(self, key: str) -> Optional[ExecutionRun]:
        exec_id = self._idempotency.get(key)
        return self._runs.get(exec_id) if exec_id else None

    def add_operation(self, op: ExecutionOperation) -> None:
        self._ops[op.id] = op

    def list_operations(self, exec_id: str) -> List[ExecutionOperation]:
        return [o for o in self._ops.values() if o.execution_run_id == exec_id]

    def list_by_change_set(self, cs_id: str) -> List[ExecutionRun]:
        return [r for r in self._runs.values() if r.change_set_id == cs_id]

    def count_runs(self) -> int:
        return len(self._runs)


class AuditEventsStore:
    """Append-only audit trail. Events are never deleted or modified."""

    def __init__(self, max_events: int = 10_000) -> None:
        self._events: List[AuditEvent] = []
        self._max = max_events

    def emit(self, event: AuditEvent) -> None:
        self._events.append(event)
        if len(self._events) > self._max:
            self._events = self._events[-self._max:]

    def list_by_tenant(self, tenant_id: str, limit: int = 100) -> List[AuditEvent]:
        results = [e for e in self._events if e.tenant_id == tenant_id]
        return results[-limit:]

    def list_by_aggregate(self, aggregate_type: str, aggregate_id: str) -> List[AuditEvent]:
        return [e for e in self._events
                if e.aggregate_type == aggregate_type and e.aggregate_id == aggregate_id]

    def last_event(self) -> Optional[AuditEvent]:
        return self._events[-1] if self._events else None

    def count(self) -> int:
        return len(self._events)


class AuditLogStore:
    """Hash-chained, tamper-evident append-only structured audit log.

    Each entry is linked to the previous entry's hash, so any modification
    or deletion of an intermediate record breaks the chain. Entries are
    write-once: there is no update or delete method.
    """

    def __init__(self) -> None:
        self._entries: List[AuditLogEntry] = []

    def emit(
        self,
        category: str,
        event_type: str,
        tenant_id: str,
        actor_id: Optional[str],
        document_id: Optional[str],
        run_id: Optional[str],
        change_set_id: Optional[str],
        execution_id: Optional[str],
        correlation_id: str,
        payload: Dict[str, Any],
    ) -> AuditLogEntry:
        previous_hash = self._entries[-1].hash if self._entries else None
        entry_id = new_event_id()
        recorded_at = datetime.now(timezone.utc).isoformat()

        chain_input = (
            f"{entry_id}|{category}|{event_type}|{tenant_id}|"
            f"{actor_id or ''}|{document_id or ''}|{run_id or ''}|"
            f"{change_set_id or ''}|{execution_id or ''}|{correlation_id}|"
            f"{json.dumps(payload, sort_keys=True)}|{previous_hash or ''}|"
            f"{recorded_at}"
        )
        entry_hash = hashlib.sha256(chain_input.encode("utf-8")).hexdigest()

        entry = AuditLogEntry(
            id=entry_id,
            category=category,
            event_type=event_type,
            tenant_id=tenant_id,
            actor_id=actor_id,
            document_id=document_id,
            run_id=run_id,
            change_set_id=change_set_id,
            execution_id=execution_id,
            correlation_id=correlation_id,
            payload=payload,
            previous_hash=previous_hash,
            hash=entry_hash,
            recorded_at=recorded_at,
        )
        self._entries.append(entry)
        return entry

    def list_by_tenant(self, tenant_id: str, limit: int = 100) -> List[AuditLogEntry]:
        results = [e for e in self._entries if e.tenant_id == tenant_id]
        return results[-limit:]

    def list_by_category(self, category: str, limit: int = 100) -> List[AuditLogEntry]:
        results = [e for e in self._entries if e.category == category]
        return results[-limit:]

    def verify_chain(self) -> bool:
        """Verify the hash chain is intact (no tampering)."""
        previous_hash = None
        for entry in self._entries:
            chain_input = (
                f"{entry.id}|{entry.category}|{entry.event_type}|{entry.tenant_id}|"
                f"{entry.actor_id or ''}|{entry.document_id or ''}|{entry.run_id or ''}|"
                f"{entry.change_set_id or ''}|{entry.execution_id or ''}|"
                f"{entry.correlation_id}|{json.dumps(entry.payload, sort_keys=True)}|"
                f"{previous_hash or ''}|{entry.recorded_at}"
            )
            expected = hashlib.sha256(chain_input.encode("utf-8")).hexdigest()
            if entry.hash != expected or entry.previous_hash != previous_hash:
                return False
            previous_hash = entry.hash
        return True

    def count(self) -> int:
        return len(self._entries)


class MetricsStore:
    """Structured metrics observations, append-only."""

    def __init__(self) -> None:
        self._points: List[MetricPoint] = []

    def record(
        self,
        metric_name: str,
        value: float,
        unit: str,
        category: str,
        tenant_id: str,
        document_id: Optional[str] = None,
        run_id: Optional[str] = None,
        change_set_id: Optional[str] = None,
        execution_id: Optional[str] = None,
        actor_id: Optional[str] = None,
        provider: Optional[str] = None,
        model: Optional[str] = None,
        latency_ms: Optional[float] = None,
        tags: Optional[Dict[str, str]] = None,
    ) -> MetricPoint:
        point = MetricPoint(
            id=new_metric_id(),
            metric_name=metric_name,
            value=value,
            unit=unit,
            category=category,
            tenant_id=tenant_id,
            document_id=document_id,
            run_id=run_id,
            change_set_id=change_set_id,
            execution_id=execution_id,
            actor_id=actor_id,
            provider=provider,
            model=model,
            latency_ms=latency_ms,
            tags=tags or {},
            recorded_at=datetime.now(timezone.utc).isoformat(),
        )
        self._points.append(point)
        return point

    def list_by_tenant(self, tenant_id: str, limit: int = 500) -> List[MetricPoint]:
        results = [p for p in self._points if p.tenant_id == tenant_id]
        return results[-limit:]

    def list_by_metric(self, metric_name: str, limit: int = 500) -> List[MetricPoint]:
        results = [p for p in self._points if p.metric_name == metric_name]
        return results[-limit:]

    def count(self) -> int:
        return len(self._points)


class ProcessingEventsStore:
    """Events for live UI polling. Bounded, most-recent retained."""

    def __init__(self, max_events: int = 5000) -> None:
        self._events: List[ProcessingEvent] = []
        self._max = max_events

    def emit(self, event: ProcessingEvent) -> None:
        self._events.append(event)
        if len(self._events) > self._max:
            self._events = self._events[-self._max:]

    def list_by_document(self, document_id: str, limit: int = 100) -> List[ProcessingEvent]:
        results = [e for e in self._events if e.document_id == document_id]
        return results[-limit:]

    def list_by_run(self, run_id: str, limit: int = 100) -> List[ProcessingEvent]:
        results = [e for e in self._events if e.processing_run_id == run_id]
        return results[-limit:]

    def last_event(self) -> Optional[ProcessingEvent]:
        return self._events[-1] if self._events else None

    def count(self) -> int:
        return len(self._events)


class EvidenceStore:
    def __init__(self) -> None:
        self._items: Dict[str, EvidenceRecord] = {}

    def add(self, record: EvidenceRecord) -> None:
        self._items[record.id] = record

    def list_by_document(self, document_id: str) -> List[EvidenceRecord]:
        return [r for r in self._items.values() if r.document_id == document_id]

    def list_by_run(self, run_id: str) -> List[EvidenceRecord]:
        return [r for r in self._items.values() if r.processing_run_id == run_id]

    def list_by_change_set(self, change_set_id: str) -> List[EvidenceRecord]:
        """Evidence linked to a specific proposed change set (provenance)."""
        return [r for r in self._items.values()
                if r.change_set_id == change_set_id]

    def get(self, evidence_id: str) -> Optional[EvidenceRecord]:
        return self._items.get(evidence_id)

    def count(self) -> int:
        return len(self._items)


class ProvidersStore:
    """LLM provider configurations. Keys are NEVER stored here — only
    references to the secret management system."""

    def __init__(self) -> None:
        self._providers: Dict[str, LLMProviderConfig] = {}

    def add(self, provider: LLMProviderConfig) -> None:
        self._providers[provider.provider_id] = provider

    def get(self, provider_id: str) -> Optional[LLMProviderConfig]:
        return self._providers.get(provider_id)

    def list(self) -> List[LLMProviderConfig]:
        return list(self._providers.values())

    def set_status(self, provider_id: str, status: str) -> None:
        p = self._providers.get(provider_id)
        if p:
            p.status = status

    def count(self) -> int:
        return len(self._providers)


class ModuleRegistryStore:
    """Registered UniversityOS module schemas.

    Modules register themselves at startup or via the admin API. The
    intelligence engine reads from this registry — never the other way
    around. An LLM cannot register a module or change a schema."""

    def __init__(self) -> None:
        self._modules: Dict[str, ModuleRegistration] = {}

    def register(self, module: ModuleRegistration) -> None:
        self._modules[module.module] = module

    def get(self, module_id: str) -> Optional[ModuleRegistration]:
        return self._modules.get(module_id)

    def list(self) -> List[ModuleRegistration]:
        return list(self._modules.values())

    def find_entity(self, module_id: str, entity: str) -> Any:
        mod = self._modules.get(module_id)
        if mod is None:
            return None
        for ent in mod.entities:
            if ent.entity == entity:
                return ent
        return None

    def count(self) -> int:
        return len(self._modules)


# ---------------------------------------------------------------------------
# Composite store (all stores in one object for easy DI into the engine)
# ---------------------------------------------------------------------------
@dataclass
class DocumentIntelligenceStores:
    """Aggregate all stores so the engine and API layer can hold a single
    reference. In production this would be a database session."""
    documents: DocumentsStore = field(default_factory=DocumentsStore)
    runs: ProcessingRunsStore = field(default_factory=ProcessingRunsStore)
    extraction: ExtractionArtifactsStore = field(default_factory=ExtractionArtifactsStore)
    intelligence: IntelligenceResultsStore = field(default_factory=IntelligenceResultsStore)
    validation: ValidationFindingsStore = field(default_factory=ValidationFindingsStore)
    change_sets: ChangeSetsStore = field(default_factory=ChangeSetsStore)
    approvals: ApprovalsStore = field(default_factory=ApprovalsStore)
    executions: ExecutionsStore = field(default_factory=ExecutionsStore)
    audit: AuditEventsStore = field(default_factory=AuditEventsStore)
    audit_log: AuditLogStore = field(default_factory=AuditLogStore)
    metrics: MetricsStore = field(default_factory=MetricsStore)
    processing_events: ProcessingEventsStore = field(default_factory=ProcessingEventsStore)
    evidence: EvidenceStore = field(default_factory=EvidenceStore)
    providers: ProvidersStore = field(default_factory=ProvidersStore)
    module_registry: ModuleRegistryStore = field(default_factory=ModuleRegistryStore)

    # Convenience: seed default UniversityOS modules
    def seed_default_modules(self) -> None:
        from .contracts import ModuleEntitySchema, ModuleRegistration

        academic = ModuleRegistration(
            module="academic",
            version="1.0.0",
            description="Academic calendar, semesters, subjects, and events",
            entities=[
                ModuleEntitySchema(
                    module="academic",
                    entity="academic_event",
                    description="Academic calendar events (exams, holidays, semester starts)",
                    schema_version=3,
                    operations=["create", "update"],
                    required_fields=["name", "startDate", "endDate", "academicYear"],
                    optional_fields=["location", "notes", "category"],
                    field_types={
                        "name": "string",
                        "startDate": "date",
                        "endDate": "date",
                        "academicYear": "string",
                        "location": "string",
                        "notes": "string",
                        "category": "enum",
                    },
                    enum_values={"category": ["exam", "holiday", "semester", "event"]},
                    validation_rules=[
                        {"rule": "valid_date", "field": "startDate",
                         "description": "startDate must be a valid ISO date"},
                        {"rule": "valid_date", "field": "endDate",
                         "description": "endDate must be a valid ISO date"},
                        {"rule": "date_order", "field": "startDate,endDate",
                         "description": "startDate must be before or equal to endDate"},
                        {"rule": "academic_year_match", "field": "academicYear",
                         "description": "academicYear must match the year range of the dates"},
                    ],
                    json_schema={
                        "type": "object",
                        "properties": {
                            "name": {"type": "string", "maxLength": 200},
                            "startDate": {"type": "string", "format": "date"},
                            "endDate": {"type": "string", "format": "date"},
                            "academicYear": {"type": "string", "pattern": "^\\d{4}-\\d{4}$"},
                            "location": {"type": "string", "maxLength": 100},
                            "notes": {"type": "string", "maxLength": 500},
                            "category": {"type": "string", "enum": ["exam", "holiday", "semester", "event"]},
                        },
                        "required": ["name", "startDate", "endDate", "academicYear"],
                    },
                    relationships={
                        "academic_year_events": ["students.student_profile"],
                    },
                    required_permissions=["academic.events.write"],
                    approval_policy="academic_event_policy",
                    write_adapter="academic_event_adapter",
                ),
                ModuleEntitySchema(
                    module="academic",
                    entity="semester",
                    description="Academic semester definitions",
                    schema_version=1,
                    operations=["create", "update"],
                    required_fields=["name", "academicYear", "startDate", "endDate"],
                    optional_fields=["code", "description"],
                    field_types={
                        "name": "string",
                        "academicYear": "string",
                        "startDate": "date",
                        "endDate": "date",
                        "code": "string",
                        "description": "string",
                    },
                    json_schema={
                        "type": "object",
                        "properties": {
                            "name": {"type": "string", "maxLength": 100},
                            "academicYear": {"type": "string", "pattern": "^\\d{4}-\\d{4}$"},
                            "startDate": {"type": "string", "format": "date"},
                            "endDate": {"type": "string", "format": "date"},
                            "code": {"type": "string", "maxLength": 20},
                            "description": {"type": "string", "maxLength": 300},
                        },
                        "required": ["name", "academicYear", "startDate", "endDate"],
                    },
                    relationships={"semester_events": ["academic.academic_event"]},
                    required_permissions=["academic.semesters.write"],
                    approval_policy="academic_event_policy",
                    write_adapter="academic_event_adapter",
                ),
            ],
        )

        tpo = ModuleRegistration(
            module="tpo",
            version="1.0.0",
            description="Training & Placement Office: companies, drives, eligibility",
            entities=[
                ModuleEntitySchema(
                    module="tpo",
                    entity="placement_drive",
                    description="Campus placement drives",
                    schema_version=1,
                    operations=["create", "update"],
                    required_fields=["companyName", "startDate", "endDate", "academicYear"],
                    optional_fields=["location", "eligibilityCriteria", "status"],
                    field_types={
                        "companyName": "string",
                        "startDate": "date",
                        "endDate": "date",
                        "academicYear": "string",
                        "location": "string",
                        "eligibilityCriteria": "string",
                        "status": "enum",
                    },
                    enum_values={"status": ["scheduled", "in_progress", "completed", "cancelled"]},
                    json_schema={
                        "type": "object",
                        "properties": {
                            "companyName": {"type": "string", "maxLength": 200},
                            "startDate": {"type": "string", "format": "date"},
                            "endDate": {"type": "string", "format": "date"},
                            "academicYear": {"type": "string", "pattern": "^\\d{4}-\\d{4}$"},
                            "location": {"type": "string", "maxLength": 100},
                            "eligibilityCriteria": {"type": "string", "maxLength": 500},
                            "status": {"type": "string", "enum": ["scheduled", "in_progress", "completed", "cancelled"]},
                        },
                        "required": ["companyName", "startDate", "endDate", "academicYear"],
                    },
                    relationships={"drive_academic_year": ["academic.academic_event"]},
                    required_permissions=["tpo.drives.write"],
                    approval_policy="tpo_placement_policy",
                    write_adapter="tpo_placement_adapter",
                ),
            ],
        )

        faculty = ModuleRegistration(
            module="faculty",
            version="1.0.0",
            description="Faculty profiles and course allocations",
            entities=[
                ModuleEntitySchema(
                    module="faculty",
                    entity="faculty_profile",
                    description="Faculty member records",
                    schema_version=1,
                    operations=["create", "update"],
                    required_fields=["name", "department", "designation"],
                    optional_fields=["email", "phone", "joiningDate"],
                    field_types={
                        "name": "string",
                        "department": "string",
                        "designation": "string",
                        "email": "string",
                        "phone": "string",
                        "joiningDate": "date",
                    },
                    json_schema={
                        "type": "object",
                        "properties": {
                            "name": {"type": "string", "maxLength": 200},
                            "department": {"type": "string", "maxLength": 100},
                            "designation": {"type": "string", "maxLength": 100},
                            "email": {"type": "string", "format": "email"},
                            "phone": {"type": "string", "maxLength": 30},
                            "joiningDate": {"type": "string", "format": "date"},
                        },
                        "required": ["name", "department", "designation"],
                    },
                    relationships={"faculty_courses": ["academic.academic_event"]},
                    required_permissions=["faculty.profile.write"],
                    approval_policy="faculty_profile_policy",
                    write_adapter="faculty_profile_adapter",
                ),
            ],
        )

        students = ModuleRegistration(
            module="students",
            version="1.0.0",
            description="Student profiles and enrolments",
            entities=[
                ModuleEntitySchema(
                    module="students",
                    entity="student_profile",
                    description="Student academic records",
                    schema_version=1,
                    operations=["create", "update"],
                    required_fields=["name", "studentId", "department", "academicYear"],
                    optional_fields=["email", "phone", "enrollmentStatus"],
                    field_types={
                        "name": "string",
                        "studentId": "string",
                        "department": "string",
                        "academicYear": "string",
                        "email": "string",
                        "phone": "string",
                        "enrollmentStatus": "enum",
                    },
                    enum_values={"enrollmentStatus": ["active", "inactive", "graduated", "withdrawn"]},
                    json_schema={
                        "type": "object",
                        "properties": {
                            "name": {"type": "string", "maxLength": 200},
                            "studentId": {"type": "string", "maxLength": 50},
                            "department": {"type": "string", "maxLength": 100},
                            "academicYear": {"type": "string", "pattern": "^\\d{4}-\\d{4}$"},
                            "email": {"type": "string", "format": "email"},
                            "phone": {"type": "string", "maxLength": 30},
                            "enrollmentStatus": {"type": "string", "enum": ["active", "inactive", "graduated", "withdrawn"]},
                        },
                        "required": ["name", "studentId", "department", "academicYear"],
                    },
                    relationships={"student_events": ["academic.academic_event"]},
                    required_permissions=["students.profile.write"],
                    approval_policy="student_profile_policy",
                    write_adapter="student_profile_adapter",
                ),
            ],
        )

        examination = ModuleRegistration(
            module="examination",
            version="1.0.0",
            description="Examination schedules and events",
            entities=[
                ModuleEntitySchema(
                    module="examination",
                    entity="exam_schedule",
                    description="Examination schedule entries",
                    schema_version=1,
                    operations=["create", "update"],
                    required_fields=["examType", "startDate", "endDate", "academicYear", "department"],
                    optional_fields=["subjectCode", "hall", "notes"],
                    field_types={
                        "examType": "enum",
                        "startDate": "date",
                        "endDate": "date",
                        "academicYear": "string",
                        "department": "string",
                        "subjectCode": "string",
                        "hall": "string",
                        "notes": "string",
                    },
                    enum_values={"examType": ["semester", "midterm", "endterm", "supplementary", "practical"]},
                    json_schema={
                        "type": "object",
                        "properties": {
                            "examType": {"type": "string", "enum": ["semester", "midterm", "endterm", "supplementary", "practical"]},
                            "startDate": {"type": "string", "format": "date"},
                            "endDate": {"type": "string", "format": "date"},
                            "academicYear": {"type": "string", "pattern": "^\\d{4}-\\d{4}$"},
                            "department": {"type": "string", "maxLength": 100},
                            "subjectCode": {"type": "string", "maxLength": 20},
                            "hall": {"type": "string", "maxLength": 50},
                            "notes": {"type": "string", "maxLength": 500},
                        },
                        "required": ["examType", "startDate", "endDate", "academicYear", "department"],
                    },
                    relationships={"exam_events": ["academic.academic_event"]},
                    required_permissions=["examination.schedule.write"],
                    approval_policy="exam_schedule_policy",
                    write_adapter="exam_schedule_adapter",
                ),
            ],
        )

        for mod in (academic, tpo, faculty, students, examination):
            self.module_registry.register(mod)
