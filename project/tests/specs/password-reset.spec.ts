import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { testData } from '../fixtures/test-data';

test.describe('Forgot Password Flow', () => {
  test('forgot password link opens the reset form', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.openForgotPassword();

    await expect(page.getByRole('heading', { name: /reset your password/i })).toBeVisible();
    await expect(loginPage.resetEmailInput).toBeVisible();
    await expect(loginPage.sendResetButton).toBeVisible();
  });

  test('reset form validates email format before submitting', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.openForgotPassword();
    await loginPage.resetEmailInput.fill(testData.invalidEmail);
    await loginPage.sendResetButton.click();
    // Browser native validation should keep the user on the reset form
    await expect(page.getByRole('heading', { name: /reset your password/i })).toBeVisible();
  });

  test('back to sign in returns to the login form', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.openForgotPassword();
    await page.getByRole('button', { name: /back to sign in/i }).click();

    await expect(loginPage.emailInput).toBeVisible();
    await expect(loginPage.forgotPasswordLink).toBeVisible();
  });

  test('test access area is visible for signed-out users', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    // Signed-out users cannot see the credentials list (database-protected),
    // so the page offers the initialize button instead of the panel.
    await expect(page.getByRole('button', { name: /initialize test access/i })).toBeVisible();
  });
});
