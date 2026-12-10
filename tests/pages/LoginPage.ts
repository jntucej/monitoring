// tests/pages/LoginPage.ts — Page Object for the /login flow.
// Encapsulates goto + locators so specs don't repeat the form wiring.
// Mirrors the existing login-success.spec.ts selectors (placeholder-based).
import { Page, Locator } from "@playwright/test";

export class LoginPage {
  readonly page: Page;
  readonly idInput: Locator;
  readonly passwordInput: Locator;

  constructor(page: Page) {
    this.page = page;
    this.idInput = page.getByPlaceholder(/Enter ID/i);
    this.passwordInput = page.getByPlaceholder(/Enter password/i);
  }

  async goto() {
    await this.page.goto("/login");
    await this.page.waitForLoadState("domcontentloaded");
  }

  /** Fill the form. Pressing Enter submits (matches the success spec). */
  async fillCredentials(login: string, password: string) {
    await this.idInput.fill(login);
    await this.passwordInput.fill(password);
    await this.passwordInput.press("Enter");
  }

  /** Assert the user did NOT bounce back to /login (the double-redirect guard). */
  async expectLandedOffLogin() {
    await this.page
      .waitForURL((u) => !/\/login$/.test(u.pathname), { timeout: 10_000 });
  }
}
