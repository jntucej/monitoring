"""Real module write adapters for the Document Intelligence engine.

The execution engine is the only authorised write path into UniversityOS
module data. This module provides concrete adapters that replace the in-memory
mock store for production deployments:

- :class:`ModuleAdapter` protocol: create/update/delete/get/get_version/list_by_module
- :class:`InMemoryModuleAdapter`: wraps :class:`ModuleRecordStore` for tests and
  development
- :class:`HTTPModuleAdapter`: calls a module's REST API, with per-record
  optimistic concurrency via an ``If-Match``/ETag-like version header
- :class:`PostgresModuleAdapter`: writes to module tables in the same Postgres
  database (used when the module's data lives in the UOS schema)
- :class:`ModuleWriteAdapterRegistry`: resolves an adapter by
  ``(module, entity)`` with a sensible fallback to an in-memory adapter

Design constraints
------------------
- Adapters never expose raw SQL to the LLM or to the document pipeline.
- Each adapter owns its transaction boundary; the execution engine only sees
  the high-level create/update/delete/get operations.
- ``auth_ref`` values are references into the secret store; the real token is
  resolved through a caller-supplied callable so no key is hardcoded here.
"""
from __future__ import annotations

import json
import os
import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional, Protocol, runtime_checkable

from urllib.error import HTTPError
from urllib.request import Request, urlopen

# ---------------------------------------------------------------------------
# Adapter protocol
# ---------------------------------------------------------------------------
@runtime_checkable
class ModuleAdapter(Protocol):
    """Interface consumed by the execution engine.

    The engine calls ``create`` / ``update`` / ``delete`` / ``get`` /
    ``get_version`` / ``list_by_module`` through this protocol. The
    in-memory :class:`ModuleRecordStore` already satisfies it, so the
    orchestrator can be constructed with either a record store or an
    adapter registry.
    """

    def create(self, module: str, entity: str, data: Dict[str, Any],
               record_id: Optional[str] = None) -> str: ...
    def update(self, module: str, entity: str, record_id: str,
               data: Dict[str, Any],
               expected_version: Optional[int] = None) -> int: ...
    def delete(self, module: str, entity: str, record_id: str) -> bool: ...
    def get(self, record_id: str) -> Optional[Dict[str, Any]]: ...
    def get_version(self, record_id: str) -> int: ...
    def list_by_module(self, module: str,
                       entity: Optional[str] = None) -> List[Dict[str, Any]]: ...


# ---------------------------------------------------------------------------
# In-memory adapter (wraps the existing ModuleRecordStore)
# ---------------------------------------------------------------------------
class InMemoryModuleAdapter:
    """Adapter that delegates to :class:`ModuleRecordStore`.

    This keeps the current test behaviour identical while satisfying the
    :class:`ModuleAdapter` protocol, so the execution engine can be
    pointed at it without modification."""

    def __init__(self, store: Any) -> None:
        self._store = store

    # The record store's method signatures already match the protocol;
    # re-export them so the adapter can be used where a ModuleAdapter is
    # expected.
    def create(self, module: str, entity: str, data: Dict[str, Any],
               record_id: Optional[str] = None) -> str:
        return self._store.create(module, entity, data, record_id)

    def update(self, module: str, entity: str, record_id: str,
               data: Dict[str, Any],
               expected_version: Optional[int] = None) -> int:
        return self._store.update(module, entity, record_id, data,
                                   expected_version=expected_version)

    def delete(self, module: str, entity: str, record_id: str) -> bool:
        return self._store.delete(module, entity, record_id)

    def get(self, record_id: str) -> Optional[Dict[str, Any]]:
        return self._store.get(record_id)

    def get_version(self, record_id: str) -> int:
        return self._store.get_version(record_id)

    def list_by_module(self, module: str,
                       entity: Optional[str] = None) -> List[Dict[str, Any]]:
        return self._store.list_by_module(module, entity)


# ---------------------------------------------------------------------------
# HTTP adapter
# ---------------------------------------------------------------------------
class HTTPModuleAdapter:
    """Adapter that writes to a module's REST API using stdlib HTTP.

    The module endpoint is expected to expose:

    - ``POST {base_url}/{module}/{entity}``          - create
    - ``PATCH {base_url}/{module}/{entity}/{id}``    - update
    - ``DELETE {base_url}/{module}/{entity}/{id}``   - delete
    - ``GET {base_url}/{module}/{entity}/{id}``      - read
    - ``GET {base_url}/{module}/{entity}``           - list

    Concurrency is handled with a version field on the record (``version``)
    sent as an ``X-Record-Version`` header on update. Modules that cannot
    report a version should accept the header and ignore it.
    """

    def __init__(
        self,
        module: str,
        base_url: str,
        auth_ref: str = "",
        timeout_seconds: float = 30.0,
        secret_resolver: Optional[Callable[[str], Optional[str]]] = None,
        opener: Optional[Callable[..., Any]] = None,
    ) -> None:
        self.module = module
        self.base_url = base_url.rstrip("/")
        self.auth_ref = auth_ref
        self.timeout = timeout_seconds
        self._secret_resolver = secret_resolver or _default_secret_resolver
        self._opener = opener or urlopen
        self._entity: Optional[str] = None

    # -- helpers -------------------------------------------------------------
    def _headers(self, version: Optional[int] = None) -> Dict[str, str]:
        headers: Dict[str, str] = {
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        if self.auth_ref:
            token = self._secret_resolver(self.auth_ref)
            if token:
                headers["Authorization"] = f"Bearer {token}"
        if version is not None:
            headers["X-Record-Version"] = str(version)
        return headers

    def _url(self, entity: str, record_id: Optional[str] = None) -> str:
        path = f"/{self.module}/{entity}"
        if record_id is not None:
            path = f"{path}/{record_id}"
        return f"{self.base_url}{path}"

    def _request(self, method: str, url: str, payload: Optional[Dict[str, Any]] = None,
                 version: Optional[int] = None) -> tuple[int, Any]:
        data = json.dumps(payload).encode() if payload is not None else None
        req = Request(url, data=data, method=method,
                      headers=self._headers(version))
        try:
            with self._opener(req, timeout=self.timeout) as resp:
                raw = resp.read()
                return resp.status, (json.loads(raw) if raw else None)
        except HTTPError as err:
            body = err.read()
            raise AdapterHTTPError(err.code,
                                   body.decode(errors="replace")) from err

    # -- protocol ------------------------------------------------------------
    def create(self, module: str, entity: str, data: Dict[str, Any],
               record_id: Optional[str] = None) -> str:
        record_id = record_id or f"{entity}_{uuid.uuid4().hex[:8]}"
        _, body = self._request(
            "POST", self._url(entity),
            {"record_id": record_id, "data": data,
             "module": module, "entity": entity},
        )
        body = body or {}
        return str(body.get("record_id", body.get("id", record_id)))

    def update(self, module: str, entity: str, record_id: str,
               data: Dict[str, Any],
               expected_version: Optional[int] = None) -> int:
        _, body = self._request("PATCH", self._url(entity, record_id),
                                data, version=expected_version)
        body = body or {}
        new_version = body.get("version")
        if new_version is None:
            new_version = (expected_version or 0) + 1
        return int(new_version)

    def delete(self, module: str, entity: str, record_id: str) -> bool:
        try:
            self._request("DELETE", self._url(entity, record_id))
            return True
        except AdapterHTTPError as err:
            if err.status == 404:
                return False
            raise

    def get(self, record_id: str) -> Optional[Dict[str, Any]]:
        entity = self._entity
        if entity is None:
            return None
        try:
            _, body = self._request("GET", self._url(entity, record_id))
        except AdapterHTTPError as err:
            if err.status == 404:
                return None
            raise
        return body

    def get_version(self, record_id: str) -> int:
        rec = self.get(record_id)
        if not rec:
            return 0
        return int(rec.get("version", (rec.get("data") or {}).get("version", 0)))

    def list_by_module(self, module: str,
                      entity: Optional[str] = None) -> List[Dict[str, Any]]:
        entity = entity or self._entity
        if entity is None:
            return []
        _, body = self._request("GET", self._url(entity))
        if isinstance(body, dict):
            body = body.get("items", body.get("records", []))
        return body or []


def bind_entity(adapter: HTTPModuleAdapter, entity: str) -> HTTPModuleAdapter:
    """Return an adapter bound to a single entity for ``get`` lookups."""
    adapter._entity = entity
    return adapter


# ---------------------------------------------------------------------------
# Postgres adapter
# ---------------------------------------------------------------------------
@dataclass
class PostgresModuleAdapter:
    """Adapter for module tables in the same Postgres database.

    The module's records live in a table named by the caller
    (``table_name``), with a JSONB ``data`` column and an integer
    ``version`` column for optimistic concurrency. The adapter issues
    plain parameterised SQL through a SQLAlchemy session factory; no
    LLM-generated SQL ever passes through here.
    """

    module: str
    entity: str
    table_name: str
    session_factory: Any
    timeout_seconds: float = 30.0

    def _row_to_record(self, row: Any) -> Dict[str, Any]:
        data = row.data if isinstance(row.data, dict) else json.loads(row.data or "{}")
        return {
            "module": self.module,
            "entity": self.entity,
            "record_id": row.id,
            "data": data,
            "version": row.version,
            "updated_at": row.updated_at,
        }

    # -- protocol ------------------------------------------------------------
    def create(self, module: str, entity: str, data: Dict[str, Any],
               record_id: Optional[str] = None) -> str:
        from sqlalchemy import text
        record_id = record_id or f"{self.entity}_{uuid.uuid4().hex[:8]}"
        now = datetime.now(timezone.utc).isoformat()
        with self.session_factory() as s, s.begin():
            s.execute(
                text(
                    f"INSERT INTO {self.table_name} "
                    "(id, module, entity, data, version, created_at, updated_at) "
                    "VALUES (:id, :module, :entity, :data, 1, :now, :now)"
                ),
                {"id": record_id, "module": module, "entity": entity,
                 "data": json.dumps(data, sort_keys=True), "now": now},
            )
        return record_id

    def update(self, module: str, entity: str, record_id: str,
               data: Dict[str, Any],
               expected_version: Optional[int] = None) -> int:
        from sqlalchemy import text
        now = datetime.now(timezone.utc).isoformat()
        with self.session_factory() as s, s.begin():
            if expected_version is not None:
                result = s.execute(
                    text(
                        f"UPDATE {self.table_name} "
                        "SET data = :data, version = version + 1, updated_at = :now "
                        "WHERE id = :id AND version = :expected"
                    ),
                    {"data": json.dumps(data, sort_keys=True),
                     "now": now, "id": record_id,
                     "expected": expected_version},
                )
            else:
                result = s.execute(
                    text(
                        f"UPDATE {self.table_name} "
                        "SET data = :data, version = version + 1, updated_at = :now "
                        "WHERE id = :id"
                    ),
                    {"data": json.dumps(data, sort_keys=True),
                     "now": now, "id": record_id},
                )
            if result.rowcount == 0:
                raise KeyError(f"record not found: {record_id}")
            row = s.execute(
                text(f"SELECT version FROM {self.table_name} WHERE id = :id"),
                {"id": record_id},
            ).scalar_one()
        return int(row)

    def delete(self, module: str, entity: str, record_id: str) -> bool:
        from sqlalchemy import text
        with self.session_factory() as s, s.begin():
            result = s.execute(
                text(f"DELETE FROM {self.table_name} WHERE id = :id"),
                {"id": record_id},
            )
        return result.rowcount > 0

    def get(self, record_id: str) -> Optional[Dict[str, Any]]:
        from sqlalchemy import text
        with self.session_factory() as s:
            row = s.execute(
                text(
                    f"SELECT id, module, entity, data, version, updated_at "
                    f"FROM {self.table_name} WHERE id = :id"
                ),
                {"id": record_id},
            ).mappings().first()
            if row is None:
                return None
            return {
                "module": row["module"],
                "entity": row["entity"],
                "record_id": row["id"],
                "data": json.loads(row["data"]) if isinstance(row["data"], str)
                        else row["data"],
                "version": row["version"],
                "updated_at": row["updated_at"],
            }

    def get_version(self, record_id: str) -> int:
        from sqlalchemy import text
        with self.session_factory() as s:
            v = s.execute(
                text(f"SELECT version FROM {self.table_name} WHERE id = :id"),
                {"id": record_id},
            ).scalar_one_or_none()
        return int(v) if v is not None else 0

    def list_by_module(self, module: str,
                      entity: Optional[str] = None) -> List[Dict[str, Any]]:
        from sqlalchemy import text
        with self.session_factory() as s:
            rows = s.execute(
                text(
                    f"SELECT id, module, entity, data, version, updated_at "
                    f"FROM {self.table_name} "
                    "WHERE module = :module"
                    + (" AND entity = :entity" if entity else "")
                ),
                {"module": module, "entity": entity or ""},
            ).mappings().all()
        return [
            {
                "module": r["module"],
                "entity": r["entity"],
                "record_id": r["id"],
                "data": json.loads(r["data"]) if isinstance(r["data"], str)
                        else r["data"],
                "version": r["version"],
                "updated_at": r["updated_at"],
            }
            for r in rows
        ]


# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------
class ModuleWriteAdapterRegistry:
    """Routes execution-engine calls to the correct adapter.

    Adapters are registered per ``(module, entity)`` pair. When no
    explicit adapter exists for the pair, the registry falls back to a
    shared :class:`InMemoryModuleAdapter` (configurable) so the pipeline
    keeps working in development and test environments.
    """

    def __init__(
        self,
        fallback: Optional[ModuleAdapter] = None,
        adapter_config: Optional[Dict[str, Dict[str, Any]]] = None,
        session_factory: Any = None,
    ) -> None:
        self._adapters: Dict[str, ModuleAdapter] = {}
        self._fallback = fallback or InMemoryModuleAdapter(
            _build_default_record_store()
        )
        self._adapter_config = adapter_config or {}
        self._session_factory = session_factory

    # -- registration ---------------------------------------------------------
    def register(self, module: str, entity: str,
                 adapter: ModuleAdapter) -> None:
        self._adapters[f"{module}.{entity}"] = adapter

    def register_http(self, module: str, entity: str, base_url: str,
                      auth_ref: str = "",
                      timeout_seconds: float = 30.0) -> None:
        adapter = HTTPModuleAdapter(
            module=module, base_url=base_url, auth_ref=auth_ref,
            timeout_seconds=timeout_seconds,
        )
        bind_entity(adapter, entity)
        self._adapters[f"{module}.{entity}"] = adapter

    def register_postgres(self, module: str, entity: str,
                          table_name: str) -> None:
        if self._session_factory is None:
            raise RuntimeError(
                "register_postgres requires a session_factory; "
                "pass one to ModuleWriteAdapterRegistry"
            )
        adapter = PostgresModuleAdapter(
            module=module, entity=entity,
            table_name=table_name,
            session_factory=self._session_factory,
        )
        self._adapters[f"{module}.{entity}"] = adapter

    def _resolve(self, module: str, entity: str) -> ModuleAdapter:
        key = f"{module}.{entity}"
        adapter = self._adapters.get(key)
        if adapter is not None:
            return adapter
        # Fall back to module-level config from the registry table
        cfg = self._adapter_config.get(key)
        if cfg:
            kind = cfg.get("kind", "http")
            if kind == "http":
                self.register_http(
                    module, entity,
                    base_url=cfg["base_url"],
                    auth_ref=cfg.get("auth_ref", ""),
                    timeout_seconds=cfg.get("timeout_seconds", 30.0),
                )
                return self._adapters[key]
            if kind == "postgres":
                self.register_postgres(module, entity,
                                       table_name=cfg["table_name"])
                return self._adapters[key]
        return self._fallback

    # -- delegated protocol ---------------------------------------------------
    def create(self, module: str, entity: str, data: Dict[str, Any],
               record_id: Optional[str] = None) -> str:
        return self._resolve(module, entity).create(module, entity, data,
                                                    record_id)

    def update(self, module: str, entity: str, record_id: str,
               data: Dict[str, Any],
               expected_version: Optional[int] = None) -> int:
        return self._resolve(module, entity).update(
            module, entity, record_id, data,
            expected_version=expected_version)

    def delete(self, module: str, entity: str, record_id: str) -> bool:
        return self._resolve(module, entity).delete(module, entity,
                                                    record_id)

    def get(self, record_id: str) -> Optional[Dict[str, Any]]:
        # record_id is globally unique; the in-memory fallback and the
        # registry share the same id space in tests. For HTTP/Postgres
        # adapters the caller (execution engine) has the module/entity
        # context from the operation and can use list_by_module when
        # needed; direct get() is a best-effort lookup.
        for adapter in self._adapters.values():
            rec = adapter.get(record_id)
            if rec is not None:
                return rec
        return self._fallback.get(record_id)

    def get_version(self, record_id: str) -> int:
        for adapter in self._adapters.values():
            v = adapter.get_version(record_id)
            if v:
                return v
        return self._fallback.get_version(record_id)

    def list_by_module(self, module: str,
                       entity: Optional[str] = None) -> List[Dict[str, Any]]:
        if entity:
            return self._resolve(module, entity).list_by_module(module,
                                                                entity)
        # No entity: aggregate across all registered entities for module.
        results: List[Dict[str, Any]] = []
        for key, adapter in self._adapters.items():
            mod, ent = key.split(".", 1)
            if mod == module:
                results.extend(adapter.list_by_module(mod, ent))
        return results


# ---------------------------------------------------------------------------
# Defaults / helpers
# ---------------------------------------------------------------------------
def _build_default_record_store() -> Any:
    """Lazily import ModuleRecordStore to avoid a circular import."""
    from .execution import ModuleRecordStore
    return ModuleRecordStore()


def _default_secret_resolver(auth_ref: str) -> Optional[str]:
    """Resolve an ``auth_ref`` to a token.

    Production deployments should inject a resolver that reads from the
    UniversityOS secret store. The default reads environment variables of
    the form ``UOS_AUTH_{NAME}`` so no key is hardcoded.
    """
    if not auth_ref:
        return None
    # Allow a direct env-var name or a UOS_AUTH_ prefix convention.
    token = os.environ.get(auth_ref)
    if token:
        return token
    normalised = "UOS_AUTH_" + auth_ref.upper().replace("/", "_").replace("-", "_")
    return os.environ.get(normalised)


class AdapterHTTPError(Exception):
    """Raised when a module API responds with a non-2xx status."""

    def __init__(self, status: int, body: str = "") -> None:
        super().__init__(f"module API error {status}: {body[:300]}")
        self.status = status
        self.body = body


__all__ = [
    "AdapterHTTPError",
    "ModuleAdapter",
    "InMemoryModuleAdapter",
    "HTTPModuleAdapter",
    "PostgresModuleAdapter",
    "ModuleWriteAdapterRegistry",
    "bind_entity",
]
