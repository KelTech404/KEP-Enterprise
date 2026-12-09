import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Types
export interface AmbassadorContact {
  id: string;
  ambassador_name: string;
  church: string;
  pastor: string | null;
  ward: string | null;
  phone: string | null;
  email: string;
  created_at: string;
}

export interface AIPMonthlyReport {
  id: string;
  ambassador_id: string;
  reporting_month: string;
  seniors_served: number;
  seniors_served_first_time: number;
  social_isolation_activities: string[];
  independent_living_activities: string[];
  supportive_service_referrals: string[];
  benefits_enrollment_assisted: number;
  additional_resources_needed: string | null;
  connected_to_village: boolean;
  village_count: number | null;
  village_names: string[];
  unfulfilled_requests: boolean;
  unfulfilled_explanation: string | null;
  seniors_referred_followup: number;
  requested_director_call: boolean;
  monthly_highlight: string | null;
  project_concerns: string | null;
  created_at: string;
  ambassador_contacts?: AmbassadorContact;
}

export interface AIPReportWithAmbassador extends AIPMonthlyReport {
  ambassador_contacts: AmbassadorContact;
}

// Staff management types
export interface StaffMember {
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: string;
  program_affiliation: string | null;
  is_active: boolean;
  programs: string[];
  locations: string[];
  created_at: string;
  on_the_go_tag: boolean;
  admin_tag: boolean;
}

export interface ProgramActivity {
  id: string;
  program: string;
  location: string | null;
  entry_type: 'activity' | 'event';
  title: string;
  description: string | null;
  activity_date: string;
  participants: number;
  volunteers: number;
  hours: number | null;
  location_address: string | null;
  notes: string | null;
  submitted_by: string | null;
  created_at: string;
}

export interface AIPMemberRequest {
  id: string;
  member_name: string;
  request_type: 'equipment' | 'escort' | 'forms' | 'other';
  request_detail: string;
  ambassador_id: string | null;
  status: 'pending' | 'in_progress' | 'fulfilled' | 'cancelled';
  notes: string | null;
  submitted_by: string | null;
  created_at: string;
}

export interface ProgramBudget {
  id: string;
  program: string;
  location: string | null;
  fiscal_year: number;
  category: string;
  budgeted_amount: number;
  actual_amount: number;
  grant_source: string | null;
  notes: string | null;
  created_at: string;
}

// ── On-the-Go App Types ──

export interface ServiceCategory {
  id: string;
  name: string;
  unit_type: 'trip' | 'hourly' | 'session_count' | 'attendee_count';
  created_at: string;
}

export interface OnTheGoActivity {
  id: string;
  service_category_id: string;
  name: string;
  active: boolean;
  created_at: string;
}

export interface Participant {
  id: string;
  participant_type: 'member' | 'guest';
  display_id: string | null;
  guest_participant_id: string | null;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  location_hint: string | null;
  primary_location_id: string | null;
  created_at: string;
  created_by: string | null;
}

export interface ServiceEntry {
  id: string;
  participant_id: string;
  location_id: string;
  activity_id: string;
  service_date: string;
  ride_type: string | null;
  trip_type: string | null;
  service_type: string | null;
  unit_count: number | null;
  status: 'pending' | 'approved' | 'rejected';
  entered_by: string;
  reviewed_by: string | null;
  created_at: string;
}

export interface EventLogEntry {
  id: string;
  user_id: string | null;
  event_type: string;
  table_name: string | null;
  record_id: string | null;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  created_at: string;
}

// ── On-the-Go Constants ──

export const RIDE_TYPES = [
  'Volunteer',
  'Uber',
  'EZ-Pay',
  'Metro Access',
  'Activity Bus',
] as const;

export const TRIP_TYPES = [
  'One-way',
  'Round trip',
] as const;

// Placeholder data - clearly marked for replacement
// PLACEHOLDER_START: Church list - replace with real church names when provided
export const PLACEHOLDER_CHURCHES = [
  'Church A',
  'Church B',
  'Church C',
  'Church D',
  'Church E',
  'Church F',
  'Church G',
  'Church H',
  'Church I',
  'Church J',
  'Church K',
  'Church L',
  'Church M',
  'Church N',
] as const;
// PLACEHOLDER_END: Church list

// PLACEHOLDER_START: Senior Village list - replace with real village names when provided
export const PLACEHOLDER_VILLAGES = [
  'Village A',
  'Village B',
  'Village C',
  'Village D',
  'Village E',
] as const;
// PLACEHOLDER_END: Senior Village list

// Activity options
export const SOCIAL_ISOLATION_ACTIVITIES = [
  'Technology Assistance',
  'Check-In phone calls or Visits',
  'Group Activities (Book Clubs, Bible Study, Outings, Social Gatherings)',
  'Transportation',
  'Mental Wellness Activities',
  'Other',
] as const;

export const INDEPENDENT_LIVING_ACTIVITIES = [
  'Assistance with Housing',
  'COVID Vaccination and Testing',
  'Food Support/Meals',
  'Groceries/Shopping/Errands',
  'Personal Hygiene Support',
  'Safe-at-Home (Home Safety Adaptations)',
  'Wellness/Fitness Activities',
  'Wellness Support',
  'Other',
] as const;

export const SUPPORTIVE_SERVICE_REFERRALS = [
  'Assistance with applications (SNAP, Energy Assistance, Medicare)',
  'Referral for Home Healthcare Aide',
  'Referral to Legal Aid',
  'Referral to a Village',
  'Referral to DACL',
  'Assistance with EDP Waiver',
  'Provided General Information',
  'Wellness/Fitness Activities',
  'Wellness Support',
  'Other',
] as const;
