"""Emit Postgres DDL for the DI schema from the SQLAlchemy metadata."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "universityos" / "services" / "document_intelligence"))
from sqlalchemy.schema import CreateTable
from sqlalchemy.dialects import postgresql
from sqlalchemy import Column, String, Table
from pg_models import Base

for core in ("tenants", "users", "roles"):
    if core not in Base.metadata.tables:
        Table(core, Base.metadata, Column("id", String(64), primary_key=True))

order = [
    "documents", "document_processing_runs", "extraction_artifacts",
    "intelligence_results", "validation_results", "change_sets",
    "proposed_operations", "approval_requests", "execution_runs",
    "execution_operations", "intelligence_audit_events",
    "module_schema_registry", "module_field_registry",
    "module_validation_rules", "module_write_adapters",
    "approval_policies", "approval_policy_versions", "document_evidence",
    "document_jobs", "document_processing_events", "llm_provider_configs",
    "llm_usage_records", "execution_compensations",
]

sql = []
for name in order:
    tbl = Base.metadata.tables[name]
    stmt = str(CreateTable(tbl).compile(dialect=postgresql.dialect())).replace(
        "CREATE TABLE", "CREATE TABLE IF NOT EXISTS", 1)
    sql.append(stmt)
    sql.append("")

# indexes + unique constraints (skip FKs - embedded in the CREATE TABLE DDL)
for name in order:
    tbl = Base.metadata.tables[name]
    for ix in tbl.indexes:
        sql.append("CREATE INDEX IF NOT EXISTS %s ON %s (%s);"
                   % (ix.name, tbl.name, ", ".join(c.name for c in ix.columns)))
    for uc in tbl.constraints:
        if uc.__class__.__name__ == "UniqueConstraint" and uc.name:
            sql.append("ALTER TABLE %s ADD CONSTRAINT IF EXISTS %s UNIQUE (%s);"
                       % (tbl.name, uc.name, ", ".join(c.name for c in uc.columns)))

out = Path(__file__).parent.parent / "database" / "migrations" / "20281226000001_universityos_document_intelligence.sql"
header = """-- ============================================================================
-- 20281226000001_universityos_document_intelligence.sql
--
-- UniversityOS Document Intelligence Engine schema.
-- Generated from universityos/services/document_intelligence/pg_models.py
-- SQLAlchemy metadata. Idempotent (IF NOT EXISTS / ADD CONSTRAINT IF EXISTS).
--
-- FK targets: tenants/users/roles are the existing UniversityOS core
-- tables (present in prod); no competing identity is created here.
-- ============================================================================
"""
out.write_text(header + "\n".join(sql))
print("wrote", out, "tables:", len(order))
