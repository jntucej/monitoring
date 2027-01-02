# CEJOS Student MCP Threat Model

- Forged student IDs: stripped by data isolation.
- Cross-student access: all SQL scoped by auth.userId.
- Role confusion: student_self family only contains student.
- academic:read bypass: academic.get_my_* overridden to student_self.
- Unbounded queries: 366-day max and pagination.
- Unpublished data: syllabus/materials only from published status.