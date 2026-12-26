"""Semantic field mapping tests.

Covers:
- LLM-assisted mapping returns proposals (mock provider)
- unregistered entity in LLM output is flagged for manual review
- no-provider path returns a manual-review result
- the POST /documents/:id/map endpoint returns proposals without creating
  a change set
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from web_app import app, STATE  # noqa: E402
from document_intelligence.contracts import LLMProviderConfig  # noqa: E402
from document_intelligence.llm import MockProvider  # noqa: E402
from document_intelligence.orchestrator import (  # noqa: E402
    DocumentIntelligenceOrchestrator,
)

TENANT = "bbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"


def _orch_with_mock(provider: MockProvider) -> DocumentIntelligenceOrchestrator:
    orch = DocumentIntelligenceOrchestrator()
    cfg = LLMProviderConfig(
        provider_id=provider.provider_id,
        name=provider.provider_id,
        endpoint_url="",
        api_key_ref="env:UOS_LLM_API_KEY",
        default_model="mock-1",
        status="configured",
    )
    orch.set_llm_provider(provider, cfg)
    return orch


def _upload_and_process(orch: DocumentIntelligenceOrchestrator,
                        data: bytes = b"name,startDate\nAlice,2027-01-01\n",
                        filename: str = "map.csv",
                        mime: str = "text/csv") -> str:
    up = orch.upload_document(
        tenant_id=TENANT, user_id="u1", filename=filename,
        data=data, mime_type=mime,
        context={"_file_data": data},
    )
    doc_id = up["document"]["id"]
    orch.start_processing_sync(doc_id, TENANT, "u1")
    return doc_id


def test_llm_assisted_mapping_returns_proposals():
    canned = {
        "document.classify": {
            "document_type": "academic_calendar",
            "candidate_modules": ["academic"],
        },
        "document.map_schema": {
            "mappings": [{
                "module": "academic",
                "entity": "academic_event",
                "operation": "create",
                "fields": {
                    "name": "Alice's mid-semester break",
                    "startDate": "2027-01-01",
                    "endDate": "2027-01-05",
                    "academicYear": "2026-2027",
                },
                "evidence": [{"ref": "table0.row0.name"}],
            }],
        },
    }
    orch = _orch_with_mock(MockProvider(canned))
    doc_id = _upload_and_process(orch)

    result = orch.map_document(doc_id, TENANT, target_module="academic")
    assert result["status"] == "proposed"
    ops = result["operations"]
    assert len(ops) == 1
    op = ops[0]
    assert op["target_module"] == "academic"
    assert op["target_entity"] == "academic_event"
    assert op["operation_type"] == "create"
    assert op["after_json"]["name"] == "Alice's mid-semester break"
    assert op["evidence_refs"] == ["table0.row0.name"]
    # No change set was created
    assert orch.stores.change_sets.count() == 0


def test_unregistered_entity_in_llm_output_is_flagged():
    canned = {
        "document.classify": {
            "document_type": "calendar",
            "candidate_modules": ["academic"],
        },
        "document.map_schema": {
            "mappings": [{
                "module": "academic",
                "entity": "totally_invented_entity",
                "operation": "create",
                "fields": {"name": "x"},
                "evidence": [],
            }],
        },
    }
    orch = _orch_with_mock(MockProvider(canned))
    doc_id = _upload_and_process(orch)

    result = orch.map_document(doc_id, TENANT, target_module="academic")
    assert result["status"] == "requires_manual_review"
    assert any("totally_invented_entity" in r for r in result["reasons"])


def test_unregistered_field_in_llm_output_is_flagged():
    canned = {
        "document.classify": {
            "document_type": "calendar",
            "candidate_modules": ["academic"],
        },
        "document.map_schema": {
            "mappings": [{
                "module": "academic",
                "entity": "academic_event",
                "operation": "create",
                "fields": {"name": "x", "inventedField": "y"},
                "evidence": [],
            }],
        },
    }
    orch = _orch_with_mock(MockProvider(canned))
    doc_id = _upload_and_process(orch)

    result = orch.map_document(doc_id, TENANT, target_module="academic")
    assert result["status"] == "requires_manual_review"
    assert any("inventedField" in r for r in result["reasons"])


def test_no_provider_path_returns_manual_review():
    orch = DocumentIntelligenceOrchestrator()
    assert not orch.llm.is_configured()
    doc_id = _upload_and_process(orch)

    result = orch.map_document(doc_id, TENANT, target_module="academic")
    assert result["status"] == "requires_manual_review"
    assert any("not configured" in r for r in result["reasons"])
    assert result["operations"] == []


# ---------------------------------------------------------------------------
# API endpoint
# ---------------------------------------------------------------------------
@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app)


def _login(client: TestClient, tenant: str = TENANT) -> str:
    r = client.post(
        "/api/v1/auth/login",
        json={"user_id": "u1", "tenant_id": tenant, "role": "admin"},
    )
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_map_endpoint_returns_proposals_and_does_not_create_change_set(client):
    from document_intelligence.contracts import LLMProviderConfig as LLMProviderConfig2
    orch = STATE.di_orchestrator
    cfg = LLMProviderConfig2(
        provider_id="mock", name="mock", endpoint_url="",
        api_key_ref="env:UOS_LLM_API_KEY", default_model="mock-1",
        status="configured",
    )
    orch.set_llm_provider(MockProvider({
        "document.classify": {
            "document_type": "calendar",
            "candidate_modules": ["academic"],
        },
        "document.map_schema": {
            "mappings": [{
                "module": "academic",
                "entity": "academic_event",
                "operation": "create",
                "fields": {
                    "name": "API mapping",
                    "startDate": "2027-01-01",
                    "endDate": "2027-01-05",
                    "academicYear": "2026-2027",
                },
                "evidence": [],
            }],
        },
    }), cfg)
    token = _login(client, TENANT)

    try:
        data = b"name,startDate\nAlice,2027-01-01\n"
        r = client.post(
            "/api/v1/intelligence/documents",
            files={"file": ("api-map.csv", data, "text/csv")},
            headers=_auth(token),
        )
        assert r.status_code == 200, r.text
        doc_id = r.json()["document"]["id"]
        client.post(
            f"/api/v1/intelligence/documents/{doc_id}/process/sync",
            headers=_auth(token),
        )

        before = orch.stores.change_sets.count()
        r = client.post(
            f"/api/v1/intelligence/documents/{doc_id}/map",
            json={"target_module": "academic"},
            headers=_auth(token),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"] == "proposed"
        assert len(body["operations"]) == 1
        assert body["operations"][0]["target_entity"] == "academic_event"
        after = orch.stores.change_sets.count()
        assert after == before  # no change set was created
    finally:
        orch.llm._provider = None  # noqa: SLF001
        orch.llm._config = None     # noqa: SLF001


def test_map_endpoint_unregistered_module_flagged(client):
    orch = STATE.di_orchestrator
    from document_intelligence.contracts import LLMProviderConfig as LLMProviderConfig2
    cfg = LLMProviderConfig2(
        provider_id="mock", name="mock", endpoint_url="",
        api_key_ref="env:UOS_LLM_API_KEY", default_model="mock-1",
        status="configured",
    )
    orch.set_llm_provider(MockProvider({
        "document.classify": {
            "document_type": "calendar",
            "candidate_modules": ["academic"],
        },
        "document.map_schema": {
            "mappings": [{
                "module": "not_a_real_module",
                "entity": "academic_event",
                "operation": "create",
                "fields": {"name": "x"},
                "evidence": [],
            }],
        },
    }), cfg)
    token = _login(client, TENANT)

    try:
        data = b"a\n1\n"
        r = client.post(
            "/api/v1/intelligence/documents",
            files={"file": ("map2.csv", data, "text/csv")},
            headers=_auth(token),
        )
        doc_id = r.json()["document"]["id"]
        client.post(
            f"/api/v1/intelligence/documents/{doc_id}/process/sync",
            headers=_auth(token),
        )

        r = client.post(
            f"/api/v1/intelligence/documents/{doc_id}/map",
            json={"target_module": "academic"},
            headers=_auth(token),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        # candidate_modules from the mock is filtered to registered modules
        # and "not_a_real_module" in mappings gets flagged
        assert body["status"] == "requires_manual_review"
        assert any("not_a_real_module" in reason
                   for reason in body["reasons"])
    finally:
        orch.llm._provider = None  # noqa: SLF001
        orch.llm._config = None     # noqa: SLF001
