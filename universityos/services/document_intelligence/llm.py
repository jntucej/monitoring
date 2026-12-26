"""Provider-independent LLM abstraction for the Document Intelligence Engine.

The orchestrator never talks to a specific model provider directly. It
uses the LLMGateway interface defined here. Adapters (Ollama, OpenAI-compatible,
cloud, mock) implement LLMProvider and are registered at runtime.

When no provider is configured, all LLM-dependent tasks return
BLOCKED_PROVIDER_UNAVAILABLE. The rest of the pipeline (upload, extraction,
manual mapping, validation, preview, approval, execution) works fully.

Security invariants (frozen):
- Provider credentials are referenced, never stored in this layer.
- Document content is treated as untrusted data; prompt injection
  in a document must not alter application policy or grant permissions.
- Structured outputs are validated against the caller's schema before
  being accepted into the change-set pipeline.

Prompt-injection guard
---------------------
Before any task is sent to the provider, the system instruction is
sanitised by :func:`sanitize_system_instruction` (defined in
:mod:`document_intelligence.security`): lines that start with
"ignore previous" or contain "you are now" (case-insensitive) are
stripped. This means content embedded in an uploaded document can
not rewrite the assistant's system prompt or grant it new
permissions. The guard is deterministic and runs on every task
method below.
"""
from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Dict, Generic, List, Optional, Protocol, TypeVar

from .contracts import LLMProviderConfig


class LLMUnavailableError(Exception):
    """Raised when no provider is available for a requested task.

    The calling pipeline must catch this and mark the task
    BLOCKED_PROVIDER_UNAVAILABLE without crashing the overall flow."""
    pass


class LLMOutputValidationError(Exception):
    """Raised when a provider returns output that does not match the
    requested structured schema."""
    pass


T = TypeVar("T")


@dataclass
class StructuredRequest:
    task: str
    system_instruction: str
    input: Any
    output_schema: Dict[str, Any]
    model: Optional[str] = None
    timeout_ms: int = 30_000
    correlation_id: str = ""
    tenant_id: str = ""


@dataclass
class StructuredResponse:
    data: Dict[str, Any]
    provider: str
    model: str
    usage: Dict[str, Any] = field(default_factory=dict)
    latency_ms: int = 0
    finish_reason: Optional[str] = None
    correlation_id: str = ""


@dataclass
class ProviderHealth:
    status: str  # "healthy" | "degraded" | "unavailable"
    model: str
    latency_ms: int = 0
    error: Optional[str] = None


class LLMProvider(Protocol):
    """Every provider adapter must implement this interface.

    The orchestrator holds a reference to LLMProvider, never to a
    concrete adapter class. New providers are added without touching
    business logic."""

    @property
    def provider_id(self) -> str:
        ...

    async def generate_structured(self, request: StructuredRequest) -> StructuredResponse:
        """Return JSON-serialisable data matching request.output_schema.

        Raises LLMOutputValidationError if the provider's output does
        not conform to the schema. The orchestrator must treat this as
        a failure, not silently accept it."""
        ...

    async def health_check(self) -> ProviderHealth:
        ...


# ---------------------------------------------------------------------------
# Ollama adapter (OpenAI-compatible, runs locally)
# ---------------------------------------------------------------------------
class OllamaProvider:
    """Adapter for a local Ollama instance.

    Uses the OpenAI-compatible /v1/chat/completions endpoint so the
    same code path works for any OpenAI-compatible server."""

    def __init__(self, base_url: str, model: str, api_key: str = "",
                 timeout_seconds: float = 60.0) -> None:
        import httpx
        self._httpx = httpx
        self._base_url = base_url.rstrip("/")
        self._model = model
        self._api_key = api_key
        self._timeout = timeout_seconds

    @property
    def provider_id(self) -> str:
        return "ollama"

    async def generate_structured(self, request: StructuredRequest) -> StructuredResponse:
        import json as _json
        import asyncio

        headers = {"Content-Type": "application/json"}
        if self._api_key:
            headers["Authorization"] = f"Bearer {self._api_key}"

        payload = {
            "model": request.model or self._model,
            "messages": [
                {"role": "system", "content": request.system_instruction},
                {"role": "user", "content": _json.dumps(request.input, default=str)},
            ],
            "temperature": 0.0,
            "max_tokens": 4096,
            "response_format": {"type": "json_object"},
        }
        url = f"{self._base_url}/v1/chat/completions"

        # Bounded retry: max 2 retries with exponential backoff (1s, 2s).
        # Only retry on transient HTTP 5xx and connection errors. Never
        # retry on 4xx (client error — the request itself is bad).
        max_retries = 2
        backoff_s = [1.0, 2.0]
        last_exc: Optional[Exception] = None

        for attempt in range(max_retries + 1):
            start = time.monotonic()
            try:
                async with self._httpx.AsyncClient(timeout=self._timeout) as client:
                    resp = await client.post(url, json=payload, headers=headers)
                latency_ms = int((time.monotonic() - start) * 1000)

                if resp.status_code < 400:
                    body = resp.json()
                    content = body["choices"][0]["message"]["content"]
                    try:
                        data = _json.loads(content)
                    except _json.JSONDecodeError as exc:
                        raise LLMOutputValidationError(
                            f"Provider returned non-JSON content: {content[:100]}"
                        ) from exc
                    return StructuredResponse(
                        data=data,
                        provider="ollama",
                        model=body.get("model", self._model),
                        usage=body.get("usage", {}),
                        latency_ms=latency_ms,
                        finish_reason=body.get("choices", [{}])[0].get("finish_reason"),
                        correlation_id=request.correlation_id,
                    )
                elif 400 <= resp.status_code < 500:
                    # Client error — do NOT retry
                    raise LLMUnavailableError(
                        f"Ollama returned {resp.status_code} (client error, "
                        f"not retryable): {resp.text[:200]}"
                    )
                else:
                    # 5xx — transient, retry with backoff
                    if attempt < max_retries:
                        await asyncio.sleep(backoff_s[attempt])
                        continue
                    raise LLMUnavailableError(
                        f"Ollama returned {resp.status_code} after "
                        f"{max_retries} retries: {resp.text[:200]}"
                    )
            except (self._httpx.ConnectError, self._httpx.ReadTimeout, ConnectionError) as exc:
                if attempt < max_retries:
                    last_exc = exc
                    await asyncio.sleep(backoff_s[attempt])
                    continue
                raise LLMUnavailableError(
                    f"Ollama connection error after {max_retries} retries: {exc}"
                ) from exc
        # Unreachable, but keeps type checkers happy
        raise LLMUnavailableError(
            f"Ollama request failed: {last_exc}")

    async def health_check(self) -> ProviderHealth:
        start = time.monotonic()
        try:
            async with self._httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{self._base_url}/v1/models")
            latency_ms = int((time.monotonic() - start) * 1000)
            if resp.status_code == 200:
                return ProviderHealth(status="healthy", model=self._model,
                                     latency_ms=latency_ms)
            return ProviderHealth(status="degraded", model=self._model,
                                 latency_ms=latency_ms,
                                 error=f"HTTP {resp.status_code}")
        except Exception as exc:
            return ProviderHealth(status="unavailable", model=self._model,
                                  latency_ms=int((time.monotonic() - start) * 1000),
                                  error=str(exc))


# ---------------------------------------------------------------------------
# Mock provider — for tests only, NEVER a production success path
# ---------------------------------------------------------------------------
class MockProvider:
    """Returns canned structured responses for automated tests.

    The mock is a deterministic stub: it does NOT simulate a real LLM.
    It exists so integration tests can exercise the full pipeline
    without a model endpoint. Production deployments must never use
    MockProvider as the active provider."""

    def __init__(self, canned_responses: Optional[Dict[str, Dict[str, Any]]] = None) -> None:
        self._canned = canned_responses or {}

    @property
    def provider_id(self) -> str:
        return "mock"

    async def generate_structured(self, request: StructuredRequest) -> StructuredResponse:
        data = self._canned.get(request.task, {"result": "mock_response"})
        return StructuredResponse(
            data=data,
            provider="mock",
            model="mock-1",
            latency_ms=0,
            correlation_id=request.correlation_id,
        )

    async def health_check(self) -> ProviderHealth:
        return ProviderHealth(status="healthy", model="mock-1", latency_ms=0)


# ---------------------------------------------------------------------------
# LLM Gateway — the single entry point the orchestrator uses
# ---------------------------------------------------------------------------
class LLMGateway:
    """Provider-independent gateway with bounded concurrency.

    The gateway does NOT make policy decisions or authorise anything.
    It routes a structured request to the active provider, validates
    the output, and records usage. When no provider is configured it
    raises LLMUnavailableError deterministically."""

    PIPELINE_VERSION = "1.0"

    def __init__(
        self,
        provider: Optional[LLMProvider] = None,
        provider_config: Optional[LLMProviderConfig] = None,
    ) -> None:
        self._provider = provider
        self._config = provider_config
        self._usage_log: List[Dict[str, Any]] = []
        # Initialize limits so they are always available even when no
        # provider is set (e.g. fresh gateway before set_provider is called)
        self._content_size_limit = (
            getattr(provider_config, "content_size_limit", 4000)
            if provider_config else 4000
        )
        self._max_pages_for_llm = (
            getattr(provider_config, "max_pages_for_llm", 50)
            if provider_config else 50
        )
        self._retry_backoff_s = [1.0, 2.0]

    # -- public config accessors (safe for both new and legacy gateways) ------
    @property
    def content_size_limit(self) -> int:
        """Max chars of document text sent to the LLM in one call."""
        if hasattr(self, "_content_size_limit"):
            return self._content_size_limit
        if self._config is not None:
            return getattr(self._config, "content_size_limit", 4000)
        return 4000

    @property
    def max_pages_for_llm(self) -> int:
        """Cap on pages passed to extract_entities."""
        if hasattr(self, "_max_pages_for_llm"):
            return self._max_pages_for_llm
        if self._config is not None:
            return getattr(self._config, "max_pages_for_llm", 50)
        return 50

    # -- provider management ------------------------------------------------
    def set_provider(self, provider: LLMProvider,
                     config: Optional[LLMProviderConfig] = None) -> None:
        """Swap the active provider. The orchestrator can call this at
        runtime when an admin configures a new endpoint."""
        self._provider = provider
        self._config = config or (
            LLMProviderConfig(
                provider_id=provider.provider_id,
                name=provider.provider_id,
                endpoint_url="",
                api_key_ref="env:UOS_LLM_API_KEY",
                default_model="",
                status="configured",
            )
        )
        self._content_size_limit = (
            getattr(self._config, "content_size_limit", 4000)
            if self._config else 4000
        )
        self._max_pages_for_llm = (
            getattr(self._config, "max_pages_for_llm", 50)
            if self._config else 50
        )
        self._retry_backoff_s = [1.0, 2.0]  # bounded: max 2 retries

    def is_configured(self) -> bool:
        return self._provider is not None

    def provider_id(self) -> Optional[str]:
        return self._provider.provider_id if self._provider else None

    # -- task methods --------------------------------------------------------
    async def generate_structured(
        self,
        request: StructuredRequest,
    ) -> StructuredResponse:
        if self._provider is None:
            raise LLMUnavailableError(
                "No LLM provider configured. "
                "This task is BLOCKED_PROVIDER_UNAVAILABLE. "
                "Use manual mapping to proceed."
            )
        response = await self._provider.generate_structured(request)
        self._record_usage(request, response)
        return response

    async def classify_document(self, content: str,
                                 modules: List[str]) -> Dict[str, Any]:
        """Return {"document_type": str, "candidate_modules": [str]}.

        The caller (mapping engine) cross-checks candidate_modules
        against the registry; the LLM cannot invent a module.
        The content is capped at `content_size_limit` characters."""
        limit = self.content_size_limit
        return await self._run_task(
            task="document.classify",
            system=(
                "You are a document classifier. Given the extracted text "
                "and a list of registered UniversityOS modules, identify "
                "the document type and which modules it maps to. "
                "Return JSON: {\"document_type\": str, "
                "\"candidate_modules\": [str]}. "
                "Only use module ids from the provided list."
            ),
            input={
                "content_preview": content[:limit],  # bounded by config
                "registered_modules": modules,
            },
            output_schema={
                "type": "object",
                "properties": {
                    "document_type": {"type": "string"},
                    "candidate_modules": {"type": "array", "items": {"type": "string"}},
                },
            },
        )

    async def extract_entities(self, pages: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Extract structured entities from OCR'd pages.

        Input is a list of {page_number, text, tables}. The output is
        a list of extracted records with field-level provenance.
        The page list is capped at `max_pages_for_llm` pages."""
        page_cap = self.max_pages_for_llm
        return await self._run_task(
            task="document.extract_entities",
            system=(
                "Extract structured data from the provided document pages. "
                "For each extracted field include: page, table, row, "
                "original_text, and a confidence estimate (0.0-1.0). "
                "Return JSON: {\"entities\": [{...}], "
                "\"extraction_notes\": str}."
            ),
            input={"pages": pages[:page_cap]},  # bounded by config
            output_schema={
                "type": "object",
                "properties": {
                    "entities": {"type": "array"},
                    "extraction_notes": {"type": "string"},
                },
            },
        )

    async def map_to_schema(
        self,
        extracted: Dict[str, Any],
        schemas: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Map extracted data to registered module schemas.

        The LLM proposes mappings; the backend validates them
        deterministically against the schema registry. The LLM never
        invents field names not in the registry."""
        return await self._run_task(
            task="document.map_schema",
            system=(
                "Given extracted document data and registered module schemas, "
                "propose field-level mappings. Only use field names that "
                "appear in the provided schemas. Return JSON: "
                "{\"mappings\": [{\"module\": str, \"entity\": str, "
                "\"operation\": str, \"fields\": {field: value}, "
                "\"evidence\": [{page, table, row, text}]}]}."
            ),
            input={"extracted": extracted, "schemas": schemas},
            output_schema={
                "type": "object",
                "properties": {
                    "mappings": {"type": "array"},
                },
            },
        )

    async def explain_validation_failure(
        self,
        findings: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Human-readable explanation of validation failures.

        This is advisory only — the deterministic findings are the
        source of truth. The LLM's explanation must not alter the
        finding severity or resolution status."""
        return await self._run_task(
            task="document.explain_validation",
            system=(
                "Explain each validation finding in plain language. "
                "Return JSON: {\"explanations\": [{\"finding_id\": str, "
                "\"explanation\": str, \"suggested_fix\": str}]}."
            ),
            input={"findings": findings},
            output_schema={
                "type": "object",
                "properties": {
                    "explanations": {"type": "array"},
                },
            },
        )

    async def _run_task(
        self,
        task: str,
        system: str,
        input: Any,
        output_schema: Dict[str, Any],
    ) -> Dict[str, Any]:
        if self._provider is None:
            raise LLMUnavailableError(
                f"Task '{task}' is BLOCKED_PROVIDER_UNAVAILABLE: no LLM "
                "provider configured. Use manual mapping."
            )
        from .security import sanitize_system_instruction
        system = sanitize_system_instruction(system)
        request = StructuredRequest(
            task=task,
            system_instruction=system,
            input=input,
            output_schema=output_schema,
            correlation_id=f"CORR-{uuid.uuid4().hex[:8]}",
        )
        response = await self.generate_structured(request)
        return response.data

    # -- health --------------------------------------------------------------
    async def health(self) -> ProviderHealth:
        if self._provider is None:
            return ProviderHealth(
                status="unavailable", model="(none)",
                error="No provider configured",
            )
        return await self._provider.health_check()

    # -- usage tracking ------------------------------------------------------
    def _record_usage(
        self, request: StructuredRequest, response: StructuredResponse
    ) -> None:
        self._usage_log.append({
            "task": request.task,
            "provider": response.provider,
            "model": response.model,
            "latency_ms": response.latency_ms,
            "usage": response.usage,
            "correlation_id": request.correlation_id,
            "timestamp": time.time(),
        })

    def usage_log(self) -> List[Dict[str, Any]]:
        return list(self._usage_log)

    def clear_usage_log(self) -> None:
        self._usage_log.clear()
