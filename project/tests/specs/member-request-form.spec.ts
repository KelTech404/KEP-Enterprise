import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';
import { MemberRequestFormPage } from '../pages/MemberRequestFormPage';
import { testData } from '../fixtures/test-data';

test.describe('AIP Member Request Form Submission', () => {
  test.beforeEach(async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.admin.email, testData.users.admin.password);
    await page.waitForURL(/\/dashboard|\/home/, { timeout: 15000 });
  });

  test('should submit member request with valid data', async ({ page }) => {
    const dashboard = new DashboardPage(page);
    await dashboard.clickNewMemberRequest();
    await page.waitForURL(/dashboard/, { timeout: 10000 });

    const form = new MemberRequestFormPage(page);
    await form.fillForm({
      member_name: testData.memberRequest.member_name,
      request_type: testData.memberRequest.request_type,
      request_detail: testData.memberRequest.request_detail,
      notes: testData.memberRequest.notes,
    });
    await form.submit();

    await expect(page.getByText(/member request.*submitted|success/i)).toBeVisible({ timeout: 10000 });
  });
});
