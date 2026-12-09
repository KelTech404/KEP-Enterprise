import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { StaffManagementPage } from '../pages/StaffManagementPage';
import { testData } from '../fixtures/test-data';

test.describe('Add Employee Form Submission', () => {
  test.beforeEach(async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.admin.email, testData.users.admin.password);
    await page.waitForURL(/\/dashboard|\/home|\/staff/, { timeout: 15000 });
  });

  test('should show all role options in the dropdown including Finance', async ({ page }) => {
    const staffPage = new StaffManagementPage(page);
    await staffPage.goto();
    await staffPage.clickAddEmployee();

    const options = staffPage.roleSelect.locator('option');
    const optionTexts = await options.allTextContents();
    expect(optionTexts).toContain('Staff');
    expect(optionTexts).toContain('Ambassador');
    expect(optionTexts).toContain('Coordinator');
    expect(optionTexts).toContain('Finance');
    expect(optionTexts).toContain('Admin');
    expect(optionTexts).toContain('Executive');
    expect(optionTexts).toContain('Founder');
  });

  test('should reject password without a symbol', async ({ page }) => {
    const staffPage = new StaffManagementPage(page);
    await staffPage.goto();
    await staffPage.clickAddEmployee();

    await staffPage.fillEmployeeForm({
      email: testData.passwordValidationCases.noSymbol.email,
      password: testData.passwordValidationCases.noSymbol.password,
      fullName: testData.passwordValidationCases.noSymbol.fullName,
      role: 'staff',
    });
    await staffPage.submit();

    await expect(page.getByText(/symbol/i)).toBeVisible({ timeout: 10000 });
  });

  test('should reject password without a number', async ({ page }) => {
    const staffPage = new StaffManagementPage(page);
    await staffPage.goto();
    await staffPage.clickAddEmployee();

    await staffPage.fillEmployeeForm({
      email: testData.passwordValidationCases.noNumber.email,
      password: testData.passwordValidationCases.noNumber.password,
      fullName: testData.passwordValidationCases.noNumber.fullName,
      role: 'staff',
    });
    await staffPage.submit();

    await expect(page.getByText(/number/i)).toBeVisible({ timeout: 10000 });
  });

  test('should auto-format phone number as user types', async ({ page }) => {
    const staffPage = new StaffManagementPage(page);
    await staffPage.goto();
    await staffPage.clickAddEmployee();

    await staffPage.phoneInput.fill('2025550999');
    const value = await staffPage.phoneInput.inputValue();
    expect(value).toBe('(202) 555-0999');
  });

  test('should create a finance role employee successfully', async ({ page }) => {
    const staffPage = new StaffManagementPage(page);
    await staffPage.goto();
    await staffPage.clickAddEmployee();

    await staffPage.fillEmployeeForm({
      email: testData.users.financeEmployee.email,
      password: testData.users.financeEmployee.password,
      fullName: testData.users.financeEmployee.fullName,
      phone: testData.users.financeEmployee.phone,
      role: 'finance',
    });
    await staffPage.submit();

    // Should see success toast and return to list
    await expect(page.getByText(/created/i)).toBeVisible({ timeout: 15000 });
  });

  test('should not fail when All Programs is selected as program affiliation', async ({ page }) => {
    const staffPage = new StaffManagementPage(page);
    await staffPage.goto();
    await staffPage.clickAddEmployee();

    await staffPage.fillEmployeeForm({
      email: testData.passwordValidationCases.valid.email,
      password: testData.passwordValidationCases.valid.password,
      fullName: testData.passwordValidationCases.valid.fullName,
      role: 'staff',
    });
    // Select All Programs affiliation
    await page.getByRole('combobox', { name: /program affiliation/i }).selectOption('all');
    await staffPage.submit();

    // Should NOT show an error about failed creation
    await expect(page.getByText(/failed to create/i)).not.toBeVisible({ timeout: 5000 });
  });
});
