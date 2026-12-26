"""Deterministic validation engine.

Validation is the single most important layer. The LLM proposes;
the validation engine disposes. It is pure, deterministic Python with
no model calls. It runs on every proposed change-set before submission
and re-runs at execution time to catch concurrent modifications.

Rule categories:
- Schema conformance: required fields present, types match registry.
- Date validity: ISO-8601 dates, date ordering, academic year range.
- Enum conformance: values within the registered enum set.
- Referential integrity: target_id / relationship targets exist.
- Duplicate detection: an identical create already exists in the module.
- Existing-record conflicts: update before_json mismatches current record.
- Business rules: module-specific rules declared in the schema registry.
- Tenant isolation: operation targets the requesting tenant's records.
- Field-level permissions: required_permissions are enforced per user.
- Operation allowance: operation type registered for the entity.

Findings are structured, machine-readable, and include a human-readable
explanation, the actual and expected values, and an evidence reference.
Critical and error findings block execution; warnings do not.

Never treat LLM confidence as proof of correctness: every proposed value
is validated deterministically against the registry, independent of any
model score.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set

from .contracts import (
    ChangeSet,
    ProposedOperation,
    ValidationFinding,
    ValidationSeverity,
    new_event_id,
)
from .stores import ModuleRegistryStore


# ---------------------------------------------------------------------------
# Date helpers (deterministic, no external deps)
# ---------------------------------------------------------------------------
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def is_valid_iso_date(value: Any) -> bool:
    if not isinstance(value, str) or not _ISO_DATE_RE.match(value):
        return False
    try:
        datetime.fromisoformat(value)
        return True
    except ValueError:
        return False


def date_order_valid(start: str, end: str) -> bool:
    if not (is_valid_iso_date(start) and is_valid_iso_date(end)):
        return False
    return start <= end


def academic_year_matches(year_field: str, start_date: str, end_date: str) -> bool:
    """Check that the academicYear field covers the date range.

    A academicYear like "2027-2028" is valid for dates spanning
    Aug 2027 – Jul 2028 (typical). We check that the start year of
    the date range falls within the declared academic year range."""
    if not year_field:
        return False
    parts = year_field.split("-")
    if len(parts) != 2:
        return False
    try:
        ay_start, ay_end = int(parts[0]), int(parts[1])
        d_start = int(start_date[:4])
        d_end = int(end_date[:4])
        return ay_start <= d_start <= ay_end and ay_start <= d_end <= ay_end + 1
    except (ValueError, IndexError):
        return False


# ---------------------------------------------------------------------------
# Business-rule evaluation helpers
# ---------------------------------------------------------------------------
def _eval_business_rule(rule: Dict[str, Any], data: Dict[str, Any]) -> bool:
    """Evaluate a single business-rule dict against `data`.

    Supported rule shapes:
    - {"op": "field_present", "field": "x"}
    - {"op": "field_not_empty", "field": "x"}
    - {"op": "type", "field": "x", "type": "string|number|date|boolean"}
    - {"op": "date_before", "field": "start", "before": "end"}
    - {"op": "enum_in", "field": "x", "values": [...]}
    - {"op": "gt", "field": "x", "threshold": 5}
    - {"op": "lt", "field": "x", "threshold": 5}
    - {"op": "gte", "field": "x", "threshold": 5}
    - {"op": "lte", "field": "x", "threshold": 5}
    - {"op": "custom", "name": "..."}  -> unknown custom rules pass
    """
    op = rule.get("op")
    field = rule.get("field")

    def get(v):
        return data.get(field)

    if op == "field_present":
        return field in data and data[field] is not None and data[field] != ""
    if op == "field_not_empty":
        v = data.get(field)
        return v is not None and v != ""
    if op == "type":
        v = data.get(field)
        if v is None:
            return True  # absence is handled by required-field rules
        t = rule.get("type")
        if t == "string":
            return isinstance(v, str)
        if t == "number":
            return isinstance(v, (int, float)) and not isinstance(v, bool)
        if t == "boolean":
            return isinstance(v, bool)
        if t == "date":
            return is_valid_iso_date(v)
        return True
    if op == "date_before":
        start = data.get(field)
        before = data.get(rule.get("before", ""))
        return bool(start and before and date_order_valid(str(start), str(before)))
    if op == "enum_in":
        v = data.get(field)
        if v is None:
            return True
        return v in rule.get("values", [])
    if op in ("gt", "gte", "lt", "lte"):
        v = data.get(field)
        thr = rule.get("threshold")
        if v is None or thr is None:
            return True
        try:
            nv = float(v)
            nt = float(thr)
        except (TypeError, ValueError):
            return False
        if op == "gt":
            return nv > nt
        if op == "gte":
            return nv >= nt
        if op == "lt":
            return nv < nt
        return nv <= nt
    # Unknown/custom rules: cannot evaluate deterministically -> pass
    return True


# ---------------------------------------------------------------------------
# Referential integrity
# ---------------------------------------------------------------------------
def _resolve_relationship_target(target_ref: str) -> Optional[tuple]:
    """Resolve a ``module.entity`` relationship target string.

    Returns ``(module_id, entity_id)`` or None if malformed."""
    if not isinstance(target_ref, str) or "." not in target_ref:
        return None
    module_id, _, entity_id = target_ref.partition(".")
    return module_id, entity_id


# ---------------------------------------------------------------------------
# Validator
# ---------------------------------------------------------------------------
class ValidationEngine:
    """Deterministic, schema-aware validator. No model calls.

    `user` is an optional dict describing the requesting principal:
        {"user_id": str, "tenant_id": str, "capabilities": [str]}
    When supplied, field-level permission and tenant-isolation rules are
    enforced. When omitted those rules are skipped (e.g. internal jobs).
    """

    POLICY_VERSION = "1.0"

    def __init__(self, registry: ModuleRegistryStore,
                 user: Optional[Dict[str, Any]] = None) -> None:
        self._registry = registry
        user = user or {}
        # _caps_provided=False means no capability info at all (internal jobs);
        # RBAC is skipped. A provided capabilities list (even empty) is real.
        self._user = dict(user)
        self._user["_caps_provided"] = "capabilities" in user

    # -- public -------------------------------------------------------------
    def validate_change_set(self, cs: ChangeSet,
                            existing_records: Optional[Dict[str, Any]] = None,
                            user: Optional[Dict[str, Any]] = None,
                            ) -> List[ValidationFinding]:
        """Run all applicable rules against a change set.

        `existing_records` is an optional dict:
            {target_id: record_dict} for update/delete operations.
        When provided, referential-integrity, duplicate, and
        existing-record-conflict checks run against it. When not
        provided those checks are skipped (the execution engine performs
        them at apply time).

        `user` is an optional dict describing the requesting principal:
            {"user_id": str, "tenant_id": str, "capabilities": [str]}
        When supplied, field-level permission and tenant-isolation rules
        are enforced."""
        # Only override the constructor-provided user context when a user is
        # explicitly passed to this call. Otherwise keep the engine context
        # (e.g. set at construction time) so tests/orchestrators that build the
        # engine with a user don't lose it on every validate_change_set call.
        if user is not None:
            self._user = dict(user or {})
            self._user["_caps_provided"] = "capabilities" in (user or {})
        findings: List[ValidationFinding] = []
        for op in cs.operations:
            findings.extend(self._validate_operation(op, cs, existing_records))
        return findings

    # -- per-operation -------------------------------------------------------
    def _validate_operation(
        self,
        op: ProposedOperation,
        cs: ChangeSet,
        existing_records: Optional[Dict[str, Any]],
    ) -> List[ValidationFinding]:
        findings: List[ValidationFinding] = []
        run_id = f"val-{cs.id}"
        doc_id = cs.document_id
        data = op.after_json or {}

        entity = self._registry.find_entity(op.target_module, op.target_entity)
        if entity is None:
            findings.append(self._finding(
                run_id, doc_id, "entity_not_registered",
                ValidationSeverity.CRITICAL.value, "", "fail",
                f"Entity '{op.target_entity}' is not registered in module "
                f"'{op.target_module}'. The LLM may have invented this target.",
            ))
            return findings

        # Operation type must be registered
        if op.operation_type not in entity.operations:
            findings.append(self._finding(
                run_id, doc_id, f"operation_not_permitted:{op.operation_type}",
                ValidationSeverity.CRITICAL.value, "", "fail",
                f"Operation '{op.operation_type}' is not permitted for entity "
                f"'{op.target_entity}'. Allowed: {entity.operations}",
                actual_value=op.operation_type,
                expected_value=entity.operations,
            ))
            return findings

        # Tenant isolation: the record being touched must belong to the
        # requesting tenant. Skip when no user context is available.
        user_tenant = self._user.get("tenant_id")
        if user_tenant is not None:
            rec_tenant = None
            if existing_records and op.target_id:
                rec = existing_records.get(op.target_id)
                if isinstance(rec, dict):
                    rec_tenant = rec.get("tenant_id")
            elif op.before_json and isinstance(op.before_json, dict):
                rec_tenant = op.before_json.get("tenant_id")
            if rec_tenant is not None and rec_tenant != user_tenant:
                findings.append(self._finding(
                    run_id, doc_id, "tenant_isolation_violation",
                    ValidationSeverity.CRITICAL.value,
                    f".{op.target_id or ''}", "fail",
                    f"Operation targets record '{op.target_id}' belonging to "
                    f"tenant '{rec_tenant}', but the requester is in tenant "
                    f"'{user_tenant}'. Cross-tenant access is forbidden.",
                    actual_value=rec_tenant,
                    expected_value=user_tenant,
                ))
                return findings

        # Required fields
        for fld in entity.required_fields:
            if op.operation_type == "create" and fld not in data:
                findings.append(self._finding(
                    run_id, doc_id, f"required_field_missing:{fld}",
                    ValidationSeverity.ERROR.value, f".{fld}", "fail",
                    f"Required field '{fld}' is missing from the create "
                    f"operation.",
                    actual_value=None,
                    expected_value=fld,
                ))
            elif op.operation_type == "update" and fld in data and \
                    (data[fld] is None or data[fld] == ""):
                findings.append(self._finding(
                    run_id, doc_id, f"required_field_empty:{fld}",
                    ValidationSeverity.ERROR.value, f".{fld}", "fail",
                    f"Required field '{fld}' is empty/null in the update.",
                    actual_value=data.get(fld),
                    expected_value="non-empty value",
                ))

        # Type conformance
        for fld, val in data.items():
            expected_type = entity.field_types.get(fld)
            if expected_type is None:
                findings.append(self._finding(
                    run_id, doc_id, f"unknown_field:{fld}",
                    ValidationSeverity.ERROR.value, f".{fld}", "fail",
                    f"Field '{fld}' is not in the registered schema for "
                    f"'{entity.entity}'. The LLM may have invented this field.",
                    actual_value=val,
                    expected_value="registered field",
                ))
                continue
            findings.extend(self._check_type(
                run_id, doc_id, fld, val, expected_type, entity,
            ))

        # Enum conformance (dedicated path so we can report allowed set)
        for fld in data:
            if entity.field_types.get(fld) == "enum":
                val = data[fld]
                allowed = entity.enum_values.get(fld, [])
                if allowed and val not in allowed:
                    findings.append(self._finding(
                        run_id, doc_id, f"enum_value_invalid:{fld}",
                        ValidationSeverity.ERROR.value, f".{fld}", "fail",
                        f"Field '{fld}' value '{val}' is not in the "
                        f"allowed set {allowed}.",
                        actual_value=val,
                        expected_value=allowed,
                    ))

        # Date rules (apply to entities with startDate/endDate)
        if "startDate" in data or "endDate" in data:
            start = str(data.get("startDate", ""))
            end = str(data.get("endDate", ""))
            if start and end and not date_order_valid(start, end):
                findings.append(self._finding(
                    run_id, doc_id, "date_order",
                    ValidationSeverity.ERROR.value, ".startDate,.endDate",
                    "fail",
                    f"startDate ({start}) must be before or equal to "
                    f"endDate ({end}).",
                    actual_value={"startDate": start, "endDate": end},
                    expected_value="startDate <= endDate",
                ))
            ay = str(data.get("academicYear", ""))
            if ay and start and end:
                if not academic_year_matches(ay, start, end):
                    findings.append(self._finding(
                        run_id, doc_id, "academic_year_mismatch",
                        ValidationSeverity.ERROR.value, ".academicYear",
                        "fail",
                        f"academicYear '{ay}' does not match the date range "
                        f"{start} to {end}.",
                        actual_value={"academicYear": ay,
                                      "startDate": start,
                                      "endDate": end},
                        expected_value="academicYear covers date range",
                    ))

        # Referential integrity: relationship targets must exist in the
        # target module/entity.
        if existing_records:
            rel_findings = self._check_referential_integrity(
                run_id, doc_id, entity, data, existing_records,
            )
            findings.extend(rel_findings)

        # Delete operations: explicit intent check
        if op.operation_type == "delete":
            if op.target_id is None:
                findings.append(self._finding(
                    run_id, doc_id, "delete_missing_target",
                    ValidationSeverity.CRITICAL.value, ".target_id", "fail",
                    "Delete operation has no target_id. Deletion requires "
                    "an explicit record reference.",
                    actual_value=None,
                    expected_value="target_id",
                ))
            if existing_records and op.target_id and \
                    op.target_id not in existing_records:
                findings.append(self._finding(
                    run_id, doc_id, "delete_target_not_found",
                    ValidationSeverity.WARNING.value, ".target_id", "warn",
                    f"Target record '{op.target_id}' not found. It may have "
                    "already been deleted or the reference is stale.",
                    actual_value=op.target_id,
                    expected_value="existing record id",
                ))

        # Existing-record conflict for updates: before_json must match the
        # current record (optimistic concurrency).
        if op.operation_type == "update" and existing_records and \
                op.target_id and op.target_id in existing_records:
            current = existing_records[op.target_id]
            before = op.before_json or {}
            conflicting = []
            for fld, bv in before.items():
                cv = current.get(fld)
                if bv != cv:
                    conflicting.append(
                        (fld, bv, cv))
            if conflicting:
                detail = "; ".join(
                    f"{f} changed from {cur!r} to {bv!r}"
                    for f, bv, cur in conflicting)
                findings.append(self._finding(
                    run_id, doc_id, "existing_record_conflict",
                    ValidationSeverity.CRITICAL.value,
                    ".before_json", "fail",
                    f"Update for record '{op.target_id}' is stale: "
                    f"{detail}. Re-read the record and retry.",
                    actual_value={f: bv for f, bv, _ in conflicting},
                    expected_value={f: cur for f, _, cur in conflicting},
                ))

        # Duplicate detection for create operations (blocking: an identical
        # create already exists in the module).
        if op.operation_type == "create" and existing_records:
            dup = self._check_duplicate(op, entity, existing_records)
            if dup:
                findings.append(self._finding(
                    run_id, doc_id, "duplicate_record",
                    ValidationSeverity.CRITICAL.value, "", "fail",
                    f"A record with the same key fields already exists: "
                    f"{dup}.",
                    actual_value=data,
                    expected_value="no existing record with same keys",
                ))

        # Field-level permissions: required_permissions enforced per user.
        # Admin-level capabilities (admin.read / infrastructure.read) override
        # entity-specific grants so admins can manage any module. When no
        # capability info is available at all (capabilities key absent, i.e.
        # internal jobs / direct orchestrator calls) RBAC is skipped entirely.
        if self._user.get("_caps_provided") is False:
            missing = set()
        else:
            user_caps = set(self._user.get("capabilities", []))
            required = set(entity.required_permissions or [])
            missing = required - user_caps
        if missing and not (
            set(self._user.get("capabilities", [])) & {"admin.read", "infrastructure.read"}
        ):
            findings.append(self._finding(
                run_id, doc_id, "field_permission_missing",
                ValidationSeverity.CRITICAL.value, "", "fail",
                f"Write to entity '{entity.entity}' requires permissions "
                f"{sorted(required)}, but the caller only holds "
                f"{sorted(user_caps)}. Missing: {sorted(missing)}. The LLM "
                f"cannot self-authorize these permissions.",
                actual_value=sorted(user_caps),
                expected_value=sorted(required),
            ))

        # Business constraints declared in the schema registry.
        for rule in entity.validation_rules or []:
            if not _eval_business_rule(rule, data):
                findings.append(self._finding(
                    run_id, doc_id, f"business_rule:{rule.get('name', rule.get('op', 'rule'))}",
                    ValidationSeverity.ERROR.value,
                    f".{rule.get('field', '')}", "fail",
                    f"Business rule '{rule.get('name', rule.get('op', 'rule'))}' "
                    f"failed for field '{rule.get('field', '')}'.",
                    actual_value=data.get(rule.get("field", "")),
                    expected_value=rule,
                ))

        return findings

    # -- type checks ---------------------------------------------------------
    def _check_type(
        self,
        run_id: str,
        doc_id: str,
        field_name: str,
        value: Any,
        expected: str,
        entity: Any,
    ) -> List[ValidationFinding]:
        findings: List[ValidationFinding] = []
        if expected == "string" and not isinstance(value, str):
            findings.append(self._finding(
                run_id, doc_id, f"type_mismatch:{field_name}",
                ValidationSeverity.ERROR.value, f".{field_name}", "fail",
                f"Field '{field_name}' must be a string, got "
                f"{type(value).__name__}: {value!r}",
                actual_value=value,
                expected_value="string",
            ))
        elif expected == "number":
            if not isinstance(value, (int, float)) or isinstance(value, bool):
                findings.append(self._finding(
                    run_id, doc_id, f"type_mismatch:{field_name}",
                    ValidationSeverity.ERROR.value, f".{field_name}", "fail",
                    f"Field '{field_name}' must be a number, got "
                    f"{type(value).__name__}: {value!r}",
                    actual_value=value,
                    expected_value="number",
                ))
        elif expected == "boolean" and not isinstance(value, bool):
            findings.append(self._finding(
                run_id, doc_id, f"type_mismatch:{field_name}",
                ValidationSeverity.ERROR.value, f".{field_name}", "fail",
                f"Field '{field_name}' must be a boolean, got {value!r}",
                actual_value=value,
                expected_value="boolean",
            ))
        elif expected == "date" and not is_valid_iso_date(value):
            findings.append(self._finding(
                run_id, doc_id, f"invalid_date:{field_name}",
                ValidationSeverity.ERROR.value, f".{field_name}", "fail",
                f"Field '{field_name}' must be an ISO date (YYYY-MM-DD), "
                f"got: {value!r}",
                actual_value=value,
                expected_value="YYYY-MM-DD",
            ))
        elif expected == "enum":
            # handled by dedicated enum path to report allowed set
            pass
        return findings

    def _check_referential_integrity(
        self,
        run_id: str,
        doc_id: str,
        entity: Any,
        data: Dict[str, Any],
        existing_records: Dict[str, Any],
    ) -> List[ValidationFinding]:
        """Verify relationship targets point at existing records.

        `relationships` maps relation_name -> [target_module.entity].
        For each declared relationship we look for a field in `data`
        named like ``<relation_name>_id`` (e.g. ``academic_year_id``) and
        confirm that id exists among existing records of the target
        module/entity."""
        findings: List[ValidationFinding] = []
        relationships = entity.relationships or {}
        for relation_name, targets in relationships.items():
            if not targets:
                continue
            id_field = f"{relation_name}_id"
            target_id = data.get(id_field)
            if target_id is None:
                continue
            target_ref = targets[0]
            resolved = _resolve_relationship_target(target_ref)
            if resolved is None:
                findings.append(self._finding(
                    run_id, doc_id, f"referential_integrity:{id_field}",
                    ValidationSeverity.ERROR.value, f".{id_field}", "fail",
                    f"Relationship '{relation_name}' has a malformed target "
                    f"reference '{target_ref}'.",
                    actual_value=target_ref,
                    expected_value="module.entity",
                ))
                continue
            target_module, _target_entity = resolved
            # Find records in existing_records belonging to the target module.
            found = False
            for rec_id, rec in existing_records.items():
                if not isinstance(rec, dict):
                    continue
                if rec.get("module") != target_module:
                    continue
                if rec.get("entity") != _target_entity:
                    continue
                if rec.get("id") == target_id or rec_id == target_id:
                    found = True
                    break
            if not found:
                findings.append(self._finding(
                    run_id, doc_id, f"referential_integrity:{id_field}",
                    ValidationSeverity.ERROR.value, f".{id_field}", "fail",
                    f"Relationship '{relation_name}' references "
                    f"'{target_ref}.{target_id}' which does not exist in the "
                    f"module registry.",
                    actual_value=target_id,
                    expected_value="existing record id in " + target_ref,
                ))
        return findings

    def _check_duplicate(
        self,
        op: ProposedOperation,
        entity: Any,
        existing_records: Dict[str, Any],
    ) -> Optional[str]:
        """Check if a create operation duplicates an existing record.

        A duplicate is when all required fields match an existing record's
        values. Returns the matching record id or None."""
        data = op.after_json or {}
        key_fields = entity.required_fields[:3]  # use first 3 as key
        for rec_id, rec in existing_records.items():
            if not isinstance(rec, dict):
                continue
            match = all(
                str(rec.get(k, "")) == str(data.get(k, ""))
                for k in key_fields if data.get(k) is not None
            )
            if match:
                return rec_id
        return None

    # -- helpers -------------------------------------------------------------
    @staticmethod
    def _finding(
        run_id: str,
        doc_id: str,
        rule_id: str,
        severity: str,
        field_path: str,
        result: str,
        message: str,
        actual_value: Optional[Any] = None,
        expected_value: Optional[Any] = None,
    ) -> ValidationFinding:
        return ValidationFinding(
            id=new_event_id(),
            processing_run_id=run_id,
            document_id=doc_id,
            rule_id=rule_id,
            severity=severity,
            field_path=field_path,
            result=result,
            message=message,
            actual_value=actual_value,
            expected_value=expected_value,
        )
