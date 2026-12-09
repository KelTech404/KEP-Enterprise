import { Page, Locator } from '@playwright/test';

export class ActivityEventFormPage {
  readonly page: Page;
  readonly activityButton: Locator;
  readonly eventButton: Locator;
  readonly programSelect: Locator;
  readonly titleInput: Locator;
  readonly descriptionTextarea: Locator;
  readonly dateInput: Locator;
  readonly participantsInput: Locator;
  readonly volunteersInput: Locator;
  readonly hoursInput: Locator;
  readonly submitButton: Locator;
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.activityButton = page.getByRole('button', { name: /^activity$/i });
    this.eventButton = page.getByRole('button', { name: /^event$/i });
    this.programSelect = page.getByRole('combobox', { name: /program/i });
    this.titleInput = page.getByRole('textbox', { name: /title/i });
    this.descriptionTextarea = page.getByRole('textbox', { name: /description/i });
    this.dateInput = page.getByRole('textbox', { name: /date/i });
    this.participantsInput = page.getByRole('spinbutton', { name: /participants/i });
    this.volunteersInput = page.getByRole('spinbutton', { name: /volunteers/i });
    this.hoursInput = page.getByRole('spinbutton', { name: /hours/i });
    this.submitButton = page.getByRole('button', { name: /submit report/i });
    this.errorBanner = page.getByText(/error|failed/i);
  }

  async selectActivity() {
    await this.activityButton.click();
  }

  async selectEvent() {
    await this.eventButton.click();
  }

  async fillForm(data: {
    program: string;
    title: string;
    description?: string;
    date: string;
    participants?: number;
    volunteers?: number;
    hours?: number;
  }) {
    await this.programSelect.selectOption(data.program);
    await this.titleInput.fill(data.title);
    if (data.description) await this.descriptionTextarea.fill(data.description);
    await this.dateInput.fill(data.date);
    if (data.participants !== undefined) await this.participantsInput.fill(String(data.participants));
    if (data.volunteers !== undefined) await this.volunteersInput.fill(String(data.volunteers));
    if (data.hours !== undefined) await this.hoursInput.fill(String(data.hours));
  }

  async submit() {
    await this.submitButton.click();
  }
}
