import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// ============================================================================
// CEJOS UI QA — Accessibility Test Suite (axe-core)
// Audits key pages per role for WCAG violations. Reports violations without
// suppressing any rules. Results are captured as evidence for the correction loop.
// ============================================================================

const BASE = process.env.PLAYWRIGHT_TEST_BASE_URL ?? "http://localhost:3000";

const ROLES = [
  { role: "student", login: "20JJ1A0211", pass: "Student@123", dashboard: "/student/dashboard" },
  { role: "operator", login: "OPERATOR", pass: "Operator@123", dashboard: "/operator" },
  { role: "supervisor", login: "SUPERVISOR", pass: "Supervisor@123", dashboard: "/supervisor" },
  { role: "staff", login: "STAFF", pass: "Staff@123", dashboard: "/staff" },
  { role: "visitor", login: "VISITOR", pass: "Visitor@123", dashboard: "/visitor" },
  { role: "guardian", login: "GUARDIAN", pass: "Guardian@123", dashboard: "/guardian" },
  { role: "sysadmin", login: "sysadmin", pass: "Sysadmin@123", dashboard: "/sysadmin" },
  { role: "hod", login: "HOD", pass: "Hod@123", dashboard: "/hod/dashboard" },
  { role: "principal", login: "PRINCIPAL", pass: "Principal@123", dashboard: "/principal/approvals" },
  { role: "vice_principal", login: "VICE_PRINCIPAL", pass: "VicePrincipal@123", dashboard: "/vice-principal" },
  { role: "oie", login: "OIE", pass: "OIE@123", dashboard: "/oie" },
  { role: "exam_branch", login: "EXAM_BRANCH", pass: "ExamBranch@123", dashboard: "/exam-branch" },
  { role: "mess_incharge", login: "MESS_INCHARGE", pass: "MessIncharge@123", dashboard: "/mess" },
  { role: "deputy_warden", login: "DEPUTY_WARDEN", pass: "DeputyWarden@123", dashboard: "/deputy-warden" },
  { role: "hostel_manager", login: "HOSTEL_MANAGER", pass: "HostelManager@123", dashboard: "/hostel-manager" },
  { role: "caretaker", login: "CARETAKER", pass: "Caretaker@2026!", dashboard: "/caretaker" },
  { role: "worker", login: "WORKER", pass: "Worker@2026!", dashboard: "/worker" },
];

async function loginAs(page, login, pass) {
  const res = await page.request.post(`${BASE}/api/auth/login`, {
    data: { login, password: pass },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok() || !body?.data?.token) {
    throw new Error(
      `Login failed for ${login}: status=${res.status()} body=${JSON.stringify(body).slice(0, 200)}`
    );
  }
  await page.addInitScript(
    ([tok]) => sessionStorage.setItem("auth.token", tok),
    [body.data.token]
  );
}

async function waitForShell(page, timeoutMs = 6000) {
  for (let i = 0; i < timeoutMs / 100; i++) {
    const nav = await page.locator("nav a[href], [role='navigation'] a[href]").count();
    const main = await page.locator("main").count();
    if (nav > 0 || main > 0) return;
    await page.waitForTimeout(100);
  }
}

async function auditPage(page, label) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  console.log(`[AXE] ${label}: ${results.violations.length} violations`);
  for (const v of results.violations) {
    console.log(
      `    - ${v.id} (${v.impact}) ${v.description} @ ${v.nodes.length} node(s)`
    );
    for (const n of v.nodes.slice(0, 3)) {
      console.log(`        target: ${n.target.join(",")}`);
      console.log(`        html:   ${n.html?.slice(0, 160)}`);
    }
  }

  // Record evidence but do NOT fail on violations — corrections handled in loop.
  const fs = require("fs");
  const dir = "tests/ui-qa/evidence/a11y";
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    `${dir}/${label.replace(/\s+/g, "_").replace(/\//g, "_")}.json`,
    JSON.stringify(results, null, 2)
  );

  return results;
}

test.describe("CEJOS Accessibility — axe-core per role dashboard", () => {
  for (const r of ROLES) {
    test(`${r.role} @ ${r.dashboard}`, async ({ page }) => {
      await loginAs(page, r.login, r.pass);
      await page.goto(r.dashboard, { waitUntil: "domcontentloaded" });
      await waitForShell(page);
      await auditPage(page, `${r.role}-${r.dashboard.replace(/\//g, "_")}`);
    });
  }
});

test.describe("CEJOS Accessibility — anonymous login page", () => {
  test("login page", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    await auditPage(page, "anonymous-login");
  });
});
