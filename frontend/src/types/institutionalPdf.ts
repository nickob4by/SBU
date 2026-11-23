import type { SubTab } from '../components/Sidebar';

export type InstitutionalPdfCategory =
  | 'highlights'
  | 'minutes'
  | 'policies'
  | 'resolutions'
  | 'nea';

export interface InstitutionalPdfDocument {
  id: string;
  category: InstitutionalPdfCategory | string;
  title: string;
  reference_no: string;
  date_issued: string; // YYYY-MM-DD
  original_filename: string;
  stored_filename: string;
  file_size_bytes: number;
  content_type: string;
  uploaded_by_name: string;
  uploaded_by_username: string;
  uploaded_at: string; // RFC3339 timestamp
}

export interface InstitutionalCategoryMeta {
  category: InstitutionalPdfCategory;
  subTab: SubTab;
  title: string;
  subtitle: string;
  badgeLabel: string;
  refPlaceholder: string;
  emptyStateTitle: string;
  emptyStateHint: string;
}

export const INSTITUTIONAL_PDF_CATEGORIES: Record<
  InstitutionalPdfCategory,
  InstitutionalCategoryMeta
> = {
  highlights: {
    category: 'highlights',
    subTab: 'inst-highlights',
    title: 'Highlights & Milestones Archive',
    subtitle:
      'Archived PDF reports covering SBU electrification milestones, community energization briefs, and executive highlights.',
    badgeLabel: 'Milestone PDF',
    refPlaceholder: 'e.g. HL-2026-04',
    emptyStateTitle: 'No Highlights & Milestones PDFs archived yet',
    emptyStateHint:
      'Upload milestone briefs or accomplishment PDFs using the dropzone or "+ Upload PDF" button above.',
  },
  minutes: {
    category: 'minutes',
    subTab: 'inst-minutes',
    title: 'Minutes of the Meeting (MOM Archive)',
    subtitle:
      'Signed steering committee meeting minutes, attendance records, and formal SBU action-item logs in PDF format.',
    badgeLabel: 'MOM PDF',
    refPlaceholder: 'e.g. MOM-SBU-2026-Q4',
    emptyStateTitle: 'No Meeting Minutes PDFs archived yet',
    emptyStateHint:
      'Upload signed committee minutes using the dropzone or "+ Upload PDF" button above.',
  },
  policies: {
    category: 'policies',
    subTab: 'inst-policies',
    title: 'Operating Policies & Manuals Repository',
    subtitle:
      'Standard Operating Procedures (SOPs), Solar Home System maintenance manuals, warranty guidelines, and safety protocols.',
    badgeLabel: 'Policy / Manual PDF',
    refPlaceholder: 'e.g. SOP-SBU-TECH-01',
    emptyStateTitle: 'No Policies or Manuals archived yet',
    emptyStateHint:
      'Upload official SBU manuals or SOP PDFs using the dropzone or "+ Upload PDF" button above.',
  },
  resolutions: {
    category: 'resolutions',
    subTab: 'inst-resolutions',
    title: 'DASURECO Board Resolutions Archive',
    subtitle:
      'Official DASURECO Board of Directors resolutions authorizing Solar Business Unit governance, tariffs, and operations.',
    badgeLabel: 'Board Resolution PDF',
    refPlaceholder: 'e.g. BOD-RES-2026-045',
    emptyStateTitle: 'No Board Resolutions archived yet',
    emptyStateHint:
      'Upload enacted Board Resolution PDFs using the dropzone or "+ Upload PDF" button above.',
  },
  nea: {
    category: 'nea',
    subTab: 'inst-nea',
    title: 'NEA Approvals & Regulatory Filings',
    subtitle:
      'National Electrification Administration (NEA) subsidy approvals, regulatory clearances, and compliance endorsements.',
    badgeLabel: 'NEA Approval PDF',
    refPlaceholder: 'e.g. NEA-RES-2026-089',
    emptyStateTitle: 'No NEA Approvals archived yet',
    emptyStateHint:
      'Upload NEA approval letters or regulatory compliance PDFs using the dropzone or "+ Upload PDF" button above.',
  },
};

export const SUBTAB_TO_PDF_CATEGORY: Partial<Record<SubTab, InstitutionalPdfCategory>> = {
  'inst-highlights': 'highlights',
  'inst-minutes': 'minutes',
  'inst-policies': 'policies',
  'inst-resolutions': 'resolutions',
  'inst-nea': 'nea',
};

export const INSTITUTIONAL_SUB_ITEMS: { id: SubTab; label: string }[] = [
  { id: 'inst-highlights', label: 'Highlights & Milestones' },
  { id: 'inst-minutes', label: 'Minutes of the Meeting' },
  { id: 'inst-policies', label: 'Policies & Manuals' },
  { id: 'inst-resolutions', label: 'Board Resolutions' },
  { id: 'inst-nea', label: 'NEA Approvals' },
];

export function formatPdfFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function formatUploadedTimestamp(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}
