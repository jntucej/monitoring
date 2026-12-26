"""Tests for module write adapters (module_adapters.py).

Covers:
- InMemoryModuleAdapter (delegation to ModuleRecordStore)
- HTTPModuleAdapter (against a local stub HTTP server)
- PostgresModuleAdapter (against SQLite in-memory)
- ModuleWriteAdapterRegistry routing and fallback
"""
from __future__ import annotations

import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional
from unittest.mock import MagicMock

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

_REPO_ROOT = Path(__file__).resolve().parents[2]
for p in (_REPO_ROOT / "services",):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from document_intelligence.module_adapters import (
    HTTPModuleAdapter,
    InMemoryModuleAdapter,
    ModuleWriteAdapterRegistry,
    PostgresModuleAdapter,
    bind_entity,
    _default_secret_resolver,
)
from document_intelligence.execution import ModuleRecordStore


# ---------------------------------------------------------------------------
# In-memory adapter
# ---------------------------------------------------------------------------
class TestInMemoryModuleAdapter:
    def test_full_crud(self):
        store = ModuleRecordStore()
        adapter = InMemoryModuleAdapter(store)
        rid = adapter.create("academic", "academic_event",
                              {"name": "Mid-terms"})
        rec = adapter.get(rid)
        assert rec is not None and rec["data"]["name"] == "Mid-terms"
        adapter.update("academic", "academic_event", rid, {"name": " Finals"})
        assert adapter.get(rid)["data"]["name"] == " Finals"
        assert adapter.get_version(rid) == 2
        assert len(adapter.list_by_module("academic", "academic_event")) == 1
        assert adapter.delete("academic", "academic_event", rid) is True
        assert adapter.get(rid) is None

    def test_optimistic_concurrency(self):
        store = ModuleRecordStore()
        adapter = InMemoryModuleAdapter(store)
        rid = adapter.create("academic", "academic_event", {"a": 1})
        with pytest.raises(Exception):
            adapter.update("academic", "academic_event", rid, {"a": 2},
                           expected_version=99)


# ---------------------------------------------------------------------------
# HTTP adapter against a stub server
# ---------------------------------------------------------------------------
class _StubHandler(BaseHTTPRequestHandler):
    """Minimal REST stub for a module API with version tracking."""

    def log_message(self, *args):  # silence
        pass

    def _send(self, code: int, body: Optional[Dict] = None):
        payload = json.dumps(body or {}).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        parts = [p for p in self.path.split("/") if p]
        # /module/entity            → list
        # /module/entity/{id}        → get
        if len(parts) == 2:
            records = self.server.records  # type: ignore[attr-defined]
            self._send(200, {"items": [
                {"record_id": r["record_id"], "data": r["data"],
                 "version": r["version"]}
                for r in records.values() if r["entity"] == parts[1]
            ]})
        elif len(parts) == 3:
            records = self.server.records  # type: ignore[attr-defined]
            rec = records.get(parts[2])
            if rec is None:
                self._send(404)
                return
            self._send(200, {
                "record_id": rec["record_id"],
                "data": rec["data"],
                "version": rec["version"],
            })
        else:
            self._send(404)

    def do_POST(self):
        parts = [p for p in self.path.split("/") if p]
        length = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(length) or b"{}")
        records = self.server.records  # type: ignore[attr-defined]
        rid = body.get("record_id") or f"rec-{len(records) + 1}"
        records[rid] = {
            "record_id": rid, "data": body.get("data", {}),
            "version": 1, "entity": parts[1] if len(parts) > 1 else "",
        }
        self._send(201, {"record_id": rid, "version": 1})

    def do_PATCH(self):
        parts = [p for p in self.path.split("/") if p]
        length = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(length) or b"{}")
        records = self.server.records  # type: ignore[attr-defined]
        rec = records.get(parts[2])
        if rec is None:
            self._send(404)
            return
        expected = self.headers.get("X-Record-Version")
        if expected is not None and int(expected) != rec["version"]:
            self._send(409, {"error": "version conflict"})
            return
        rec["data"] = body
        rec["version"] += 1
        self._send(200, {"record_id": parts[2], "version": rec["version"]})

    def do_DELETE(self):
        parts = [p for p in self.path.split("/") if p]
        records = self.server.records  # type: ignore[attr-defined]
        if parts[2] in records:
            del records[parts[2]]
            self._send(200)
        else:
            self._send(404)


@pytest.fixture(scope="class")
def stub_server():
    server = HTTPServer(("127.0.0.1", 0), _StubHandler)
    server.records = {}  # type: ignore[attr-defined]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{server.server_address[1]}"
    server.shutdown()
    server.server_close()


class TestHTTPModuleAdapter:
    def _adapter(self, base_url: str, entity: str = "academic_event",
                 auth_ref: str = "") -> HTTPModuleAdapter:
        a = HTTPModuleAdapter(module="academic", base_url=base_url,
                              auth_ref=auth_ref)
        bind_entity(a, entity)
        return a

    def test_create_get_update_delete(self, stub_server):
        adapter = self._adapter(stub_server)
        rid = adapter.create("academic", "academic_event",
                             {"name": "Semester 1"})
        rec = adapter.get(rid)
        assert rec is not None and rec["data"]["name"] == "Semester 1"

        adapter.update("academic", "academic_event", rid,
                       {"name": "Semester 1 (revised)"})
        rec = adapter.get(rid)
        assert rec["data"]["name"] == "Semester 1 (revised)"

        assert adapter.delete("academic", "academic_event", rid) is True
        assert adapter.get(rid) is None
        assert adapter.delete("academic", "academic_event", rid) is False

    def test_version_conflict_detected(self, stub_server):
        adapter = self._adapter(stub_server)
        rid = adapter.create("academic", "academic_event", {"x": 1})
        # Force a mismatch: the stub tracks version=1; pass expected=5
        with pytest.raises(Exception):
            adapter.update("academic", "academic_event", rid, {"x": 2},
                           expected_version=5)

    def test_get_version_via_http(self, stub_server):
        adapter = self._adapter(stub_server)
        rid = adapter.create("academic", "academic_event", {"x": 1})
        assert adapter.get_version(rid) == 1
        adapter.update("academic", "academic_event", rid, {"x": 2})
        assert adapter.get_version(rid) == 2

    def test_list_by_module(self, stub_server):
        adapter = self._adapter(stub_server)
        adapter.create("academic", "academic_event", {"a": 1})
        items = adapter.list_by_module("academic", "academic_event")
        assert isinstance(items, list) and len(items) >= 1

    def test_auth_header_included(self, stub_server):
        import os
        os.environ["UOS_AUTH_TESTKEY"] = "token-123"
        try:
            adapter = self._adapter(stub_server, auth_ref="testkey")
            headers = adapter._headers()
            assert headers.get("Authorization") == "Bearer token-123"
        finally:
            del os.environ["UOS_AUTH_TESTKEY"]

    def test_default_secret_resolver_conventions(self):
        import os
        os.environ["UOS_AUTH_TESTKEY"] = "v1"
        try:
            assert _default_secret_resolver("testkey") == "v1"
        finally:
            del os.environ["UOS_AUTH_TESTKEY"]


# ---------------------------------------------------------------------------
# Postgres adapter (SQLite in-memory)
# ---------------------------------------------------------------------------
@pytest.fixture()
def module_table_engine():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TABLE module_records ("
            "id VARCHAR(64) PRIMARY KEY, "
            "module VARCHAR(128), "
            "entity VARCHAR(128), "
            "data TEXT, "
            "version INTEGER NOT NULL DEFAULT 1, "
            "created_at VARCHAR(64), "
            "updated_at VARCHAR(64))"
        ))
    yield engine
    engine.dispose()


class TestPostgresModuleAdapter:
    def _adapter(self, engine) -> PostgresModuleAdapter:
        return PostgresModuleAdapter(
            module="academic", entity="academic_event",
            table_name="module_records",
            session_factory=sessionmaker(bind=engine),
        )

    def test_full_crud(self, module_table_engine):
        adapter = self._adapter(module_table_engine)
        rid = adapter.create("academic", "academic_event", {"name": "Exam"})
        rec = adapter.get(rid)
        assert rec is not None and rec["data"]["name"] == "Exam"
        assert rec["version"] == 1

        adapter.update("academic", "academic_event", rid, {"name": "Exam2"})
        rec = adapter.get(rid)
        assert rec["data"]["name"] == "Exam2"
        assert rec["version"] == 2

        assert adapter.get_version(rid) == 2
        items = adapter.list_by_module("academic", "academic_event")
        assert len(items) == 1

        assert adapter.delete("academic", "academic_event", rid) is True
        assert adapter.get(rid) is None
        assert adapter.delete("academic", "academic_event", rid) is False

    def test_optimistic_concurrency(self, module_table_engine):
        adapter = self._adapter(module_table_engine)
        rid = adapter.create("academic", "academic_event", {"x": 1})
        with pytest.raises(Exception):
            adapter.update("academic", "academic_event", rid, {"x": 2},
                           expected_version=99)

    def test_update_missing_record(self, module_table_engine):
        adapter = self._adapter(module_table_engine)
        with pytest.raises(Exception):
            adapter.update("academic", "academic_event", "nope", {"x": 1})


# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------
class TestModuleWriteAdapterRegistry:
    def test_fallback_to_in_memory(self):
        reg = ModuleWriteAdapterRegistry()
        rid = reg.create("academic", "academic_event", {"name": "X"})
        rec = reg.get(rid)
        assert rec is not None and rec["data"]["name"] == "X"

    def test_register_inmemory_adapter(self):
        store = ModuleRecordStore()
        reg = ModuleWriteAdapterRegistry(
            fallback=InMemoryModuleAdapter(store))
        rid = reg.create("tpo", "placement_drive", {"companyName": "ACME"})
        assert reg.list_by_module("tpo", "placement_drive")
        assert reg.get_version(rid) == 1

    def test_route_by_module_entity(self, stub_server):
        reg = ModuleWriteAdapterRegistry()
        reg.register_http("academic", "academic_event", stub_server)
        rid = reg.create("academic", "academic_event", {"n": 1})
        rec = reg.get(rid)
        assert rec is not None and rec["data"]["n"] == 1

    def test_register_postgres_requires_session_factory(self):
        reg = ModuleWriteAdapterRegistry()
        with pytest.raises(RuntimeError):
            reg.register_postgres("academic", "academic_event",
                                  "module_records")

    def test_postgres_routing(self, module_table_engine):
        reg = ModuleWriteAdapterRegistry(
            session_factory=sessionmaker(bind=module_table_engine))
        reg.register_postgres("academic", "academic_event",
                              "module_records")
        rid = reg.create("academic", "academic_event", {"a": 1})
        assert reg.get(rid) is not None
        assert reg.get_version(rid) == 1

    def test_config_driven_http(self, stub_server):
        reg = ModuleWriteAdapterRegistry(
            adapter_config={
                "academic.academic_event": {
                    "kind": "http", "base_url": stub_server,
                }
            })
        rid = reg.create("academic", "academic_event", {"cfg": True})
        assert reg.get(rid) is not None

    def test_llm_never_writes_directly(self):
        """The registry surface contains no SQL execution of LLM output.

        Only create/update/delete with explicit module/entity + data;
        there is no ``execute_sql`` or similar passthrough."""
        reg = ModuleWriteAdapterRegistry()
        for attr in dir(reg):
            assert "execute_sql" not in attr
            assert "raw_sql" not in attr


# ---------------------------------------------------------------------------
# End-to-end: execution engine through real adapters
# ---------------------------------------------------------------------------
class TestExecutionThroughAdapters:
    def _build(self, records: ModuleRecordStore):
        from document_intelligence.stores import DocumentIntelligenceStores
        from document_intelligence.orchestrator import (
            DocumentIntelligenceOrchestrator,
        )
        o = DocumentIntelligenceOrchestrator(
            stores=DocumentIntelligenceStores(),
            module_records=records,
        )
        return o

    def test_approved_changeset_executes_via_adapter(self):
        records = ModuleRecordStore()
        o = self._build(records)
        # Drive the full pipeline with a CSV upload → change set → approval
        up = o.upload_document(
            "tenant-a", "user-1", "cal.csv",
            b"name,startDate,endDate,academicYear\n"
            b"Mid-terms,2026-03-01,2026-03-10,2026-2027\n",
            "text/csv",
        )
        doc_id = up["document"]["id"]
        proc = o.start_processing_sync(doc_id, tenant_id="tenant-a", user_id="user-1")
        assert proc["run"]["status"] == "completed"

        change = o.map_and_create_change_set(
            doc_id, tenant_id="tenant-a", user_id="user-1",
            target_module="academic",
            operations=[
                {"target_entity": "academic_event", "operation_type": "create",
                 "after_json": {"name": "Mid-terms",
                                "startDate": "2026-03-01",
                                "endDate": "2026-03-10",
                                "academicYear": "2026-2027"}},
            ],
        )
        assert change["blocking_findings"] == 0
        cs_id = change["change_set"]["id"]
        o.submit_change_set(cs_id, tenant_id="tenant-a", user_id="user-1")
        ap = o.request_approval(
            cs_id, tenant_id="tenant-a", approver_id="admin-1",
            approver_role="admin", submitter_id="user-1")
        o.approve(ap["id"], tenant_id="tenant-a", approver_role="admin")

        execution = o.execute_change_set(cs_id, "tenant-a", "admin")
        assert execution["execution"]["status"] == "completed"
        assert execution["execution"]["succeeded"] == 1

        # Independent verification: the record exists in the module store
        created = records.list_by_module("academic", "academic_event")
        assert len(created) == 1
        assert created[0]["data"]["name"] == "Mid-terms"
