"""Evidence <-> operation provenance linking.

Pure deterministic matching between the source-evidence records produced at
extraction time (one per table cell) and the proposed database operations.
The LLM proposes evidence references (coordinates such as
``table3.row7.name`` or ``sheet:Sheet1!A2``); this module resolves them to
the concrete EvidenceRecord ids and stamps the link back onto the evidence so
the chain source -> extracted value -> proposed operation -> validation
finding is never lost.

No model calls. Unknown references produce a new mapping evidence record
rather than silently dropping provenance.
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Tuple

from .contracts import EvidenceRecord, new_evidence_id
from .stores import EvidenceStore

# ref shapes: "table<idx>.row<idx>.<field>" or "sheet:<SheetName>!<cell>"
_TABLE_ROW_RE = re.compile(r"^table(\d+)\.row(\d+)\.([^.]+)$")
_SHEET_CELL_RE = re.compile(r"^sheet:([^!]+)!([A-Za-z][0-9]+)$")


def parse_evidence_ref(ref: str) -> Optional[Tuple[Dict[str, Any], str]]:
    """Parse an evidence reference into coordinates + destination field.

    Returns ``(coords, field_name)`` where coords is a dict of the known
    keys (table/row/sheet/cell). Returns None for unparseable refs."""
    ref = (ref or "").strip()
    if not ref:
        return None
    m = _TABLE_ROW_RE.match(ref)
    if m:
        return ({"table": int(m.group(1)), "row": int(m.group(2))},
                m.group(3))
    m = _SHEET_CELL_RE.match(ref)
    if m:
        return ({"sheet": m.group(1), "cell": m.group(2)}, "")
    return None


def _match_ref(
    records: List[EvidenceRecord], ref: str, field: str,
) -> Optional[EvidenceRecord]:
    parsed = parse_evidence_ref(ref)
    if parsed is None:
        return None
    coords, dest = parsed
    for rec in records:
        if coords.get("table") is not None:
            if rec.table != coords["table"] or rec.row != coords["row"]:
                continue
            if dest and (rec.field_name == dest or
                        f".{dest}" in (rec.field_path or "")):
                return rec
            # Fall back to positional match: same cell, any field.
            if rec.field_name == "" or dest == "":
                return rec
        elif coords.get("cell") is not None:
            if rec.sheet == coords.get("sheet") and rec.cell == coords["cell"]:
                return rec
    return None


class EvidenceLinker:
    """Resolves operation evidence_refs onto EvidenceStore records."""

    def __init__(self, store: EvidenceStore) -> None:
        self._store = store

    def link_operation(
        self,
        run_id: Optional[str],
        document_id: str,
        module: str,
        entity: str,
        change_set_id: str,
        operation_id: str,
        field: str,
        value: Any,
        evidence_refs: List[str],
        page: int = 0,
    ) -> List[EvidenceRecord]:
        """Attach provenance for one proposed operation field.

        For every resolvable ref the matched record is stamped with the
        destination (module/entity/field_name) and the operation link.
        Unresolvable refs create a new record (extraction_method="mapping")
        so no provenance is lost. Returns the records touched."""
        if run_id:
            records = self._store.list_by_run(run_id)
        else:
            records = self._store.list_by_document(document_id)
        touched: List[EvidenceRecord] = []
        for ref in evidence_refs:
            match = _match_ref(records, ref, field)
            if match is None:
                match = self._create_fallback_record(
                    run_id or "", document_id, module, entity,
                    field or _dest_field(ref), value, source_ref=ref,
                    page=page,
                )
            # When the caller did not name a field (op-level refs), the
            # reference itself carries it ("table0.row0.name" -> "name").
            self._stamp(match, ref, module, entity,
                        field or _dest_field(ref),
                        change_set_id, operation_id)
            touched.append(match)
        return touched

    def _stamp(self, rec: EvidenceRecord, source_ref: str, module: str,
                entity: str, field: str,
                change_set_id: str, operation_id: str) -> None:
        rec.source_ref = source_ref or rec.source_ref
        if module:
            rec.module = module
        if entity:
            rec.entity = entity
        if field and not rec.field_name:
            rec.field_name = field
        rec.change_set_id = change_set_id
        rec.operation_id = operation_id
        # Re-add to persist the mutation (store keeps the same object, but
        # this keeps any future copy-on-write store consistent).
        self._store.add(rec)

    def _create_fallback_record(
        self, run_id: str, document_id: str, module: str, entity: str,
        field: str, value: Any, source_ref: str = "", page: int = 0,
    ) -> EvidenceRecord:
        """A mapping-only record: the LLM proposed this field with no
        extractable cell, so we keep the value + the raw reference so the
        provenance chain is never empty."""
        rec = EvidenceRecord(
            id=new_evidence_id(),
            document_id=document_id,
            processing_run_id=run_id,
            page=page,
            original_text=str(value),
            normalized_value=value,
            extraction_method="mapping",
            field_path=field,
            module=module,
            entity=entity,
            field_name=field,
            source_ref=source_ref,
        )
        self._store.add(rec)
        return rec


def _dest_field(ref: str) -> str:
    parsed = parse_evidence_ref(ref)
    return parsed[1] if parsed else ""
