import { Page, Locator } from '@playwright/test';

export class AdminDashboardPage {
  readonly page: Page;
  readonly totalActionsCard: Locator;
  readonly successfulCard: Locator;
  readonly errorsCard: Locator;
  readonly logsTable: Locator;
  readonly budgetSection: Locator;
  readonly statusFilter: Locator;
  readonly actionFilter: Locator;
  readonly refreshButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.totalActionsCard = page.getByText('Total Actions');
    this.successfulCard = page.getByText('Successful');
    this.errorsCard = page.getByText('Errors');
    this.logsTable = page.getByRole('table').filter({ hasText: /timestamp|action|status/i });
    this.budgetSection = page.getByText(/program budgets/i);
    this.statusFilter = page.getByRole('combobox', { name: /filter by status/i });
    this.actionFilter = page.getByRole('combobox', { name: /filter by action type/i });
    this.refreshButton = page.getByRole('button', { name: /refresh/i });
  }

  async goto() {
    await this.page.goto('/admin');
  }

  async getLogRowCount(): Promise<number> {
    const rows = this.logsTable.locator('tbody tr');
    return rows.count();
  }

  async filterByStatus(status: 'all' | 'success' | 'error') {
    await this.statusFilter.selectOption(status);
  }

  async filterByAction(action: string) {
    await this.actionFilter.selectOption(action);
  }
}
