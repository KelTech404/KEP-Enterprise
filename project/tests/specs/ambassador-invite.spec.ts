import { test, expect } from '@playwright/test';
import { AmbassadorSignupPage } from '../pages/AmbassadorSignupPage';
import { LoginPage } from '../pages/LoginPage';
import { testData } from '../fixtures/test-data';

test.describe('Ambassador Invite Flow', () => {
  test('should show invalid message when no token provided', async ({ page }) => {
    const signupPage = new AmbassadorSignupPage(page);
    await signupPage.gotoWithoutToken();
    await expect(signupPage.invalidMessage).toBeVisible({ timeout: 10000 });
  });

  test('should show invalid message for fake token', async ({ page }) => {
    const signupPage = new AmbassadorSignupPage(page);
    await signupPage.goto('fake-invalid-token-12345');
    await expect(signupPage.invalidMessage).toBeVisible({ timeout: 10000 });
  });

  test('should redirect unauthenticated users away from report form', async ({ page }) => {
    await page.goto('/ambassador-report');
    await expect(page).toHaveURL(/\/login/);
  });
});
