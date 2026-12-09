import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { OnTheGoPage } from '../pages/OnTheGoPage';
import { testData } from '../fixtures/test-data';

test.describe('On-the-Go Mobile App Workflow', () => {
  test.beforeEach(async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(testData.users.admin.email, testData.users.admin.password);
    await page.waitForURL(/\/dashboard|\/home|\/executive/, { timeout: 15000 });
  });

  test('should create a new member profile', async ({ page }) => {
    const onTheGo = new OnTheGoPage(page);
    await onTheGo.goto();
    await expect(onTheGo.newMemberButton).toBeVisible({ timeout: 10000 });
    await onTheGo.clickNewMember();

    await onTheGo.fillMemberForm(testData.onTheGo.newMember);
    await onTheGo.submitMemberForm();

    await expect(onTheGo.memberSuccessMessage).toBeVisible({ timeout: 10000 });
  });

  test('should submit a transportation service entry for a member', async ({ page }) => {
    const onTheGo = new OnTheGoPage(page);
    await onTheGo.goto();
    await onTheGo.clickNewService();

    // Select member from dropdown
    const memberName = `${testData.onTheGo.newMember.firstName} ${testData.onTheGo.newMember.lastName}`;
    await onTheGo.memberSelect.waitFor({ timeout: 10000 });
    const options = await onTheGo.memberSelect.locator('option').allTextContents();
    const matchingOption = options.find(o => o.includes(memberName));
    if (matchingOption) {
      await onTheGo.selectMember(memberName);
    } else {
      // If member doesn't exist yet, add via inline form
      await onTheGo.addMemberButton.click();
      await onTheGo.fillMemberForm(testData.onTheGo.newMember);
      await page.getByRole('button', { name: /add member/i }).last().click();
      await page.waitForTimeout(2000);
    }

    await onTheGo.selectRideType(testData.onTheGo.transportation.rideType);
    await onTheGo.selectTripType(testData.onTheGo.transportation.tripType);
    await onTheGo.selectServiceType(testData.onTheGo.transportation.serviceType);
    await onTheGo.setServiceDate(testData.onTheGo.transportation.date);
    await onTheGo.submitForm();

    // Should return to home screen (no error visible)
    await expect(onTheGo.newMemberButton).toBeVisible({ timeout: 10000 });
  });

  test('should submit a health promotion event entry for a member', async ({ page }) => {
    const onTheGo = new OnTheGoPage(page);
    await onTheGo.goto();
    await onTheGo.clickNewEvent();

    // Select member from dropdown
    const memberName = `${testData.onTheGo.newMember.firstName} ${testData.onTheGo.newMember.lastName}`;
    await onTheGo.memberSelect.waitFor({ timeout: 10000 });
    const options = await onTheGo.memberSelect.locator('option').allTextContents();
    const matchingOption = options.find(o => o.includes(memberName));
    if (matchingOption) {
      await onTheGo.selectMember(memberName);
    } else {
      await onTheGo.addMemberButton.click();
      await onTheGo.fillMemberForm(testData.onTheGo.newMember);
      await page.getByRole('button', { name: /add member/i }).last().click();
      await page.waitForTimeout(2000);
    }

    await page.getByLabel(/activity/i).and(page.locator('select')).selectOption({ label: testData.onTheGo.event.activity });
    await page.getByLabel(/unit count/i).fill(testData.onTheGo.event.unitCount);
    await onTheGo.setServiceDate(testData.onTheGo.event.date);
    await onTheGo.submitForm();

    await expect(onTheGo.newMemberButton).toBeVisible({ timeout: 10000 });
  });

  test('should submit a socialization activity entry for a member', async ({ page }) => {
    const onTheGo = new OnTheGoPage(page);
    await onTheGo.goto();
    await onTheGo.clickNewActivity();

    // Select member from dropdown
    const memberName = `${testData.onTheGo.newMember.firstName} ${testData.onTheGo.newMember.lastName}`;
    await onTheGo.memberSelect.waitFor({ timeout: 10000 });
    const options = await onTheGo.memberSelect.locator('option').allTextContents();
    const matchingOption = options.find(o => o.includes(memberName));
    if (matchingOption) {
      await onTheGo.selectMember(memberName);
    } else {
      await onTheGo.addMemberButton.click();
      await onTheGo.fillMemberForm(testData.onTheGo.newMember);
      await page.getByRole('button', { name: /add member/i }).last().click();
      await page.waitForTimeout(2000);
    }

    // Select category
    await page.getByRole('button', { name: new RegExp(testData.onTheGo.activity.category, 'i') }).click();
    // Select activity
    await page.getByLabel(/activity/i).and(page.locator('select')).selectOption({ label: testData.onTheGo.activity.activityName });
    await page.getByLabel(/unit count/i).fill(testData.onTheGo.activity.unitCount);
    await onTheGo.setServiceDate(testData.onTheGo.activity.date);
    await onTheGo.submitForm();

    await expect(onTheGo.newMemberButton).toBeVisible({ timeout: 10000 });
  });

  test('should require member selection before submitting a service entry', async ({ page }) => {
    const onTheGo = new OnTheGoPage(page);
    await onTheGo.goto();
    await onTheGo.clickNewService();

    // Try to submit without selecting a member
    await onTheGo.submitForm();

    await expect(page.getByText(/select a member/i)).toBeVisible({ timeout: 5000 });
  });

  test('should show all four action buttons on the home screen', async ({ page }) => {
    const onTheGo = new OnTheGoPage(page);
    await onTheGo.goto();

    await expect(onTheGo.newMemberButton).toBeVisible({ timeout: 10000 });
    await expect(onTheGo.newServiceButton).toBeVisible({ timeout: 10000 });
    await expect(onTheGo.newEventButton).toBeVisible({ timeout: 10000 });
    await expect(onTheGo.newActivityButton).toBeVisible({ timeout: 10000 });
  });
});
