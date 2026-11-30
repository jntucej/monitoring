// Get a bearer token for the headless UI smoke test.
// Reads SMOKE_USER / SMOKE_PASS (falls back to the seed admin account, which
// ships in the gitignored all_role_credentials.csv — dev-only, not a secret).
const user = process.env.SMOKE_USER || "admin";
const pass = process.env.SMOKE_PASS || "password123";

const resp = await fetch("http://localhost:3000/api/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", Host: "localhost:3000" },
  body: JSON.stringify({ login: user, password: pass }),
});
const j = await resp.json();
if (j?.success && j?.data?.token) {
  process.stdout.write(j.data.token);
  process.exit(0);
}
process.stdout.write("LOGIN_FAILED: " + JSON.stringify(j?.error ?? j));
process.exit(1);
