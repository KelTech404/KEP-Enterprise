# Community Impact Business Management Center

A unified platform for managing senior services, ambassador programs, and community outreach initiatives across all programs.

## Features

### Public Landing Page
- Stylized homepage showcasing all community programs
- Program overview (AP, KCV, KCV-K-H, Gateway)
- Quick access to Ambassador Report submission
- Program statistics and impact metrics

### Ambassador Reporting
- Monthly report submission form for AP Ambassadors
- Track seniors served, activities, and referrals
- No login required for ambassadors
- Mobile-friendly form design

### Staff Dashboard
- Protected admin area for staff members
- View and manage submitted reports
- Add new ambassadors
- Program-specific analytics

## Programs Managed

| Program | Description |
|---------|-------------|
| AIP | Age in Place Ambassador Program connecting seniors with community resources |
| KCV | Community Village providing localized support and wellness initiatives |
| KCV-Garfield | Specialized neighborhood outreach and family engagement |
| KCV-K-H | Specialized neighborhood outreach and family engagement |
| Gateway | Youth development and afterschool programs |

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite
- **Styling**: Tailwind CSS
- **Routing**: React Router v6
- **Backend**: Supabase (PostgreSQL, Auth)
- **Icons**: Lucide React

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

The dev server runs automatically. Access the application at the provided URL.

### Build

```bash
npm run build
```

### Type Checking

```bash
npm run typecheck
```

## Project Structure

```
src/
├── App.tsx              # Main app component with routing
├── index.css            # Global styles and Tailwind config
├── main.tsx             # App entry point
├── hooks/
│   └── useAuth.tsx      # Authentication context and hooks
├── lib/
│   └── supabase.ts      # Supabase client and types
└── pages/
    ├── HomePage.tsx         # Public landing page
    ├── LoginPage.tsx       # Staff login
    ├── DashboardPage.tsx   # Admin dashboard
    └── PublicSubmissionPage.tsx  # Ambassador report form
```

## Database Schema

### ambassador_contacts
Stores ambassador information for the AIP program.

### ap_monthly_reports
Stores monthly reports submitted by ambassadors.

## Authentication

Staff authentication is handled via Supabase Auth with email/password. Ambassadors do not need accounts to submit reports.

## License

Private project for Founder.
