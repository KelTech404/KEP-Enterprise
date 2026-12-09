# KEP Enterprise — Requirements & Features

A documented reference for what the Kenterprise application is, who it serves,
and what it does today. Version 1.0, December 2025.

---

## 1. Product Overview

**KEP Enterprise** (also branded publicly as the *Micro Non-Profit Management
Center*) is a web-based management platform for small non-profit and community
organizations. It gives a founder and their staff one place to run programs,
track impact, manage people, and handle budgets — without enterprise-level
complexity or cost.

The current production organization is **KE Enterprise**, operating four
programs:

| Program | Status | Purpose |
|---|---|---|
| **Age In Place (AIP)** | Active | Ambassador program connecting seniors with community resources and support services |
| **KCSV Community Village** | Active | Community village network across three Washington DC locations |
| **Gateway International** | Phase 2 | International afterschool youth programs |
| **YouthNow!** | Phase 2 | Youth mentorship, leadership training, and community engagement |

KCSV operates from three named locations: **Congress Heights (kcsv-ch)**,
**Garfield (kcsv-garfield)**, and **Knox Hill (kcsv-kh)**.

### Guiding principles

1. **Role-aware, not role-cluttered.** Every screen shows only what the signed-in
   person's role permits, decided on the server — never just hidden in the UI.
2. **Public where it must be, private everywhere else.** Only two surfaces are
   reachable without signing in: the marketing landing page and the
   token-validated ambassador signup. Everything else requires a session.
3. **Auditable.** Significant actions are written to an append-only action log
   that administrators can inspect.
4. **Data ownership is explicit.** Submissions belong to the person who made
   them; operational visibility is limited to named operational roles.

---

## 2. Users & Roles

One role per person, stored server-side. Roles determine which dashboard a
person lands on and which data they can reach.

| Role | Dashboard | Capabilities |
|---|---|---|
| **Founder** | Executive | Full organizational oversight; sole role (with Admin) that can create administrator accounts; full staff management |
| **Executive** | Executive | Organizational dashboards, program and budget oversight, staff management |
| **Admin** | Executive | Same as Executive plus system diagnostics and action-log review; can create most account types |
| **Finance** | Executive | Budget and financial views, staff management access |
| **Coordinator** | Staff | Operational program work, service entry, participant tracking |
| **Staff** | Staff | Day-to-day program operations: service entries, activities, participants |
| **Ambassador** | Staff | Submits monthly senior-support reports; sees only their own submissions; joins via invitation link |

Routing rules enforced in the application:

- Executive-level roles (Founder, Executive, Admin, Finance) are redirected from
  staff screens to the Executive Dashboard.
- Staff-level roles (Staff, Coordinator, Ambassador) are redirected from
  executive screens to the Staff Dashboard.
- The Admin Dashboard additionally requires Founder or Admin.
- Employee Management requires Founder, Admin, Executive, or Finance.

---

## 3. Features by Area

### 3.1 Public website

- **Marketing landing page** describing the platform for prospective
  organizations, kept deliberately separate from the operating organization's
  brand.
- **Ambassador signup by invitation.** A person holding an invitation link can
  create their ambassador account without a staff member intervening. The
  invitation is validated before signup, is locked to the exact email address it
  was sent to, expires on schedule, and can be claimed exactly once even if two
  people try simultaneously.

### 3.2 Authentication & account lifecycle

- Email and password sign-in with clear error messaging.
- Session awareness across the whole app: protected screens redirect anonymous
  visitors to sign-in and return them to their role-appropriate home.
- **Staff account creation and management** (Employee Management Center):
  - Create accounts for any role, with a guard so only Founder/Admin can mint
    administrator accounts.
  - Assign **program access** and **location access** per staff member.
  - Set employee tags and toggle account status (active/inactive).
  - Update staff profiles.
- **Demo/test account provisioning**: a Founder or Admin can generate a set of
  test accounts; each generated password is displayed **once** at generation
  time and is never stored.
- **Self-service profile basics** for signed-in staff.

### 3.3 Staff dashboard (operational work)

For Staff, Coordinators, and Ambassadors:

- **Welcome banner** personalized to the signed-in user.
- **AIP monthly report form** — ambassadors record seniors served
  (including first-time), activities performed, supportive-service referrals,
  benefits-enrollment assistance, requested director calls, unfulfilled requests,
  village connections, monthly highlights, and project concerns.
  - Reports are bound to the submitting ambassador.
  - Submitting a report triggers a notification to the organization's
    automation endpoint, but only for authenticated sessions.
- **Member request form** — ambassadors request support on behalf of members;
  requests are owned by their submitter and visible to operational leadership.
- **Activity event form** — log program activities and events.
- **Program dashboards** per program slug with program-specific context.

### 3.4 Executive dashboard

For Founder, Executive, Admin, and Finance:

- **Program cards** for all four programs with status.
- **Budget tracking** per program.
- **Impact and activity reporting** across programs.
- **KCSV landing view** with the three location cards and their setup workflows.

### 3.5 KCSV On-the-Go

A mobile-oriented workflow for KCSV staff:

- Gated by an `on_the_go` tag on the staff member's profile — only tagged staff
  see the app.
- Quick member intake, service lookup by category, and service entry recording
  in the field.

### 3.6 Admin dashboard

For Founder and Admin only:

- **Action log review** — a filterable, append-only record of significant
  actions (who did what, when, outcome).
- **System diagnostics** for troubleshooting.

### 3.7 Employee Management Center

For Founder, Admin, Executive, and Finance:

- Searchable staff roster with roles, program tags, and location tags.
- Create / edit / deactivate staff accounts.
- Fine-grained **program access** and **location access** assignments.
- Employee tags (e.g. On-the-Go eligibility) and status toggles.

---

## 4. Data & Security Requirements

These are the guarantees the system is built to uphold. They were established
and verified across two full security audits.

### 4.1 Access control (server-enforced)

1. **Row-level security on every table.** No table is readable or writable by
   the public (anonymous) role except through explicit, narrow policies.
2. **Anonymous write privileges: none.** The public role holds no insert,
   update, delete, or truncate rights on any operational table. Read access for
   the public is limited to a minimal projection of ambassador names
   (name and church only — no contact details).
3. **Ownership-bound reads.** Ambassadors see only their own monthly reports and
   member requests; operational roles see the full set.
4. **Role-scoped operational data.** Service records are readable by the person
   who entered them plus named operational roles only.
5. **Privilege boundaries between roles.** A Finance user cannot create an
   Admin; only Founder and Admin can.
6. **Invitation integrity.** Invitation codes are not readable from the
   database; they can only be validated or claimed one-at-a-time through
   purpose-built routines, bound to the invited email, expiring on schedule,
   claimable exactly once (atomic single-use claim).
7. **Server-side role checks in every privileged routine.** Account-management
   and staff-management operations verify the caller's role inside the routine
   itself, not merely in the interface.

### 4.2 Credential handling

1. **No stored plaintext passwords.** Generated account passwords are returned
   once to the triggering founder/admin and never persisted.
2. **Test credentials are scoped.** The sign-in page's test-account list is
   visible only to signed-in users and no longer contains passwords.
3. **Breached-password checking** (HaveIBeenPwned) is a recommended owner-side
   setting in the authentication provider; noted here as an operational
   requirement.

### 4.3 Error handling & input reliability

1. **User-facing errors are generic.** Internal error details (database
   messages, upstream webhook responses) are logged server-side, never shown to
   users. Only deliberately curated messages are surfaced.
2. **Every request validated at the boundary.** Relay endpoints check body size,
   parse JSON defensively, and forward only known fields.
3. **No silent failures.** Failed notifications are logged and reported without
   blocking the user's primary action (e.g., report submission succeeds even if
   the notification relay is down).

### 4.4 Auditing

1. **Append-only action log.** Significant actions (logins, submissions, staff
   changes) record actor, action type, status, and error details; the log
   cannot be altered or deleted through the app.
2. **Notification relays are authenticated.** Outbound webhook triggers require
   a valid signed-in session, preventing forged automation events.

---

## 5. Quality Assurance & Testing

The project ships with an automated end-to-end test suite (Playwright,
JavaScript) organized with the Page Object Model:

- **Test suites:** login, admin dashboard, staff management, ambassador forms,
  ambassador invites, member requests, activity events, on-the-go workflow,
  public report form, and finance-role checks.
- **Browsers:** Chromium and Firefox projects configured
  (`npm test` / `npm run test:firefox` / `npm run test:all`).
- **Artifacts:** results, screenshots, and reports stored under `test-results/`
  (`npm run test:report` opens the HTML report).
- **Fixtures:** test data and environment variables kept in `tests/fixtures/`
  with an `.env.test.example` template — no secrets hard-coded in tests.

---

## 6. Technical Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + TypeScript, Vite, Tailwind CSS, React Router v6, Lucide icons |
| Backend | Supabase — PostgreSQL (with row-level security), Auth, Edge Functions |
| Serverless | Deno-based edge functions for staff management, signup, demo provisioning, and webhook relays |
| Testing | Playwright (Page Object Model, Chromium + Firefox) |
| Hosting target | Static frontend build + managed backend |

---

## 7. Known Future Work

- **Multi-tenancy:** the organization and program catalog are currently
  configured in one configuration file; a database-backed org settings table is
  the planned path for supporting multiple tenant organizations.
- **Phase 2 programs:** Gateway International and YouthNow! are scaffolded in
  the interface and awaiting program-specific workflows.
- **Leaked-password protection:** to be enabled in the authentication provider
  settings by the organization owner.
- **Demo credential rotation:** the previously published test-account passwords
  should be rotated by the organization owner.
