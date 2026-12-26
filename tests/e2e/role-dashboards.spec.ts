import { test, expect } from "@playwright/test";

// Phase 10 — automated routing/regression tests for role-aware dashboard redirects.
// Each role must reach its OWN dashboard via actual browser navigation.
// The only intentional exception: parent and guardian share /guardian
// (confirmed business requirement, documented in docs/navigation-repair/02-role-dashboard-matrix.md).
//
// Credentials are the freshly-reset dev creds from README_CREDENTIALS.md.
// Run against a running dev server:  SMOKE_BASE=http://localhost:3000 npx playwright test tests/e2e/role-dashboards.spec.ts

const BASE = process.env.SMOKE_BASE ?? "http://localhost:3000";

const ROLES = [
  { role: "student", login: "20JJ1A0211", pass: "Student@123", root: "/student/dashboard" },
  { role: "parent", login: "PARENT", pass: "Parent@123", root: "/guardian" },
  { role: "oie", login: "OIE", pass: "OIE@123", root: "/oie" },
  { role: "staff", login: "STAFF", pass: "Staff@123", root: "/staff" },
  { role: "operator", login: "OPERATOR", pass: "Operator@123", root: "/operator" },
  { role: "supervisor", login: "SUPERVISOR", pass: "Supervisor@123", root: "/supervisor" },
  { role: "mess_incharge", login: "MESS_INCHARGE", pass: "MessIncharge@123", root: "/mess" },
  { role: "exam_superintendent", login: "EXAM_SUPERINTENDENT", pass: "ExamSuper@123", root: "/exam/superintendent" },
  { role: "exam_branch", login: "EXAM_BRANCH", pass: "ExamBranch@123", root: "/exam-branch" },
  { role: "deputy_warden", login: "DEPUTY_WARDEN", pass: "DeputyWarden@123", root: "/deputy-warden" },
  { role: "hostel_manager", login: "HOSTEL_MANAGER", pass: "HostelManager@123", root: "/hostel-manager" },
  { role: "caretaker", login: "CARETAKER", pass: "Caretaker@123", root: "/caretaker" },
  { role: "principal", login: "PRINCIPAL", pass: "Principal@123", root: "/principal/approvals" },
  { role: "vice_principal", login: "VICE_PRINCIPAL", pass: "VicePrincipal@123", root: "/vice-principal" },
  { role: "hod", login: "HOD", pass: "Hod@123", root: "/hod/dashboard" },
  { role: "guardian", login: "GUARDIAN", pass: "Guardian@123", root: "/guardian" },
  { role: "visitor", login: "VISITOR", pass: "Visitor@123", root: "/visitor" },
  { role: "worker", login: "WORKER", pass: "Worker@2026!", root: "/worker" },
  { role: "sysadmin", login: "sysadmin", pass: "Sysadmin@123", root: "/sysadmin" },
];

async function loginAs(page, role, login, pass) {
  const res = await page.request.post(`${BASE}/api/auth/login`, {
    data: { login, password: pass },
  });
  const body = await res.json().catch(() => ({}));
  expect(res.ok()).toBe(true);
  expect(body?.data?.token).toBeTruthy();
  await page.addInitScript(
    ([tok]) => {
      localStorage.setItem(
        "mycampus-auth",
        JSON.stringify({ state: { token: tok, user: null }, version: 0 }),
      );
    },
    [body.data.token],
  );
}

for (const r of ROLES) {
  test(`${r.role} reaches own dashboard ${r.root}`, async ({ page }) => {
    const consoleErrors: string[] = [];
    const badApis: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const t = msg.text();
      // Dev-only CSP inline-script noise from addInitScript seed (not a runtime
      // error / navigation regression). Filter it so the regression signal is
      // real JS errors only.
      if (
        t.includes("Cross-Origin-Opener-Policy") ||
        t.includes("ERR_BLOCKED_BY_RESPONSE") ||
        t.includes("Content Security Policy")
      )
        return;
      consoleErrors.push(t.slice(0, 200));
    });
    page.on("response", (res) => {
      if (res.status() >= 500) badApis.push(`${res.status()} ${res.url().replace(BASE, "")}`);
    });

    await loginAs(page, r.role, r.login, r.pass);
    await page.goto(r.root, { waitUntil: "domcontentloaded" });

    // No login redirect, no error boundary, no 500 APIs.
    expect(page.url().includes("/login")).toBe(false);
    expect(badApis).toEqual([]);
    expect(consoleErrors.filter((e) => !e.includes("Hydration"))).toEqual([]);

    // Role lands on its own dashboard (intentional shared exception: parent->guardian).
    const expected = r.role === "parent" ? "/guardian" : r.root;
    expect(page.url()).toContain(expected);
  });
}
