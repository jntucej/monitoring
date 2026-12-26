import { query } from "./src/lib/postgres";
async function main() {
  try {
    const { rows } = await query(`SELECT column_name FROM information_schema.columns WHERE table_name='users' ORDER BY ordinal_position`);
    console.log("USERS COLUMNS:", rows.map(r=>r.column_name).join(", "));
    const { rows: ar } = await query(`SELECT column_name FROM information_schema.columns WHERE table_name='attendance_records' ORDER BY ordinal_position`);
    console.log("ATTENDANCE_RECORDS COLUMNS:", ar.map(r=>r.column_name).join(", "));
    const { rows: fa } = await query(`SELECT column_name FROM information_schema.columns WHERE table_name='faculty_assignments' ORDER BY ordinal_position`);
    console.log("FACULTY_ASSIGNMENTS COLUMNS:", fa.map(r=>r.column_name).join(", "));
  } catch(e: any) {
    console.error("ERR:", e.message);
  }
}
main();
