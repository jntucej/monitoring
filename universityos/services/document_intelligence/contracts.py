"""Core type contracts for the Document Intelligence Engine.

All dataclasses here mirror the JSON shapes that the API exposes and that
the in-memory stores hold. They carry no logic — only shape and hash.

Key principle (frozen): three separate representations must not be merged.
- SourceDocument  → the original uploaded file, immutable.
- ExtractedData   → what OCR/AI found, with page-level provenance.
- ProposedChange  → what the system intends to do with it, not yet applied.
"""
from __future__ import annotations

import hashlib
import json
import time
import uuid
from dataclasses import dataclass, field, asdict
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional


def _utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


# ---------------------------------------------------------------------------
# Document lifecycle
# ---------------------------------------------------------------------------
class DocumentStatus(str, Enum):
    UPLOADED = "uploaded"
    QUARANTINED = "quarantined"
    ACCEPTED = "accepted"
    QUEUED = "queued"
    PROCESSING = "processing"
    NEEDS_REVIEW = "needs_review"
    BLOCKED = "blocked"
    FAILED = "failed"
    PREVIEW_READY = "preview_ready"
    AWAITING_APPROVAL = "awaiting_approval"
    APPROVED = "approved"
    EXECUTION_QUEUED = "execution_queued"
    EXECUTING = "executing"
    PARTIAL_FAILURE = "partial_failure"
    EXECUTION_FAILED = "execution_failed"
    VERIFYING = "verifying"
    RECONCILIATION_REQUIRED = "reconciliation_required"
    COMPLETED = "completed"
    REJECTED = "rejected"
    CHANGES_REQUESTED = "changes_requested"


@dataclass
class SourceDocument:
    """The immutable original upload. Stored in memory; in production
    this would reference object storage. The SHA-256 is computed at
    upload time and never recomputed."""
    id: str
    tenant_id: str
    uploaded_by: str
    filename: str
    mime_type: str
    size_bytes: int
    sha256: str
    storage_key: str
    status: str
    context: Dict[str, Any] = field(default_factory=dict)
    created_at: str = ""
    page_count: int = 0
    retention_days: int = 365
    expires_at: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Processing runs
# ---------------------------------------------------------------------------
class RunStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class StageStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETE = "complete"
    FAILED = "failed"
    SKIPPED = "skipped"
    BLOCKED = "blocked"


class PipelineStage(str, Enum):
    SECURITY_CHECK = "security_check"
    TEXT_EXTRACTION = "text_extraction"
    LLM_UNDERSTANDING = "llm_understanding"
    SCHEMA_MAPPING = "schema_mapping"
    VALIDATION = "validation"
    PREVIEW_GENERATION = "preview_generation"


@dataclass
class ProcessingRun:
    id: str
    document_id: str
    tenant_id: str
    run_number: int
    pipeline_version: str
    status: str
    stages: Dict[str, Dict[str, Any]]
    error_code: Optional[str]
    started_at: str
    completed_at: Optional[str]
    correlation_id: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Extraction artifacts (page-level evidence)
# ---------------------------------------------------------------------------
@dataclass
class ExtractionArtifact:
    """One page (or sheet) of extracted content. Never sent raw to an LLM
    in bulk — the orchestrator selects relevant chunks."""
    id: str
    processing_run_id: str
    document_id: str
    page_number: int
    artifact_type: str  # "text" | "table" | "layout"
    content: Any
    content_hash: str
    storage_key: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# LLM / intelligence results
# ---------------------------------------------------------------------------
@dataclass
class IntelligenceResult:
    id: str
    processing_run_id: str
    document_id: str
    provider: str
    model: str
    prompt_version: str
    task: str
    result_json: Dict[str, Any]
    status: str  # "completed" | "failed" | "blocked"
    confidence: Optional[float] = None
    usage: Dict[str, Any] = field(default_factory=dict)
    latency_ms: int = 0
    created_at: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------
class ValidationSeverity(str, Enum):
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"
    CRITICAL = "critical"


@dataclass
class ValidationFinding:
    id: str
    processing_run_id: str
    document_id: str
    rule_id: str
    severity: str
    field_path: str
    result: str  # "pass" | "fail" | "warn"
    message: str
    evidence_ref: Optional[str] = None
    resolved: bool = False
    actual_value: Optional[Any] = None
    expected_value: Optional[Any] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Change sets (frozen, versioned, immutable once submitted)
# ---------------------------------------------------------------------------
class ChangeSetStatus(str, Enum):
    DRAFT = "draft"
    SUBMITTED = "submitted"
    APPROVED = "approved"
    REJECTED = "rejected"
    CHANGES_REQUESTED = "changes_requested"
    EXECUTED = "executed"
    PARTIALLY_EXECUTED = "partially_executed"
    EXPIRED = "expired"


class OperationType(str, Enum):
    CREATE = "create"
    UPDATE = "update"
    DELETE = "delete"


class OperationStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    EXECUTED = "executed"
    FAILED = "failed"
    SKIPPED = "skipped"
    COMPENSATED = "compensated"


@dataclass
class ProposedOperation:
    id: str
    change_set_id: str
    target_module: str
    target_entity: str
    operation_type: str
    target_id: Optional[str]
    before_json: Optional[Dict[str, Any]]
    after_json: Dict[str, Any]
    evidence_refs: List[str] = field(default_factory=list)
    validation_status: str = "pending"   # "pending" | "passed" | "failed"
    conflict_status: str = "none"        # "none" | "conflict" | "resolved" | "blocked"
    execution_eligibility: str = "pending"  # "pending" | "eligible" | "ineligible"
    risk_level: str = "low"  # "low" | "medium" | "high"
    status: str = "pending"
    # Explicit source intent for destructive operations (required for delete).
    source_intent: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def _canonical_hash(data: Any) -> str:
    """Deterministic SHA-256 over a JSON-serialisable value.

    Uses sorted keys and no whitespace so the hash is stable across
    serialisation calls."""
    serialised = json.dumps(data, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(serialised.encode()).hexdigest()


@dataclass
class ChangeSet:
    """Immutable, versioned snapshot of proposed operations.

    Once `version` is frozen (status → SUBMITTED), any material edit
    creates a new version; the old version and its approvals are
    invalidated. The `snapshot_hash` is the single source of truth for
    execution verification."""
    id: str
    document_id: str
    tenant_id: str
    target_module: str
    version: int
    status: str
    operations: List[ProposedOperation]
    snapshot_hash: str
    created_by: str
    created_at: str
    expires_at: Optional[str] = None
    submitted_at: Optional[str] = None

    @property
    def op_count(self) -> Dict[str, int]:
        counts: Dict[str, int] = {}
        for op in self.operations:
            counts[op.operation_type] = counts.get(op.operation_type, 0) + 1
        return counts

    def recompute_hash(self) -> str:
        payload = {
            "id": self.id,
            "version": self.version,
            "target_module": self.target_module,
            "operations": [
                {
                    "id": o.id,
                    "target_entity": o.target_entity,
                    "operation_type": o.operation_type,
                    "target_id": o.target_id,
                    "before": o.before_json,
                    "after": o.after_json,
                }
                for o in self.operations
            ],
        }
        return _canonical_hash(payload)

    def to_dict(self, include_operations: bool = True) -> Dict[str, Any]:
        d = asdict(self)
        if not include_operations:
            d["operations"] = f"({len(self.operations)} ops)"
        return d


# ---------------------------------------------------------------------------
# Approvals
# ---------------------------------------------------------------------------
class ApprovalDecision(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    CHANGES_REQUESTED = "changes_requested"


@dataclass
class ApprovalRequest:
    id: str
    change_set_id: str
    change_set_version: int
    snapshot_hash: str
    approver_id: str
    policy_version: str
    decision: str
    decided_at: Optional[str]
    reason: Optional[str] = None
    created_at: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Execution
# ---------------------------------------------------------------------------
class ExecutionStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    PARTIAL_FAILURE = "partial_failure"
    FAILED = "failed"
    RECONCILIATION_REQUIRED = "reconciliation_required"
    COMPENSATED = "compensated"


@dataclass
class ExecutionRun:
    id: str
    change_set_id: str
    change_set_version: int
    snapshot_hash: str
    idempotency_key: str
    status: str
    total_operations: int
    succeeded: int
    failed: int
    skipped: int
    started_at: str
    completed_at: Optional[str]
    result_json: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class ExecutionOperation:
    id: str
    execution_run_id: str
    operation_id: str
    target_module: str
    target_entity: str
    operation_type: str
    result: str  # "success" | "failed" | "skipped"
    error_message: Optional[str]
    verified: bool
    before_hash: Optional[str]
    after_hash: Optional[str]
    transaction_ref: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Evidence / provenance
# ---------------------------------------------------------------------------
@dataclass
class EvidenceRecord:
    """Traceable link from a field value back to its source location.

    `confidence` is a model estimate, not proof. Validation evidence is
    stored separately."""
    id: str
    document_id: str
    processing_run_id: str
    page: int
    table: Optional[int] = None
    row: Optional[int] = None
    col: Optional[int] = None
    sheet: Optional[str] = None
    cell: Optional[str] = None
    original_text: str = ""
    normalized_value: Any = None
    extraction_method: str = ""
    confidence: Optional[float] = None
    field_path: str = ""
    module: str = ""
    entity: str = ""
    # Destination field name (the field in the proposed operation's after_json
    # that this evidence value feeds). Empty when the record is raw extraction
    # without a known mapping.
    field_name: str = ""
    # Raw evidence reference exactly as proposed (LLM or operator). Preserved
    # so a viewer can show the original coordinate even when it resolves to a
    # mapping record rather than an extracted cell.
    source_ref: str = ""
    # Link from source evidence back to proposed database operations.
    change_set_id: Optional[str] = None
    operation_id: Optional[str] = None
    # Validation finding IDs that reference this evidence.
    finding_ids: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Module / schema registry
# ---------------------------------------------------------------------------
@dataclass
class ModuleEntitySchema:
    """One registered entity within a UniversityOS module.

    This is the authoritative source for field names and types. The LLM
    must never invent field names; it proposes, the registry disposes."""
    module: str
    entity: str
    description: str
    schema_version: int
    operations: List[str]  # ["create", "update", "delete"]
    required_fields: List[str]
    optional_fields: List[str]
    field_types: Dict[str, str]  # field_name → "string"|"number"|"date"|"boolean"|"enum"
    enum_values: Dict[str, List[str]] = field(default_factory=dict)
    validation_rules: List[Dict[str, Any]] = field(default_factory=list)
    # Authoritative JSON schema for the entity (used for field validation
    # and LLM mapping guidance). Keys are the actual field names.
    json_schema: Dict[str, Any] = field(default_factory=dict)
    # Relationships to other entities: {relation_name: [target_module.entity]}
    relationships: Dict[str, List[str]] = field(default_factory=dict)
    # Permissions required to write this entity (never auto-granted to LLM)
    required_permissions: List[str] = field(default_factory=list)
    approval_policy: str = ""
    write_adapter: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class ModuleRegistration:
    module: str
    version: str
    description: str
    entities: List[ModuleEntitySchema] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# LLM provider config
# ---------------------------------------------------------------------------
class ProviderStatus(str, Enum):
    CONFIGURED = "configured"
    HEALTHY = "healthy"
    DEGRADED = "degraded"
    UNAVAILABLE = "unavailable"
    DISABLED = "disabled"


@dataclass
class LLMProviderConfig:
    provider_id: str
    name: str
    endpoint_url: str
    api_key_ref: str  # reference to secret store, never the key itself
    default_model: str
    status: str
    max_tokens: int = 4096
    timeout_seconds: float = 30.0
    concurrency: int = 1
    content_size_limit: int = 4000  # max chars of document text sent to LLM
    max_pages_for_llm: int = 50    # cap on pages passed to extract_entities

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d.pop("api_key_ref", None)  # never expose secret reference in API
        return d


# ---------------------------------------------------------------------------
# Audit events
# ---------------------------------------------------------------------------
@dataclass
class AuditEvent:
    id: str
    event_type: str
    aggregate_type: str
    aggregate_id: str
    tenant_id: str
    actor_id: str
    actor_type: str
    correlation_id: str
    payload: Dict[str, Any]
    occurred_at: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Processing events (for live UI updates)
# ---------------------------------------------------------------------------
@dataclass
class ProcessingEvent:
    id: str
    document_id: str
    processing_run_id: str
    stage: str
    status: str
    message: str
    detail: Dict[str, Any] = field(default_factory=dict)
    occurred_at: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Factory helpers
# ---------------------------------------------------------------------------
def new_document_id() -> str:
    return _new_id("DOC")


def new_run_id() -> str:
    return _new_id("RUN")


def new_change_set_id() -> str:
    return _new_id("CS")


def new_operation_id() -> str:
    return _new_id("OP")


def new_execution_id() -> str:
    return _new_id("EXEC")


def new_approval_id() -> str:
    return _new_id("APR")


def new_event_id() -> str:
    return _new_id("EVT")


def new_metric_id() -> str:
    return _new_id("MET")


# ---------------------------------------------------------------------------
# Audit log categories & security events (Section 17 — observability)
# ---------------------------------------------------------------------------
class AuditLogCategory(str, Enum):
    application = "application"
    document_processing = "document_processing"
    security = "security"
    approval = "approval"
    execution = "execution"
    llm_usage = "llm_usage"


class SecurityEventType(str, Enum):
    unauthorized_attempt = "unauthorized_attempt"
    forbidden_access = "forbidden_access"
    invalid_credentials = "invalid_credentials"
    tamper_detected = "tamper_detected"


@dataclass
class AuditLogEntry:
    """A single structured audit log entry, write-once / append-only."""
    id: str
    category: str  # AuditLogCategory value
    event_type: str
    tenant_id: str
    actor_id: Optional[str]
    document_id: Optional[str]
    run_id: Optional[str]
    change_set_id: Optional[str]
    execution_id: Optional[str]
    correlation_id: str
    payload: Dict[str, Any]
    previous_hash: Optional[str]
    hash: str
    recorded_at: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Metrics (Section 17 — observability)
# ---------------------------------------------------------------------------
@dataclass
class MetricPoint:
    """A single structured metric observation."""
    id: str
    metric_name: str
    value: float
    unit: str
    category: str  # upload | ocr | processing | llm | validation | approval | execution | security | duplicate | reconciliation
    tenant_id: str
    document_id: Optional[str] = None
    run_id: Optional[str] = None
    change_set_id: Optional[str] = None
    execution_id: Optional[str] = None
    actor_id: Optional[str] = None
    provider: Optional[str] = None
    model: Optional[str] = None
    latency_ms: Optional[float] = None
    tags: Dict[str, str] = field(default_factory=dict)
    recorded_at: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def new_evidence_id() -> str:
    return _new_id("EV")
