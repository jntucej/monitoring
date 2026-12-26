"""Adapter integration tests for module write adapters.

Covers:
- InMemoryModuleAdapter round-trip (create/update/delete/get)
- HTTPModuleAdapter with mocked opener returning 200/404/500
- ModuleWriteAdapterRegistry routes per (module, entity) correctly
- Registry falls back to in-memory when no explicit adapter registered
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Dict, Optional
from unittest import mock
from urllib.error import HTTPError

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.module_adapters import (  # noqa: E402
    AdapterHTTPError,
    HTTPModuleAdapter,
    InMemoryModuleAdapter,
    ModuleWriteAdapterRegistry,
)


def _make_store():
    from document_intelligence.execution import ModuleRecordStore
    return ModuleRecordStore()


# ---------------------------------------------------------------------------
# InMemoryModuleAdapter round-trip
# ---------------------------------------------------------------------------
def test_in_memory_adapter_create_update_delete_get():
    store = _make_store()
    adapter = InMemoryModuleAdapter(store)

    # create
    rid = adapter.create("test_mod", "test_entity", {"key": "val"})
    assert isinstance(rid, str)

    # get by record_id
    rec = adapter.get(rid)
    assert rec is not None
    assert rec["data"] == {"key": "val"}

    # update (with version)
    new_ver = adapter.update("test_mod", "test_entity", rid,
                             {"key": "new"}, expected_version=1)
    assert isinstance(new_ver, int)

    # delete
    ok = adapter.delete("test_mod", "test_entity", rid)
    assert ok is True

    # get after delete should be None
    rec3 = adapter.get(rid)
    assert rec3 is None


# ---------------------------------------------------------------------------
# ModuleWriteAdapterRegistry routing / fallback
# ---------------------------------------------------------------------------
def test_registry_register_and_route():
    registry = ModuleWriteAdapterRegistry()
    store = _make_store()
    inmem = InMemoryModuleAdapter(store)
    registry.register("my_mod", "my_entity", inmem)

    # create -> routes to registered adapter
    rid = registry.create("my_mod", "my_entity", {"field": 42})
    assert isinstance(rid, str)

    # get -> routes to registered adapter
    rec = registry.get(rid)
    assert rec is not None
    assert rec["data"] == {"field": 42}


def test_registry_falls_back_when_no_adapter():
    registry = ModuleWriteAdapterRegistry()
    # No explicit adapters registered; registry falls back to InMemory.
    rid = registry.create("any_mod", "any_entity", {"ok": True})
    assert isinstance(rid, str)
    rec = registry.get(rid)
    assert rec is not None
    assert rec["data"] == {"ok": True}


# ---------------------------------------------------------------------------
# HTTPModuleAdapter with mocked opener (urllib Request/urlopen style)
# ---------------------------------------------------------------------------
def _make_http_adapter():
    return HTTPModuleAdapter(module="test_mod",
                             base_url="http://test.local",
                             timeout_seconds=5)


def test_http_adapter_create_200(mocked_opener_200):
    adapter = _make_http_adapter()
    rid = adapter.create("test_mod", "test_entity", {"name": "test"})
    assert isinstance(rid, str)
    # Should have made one POST
    assert mocked_opener_200["called"]
    assert mocked_opener_200["method"] == "POST"


def test_http_adapter_delete_404_returns_false(mocked_opener_404):
    adapter = _make_http_adapter()
    result = adapter.delete("test_mod", "test_entity", "nonexistent-id")
    assert result is False
    assert mocked_opener_404["method"] == "DELETE"


def test_http_adapter_update_500_raises(mocked_opener_500):
    adapter = _make_http_adapter()
    with pytest.raises(AdapterHTTPError):
        adapter.update("test_mod", "test_entity", "id", {"x": 1},
                       expected_version=1)


# ---------------------------------------------------------------------------
# Fixtures: mocked openers (urllib Request/urlopen style)
# ---------------------------------------------------------------------------
@pytest.fixture
def mocked_opener_200():
    recorded: Dict[str, Any] = {}

    class FakeResponse:
        def __init__(self, status: int, body: bytes):
            self.status = status
            self._body = body

        def read(self) -> bytes:
            return self._body

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    def fake_urlopen(req: Any, *args, **kwargs) -> "FakeResponse":
        recorded["called"] = True
        recorded["method"] = req.get_method()
        recorded["url"] = req.full_url
        recorded["data"] = req.data
        if req.data is not None:
            body_obj = {"record_id": "rid-123", "data": json.loads(req.data)}
        else:
            body_obj = {}
        return FakeResponse(200, json.dumps(body_obj).encode())

    with mock.patch("document_intelligence.module_adapters.urlopen",
                    side_effect=fake_urlopen):
        yield recorded


@pytest.fixture
def mocked_opener_404():
    recorded: Dict[str, Any] = {}

    def fake_urlopen(req: Any, *args, **kwargs):
        recorded["method"] = req.get_method()
        raise HTTPError(req.full_url, 404, b"Not Found", None, None)

    with mock.patch("document_intelligence.module_adapters.urlopen",
                    side_effect=fake_urlopen):
        yield recorded


@pytest.fixture
def mocked_opener_500():
    def fake_urlopen(req: Any, *args, **kwargs):
        raise HTTPError(req.full_url, 500, b"Internal Server Error",
                        None, None)

    with mock.patch("document_intelligence.module_adapters.urlopen",
                    side_effect=fake_urlopen):
        yield
