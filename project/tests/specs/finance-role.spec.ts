import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { testData } from '../fixtures/test-data';

test.describe('Finance Role Access', () => {
  test('should login as finance user and reach executive dashboard', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.finance.email, testData.users.finance.password);
    // Finance is an executive-level role, so should redirect to /executive or /home
    await page.waitForURL(/\/executive|\/home/, { timeout: 15000 });
    expect(page.url()).toMatch(/\/executive|\/home/);
  });

  test('should access employee management page as finance role', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.finance.email, testData.users.finance.password);
    await page.waitForURL(/\/executive|\/home/, { timeout: 15000 });

    await page.goto('/employee-management');
    // Should NOT be redirected away — should see the employee management page
    await page.waitForURL(/\/employee-management/, { timeout: 10000 });
    await expect(page.getByText(/employee management/i)).toBeVisible({ timeout: 10000 });
  });

  test('should NOT access admin dashboard as finance role', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.finance.email, testData.users.finance.password);
    await page.waitForURL(/\/executive|\/home/, { timeout: 15000 });

    await page.goto('/admin');
    // Should be redirected away from admin dashboard
    await page.waitForURL(/\/home/, { timeout: 10000 });
    expect(page.url()).toContain('/home');
  });

  test('should see employee list on employee management page', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.finance.email, testData.users.finance.password);
    await page.waitForURL(/\/executive|\/home/, { timeout: 15000 });

    await page.goto('/employee-management');
    await page.waitForURL(/\/employee-management/, { timeout: 10000 });
    // Should see the employee table or employee list
    await expect(page.getByRole('table')).toBeVisible({ timeout: 10000 });
  });
});
