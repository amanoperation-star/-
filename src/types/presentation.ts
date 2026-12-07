import { IssueMgmtStatus, ManagedIssue } from './issueMgmt';

export type PresentationPeriodPreset =
  | 'current_month'
  | 'previous_month'
  | 'last_7_days'
  | 'last_30_days'
  | 'custom';

export type PresentationType =
  | 'executive_summary'
  | 'detailed_review'
  | 'full_analysis'
  | 'custom';

export type PresentationSectionId =
  | 'cover'
  | 'executive_summary'
  | 'global_incidents'
  | 'service_analysis'
  | 'individual_issues'
  | 'status_analysis'
  | 'issue_trends'
  | 'critical_issues'
  | 'escalated_issues'
  | 'pending_issues'
  | 'action_plan'
  | 'closing';

export interface PresentationConfig {
  title: string;
  periodPreset: PresentationPeriodPreset;
  reportingPeriodLabel: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  presentationType: PresentationType;
  selectedStatuses: IssueMgmtStatus[];
  selectedServices: string[];
  selectedHandlers: string[];
  scopeMode: 'all' | 'critical_only';
  detailMode: 'detailed' | 'executive';
  includedSections: PresentationSectionId[];
}

export type SlideLayoutKind =
  | 'cover'
  | 'divider'
  | 'executive_summary'
  | 'table'
  | 'chart'
  | 'closing';

export interface SlideChartSeries {
  name: string;
  color: string;
  values: number[];
}

export interface SlideChartData {
  chartType: 'column' | 'bar';
  chartTitle: string;
  categories: string[];
  series: SlideChartSeries[];
}

export interface SlideKpiCard {
  label: string;
  value: number;
  accentColor: string;
}

export interface PresentationSlide {
  id: string;
  sectionId: PresentationSectionId;
  layout: SlideLayoutKind;
  slideNumberLabel?: string;
  titlePrefix?: string; // Regular weight prefix on white slides (e.g. "E-Payment ")
  title: string; // Bold primary title
  subtitle?: string;
  bullets?: string[];
  kpiCards?: SlideKpiCard[];
  tableHeaders?: string[];
  tableRows?: string[][];
  tableColumnWidths?: number[]; // Percentage widths summing to 100
  chart?: SlideChartData;
  secondaryChart?: SlideChartData;
  footerContact?: {
    subsidiaryLabel: string;
    phone: string;
    website: string;
    email: string;
    officeTitle: string;
    officeAddressLine1: string;
    officeAddressLine2: string;
  };
  hidden?: boolean;
  originalSnapshot?: string; // JSON snapshot for "Restore Original Slide"
}

export interface SavedPresentationRecord {
  id: string;
  title: string;
  reportingPeriod: string;
  createdAt: string;
  createdBy: string;
  presentationType: PresentationType;
  config: PresentationConfig;
  slides: PresentationSlide[];
  issuesSnapshot: ManagedIssue[];
  matchedIssueCount: number;
}

export const AMAN_BRAND_COLORS = {
  navy: '#062A46',
  turquoise: '#00AEC7',
  blue: '#0563C1',
  chartBlue: '#2F75F2',
  tableHeaderNavy: '#1C3D86',
  tableRowIce: '#DCE4F7',
  tableRowAltIce: '#EAF0FA',
  rayaOrange: '#E25822',
  white: '#FFFFFF',
  slateText: '#595959',
  darkText: '#111827',
  gridLine: '#D9D9D9',
} as const;
