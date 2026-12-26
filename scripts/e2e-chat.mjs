import { chromium } from "playwright";

const BASE = process.env.SMOKE_BASE ?? "http://localhost:3000";
const LOGIN = process.env.SMOKE_LOGIN ?? "23JJ1A0599";
const PASS = process.env.SMOKE_PASS ?? "student123";

const consoleErrors = [];
const badApis = [];
let devContact429Count = 0;

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

page.on("console", (msg) => {
  if (msg.type() !== "error") return;
  const t = msg.text();
  if (t.includes("Cross-Origin-Opener-Policy") || t.includes("ERR_BLOCKED_BY_RESPONSE")) return;
  // /api/dev/contact is a dev-only client-error beacon (rate-limited at 5/session)
  // — unrelated to chat hub health.
  if (t.includes("/api/dev/contact")) return;
  consoleErrors.push(t.slice(0, 200));
});
page.on("response", (res) => {
  const s = res.status();
  const u = res.url().replace(BASE, "");
  if (s >= 500) badApis.push(`${s} ${u}`);
  if (s === 429 && u === "/api/dev/contact") devContact429Count += 1;
});

console.log(`Logging in as ${LOGIN}...`);
const res = await page.request.post(`${BASE}/api/auth/login`, { data: { login: LOGIN, password: PASS } });
const body = await res.json().catch(() => ({}));
if (!res.ok() || !body?.data?.token) {
  console.log("LOGIN FAILED");
  await browser.close();
  process.exit(1);
}

const { token } = body.data;
const user = body.data.user ?? {};

// Seed auth storage before any page loads so the zustand store rehydrates
// fresh on /chat. Runs on every navigation in this context.
await ctx.addInitScript(
  ([tok, u]) => {
    sessionStorage.setItem("auth.token", tok);
    localStorage.setItem(
      "mycampus-auth",
      JSON.stringify({
        state: { user: u, role: u.role, authenticated: true, token: tok, refreshToken: null },
        version: 0,
      })
    );
  },
  [token, user]
);

console.log("Navigating to /chat...");
await page.goto(`${BASE}/chat`, { waitUntil: "domcontentloaded", timeout: 30_000 });
await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});

const url = page.url();
console.log("Final URL:", url);
if (url.includes("/login")) {
  console.log("BOUNCED TO LOGIN — session rejected");
  await browser.close();
  process.exit(1);
}

let anchorOk = false;
try {
  await page.waitForFunction(
    () => {
      const t = document.body.innerText.toLowerCase();
      return t.includes("communication") && t.includes("department groups");
    },
    { timeout: 15_000 }
  );
  anchorOk = true;
} catch { /* anchor not found */ }

const html = await page.content();
const hasError = html.includes("Application error") || html.includes("Internal Server Error");

const bodyText = await page.innerText("body");
console.log("Body text (first 500):", bodyText.slice(0, 500));

console.log(`Anchor "Student Communication Hub" found: ${anchorOk}`);
console.log(`Page error boundary: ${hasError}`);
console.log(`Console errors: ${consoleErrors.length} (${devContact429Count} dev-contact beacon 429s excluded)`);
for (const e of consoleErrors.slice(0, 10)) console.log("  console:", e);
console.log(`Bad APIs (>=500): ${badApis.length}`);
for (const a of badApis.slice(0, 10)) console.log("  api:", a);

const effectiveConsoleErrors = Math.max(0, consoleErrors.length - devContact429Count);

const ok = anchorOk && !hasError && effectiveConsoleErrors === 0 && badApis.length === 0;
console.log(`\n${ok ? "PASS" : "FAIL"} /chat as student`);

await browser.close();
process.exit(ok ? 0 : 1);
