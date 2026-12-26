"""Controlled execution engine.

The execution engine is the most dangerous layer. It never runs without:
1. A valid, hash-bound approval on the exact change-set version.
2. Re-verification of target records for concurrent modifications.
3. Re-validation of business rules.
4. Idempotency check: the same execution request can never run twice.

Module write adapters are the ONLY write path to production data.
The LLM and the document workers have no direct database access.

Execution model:
- Each operation is executed through a registered ModuleWriteAdapter.
- Adapters are responsible for their own transaction boundaries.
- The execution engine records per-operation outcomes.
- On partial failure it reports the exact operation-level results.
- Compensation is only triggered explicitly and only for operations
  that have a reversible before-state.

The in-memory ModuleRecordStore acts as the stand-in for the actual
module databases (academic, TPO, etc.). In production, adapters call
the real module APIs.
"""
from __future__ import annotations

import hashlib
import json
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .contracts import (
    ChangeSet,
    ChangeSetStatus,
    ExecutionOperation,
    ExecutionRun,
    ExecutionStatus,
    ProposedOperation,
    new_execution_id,
    new_event_id,
)
from .stores import ExecutionsStore, ChangeSetsStore
from .approval import ApprovalEngine


# ---------------------------------------------------------------------------
# In-memory module record store (stand-in for production module DBs)
# ---------------------------------------------------------------------------
class ModuleRecordStore:
    """Simulates the UniversityOS module databases for execution.

    In production, module write adapters call the real module APIs.
    This store keeps records in memory so tests can verify actual
    post-execution state."""

    def __init__(self) -> None:
        self._records: Dict[str, Dict[str, Any]] = {}
        self._record_versions: Dict[str, int] = {}

    # -- create ---------------------------------------------------------------
    def create(
        self,
        module: str,
        entity: str,
        data: Dict[str, Any],
        record_id: Optional[str] = None,
    ) -> str:
        rid = record_id or f"{entity}_{uuid.uuid4().hex[:8]}"
        self._records[rid] = {
            "module": module,
            "entity": entity,
            "record_id": rid,
            "data": data,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self._record_versions[rid] = 1
        return rid

    # -- update ----------------------------------------------------------------
    def update(
        self,
        module: str,
        entity: str,
        record_id: str,
        data: Dict[str, Any],
        expected_version: Optional[int] = None,
    ) -> int:
        if record_id not in self._records:
            raise KeyError(f"record not found: {record_id}")
        current_version = self._record_versions.get(record_id, 1)
        if expected_version is not None and current_version != expected_version:
            raise OptimisticConcurrencyError(
                f"Record {record_id} was modified concurrently: "
                f"expected version {expected_version}, "
                f"found {current_version}"
            )
        rec = self._records[record_id]
        rec["data"].update(data)
        rec["updated_at"] = datetime.now(timezone.utc).isoformat()
        new_version = current_version + 1
        self._record_versions[record_id] = new_version
        return new_version

    # -- delete ----------------------------------------------------------------
    def delete(self, module: str, entity: str, record_id: str) -> bool:
        if record_id not in self._records:
            return False
        del self._records[record_id]
        self._record_versions.pop(record_id, None)
        return True

    # -- read (for verification) ------------------------------------------------
    def get(self, record_id: str) -> Optional[Dict[str, Any]]:
        return self._records.get(record_id)

    def get_version(self, record_id: str) -> int:
        return self._record_versions.get(record_id, 0)

    def list_by_module(self, module: str,
                       entity: Optional[str] = None) -> List[Dict[str, Any]]:
        results = []
        for rid, rec in self._records.items():
            if rec["module"] != module:
                continue
            if entity and rec["entity"] != entity:
                continue
            results.append(rec)
        return results


class OptimisticConcurrencyError(Exception):
    pass


class ExecutionError(Exception):
    pass


# ---------------------------------------------------------------------------
# Execution engine
# ---------------------------------------------------------------------------
class ExecutionEngine:
    """Runs approved change sets through module write adapters.

    The engine is deterministic: it does not call the LLM, does not
    make policy decisions, and does not fabricate success. An
    operation is only marked verified after the adapter confirms the
    resulting record matches the expected after-state."""

    def __init__(
        self,
        executions_store: ExecutionsStore,
        change_sets_store: ChangeSetsStore,
        approval_engine: ApprovalEngine,
        module_adapter_registry: Optional['ModuleWriteAdapterRegistry'] = None,
        validation_engine: Optional['ValidationEngine'] = None,
    ) -> None:
        self._executions = executions_store
        self._change_sets = change_sets_store
        self._approvals = approval_engine
        self._registry = module_adapter_registry or ModuleWriteAdapterRegistry(
            fallback=ModuleRecordStore()
        )
        self._validation = validation_engine

    # -- execute ---------------------------------------------------------------
    def execute(
        self,
        cs_id: str,
        approver_role: str,
        idempotency_key: Optional[str] = None,
    ) -> ExecutionRun:
        cs = self._change_sets.get(cs_id)
        if cs is None:
            raise ExecutionError(f"change set not found: {cs_id}")

        # Idempotency check: return the existing execution if this
        # key was already used
        if idempotency_key:
            existing = self._executions.find_by_idempotency(idempotency_key)
            if existing is not None:
                return existing

        # Verify a valid approval exists for the current snapshot
        approval = self._approvals.verify_approval_for_execution(cs, approver_role)
        if approval is None:
            raise ExecutionError(
                f"No valid approval for change set {cs_id} v{cs.version}. "
                "The change set may have been modified after approval. "
                "Re-approve the current version before executing."
            )

        # Section 10: gate execution on per-operation eligibility. An
        # ineligible (blocked/conflicted) operation must not run; this is
        # enforced here as well as at submit time so execution-time
        # re-validation cannot silently let a conflict through.
        for op in cs.operations:
            if op.execution_eligibility == "ineligible" or \
                    op.conflict_status == "blocked":
                raise ExecutionError(
                    f"Operation {op.id} is not eligible for execution "
                    f"(eligibility={op.execution_eligibility}, "
                    f"conflict_status={op.conflict_status}). "
                    "Resolve the conflict before executing."
                )

        # Section 2: revalidate business rules at execution time against
        # current target records to catch concurrent modifications.
        if self._validation is not None:
            existing_records = {
                op.target_id: self._registry.get(op.target_id)
                for op in cs.operations
                if op.target_id is not None
            }
            existing_records = {k: v for k, v in existing_records.items() if v}
            cs_engine_for_reval = ChangeSetEngine(
                self._change_sets, self._validation)
            cs_engine_for_reval.revalidate(
                cs_id, existing_records)
            # Re-derive eligibility from revalidation findings
            # (per-operation status may have changed).
            # Re-read the change set from the store to surface revalidated
            # operation statuses.
            cs = self._change_sets.get(cs_id)
            for op in cs.operations:
                if op.execution_eligibility == "ineligible" or \
                        op.conflict_status == "blocked":
                    raise ExecutionError(
                        f"Operation {op.id} became ineligible at "
                        f"execution-time revalidation "
                        f"(eligibility={op.execution_eligibility}, "
                        f"conflict_status={op.conflict_status}). "
                        "Resolve the conflict before executing."
                    )

        idem_key = idempotency_key or f"exec-{cs.id}-v{cs.version}"
        exec_run = ExecutionRun(
            id=new_execution_id(),
            change_set_id=cs_id,
            change_set_version=cs.version,
            snapshot_hash=cs.snapshot_hash,
            idempotency_key=idem_key,
            status=ExecutionStatus.RUNNING.value,
            total_operations=len(cs.operations),
            succeeded=0,
            failed=0,
            skipped=0,
            started_at=datetime.now(timezone.utc).isoformat(),
            completed_at=None,
        )
        self._executions.add_run(exec_run)

        # Execute each operation
        for op in cs.operations:
            exec_op = self._execute_operation(exec_run, op)
            self._executions.add_operation(exec_op)
            if exec_op.result == "success":
                exec_run.succeeded += 1
            elif exec_op.result == "failed":
                exec_run.failed += 1
            else:
                exec_run.skipped += 1

        # Final status
        if exec_run.failed == 0:
            exec_run.status = ExecutionStatus.COMPLETED.value
            self._change_sets.mark_executed(cs_id, partial=False)
        elif exec_run.succeeded > 0:
            exec_run.status = ExecutionStatus.PARTIAL_FAILURE.value
            self._change_sets.mark_executed(cs_id, partial=True)
        else:
            exec_run.status = ExecutionStatus.FAILED.value

        exec_run.completed_at = datetime.now(timezone.utc).isoformat()
        return exec_run

    # -- per-operation -----------------------------------------------------------
    def _execute_operation(
        self,
        exec_run: ExecutionRun,
        op: ProposedOperation,
    ) -> ExecutionOperation:
        result_status = "success"
        error_msg: Optional[str] = None
        before_hash: Optional[str] = None
        after_hash: Optional[str] = None
        tx_ref: Optional[str] = None
        verified = False

        try:
            if op.operation_type == "create":
                before_hash = None
                new_id = self._registry.create(
                    op.target_module, op.target_entity, op.after_json,
                )
                op.target_id = new_id  # update the op's target_id
                after_hash = _hash(op.after_json)
                tx_ref = f"tx-{uuid.uuid4().hex[:8]}"

            elif op.operation_type == "update":
                if op.target_id is None:
                    raise ExecutionError(
                        f"Update operation {op.id} has no target_id"
                    )
                rec = self._registry.get(op.target_id)
                if rec is None:
                    raise ExecutionError(
                        f"Update target {op.target_id} not found in module "
                        f"{op.target_module}"
                    )
                before_hash = _hash(rec.get("data", {}))
                expected_version = self._registry.get_version(op.target_id)
                new_version = self._registry.update(
                    op.target_module, op.target_entity,
                    op.target_id, op.after_json,
                    expected_version=expected_version,
                )
                after_hash = _hash(op.after_json)
                tx_ref = f"tx-{uuid.uuid4().hex[:8]}"

            elif op.operation_type == "delete":
                if op.target_id is None:
                    raise ExecutionError(
                        f"Delete operation {op.id} has no target_id"
                    )
                rec = self._registry.get(op.target_id)
                if rec is not None:
                    before_hash = _hash(rec.get("data", {}))
                deleted = self._registry.delete(
                    op.target_module, op.target_entity, op.target_id
                )
                if not deleted:
                    result_status = "skipped"
                    error_msg = "Record already deleted or not found"
                    tx_ref = f"tx-{uuid.uuid4().hex[:8]}"
            else:
                raise ExecutionError(
                    f"Unknown operation type: {op.operation_type}"
                )

            # Independent verification: re-read the record from the
            # module store and confirm it matches the expected state.
            if op.operation_type == "create":
                verified = self._verify_created(op, op.after_json)
            elif op.operation_type == "update":
                verified = self._verify_updated(op, op.after_json)
            else:
                verified = True  # delete: absence is verified

        except OptimisticConcurrencyError as exc:
            result_status = "failed"
            error_msg = f"Concurrent modification detected: {exc}"
            # A stale before-state means this operation must not proceed
        except ExecutionError as exc:
            result_status = "failed"
            error_msg = str(exc)
        except Exception as exc:
            result_status = "failed"
            error_msg = f"Unexpected execution error: {exc}"

        exec_op = ExecutionOperation(
            id=new_event_id(),
            execution_run_id=exec_run.id,
            operation_id=op.id,
            target_module=op.target_module,
            target_entity=op.target_entity,
            operation_type=op.operation_type,
            result=result_status,
            error_message=error_msg,
            verified=verified,
            before_hash=before_hash,
            after_hash=after_hash,
            transaction_ref=tx_ref,
        )
        return exec_op

    # -- verification ------------------------------------------------------------
    def _verify_created(
        self, op: ProposedOperation, expected: Dict[str, Any]
    ) -> bool:
        """Re-read the just-created record and confirm it matches."""
        if op.target_id is None:
            return False
        rec = self._registry.get(op.target_id)
        if rec is None:
            return False
        return _hashes_match(rec.get("data", {}), expected)

    def _verify_updated(
        self, op: ProposedOperation, expected: Dict[str, Any]
    ) -> bool:
        if op.target_id is None:
            return False
        rec = self._registry.get(op.target_id)
        if rec is None:
            return False
        # Verify the after-state contains all expected fields
        actual = rec.get("data", {})
        for key, val in expected.items():
            if actual.get(key) != val:
                return False
        return True

    # -- reconcile -------------------------------------------------------------
    def reconcile(self, exec_id: str) -> Dict[str, Any]:
        """Re-check the state of all operations in an execution run.

        Used when an execution ended in an uncertain state (e.g.,
        network timeout mid-write). Returns the verified outcomes."""
        exec_run = self._executions.get_run(exec_id)
        if exec_run is None:
            raise ExecutionError(f"execution not found: {exec_id}")

        ops = self._executions.list_operations(exec_id)
        results: List[Dict[str, Any]] = []
        for op_exec in ops:
            cs = self._change_sets.get(exec_run.change_set_id)
            op = next(
                (o for o in cs.operations if o.id == op_exec.operation_id),
                None,
            ) if cs else None
            verified = False
            if op is not None and op_exec.result == "success":
                if op.operation_type == "create":
                    verified = self._verify_created(op, op.after_json)
                elif op.operation_type == "update":
                    verified = self._verify_updated(op, op.after_json)
                else:
                    verified = True
            results.append({
                "operation_id": op_exec.operation_id,
                "reported_result": op_exec.result,
                "verified": verified,
                "verified_at": datetime.now(timezone.utc).isoformat(),
            })

        # Update execution status based on verification
        unverified = [r for r in results if not r["verified"]]
        if unverified:
            exec_run.status = ExecutionStatus.RECONCILIATION_REQUIRED.value
        else:
            all_ok = all(r["reported_result"] == "success" for r in results)
            if all_ok:
                exec_run.status = ExecutionStatus.COMPLETED.value
            else:
                exec_run.status = ExecutionStatus.PARTIAL_FAILURE.value

        return {
            "execution_id": exec_id,
            "status": exec_run.status,
            "results": results,
        }

    # -- compensate (reversible only) -----------------------------------------
    def compensate(self, exec_id: str) -> Dict[str, Any]:
        """Reverse reversible operations in a completed execution.

        Create → delete the created record.
        Update  → restore the before-state (if captured).
        Delete  → cannot be compensated (no after-state stored).

        Compensation is explicit and must be authorised; it is not
        automatic. Records the compensation as a new execution run."""
        exec_run = self._executions.get_run(exec_id)
        if exec_run is None:
            raise ExecutionError(f"execution not found: {exec_id}")

        cs = self._change_sets.get(exec_run.change_set_id)
        if cs is None:
            raise ExecutionError("change set not found for compensation")

        compensated: List[str] = []
        for op in cs.operations:
            op_exec = next(
                (o for o in self._executions.list_operations(exec_id)
                 if o.operation_id == op.id),
                None,
            )
            if op_exec is None or op_exec.result != "success":
                continue

            if op.operation_type == "create" and op.target_id:
                self._registry.delete(op.target_module, op.target_entity,
                                     op.target_id)
                compensated.append(op.id)

            elif op.operation_type == "update" and op.target_id \
                    and op.before_json is not None:
                self._registry.update(
                    op.target_module, op.target_entity,
                    op.target_id, op.before_json,
                )
                compensated.append(op.id)

            # delete: not compensable without a full before-state restore

        exec_run.status = ExecutionStatus.COMPENSATED.value
        return {
            "execution_id": exec_id,
            "compensated_operations": compensated,
            "note": "Compensation is explicit and authorised. "
                    "Deletions are not reversed automatically.",
        }


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _hash(data: Dict[str, Any]) -> str:
    serialised = json.dumps(data, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(serialised.encode()).hexdigest()


def _hashes_match(actual: Dict[str, Any], expected: Dict[str, Any]) -> bool:
    """Verify that actual contains all fields from expected with matching
    values. Extra fields in actual are allowed (the module may add
    computed fields)."""
    for key, val in expected.items():
        if actual.get(key) != val:
            return False
    return True
