import { Page, Locator } from '@playwright/test';

export class PublicReportFormPage {
  readonly page: Page;
  readonly ambassadorSelect: Locator;
  readonly reportingMonthInput: Locator;
  readonly seniorsServedInput: Locator;
  readonly firstTimeSeniorsInput: Locator;
  readonly benefitsAssistedInput: Locator;
  readonly monthlyHighlightTextarea: Locator;
  readonly projectConcernsTextarea: Locator;
  readonly submitButton: Locator;
  readonly successMessage: Locator;
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.ambassadorSelect = page.getByRole('combobox', { name: /ambassador/i });
    this.reportingMonthInput = page.getByRole('textbox', { name: /reporting month/i });
    this.seniorsServedInput = page.getByRole('spinbutton', { name: /seniors served this month/i });
    this.firstTimeSeniorsInput = page.getByRole('spinbutton', { name: /first-time seniors/i });
    this.benefitsAssistedInput = page.getByRole('spinbutton', { name: /benefits enrollment/i });
    this.monthlyHighlightTextarea = page.getByRole('textbox', { name: /monthly highlight/i });
    this.projectConcernsTextarea = page.getByRole('textbox', { name: /project concerns/i });
    this.submitButton = page.getByRole('button', { name: /submit/i });
    this.successMessage = page.getByText(/thank you|success|submitted/i);
    this.errorBanner = page.getByText(/error|failed/i);
  }

  async goto() {
    await this.page.goto('/ambassador-report');
  }

  async fillForm(data: {
    ambassador_name?: string;
    reporting_month: string;
    seniors_served: number;
    seniors_served_first_time: number;
    benefits_enrollment_assisted: number;
    monthly_highlight?: string;
    project_concerns?: string;
  }) {
    if (data.ambassador_name) {
      await this.ambassadorSelect.selectOption({ label: data.ambassador_name });
    }
    await this.reportingMonthInput.fill(data.reporting_month);
    await this.seniorsServedInput.fill(String(data.seniors_served));
    await this.firstTimeSeniorsInput.fill(String(data.seniors_served_first_time));
    await this.benefitsAssistedInput.fill(String(data.benefits_enrollment_assisted));
    if (data.monthly_highlight) await this.monthlyHighlightTextarea.fill(data.monthly_highlight);
    if (data.project_concerns) await this.projectConcernsTextarea.fill(data.project_concerns);
  }

  async submit() {
    await this.submitButton.click();
  }
}
