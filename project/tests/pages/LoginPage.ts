import { Page, Locator } from '@playwright/test';

export class LoginPage {
  readonly page: Page;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly errorMessage: Locator;
  readonly forgotPasswordLink: Locator;
  readonly resetEmailInput: Locator;
  readonly sendResetButton: Locator;
  readonly testAccessToggle: Locator;

  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.getByRole('textbox', { name: /email/i });
    this.passwordInput = page.getByRole('textbox', { name: /password/i });
    this.submitButton = page.getByRole('button', { name: /sign in|log in|submit/i });
    this.errorMessage = page.getByRole('alert').or(page.getByText(/error|invalid|failed/i));
    this.forgotPasswordLink = page.getByRole('button', { name: /forgot password/i });
    this.resetEmailInput = page.getByLabel('Email address');
    this.sendResetButton = page.getByRole('button', { name: /send reset link/i });
    this.testAccessToggle = page.getByRole('button', { name: /test access/i });
  }

  async goto() {
    await this.page.goto('/login');
  }

  async login(email: string, password: string) {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }

  async openForgotPassword() {
    await this.forgotPasswordLink.click();
  }

  async requestReset(email: string) {
    await this.resetEmailInput.fill(email);
    await this.sendResetButton.click();
  }
}
