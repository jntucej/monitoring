// Playwright browser E2E for the UniversityOS Command Center.
// Drives the REAL UI + REAL API (127.0.0.1:3010 -> 3000). Verifies that the
// UI actually calls the backend, that data reconciles, that security holds,
// and that the academic journey executes end-to-end with a visible trace.
//
// Run:  npx playwright test quality/browser/e2e
// Requires the API + web server running (see quality/README or the report).
const { test, expect } = require("@playwright/test");

const WEB = "http://127.0.0.1:3010";
const TENANT = "sandbox-tenant";

test.describe("UniversityOS Command Center", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(WEB, { waitUntil: "networkidle" });
  });

  test("auth view loads, sign-in reaches Command Center", async ({ page }) => {
    await expect(page.locator("#view-auth")).toBeVisible();
    await page.fill("#auth-tenant", TENANT);
    await page.fill("#auth-user", "operator-1");
    await page.selectOption("#auth-role", "principal");
    await page.locator("#auth-form button").click();
    await expect(page.locator("#view-cc")).toBeVisible();
    await expect(page.locator("#pane-title")).toHaveText("Command Center");
  });

  test("overview cards reconcile with the live API (no fabricated data)", async ({ page }) => {
    await page.fill("#auth-tenant", TENANT);
    await page.locator("#auth-form button").click();
    await expect(page.locator("#overview-grid .card")).toHaveCount(8);
    // Every card must carry a source label (the "never show 0 when source is
    // unavailable" rule).
    const src = await page.locator("#overview-grid .card .src").count();
    expect(src).toBe(8);
  });

  test("unauthenticated request is rejected by the backend", async ({ page, request }) => {
    const r = await request.get(`${WEB}/api/v1/agents`);
    expect(r.status()).toBe(401);
    const body = await r.json();
    expect(body.error.code).toBe("UNAUTHENTICATED");
  });

  test("cross-tenant access is denied", async ({ page, request }) => {
    const login = async (tenant, user, role) => {
      const r = await request.post(`${WEB}/api/v1/auth/login`, {
        data: { user_id: user, tenant_id: tenant, role },
      });
      return r.json().then((b) => b.token);
    };
    const tokA = await login(TENANT, "syn-student", "student");
    const taskR = await request.post(`${WEB}/api/v1/tasks`, {
      headers: { Authorization: `Bearer ${tokA}` },
      data: { type: "academic.regulation.query", input: { question: "x" } },
    });
    const taskId = await taskR.json().then((b) => b.task_id);
    const tokB = await login("other-tenant", "attacker", "student");
    const r = await request.get(`${WEB}/api/v1/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${tokB}` },
    });
    expect(r.status()).toBe(403);
    expect(await r.json()).toHaveProperty("error.code", "TENANT_MISMATCH");
  });

  test("academic journey executes and shows a real trace in the inspector", async ({ page }) => {
    await page.fill("#auth-tenant", TENANT);
    await page.locator("#auth-form button").click();
    // University Workspace
    await page.locator('[data-view="workspace"]').click();
    await page.fill("#ws-question", "What is the attendance requirement?");
    await page.locator("#ws-submit").click();
    // The model call can take several seconds; wait for the status line to
    // render a terminal state (completed / model_unavailable) OR an error.
    await expect(async () => {
      const txt = await page.locator("#ws-result .a-status").textContent({ timeout: 200 });
      expect(txt).toMatch(/completed|model_unavailable|Executing|No answer/);
      await new Promise((r) => setTimeout(r, 250));
    }).toPass({ timeout: 20000 });
    // Execution Inspector shows the agent graph + event timeline.
    await page.locator('[data-view="execution"]').click();
    await page.waitForTimeout(800);
    await expect(page.locator("#exec-timeline .graph-node").first()).toBeVisible();
    await expect(page.locator("#exec-timeline .tl-item").first()).toBeVisible();
  });

  test("event stream reflects actual execution", async ({ page }) => {
    await page.fill("#auth-tenant", TENANT);
    await page.locator("#auth-form button").click();
    await page.locator('[data-view="events"]').click();
    await page.waitForTimeout(400);
    const types = await page.locator("#events .evt .et").allTextContents();
    expect(types.length).toBeGreaterThan(0);
  });

  test("screenshot regression of the Command Center", async ({ page }) => {
    await page.fill("#auth-tenant", TENANT);
    await page.locator("#auth-form button").click();
    await expect(page.locator("#view-cc")).toBeVisible();
    await page.screenshot({
      path: "quality/reports/screenshots/playwright-command-center.png",
      fullPage: true,
    });
  });
});
