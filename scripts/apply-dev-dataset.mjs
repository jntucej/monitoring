// Apply scripts/seed-dev-dataset.sql against the dev gate_monitor database
// (idempotent). Usage: DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/gate_monitor node scripts/apply-dev-dataset.mjs
import { readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("FATAL: DATABASE_URL not set.");
  process.exit(1);
}
if (/prod|production|live/i.test(url)) {
  console.error("FATAL: DATABASE_URL looks production; refusing to seed dev data.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
const sql = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "seed-dev-dataset.sql"), "utf8");
try {
  await client.query("BEGIN");
  await client.query(sql);
  await client.query("COMMIT");
  const res = await client.query(
    `SELECT
      'students=' || (SELECT count(*) FROM users WHERE role='student')
      || ' faculty/staff/hod=' || (SELECT count(*) FROM users WHERE role IN ('faculty','staff','hod'))
      || ' occupancy=' || (SELECT count(*) FROM campus_occupancy)
      || ' student_details=' || (SELECT count(*) FROM student_details)
      || ' attendance(today)=' || (SELECT count(*) FROM attendance_records WHERE date=CURRENT_DATE) AS dev_dataset`
  );
  console.log("seeded:", res.rows[0].dev_dataset);
} catch (e) {
  await client.query("ROLLBACK");
  console.error("FATAL: seed failed, rolled back:", e.message);
  process.exit(1);
} finally {
  await client.end();
}
