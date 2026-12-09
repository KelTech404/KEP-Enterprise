// White-label organization and program configuration.
// All org names and program definitions live here — never scattered as string literals.
// To support multiple tenants: replace with a DB lookup against an org_settings table,
// keyed by subdomain or tenant ID passed at boot time.

export const ORG = {
  name: 'KEP Enterprise',
  shortName: 'KEP',
  tagline: 'Non-Profit Management Center',
  fullTitle: 'KE Enterprise Business Management Center',
} as const;

// Product branding — used on the public-facing landing page.
// Separate from ORG so the marketing page represents the platform,
// not the specific organization running on it.
export const PRODUCT = {
  name: 'Micro Non-Profit Management Center',
  shortName: 'NPMC',
  tagline: 'Program management built for small community organizations.',
  description: 'A lightweight platform for small non-profits and community founders to manage programs, track impact, and generate reports — without enterprise complexity.',
} as const;

export type ProgramStatus = 'active' | 'phase2';
export type ProgramColor = 'primary' | 'secondary' | 'accent' | 'success';

export interface ProgramConfig {
  slug: string;
  name: string;
  shortName: string;
  description: string;
  color: ProgramColor;
  status: ProgramStatus;
}

// KCSV locations — used for location-specific dashboards and forms.
// Labels map exactly to the database kcsv_locations table.
export const KCSV_LOCATIONS = [
  { slug: 'kcsv-ch', name: 'KCSV – Congress Heights', shortName: 'KCSV-CH' },
  { slug: 'kcsv-garfield', name: 'KCSV – Garfield', shortName: 'KCSV-Garfield' },
  { slug: 'kcsv-kh', name: 'KCSV – Knox Hill', shortName: 'KCSV-KH' },
] as const;

export const PROGRAM_SLUGS = ['aip', 'kcsv', 'gateway', 'youthnow'] as const;
export const LOCATION_SLUGS = ['kcsv-ch', 'kcsv-garfield', 'kcsv-kh'] as const;

export function locationName(slug: string): string {
  return KCSV_LOCATIONS.find(l => l.slug === slug)?.name ?? slug;
}

export function locationShortName(slug: string): string {
  return KCSV_LOCATIONS.find(l => l.slug === slug)?.shortName ?? slug;
}

// Program list drives the homepage cards, Executive Dashboard cards, and staff tab labels.
// Add or remove programs here; the UI components read from this array.
export const PROGRAMS: ProgramConfig[] = [
  {
    slug: 'aip',
    name: 'Age In Place (AIP)',
    shortName: 'AIP',
    description: 'Ambassador program connecting seniors with vital community resources and support services.',
    color: 'primary',
    status: 'active',
  },
  {
    slug: 'kcsv',
    name: 'KCSV Community Village',
    shortName: 'KCSV',
    description: 'Community Village network serving three locations with localized support and wellness initiatives.',
    color: 'secondary',
    status: 'active',
  },
  {
    slug: 'gateway',
    name: 'Gateway International',
    shortName: 'Gateway',
    description: 'International afterschool programs supporting youth development and community engagement.',
    color: 'accent',
    status: 'phase2',
  },
  {
    slug: 'youthnow',
    name: 'YouthNow!',
    shortName: 'YouthNow!',
    description: 'Youth development and empowerment program providing mentorship, leadership training, and community engagement opportunities.',
    color: 'accent',
    status: 'phase2',
  },
];
