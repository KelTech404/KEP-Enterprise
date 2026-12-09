import { Page, Locator } from '@playwright/test';

export class StaffManagementPage {
  readonly page: Page;
  readonly addEmployeeButton: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly fullNameInput: Locator;
  readonly phoneInput: Locator;
  readonly roleSelect: Locator;
  readonly createButton: Locator;
  readonly cancelButton: Locator;
  readonly errorBanner: Locator;
  readonly successToast: Locator;
  readonly employeeTable: Locator;
  readonly emptyState: Locator;
  readonly retryButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.addEmployeeButton = page.getByRole('button', { name: /add new employee/i });
    this.emailInput = page.getByRole('textbox', { name: /^email/i });
    this.passwordInput = page.getByRole('textbox', { name: /password/i });
    this.fullNameInput = page.getByRole('textbox', { name: /full name/i });
    this.phoneInput = page.getByRole('textbox', { name: /phone/i });
    this.roleSelect = page.getByRole('combobox', { name: /role/i });
    this.createButton = page.getByRole('button', { name: /create employee account/i });
    this.cancelButton = page.getByRole('button', { name: /cancel/i });
    this.errorBanner = page.getByRole('alert');
    this.successToast = page.getByText(/success|created/i);
    this.employeeTable = page.getByRole('table');
    this.emptyState = page.getByText(/no employee data exists/i);
    this.retryButton = page.getByRole('button', { name: /retry/i });
  }

  async goto() {
    await this.page.goto('/employee-management');
  }

  async clickAddEmployee() {
    await this.addEmployeeButton.click();
  }

  async fillEmployeeForm(data: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    role: string;
  }) {
    await this.emailInput.fill(data.email);
    await this.passwordInput.fill(data.password);
    await this.fullNameInput.fill(data.fullName);
    if (data.phone) await this.phoneInput.fill(data.phone);
    await this.roleSelect.selectOption(data.role);
  }

  async submit() {
    await this.createButton.click();
  }
}
