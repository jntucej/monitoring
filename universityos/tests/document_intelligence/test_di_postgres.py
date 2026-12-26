"""Tests for the SQL-backed (postgres_repo) stores against SQLite in-memory.

Each store method is verified against a real SQL database (SQLite) built
from the same SQLAlchemy models that target PostgreSQL, so the behaviour
is checked end-to-end without needing a running Postgres.
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

_REPO_ROOT = Path(__file__).resolve().parents[2]
for p in (_REPO_ROOT / "services",):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from document_intelligence.pg_models import Base, ensure_core_schema
from document_intelligence.postgres_repo import SQLStores
from document_intelligence.stores import StoreError
from document_intelligence.contracts import (
    ApprovalRequest,
    AuditEvent,
    ChangeSet,
    EvidenceRecord,
    ExecutionOperation,
    ExecutionRun,
    ExtractionArtifact,
    IntelligenceResult,
    LLMProviderConfig,
    ModuleEntitySchema,
    ModuleRegistration,
    ProcessingEvent,
    ProcessingRun,
    SourceDocument,
    ValidationFinding,
)


@pytest.fixture()
def stores() -> SQLStores:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    ensure_core_schema(engine)
    Base.metadata.create_all(engine)
    s = SQLStores(engine)
    _seed_core(s)
    yield s
    Base.metadata.drop_all(engine)
    engine.dispose()


def _seed_core(stores: SQLStores) -> None:
    """Seed core tenant/user rows so DI FK constraints resolve."""
    with stores.engine.begin() as conn:
        for tid in ("tenant-a", "tenant-b"):
            conn.exec_driver_sql(
                f"INSERT OR IGNORE INTO tenants (id) VALUES ('{tid}')")
        for uid in ("user-1", "user-9"):
            conn.exec_driver_sql(
                f"INSERT OR IGNORE INTO users (id) VALUES ('{uid}')")


def _doc(doc_id="DOC-1", tenant="tenant-a", sha="sha-1", status="uploaded") -> SourceDocument:
    return SourceDocument(
        id=doc_id, tenant_id=tenant, uploaded_by="user-1",
        filename="cal.csv", mime_type="text/csv", size_bytes=42,
        sha256=sha, storage_key=f"{tenant}/{doc_id}.bin",
        status=status, created_at="2026-01-01T00:00:00+00:00",
    )


def _run(run_id="RUN-1", doc_id="DOC-1", tenant="tenant-a", run_number=1) -> ProcessingRun:
    return ProcessingRun(
        id=run_id, document_id=doc_id, tenant_id=tenant,
        run_number=run_number, pipeline_version="1.0", status="pending",
        stages={}, error_code=None,
        started_at="2026-01-01T00:00:00+00:00", completed_at=None,
    )


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------
class TestDocumentsStore:
    def test_add_and_get(self, stores):
        d = _doc()
        stores.documents.add(d)
        out = stores.documents.get("DOC-1")
        assert out is not None
        assert out.filename == "cal.csv"
        assert out.status == "uploaded"

    def test_duplicate_id_rejected(self, stores):
        stores.documents.add(_doc())
        with pytest.raises(StoreError):
            stores.documents.add(_doc())

    def test_duplicate_sha_rejected(self, stores):
        stores.documents.add(_doc(sha="sha-X"))
        with pytest.raises(StoreError):
            stores.documents.add(_doc(doc_id="DOC-2", sha="sha-X"))

    def test_find_by_sha256(self, stores):
        stores.documents.add(_doc(sha="sha-9"))
        found = stores.documents.find_by_sha256("sha-9")
        assert found is not None and found.id == "DOC-1"
        assert stores.documents.find_by_sha256("nope") is None

    def test_list_by_tenant(self, stores):
        stores.documents.add(_doc(doc_id="DOC-1", tenant="tenant-a", sha="sha-a"))
        stores.documents.add(_doc(doc_id="DOC-2", tenant="tenant-b", sha="sha-b"))
        assert len(stores.documents.list_by_tenant("tenant-a")) == 1
        assert len(stores.documents.list_by_tenant("tenant-b")) == 1

    def test_find_in_tenant(self, stores):
        stores.documents.add(_doc(sha="sha-T", tenant="tenant-a"))
        found = stores.documents.find_in_tenant("tenant-a", "sha-T")
        assert found is not None
        assert stores.documents.find_in_tenant("tenant-b", "sha-T") is None

    def test_update_status(self, stores):
        stores.documents.add(_doc())
        stores.documents.update_status("DOC-1", "processing")
        assert stores.documents.get("DOC-1").status == "processing"
        with pytest.raises(StoreError):
            stores.documents.update_status("MISSING", "x")

    def test_count(self, stores):
        assert stores.documents.count() == 0
        stores.documents.add(_doc())
        assert stores.documents.count() == 1


# ---------------------------------------------------------------------------
# Processing runs
# ---------------------------------------------------------------------------
class TestProcessingRunsStore:
    def test_add_get(self, stores):
        stores.documents.add(_doc())
        stores.runs.add(_run())
        run = stores.runs.get("RUN-1")
        assert run is not None and run.document_id == "DOC-1"

    def test_list_by_document(self, stores):
        stores.documents.add(_doc())
        stores.runs.add(_run("RUN-1", run_number=1))
        stores.runs.add(_run("RUN-2", run_number=2))
        assert len(stores.runs.list_by_document("DOC-1")) == 2

    def test_list_by_tenant(self, stores):
        stores.documents.add(_doc(doc_id="DOC-1", tenant="tenant-a", sha="sha-a"))
        stores.documents.add(_doc(doc_id="DOC-2", tenant="tenant-b", sha="sha-b"))
        stores.runs.add(_run("RUN-1", run_number=1, tenant="tenant-a"))
        stores.runs.add(_run("RUN-2", doc_id="DOC-2", run_number=1, tenant="tenant-b"))
        assert len(stores.runs.list_by_tenant("tenant-a")) == 1

    def test_next_run_number(self, stores):
        stores.documents.add(_doc())
        stores.runs.add(_run("RUN-1"))
        assert stores.runs.next_run_number("DOC-1") == 2
        assert stores.runs.next_run_number("DOC-empty") == 1

    def test_update_stage(self, stores):
        stores.documents.add(_doc())
        stores.runs.add(_run())
        stores.runs.update_stage("RUN-1", "security_check", "complete")
        run = stores.runs.get("RUN-1")
        assert run.stages["security_check"]["status"] == "complete"
        with pytest.raises(StoreError):
            stores.runs.update_stage("MISSING", "x", "y")

    def test_complete(self, stores):
        stores.documents.add(_doc())
        stores.runs.add(_run())
        stores.runs.complete("RUN-1", "failed", "MALWARE_DETECTED")
        run = stores.runs.get("RUN-1")
        assert run.status == "failed"
        assert run.error_code == "MALWARE_DETECTED"
        assert run.completed_at is not None


# ---------------------------------------------------------------------------
# Extraction artifacts
# ---------------------------------------------------------------------------
class TestExtractionArtifactsStore:
    def _art(self, stores, art_id="ART-1", run_id="RUN-1") -> ExtractionArtifact:
        return ExtractionArtifact(
            id=art_id, processing_run_id=run_id, document_id="DOC-1",
            page_number=1, artifact_type="text", content="hello",
            content_hash="h-1",
        )

    def test_add_get(self, stores):
        a = self._art(stores)
        stores.extraction.add(a)
        out = stores.extraction.get("ART-1")
        assert out is not None and out.content == "hello"

    def test_list_by_run(self, stores):
        stores.extraction.add(self._art(stores, art_id="ART-1", run_id="RUN-1"))
        stores.extraction.add(self._art(stores, art_id="ART-2", run_id="RUN-2"))
        assert len(stores.extraction.list_by_run("RUN-1")) == 1
        assert len(stores.extraction.list_by_run("RUN-2")) == 1
        assert len(stores.extraction.list_by_run("RUN-9")) == 0
        assert stores.extraction.count() == 2
        stores.extraction.add(self._art(stores, art_id="ART-3", run_id="RUN-3"))
        assert len(stores.extraction.list_by_run("RUN-3")) == 1

    def test_count(self, stores):
        assert stores.extraction.count() == 0
        stores.extraction.add(self._art(stores, art_id="ART-C1", run_id="RUN-1"))
        assert stores.extraction.count() == 1


# ---------------------------------------------------------------------------
# Intelligence results
# ---------------------------------------------------------------------------
class TestIntelligenceResultsStore:
    def test_add_get_list(self, stores):
        r = IntelligenceResult(
            id="IR-1", processing_run_id="RUN-1", document_id="DOC-1",
            provider="openai", model="gpt-x", prompt_version="1.0",
            task="document.classify", result_json={"document_type": "pdf"},
            status="completed",
        )
        stores.intelligence.add(r)
        out = stores.intelligence.get("IR-1")
        assert out is not None and out.result_json["document_type"] == "pdf"
        assert len(stores.intelligence.list_by_run("RUN-1")) == 1
        assert stores.intelligence.count() == 1


# ---------------------------------------------------------------------------
# Validation findings
# ---------------------------------------------------------------------------
class TestValidationFindingsStore:
    def _f(self, fid="VF-1", severity="critical") -> ValidationFinding:
        return ValidationFinding(
            id=fid, processing_run_id="RUN-1", document_id="DOC-1",
            rule_id="required_field_missing", severity=severity,
            field_path=".name", result="fail", message="missing",
        )

    def test_add_list_by_run(self, stores):
        stores.validation.add(self._f())
        assert len(stores.validation.list_by_run("RUN-1")) == 1
        assert len(stores.validation.list_by_document("DOC-1")) == 1

    def test_has_blocking(self, stores):
        stores.validation.add(self._f("VF-1", severity="critical"))
        assert stores.validation.has_blocking("RUN-1") is True
        stores.validation.add(
            ValidationFinding(
                id="VF-2", processing_run_id="RUN-1", document_id="DOC-1",
                rule_id="r", severity="info", field_path="", result="pass",
                message="ok",
            ))
        assert stores.validation.has_blocking("RUN-2") is False


# ---------------------------------------------------------------------------
# Change sets
# ---------------------------------------------------------------------------
class TestChangeSetsStore:
    def _cs(self, stores, cs_id="CS-1", op_id="OP-1") -> ChangeSet:
        from document_intelligence.contracts import ProposedOperation
        op = ProposedOperation(
            id=op_id, change_set_id=cs_id, target_module="academic",
            target_entity="academic_event", operation_type="create",
            target_id=None, before_json=None,
            after_json={"name": "X"}, evidence_refs=[],
        )
        cs = ChangeSet(
            id=cs_id, document_id="DOC-1", tenant_id="tenant-a",
            target_module="academic", version=1, status="draft",
            operations=[op], snapshot_hash="hash-1", created_by="user-1",
            created_at="2026-01-01T00:00:00+00:00",
        )
        return cs

    def test_add_and_get(self, stores):
        cs = self._cs(stores)
        stores.documents.add(_doc())
        stores.change_sets.add(cs)
        out = stores.change_sets.get("CS-1")
        assert out is not None
        assert out.operations[0].after_json == {"name": "X"}
        assert out.version == 1

    def test_latest_for_document(self, stores):
        stores.documents.add(_doc())
        cs = self._cs(stores)
        stores.change_sets.add(cs)
        latest = stores.change_sets.latest_for_document("DOC-1")
        assert latest is not None and latest.id == "CS-1"
        assert stores.change_sets.latest_for_document("DOC-404") is None

    def test_list_by_tenant(self, stores):
        stores.documents.add(_doc(doc_id="DOC-1", tenant="tenant-a", sha="sha-a"))
        stores.documents.add(_doc(doc_id="DOC-2", tenant="tenant-b", sha="sha-b"))
        stores.change_sets.add(self._cs(stores, "CS-1", "OP-1"))
        cs2 = self._cs(stores, "CS-2", "OP-2")
        cs2.document_id = "DOC-2"
        cs2.tenant_id = "tenant-b"
        stores.change_sets.add(cs2)
        assert len(stores.change_sets.list_by_tenant("tenant-a")) == 1
        assert len(stores.change_sets.list_by_tenant("tenant-b")) == 1
        assert len(stores.change_sets.list_by_tenant("tenant-a", status="draft")) == 1

    def test_get_operation(self, stores):
        stores.documents.add(_doc())
        stores.change_sets.add(self._cs(stores))
        found = stores.change_sets.get_operation("OP-1")
        assert found is not None and found.id == "CS-1"

    def test_mark_executed(self, stores):
        stores.documents.add(_doc())
        stores.change_sets.add(self._cs(stores))
        stores.change_sets.mark_executed("CS-1", partial=True)
        assert stores.change_sets.get("CS-1").status == "partially_executed"
        with pytest.raises(StoreError):
            stores.change_sets.mark_executed("MISSING")


# ---------------------------------------------------------------------------
# Approvals
# ---------------------------------------------------------------------------
class TestApprovalsStore:
    def _ap(self, ap_id="APR-1", approver="user-9") -> ApprovalRequest:
        return ApprovalRequest(
            id=ap_id, change_set_id="CS-1", change_set_version=1,
            snapshot_hash="hash-1", approver_id=approver,
            policy_version="1", decision="pending", decided_at=None,
        )

    def test_add_get(self, stores):
        ap = self._ap()
        stores.approvals.add(ap)
        out = stores.approvals.get("APR-1")
        assert out is not None and out.decision == "pending"

    def test_list_for_change_set(self, stores):
        stores.approvals.add(self._ap("APR-1", approver="user-9"))
        # The unique constraint is (change_set_id, version, approver_id);
        # two approvals for the same CS version require distinct approvers.
        stores.approvals.add(self._ap("APR-2", approver="user-1"))
        assert len(stores.approvals.list_for_change_set("CS-1")) == 2

    def test_count(self, stores):
        assert stores.approvals.count() == 0
        stores.approvals.add(self._ap())
        assert stores.approvals.count() == 1


# ---------------------------------------------------------------------------
# Executions
# ---------------------------------------------------------------------------
class TestExecutionsStore:
    def _er(self, exec_id="EXEC-1") -> ExecutionRun:
        return ExecutionRun(
            id=exec_id, change_set_id="CS-1", change_set_version=1,
            snapshot_hash="hash-1", idempotency_key=exec_id,
            status="running", total_operations=1, succeeded=0,
            failed=0, skipped=0,
            started_at="2026-01-01T00:00:00+00:00", completed_at=None,
        )

    def _op(self, exec_id="EXEC-1") -> ExecutionOperation:
        return ExecutionOperation(
            id="EO-1", execution_run_id=exec_id, operation_id="OP-1",
            target_module="academic", target_entity="academic_event",
            operation_type="create", result="success", error_message=None,
            verified=True, before_hash=None, after_hash="h",
        )

    def test_add_run_get(self, stores):
        er = self._er()
        stores.executions.add_run(er)
        out = stores.executions.get_run("EXEC-1")
        assert out is not None and out.status == "running"

    def test_find_by_idempotency(self, stores):
        stores.executions.add_run(self._er())
        found = stores.executions.find_by_idempotency("EXEC-1")
        assert found is not None
        assert stores.executions.find_by_idempotency("nope") is None

    def test_operations(self, stores):
        stores.executions.add_run(self._er())
        stores.executions.add_operation(self._op())
        ops = stores.executions.list_operations("EXEC-1")
        assert len(ops) == 1 and ops[0].result == "success"

    def test_list_by_change_set(self, stores):
        stores.executions.add_run(self._er())
        assert len(stores.executions.list_by_change_set("CS-1")) == 1
        assert stores.executions.list_by_change_set("CS-9") == []
        assert stores.executions.count_runs() == 1


# ---------------------------------------------------------------------------
# Audit events
# ---------------------------------------------------------------------------
class TestAuditEventsStore:
    def _e(self, eid="AUD-1", tenant="tenant-a") -> AuditEvent:
        return AuditEvent(
            id=eid, event_type="document.uploaded",
            aggregate_type="document", aggregate_id="DOC-1",
            tenant_id=tenant, actor_id="user-1", actor_type="user",
            correlation_id="CORR-1", payload={"k": "v"},
            occurred_at="2026-01-01T00:00:00+00:00",
        )

    def test_emit_and_list_by_tenant(self, stores):
        stores.audit.emit(self._e("AUD-1"))
        stores.audit.emit(self._e("AUD-2", tenant="tenant-b"))
        assert len(stores.audit.list_by_tenant("tenant-a")) == 1
        assert len(stores.audit.list_by_tenant("tenant-b")) == 1

    def test_list_by_aggregate(self, stores):
        stores.audit.emit(self._e("AUD-1"))
        stores.audit.emit(self._e("AUD-2"))
        assert len(stores.audit.list_by_aggregate("document", "DOC-1")) == 2

    def test_last_event_and_count(self, stores):
        assert stores.audit.last_event() is None
        stores.audit.emit(self._e("AUD-1"))
        stores.audit.emit(self._e("AUD-2"))
        assert stores.audit.count() == 2
        # last_event is the most recent by occurred_at; both share a
        # timestamp here, so just assert it returns *some* event
        assert stores.audit.last_event() is not None


# ---------------------------------------------------------------------------
# Processing events
# ---------------------------------------------------------------------------
class TestProcessingEventsStore:
    def _e(self, eid="PE-1") -> ProcessingEvent:
        return ProcessingEvent(
            id=eid, document_id="DOC-1", processing_run_id="RUN-1",
            stage="security_check", status="running",
            message="start", occurred_at="2026-01-01T00:00:00+00:00",
        )

    def test_emit_and_lists(self, stores):
        stores.processing_events.emit(self._e("PE-1"))
        stores.processing_events.emit(self._e("PE-2"))
        assert len(stores.processing_events.list_by_document("DOC-1")) == 2
        assert len(stores.processing_events.list_by_run("RUN-1")) == 2
        assert stores.processing_events.count() == 2
        assert stores.processing_events.last_event() is not None


# ---------------------------------------------------------------------------
# Evidence
# ---------------------------------------------------------------------------
class TestEvidenceStore:
    def _ev(self, eid="EV-1") -> EvidenceRecord:
        return EvidenceRecord(
            id=eid, document_id="DOC-1", processing_run_id="RUN-1",
            page=1, table=0, row=0, col=0, original_text="x",
            normalized_value="X", extraction_method="extraction",
            field_path="t0.row0.name",
        )

    def test_add_get_lists(self, stores):
        stores.evidence.add(self._ev("EV-1"))
        out = stores.evidence.get("EV-1")
        assert out is not None and out.original_text == "x"
        assert len(stores.evidence.list_by_document("DOC-1")) == 1
        assert len(stores.evidence.list_by_run("RUN-1")) == 1
        assert stores.evidence.count() == 1


# ---------------------------------------------------------------------------
# Providers
# ---------------------------------------------------------------------------
class TestProvidersStore:
    def _p(self, pid="prov-openai") -> LLMProviderConfig:
        return LLMProviderConfig(
            provider_id=pid, name="OpenAI",
            endpoint_url="https://api.openai.com", api_key_ref="secrets/openai",
            default_model="gpt-x", status="configured",
        )

    def test_add_get_list(self, stores):
        stores.providers.add(self._p())
        out = stores.providers.get("prov-openai")
        assert out is not None and out.default_model == "gpt-x"
        assert "api_key_ref" not in out.to_dict()
        assert len(stores.providers.list()) == 1

    def test_set_status(self, stores):
        stores.providers.add(self._p())
        stores.providers.set_status("prov-openai", "healthy")
        assert stores.providers.get("prov-openai").status == "healthy"

    def test_count(self, stores):
        assert stores.providers.count() == 0
        stores.providers.add(self._p())
        assert stores.providers.count() == 1


# ---------------------------------------------------------------------------
# Module registry
# ---------------------------------------------------------------------------
class TestModuleRegistryStore:
    def test_register_and_get(self, stores):
        mod = ModuleRegistration(
            module="academic", version="1.0.0", description="events",
            entities=[ModuleEntitySchema(
                module="academic", entity="academic_event",
                description="events", schema_version=1,
                operations=["create", "update"],
                required_fields=["name", "startDate"],
                optional_fields=["location"],
                field_types={"name": "string", "startDate": "date",
                            "location": "string"},
            )],
        )
        stores.module_registry.register(mod)
        out = stores.module_registry.get("academic")
        assert out is not None
        assert out.entities[0].entity == "academic_event"
        assert out.entities[0].required_fields == ["name", "startDate"]
        assert out.entities[0].field_types["startDate"] == "date"
        assert stores.module_registry.count() == 1

    def test_find_entity(self, stores):
        mod = ModuleRegistration(
            module="tpo", version="1.0.0", description="",
            entities=[ModuleEntitySchema(
                module="tpo", entity="placement_drive", description="",
                schema_version=1, operations=["create"],
                required_fields=["companyName"], optional_fields=[],
                field_types={"companyName": "string"},
            )],
        )
        stores.module_registry.register(mod)
        ent = stores.module_registry.find_entity("tpo", "placement_drive")
        assert ent is not None and ent.entity == "placement_drive"
        assert stores.module_registry.find_entity("tpo", "nope") is None

    def test_list(self, stores):
        for m in ("academic", "tpo"):
            stores.module_registry.register(ModuleRegistration(
                module=m, version="1.0.0", description=""))
        assert len(stores.module_registry.list()) == 2
