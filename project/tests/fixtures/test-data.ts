/**
 * Test credentials are NEVER hard-coded here. Each account's email and password
 * are read from environment variables at run time, so no real secret is ever
 * committed to the repository.
 *
 * Set these in a local, untracked `.env` file (or in the CI secret store) before
 * running the suite, e.g.:
 *   E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=...
 *
 * A missing variable fails loudly the first time a test tries to sign in, rather
 * than silently signing in as nobody.
 */
function credential(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing test credential: set ${name} in your local .env file or CI secrets before running the tests.`
    );
  }
  return value;
}

function account(prefix: string) {
  return {
    get email() {
      return credential(`${prefix}_EMAIL`);
    },
    get password() {
      return credential(`${prefix}_PASSWORD`);
    },
  };
}

export const testData = {
  baseUrl: process.env.E2E_BASE_URL || 'http://localhost:5173',
  invalidLogin: {
    email: 'nonexistent@example.com',
    password: 'WrongPass123!',
  },
  invalidEmail: 'not-an-email',
  passwordValidationCases: {
    noSymbol: {
      email: 'test-nosymbol@example.com',
      password: 'Letters123Only',
      fullName: 'Test NoSymbol',
    },
    noNumber: {
      email: 'test-nonum@example.com',
      password: 'LettersOnly!',
      fullName: 'Test NoNumber',
    },
    valid: {
      email: 'test-allprograms@example.com',
      password: 'Test1234!',
      fullName: 'Test AllPrograms',
    },
  },
  users: {
    admin: account('E2E_ADMIN'),
    staff: account('E2E_STAFF'),
    coordinator: account('E2E_COORDINATOR'),
    founder: account('E2E_FOUNDER'),
    finance: account('E2E_FINANCE'),
    ambassador: account('E2E_AMBASSADOR'),
  },
  ambassador: {
    ambassador_name: 'Sam Johnson',
    church: 'Church A',
    pastor: 'Pastor Smith',
    ward: 'Ward 5',
    phone: '(202) 555-0145',
    email: 'sam.johnson.test@example.com',
  },
  aipReport: {
    ambassador_name: 'Test Ambassador',
    reporting_month: '2026-07',
    seniors_served: 15,
    seniors_served_first_time: 3,
    benefits_enrollment_assisted: 2,
    monthly_highlight: 'Successful community outreach event',
    project_concerns: 'Need more volunteers',
  },
  activityEvent: {
    program: 'aip',
    title: 'Test Community Event',
    description: 'A test community gathering event',
    activity_date: '2026-08-15',
    participants: 25,
    volunteers: 5,
    hours: 4,
  },
  memberRequest: {
    member_name: 'John Doe',
    request_type: 'Other',
    request_detail: 'Needs assistance with transportation to medical appointment',
    notes: 'Follow up next week',
  },
  employee: {
    email: 'test-employee@example.com',
    get password() {
      return credential('E2E_NEW_EMPLOYEE_PASSWORD');
    },
    fullName: 'Test Employee',
    phone: '(202) 555-0999',
    role: 'staff',
  },
  financeEmployee: {
    email: 'finance-test@kenterprise.org',
    get password() {
      return credential('E2E_NEW_FINANCE_PASSWORD');
    },
    fullName: 'Test FinanceUser',
    phone: '(202) 555-0200',
    role: 'finance',
  },
  onTheGo: {
    newMember: {
      firstName: 'Test',
      lastName: 'MemberQA',
      phone: '(202) 555-0188',
      email: 'test.memberqa@example.com',
    },
    transportation: {
      rideType: 'Volunteer',
      tripType: 'One-way',
      serviceType: 'Rides to Grocery Store',
      date: '2026-09-15',
    },
    event: {
      activity: 'Yoga',
      unitCount: '1',
      date: '2026-09-15',
    },
    activity: {
      category: 'Individual Socialization',
      activityName: 'Friendly Visit',
      unitCount: '1',
      date: '2026-09-15',
    },
  },
};
