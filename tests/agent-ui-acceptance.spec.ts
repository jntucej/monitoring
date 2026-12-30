// tests/agent-ui-acceptance.spec.ts
// Browser-level acceptance of the CEJOS Agent user journey:
// login → role → open floating bot → type → agent answers (rendered in UI).
// Exercises the REAL Ollama model (deterministic workflow, 0 LLM when it
// matches a catalog intent) against the live app at PLAYWRIGHT_TEST_BASE_URL.
//
// Read-only agent calls (faculty attendance/timetable/roster workflows).
// No institutional writes, no SMS/email/notifications.
import { test, expect, Page, Browser, BrowserContext } from "@playwright/test";

const BASE =
  (globalThis as any).process?.env?.PLAYWRIGHT_TEST_BASE_URL || "http://127.0.0.1:80";

const FAC = {
  login: "qa-1793585308",
  pass: "Faculty@123",
};

async function loginAs(
  context: BrowserContext,
): Promise<Page> {
  const page = await context.newPage();
  await page.goto(BASE + "/login");
  await page.waitForLoadState("domcontentloaded");
  await page
    .locator('input[name="login"], input[type="text"]')
    .first()
    .fill(FAC.login);
  await page.locator('input[type="password"]').first().fill(FAC.pass);
  await page.locator("button[type='submit']").first().click();
  await page.waitForURL(
    (url: URL) => !url.pathname.startsWith("/login"),
    { timeout: 30000 },
  );
  await page.waitForLoadState("domcontentloaded");
  if (new URL(page.url()).pathname === "/login") {
    await page.goto(BASE + "/login");
    await page
      .locator('input[name="login"], input[type="text"]')
      .first()
      .fill(FAC.login);
    await page.locator('input[type="password"]').first().fill(FAC.pass);
    await page.locator("button[type='submit']").first().click();
    await page.waitForURL(
      (url: URL) => !url.pathname.startsWith("/login"),
      { timeout: 30000 },
    );
  }
  return page;
}

test.describe("CEJOS Agent — browser-level acceptance", () => {
  test("journey: login → floating bot → typed message → rendered answer", async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await loginAs(ctx);

    // 1. Confirm we landed somewhere non-login (role resolved server-side).
    const currentPath = new URL(page.url()).pathname;
    expect(currentPath).not.toBe("/login");

    // 2. Open the floating bot. The FAB is the FloatingAgent element with
    //    aria-label="Tap to open chat · Hold for voice · Drag to move".
    //    It's a div[role=button], not a <button>. Click via its exact
    //    aria-label; force through any header-intercept with a fallback.
    const fab = page.locator('[aria-label="Tap to open chat · Hold for voice · Drag to move"]');
    await fab.first().waitFor({ state: "visible", timeout: 20000 });
    try {
      await fab.first().click({ timeout: 5000 });
    } catch {
      // Header or banner may intercept the pointer on some viewports.
      // Force a direct click at the element's own box.
      const box = await fab.first().boundingBox();
      expect(box, "FAB bounding box").toBeTruthy();
      await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    }

    // 3. Wait for the chat panel to appear with an input. The real chat
    //    engine (UcejChatView) renders a <textarea placeholder="Ask UCEJ
    //    Assistant..."> — target it precisely.
    const chatInput = page.locator('textarea[placeholder="Ask UCEJ Assistant..."]');
    await chatInput.first().waitFor({ state: "visible", timeout: 30000 });

    // 4. Type a deterministic-workflow message (0 LLM, fast, read-only).
    await chatInput.first().fill("show my timetable");
    await chatInput.first().press("Enter");

    // 5. The answer renders as a <p> bubble inside the message list.
    //    The faculty's real timetable contains "IT 3A" / room "1114" /
    //    session data — assert one of these markers actually rendered.
    const answerBubble = page.locator(
      'div[class*="rounded-2xl"] p:has-text("IT 3A"), div[class*="rounded-2xl"] p:has-text("1114")',
    );
    await answerBubble.first().waitFor({ state: "visible", timeout: 90000 });
    const text = await answerBubble.first().innerText();
    expect(text.length).toBeGreaterThan(5);
    expect(text.toLowerCase()).toMatch(/it 3a|1114/i);

    // 6. Screenshot for the acceptance report.
    await page.screenshot({
      path: "/tmp/agent-ui-acceptance-1.png",
      fullPage: false,
    });

    // 7. A second, conversational message (exercises the M1 model path via
    //    Phase H). First-token on a small CPU model is ~10s; allow 120s.
    await chatInput.first().fill("what is a syllabus?");
    await chatInput.first().press("Enter");
    const answerBubble2 = page.locator(
      'div[class*="rounded-2xl"] p:has-text("syllabus"), div[class*="rounded-2xl"] p:has-text("course"), div[class*="rounded-2xl"] p:has-text("document")',
    );
    await answerBubble2.first().waitFor({ state: "visible", timeout: 120000 });
    const text2 = await answerBubble2.first().innerText();
    expect(text2.toLowerCase()).toMatch(/syllabus|course|document|outline/i);
    await page.screenshot({
      path: "/tmp/agent-ui-acceptance-2.png",
      fullPage: false,
    });

    await ctx.close();
  }, 300000);
});
