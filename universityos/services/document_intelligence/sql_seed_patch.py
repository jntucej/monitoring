"""Port DocumentIntelligenceStores.seed_default_modules() to SQLStores.

SQLStores (postgres_repo.py) is shaped like DocumentIntelligenceStores but
does not define seed_default_modules, so the orchestrator's
`self.stores.seed_default_modules()` crashes when the engine is wired to
Postgres. This adds the method to SQLStores, reusing the in-memory
implementation's registration logic against the SQL module_registry store.

Importable as:  from postgres_repo import install_seed_default_modules
Or directly:     SQLStores.seed_default_modules = <patched>
"""
from __future__ import annotations


def install_sql_seed_default_modules() -> None:
    """Monkey-patch SQLStores.seed_default_modules so the orchestrator's
    call works against a Postgres-backed store set.

    Idempotent: safe to call multiple times.
    """
    from . import postgres_repo
    from . import stores as stores_mod

    def seed_default_modules(self):
        # Register the canonical UniversityOS modules into the SQL
        # module registry (idempotent: re-registering replaces rows for
        # the same module). Mirrors DocumentIntelligenceStores.seed_default_modules.
        from .contracts import ModuleEntitySchema, ModuleRegistration

        academic = ModuleRegistration(
            module="academic", version="1.0.0",
            description="Academic calendar, semesters, subjects, and events",
            entities=[ModuleEntitySchema(
                module="academic", entity="academic_event",
                description="Academic calendar events (exams, holidays, semester starts)",
                schema_version=3, operations=["create", "update"],
                required_fields=["name", "startDate", "endDate", "academicYear"],
                optional_fields=["location", "notes", "category"],
                field_types={"name": "string", "startDate": "date",
                             "endDate": "date", "academicYear": "string",
                             "location": "string", "notes": "string",
                             "category": "enum"},
                enum_values={"category": ["exam", "holiday", "semester", "event"]},
                validation_rules=[
                    {"rule": "valid_date", "field": "startDate"},
                    {"rule": "valid_date", "field": "endDate"},
                    {"rule": "date_order", "field": "startDate,endDate"},
                    {"rule": "academic_year_match", "field": "academicYear"},
                ],
            )],
        )
        tpo = ModuleRegistration(
            module="tpo", version="1.0.0",
            description="Training & placement office data",
            entities=[ModuleEntitySchema(
                module="tpo", entity="placement_drive",
                description="Campus / off-campus placement drives",
                schema_version=1, operations=["create", "update"],
                required_fields=["title", "company", "date"],
                optional_fields=["mode", "department"],
                field_types={"title": "string", "company": "string",
                             "date": "date", "mode": "enum",
                             "department": "string"},
                enum_values={"mode": ["campus", "off-campus", "hybrid"]},
                validation_rules=[{"rule": "valid_date", "field": "date"}],
            )],
        )
        faculty = ModuleRegistration(
            module="faculty", version="1.0.0",
            description="Faculty records and subject allocations",
            entities=[ModuleEntitySchema(
                module="faculty", entity="faculty_profile",
                description="Faculty profile",
                schema_version=1, operations=["create", "update"],
                required_fields=["name", "employee_id"],
                optional_fields=["department", "designation"],
                field_types={"name": "string", "employee_id": "string",
                             "department": "string", "designation": "string"},
                validation_rules=[],
            )],
        )
        students = ModuleRegistration(
            module="students", version="1.0.0",
            description="Student records and enrolments",
            entities=[ModuleEntitySchema(
                module="students", entity="student_profile",
                description="Student profile / enrolment",
                schema_version=1, operations=["create", "update"],
                required_fields=["name", "roll_number"],
                optional_fields=["department", "year", "program"],
                field_types={"name": "string", "roll_number": "string",
                             "department": "string", "year": "string",
                             "program": "string"},
                validation_rules=[],
            )],
        )
        for reg in (academic, tpo, faculty, students):
            self.module_registry.register(reg)

    postgres_repo.SQLStores.seed_default_modules = seed_default_modules
