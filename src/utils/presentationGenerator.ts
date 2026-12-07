import { ManagedIssue, IssueMgmtStatus } from '../types/issueMgmt';
import {
  AMAN_BRAND_COLORS,
  PresentationConfig,
  PresentationPeriodPreset,
  PresentationSectionId,
  PresentationSlide,
  PresentationType,
  SlideKpiCard,
} from '../types/presentation';

export const ALL_ISSUE_STATUSES: IssueMgmtStatus[] = [
  'Open',
  'In Progress',
  'Pending',
  'Waiting for External Party',
  'Escalated',
  'Resolved',
  'Closed',
];

export const ALL_PRESENTATION_SECTIONS: {
  id: PresentationSectionId;
  labelEn: string;
  labelAr: string;
}[] = [
  { id: 'cover', labelEn: 'Cover Slide', labelAr: 'شريحة الغلاف (Cover)' },
  { id: 'executive_summary', labelEn: 'Executive Summary', labelAr: 'الملخص التنفيذي' },
  { id: 'global_incidents', labelEn: 'Global Incidents Overview', labelAr: 'نظرة عامة على المشاكل (Global Incidents)' },
  { id: 'service_analysis', labelEn: 'Service / System Analysis', labelAr: 'تحليل الأنظمة والخدمات' },
  { id: 'individual_issues', labelEn: 'Individual Issues Review', labelAr: 'مراجعة المشاكل التفصيلية' },
  { id: 'status_analysis', labelEn: 'Issue Status & Handler Analysis', labelAr: 'تحليل الحالات والمسؤولين (Charts)' },
  { id: 'issue_trends', labelEn: 'Issue Trends Over Time', labelAr: 'اتجاهات وتطور المشاكل زمنياً' },
  { id: 'critical_issues', labelEn: 'Critical & High-Priority Issues', labelAr: 'المشاكل الحرجة والأولوية القصوى' },
  { id: 'escalated_issues', labelEn: 'Escalated Issues', labelAr: 'المشاكل المصعّدة (Escalated)' },
  { id: 'pending_issues', labelEn: 'Pending & External Party Issues', labelAr: 'المشاكل المعلقة وبانتظار أطراف خارجية' },
  { id: 'action_plan', labelEn: 'Action Plan', labelAr: 'خطة العمل والخطوات القادمة (Action Plan)' },
  { id: 'closing', labelEn: 'Closing Slide (Thank You)', labelAr: 'الشريحة الختامية (Thank You)' },
];

export function getSectionsForPresetType(type: PresentationType): PresentationSectionId[] {
  switch (type) {
    case 'executive_summary':
      return [
        'cover',
        'executive_summary',
        'status_analysis',
        'critical_issues',
        'action_plan',
        'closing',
      ];
    case 'detailed_review':
      return [
        'cover',
        'global_incidents',
        'executive_summary',
        'service_analysis',
        'individual_issues',
        'status_analysis',
        'pending_issues',
        'escalated_issues',
        'action_plan',
        'closing',
      ];
    case 'full_analysis':
    case 'custom':
    default:
      return ALL_PRESENTATION_SECTIONS.map((s) => s.id);
  }
}

export function computeDateRangeForPreset(
  preset: PresentationPeriodPreset,
  referenceDate: Date = new Date()
): { startDate: string; endDate: string; label: string } {
  const toYmd = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());

  switch (preset) {
    case 'current_month': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      return {
        startDate: toYmd(start),
        endDate: toYmd(end),
        label: `${monthNames[today.getMonth()]} ${today.getFullYear()}`,
      };
    }
    case 'previous_month': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return {
        startDate: toYmd(start),
        endDate: toYmd(end),
        label: `${monthNames[start.getMonth()]} ${start.getFullYear()}`,
      };
    }
    case 'last_7_days': {
      const start = new Date(today);
      start.setDate(today.getDate() - 6);
      return {
        startDate: toYmd(start),
        endDate: toYmd(today),
        label: `Last 7 Days (${toYmd(start)} to ${toYmd(today)})`,
      };
    }
    case 'last_30_days': {
      const start = new Date(today);
      start.setDate(today.getDate() - 29);
      return {
        startDate: toYmd(start),
        endDate: toYmd(today),
        label: `Last 30 Days (${toYmd(start)} to ${toYmd(today)})`,
      };
    }
    case 'custom':
    default: {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return {
        startDate: toYmd(start),
        endDate: toYmd(today),
        label: `${toYmd(start)} to ${toYmd(today)}`,
      };
    }
  }
}

export function extractNormalizedDateYmd(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  // Match YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = trimmed.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // Match DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return null;
}

export function filterIssuesForPresentation(
  allIssues: ManagedIssue[],
  config: PresentationConfig
): ManagedIssue[] {
  return allIssues.filter((issue) => {
    // Status filter
    if (
      config.selectedStatuses.length > 0 &&
      !config.selectedStatuses.includes(issue.status)
    ) {
      return false;
    }

    // Scope filter: Critical Issues Only highlights Open, Escalated, Waiting for External Party, Pending
    if (config.scopeMode === 'critical_only') {
      const criticalStatuses: IssueMgmtStatus[] = [
        'Open',
        'Escalated',
        'Waiting for External Party',
        'Pending',
      ];
      if (!criticalStatuses.includes(issue.status)) return false;
    }

    // Service filter
    if (
      config.selectedServices.length > 0 &&
      !config.selectedServices.includes(issue.serviceName)
    ) {
      return false;
    }

    // Handler filter
    if (
      config.selectedHandlers.length > 0 &&
      !config.selectedHandlers.includes(issue.lastHandler)
    ) {
      return false;
    }

    // Date range filter against lastTimeUpdate or createdAt
    if (config.startDate || config.endDate) {
      const issueDate =
        extractNormalizedDateYmd(issue.lastTimeUpdate) ||
        extractNormalizedDateYmd(issue.createdAt);
      if (issueDate) {
        if (config.startDate && issueDate < config.startDate) return false;
        if (config.endDate && issueDate > config.endDate) return false;
      }
    }

    return true;
  });
}

function paginateRows<T>(items: T[], maxRowsPerPage: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += maxRowsPerPage) {
    chunks.push(items.slice(i, i + maxRowsPerPage));
  }
  return chunks;
}

function safeClip(text: string | undefined, maxLen: number): string {
  if (!text) return '-';
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '-';
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 3)}...` : cleaned;
}

function deriveDelayNotes(issue: ManagedIssue): string {
  const latestWithNotes = issue.history?.find((h) => h.notes && h.notes.trim().length > 0);
  if (latestWithNotes?.notes) return safeClip(latestWithNotes.notes, 110);
  return safeClip(issue.lastAction, 110);
}

function derivePriorityTier(status: IssueMgmtStatus): string {
  switch (status) {
    case 'Escalated':
      return 'Urgent / Escalated';
    case 'Open':
      return 'High';
    case 'Waiting for External Party':
      return 'High (External Dep.)';
    case 'Pending':
      return 'Medium / Follow-up';
    case 'In Progress':
      return 'Active / Normal';
    default:
      return 'Completed';
  }
}

function buildStatusCounts(issues: ManagedIssue[]) {
  return {
    total: issues.length,
    open: issues.filter((i) => i.status === 'Open').length,
    inProgress: issues.filter((i) => i.status === 'In Progress').length,
    pending: issues.filter((i) => i.status === 'Pending').length,
    waiting: issues.filter((i) => i.status === 'Waiting for External Party').length,
    escalated: issues.filter((i) => i.status === 'Escalated').length,
    resolved: issues.filter((i) => i.status === 'Resolved').length,
    closed: issues.filter((i) => i.status === 'Closed').length,
  };
}

function attachOriginalSnapshot(slide: PresentationSlide): PresentationSlide {
  const clone = { ...slide };
  delete clone.originalSnapshot;
  return {
    ...slide,
    originalSnapshot: JSON.stringify(clone),
  };
}

export function buildPresentationSlides(
  filteredIssues: ManagedIssue[],
  config: PresentationConfig
): PresentationSlide[] {
  const slides: PresentationSlide[] = [];
  const counts = buildStatusCounts(filteredIssues);
  const included = new Set(config.includedSections);
  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  let dividerCounter = 1;
  const nextDividerNum = () => String(dividerCounter++).padStart(2, '0');

  // 1. COVER SLIDE (Matches Page 1 of Operations Review 04-12-2026)
  if (included.has('cover')) {
    slides.push(
      attachOriginalSnapshot({
        id: `slide-cover-${Date.now()}`,
        sectionId: 'cover',
        layout: 'cover',
        title: config.title.trim() || 'Operations Review',
        subtitle: `Reporting Period: ${config.reportingPeriodLabel}   |   Presentation Date: ${todayFormatted}`,
      })
    );
  }

  // 2. EXECUTIVE SUMMARY (Real data KPIs + factual management bullets)
  if (included.has('executive_summary')) {
    const serviceMap = new Map<string, number>();
    filteredIssues.forEach((i) => {
      serviceMap.set(i.serviceName, (serviceMap.get(i.serviceName) || 0) + 1);
    });
    const topServices = Array.from(serviceMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    const activeNeedsAttention = filteredIssues.filter(
      (i) =>
        i.status === 'Escalated' ||
        i.status === 'Open' ||
        i.status === 'Waiting for External Party' ||
        i.status === 'Pending'
    );

    const recentActions = filteredIssues
      .slice()
      .sort((a, b) => (b.lastTimeUpdate || '').localeCompare(a.lastTimeUpdate || ''))
      .slice(0, 3);

    const kpiCards: SlideKpiCard[] = [
      { label: 'Total Issues', value: counts.total, accentColor: AMAN_BRAND_COLORS.navy },
      { label: 'Open', value: counts.open, accentColor: '#DC2626' },
      { label: 'In Progress', value: counts.inProgress, accentColor: AMAN_BRAND_COLORS.blue },
      { label: 'Pending / Ext.', value: counts.pending + counts.waiting, accentColor: '#D97706' },
      { label: 'Escalated', value: counts.escalated, accentColor: AMAN_BRAND_COLORS.rayaOrange },
      { label: 'Resolved / Closed', value: counts.resolved + counts.closed, accentColor: '#059669' },
    ];

    const bullets: string[] = [];
    if (filteredIssues.length === 0) {
      bullets.push(
        `No issues matched the selected criteria for period "${config.reportingPeriodLabel}".`
      );
    } else {
      bullets.push(
        `Scope Summary: ${counts.total} recorded issues in reporting period (${config.reportingPeriodLabel}); ${counts.resolved + counts.closed} Resolved/Closed and ${counts.open + counts.inProgress + counts.pending + counts.waiting + counts.escalated} currently active.`
      );
      if (topServices.length > 0) {
        bullets.push(
          `Most Impacted Services: ${topServices
            .map(([srv, cnt]) => `${srv} (${cnt})`)
            .join(', ')}.`
        );
      }
      if (counts.escalated > 0 || counts.waiting > 0) {
        const escItems = filteredIssues
          .filter((i) => i.status === 'Escalated' || i.status === 'Waiting for External Party')
          .slice(0, 3)
          .map((i) => `${i.serviceName} [${i.status}]`);
        bullets.push(`Escalations & External Dependencies: ${escItems.join(' | ')}.`);
      } else {
        bullets.push('Escalations & External Dependencies: 0 escalated issues recorded in this scope.');
      }
      if (activeNeedsAttention.length > 0) {
        bullets.push(
          `Immediate Follow-up Required: ${activeNeedsAttention.length} open, pending, waiting, or escalated items tracked by assigned handlers.`
        );
      }
      if (recentActions.length > 0) {
        bullets.push(
          `Latest Recorded Action: ${recentActions[0].serviceName} — "${safeClip(
            recentActions[0].lastAction,
            100
          )}" (${recentActions[0].lastHandler}).`
        );
      }
    }

    const summaryTableRows: string[][] = topServices.map(([srv, cnt]) => {
      const srvIssues = filteredIssues.filter((i) => i.serviceName === srv);
      const srvActive = srvIssues.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed').length;
      const srvDone = srvIssues.length - srvActive;
      const handlers = Array.from(new Set(srvIssues.map((i) => i.lastHandler))).slice(0, 2).join(', ');
      return [srv, String(cnt), String(srvActive), String(srvDone), handlers || '-'];
    });

    slides.push(
      attachOriginalSnapshot({
        id: `slide-exec-summary-${Date.now()}`,
        sectionId: 'executive_summary',
        layout: 'executive_summary',
        titlePrefix: 'Executive ',
        title: 'Summary',
        subtitle: `Period: ${config.reportingPeriodLabel}`,
        kpiCards,
        bullets,
        tableHeaders: summaryTableRows.length > 0
          ? ['Top Service / System', 'Total', 'Active', 'Resolved / Closed', 'Assigned Handler(s)']
          : undefined,
        tableRows: summaryTableRows.length > 0 ? summaryTableRows : undefined,
        tableColumnWidths: [34, 12, 12, 18, 24],
      })
    );
  }

  // 3. GLOBAL INCIDENTS (Matches Page 2 divider + Pages 3-5 table layout)
  if (included.has('global_incidents')) {
    slides.push(
      attachOriginalSnapshot({
        id: `slide-div-global-${Date.now()}`,
        sectionId: 'global_incidents',
        layout: 'divider',
        slideNumberLabel: nextDividerNum(),
        title: 'Global Incidents',
        subtitle: `Reporting Period: ${config.reportingPeriodLabel}`,
      })
    );

    const priorityOrdered = [...filteredIssues].sort((a, b) => {
      const rank: Record<IssueMgmtStatus, number> = {
        Escalated: 1,
        Open: 2,
        'Waiting for External Party': 3,
        Pending: 4,
        'In Progress': 5,
        Resolved: 6,
        Closed: 7,
      };
      return (rank[a.status] || 9) - (rank[b.status] || 9);
    });

    const pages = paginateRows(priorityOrdered, config.detailMode === 'executive' ? 6 : 7);
    if (pages.length === 0) {
      slides.push(
        attachOriginalSnapshot({
          id: `slide-global-empty-${Date.now()}`,
          sectionId: 'global_incidents',
          layout: 'table',
          titlePrefix: 'Global ',
          title: 'Incidents Overview',
          tableHeaders: ['Service / System', 'Description', 'Handler', 'Status', 'Last Update'],
          tableRows: [['No matching issues found for the selected filters and reporting period.', '-', '-', '-', '-']],
          tableColumnWidths: [24, 34, 16, 14, 12],
        })
      );
    } else {
      pages.forEach((chunk, idx) => {
        slides.push(
          attachOriginalSnapshot({
            id: `slide-global-tbl-${idx}-${Date.now()}`,
            sectionId: 'global_incidents',
            layout: 'table',
            titlePrefix: 'Global ',
            title: pages.length > 1 ? `Incidents Overview (${idx + 1}/${pages.length})` : 'Incidents Overview',
            tableHeaders: ['Issue / Service', 'Description', 'Owner / Handler', 'Last Action', 'Update Date', 'Status'],
            tableRows: chunk.map((i) => [
              safeClip(i.serviceName, 40),
              safeClip(i.description, 95),
              safeClip(i.lastHandler, 26),
              safeClip(i.lastAction, 85),
              i.lastTimeUpdate || '-',
              i.status,
            ]),
            tableColumnWidths: [16, 26, 13, 22, 12, 11],
          })
        );
      });
    }
  }

  // 4. SERVICE / SYSTEM ANALYSIS (Divider + Service Breakdown Table + Bar Chart)
  if (included.has('service_analysis')) {
    slides.push(
      attachOriginalSnapshot({
        id: `slide-div-service-${Date.now()}`,
        sectionId: 'service_analysis',
        layout: 'divider',
        slideNumberLabel: nextDividerNum(),
        title: 'Service / System Review',
        subtitle: 'Breakdown by System & Operational Impact',
      })
    );

    const grouped = new Map<string, ManagedIssue[]>();
    filteredIssues.forEach((i) => {
      const list = grouped.get(i.serviceName) || [];
      list.push(i);
      grouped.set(i.serviceName, list);
    });

    const serviceRows = Array.from(grouped.entries())
      .sort((a, b) => b[1].length - a[1].length)
      .map(([serviceName, list]) => {
        const active = list.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed').length;
        const resolved = list.length - active;
        const latest = list.slice().sort((a, b) => (b.lastTimeUpdate || '').localeCompare(a.lastTimeUpdate || ''))[0];
        return [
          safeClip(serviceName, 40),
          String(list.length),
          String(active),
          String(resolved),
          safeClip(latest?.lastAction, 75),
          latest?.status || '-',
          safeClip(latest?.nextStep, 65),
        ];
      });

    const serviceChunks = paginateRows(serviceRows, 7);
    if (serviceChunks.length > 0) {
      serviceChunks.forEach((chunk, idx) => {
        slides.push(
          attachOriginalSnapshot({
            id: `slide-service-tbl-${idx}-${Date.now()}`,
            sectionId: 'service_analysis',
            layout: 'table',
            titlePrefix: 'Service / System ',
            title: serviceChunks.length > 1 ? `Analysis (${idx + 1}/${serviceChunks.length})` : 'Analysis',
            tableHeaders: ['Service / System', 'Total', 'Active', 'Closed/Res.', 'Latest Action', 'Latest Status', 'Next Step'],
            tableRows: chunk,
            tableColumnWidths: [20, 8, 8, 10, 23, 12, 19],
          })
        );
      });
    }

    // Service comparison chart (matches horizontal bar chart pages 7, 9, 10, 12)
    const topServicesForChart = Array.from(grouped.entries())
      .sort((a, b) => a[1].length - b[1].length) // ascending for horizontal bar chart so highest is at bottom/top
      .slice(-12);

    if (topServicesForChart.length > 0) {
      slides.push(
        attachOriginalSnapshot({
          id: `slide-service-chart-${Date.now()}`,
          sectionId: 'service_analysis',
          layout: 'chart',
          titlePrefix: 'Issues by ',
          title: 'Service / System',
          chart: {
            chartType: 'bar',
            chartTitle: 'Issues Count by Service / System',
            categories: topServicesForChart.map(([name]) => safeClip(name, 34)),
            series: [
              {
                name: 'Issues Count',
                color: AMAN_BRAND_COLORS.chartBlue,
                values: topServicesForChart.map(([, list]) => list.length),
              },
            ],
          },
        })
      );
    }
  }

  // 5. INDIVIDUAL ISSUES REVIEW (Divider + Detailed Table, omitted if executive mode already capped or kept concise)
  if (included.has('individual_issues') && config.detailMode !== 'executive') {
    slides.push(
      attachOriginalSnapshot({
        id: `slide-div-indiv-${Date.now()}`,
        sectionId: 'individual_issues',
        layout: 'divider',
        slideNumberLabel: nextDividerNum(),
        title: 'Individual Issues Review',
        subtitle: 'Detailed Operational Tracking & Next Steps',
      })
    );

    const detailChunks = paginateRows(filteredIssues, 6);
    detailChunks.forEach((chunk, idx) => {
      slides.push(
        attachOriginalSnapshot({
          id: `slide-indiv-tbl-${idx}-${Date.now()}`,
          sectionId: 'individual_issues',
          layout: 'table',
          titlePrefix: 'Individual ',
          title: detailChunks.length > 1 ? `Issues Review (${idx + 1}/${detailChunks.length})` : 'Issues Review',
          tableHeaders: [
            'Service / System',
            'Issue Description',
            'Last Action',
            'Last Update',
            'Handler',
            'Status',
            'Next Step',
          ],
          tableRows: chunk.map((i) => [
            safeClip(i.serviceName, 36),
            safeClip(i.description, 85),
            safeClip(i.lastAction, 75),
            i.lastTimeUpdate || '-',
            safeClip(i.lastHandler, 22),
            i.status,
            safeClip(i.nextStep, 70),
          ]),
          tableColumnWidths: [14, 21, 18, 11, 10, 10, 16],
        })
      );
    });
  }

  // 6. STATUS ANALYSIS & CHARTS (Matches Page 13 Divider + Page 14 / Page 7 Charts)
  if (included.has('status_analysis')) {
    slides.push(
      attachOriginalSnapshot({
        id: `slide-div-stats-${Date.now()}`,
        sectionId: 'status_analysis',
        layout: 'divider',
        slideNumberLabel: nextDividerNum(),
        title: 'Total Incident Count',
        subtitle: 'Status Distribution & Workload Statistics',
      })
    );

    const statusCounts = ALL_ISSUE_STATUSES.map((st) => ({
      status: st,
      count: filteredIssues.filter((i) => i.status === st).length,
    })).filter((item) => item.count > 0);

    const activeTotal = filteredIssues.filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Closed'
    ).length;
    const resolvedTotal = filteredIssues.filter(
      (i) => i.status === 'Resolved' || i.status === 'Closed'
    ).length;

    slides.push(
      attachOriginalSnapshot({
        id: `slide-status-chart-${Date.now()}`,
        sectionId: 'status_analysis',
        layout: 'chart',
        titlePrefix: 'Total Incident ',
        title: 'Count & Status Breakdown',
        secondaryChart: {
          chartType: 'column',
          chartTitle: 'Open / Active vs Resolved / Closed',
          categories: ['Active / Unresolved', 'Resolved / Closed', 'Total Issues'],
          series: [
            {
              name: 'Count',
              color: AMAN_BRAND_COLORS.chartBlue,
              values: [activeTotal, resolvedTotal, filteredIssues.length],
            },
          ],
        },
        chart: {
          chartType: 'bar',
          chartTitle: 'Issues Distribution by Status',
          categories:
            statusCounts.length > 0
              ? statusCounts.map((s) => s.status)
              : ['No Issues'],
          series: [
            {
              name: 'Issues',
              color: AMAN_BRAND_COLORS.chartBlue,
              values:
                statusCounts.length > 0
                  ? statusCounts.map((s) => s.count)
                  : [0],
            },
          ],
        },
      })
    );

    // Handler workload chart
    const handlerMap = new Map<string, number>();
    filteredIssues.forEach((i) => {
      const h = i.lastHandler || 'Unassigned';
      handlerMap.set(h, (handlerMap.get(h) || 0) + 1);
    });
    const handlerEntries = Array.from(handlerMap.entries())
      .sort((a, b) => a[1] - b[1])
      .slice(-12);

    if (handlerEntries.length > 0) {
      slides.push(
        attachOriginalSnapshot({
          id: `slide-handler-chart-${Date.now()}`,
          sectionId: 'status_analysis',
          layout: 'chart',
          titlePrefix: 'Workload by ',
          title: 'Assigned Handler',
          chart: {
            chartType: 'bar',
            chartTitle: 'Issues Count by Assigned Handler',
            categories: handlerEntries.map(([name]) => safeClip(name, 28)),
            series: [
              {
                name: 'Assigned Issues',
                color: AMAN_BRAND_COLORS.chartBlue,
                values: handlerEntries.map(([, c]) => c),
              },
            ],
          },
        })
      );
    }
  }

  // 7. ISSUE TRENDS OVER TIME
  if (included.has('issue_trends')) {
    const dateCounts = new Map<string, { opened: number; resolved: number }>();
    filteredIssues.forEach((i) => {
      const d =
        extractNormalizedDateYmd(i.lastTimeUpdate) ||
        extractNormalizedDateYmd(i.createdAt) ||
        'Unknown Date';
      const cur = dateCounts.get(d) || { opened: 0, resolved: 0 };
      if (i.status === 'Resolved' || i.status === 'Closed') {
        cur.resolved += 1;
      } else {
        cur.opened += 1;
      }
      dateCounts.set(d, cur);
    });

    const sortedDates = Array.from(dateCounts.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    );

    if (sortedDates.length > 0) {
      slides.push(
        attachOriginalSnapshot({
          id: `slide-trends-chart-${Date.now()}`,
          sectionId: 'issue_trends',
          layout: 'chart',
          titlePrefix: 'Issue ',
          title: 'Trends Over Reporting Period',
          chart: {
            chartType: 'column',
            chartTitle: 'Issue Activity Timeline (Active vs Resolved / Closed)',
            categories: sortedDates.map(([d]) => d),
            series: [
              {
                name: 'Active / Open',
                color: AMAN_BRAND_COLORS.chartBlue,
                values: sortedDates.map(([, v]) => v.opened),
              },
              {
                name: 'Resolved / Closed',
                color: AMAN_BRAND_COLORS.navy,
                values: sortedDates.map(([, v]) => v.resolved),
              },
            ],
          },
        })
      );
    }
  }

  // 8. CRITICAL ISSUES (Open, Escalated, Waiting)
  if (included.has('critical_issues')) {
    const critical = filteredIssues.filter(
      (i) => i.status === 'Open' || i.status === 'Escalated' || i.status === 'Waiting for External Party'
    );
    if (critical.length > 0) {
      const chunks = paginateRows(critical, 6);
      chunks.forEach((chunk, idx) => {
        slides.push(
          attachOriginalSnapshot({
            id: `slide-critical-${idx}-${Date.now()}`,
            sectionId: 'critical_issues',
            layout: 'table',
            titlePrefix: 'Critical & ',
            title: chunks.length > 1 ? `High-Priority Issues (${idx + 1}/${chunks.length})` : 'High-Priority Issues',
            tableHeaders: ['ID', 'Service / System', 'Description', 'Last Action', 'Handler', 'Status', 'Next Step'],
            tableRows: chunk.map((i) => [
              i.id,
              safeClip(i.serviceName, 34),
              safeClip(i.description, 80),
              safeClip(i.lastAction, 70),
              safeClip(i.lastHandler, 22),
              i.status,
              safeClip(i.nextStep, 65),
            ]),
            tableColumnWidths: [9, 16, 22, 18, 11, 11, 13],
          })
        );
      });
    }
  }

  // 9. ESCALATED ISSUES
  if (included.has('escalated_issues')) {
    const escalated = filteredIssues.filter((i) => i.status === 'Escalated');
    if (escalated.length > 0) {
      const chunks = paginateRows(escalated, 6);
      chunks.forEach((chunk, idx) => {
        slides.push(
          attachOriginalSnapshot({
            id: `slide-escalated-${idx}-${Date.now()}`,
            sectionId: 'escalated_issues',
            layout: 'table',
            titlePrefix: 'Escalated ',
            title: chunks.length > 1 ? `Issues (${idx + 1}/${chunks.length})` : 'Issues Requiring Intervention',
            tableHeaders: ['ID', 'Service / System', 'Description', 'Recorded Notes / Context', 'Handler', 'Next Action'],
            tableRows: chunk.map((i) => [
              i.id,
              safeClip(i.serviceName, 34),
              safeClip(i.description, 85),
              deriveDelayNotes(i),
              safeClip(i.lastHandler, 24),
              safeClip(i.nextStep, 75),
            ]),
            tableColumnWidths: [9, 17, 23, 22, 12, 17],
          })
        );
      });
    }
  }

  // 10. PENDING & WAITING EXTERNAL PARTY ISSUES
  if (included.has('pending_issues')) {
    const pending = filteredIssues.filter(
      (i) => i.status === 'Pending' || i.status === 'Waiting for External Party'
    );
    if (pending.length > 0) {
      const chunks = paginateRows(pending, 6);
      chunks.forEach((chunk, idx) => {
        slides.push(
          attachOriginalSnapshot({
            id: `slide-pending-${idx}-${Date.now()}`,
            sectionId: 'pending_issues',
            layout: 'table',
            titlePrefix: 'Pending & ',
            title: chunks.length > 1 ? `External Dependencies (${idx + 1}/${chunks.length})` : 'External Dependencies',
            tableHeaders: ['Service / System', 'Description', 'Status', 'Delay / Notes', 'Handler', 'Next Action'],
            tableRows: chunk.map((i) => [
              safeClip(i.serviceName, 34),
              safeClip(i.description, 80),
              i.status,
              deriveDelayNotes(i),
              safeClip(i.lastHandler, 22),
              safeClip(i.nextStep, 75),
            ]),
            tableColumnWidths: [17, 22, 13, 20, 11, 17],
          })
        );
      });
    }
  }

  // 11. ACTION PLAN (Divider + Action Plan Table)
  if (included.has('action_plan')) {
    slides.push(
      attachOriginalSnapshot({
        id: `slide-div-action-${Date.now()}`,
        sectionId: 'action_plan',
        layout: 'divider',
        slideNumberLabel: nextDividerNum(),
        title: 'Action Plan',
        subtitle: 'Upcoming Operational Steps & Ownership',
      })
    );

    const activeForPlan = filteredIssues.filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Closed'
    );
    const planItems = activeForPlan.length > 0 ? activeForPlan : filteredIssues.slice(0, 6);
    const planChunks = paginateRows(planItems, 7);

    planChunks.forEach((chunk, idx) => {
      slides.push(
        attachOriginalSnapshot({
          id: `slide-action-tbl-${idx}-${Date.now()}`,
          sectionId: 'action_plan',
          layout: 'table',
          titlePrefix: 'Action ',
          title: planChunks.length > 1 ? `Plan (${idx + 1}/${planChunks.length})` : 'Plan & Responsibilities',
          tableHeaders: ['Service / System', 'Required Action / Next Step', 'Owner / Handler', 'Priority', 'Current Status'],
          tableRows: chunk.map((i) => [
            safeClip(i.serviceName, 36),
            safeClip(i.nextStep || i.lastAction, 95),
            safeClip(i.lastHandler, 26),
            derivePriorityTier(i.status),
            i.status,
          ]),
          tableColumnWidths: [22, 36, 16, 14, 12],
        })
      );
    });
  }

  // 12. CLOSING SLIDE (Exact Page 16 replica)
  if (included.has('closing')) {
    slides.push(
      attachOriginalSnapshot({
        id: `slide-closing-${Date.now()}`,
        sectionId: 'closing',
        layout: 'closing',
        slideNumberLabel: String(slides.length + 1).padStart(2, '0'),
        title: 'THANK\nYOU',
        subtitle: `${config.title || 'Operations Review'} — ${config.reportingPeriodLabel}`,
        footerContact: {
          subsidiaryLabel: 'AMAN | Subsidiary',
          phone: '+20 33 070 470',
          website: 'www.aman.eg',
          email: 'info@aman.eg',
          officeTitle: 'Cairo Office',
          officeAddressLine1: 'Head Office | AMAN Holding HQ – Plot 688, Block 20,',
          officeAddressLine2: "Hawd Swaris,EL Qamar El Sena'i – Degla – Maadi – Cairo",
        },
      })
    );
  }

  return slides;
}

export function regenerateSingleSlide(
  slideToRegen: PresentationSlide,
  snapshotIssues: ManagedIssue[],
  config: PresentationConfig
): PresentationSlide {
  const rebuilt = buildPresentationSlides(snapshotIssues, {
    ...config,
    includedSections: [slideToRegen.sectionId],
  });
  const matching =
    rebuilt.find((s) => s.layout === slideToRegen.layout && s.sectionId === slideToRegen.sectionId) ||
    rebuilt[0];
  if (!matching) return slideToRegen;
  return {
    ...matching,
    id: slideToRegen.id,
  };
}
