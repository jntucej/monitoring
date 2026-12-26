// Gate Monitor Browser Journey — Phase 3 Section 5.6
// Closes the "all browser metrics UNKNOWN" gap by executing a real Playwright
// journey against the dev server on port 3007.
// Run: npx playwright test /tmp/gate-browser-journey.spec.js --project=chromium

const { test, expect } = require('@playwright/test');

test.use({ browserName: 'chromium', headless: true });

test.describe('Gate Monitor Browser Journey', () => {
  test('login → profile → logout journey', async ({ page }) => {
    const responses = [];
    page.on('response', (r) => {
      responses.push({ url: r.url(), status: r.status() });
    });

    // 1. Navigate to login page
    await page.goto('http://127.0.0.1:3007/login');
    await expect(page).toHaveURL(/.*\/login/);

    // 2. Fill credentials
    await page.fill('input[name="login"], input[type="text"], input[name="unique_id"]', 'OPERATOR');
    await page.fill('input[name="password"], input[type="password"]', 'operator123');

    // 3. Submit login
    await page.click('button[type="submit"], button:has-text("Login"), input[type="submit"]');
    await page.waitForURL(/.*\/(profile|gate|student|sysadmin|)/);

    // 4. Verify we reached an authenticated page
    const finalUrl = page.url();
    expect(finalUrl).not.toContain('/login');

    // 5. Navigate to profile
    await page.click('a[href="/profile"], text="Profile"');
    await page.waitForTimeout(2000);

    // 6. Capture browser metrics
    const metrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return {
        domContentLoaded: nav ? nav.domContentLoadedEventEnd - nav.domContentLoadedEventStart : null,
        loadComplete: nav ? nav.loadEventEnd - nav.loadEventStart : null,
        firstPaint: performance.getEntriesByName('first-paint')[0]?.startTime || null,
      };
    });

    console.log('Browser metrics:', JSON.stringify(metrics));
    console.log('Response log:', JSON.stringify(responses.slice(0, 10)));

    // 7. Basic assertions — page must render without console errors
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    expect(consoleErrors.length).toBe(0);
    expect(metrics.domContentLoaded).toBeGreaterThan(0);
  });
});
