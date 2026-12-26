// tests/e2e/db.ts — independent DB verification (separate connection from the app).
//
// Every mutation test asserts DB state through THIS connection, never through
// the app's HTTP response alone. A 200 with no DB effect is a FAILURE.
import pg from "pg";

const URL =
  process.env.E2E_DB_URL ??
  "postgresql://gate_app:gate_app_dev_2026@127.0.0.1:5432/gate_monitor";

const client = new pg.Client({ connectionString: URL, ssl: false });
let connected = false;

async function ensureConnected() {
  if (!connected) {
    await client.connect();
    connected = true;
  }
}

export async function dbConnect() {
  await ensureConnected();
  return client;
}

export async function dbClose() {
  if (connected) {
    await client.end();
    connected = false;
  }
}

export async function db<T = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  await ensureConnected();
  return client.query<T>(text, params as never);
}

/** Fetch a single scalar / row. Returns null on zero rows. */
export async function dbOne<T = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  await ensureConnected();
  const r = await client.query<T>(text, params as never);
  return r.rows[0] ?? null;
}

export async function dbCount(
  table: string,
  where = "",
  params: unknown[] = [],
): Promise<number> {
  await ensureConnected();
  const r = await client.query(
    `SELECT count(*)::int AS n FROM ${table}${where ? ` WHERE ${where}` : ""}`,
    params as never,
  );
  return Number(r.rows[0].n);
}
