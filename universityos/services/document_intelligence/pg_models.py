"""SQLAlchemy models for the Document Intelligence persistence layer.

These models mirror the logical schema of the in-memory stores in
``stores.py`` (spec section 3.1). They exist so that:

- ``postgres_repo.py`` can persist against PostgreSQL (or any SQL DB),
- tests can use SQLite in-memory with ``Base.metadata.create_all``
  (together with the stub core tables from
  :func:`ensure_core_schema`),
- ``database/migrations/001_di_schema.sql`` documents the Postgres DDL.

FKs to the UniversityOS core tables (``tenants``, ``users``,
``roles``) are declared as logical foreign keys. In production the
core schema migration provides those tables; in tests,
:func:`ensure_core_schema` creates minimal stubs first.
"""
from __future__ import annotations

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    Index,
    Table,
)
from sqlalchemy.orm import declarative_base

Base = declarative_base()


def _json_col(name: str, nullable: bool = True) -> Column:
    """JSON column that behaves identically on Postgres and SQLite."""
    return Column(name, JSON, nullable=nullable)


def _register_core_table(name: str, *cols) -> None:
    """Register a stub core table in ``Base.metadata`` (no-op if it
    already exists) so FK resolution at ``create_all`` time succeeds."""
    if name in Base.metadata.tables:
        return
    Table(name, Base.metadata, *cols)


def ensure_core_schema(engine) -> None:
    """Create the minimal UniversityOS core tables if they are missing.

    In production the core schema already exists; this is a no-op. In
    SQLite tests it creates stub ``tenants``/``users``/``roles``
    tables so the DI FK constraints resolve.
    """
    if engine.dialect.name != "sqlite":
        return
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "CREATE TABLE IF NOT EXISTS tenants "
            "(id VARCHAR(64) PRIMARY KEY, name VARCHAR(256))")
        conn.exec_driver_sql(
            "CREATE TABLE IF NOT EXISTS users "
            "(id VARCHAR(64) PRIMARY KEY, tenant_id VARCHAR(64), "
            "email VARCHAR(256))")
        conn.exec_driver_sql(
            "CREATE TABLE IF NOT EXISTS roles "
            "(id VARCHAR(64) PRIMARY KEY, name VARCHAR(128))")
    # Register FK targets in Base.metadata so Base.metadata.create_all
    # can resolve them; already-created rows are skipped (checkfirst).
    _register_core_table(
        "tenants", Column("id", String(64), primary_key=True),
        Column("name", String(256), nullable=True))
    _register_core_table(
        "users", Column("id", String(64), primary_key=True),
        Column("tenant_id", String(64), nullable=True),
        Column("email", String(256), nullable=True))
    _register_core_table(
        "roles", Column("id", String(64), primary_key=True),
        Column("name", String(128), nullable=True))


# ---------------------------------------------------------------------------
# 1. documents
# ---------------------------------------------------------------------------
class Document(Base):
    __tablename__ = "documents"

    id = Column(String(64), primary_key=True)
    tenant_id = Column(String(64), ForeignKey("tenants.id"), nullable=False)
    uploaded_by = Column(String(64), ForeignKey("users.id"), nullable=False)
    filename = Column(String(512), nullable=False)
    mime_type = Column(String(256), nullable=False)
    size_bytes = Column(BigInteger, nullable=False)
    sha256 = Column(String(64), nullable=False, unique=True, index=True)
    storage_key = Column(String(512), nullable=False)
    status = Column(String(32), nullable=False, default="uploaded", index=True)
    context = _json_col("context")
    created_at = Column(String(64), nullable=False, default="")
    page_count = Column(Integer, nullable=False, default=0)
    retention_days = Column(Integer, nullable=False, default=365)
    expires_at = Column(String(64), nullable=True)

    __table_args__ = (
        Index("ix_documents_tenant_status", "tenant_id", "status"),
    )


# ---------------------------------------------------------------------------
# 2. document_processing_runs
# ---------------------------------------------------------------------------
class ProcessingRunRow(Base):
    __tablename__ = "document_processing_runs"

    id = Column(String(64), primary_key=True)
    document_id = Column(
        String(64), ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    tenant_id = Column(String(64), ForeignKey("tenants.id"), nullable=False)
    run_number = Column(Integer, nullable=False)
    pipeline_version = Column(String(32), nullable=False)
    status = Column(String(32), nullable=False, default="pending", index=True)
    stages = _json_col("stages")
    error_code = Column(String(64), nullable=True)
    started_at = Column(String(64), nullable=False)
    completed_at = Column(String(64), nullable=True)
    correlation_id = Column(String(64), nullable=False, default="", index=True)

    __table_args__ = (
        Index("ix_runs_doc_tenant", "document_id", "tenant_id"),
        UniqueConstraint("document_id", "run_number",
                         name="uq_runs_doc_run_number"),
    )


# ---------------------------------------------------------------------------
# 3. extraction_artifacts
# ---------------------------------------------------------------------------
class ExtractionArtifactRow(Base):
    __tablename__ = "extraction_artifacts"

    id = Column(String(64), primary_key=True)
    processing_run_id = Column(
        String(64),
        ForeignKey("document_processing_runs.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    document_id = Column(
        String(64), ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    page_number = Column(Integer, nullable=False, default=0)
    artifact_type = Column(String(32), nullable=False)  # text|table|layout
    content = _json_col("content")
    content_hash = Column(String(64), nullable=False, index=True)
    storage_key = Column(String(512), nullable=False, default="")


# ---------------------------------------------------------------------------
# 4. intelligence_results
# ---------------------------------------------------------------------------
class IntelligenceResultRow(Base):
    __tablename__ = "intelligence_results"

    id = Column(String(64), primary_key=True)
    processing_run_id = Column(
        String(64),
        ForeignKey("document_processing_runs.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    document_id = Column(
        String(64), ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    provider = Column(String(128), nullable=False)
    model = Column(String(128), nullable=False)
    prompt_version = Column(String(32), nullable=False)
    task = Column(String(128), nullable=False)
    result_json = _json_col("result_json")
    status = Column(String(32), nullable=False, default="completed", index=True)
    confidence = Column(Float, nullable=True)
    usage = _json_col("usage")
    latency_ms = Column(Integer, nullable=False, default=0)
    created_at = Column(String(64), nullable=False, default="")


# ---------------------------------------------------------------------------
# 5. validation_results
# ---------------------------------------------------------------------------
class ValidationFindingRow(Base):
    __tablename__ = "validation_results"

    id = Column(String(64), primary_key=True)
    processing_run_id = Column(
        String(64),
        ForeignKey("document_processing_runs.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    document_id = Column(
        String(64), ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    rule_id = Column(String(128), nullable=False)
    severity = Column(String(16), nullable=False, index=True)
    field_path = Column(String(512), nullable=False, default="")
    result = Column(String(16), nullable=False)  # pass|fail|warn
    message = Column(Text, nullable=False, default="")
    evidence_ref = Column(String(64), nullable=True)
    resolved = Column(Boolean, nullable=False, default=False, index=True)


# ---------------------------------------------------------------------------
# 6. change_sets
# ---------------------------------------------------------------------------
class ChangeSetRow(Base):
    __tablename__ = "change_sets"

    id = Column(String(64), primary_key=True)
    document_id = Column(
        String(64), ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    tenant_id = Column(String(64), ForeignKey("tenants.id"), nullable=False,
                       index=True)
    target_module = Column(String(128), nullable=False, index=True)
    version = Column(Integer, nullable=False, default=1)
    status = Column(String(32), nullable=False, default="draft", index=True)
    snapshot_hash = Column(String(64), nullable=False)
    created_by = Column(String(64), nullable=False)
    created_at = Column(String(64), nullable=False, default="")
    expires_at = Column(String(64), nullable=True)
    submitted_at = Column(String(64), nullable=True)

    __table_args__ = (
        UniqueConstraint("document_id", "target_module", "version",
                         name="uq_changeset_doc_module_version"),
    )


# ---------------------------------------------------------------------------
# 7. proposed_operations
# ---------------------------------------------------------------------------
class ProposedOperationRow(Base):
    __tablename__ = "proposed_operations"

    id = Column(String(64), primary_key=True)
    change_set_id = Column(
        String(64), ForeignKey("change_sets.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    target_module = Column(String(128), nullable=False, index=True)
    target_entity = Column(String(128), nullable=False)
    operation_type = Column(String(16), nullable=False)  # create|update|delete
    target_id = Column(String(128), nullable=True)
    before_json = _json_col("before_json")
    after_json = _json_col("after_json")
    evidence_refs = _json_col("evidence_refs")
    validation_status = Column(String(32), nullable=False, default="pending")
    risk_level = Column(String(16), nullable=False, default="low")
    status = Column(String(32), nullable=False, default="pending", index=True)


# ---------------------------------------------------------------------------
# 8. approval_requests
# ---------------------------------------------------------------------------
class ApprovalRequestRow(Base):
    __tablename__ = "approval_requests"

    id = Column(String(64), primary_key=True)
    change_set_id = Column(
        String(64), ForeignKey("change_sets.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    change_set_version = Column(Integer, nullable=False)
    snapshot_hash = Column(String(64), nullable=False)
    approver_id = Column(String(64), ForeignKey("users.id"), nullable=False)
    approver_role = Column(String(64), nullable=False, default="admin")
    policy_version = Column(String(32), nullable=False, default="1")
    decision = Column(String(32), nullable=False, default="pending",
                      index=True)
    decided_at = Column(String(64), nullable=True)
    reason = Column(Text, nullable=True)
    created_at = Column(String(64), nullable=False, default="")

    __table_args__ = (
        UniqueConstraint(
            "change_set_id", "change_set_version", "approver_id",
            name="uq_approval_cs_version_approver",
        ),
    )


# ---------------------------------------------------------------------------
# 9. execution_runs
# ---------------------------------------------------------------------------
class ExecutionRunRow(Base):
    __tablename__ = "execution_runs"

    id = Column(String(64), primary_key=True)
    change_set_id = Column(
        String(64), ForeignKey("change_sets.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    change_set_version = Column(Integer, nullable=False)
    snapshot_hash = Column(String(64), nullable=False)
    idempotency_key = Column(String(128), nullable=False,
                             unique=True, index=True)
    status = Column(String(32), nullable=False, default="pending", index=True)
    total_operations = Column(Integer, nullable=False, default=0)
    succeeded = Column(Integer, nullable=False, default=0)
    failed = Column(Integer, nullable=False, default=0)
    skipped = Column(Integer, nullable=False, default=0)
    started_at = Column(String(64), nullable=False)
    completed_at = Column(String(64), nullable=True)
    result_json = _json_col("result_json")


# ---------------------------------------------------------------------------
# 10. execution_operations
# ---------------------------------------------------------------------------
class ExecutionOperationRow(Base):
    __tablename__ = "execution_operations"

    id = Column(String(64), primary_key=True)
    execution_run_id = Column(
        String(64),
        ForeignKey("execution_runs.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    operation_id = Column(String(64), nullable=True, index=True)
    target_module = Column(String(128), nullable=False)
    target_entity = Column(String(128), nullable=False)
    operation_type = Column(String(16), nullable=False)
    result = Column(String(16), nullable=False, default="pending")
    error_message = Column(Text, nullable=True)
    verified = Column(Boolean, nullable=False, default=False)
    before_hash = Column(String(64), nullable=True)
    after_hash = Column(String(64), nullable=True)
    transaction_ref = Column(String(128), nullable=True)


# ---------------------------------------------------------------------------
# 11. intelligence_audit_events
# ---------------------------------------------------------------------------
class IntelligenceAuditEvent(Base):
    __tablename__ = "intelligence_audit_events"

    id = Column(String(64), primary_key=True)
    event_type = Column(String(128), nullable=False, index=True)
    aggregate_type = Column(String(64), nullable=False, index=True)
    aggregate_id = Column(String(64), nullable=False, index=True)
    tenant_id = Column(String(64), ForeignKey("tenants.id"), nullable=False,
                       index=True)
    actor_id = Column(String(64), nullable=False, default="")
    actor_type = Column(String(32), nullable=False, default="user")
    correlation_id = Column(String(64), nullable=False, default="", index=True)
    payload = _json_col("payload")
    occurred_at = Column(String(64), nullable=False, default="")


# ---------------------------------------------------------------------------
# 12. module_schema_registry
# ---------------------------------------------------------------------------
class ModuleSchemaRegistryRow(Base):
    __tablename__ = "module_schema_registry"

    module = Column(String(128), primary_key=True)
    version = Column(String(32), nullable=False)
    description = Column(Text, nullable=False, default="")
    registered_at = Column(String(64), nullable=False, default="")
    registered_by = Column(String(64), nullable=True)


# ---------------------------------------------------------------------------
# 13. module_field_registry
# ---------------------------------------------------------------------------
class ModuleFieldRegistryRow(Base):
    __tablename__ = "module_field_registry"

    id = Column(Integer, primary_key=True, autoincrement=True)
    module = Column(String(128), nullable=False, index=True)
    entity = Column(String(128), nullable=False, index=True)
    field_name = Column(String(256), nullable=False)
    field_type = Column(String(64), nullable=False, default="string")
    required = Column(Boolean, nullable=False, default=False)
    enum_values = _json_col("enum_values")
    description = Column(Text, nullable=False, default="")

    __table_args__ = (
        UniqueConstraint("module", "entity", "field_name",
                         name="uq_field_module_entity_name"),
    )


# ---------------------------------------------------------------------------
# 14. module_validation_rules
# ---------------------------------------------------------------------------
class ModuleValidationRulesRow(Base):
    __tablename__ = "module_validation_rules"

    id = Column(Integer, primary_key=True, autoincrement=True)
    module = Column(String(128), nullable=False, index=True)
    entity = Column(String(128), nullable=False, index=True)
    rule = Column(String(128), nullable=False)
    field = Column(String(256), nullable=False, default="")
    description = Column(Text, nullable=False, default="")
    rule_json = _json_col("rule_json")

    __table_args__ = (
        UniqueConstraint("module", "entity", "rule", "field",
                         name="uq_rule_module_entity_rule_field"),
    )


# ---------------------------------------------------------------------------
# 15. module_write_adapters
# ---------------------------------------------------------------------------
class ModuleWriteAdaptersRow(Base):
    __tablename__ = "module_write_adapters"

    id = Column(Integer, primary_key=True, autoincrement=True)
    adapter_name = Column(String(128), nullable=False, unique=True, index=True)
    module = Column(String(128), nullable=False, index=True)
    entity = Column(String(128), nullable=False, index=True)
    base_url = Column(String(512), nullable=False, default="")
    auth_ref = Column(String(256), nullable=False, default="")
    timeout_seconds = Column(Float, nullable=False, default=30.0)
    is_active = Column(Boolean, nullable=False, default=True, index=True)


# ---------------------------------------------------------------------------
# 16. approval_policies
# ---------------------------------------------------------------------------
class ApprovalPolicyRow(Base):
    __tablename__ = "approval_policies"

    policy_id = Column(String(128), primary_key=True)
    tenant_id = Column(String(64), ForeignKey("tenants.id"), nullable=True,
                       index=True)
    current_version = Column(Integer, nullable=False, default=1, index=True)
    description = Column(Text, nullable=False, default="")


# ---------------------------------------------------------------------------
# 17. approval_policy_versions
# ---------------------------------------------------------------------------
class ApprovalPolicyVersionRow(Base):
    __tablename__ = "approval_policy_versions"

    policy_id = Column(
        String(128),
        ForeignKey("approval_policies.policy_id", ondelete="CASCADE"),
        primary_key=True,
    )
    version = Column(Integer, primary_key=True)
    auto_approve_low_risk = Column(Boolean, nullable=False, default=False)
    single_approver_medium = Column(Boolean, nullable=False, default=True)
    multi_approver_high = Column(Integer, nullable=False, default=2)
    expiry_hours = Column(Integer, nullable=False, default=72)
    min_approver_role = Column(String(64), nullable=False, default="admin")
    created_at = Column(String(64), nullable=False, default="")

    __table_args__ = (
        UniqueConstraint("policy_id", "version",
                         name="uq_policy_version"),
    )


# ---------------------------------------------------------------------------
# 18. document_evidence
# ---------------------------------------------------------------------------
class DocumentEvidenceRow(Base):
    __tablename__ = "document_evidence"

    id = Column(String(64), primary_key=True)
    document_id = Column(
        String(64), ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    processing_run_id = Column(
        String(64),
        ForeignKey("document_processing_runs.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    page = Column(Integer, nullable=False, default=0)
    table_index = Column(Integer, nullable=True)
    row = Column(Integer, nullable=True)
    col = Column(Integer, nullable=True)
    sheet = Column(String(256), nullable=True)
    cell = Column(String(256), nullable=True)
    original_text = Column(Text, nullable=False, default="")
    normalized_value = _json_col("normalized_value")
    extraction_method = Column(String(64), nullable=False, default="")
    confidence = Column(Float, nullable=True)
    field_path = Column(String(512), nullable=False, default="")
    module = Column(String(128), nullable=False, default="")
    entity = Column(String(128), nullable=False, default="")
    field_name = Column(String(256), nullable=False, default="")
    source_ref = Column(String(512), nullable=False, default="")
    change_set_id = Column(String(64), nullable=True)
    operation_id = Column(String(64), nullable=True)
    finding_ids = _json_col("finding_ids")


# ---------------------------------------------------------------------------
# 19. document_jobs
# ---------------------------------------------------------------------------
class DocumentJobRow(Base):
    __tablename__ = "document_jobs"

    id = Column(String(64), primary_key=True)
    document_id = Column(
        String(64), ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    run_id = Column(String(64), nullable=True, index=True)
    task = Column(String(128), nullable=False)
    # queued | leased | running | dead | completed | cancelled
    status = Column(String(32), nullable=False, default="queued", index=True)
    attempt = Column(Integer, nullable=False, default=0)
    max_attempts = Column(Integer, nullable=False, default=3)
    correlation_id = Column(String(64), nullable=False, default="",
                            index=True)
    idempotency_key = Column(String(128), nullable=True, unique=True,
                             index=True)
    lease_owner = Column(String(128), nullable=True, index=True)
    lease_expires_at = Column(String(64), nullable=True)
    next_run_at = Column(String(64), nullable=True, index=True)
    last_error = Column(Text, nullable=True)
    payload = _json_col("payload")
    created_at = Column(String(64), nullable=False)
    updated_at = Column(String(64), nullable=False)


# ---------------------------------------------------------------------------
# 20. document_processing_events
# ---------------------------------------------------------------------------
class ProcessingEventRow(Base):
    __tablename__ = "document_processing_events"

    id = Column(String(64), primary_key=True)
    document_id = Column(
        String(64), ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    processing_run_id = Column(
        String(64),
        ForeignKey("document_processing_runs.id", ondelete="SET NULL"),
        nullable=True, index=True,
    )
    stage = Column(String(64), nullable=False)
    status = Column(String(32), nullable=False)
    message = Column(Text, nullable=False, default="")
    detail = _json_col("detail")
    occurred_at = Column(String(64), nullable=False, default="")


# ---------------------------------------------------------------------------
# 21. llm_provider_configs
# ---------------------------------------------------------------------------
class LLMProviderConfigRow(Base):
    __tablename__ = "llm_provider_configs"

    provider_id = Column(String(128), primary_key=True)
    tenant_id = Column(String(64), ForeignKey("tenants.id"), nullable=True,
                       index=True)
    name = Column(String(256), nullable=False)
    endpoint_url = Column(String(512), nullable=False)
    api_key_ref = Column(String(256), nullable=False)
    default_model = Column(String(128), nullable=False)
    status = Column(String(32), nullable=False, default="configured",
                    index=True)
    max_tokens = Column(Integer, nullable=False, default=4096)
    timeout_seconds = Column(Float, nullable=False, default=30.0)
    concurrency = Column(Integer, nullable=False, default=1)
    content_size_limit = Column(Integer, nullable=False, default=4000)
    max_pages_for_llm = Column(Integer, nullable=False, default=50)


# ---------------------------------------------------------------------------
# 22. llm_usage_records
# ---------------------------------------------------------------------------
class LLMUsageRecordRow(Base):
    __tablename__ = "llm_usage_records"

    id = Column(String(64), primary_key=True)
    provider_id = Column(
        String(128),
        ForeignKey("llm_provider_configs.provider_id", ondelete="SET NULL"),
        nullable=True, index=True,
    )
    model = Column(String(128), nullable=False)
    task = Column(String(128), nullable=False, index=True)
    prompt_tokens = Column(Integer, nullable=True)
    completion_tokens = Column(Integer, nullable=True)
    latency_ms = Column(Integer, nullable=True)
    correlation_id = Column(String(64), nullable=False, default="",
                            index=True)
    usage = _json_col("usage")
    occurred_at = Column(String(64), nullable=False, default="")


# ---------------------------------------------------------------------------
# 23. execution_compensations
# ---------------------------------------------------------------------------
class ExecutionCompensationRow(Base):
    __tablename__ = "execution_compensations"

    id = Column(String(64), primary_key=True)
    execution_run_id = Column(
        String(64),
        ForeignKey("execution_runs.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    operation_id = Column(String(64), nullable=True, index=True)
    operation_type = Column(String(16), nullable=False)
    compensation_action = Column(String(32), nullable=False)
    status = Column(String(32), nullable=False, default="pending",
                    index=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(String(64), nullable=False, default="")
    completed_at = Column(String(64), nullable=True)


# ---------------------------------------------------------------------------
# All model classes (used by create_all in tests and the repo)
# ---------------------------------------------------------------------------
ALL_MODELS = [
    Document,
    ProcessingRunRow,
    ExtractionArtifactRow,
    IntelligenceResultRow,
    ValidationFindingRow,
    ChangeSetRow,
    ProposedOperationRow,
    ApprovalRequestRow,
    ExecutionRunRow,
    ExecutionOperationRow,
    IntelligenceAuditEvent,
    ModuleSchemaRegistryRow,
    ModuleFieldRegistryRow,
    ModuleValidationRulesRow,
    ModuleWriteAdaptersRow,
    ApprovalPolicyRow,
    ApprovalPolicyVersionRow,
    DocumentEvidenceRow,
    DocumentJobRow,
    ProcessingEventRow,
    LLMProviderConfigRow,
    LLMUsageRecordRow,
    ExecutionCompensationRow,
]
