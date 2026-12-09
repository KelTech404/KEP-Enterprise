import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';
import { testData } from '../fixtures/test-data';

test.describe('Login Form', () => {
  test('should display error for invalid credentials', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.invalidLogin.email, testData.invalidLogin.password);
    await expect(page.getByText(/invalid|error|failed/i)).toBeVisible({ timeout: 10000 });
  });

  test('should require email and password fields', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.emailInput.fill('');
    await loginPage.passwordInput.fill('');
    await loginPage.submitButton.click();
    // Browser native validation should prevent submit
    await expect(page).toHaveURL(/login/);
  });
});
