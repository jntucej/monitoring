"""Full extraction-layer tests.

Covers:
- PDF: literal Tj, TJ array, and hex-encoded string extraction
- PDF: /Page count detection distinguishes OCR_REQUIRED from
  EXTRACTION_FAILED
- PDF: layout hints recorded as a layout artifact
- XLSX: formula cells stored as inert data, never evaluated
- LLM chunking limits: content_size_limit and max_pages_for_llm
  config fields control the caps
- Retry: OllamaProvider retries transient 5xx up to 2 times, does
  not retry 4xx
- Immutability: _file_data key is removed from doc.context after
  processing completes
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.contracts import LLMProviderConfig  # noqa: E402
from document_intelligence.extraction import (  # noqa: E402
    ExtractionResult,
    extract_pdf,
    extract_xlsx,
)
from document_intelligence.llm import (  # noqa: E402
    LLMGateway,
    OllamaProvider,
    StructuredRequest,
)
from document_intelligence.orchestrator import (  # noqa: E402
    DocumentIntelligenceOrchestrator,
)


# ---------------------------------------------------------------------------
# PDF — improved native extraction
# ---------------------------------------------------------------------------
def test_pdf_extracts_literal_tj_strings():
    data = (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Page /Contents 2 0 R >> endobj\n"
        b"2 0 obj << /Length 44 >>\n"
        b"stream\n"
        b"BT /F1 12 Tf (Alice) Tj ET\n"
        b"BT /F1 12 Tf (Bob) Tj ET\n"
        b"endstream endobj\n"
    )
    result = extract_pdf(data)
    assert not result.blocked
    assert "Alice" in result.pages[0]["text"]
    assert "Bob" in result.pages[0]["text"]


def test_pdf_extracts_tj_arrays():
    data = (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Page >> endobj\n"
        b"2 0 obj << /Length 60 >>\n"
        b"stream\n"
        b"BT /F1 12 Tf [(Hello) -3 (World)] TJ ET\n"
        b"endstream endobj\n"
    )
    result = extract_pdf(data)
    assert not result.blocked
    assert "Hello" in result.pages[0]["text"]
    assert "World" in result.pages[0]["text"]


def test_pdf_extracts_hex_encoded_strings():
    # "Hi" in UTF-16BE is 0048 0069
    data = (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Page >> endobj\n"
        b"2 0 obj << /Length 40 >>\n"
        b"stream\n"
        b"BT /F1 12 Tf <0048 0069> Tj ET\n"
        b"endstream endobj\n"
    )
    result = extract_pdf(data)
    assert not result.blocked
    assert "Hi" in result.pages[0]["text"]


def test_pdf_no_pages_no_text_is_extraction_failed():
    data = b"%PDF-1.4\nno pages here\n"
    result = extract_pdf(data)
    assert result.blocked
    assert result.blocked_code == "EXTRACTION_FAILED"


def test_pdf_has_pages_but_no_text_is_ocr_required():
    data = (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Page >> endobj\n"
        b"2 0 obj << /Type /Page >> endobj\n"
        b"trailer << >>\n"
    )
    result = extract_pdf(data)
    assert result.blocked
    assert result.blocked_code == "OCR_REQUIRED"
    assert "2 page" in result.blocked_reason


def test_pdf_records_layout_hints_when_td_coordinates_present():
    data = (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Page >> endobj\n"
        b"2 0 obj << /Length 60 >>\n"
        b"stream\n"
        b"BT 100.5 200.7 Td (text) Tj ET\n"
        b"BT 50.0 100.0 Td ET\n"
        b"endstream endobj\n"
    )
    result = extract_pdf(data)
    assert not result.blocked
    hints = result.metadata.get("layout_hints", [])
    assert len(hints) == 2
    assert hints[0]["x"] == 100.5
    assert hints[0]["y"] == 200.7
    # A layout artifact was created
    assert len(result.layouts) == 1
    assert result.layouts[0]["bounding_boxes"][0]["x"] == 100.5


def test_pdf_page_count_uses_pdf_page_objects():
    data = (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Page >> endobj\n"
        b"2 0 obj << /Type /Page >> endobj\n"
        b"3 0 obj << /Type /Page >> endobj\n"
        b"4 0 obj << /Type /Page >> endobj\n"
        b"5 0 obj << /Type /Page >> endobj\n"
        b"stream\nBT (text) Tj ET\nendstream\n"
    )
    result = extract_pdf(data)
    assert not result.blocked
    assert result.metadata["page_count"] == 5


# ---------------------------------------------------------------------------
# XLSX — formula cells are inert data
# ---------------------------------------------------------------------------
def test_xlsx_formula_cells_are_stored_as_inert_data():
    try:
        import openpyxl
        from openpyxl import Workbook
    except ImportError:
        pytest.skip("openpyxl not installed")

    wb = Workbook()
    ws = wb.active
    ws.title = "Sheet1"
    ws.append(["colA", "colB"])
    ws["A3"] = 1
    ws["B3"] = "=SUM(A1:A3)"  # formula, must NOT be evaluated

    import io
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)

    result = extract_xlsx(buf.read(), "test.xlsx")
    assert not result.blocked
    table = result.tables[0]
    # raw_rows preserves the formula-marked cells
    raw = table["raw_rows"]
    formula_cell = raw[0][1]
    assert isinstance(formula_cell, dict)
    assert formula_cell["value"] == "=SUM(A1:A3)"
    assert formula_cell["formula"] is True
    # The plain `rows` list carries only the value string, not the formula
    rows = table["rows"]
    assert rows[0][1] == "=SUM(A1:A3)"
    # The formula was NOT evaluated — no numeric result
    assert rows[0][1] != "3"  # openpyxl data_only=False keeps the formula string


def test_xlsx_non_formula_cells_are_plain_strings():
    try:
        import openpyxl
        from openpyxl import Workbook
    except ImportError:
        pytest.skip("openpyxl not installed")

    wb = Workbook()
    ws = wb.active
    ws.title = "S"
    ws.append(["h1", "h2"])
    ws.append(["val1", "val2"])
    ws.append(["=1+1", "plain"])

    import io
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)

    result = extract_xlsx(buf.read())
    table = result.tables[0]
    raw = table["raw_rows"]
    # Non-formula cell is a plain string
    assert raw[0][0] == "val1"
    # Formula cell is marked
    assert isinstance(raw[1][0], dict)
    assert raw[1][0]["formula"] is True


# ---------------------------------------------------------------------------
# LLM chunking limits
# ---------------------------------------------------------------------------
def test_content_size_limit_controls_classify_preview_cap():
    from document_intelligence.llm import MockProvider
    gateway = LLMGateway()
    provider = MockProvider({})
    cfg = LLMProviderConfig(
        provider_id="t", name="t", endpoint_url="",
        api_key_ref="env:KEY", default_model="m", status="configured",
        content_size_limit=100,
    )
    gateway.set_provider(provider, cfg)
    assert gateway.content_size_limit == 100

    cfg2 = LLMProviderConfig(
        provider_id="t2", name="t2", endpoint_url="",
        api_key_ref="env:KEY", default_model="m", status="configured",
        content_size_limit=8000,
    )
    gateway.set_provider(provider, cfg2)
    assert gateway.content_size_limit == 8000


def test_max_pages_for_llm_controls_extract_entities_cap():
    from document_intelligence.llm import MockProvider
    gateway = LLMGateway()
    provider = MockProvider({})
    cfg = LLMProviderConfig(
        provider_id="t", name="t", endpoint_url="",
        api_key_ref="env:KEY", default_model="m", status="configured",
        max_pages_for_llm=10,
    )
    gateway.set_provider(provider, cfg)
    assert gateway.max_pages_for_llm == 10


def test_llm_provider_config_defaults():
    cfg = LLMProviderConfig(
        provider_id="d", name="d", endpoint_url="",
        api_key_ref="env:KEY", default_model="m", status="configured",
    )
    assert cfg.content_size_limit == 4000
    assert cfg.max_pages_for_llm == 50


# ---------------------------------------------------------------------------
# Retry: 5xx transient retries, 4xx does not
# ---------------------------------------------------------------------------
class _MockHttpResponse:
    def __init__(self, status_code: int, json_data: dict = None,
                 text: str = "") -> None:
        self.status_code = status_code
        self._json = json_data or {}
        self.text = text or json.dumps(self._json)

    def json(self) -> dict:
        return self._json


class _MockAsyncClient:
    """Records POST calls and returns canned responses.

    Supports `async with` context-manager protocol."""

    def __init__(self, status_codes: list) -> None:
        self._codes = status_codes
        self.call_count = 0

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False

    async def post(self, url: str, json: dict = None, headers: dict = None):
        idx = min(self.call_count, len(self._codes) - 1)
        self.call_count += 1
        code = self._codes[idx]
        if code == 200:
            return _MockHttpResponse(200, {
                "choices": [{"message": {"content": '{"result": "ok"}'}}],
                "model": "m",
                "usage": {},
            })
        return _MockHttpResponse(code, {}, f"error {code}")


def _make_ollama_provider(status_codes: list) -> OllamaProvider:
    """Create an OllamaProvider with a mocked httpx client."""
    provider = OllamaProvider(base_url="http://mock", model="m")
    mock_client = _MockAsyncClient(status_codes)
    provider._httpx = type("FakeHttpx", (), {
        "AsyncClient": staticmethod(lambda *a, **kw: mock_client),
        "ConnectError": ConnectionError,
        "ReadTimeout": TimeoutError,
    })
    # Store the mock client on the provider for assertion access
    provider._test_mock_client = mock_client
    return provider


def test_ollama_retry_succeeds_after_two_503s():
    """503 twice, then 200 → succeeds on the 3rd attempt (2 retries)."""
    provider = _make_ollama_provider([503, 503, 200])
    mock_client = provider._test_mock_client

    import asyncio

    async def run():
        req = StructuredRequest(
            task="document.classify",
            system_instruction="x",
            input={},
            output_schema={},
        )
        start = time.monotonic()
        resp = await provider.generate_structured(req)
        elapsed = time.monotonic() - start
        assert resp.data["result"] == "ok"
        assert mock_client.call_count == 3
        # Backoff: 1s + 2s = 3s minimum (allow small tolerance)
        assert elapsed >= 2.5, f"expected backoff delay, got {elapsed:.2f}s"

    asyncio.run(run())


def test_ollama_no_retry_on_4xx():
    """4xx is a client error — no retry, immediate failure."""
    provider = _make_ollama_provider([400])
    mock_client = provider._test_mock_client

    import asyncio
    from document_intelligence.llm import LLMUnavailableError

    async def run():
        req = StructuredRequest(
            task="document.classify",
            system_instruction="x",
            input={},
            output_schema={},
        )
        with pytest.raises(LLMUnavailableError):
            await provider.generate_structured(req)
        # Only one call — no retry on 4xx
        assert mock_client.call_count == 1

    asyncio.run(run())


# ---------------------------------------------------------------------------
# Original-document immutability
# ---------------------------------------------------------------------------
def test_file_data_key_removed_after_processing():
    orch = DocumentIntelligenceOrchestrator()
    data = b"name,startDate\nAlice,2027-01-01\n"
    up = orch.upload_document(
        tenant_id="imm", user_id="u1", filename="imm.csv",
        data=data, mime_type="text/csv",
        context={"_file_data": data},
    )
    doc_id = up["document"]["id"]
    # Key is present before processing
    doc = orch.stores.documents.get(doc_id)
    assert doc.context.get("_file_data") is not None

    orch.start_processing_sync(doc_id, "imm", "u1")

    # Key is absent after processing completes
    doc = orch.stores.documents.get(doc_id)
    assert "_file_data" not in doc.context
    assert doc.status == "preview_ready"


def test_blocked_document_keeps_file_data_for_reprocessing():
    orch = DocumentIntelligenceOrchestrator()
    data = b"whatever"
    up = orch.upload_document(
        tenant_id="imm2", user_id="u1", filename="x.bin",
        data=data, mime_type="application/x-weird",
        context={"_file_data": data},
    )
    doc_id = up["document"]["id"]
    result = orch.start_processing_sync(doc_id, "imm2", "u1")
    assert result.get("blocked") is True
    # The pipeline was blocked; _file_data is still available for a
    # manual reprocess if the user fixes the format.
    doc = orch.stores.documents.get(doc_id)
    # Blocked paths return before the pop at the end of start_processing
    assert doc.context.get("_file_data") is not None
