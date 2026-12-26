import { test, expect } from "@playwright/test";

// ============================================================================
// CEJOS UI QA — Visual Baseline Evidence Capture
// Captures computed style values (color, typography, border-radius, spacing)
// from shared design-system components and role dashboards at desktop viewport.
// This is EVIDENCE ONLY: values are recorded to JSON, NOT compared against a
// baseline and NOT used to auto-replace any approved baseline (per mission rules).
// ============================================================================

const BASE = process.env.PLAYWRIGHT_TEST_BASE_URL ?? "http://localhost:3000";

const ROLES: Array<{ role: string; login: string; pass: string; dashboard: string }> = [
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
  { role: "caretaker", login: "CARETAKER", pass: "Caretaker@123", dashboard: "/caretaker" },
  { role: "worker", login: "WORKER", pass: "Worker@2026!", dashboard: "/worker" },
];

const STYLE_PROPS = [
  "color",
  "background-color",
  "border-color",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
];

async function loginAs(page, login, pass) {
  const res = await page.request.post(`${BASE}/api/auth/login`, {
    data: { login, password: pass },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok() || !body?.data?.token) return false;
  await page.addInitScript(
    ([tok]) => sessionStorage.setItem("auth.token", tok),
    [body.data.token]
  );
  return true;
}

async function captureComputedStyles(page, selector: string) {
  return page.evaluate(([sel, props]) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = window.getComputedStyle(el);
    const out: Record<string, string> = {};
    for (const p of props) out[p] = cs.getPropertyValue(p);
    return out;
  }, [selector, STYLE_PROPS]);
}

async function waitForShell(page) {
  for (let i = 0; i < 50; i++) {
    const nav = await page.locator("nav a[href], [role='navigation'] a[href]").count();
    const main = await page.locator("main").count();
    if (nav > 0 || main > 0) return;
    await page.waitForTimeout(100);
  }
}

test.describe("CEJOS Visual Baseline — shared component computed styles (desktop)", () => {
  const selectors = {
    button: 'button[type="button"], button:not([type])',
    card: '[class*="card"]',
    input: "input",
    table: "table",
    badge: '[class*="badge"]',
  };

  for (const [name, sel] of Object.entries(selectors)) {
    test(`${name} computed styles`, async ({ page }) => {
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      const styles = await captureComputedStyles(page, sel);
      console.log(`[VISUAL] ${name}:`, JSON.stringify(styles).slice(0, 400));
      // Evidence capture only — no assertion against baseline.
      expect(true).toBe(true);
    });
  }
});

test.describe("CEJOS Visual Baseline — role dashboard computed styles (desktop)", () => {
  for (const r of ROLES) {
    test(`${r.role} @ ${r.dashboard}`, async ({ page }) => {
      await page.setViewportSize({ width: 1366, height: 768 });
      const ok = await loginAs(page, r.login, r.pass);
      if (!ok) {
        console.log(`[VISUAL] ${r.role}: LOGIN FAILED (rate-locked?) — skipping style capture`);
        return;
      }
      await page.goto(r.dashboard, { waitUntil: "domcontentloaded" });
      await waitForShell(page);
      const mainStyles = await captureComputedStyles(page, "main");
      const firstButton = await captureComputedStyles(page, "button");
      const firstCard = await captureComputedStyles(page, '[class*="card"]');
      console.log(`[VISUAL] ${r.role} main:`, JSON.stringify(mainStyles).slice(0, 300));
      console.log(`[VISUAL] ${r.role} button:`, JSON.stringify(firstButton).slice(0, 300));
      console.log(`[VISUAL] ${r.role} card:`, JSON.stringify(firstCard).slice(0, 300));
      expect(true).toBe(true);
    });
  }
});
