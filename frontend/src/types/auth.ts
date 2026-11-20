export interface PersonnelAccount {
  id: string;
  name: string;
  username: string;
  password?: string;
  has_password?: boolean;
  personnel_type: string;
  contact: string;
  allowed_subtabs: string[];
  is_admin: boolean;
  is_secretary?: boolean;
  is_active: boolean;
  created_at: string;
}

export interface PersonnelType {
  id: string;
  name: string;
  category?: 'Internal' | 'Contractor' | 'Admin' | string;
  is_system_default: boolean;
}

export interface ProjectBatch {
  id: string;
  name: string;
  description?: string;
}

export interface BarangayItem {
  id: string;
  name: string;
  municipality?: string;
}

export interface AuthSession {
  user: PersonnelAccount;
  token: string;
}

export interface SubTabInfo {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  moduleKey: string;
}

export interface ModuleInfo {
  key: string;
  name: string;
  description: string;
  badge: string;
  subtabs: SubTabInfo[];
}

export const SYSTEM_MODULES: ModuleInfo[] = [
  {
    key: 'overview',
    name: 'Executive Dashboard',
    description: 'Executive KPIs, collection trends, energy mix, and cooperative summary.',
    badge: 'Executive',
    subtabs: [
      {
        id: 'overview',
        name: 'Executive Overview',
        shortLabel: 'Overview',
        description: 'High-level operational and financial KPIs.',
        moduleKey: 'overview',
      },
    ],
  },
  {
    key: 'technical',
    name: 'Technical Operations',
    description: 'Incident service memos, travel itineraries, barangay inspections, and dormancy tagging.',
    badge: 'Technical',
    subtabs: [
      {
        id: 'tech-alerts',
        name: 'Overview & Alerts',
        shortLabel: 'Alerts',
        description: 'Interactive counter cards and high-priority field advisories.',
        moduleKey: 'technical',
      },
      {
        id: 'tech-my-memos',
        name: 'My Service Memos',
        shortLabel: 'My Memos',
        description: 'Personalized portal for field personnel to view assigned tickets and record attendance findings.',
        moduleKey: 'technical',
      },
      {
        id: 'tech-memos',
        name: 'Service Memos',
        shortLabel: 'Service Memos',
        description: 'Master directory of all cooperative and contractor service incidents (Create is restricted to Administrators).',
        moduleKey: 'technical',
      },
      {
        id: 'tech-movements',
        name: 'Unit Movement and Deployment',
        shortLabel: 'Movements',
        description: 'Track solar unit installations, pull-outs, replacements, transfers, relocations, and repairs.',
        moduleKey: 'technical',
      },
      {
        id: 'tech-travels',
        name: 'Field Travel Scheduling',
        shortLabel: 'Field Travels',
        description: 'Field travel schedules, multi-barangay daily itineraries, and Gantt timeline.',
        moduleKey: 'technical',
      },
      {
        id: 'tech-barangay',
        name: 'Barangay Visit Monitoring',
        shortLabel: 'Barangay Visits',
        description: 'Per-barangay inspection logs and solar unit condition metrics.',
        moduleKey: 'technical',
      },
      {
        id: 'tech-tagging',
        name: 'Active / Dormant Tagging',
        shortLabel: 'Dormancy Tagging',
        description: 'Member-Consumer account status tagging and audits.',
        moduleKey: 'technical',
      },
    ],
  },
  {
    key: 'financial',
    name: 'Financial Reports & Revenue',
    description: 'Financial statements, revenue summaries, and daily load collections.',
    badge: 'Financial',
    subtabs: [
      {
        id: 'fin-reports',
        name: 'Financial Reports',
        shortLabel: 'Financial Reports',
        description: 'Detailed billing and revenue audits.',
        moduleKey: 'financial',
      },
      {
        id: 'fin-load-collection',
        name: 'Daily Load Collection',
        shortLabel: 'Daily Load Collection',
        description: 'Daily prepaid load, user card, and loan payment collections per barangay.',
        moduleKey: 'financial',
      },
    ],
  },
  {
    key: 'institutional',
    name: 'Institutional Governance',
    description: 'Steering committee, organizational roster, and official resolutions.',
    badge: 'Institutional',
    subtabs: [
      {
        id: 'inst-committee',
        name: 'Steering Committee',
        shortLabel: 'Steering Committee',
        description: 'Leadership board and committee members directory.',
        moduleKey: 'institutional',
      },
      {
        id: 'inst-org',
        name: 'Organizational Chart',
        shortLabel: 'Org Chart',
        description: 'SBU structural team hierarchy and coordinators.',
        moduleKey: 'institutional',
      },
      {
        id: 'inst-highlights',
        name: 'Highlights & Milestones',
        shortLabel: 'Highlights',
        description: 'Key institutional milestones and executive highlights archive.',
        moduleKey: 'institutional',
      },
      {
        id: 'inst-minutes',
        name: 'Minutes of the Meeting',
        shortLabel: 'Meeting Minutes',
        description: 'Official committee meeting minutes and proceedings.',
        moduleKey: 'institutional',
      },
      {
        id: 'inst-policies',
        name: 'Operating Policies & Manuals',
        shortLabel: 'Policies & Manuals',
        description: 'SOPs, SHS guidelines, and warranty protocols.',
        moduleKey: 'institutional',
      },
      {
        id: 'inst-resolutions',
        name: 'Board Resolutions',
        shortLabel: 'Board Resolutions',
        description: 'Enacted governance policies and official committee minutes.',
        moduleKey: 'institutional',
      },
      {
        id: 'inst-nea',
        name: 'NEA Approvals',
        shortLabel: 'NEA Approvals',
        description: 'NEA regulatory approvals, compliance filings, and subsidies.',
        moduleKey: 'institutional',
      },
    ],
  },
  {
    key: 'requests',
    name: 'Requests & Approvals',
    description: 'Travel allowance disbursements and approvals.',
    badge: 'Requests',
    subtabs: [
      {
        id: 'req-travel-allowance',
        name: 'Travel Allowances',
        shortLabel: 'Travel Allowances',
        description: 'Field trip allowance disbursements and approvals.',
        moduleKey: 'requests',
      },
    ],
  },
  {
    key: 'general',
    name: 'General Operations',
    description: 'Shared SBU event calendar and Secretary-managed personnel task assignments.',
    badge: 'General',
    subtabs: [
      {
        id: 'general-calendar',
        name: 'Calendar',
        shortLabel: 'Calendar',
        description: 'Shared SBU event calendar and Secretary-managed personnel task assignments.',
        moduleKey: 'general',
      },
      {
        id: 'general-my-tasks',
        name: 'My Assigned Tasks',
        shortLabel: 'My Tasks',
        description: 'Personal action items and deliverables assigned to you by the SBU Secretary.',
        moduleKey: 'general',
      },
    ],
  },
  {
    key: 'admin',
    name: 'Administration & RBAC',
    description: 'Personnel accounts directory and operational category management.',
    badge: 'Admin',
    subtabs: [
      {
        id: 'admin-accounts',
        name: 'Accounts',
        shortLabel: 'Accounts',
        description: 'Manage employee accounts, credentials, and access control.',
        moduleKey: 'admin',
      },
      {
        id: 'admin-categories',
        name: 'Personnel Category',
        shortLabel: 'Personnel Category',
        description: 'Configure operational job titles and personnel roles.',
        moduleKey: 'admin',
      },
      {
        id: 'admin-batches-barangays',
        name: 'Project Batch and Barangay',
        shortLabel: 'Batches & Barangays',
        description: 'Configure electrification project batches and covered barangays / load center sites.',
        moduleKey: 'admin',
      },
      {
        id: 'admin-allowance-rates',
        name: 'Travel Allowance Rates',
        shortLabel: 'Allowance Rates',
        description: 'Configure base daily travel allowance rates, overnight multipliers, and location tiers.',
        moduleKey: 'admin',
      },
    ],
  },
];

export const ALL_SUBTAB_IDS = SYSTEM_MODULES.flatMap((m) => m.subtabs.map((s) => s.id));

export const ACTION_PERMISSION_FLAGS = [
  'tech-movements-edit',
  'tech-barangay-edit',
  'tech-tagging-edit',
  'fin-load-collection-edit',
  'req-travel-allowance-approve',
  'general-calendar-edit',
  'general-calendar-secretary',
] as const;

export function canEditCalendar(user?: PersonnelAccount | null): boolean {
  if (!user) return false;
  if (user.is_admin) return true;
  return (
    Array.isArray(user.allowed_subtabs) &&
    (user.allowed_subtabs.includes('general-calendar-edit') ||
      user.allowed_subtabs.includes('general-deliverables-edit'))
  );
}

export function isCalendarSecretary(user?: PersonnelAccount | null): boolean {
  if (!user) return false;
  if (user.is_admin || user.is_secretary) return true;
  return (
    Array.isArray(user.allowed_subtabs) &&
    user.allowed_subtabs.includes('general-calendar-secretary')
  );
}

const SUBTAB_LABEL_MAP: Record<string, string> = Object.fromEntries(
  SYSTEM_MODULES.flatMap((m) => m.subtabs.map((s) => [s.id, s.shortLabel]))
);

export function getSubtabLabel(subtabId: string): string {
  return SUBTAB_LABEL_MAP[subtabId] || subtabId;
}
