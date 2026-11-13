export interface PersonnelAccount {
  id: string;
  name: string;
  username: string;
  password?: string;
  personnel_type: string;
  contact: string;
  allowed_subtabs: string[];
  is_admin: boolean;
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
        shortLabel: 'Overview & Alerts',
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
        id: 'tech-travels',
        name: 'Schedule of Travels',
        shortLabel: 'Travel Schedules',
        description: 'Field engineer itineraries and destination dispatch plans.',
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
    description: 'Cash flows, revenue summaries, and collection efficiency.',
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
        id: 'fin-efficiency',
        name: 'Collection Efficiency',
        shortLabel: 'Collection Efficiency',
        description: '12-month billing vs collection analytics and targets.',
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
    ],
  },
  {
    key: 'requests',
    name: 'Requests & Approvals',
    description: 'Travel allowances and mobile prepaid load refund liquidations.',
    badge: 'Requests',
    subtabs: [
      {
        id: 'req-travel-allowance',
        name: 'Travel Allowances',
        shortLabel: 'Travel Allowances',
        description: 'Field trip allowance disbursements and approvals.',
        moduleKey: 'requests',
      },
      {
        id: 'req-load-refunds',
        name: 'Load Refund Liquidations',
        shortLabel: 'Load Refunds',
        description: 'Communication prepaid load reimbursements.',
        moduleKey: 'requests',
      },
    ],
  },
  {
    key: 'general',
    name: 'General Projects & Rollouts',
    description: 'Solar microgrids, battery installations, and mini-grid projects.',
    badge: 'Projects',
    subtabs: [
      {
        id: 'gen-projects',
        name: 'Active Project List',
        shortLabel: 'All Projects',
        description: 'Master list of solar infrastructure installations and batches.',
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
    ],
  },
];

export const ALL_SUBTAB_IDS = SYSTEM_MODULES.flatMap((m) => m.subtabs.map((s) => s.id));
