import type {
  DayStatus,
  JournalVisibility,
  PlacementHoursSummary,
  VerificationBucket,
} from '../attendance';

export const REPORT_TYPES = [
  'dtr_csc48',
  'dtr_standard',
  'weekly_accomplishment',
  'monthly_summary',
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

export interface ReportOptions {
  showSchoolInfo: boolean;
  showStudentId: boolean;
  showBreakColumns: boolean;
  showLateUndertime: boolean;
  showAuditFootnotes: boolean;
  includePrivateEntries: boolean;
}

export interface ReportInternMeta {
  fullName: string;
  schoolName: string | null;
  courseProgram: string | null;
  studentIdNumber: string | null;
}

export interface ReportPlacementMeta {
  companyName: string;
  title: string;
  department: string | null;
  supervisorName: string | null;
  supervisorTitle: string | null;
  isOrganizationMode: boolean;
  timezone: string;
  requiredHours: number;
}

export interface ReportJournalEntryInput {
  entryDate: string;
  tasksPerformed: string;
  projectsHandled: string[];
  skillsLearned: string[];
  technologiesUsed: string[];
  problemsEncountered: string;
  solutionsTaken: string;
  dailyReflections: string;
  visibility: JournalVisibility;
}

export interface BuildReportInput {
  reportType: ReportType;
  headerTitle: string;
  rangeStart: string;
  rangeEnd: string;
  intern: ReportInternMeta;
  placementMeta: ReportPlacementMeta;
  summary: PlacementHoursSummary;
  journalEntries: ReportJournalEntryInput[];
  options: ReportOptions;
  customFooterNote?: string;
}

export interface DtrTableRow {
  businessDate: string;
  weekdayShort: string;
  amIn: string;
  amOut: string;
  pmIn: string;
  pmOut: string;
  firstIn: string;
  lastOut: string;
  sessionsDetail: string[];
  sessionCount: number;
  hasOpenSession: boolean;
  contextLabel: string | null;
  breakMinutes: number;
  creditedMinutes: number;
  lateMinutes: number;
  undertimeMinutes: number;
  status: DayStatus;
  verificationBucket: VerificationBucket;
  isAdjusted: boolean;
  notes: string;
}

export interface ReportTotals {
  daysWorked: number;
  totalCreditedMinutes: number;
  totalLateMinutes: number;
  totalUndertimeMinutes: number;
  selfLoggedMinutes: number;
  preOrgSelfLoggedMinutes: number;
  approvedMinutes: number;
  pendingReviewMinutes: number;
  flaggedMinutes: number;
}

export interface ReportModel {
  reportType: ReportType;
  headerTitle: string;
  rangeStart: string;
  rangeEnd: string;
  intern: ReportInternMeta;
  placementMeta: ReportPlacementMeta;
  options: ReportOptions;
  provenanceLabel: string;
  dtrRows: DtrTableRow[];
  journalRows: ReportJournalEntryInput[];
  totals: ReportTotals;
  auditFootnotes: string[];
  customFooterNote: string;
}
