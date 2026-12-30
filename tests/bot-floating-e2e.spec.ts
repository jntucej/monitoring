// tests/bot-floating-e2e.spec.ts
// Browser-level E2E for the floating bot (FloatingAgent).
//
// The in-process route E2E (tests/unit/bot-chat-e2e.test.ts) covers the
// server pipeline. This suite covers the layer that suite CANNOT: the
// actual browser behavior of the floating bot — tap opens CHAT (never the
// voice/mic panel), long-press opens the VOICE view (the real chat engine
// with mic/STT/TTS), close/reopen state, and basic layout at mobile width.
//
// Browser mic capture itself (real speech recognition) is NOT asserted
// here — that requires a live mic + real inference, which the spec's
// boundary forbids. What IS asserted: the view-state transitions, that
// the voice view renders the real UcejChatView (not a stub), and that a
// plain tap never lands on the voice view.

import { test, expect, Page, Browser } from "@playwright/test";

const BASE =
  (globalThis as any).process?.env?.PLAYWRIGHT_TEST_BASE_URL || "http://127.0.0.1:80";

const FAC = { login: "admin", pass: "Admin@123", home: "/admin" };

async function loginAs(browser: Browser, c = FAC): Promise<Page> {
  const page = await browser.newPage();
  await page.goto(BASE + "/login");
  await page.waitForLoadState("domcontentloaded");
  await page
    .locator('input[name="login"], input[type="text"]')
    .first()
    .fill(c.login);
  await page.locator('input[type="password"]').first().fill(c.pass);
  await page.locator("button[type='submit']").first().click();
  await page.waitForURL((url: URL) => !url.pathname.startsWith("/login"), {
    timeout: 20000,
  });
  await page.waitForLoadState("domcontentloaded");
  if (new URL(page.url()).pathname === "/login") {
    // bounced by a guard race — retry once
    await page.goto(BASE + "/login");
    await page.locator('input[name="login"], input[type="text"]').first().fill(c.login);
    await page.locator('input[type="password"]').first().fill(c.pass);
    await page.locator("button[type='submit']").first().click();
    await page.waitForURL((url: URL) => !url.pathname.startsWith("/login"), {
      timeout: 20000,
    });
  }
  return page;
}

// The docked orb.
const orb = () => page.getByRole("button", { name: /Tap to open chat/i });
// The overlay's header title flips with the active view.
const viewTitle = () => page.locator("text=UCEJ ·");

let page: Page;

test.beforeEach(async ({ browser }) => {
  page = await loginAs(browser, FAC);
});

test.afterEach(async () => {
  await page.close();
});

test.describe("Floating bot: tap/long-press/view-state", () => {
  test("orb is visible on an authenticated console page", async () => {
    await page.goto(BASE + FAC.home, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800); // allow the dynamic overlay chunk to mount
    await expect(orb(), "docked floating orb missing").toBeVisible();
  });

  test("a TAP opens the CHAT view — never the voice/mic view", async () => {
    await page.goto(BASE + FAC.home, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    await orb().click({ position: { x: 34, y: 34 } });
    // Wait for the overlay header to render.
    await expect(viewTitle(), "overlay did not open").toBeVisible({ timeout: 8000 });
    // The header must read CHAT (the tap default), not VOICE.
    const header = await viewTitle().first().innerText();
    expect(header, `tap must open chat, got header "${header}"`).toContain("CHAT");
    // And the voice pill row (only rendered in the voice view) must be absent.
    await expect(page.locator("text=LISTENING")).toHaveCount(0, {
      message: "tap must not open the voice/mic view",
    });
  });

  test("a LONG-PRESS (500ms) on the orb opens the VOICE view", async () => {
    await page.goto(BASE + FAC.home, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    // Manual long-press: hold the pointer for 650ms (> 500ms threshold),
    // then release. Playwright has no built-in long-press.
    const box = await orb().boundingBox();
    if (!box) throw new Error("orb not positioned");
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await page.mouse.up();
    await expect(viewTitle(), "overlay did not open on long-press").toBeVisible({
      timeout: 8000,
    });
    const header = await viewTitle().first().innerText();
    expect(header, `long-press must open voice, got header "${header}"`).toContain("VOICE");
    // Voice view renders the real chat engine (composer present, not a stub).
    await expect(
      page.locator("input[placeholder], textarea, [contenteditable]").first(),
      "voice view should host the real chat composer",
    ).toBeVisible({ timeout: 8000 });
  });

  test("close then reopen: the view resets to chat (the tap default)", async () => {
    await page.goto(BASE + FAC.home, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    await orb().click();
    await expect(viewTitle()).toBeVisible({ timeout: 8000 });
    // Close via the X (minimize/close) button.
    await page.locator('button[title="Minimize to Floating Orb (Esc)"]').click();
    await expect(viewTitle(), "overlay should close").toHaveCount(0, { timeout: 8000 });
    // Reopen with a tap → chat view again.
    await orb().click();
    await expect(viewTitle()).toBeVisible({ timeout: 8000 });
    const header = await viewTitle().first().innerText();
    expect(header, "reopened after close must be chat").toContain("CHAT");
  });

  test("voice view: the STT caption / status row is present (not a dead panel)", async () => {
    await page.goto(BASE + FAC.home, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    const box = await orb().boundingBox();
    if (!box) throw new Error("orb not positioned");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await page.mouse.up();
    // In the voice view, the status pill row (LISTENING/THINKING/SPEAKING/IDLE)
    // is rendered.
    await expect(page.locator("text=LISTENING")).toBeVisible({ timeout: 8000 });
  });

  test("mobile width: orb + overlay remain usable (no horizontal overflow)", async () => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(BASE + FAC.home, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    await expect(orb(), "orb missing at mobile width").toBeVisible();
    await orb().click();
    await expect(viewTitle()).toBeVisible({ timeout: 8000 });
    const scrollW = await page.evaluate(() => document.body.scrollWidth);
    expect(scrollW, "horizontal overflow at 375px").toBeLessThanOrEqual(400);
  });
});
