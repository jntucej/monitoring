const { chromium } = require("playwright");
const fs = require("fs");
const ia = JSON.parse(fs.readFileSync("/Users/akarsh/monitoring/packages/admin-console-kit/manifest/ia.json", "utf8"));

const hrefs = [];
function collect(pages) {
  for (const p of pages || []) {
    if (p.children && p.children.length) collect(p.children);
    else if (p.href) hrefs.push(p.href);
  }
}
for (const c of ia.categories) collect(c.pages);
collect(ia.personal);

// de-dup
const unique = [...new Set(hrefs)];

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
  await page.locator("#identifier").fill("admin");
  await page.locator('input[type="password"]').fill("password123");
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL(/\/admin/, { timeout: 15000 });

  const results = [];
  for (const href of unique) {
    const consoleErrors = [];
    const pageErrors = [];
    const failedRequests = [];
    const handler = (m) => { if (m.type() === "error") consoleErrors.push(m.text()); };
    const phandler = (e) => pageErrors.push(e.message);
    const rhandler = (r) => { if (r.status() >= 400) failedRequests.push({ url: r.url(), status: r.status() }); };
    page.on("console", handler);
    page.on("pageerror", phandler);
    page.on("response", rhandler);

    try {
      await page.goto("http://localhost:3000" + href, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(1800);
    } catch (e) {
      pageErrors.push("NAV_ERROR: " + e.message);
    }

    // detect error banners in DOM
    const bodyText = await page.locator("body").innerText().catch(() => "");
    const hasSomethingWrong = /something went wrong/i.test(bodyText);
    const hasPanelLoadFailed = /panel load failed/i.test(bodyText);
    const hasErrorText = /error/i.test(bodyText) && /failed|crash/i.test(bodyText);

    page.off("console", handler);
    page.off("pageerror", phandler);
    page.off("response", rhandler);

    const hasIssue = consoleErrors.length || pageErrors.length || failedRequests.length || hasSomethingWrong || hasPanelLoadFailed;
    if (hasIssue) {
      results.push({
        href,
        consoleErrors: consoleErrors.slice(0, 5),
        pageErrors: pageErrors.slice(0, 5),
        failedRequests: failedRequests.slice(0, 10),
        hasSomethingWrong,
        hasPanelLoadFailed,
      });
    }
  }

  fs.writeFileSync("/tmp/diag-results.json", JSON.stringify(results, null, 2));
  console.log("Total pages:", unique.length);
  console.log("Pages with issues:", results.length);
  for (const r of results) {
    console.log("\n=== " + r.href + " ===");
    if (r.consoleErrors.length) console.log("  console:", r.consoleErrors);
    if (r.pageErrors.length) console.log("  pageerror:", r.pageErrors);
    if (r.failedRequests.length) console.log("  failedReqs:", r.failedRequests);
    if (r.hasSomethingWrong) console.log("  has 'Something went wrong'");
    if (r.hasPanelLoadFailed) console.log("  has 'panel load failed'");
  }
  await browser.close();
})();