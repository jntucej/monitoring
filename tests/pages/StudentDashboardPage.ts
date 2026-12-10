// tests/pages/StudentDashboardPage.ts — Page Object for /student/dashboard.
// The highest-traffic student surface. Encapsulates goto + tab switching +
// QuickAction links so specs don't re-derive the tab/QuickAction wiring.
import { Page, Locator } from "@playwright/test";

export type DashboardTab = "all" | "academics" | "campus" | "fees";

export class StudentDashboardPage {
  readonly page: Page;
  readonly tabButtons: Record<DashboardTab, Locator>;

  constructor(page: Page) {
    this.page = page;
    // Tabs render as aria-pressed buttons with a key-derived label; select by
    // the visible tab name (the button text matches the tab key).
    this.tabButtons = {
      all: page.getByRole("button", { name: /^all$/i }),
      academics: page.getByRole("button", { name: /^academics$/i }),
      campus: page.getByRole("button", { name: /^campus$/i }),
      fees: page.getByRole("button", { name: /^fees$/i }),
    };
  }

  async goto() {
    await this.page.goto("/student/dashboard");
    await this.page.waitForLoadState("networkidle");
  }

  async switchTab(tab: DashboardTab) {
    await this.tabButtons[tab].click();
    await this.page.waitForLoadState("networkidle");
  }

  /** The "File dispute" QuickAction — the student's correction entry point. */
  get disputeLink(): Locator {
    return this.page.getByRole("link", { name: /File dispute/i });
  }

  /** Wait for the dashboard's overview payload to have landed (no skeleton). */
  async waitLoaded() {
    await this.page.getByRole("link", { name: /File dispute/i }).waitFor({
      state: "visible",
      timeout: 15_000,
    });
  }
}
