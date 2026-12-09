import { Page, Locator } from '@playwright/test';

export class AmbassadorSignupPage {
  readonly page: Page;
  readonly fullNameInput: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly phoneInput: Locator;
  readonly submitButton: Locator;
  readonly successMessage: Locator;
  readonly errorMessage: Locator;
  readonly invalidMessage: Locator;
  readonly validatingSpinner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.fullNameInput = page.getByRole('textbox', { name: /full name/i });
    this.emailInput = page.getByRole('textbox', { name: /email/i });
    this.passwordInput = page.getByRole('textbox', { name: /password/i });
    this.phoneInput = page.getByRole('textbox', { name: /phone/i });
    this.submitButton = page.getByRole('button', { name: /create ambassador|sign.?up/i });
    this.successMessage = page.getByText(/welcome aboard|account.*created/i);
    this.errorMessage = page.getByText(/sign.?up failed|failed/i);
    this.invalidMessage = page.getByText(/invalid|expired|already been used/i);
    this.validatingSpinner = page.getByText(/verifying/i);
  }

  async goto(token: string) {
    await this.page.goto(`/ambassador-signup?token=${token}`);
  }

  async gotoWithoutToken() {
    await this.page.goto('/ambassador-signup');
  }

  async fillForm(data: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
  }) {
    await this.fullNameInput.fill(data.fullName);
    await this.emailInput.fill(data.email);
    await this.passwordInput.fill(data.password);
    if (data.phone) await this.phoneInput.fill(data.phone);
  }

  async submit() {
    await this.submitButton.click();
  }
}
