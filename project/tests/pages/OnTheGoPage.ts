import { Page, Locator } from '@playwright/test';

export class OnTheGoPage {
  readonly page: Page;
  readonly newMemberButton: Locator;
  readonly newServiceButton: Locator;
  readonly newEventButton: Locator;
  readonly newActivityButton: Locator;

  // New Member form
  readonly memberFirstNameInput: Locator;
  readonly memberLastNameInput: Locator;
  readonly memberPhoneInput: Locator;
  readonly memberEmailInput: Locator;
  readonly memberLocationSelect: Locator;
  readonly createMemberButton: Locator;
  readonly memberSuccessMessage: Locator;

  // Member picker (shared in forms)
  readonly memberSelect: Locator;
  readonly addMemberButton: Locator;
  readonly addGuestButton: Locator;

  // Transportation form
  readonly rideTypeButtons: Locator;
  readonly tripTypeButtons: Locator;
  readonly serviceTypeSelect: Locator;
  readonly locationSelect: Locator;
  readonly dateInput: Locator;
  readonly submitButton: Locator;
  readonly errorBanner: Locator;
  readonly backButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.newMemberButton = page.getByRole('button', { name: /new member/i });
    this.newServiceButton = page.getByRole('button', { name: /new service/i });
    this.newEventButton = page.getByRole('button', { name: /new event/i });
    this.newActivityButton = page.getByRole('button', { name: /new activity/i });

    this.memberFirstNameInput = page.getByLabel(/first name/i);
    this.memberLastNameInput = page.getByLabel(/last name/i);
    this.memberPhoneInput = page.getByLabel(/phone/i);
    this.memberEmailInput = page.getByLabel(/email/i);
    this.memberLocationSelect = page.getByLabel(/primary location/i);
    this.createMemberButton = page.getByRole('button', { name: /create member profile/i });
    this.memberSuccessMessage = page.getByText(/member profile created/i);

    this.memberSelect = page.getByLabel(/member/i).and(page.locator('select'));
    this.addMemberButton = page.getByRole('button', { name: /add member/i });
    this.addGuestButton = page.getByRole('button', { name: /add guest/i });

    this.rideTypeButtons = page.locator('button', { hasText: /Volunteer|Uber|EZ-Pay|Metro Access|Activity Bus/ });
    this.tripTypeButtons = page.locator('button', { hasText: /One-way|Round trip/ });
    this.serviceTypeSelect = page.getByLabel(/service type/i);
    this.locationSelect = page.getByLabel(/location/i).and(page.locator('select'));
    this.dateInput = page.getByLabel(/service date/i);
    this.submitButton = page.getByRole('button', { name: /submit/i });
    this.errorBanner = page.getByText(/error|failed|select a member|choose a location|select a ride/i);
    this.backButton = page.getByRole('button', { name: /back/i });
  }

  async goto() {
    await this.page.goto('/on-the-go');
  }

  async clickNewMember() {
    await this.newMemberButton.click();
  }

  async clickNewService() {
    await this.newServiceButton.click();
  }

  async clickNewEvent() {
    await this.newEventButton.click();
  }

  async clickNewActivity() {
    await this.newActivityButton.click();
  }

  async fillMemberForm(data: { firstName: string; lastName: string; phone: string; email: string }) {
    await this.memberFirstNameInput.fill(data.firstName);
    await this.memberLastNameInput.fill(data.lastName);
    await this.memberPhoneInput.fill(data.phone);
    await this.memberEmailInput.fill(data.email);
  }

  async submitMemberForm() {
    await this.createMemberButton.click();
  }

  async selectMember(name: string) {
    await this.memberSelect.selectOption({ label: new RegExp(name, 'i') });
  }

  async selectRideType(rideType: string) {
    await this.page.getByRole('button', { name: new RegExp(rideType, 'i') }).click();
  }

  async selectTripType(tripType: string) {
    await this.page.getByRole('button', { name: new RegExp(tripType, 'i') }).click();
  }

  async selectServiceType(serviceType: string) {
    await this.serviceTypeSelect.selectOption({ label: serviceType });
  }

  async selectLocation(locationName: string) {
    await this.locationSelect.selectOption({ label: locationName });
  }

  async setServiceDate(date: string) {
    await this.dateInput.fill(date);
  }

  async submitForm() {
    await this.submitButton.click();
  }

  async goBack() {
    await this.backButton.click();
  }
}
