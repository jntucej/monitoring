"""OpenAI-compatible LLM provider adapter + config loading.

Supports any endpoint that implements the OpenAI /chat/completions API
(Ollama, OpenRouter, cloud gateways, self-hosted vLLM/LM Studio, the
UniversityOS Ollama gateway, etc.).

The adapter is constructed from a `LLMProviderConfig` or directly from
environment variables. No credentials are hardcoded in this module.

Config resolution order (first match wins):
1. `UOS_LLM_CONFIG_FILE` env var → path to a JSON config file
2. `UOS_LLM_ENDPOINT` + `UOS_LLM_MODEL` + `UOS_LLM_API_KEY` env vars
3. No config found → LLMGateway remains unconfigured (BLOCKED path)
"""
from __future__ import annotations

import json
import os
import time
import uuid
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from .contracts import LLMProviderConfig
from .llm import (
    LLMOutputValidationError,
    LLMUnavailableError,
    ProviderHealth,
    StructuredRequest,
    StructuredResponse,
)


class OpenAICompatibleProvider:
    """Adapter for any OpenAI-compatible /chat/completions endpoint.

    Works with Ollama (local), OpenRouter, cloud LLM gateways, and
    self-hosted vLLM/LM Studio. The base URL is the root of the API
    (e.g. http://host:port) — the adapter appends /chat/completions
    and /models automatically."""

    def __init__(
        self,
        base_url: str,
        model: str,
        api_key: str = "",
        provider_id: str = "openai_compatible",
        timeout_seconds: float = 120.0,
        max_tokens: int = 4096,
        temperature: float = 0.0,
    ) -> None:
        import httpx
        self._httpx = httpx
        self._base_url = base_url.rstrip("/")
        # If the base_url already ends with /v1, don't double-slash
        self._chat_url = f"{self._base_url}/chat/completions"
        self._models_url = f"{self._base_url}/models"
        self._model = model
        self._api_key = api_key
        self._timeout = timeout_seconds
        self._max_tokens = max_tokens
        self._temperature = temperature
        self._provider_id = provider_id

    @property
    def provider_id(self) -> str:
        return self._provider_id

    # -- LLMProvider protocol ---------------------------------------------------
    async def generate_structured(
        self, request: StructuredRequest
    ) -> StructuredResponse:
        import json as _json
        start = time.monotonic()
        headers: Dict[str, str] = {"Content-Type": "application/json"}
        if self._api_key:
            headers["Authorization"] = f"Bearer {self._api_key}"

        payload: Dict[str, Any] = {
            "model": request.model or self._model,
            "messages": [
                {"role": "system", "content": request.system_instruction},
                {"role": "user", "content": _json.dumps(request.input, default=str)},
            ],
            "temperature": self._temperature,
            "max_tokens": self._max_tokens,
            "response_format": {"type": "json_object"},
        }
        async with self._httpx.AsyncClient(timeout=self._timeout) as client:
            resp = await client.post(self._chat_url, json=payload, headers=headers)
        latency_ms = int((time.monotonic() - start) * 1000)

        if resp.status_code in (401, 403):
            raise LLMUnavailableError(
                f"LLM endpoint rejected credentials (HTTP {resp.status_code}). "
                "Check the API key reference."
            )
        if resp.status_code != 200:
            raise LLMUnavailableError(
                f"LLM endpoint returned {resp.status_code}: {resp.text[:200]}"
            )

        body = resp.json()
        try:
            content = body["choices"][0]["message"]["content"]
        except (KeyError, IndexError) as exc:
            raise LLMOutputValidationError(
                f"Unexpected LLM response shape: {str(body)[:200]}"
            ) from exc

        try:
            data = _json.loads(content)
        except _json.JSONDecodeError as exc:
            # Some providers wrap JSON in markdown code blocks — try to
            # extract the first {...} block as a fallback
            import re
            match = re.search(r"\{.*\}", content, re.DOTALL)
            if match:
                try:
                    data = _json.loads(match.group(0))
                except _json.JSONDecodeError:
                    raise LLMOutputValidationError(
                        f"Provider returned non-JSON content: {content[:100]}"
                    ) from exc
            else:
                raise LLMOutputValidationError(
                    f"Provider returned non-JSON content: {content[:100]}"
                ) from exc

        return StructuredResponse(
            data=data,
            provider=self._provider_id,
            model=body.get("model", self._model),
            usage=body.get("usage", {}),
            latency_ms=latency_ms,
            finish_reason=(body.get("choices") or [{}])[0].get("finish_reason"),
            correlation_id=request.correlation_id,
        )

    async def health_check(self) -> ProviderHealth:
        start = time.monotonic()
        try:
            async with self._httpx.AsyncClient(timeout=10.0) as client:
                headers = {}
                if self._api_key:
                    headers["Authorization"] = f"Bearer {self._api_key}"
                resp = await client.get(self._models_url, headers=headers)
            latency_ms = int((time.monotonic() - start) * 1000)
            if resp.status_code == 200:
                return ProviderHealth(
                    status="healthy", model=self._model, latency_ms=latency_ms
                )
            return ProviderHealth(
                status="degraded", model=self._model,
                latency_ms=latency_ms, error=f"HTTP {resp.status_code}",
            )
        except Exception as exc:
            return ProviderHealth(
                status="unavailable", model=self._model,
                latency_ms=int((time.monotonic() - start) * 1000),
                error=str(exc),
            )


# ---------------------------------------------------------------------------
# Config loading
# ---------------------------------------------------------------------------
def load_provider_config() -> Optional[OpenAICompatibleProvider]:
    """Return a configured OpenAICompatibleProvider, or None if no
    config is found.

    Resolution order:
    1. UOS_LLM_CONFIG_FILE → JSON file with:
         {"provider_id", "base_url", "model", "api_key", "timeout_seconds"}
    2. UOS_LLM_ENDPOINT + UOS_LLM_MODEL (+ optional UOS_LLM_API_KEY)
    3. UOS_OLLAMA_BASE_URL + UOS_OLLAMA_MODEL (backward-compat with
       existing web_app.py Ollama config)

    The API key is read from the environment or config file and held
    in-memory by the provider object. It is never logged or returned
    to the browser."""
    # 1. Config file (explicit env var, or default: services/llm_config.json)
    config_file = os.environ.get("UOS_LLM_CONFIG_FILE", "").strip()
    if not config_file:
        _services_dir = os.path.dirname(os.path.abspath(__file__))
        _default = os.path.join(_services_dir, "llm_config.json")
        if os.path.exists(_default):
            config_file = _default
    if config_file:
        try:
            with open(config_file) as f:
                cfg = json.load(f)
            return OpenAICompatibleProvider(
                base_url=cfg["base_url"],
                model=cfg["model"],
                api_key=cfg.get("api_key", ""),
                provider_id=cfg.get("provider_id", "openai_compatible"),
                timeout_seconds=float(cfg.get("timeout_seconds", 120.0)),
                max_tokens=int(cfg.get("max_tokens", 4096)),
            )
        except (OSError, json.JSONDecodeError, KeyError) as exc:
            import logging
            logging.getLogger(__name__).warning(
                "UOS_LLM_CONFIG_FILE=%s failed to load: %s", config_file, exc
            )

    # 2. Direct env vars
    endpoint = os.environ.get("UOS_LLM_ENDPOINT", "").strip()
    model = os.environ.get("UOS_LLM_MODEL", "").strip()
    api_key = os.environ.get("UOS_LLM_API_KEY", "").strip()
    if endpoint and model:
        return OpenAICompatibleProvider(
            base_url=endpoint,
            model=model,
            api_key=api_key,
            provider_id="openai_compatible",
        )

    # 3. Ollama env vars (backward compat)
    ollama_url = os.environ.get("UOS_OLLAMA_BASE_URL", "").strip()
    ollama_model = os.environ.get("UOS_OLLAMA_MODEL", "").strip()
    if ollama_url and ollama_model:
        return OpenAICompatibleProvider(
            base_url=ollama_url,
            model=ollama_model,
            provider_id="ollama",
            timeout_seconds=60.0,
        )

    return None


def provider_config_dict(provider: OpenAICompatibleProvider) -> LLMProviderConfig:
    """Build an LLMProviderConfig (safe to expose via admin API — the
    api_key_ref is a placeholder, never the real key)."""
    return LLMProviderConfig(
        provider_id=provider.provider_id,
        name=provider.provider_id,
        endpoint_url=provider._base_url,
        api_key_ref="env:UOS_LLM_API_KEY" if provider._api_key else "none",
        default_model=provider._model,
        status="configured",
        timeout_seconds=provider._timeout,
    )
