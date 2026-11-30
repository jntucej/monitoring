const resp = await fetch("http://localhost:3000/api/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", Host: "localhost:3000" },
  body: JSON.stringify({ login: "admin", password: "password123" }),
});
const j = await resp.json();
if (j?.success && j?.data?.token) {
  process.stdout.write(j.data.token);
  process.exit(0);
}
process.stdout.write("LOGIN_FAILED: " + JSON.stringify(j?.error ?? j));
process.exit(1);
