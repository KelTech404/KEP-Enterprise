import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';
import { AmbassadorFormPage } from '../pages/AmbassadorFormPage';
import { testData } from '../fixtures/test-data';

const uniqueEmail = `sam.johnson.${Date.now()}@example.com`;

test.describe('New Ambassador Form Submission', () => {
  test.beforeEach(async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.staff.email, testData.users.staff.password);
    await page.waitForURL(/\/home|\/dashboard/, { timeout: 15000 });
    if (!page.url().includes('/dashboard')) {
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');
    }
  });

  test('should submit ambassador form with valid data for Sam Johnson', async ({ page }) => {
    const dashboard = new DashboardPage(page);
    await dashboard.newAmbassadorButton.waitFor({ state: 'visible', timeout: 10000 });
    await dashboard.clickNewAmbassador();

    const form = new AmbassadorFormPage(page);
    await form.nameInput.waitFor({ state: 'visible', timeout: 10000 });
    await form.fillForm({
      name: testData.ambassador.ambassador_name,
      church: testData.ambassador.church,
      pastor: testData.ambassador.pastor,
      ward: testData.ambassador.ward,
      phone: testData.ambassador.phone,
      email: uniqueEmail,
    });
    await form.submit();

    await expect(page.getByText(/ambassador added successfully|success/i)).toBeVisible({ timeout: 15000 });
  });

  test('should show error for missing first name', async ({ page }) => {
    const dashboard = new DashboardPage(page);
    await dashboard.newAmbassadorButton.waitFor({ state: 'visible', timeout: 10000 });
    await dashboard.clickNewAmbassador();

    const form = new AmbassadorFormPage(page);
    await form.nameInput.waitFor({ state: 'visible', timeout: 10000 });
    await form.fillForm({
      name: 'SingleWord',
      church: testData.ambassador.church,
      email: `single.${Date.now()}@example.com`,
    });
    await form.submit();

    await expect(page.getByText(/please enter a first and last name/i)).toBeVisible({ timeout: 10000 });
  });

  test('should auto-format phone number as user types', async ({ page }) => {
    const dashboard = new DashboardPage(page);
    await dashboard.newAmbassadorButton.waitFor({ state: 'visible', timeout: 10000 });
    await dashboard.clickNewAmbassador();

    const form = new AmbassadorFormPage(page);
    await form.phoneInput.waitFor({ state: 'visible', timeout: 10000 });
    await form.phoneInput.fill('2025550123');
    const value = await form.phoneInput.inputValue();
    expect(value).toBe('(202) 555-0123');
  });
});
