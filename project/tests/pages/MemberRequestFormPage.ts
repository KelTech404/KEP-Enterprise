import { Page, Locator } from '@playwright/test';

export class MemberRequestFormPage {
  readonly page: Page;
  readonly memberNameInput: Locator;
  readonly requestTypeSelect: Locator;
  readonly requestDetailTextarea: Locator;
  readonly ambassadorSelect: Locator;
  readonly notesTextarea: Locator;
  readonly submitButton: Locator;
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.memberNameInput = page.getByRole('textbox', { name: /member name/i });
    this.requestTypeSelect = page.getByRole('combobox', { name: /request type/i });
    this.requestDetailTextarea = page.getByRole('textbox', { name: /request detail/i });
    this.ambassadorSelect = page.getByRole('combobox', { name: /ambassador/i });
    this.notesTextarea = page.getByRole('textbox', { name: /notes/i });
    this.submitButton = page.getByRole('button', { name: /submit request/i });
    this.errorBanner = page.getByText(/error|failed/i);
  }

  async fillForm(data: {
    member_name: string;
    request_type: string;
    request_detail: string;
    ambassador_id?: string;
    notes?: string;
  }) {
    await this.memberNameInput.fill(data.member_name);
    await this.requestTypeSelect.selectOption(data.request_type);
    await this.requestDetailTextarea.fill(data.request_detail);
    if (data.notes) await this.notesTextarea.fill(data.notes);
  }

  async submit() {
    await this.submitButton.click();
  }
}
