"""Live LLM end-to-end test for the document intelligence lifecycle.

Unlike `test_document_intelligence_e2e.py` (which asserts `llm_blocked=True`
with no provider configured), this test configures a real
`OpenAICompatibleProvider` from `services/document_intelligence/llm_config.json`
and drives the full pipeline:

  1. provider loads from config (skip if config file missing)
  2. provider health check (skip if endpoint unreachable)
  3. CSV document uploaded via API
  4. processing triggers a real LLM classification call
  5. classification stored in the intelligence results store
  6. change set → submit → approve → execute → independent verification
"""
from __future__ import annotations

import io
import json
import os
import sys
from pathlib import Path

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[1]
_SERVICE_DIRS = (_REPO_ROOT / "services",)
for p in _SERVICE_DIRS:
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from document_intelligence.provider_config import (
    OpenAICompatibleProvider,
    provider_config_dict,
)

_CONFIG_PATH = _REPO_ROOT / "services" / "document_intelligence" / "llm_config.json"

# ---------------------------------------------------------------------------
# Skip guards (module level, run before fixtures spin up the app)
# ---------------------------------------------------------------------------
_config: dict = {}
if _CONFIG_PATH.exists():
    try:
        _config = json.loads(_CONFIG_PATH.read_text())
    except (json.JSONDecodeError, OSError):
        _config = {}

# Allow running with an explicit override config.
_env_cfg = os.environ.get("UOS_LLM_CONFIG_FILE", "").strip()
if _env_cfg:
    try:
        _config = json.loads(Path(_env_cfg).read_text())
    except (OSError, json.JSONDecodeError):
        _config = {}

provider = None
if _config:
    try:
        provider = OpenAICompatibleProvider(
            base_url=_config["base_url"],
            model=_config["model"],
            api_key=_config.get("api_key", ""),
            provider_id=_config.get("provider_id", "openai_compatible"),
            timeout_seconds=float(_config.get("timeout_seconds", 120)),
            max_tokens=int(_config.get("max_tokens", 4096)),
        )
    except (KeyError, TypeError, ValueError):
        provider = None

# Health check → skip if endpoint unreachable
_healthy = False
if provider is not None:
    import asyncio
    try:
        health = asyncio.run(provider.health_check())
        _healthy = health.status in ("healthy", "degraded")
    except Exception:
        _healthy = False

if not _config:
    skip_reason = "llm_config.json not found"
elif provider is None:
    skip_reason = "llm_config.json malformed"
elif not _healthy:
    skip_reason = f"LLM endpoint unreachable ({provider._base_url})"
else:
    skip_reason = ""


def _skip(fn):
    """Conditional skip: skips with reason if _config is unavailable."""
    if skip_reason:
        return pytest.mark.skip(reason=skip_reason)(fn)
    return fn


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------
@pytest.fixture(autouse=True)
def _reset_di_state():
    """Clean DI stores + wire the live provider before each test."""
    from web_app import app, STATE
    orch = STATE.di_orchestrator
    stores = orch.stores
    stores.documents._docs.clear()
    stores.documents._sha_index.clear()
    stores.runs._runs.clear()
    stores.extraction._items.clear()
    stores.intelligence._items.clear()
    stores.validation._items.clear()
    stores.change_sets._items.clear()
    stores.change_sets._by_doc.clear()
    stores.change_sets._by_operation.clear()
    stores.approvals._items.clear()
    stores.approvals._by_change_set.clear()
    stores.executions._runs.clear()
    stores.executions._ops.clear()
    stores.executions._idempotency.clear()
    stores.audit._events.clear()
    stores.processing_events._events.clear()
    stores.evidence._items.clear()
    orch.module_records._records.clear()
    orch.module_records._record_versions.clear()
    STATE.sessions.clear()
    # Wire the live provider into the gateway
    orch.set_llm_provider(provider, provider_config_dict(provider))
    yield


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    from web_app import app
    return TestClient(app)


def _login(client, user_id="admin-1", tenant_id="test-tenant", role="admin"):
    r = client.post(
        "/api/v1/auth/login",
        json={"user_id": user_id, "tenant_id": tenant_id, "role": role},
    )
    assert r.status_code == 200, f"login failed: {r.text}"
    return r.json()["token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# (1) Provider loads correctly
# ---------------------------------------------------------------------------
@_skip
def test_provider_loads_from_config():
    from document_intelligence.provider_config import load_provider_config
    loaded = load_provider_config()
    assert loaded is not None, "load_provider_config returned None"
    assert isinstance(loaded.provider_id, str)
    assert loaded.provider_id == _config.get("provider_id", "openai_compatible")


@_skip
def test_provider_health():
    import asyncio
    health = asyncio.run(provider.health_check())
    assert health.status in ("healthy", "degraded"), (
        f"provider health: {health.status} {health.error}"
    )


# ---------------------------------------------------------------------------
# (2)-(5) Full lifecycle with live LLM
# ---------------------------------------------------------------------------
@_skip
def test_full_lifecycle_with_live_llm(client):
    from web_app import STATE
    token = _login(client, "admin-1", "tenant-live-llm", role="admin")
    headers = _auth(token)

    # -- (2) Upload CSV -------------------------------------------------------
    csv_data = (
        b"event,start_date,end_date,academic_year\n"
        b"Semester Examination,2027-03-15,2027-03-28,2027-2028\n"
    )
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("academic_calendar.csv", io.BytesIO(csv_data), "text/csv")},
        headers=headers,
    )
    assert r.status_code == 200, f"upload failed: {r.text}"
    doc = r.json()["document"]
    doc_id = doc["id"]

    # -- (3) Trigger processing → live LLM classification ----------------------
    r = client.post(f"/api/v1/intelligence/documents/{doc_id}/process/sync", headers=headers)
    assert r.status_code == 200, f"processing failed: {r.text}"
    result = r.json()
    run = result["run"]
    assert run["status"] == "completed", f"run status: {run['status']}"
    assert result.get("llm_blocked") is False, (
        f"LLM should NOT be blocked with a live provider: {result}"
    )

    # -- (4) Classification stored in the intelligence results store -----------
    orch = STATE.di_orchestrator
    llm_results = orch.stores.intelligence.list_by_run(run["id"])
    assert len(llm_results) == 1, (
        f"expected 1 intelligence result, got {len(llm_results)}"
    )
    res = llm_results[0]
    assert res.task == "document.classify"
    assert res.status == "completed"
    assert res.provider == provider.provider_id
    parsed = res.result_json
    assert "document_type" in parsed, f"classification missing: {parsed}"
    assert isinstance(parsed.get("candidate_modules"), list)

    # -- (5) Change set → approve → execute → independent verification ---------
    ops = [{
        "target_entity": "academic_event",
        "operation_type": "create",
        "target_id": None,
        "before_json": None,
        "after_json": {
            "name": "Semester Examination",
            "startDate": "2027-03-15",
            "endDate": "2027-03-28",
            "academicYear": "2027-2028",
            "category": "exam",
        },
        "evidence_refs": ["EV-page1-row1"],
    }]
    r = client.post(
        "/api/v1/intelligence/change-sets",
        json={"document_id": doc_id, "target_module": "academic", "operations": ops},
        headers=headers,
    )
    assert r.status_code == 200, f"change-set create failed: {r.text}"
    cs_id = r.json()["change_set"]["id"]

    r = client.post(f"/api/v1/intelligence/change-sets/{cs_id}/submit", headers=headers)
    assert r.status_code == 200, f"submit failed: {r.text}"

    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/request-approval",
        json={"approver_id": "approver-1", "approver_role": "admin"},
        headers=headers,
    )
    assert r.status_code == 200, f"request-approval failed: {r.text}"
    approval_id = r.json()["id"]

    r = client.post(
        f"/api/v1/intelligence/approvals/{approval_id}/approve",
        headers=headers,
    )
    assert r.status_code == 200, f"approve failed: {r.text}"
    assert r.json()["decision"] == "approved"

    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/execute",
        json={},
        headers=headers,
    )
    assert r.status_code == 200, f"execute failed: {r.text}"
    exec_data = r.json()
    exec_run = exec_data["execution"]
    assert exec_run["status"] == "completed", f"execution: {exec_run['status']}"
    assert exec_run["succeeded"] == 1 and exec_run["failed"] == 0
    verification = exec_data["verification"]
    assert all(op["verified"] for op in verification["results"]), \
        f"verification failed: {verification}"

    # Independent verification: re-read the module record store
    records = orch.module_records.list_by_module("academic", "academic_event")
    assert len(records) == 1, f"expected 1 record, got {len(records)}"
    data = records[0]["data"]
    assert data["name"] == "Semester Examination"
    assert data["startDate"] == "2027-03-15"
    assert data["endDate"] == "2027-03-28"
    assert data["academicYear"] == "2027-2028"
