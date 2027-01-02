# CEJOS Student MCP Data Dependencies

| Tool | Source tables/funcs | Missing data handling |
|---|---|---|
| profile | resolveStudentContext | NO_STUDENT_RECORD |
| attendance | attendance_records | No records is explicit; unmapped remains UNMAPPED |
| timetable | class_periods + student_details | Empty means no classes |
| syllabus | syllabus_units + study_materials | Missing syllabus explicit; empty != zero |
| materials | study_materials | de-duplicated |
| subjects | academic-status | completion null when no units |
| exams | system_settings exam_schedule + attendance verdict | No upcoming exams explicit |
| results | academics payload | marks only |