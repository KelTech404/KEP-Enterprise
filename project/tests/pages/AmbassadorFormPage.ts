import { Page, Locator } from '@playwright/test';

export class AmbassadorFormPage {
  readonly page: Page;
  readonly nameInput: Locator;
  readonly churchSelect: Locator;
  readonly pastorInput: Locator;
  readonly wardInput: Locator;
  readonly phoneInput: Locator;
  readonly emailInput: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.nameInput = page.getByRole('textbox', { name: /first and last name/i });
    this.churchSelect = page.locator('select').filter({ hasText: 'Select a church' });
    this.pastorInput = page.getByRole('textbox', { name: /pastor name/i });
    this.wardInput = page.getByRole('textbox', { name: /ward/i });
    this.phoneInput = page.getByRole('textbox', { name: /10-digit number/i });
    this.emailInput = page.getByRole('textbox', { name: /required/i });
    this.saveButton = page.getByRole('button', { name: /save ambassador/i });
    this.cancelButton = page.getByRole('button', { name: /cancel/i });
    this.errorBanner = page.getByText(/error|failed/i);
  }

  async fillForm(data: {
    name: string;
    church: string;
    pastor?: string;
    ward?: string;
    phone?: string;
    email: string;
  }) {
    await this.nameInput.fill(data.name);
    await this.churchSelect.selectOption(data.church);
    if (data.pastor) await this.pastorInput.fill(data.pastor);
    if (data.ward) await this.wardInput.fill(data.ward);
    if (data.phone) await this.phoneInput.fill(data.phone);
    await this.emailInput.fill(data.email);
  }

  async submit() {
    await this.saveButton.click();
  }
}
