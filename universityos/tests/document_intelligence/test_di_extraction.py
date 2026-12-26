"""Unit tests for the document extraction layer.

Covers: CSV extraction (headers, rows, content hash), unsupported MIME type
blocking, LLM-unavailable path (blocked LLM stage does not crash the
pipeline), and the LLM gateway's deterministic no-provider behaviour.
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.contracts import LLMProviderConfig  # noqa: E402
from document_intelligence.extraction import (  # noqa: E402
    BlockedExtraction,
    extract_csv,
    extract_document,
    extract_pdf,
    extract_xlsx,
)
from document_intelligence.orchestrator import (  # noqa: E402
    DocumentIntelligenceOrchestrator,
)
from document_intelligence.stores import (  # noqa: E402
    ExtractionArtifactsStore,
    DocumentIntelligenceStores,
)


# ---------------------------------------------------------------------------
# CSV extraction
# ---------------------------------------------------------------------------
def test_csv_extraction_parses_headers_and_rows():
    data = b"name,startDate,endDate\nAlice,2027-01-01,2027-01-05\nBob,2027-01-01,2027-01-05\n"
    result = extract_csv(data, "roster.csv")
    assert not result.blocked
    assert result.metadata["row_count"] == 2
    assert result.metadata["col_count"] == 3
    table = result.tables[0]
    assert table["headers"] == ["name", "startDate", "endDate"]
    assert table["rows"][0] == ["Alice", "2027-01-01", "2027-01-05"]


def test_csv_extraction_empty_document_blocked():
    result = extract_csv(b"")
    assert result.blocked
    assert result.blocked_code == "EMPTY_DOCUMENT"


def test_csv_extraction_artifacts_persisted():
    data = b"colA,colB\n1,2\n3,4\n"
    result = extract_csv(data, "t.csv")
    store = ExtractionArtifactsStore()
    count = result.to_artifacts("RUN-1", "DOC-1", store)
    # 1 page artifact + 1 table artifact
    assert count == 2
    assert store.count() == 2
    pages = [a for a in store.list_by_run("RUN-1")
             if a.artifact_type == "text"]
    tables = [a for a in store.list_by_run("RUN-1")
              if a.artifact_type == "table"]
    assert len(pages) == 1
    assert len(tables) == 1
    assert tables[0].content["headers"] == ["colA", "colB"]


def test_csv_cells_are_stripped():
    data = b"a, b\n 1 , 2 \n"
    result = extract_csv(data)
    assert result.tables[0]["rows"][0] == ["1", "2"]
    assert result.tables[0]["headers"] == ["a", "b"]


# ---------------------------------------------------------------------------
# Unsupported / blocked types
# ---------------------------------------------------------------------------
def test_unsupported_mime_is_blocked_not_crashed():
    result = extract_document(b"whatever", "application/x-something")
    assert result.blocked
    assert result.blocked_code == "UNSUPPORTED_FORMAT"


def test_pdf_without_text_is_blocked_as_ocr_required():
    # No BT/ET text operators → scanned PDF path.
    data = b"%PDF-1.4\n1 0 obj << /Type /Page /Contents 2 0 R >> endobj\ntrailer << >>"
    result = extract_pdf(data)
    assert result.blocked
    assert result.blocked_code == "OCR_REQUIRED"


def test_xlsx_blocked_when_library_missing():
    # Force a blocked result regardless of whether openpyxl is installed:
    # we just verify the blocked shape when the library is absent.
    try:
        import openpyxl  # noqa: F401
        pytest.skip("openpyxl installed; XLSX path returns tables not blocked")
    except ImportError:
        pass
    result = extract_xlsx(b"PK\x03\x04")
    assert result.blocked
    assert result.blocked_code == "XLSX_LIBRARY_MISSING"


def test_csv_fallback_when_mime_is_generic_but_name_is_csv():
    data = b"a,b\n1,2\n"
    result = extract_document(data, "application/octet-stream",
                             filename="data.csv")
    assert not result.blocked
    assert result.metadata["format"] == "csv"


# ---------------------------------------------------------------------------
# LLM-unavailable path: pipeline continues without a provider
# ---------------------------------------------------------------------------
def test_orchestrator_no_llm_marks_blocked_stage_not_failed():
    orch = DocumentIntelligenceOrchestrator()
    assert not orch.llm.is_configured()

    data = b"name\nAlice\n"
    up = orch.upload_document(
        tenant_id="t1",
        user_id="u1",
        filename="roster.csv",
        data=data,
        mime_type="text/csv",
        # The pipeline reads the raw bytes from the document context.
        context={"_file_data": data},
    )
    doc_id = up["document"]["id"]
    result = orch.start_processing_sync(doc_id, "t1", "u1")
    # No crash: run completes, LLM stage is blocked.
    assert result["run"]["status"] == "completed"
    assert result["llm_blocked"] is True
    assert result["run"]["stages"]["llm_understanding"]["status"] == "blocked"
    # Schema mapping was deferred to manual input.
    assert result["run"]["stages"]["schema_mapping"]["status"] == "blocked"


def test_llm_gateway_raises_deterministically_without_provider():
    import asyncio
    from document_intelligence.llm import (
        LLMGateway,
        LLMUnavailableError,
        MockProvider,
    )
    gateway = LLMGateway()
    assert gateway.provider_id() is None

    async def _run():
        from document_intelligence.llm import StructuredRequest
        req = StructuredRequest(
            task="document.classify",
            system_instruction="x",
            input={},
            output_schema={},
        )
        with pytest.raises(LLMUnavailableError):
            await gateway.generate_structured(req)
        health = await gateway.health()
        assert health.status == "unavailable"

    asyncio.run(_run())


def test_mock_provider_succeeds_for_classify_task():
    import asyncio
    from document_intelligence.llm import LLMGateway, MockProvider, StructuredRequest
    gateway = LLMGateway(MockProvider({
        "document.classify": {
            "document_type": "academic_calendar",
            "candidate_modules": ["academic"],
        }
    }))

    async def _run():
        req = StructuredRequest(
            task="document.classify",
            system_instruction="x",
            input={},
            output_schema={},
        )
        resp = await gateway.generate_structured(req)
        assert resp.data["document_type"] == "academic_calendar"
        assert gateway.usage_log() and gateway.usage_log()[0]["task"] == \
            "document.classify"

    asyncio.run(_run())
