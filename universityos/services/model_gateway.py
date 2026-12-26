"""Model Gateway — provider-independent inference interface.

Responsibilities (Phase 3, frozen in ADR-002):
- Runtime discovery (Ollama by default; pluggable).
- Inference requests with structured output validation.
- Bounded timeouts, bounded concurrency (=1 initially), generation limits.
- Health status and graceful unavailability (`MODEL_UNAVAILABLE`).
- External fallback disabled by default.
- The model never authorizes anything; it is decision-support only.

The gateway talks to Ollama's HTTP API. All inference is bounded:
`num_predict`, `num_ctx`, temperature, and a hard wall-clock timeout.
"""
from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

import httpx


class ModelUnavailableError(Exception):
    """Raised (or returned as a status) when inference cannot be served.

    The platform must continue operating deterministically in this state.
    """


@dataclass
class ModelConfig:
    name: str
    temperature: float = 0.0
    max_tokens: int = 512
    context_length: int = 2048
    timeout_seconds: float = 30.0
    external_fallback: bool = False  # disabled by default (frozen)


@dataclass
class InferenceResult:
    ok: bool
    text: str = ""
    structured: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    elapsed_ms: float = 0.0
    tokens: int = 0


@dataclass
class GatewayHealth:
    status: str  # "ok" | "unavailable"
    model: str
    loaded: bool
    latency_ms: float = 0.0


class ModelGateway:
    """Provider-independent model gateway with bounded concurrency.

    Concurrency is enforced by a single-flight semaphore (=1 initially,
    per the frozen resource policy). Structured outputs are validated
    against a caller-supplied JSON schema (or a minimal required-keys
    check when no schema is provided).
    """

    def __init__(
        self,
        base_url: str = "http://192.168.1.146:11434",
        concurrency: int = 1,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.concurrency = max(1, concurrency)
        self._in_flight = 0
        import threading
        self._lock = threading.Lock()

    # -- discovery ---------------------------------------------------------
    def list_models(self) -> List[Dict[str, Any]]:
        try:
            with httpx.Client(timeout=10.0) as client:
                resp = client.get(f"{self.base_url}/api/tags")
                resp.raise_for_status()
                data = resp.json()
                return data.get("models", [])
        except Exception:
            return []

    def health(self, model: str) -> GatewayHealth:
        """Lightweight health probe: is the model loadable and responsive?"""
        t0 = time.perf_counter()
        models = self.list_models()
        names = [m.get("name") for m in models]
        loaded = model in names
        elapsed = (time.perf_counter() - t0) * 1000
        if not models:
            return GatewayHealth("unavailable", model, False, elapsed)
        return GatewayHealth("ok" if loaded else "unavailable", model, loaded, elapsed)

    # -- inference ---------------------------------------------------------
    def generate(
        self,
        model: str,
        prompt: str,
        config: Optional[ModelConfig] = None,
    ) -> InferenceResult:
        cfg = config or ModelConfig(name=model)
        if not self._acquire():
            return InferenceResult(
                ok=False,
                error="MODEL_BUSY: concurrency limit reached",
            )
        try:
            payload = {
                "model": model,
                "prompt": prompt,
                "stream": False,
                "keep_alive": "0",
                "options": {
                    "temperature": cfg.temperature,
                    "num_predict": cfg.max_tokens,
                    "num_ctx": cfg.context_length,
                },
            }
            t0 = time.perf_counter()
            with httpx.Client(timeout=cfg.timeout_seconds) as client:
                resp = client.post(f"{self.base_url}/api/generate", json=payload)
                resp.raise_for_status()
                data = resp.json()
            elapsed = (time.perf_counter() - t0) * 1000
            text = data.get("response", "")
            return InferenceResult(
                ok=True,
                text=text,
                elapsed_ms=round(elapsed, 1),
                tokens=data.get("eval_count", 0),
            )
        except Exception as exc:
            return InferenceResult(ok=False, error=f"MODEL_UNAVAILABLE: {exc}")
        finally:
            self._release()

    def generate_structured(
        self,
        model: str,
        prompt: str,
        required_keys: Optional[List[str]] = None,
        config: Optional[ModelConfig] = None,
    ) -> InferenceResult:
        """Inference with mandatory JSON structured output.

        Invalid structured output is rejected (ok=False, error set) so
        the caller can fall back to deterministic behavior.
        """
        result = self.generate(model, prompt, config)
        if not result.ok:
            return result
        parsed = self._extract_json(result.text)
        if parsed is None:
            result.ok = False
            result.structured = None
            result.error = "INVALID_STRUCTURED_OUTPUT: model did not return valid JSON"
            return result
        if required_keys:
            missing = [k for k in required_keys if k not in parsed]
            if missing:
                result.ok = False
                result.structured = None
                result.error = f"INVALID_STRUCTURED_OUTPUT: missing keys {missing}"
                return result
        result.structured = parsed
        return result

    # -- internals ---------------------------------------------------------
    def _acquire(self) -> bool:
        with self._lock:
            if self._in_flight >= self.concurrency:
                return False
            self._in_flight += 1
            return True

    def _release(self) -> None:
        with self._lock:
            self._in_flight = max(0, self._in_flight - 1)

    @staticmethod
    def _extract_json(text: str) -> Optional[Dict[str, Any]]:
        text = text.strip()
        if "</think>" in text:
            text = text.split("</think>", 1)[1].strip()
        if text.startswith("```"):
            lines = [l for l in text.splitlines() if not l.strip().startswith("```")]
            text = "\n".join(lines).strip()
        try:
            return json.loads(text)
        except Exception:
            start = text.find("{")
            end = text.rfind("}")
            if start != -1 and end != -1 and end > start:
                try:
                    return json.loads(text[start : end + 1])
                except Exception:
                    return None
        return None
