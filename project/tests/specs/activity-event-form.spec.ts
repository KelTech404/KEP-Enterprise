import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';
import { ActivityEventFormPage } from '../pages/ActivityEventFormPage';
import { testData } from '../fixtures/test-data';

test.describe('Activity/Event Form Submission', () => {
  test.beforeEach(async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.admin.email, testData.users.admin.password);
    await page.waitForURL(/\/dashboard|\/home/, { timeout: 15000 });
  });

  test('should submit activity report with valid data', async ({ page }) => {
    const dashboard = new DashboardPage(page);
    await dashboard.clickNewActivity();
    await page.waitForURL(/dashboard/, { timeout: 10000 });

    const form = new ActivityEventFormPage(page);
    await form.selectActivity();
    await form.fillForm({
      program: testData.activityEvent.program,
      title: testData.activityEvent.title,
      description: testData.activityEvent.description,
      date: testData.activityEvent.activity_date,
      participants: testData.activityEvent.participants,
      volunteers: testData.activityEvent.volunteers,
      hours: testData.activityEvent.hours,
    });
    await form.submit();

    await expect(page.getByText(/activity.*event.*submitted|success/i)).toBeVisible({ timeout: 10000 });
  });

  test('should require entry type selection before form is enabled', async ({ page }) => {
    const dashboard = new DashboardPage(page);
    await dashboard.clickNewActivity();

    const form = new ActivityEventFormPage(page);
    // Submit button should be disabled before selecting activity/event type
    await expect(form.submitButton).toBeDisabled();
  });
});
