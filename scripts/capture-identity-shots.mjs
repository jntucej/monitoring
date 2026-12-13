/**
 * Capture authenticated screenshots of the /identity (College IAM) module.
 *
 * Requires a dev server on BASE_URL and a seeded local dev database.
 *   node scripts/capture-identity-shots.mjs
 *
 * Writes PNGs into project-demonstration/07-application-evidence/screenshots/
 * and prints the rows to append to screen-index.csv.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const LOGIN = process.env.DEMO_LOGIN ?? "admin@jntucej.ac.in";
const PASSWORD = process.env.DEMO_PASSWORD ?? "admin@demo2026";
const OUT = path.resolve("project-demonstration/07-application-evidence/screenshots");

const PAGES = [
  { id: "SCR-IAM-01", route: "/identity", module: "overview", desc: "IAM overview — live counts, status cards, recent activity, module grid", expect: "Identity Overview" },
  { id: "SCR-IAM-02", route: "/identity/users", module: "users", desc: "User directory with status/role filters and bulk lifecycle actions", expect: "Users" },
  { id: "SCR-IAM-03", route: "/identity/users/usr-stu-001", module: "users", desc: "User detail — profile, role assignment, linked identities, sessions, audit", expect: "Institutional" },
  { id: "SCR-IAM-04", route: "/identity/provisioning", module: "provisioning", desc: "Provisioning — create account and pending-approval queue", expect: "Provisioning" },
  { id: "SCR-IAM-05", route: "/identity/imports", module: "imports", desc: "CSV import wizard and import history", expect: "Import" },
  { id: "SCR-IAM-06", route: "/identity/roles", module: "roles", desc: "Role catalogue with permission and assignment counts", expect: "Roles" },
  { id: "SCR-IAM-07", route: "/identity/roles/role-faculty", module: "roles", desc: "Role detail — permission matrix and assigned users", expect: "Permission matrix" },
  { id: "SCR-IAM-08", route: "/identity/providers", module: "providers", desc: "Identity providers with status and connection tests", expect: "Provider" },
  { id: "SCR-IAM-09", route: "/identity/sso", module: "sso", desc: "SSO configuration — PKCE, redirect URIs, scopes, live matching check", expect: "SSO", after: async (page) => {
      // Exercise the dry-run matching contract so the screenshot shows a result.
      await page.getByRole("button", { name: "Check match" }).click();
      await page.waitForTimeout(1200);
    } },
  { id: "SCR-IAM-10", route: "/identity/sessions", module: "sessions", desc: "Sessions and devices — masked ids, status filter, revoke", expect: "Session" },
  { id: "SCR-IAM-11", route: "/identity/audit", module: "audit", desc: "Audit and security — append-only event log with export", expect: "Audit" },
  { id: "SCR-IAM-12", route: "/identity/settings", module: "settings", desc: "IAM module settings and mode disclosure", expect: "Settings" },
];

fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  // The bundled browser revision may not match the installed playwright
  // package. Prefer an explicit local executable when one is present.
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
const context = await browser.newContext({
  viewport: { width: 1600, height: 1200 },
  deviceScaleFactor: 1,
  // The decorative theme layers are animation driven; reduced motion keeps the
  // screenshots free of mid-frame ribbons while leaving real content untouched.
  reducedMotion: "reduce",
});
const page = await context.newPage();
const failures = [];

page.on("console", (msg) => {
  if (msg.type() === "error") console.log("  [console]", msg.text().slice(0, 200));
});

await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('input[name="login"]').first().fill(LOGIN);
await page.locator('input[name="password"]').first().fill(PASSWORD);
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(6000);

const landed = page.url();
console.log("landed:", landed);
if (landed.includes("/login")) {
  console.error("LOGIN FAILED — still on the login page. Aborting.");
  await browser.close();
  process.exit(1);
}

for (const shot of PAGES) {
  const url = `${BASE}${shot.route}`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(3500);

  const body = await page.locator("body").innerText();
  if (body.includes("Loading") && body.length < 200) {
    await page.waitForTimeout(4000);
  }
  const text = await page.locator("body").innerText();
  if (!text.toLowerCase().includes(shot.expect.toLowerCase())) {
    failures.push(`${shot.id} ${shot.route}: missing "${shot.expect}"`);
    console.log(`  WARN ${shot.id}: expected text "${shot.expect}" not found; body starts: ${text.slice(0, 120)}`);
  }

  if (shot.after) {
    await shot.after(page).catch((err) => {
      failures.push(`${shot.id} interaction failed: ${err.message}`);
    });
  }

  const file = path.join(OUT, `${shot.id}.png`);
  await page.mouse.move(4, 4);
  await page.waitForTimeout(400);
  await page.screenshot({ path: file, fullPage: false });
  const bytes = fs.statSync(file).size;
  console.log(`${shot.id}  ${shot.route.padEnd(38)} ${(bytes / 1024).toFixed(0)} KB`);
}

await browser.close();

console.log("\nCSV rows for screen-index.csv:");
for (const shot of PAGES) {
  console.log(
    `"${shot.id}","2026-12-13","admin","identity","${shot.route}","${shot.desc}","CAPTURED","F-IAM-${shot.module.toUpperCase()}"`
  );
}

if (failures.length) {
  console.error("\nAssertion failures:");
  for (const f of failures) console.error(" - " + f);
  process.exit(1);
}
console.log("\nAll pages captured with expected content.");
