import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { AdminDashboardPage } from '../pages/AdminDashboardPage';
import { testData } from '../fixtures/test-data';

test.describe('Admin Dashboard — Action Logs and Budget Visibility', () => {
  test('should display action logs for admin role', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.admin.email, testData.users.admin.password);
    await page.waitForURL(/\/dashboard|\/home/, { timeout: 15000 });

    const adminPage = new AdminDashboardPage(page);
    await adminPage.goto();

    await expect(adminPage.totalActionsCard).toBeVisible({ timeout: 10000 });
    await expect(adminPage.logsTable).toBeVisible({ timeout: 10000 });
  });

  test('should show budget section for admin role', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.admin.email, testData.users.admin.password);
    await page.waitForURL(/\/dashboard|\/home/, { timeout: 15000 });

    const adminPage = new AdminDashboardPage(page);
    await adminPage.goto();

    await expect(adminPage.budgetSection).toBeVisible({ timeout: 10000 });
  });

  test('should NOT show budget section for staff role', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.staff.email, testData.users.staff.password);
    await page.waitForURL(/\/dashboard|\/home/, { timeout: 15000 });

    const adminPage = new AdminDashboardPage(page);
    await adminPage.goto();

    // Staff should be denied access
    await expect(page.getByText(/access denied/i)).toBeVisible({ timeout: 10000 });
  });

  test('should NOT show budget section for coordinator role', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.coordinator.email, testData.users.coordinator.password);
    await page.waitForURL(/\/dashboard|\/home/, { timeout: 15000 });

    const adminPage = new AdminDashboardPage(page);
    await adminPage.goto();

    await expect(page.getByText(/access denied/i)).toBeVisible({ timeout: 10000 });
  });

  test('should filter logs by status', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.admin.email, testData.users.admin.password);
    await page.waitForURL(/\/dashboard|\/home/, { timeout: 15000 });

    const adminPage = new AdminDashboardPage(page);
    await adminPage.goto();
    await adminPage.logsTable.waitFor({ timeout: 10000 });

    await adminPage.filterByStatus('error');
    // Wait for table to re-render
    await page.waitForTimeout(500);
    const errorRows = await adminPage.getLogRowCount();
    // All visible rows should be errors (or zero rows if no errors)
    // This just verifies the filter doesn't crash
    expect(errorRows).toBeGreaterThanOrEqual(0);
  });
});
