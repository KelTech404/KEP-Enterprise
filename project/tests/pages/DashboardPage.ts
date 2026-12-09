import { Page, Locator } from '@playwright/test';

export class DashboardPage {
  readonly page: Page;
  readonly welcomeText: Locator;
  readonly menuButton: Locator;
  readonly newAmbassadorButton: Locator;
  readonly newActivityButton: Locator;
  readonly newMemberRequestButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.welcomeText = page.getByText(/welcome|dashboard/i).first();
    this.menuButton = page.getByRole('button', { name: /menu|open menu/i }).or(page.locator('button[aria-label*="menu"]'));
    this.newAmbassadorButton = page.getByRole('button', { name: /new ambassador/i });
    this.newActivityButton = page.getByRole('button', { name: /activity|event|report/i }).first();
    this.newMemberRequestButton = page.getByRole('button', { name: /member request|aip member/i });
  }

  async goto() {
    await this.page.goto('/dashboard');
  }

  async clickNewAmbassador() {
    await this.newAmbassadorButton.click();
  }

  async clickNewActivity() {
    await this.newActivityButton.click();
  }

  async clickNewMemberRequest() {
    await this.newMemberRequestButton.click();
  }
}
