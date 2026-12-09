import { test, expect } from '@playwright/test';
import { PublicReportFormPage } from '../pages/PublicReportFormPage';
import { LoginPage } from '../pages/LoginPage';
import { testData } from '../fixtures/test-data';

test.describe('Ambassador Monthly Report Form (Auth Required)', () => {
  test('should redirect unauthenticated users to login', async ({ page }) => {
    const formPage = new PublicReportFormPage(page);
    await formPage.goto();
    await expect(page).toHaveURL(/\/login/);
  });

  test('should submit report with valid data when logged in as ambassador', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.ambassador.email, testData.users.ambassador.password);
    await page.waitForURL(/\/home/);

    const formPage = new PublicReportFormPage(page);
    await formPage.goto();

    await formPage.fillForm({
      reporting_month: testData.aipReport.reporting_month,
      seniors_served: testData.aipReport.seniors_served,
      seniors_served_first_time: testData.aipReport.seniors_served_first_time,
      benefits_enrollment_assisted: testData.aipReport.benefits_enrollment_assisted,
      monthly_highlight: testData.aipReport.monthly_highlight,
      project_concerns: testData.aipReport.project_concerns,
    });
    await formPage.submit();

    await expect(formPage.successMessage).toBeVisible({ timeout: 15000 });
  });

  test('should reject invalid reporting month format', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.ambassador.email, testData.users.ambassador.password);
    await page.waitForURL(/\/home/);

    const formPage = new PublicReportFormPage(page);
    await formPage.goto();

    await formPage.fillForm({
      reporting_month: 'invalid-month',
      seniors_served: 5,
      seniors_served_first_time: 1,
      benefits_enrollment_assisted: 0,
    });
    await formPage.submit();

    await expect(formPage.errorBanner).toBeVisible({ timeout: 10000 });
  });
});
