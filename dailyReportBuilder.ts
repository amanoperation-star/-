import ExcelJS from 'exceljs';

export interface DailyReportRow {
  source: string;
  id: string;
  clientOrService: string;
  description: string;
  priority: string;
  priorityAr: string;
  priorityRank: number;
  status: string;
  statusAr: string;
  slaStatus: string;
  isBreached: boolean;
  isClosed: boolean;
  isClosedToday: boolean;
  isOpenedToday: boolean;
  owner: string;
  team: string;
  createdAtRaw: string;
  createdAtLabel: string;
  dueDateLabel: string;
  closedAtLabel: string;
  notes: string;
  csat?: number;
}

export interface BuiltDailyReport {
  dateIso: string;
  dateLabelAr: string;
  timeLabelAr: string;
  fileName: string;
  subject: string;
  whatsappText: string;
  documentCaption: string;
  htmlBody: string;
  excelBuffer: Buffer;
  excelMimeType: string;
  stats: {
    total: number;
    openRemaining: number;
    openedToday: number;
    closedToday: number;
    closedTotal: number;
    breachedSla: number;
    slaRate: number;
    avgCsat: string;
    supportOpen: number;
    managedOpen: number;
    jiraOpen: number;
    crisisOpen: number;
  };
}

const REPORT_TZ = 'Africa/Cairo';
const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const RLM = '\u200F';

const FONT_NAME = 'Cairo';

const PALETTE = {
  navy: 'FF0F172A',
  navyMid: 'FF1E293B',
  slate: 'FF475569',
  slateLight: 'FF64748B',
  border: 'FFE2E8F0',
  borderStrong: 'FFCBD5E1',
  zebra: 'FFF8FAFC',
  white: 'FFFFFFFF',
  emerald: 'FF059669',
  emeraldBg: 'FFECFDF5',
  emeraldText: 'FF065F46',
  sky: 'FF0284C7',
  skyBg: 'FFF0F9FF',
  skyText: 'FF075985',
  amber: 'FFD97706',
  amberBg: 'FFFFFBEB',
  amberText: 'FF92400E',
  rose: 'FFDC2626',
  roseBg: 'FFFEF2F2',
  roseText: 'FF991B1B',
  indigo: 'FF4F46E5',
  indigoBg: 'FFEEF2FF',
  indigoText: 'FF3730A3',
  softHeader: 'FFE2E8F0',
};

const PRIORITY_RANK: Record<string, number> = {
  critical: 0,
  highest: 0,
  blocker: 0,
  high: 1,
  urgent: 1,
  medium: 2,
  normal: 2,
  low: 3,
  lowest: 3,
};

const PRIORITY_AR: Record<string, string> = {
  critical: 'حرجة',
  highest: 'حرجة',
  blocker: 'حرجة',
  high: 'عالية',
  urgent: 'عاجلة',
  medium: 'متوسطة',
  normal: 'متوسطة',
  low: 'منخفضة',
  lowest: 'منخفضة',
};

const STATUS_AR: Record<string, string> = {
  open: 'مفتوحة',
  new: 'جديدة',
  'in progress': 'قيد العمل',
  in_progress: 'قيد العمل',
  pending: 'معلقة',
  'waiting for customer': 'بانتظار العميل',
  'waiting for external party': 'بانتظار طرف خارجي',
  waiting: 'قيد الانتظار',
  'on hold': 'موقوفة مؤقتاً',
  escalated: 'مُصعّدة',
  resolved: 'تم الحل',
  closed: 'مغلقة',
  done: 'مكتملة',
  cancelled: 'ملغاة',
  canceled: 'ملغاة',
  active: 'نشطة',
};

const CLOSED_STATUS_SET = new Set([
  'resolved',
  'closed',
  'done',
  'cancelled',
  'canceled',
  'completed',
]);

const escapeHtml = (input: unknown): string =>
  String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const parseSafeDate = (raw: unknown): Date | null => {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const s = String(raw).trim();
  if (!s) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)
    ? s.replace(' ', 'T')
    : s;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
};

const toDateKeyInTz = (date: Date, tz = REPORT_TZ): string => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

const formatDateTimeShort = (raw: unknown, tz = REPORT_TZ): string => {
  const d = parseSafeDate(raw);
  if (!d) return raw ? String(raw).trim().slice(0, 24) : '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(d)
      .replace(',', '');
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
};

const truncate = (s: unknown, max = 90): string => {
  const clean = String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '—';
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
};

const mapPriority = (raw: unknown): { label: string; ar: string; rank: number } => {
  const p = String(raw || 'Medium').trim();
  const key = p.toLowerCase();
  return {
    label: p,
    ar: PRIORITY_AR[key] || p,
    rank: PRIORITY_RANK[key] ?? 4,
  };
};

const mapStatus = (raw: unknown): { label: string; ar: string; isClosed: boolean } => {
  const s = String(raw || 'Open').trim();
  const key = s.toLowerCase();
  return {
    label: s,
    ar: STATUS_AR[key] || s,
    isClosed: CLOSED_STATUS_SET.has(key),
  };
};

const findClosedDateFromHistory = (entries: any[]): Date | null => {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (!e) continue;
    const text = `${e.action || ''} ${e.details || ''} ${e.status || ''} ${e.note || ''} ${e.text || ''}`.toLowerCase();
    if (
      text.includes('resolved') ||
      text.includes('closed') ||
      text.includes('done') ||
      text.includes('تم الحل') ||
      text.includes('إغلاق') ||
      text.includes('مغلق') ||
      text.includes('اكتمل')
    ) {
      const candidate = parseSafeDate(e.timestamp || e.date || e.time || e.createdAt);
      if (candidate) return candidate;
    }
  }
  return null;
};

const thinBorder = (color = PALETTE.border): Partial<ExcelJS.Borders> => ({
  top: { style: 'thin', color: { argb: color } },
  bottom: { style: 'thin', color: { argb: color } },
  left: { style: 'thin', color: { argb: color } },
  right: { style: 'thin', color: { argb: color } },
});

const solidFill = (argb: string): ExcelJS.Fill => ({
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb },
});

const stylePriorityCell = (cell: ExcelJS.Cell, rank: number) => {
  cell.alignment = { vertical: 'middle', horizontal: 'center', readingOrder: 'rtl' };
  if (rank === 0) {
    cell.fill = solidFill(PALETTE.roseBg);
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.roseText } };
  } else if (rank === 1) {
    cell.fill = solidFill(PALETTE.amberBg);
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.amberText } };
  } else if (rank === 2) {
    cell.fill = solidFill(PALETTE.skyBg);
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.skyText } };
  } else {
    cell.fill = solidFill(PALETTE.zebra);
    cell.font = { name: FONT_NAME, size: 10, color: { argb: PALETTE.slate } };
  }
};

const styleSlaCell = (cell: ExcelJS.Cell, row: DailyReportRow) => {
  cell.alignment = { vertical: 'middle', horizontal: 'center', readingOrder: 'rtl' };
  if (row.isClosed) {
    cell.fill = solidFill(PALETTE.emeraldBg);
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.emeraldText } };
  } else if (row.isBreached) {
    cell.fill = solidFill(PALETTE.roseBg);
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.roseText } };
  } else if (row.slaStatus.includes('مجمّد')) {
    cell.fill = solidFill(PALETTE.indigoBg);
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.indigoText } };
  } else {
    cell.fill = solidFill(PALETTE.skyBg);
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.skyText } };
  }
};

const addDetailedStyledSheet = (
  wb: ExcelJS.Workbook,
  sheetName: string,
  bannerTitle: string,
  subtitle: string,
  accentColor: string,
  rows: DailyReportRow[],
  emptyNote: string
) => {
  const ws = wb.addWorksheet(sheetName, {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 3, showGridLines: true }],
    properties: { tabColor: { argb: accentColor } },
  });

  const headers = [
    '#',
    'الكود',
    'المصدر',
    'العميل / النظام',
    'التفاصيل / الوصف',
    'الأولوية',
    'الحالة',
    'موقف SLA',
    'المسؤول',
    'الفريق',
    'تاريخ الفتح',
    'موعد الاستحقاق',
    'تاريخ الإغلاق',
    'ملاحظات / الإجراء القادم',
  ];
  const colWidths = [5, 14, 15, 22, 36, 11, 16, 16, 17, 15, 16, 16, 16, 32];
  ws.columns = colWidths.map((width) => ({ width }));

  // Row 1: Hero banner
  ws.mergeCells(1, 1, 1, headers.length);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = bannerTitle;
  titleCell.fill = solidFill(PALETTE.navy);
  titleCell.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: PALETTE.white } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'right', readingOrder: 'rtl', indent: 1 };
  ws.getRow(1).height = 34;

  // Row 2: Subtitle with Day + Date + Time + Count
  ws.mergeCells(2, 1, 2, headers.length);
  const subCell = ws.getCell(2, 1);
  subCell.value = `${subtitle}   •   إجمالي السجلات: ${rows.length}`;
  subCell.fill = solidFill(PALETTE.softHeader);
  subCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyMid } };
  subCell.alignment = { vertical: 'middle', horizontal: 'right', readingOrder: 'rtl', indent: 1 };
  ws.getRow(2).height = 24;

  // Row 3: Table headers
  const headerRow = ws.getRow(3);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.fill = solidFill(PALETTE.navyMid);
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.white } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true, readingOrder: 'rtl' };
    cell.border = thinBorder(PALETTE.navy);
  });
  headerRow.height = 28;

  ws.autoFilter = {
    from: { row: 3, column: 1 },
    to: { row: 3, column: headers.length },
  };

  if (rows.length === 0) {
    ws.mergeCells(4, 1, 4, headers.length);
    const emptyCell = ws.getCell(4, 1);
    emptyCell.value = emptyNote;
    emptyCell.fill = solidFill(PALETTE.emeraldBg);
    emptyCell.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: PALETTE.emeraldText } };
    emptyCell.alignment = { vertical: 'middle', horizontal: 'center', readingOrder: 'rtl' };
    emptyCell.border = thinBorder(PALETTE.borderStrong);
    ws.getRow(4).height = 32;
    return;
  }

  rows.forEach((r, idx) => {
    const excelRow = ws.getRow(4 + idx);
    const isZebra = idx % 2 === 1;
    const baseFill = solidFill(isZebra ? PALETTE.zebra : PALETTE.white);

    const values = [
      idx + 1,
      r.id,
      r.source,
      r.clientOrService,
      r.description,
      r.priorityAr,
      r.statusAr,
      r.slaStatus,
      r.owner,
      r.team,
      r.createdAtLabel,
      r.dueDateLabel,
      r.closedAtLabel,
      r.notes || '—',
    ];

    values.forEach((val, colIdx) => {
      const cell = excelRow.getCell(colIdx + 1);
      cell.value = val;
      cell.fill = baseFill;
      cell.border = thinBorder();
      cell.font = { name: FONT_NAME, size: 10, color: { argb: PALETTE.navyMid } };

      if (colIdx === 0 || colIdx === 1) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (colIdx === 1) {
          cell.font = { name: 'Consolas', size: 10, bold: true, color: { argb: PALETTE.navy } };
        }
      } else if (colIdx === 2 || colIdx === 6 || colIdx >= 10 && colIdx <= 12) {
        cell.alignment = { vertical: 'middle', horizontal: 'center', readingOrder: 'rtl' };
        if (colIdx === 6) {
          cell.font = {
            name: FONT_NAME,
            size: 10,
            bold: true,
            color: { argb: r.isClosed ? PALETTE.emeraldText : PALETTE.skyText },
          };
        }
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'right', wrapText: true, readingOrder: 'rtl' };
      }
    });

    stylePriorityCell(excelRow.getCell(6), r.priorityRank);
    styleSlaCell(excelRow.getCell(8), r);
    excelRow.height = 26;
  });
};

export const buildDailyTicketsReport = async (
  state: any,
  options?: { title?: string }
): Promise<BuiltDailyReport> => {
  const now = new Date();
  const todayKey = toDateKeyInTz(now, REPORT_TZ);
  const dateLabelAr = new Intl.DateTimeFormat('ar-EG', {
    timeZone: REPORT_TZ,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(now);
  const timeLabelAr = new Intl.DateTimeFormat('ar-EG', {
    timeZone: REPORT_TZ,
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  const dateTimeLine = `📅 ${dateLabelAr} | ⏰ ${timeLabelAr}`;

  const appNameRaw = String(state?.generalSettings?.appName || 'TOOL').trim();
  const titleRaw = String(options?.title || 'التقرير اليومي للتذاكر').trim();
  const nowMs = now.getTime();

  const reportKind: 'daily' | 'weekly' | 'monthly' =
    titleRaw.includes('الأسبوعي') || titleRaw.includes('اسبوعي')
      ? 'weekly'
      : titleRaw.includes('الشهري') || titleRaw.includes('شهري')
        ? 'monthly'
        : 'daily';

  const reportHeading =
    reportKind === 'weekly'
      ? 'التقرير الأسبوعي للتذاكر'
      : reportKind === 'monthly'
        ? 'التقرير الشهري للتذاكر'
        : 'التقرير اليومي للتذاكر';

  const rows: DailyReportRow[] = [];

  // 1) Support Tickets (state.issues)
  const issues = Array.isArray(state?.issues) ? state.issues : [];
  for (const t of issues) {
    if (!t) continue;
    const p = mapPriority(t.priority);
    const st = mapStatus(t.status);
    const createdD = parseSafeDate(t.createdAt);
    const dueD = parseSafeDate(t.dueDate);
    let closedD = st.isClosed ? parseSafeDate(t.resolvedAt || t.closedAt) : null;
    if (st.isClosed && !closedD) {
      closedD = findClosedDateFromHistory(t.timeline);
    }

    const isBreached = !st.isClosed && !t.slaPaused && Boolean(dueD && dueD.getTime() < nowMs);
    const isOpenedToday = Boolean(createdD && toDateKeyInTz(createdD) === todayKey);
    const isClosedToday = Boolean(st.isClosed && closedD && toDateKeyInTz(closedD) === todayKey);

    let slaStatus = 'داخل المهلة';
    if (st.isClosed) slaStatus = 'مغلقة';
    else if (t.slaPaused) slaStatus = 'مجمّد (SLA)';
    else if (isBreached) slaStatus = 'متأخرة (SLA)';
    else if (!dueD) slaStatus = 'غير محدد';

    rows.push({
      source: 'تذاكر الدعم',
      id: String(t.id || '—'),
      clientOrService: String(t.client || t.type || 'عميل').trim(),
      description: truncate(t.desc || t.type || '—', 140),
      priority: p.label,
      priorityAr: p.ar,
      priorityRank: p.rank,
      status: st.label,
      statusAr: st.ar,
      slaStatus,
      isBreached,
      isClosed: st.isClosed,
      isClosedToday,
      isOpenedToday,
      owner: String(t.owner || 'غير محدد').trim(),
      team: String(t.assigned || '—').trim(),
      createdAtRaw: String(t.createdAt || ''),
      createdAtLabel: formatDateTimeShort(t.createdAt),
      dueDateLabel: formatDateTimeShort(t.dueDate),
      closedAtLabel: closedD ? formatDateTimeShort(closedD) : '—',
      notes: truncate(t.resolutionReason || t.clientNotes || '', 120),
      csat: typeof t.csat === 'number' && t.csat > 0 ? t.csat : undefined,
    });
  }

  // 2) Managed Issues (state.managedIssues)
  const managed = Array.isArray(state?.managedIssues) ? state.managedIssues : [];
  for (const m of managed) {
    if (!m) continue;
    const st = mapStatus(m.status);
    const createdD = parseSafeDate(m.createdAt);
    let closedD = st.isClosed ? parseSafeDate(m.closedAt || m.resolvedAt) : null;
    if (st.isClosed && !closedD) {
      closedD = findClosedDateFromHistory(m.history);
    }
    if (st.isClosed && !closedD) {
      closedD = parseSafeDate(m.lastTimeUpdate);
    }
    const isOpenedToday = Boolean(createdD && toDateKeyInTz(createdD) === todayKey);
    const isClosedToday = Boolean(st.isClosed && closedD && toDateKeyInTz(closedD) === todayKey);

    rows.push({
      source: 'إدارة المشاكل',
      id: String(m.id || '—'),
      clientOrService: String(m.serviceName || 'خدمة').trim(),
      description: truncate(m.description || '—', 140),
      priority: 'High',
      priorityAr: 'عالية',
      priorityRank: 1,
      status: st.label,
      statusAr: st.ar,
      slaStatus: st.isClosed ? 'مغلقة' : 'قيد المتابعة',
      isBreached: false,
      isClosed: st.isClosed,
      isClosedToday,
      isOpenedToday,
      owner: String(m.lastHandler || 'غير محدد').trim(),
      team: 'متابعة المشاكل',
      createdAtRaw: String(m.createdAt || ''),
      createdAtLabel: formatDateTimeShort(m.createdAt),
      dueDateLabel: '—',
      closedAtLabel: closedD ? formatDateTimeShort(closedD) : '—',
      notes: truncate(
        [m.lastAction ? `آخر إجراء: ${m.lastAction}` : '', m.nextStep ? `القادم: ${m.nextStep}` : '']
          .filter(Boolean)
          .join(' | '),
        140
      ),
    });
  }

  // 3) Jira Tickets (state.epaymentJiraTickets)
  const jira = Array.isArray(state?.epaymentJiraTickets) ? state.epaymentJiraTickets : [];
  for (const j of jira) {
    if (!j) continue;
    const p = mapPriority(j.priority);
    const st = mapStatus(j.status);
    const createdRaw = j.createdDate || j.createdAt;
    const createdD = parseSafeDate(createdRaw);
    const dueD = parseSafeDate(j.dueDate);
    const closedD = st.isClosed ? parseSafeDate(j.updatedDate || j.updatedAt) : null;
    const isBreached = !st.isClosed && Boolean(dueD && dueD.getTime() < nowMs);
    const isOpenedToday = Boolean(createdD && toDateKeyInTz(createdD) === todayKey);
    const isClosedToday = Boolean(st.isClosed && closedD && toDateKeyInTz(closedD) === todayKey);

    rows.push({
      source: 'Jira',
      id: String(j.ticketKey || j.id || '—'),
      clientOrService: String(j.merchantOrClient || j.component || j.stream || 'Jira').trim(),
      description: truncate(j.summary || j.description || '—', 140),
      priority: p.label,
      priorityAr: p.ar,
      priorityRank: p.rank,
      status: st.label,
      statusAr: st.ar,
      slaStatus: st.isClosed ? 'مغلقة' : isBreached ? 'متأخرة (SLA)' : 'داخل المهلة',
      isBreached,
      isClosed: st.isClosed,
      isClosedToday,
      isOpenedToday,
      owner: String(j.assignee || 'غير محدد').trim(),
      team: String(j.stream || 'E-Payment').trim(),
      createdAtRaw: String(createdRaw || ''),
      createdAtLabel: formatDateTimeShort(createdRaw),
      dueDateLabel: formatDateTimeShort(j.dueDate),
      closedAtLabel: closedD ? formatDateTimeShort(closedD) : '—',
      notes: truncate(j.rootCauseOrNotes || '', 120),
    });
  }

  // 4) Crisis Incidents (state.crisisIncidents)
  const crisis = Array.isArray(state?.crisisIncidents) ? state.crisisIncidents : [];
  for (const c of crisis) {
    if (!c) continue;
    const st = mapStatus(c.status);
    const createdRaw = c.startTime || c.createdAt;
    const createdD = parseSafeDate(createdRaw);
    const closedD = st.isClosed ? parseSafeDate(c.closureTime || c.updatedAt) : null;
    const isOpenedToday = Boolean(createdD && toDateKeyInTz(createdD) === todayKey);
    const isClosedToday = Boolean(st.isClosed && closedD && toDateKeyInTz(closedD) === todayKey);

    rows.push({
      source: 'أزمات',
      id: String(c.id || '—'),
      clientOrService: String(c.systemAffected || 'نظام').trim(),
      description: truncate(c.description || c.impact || '—', 140),
      priority: 'Critical',
      priorityAr: 'حرجة',
      priorityRank: 0,
      status: st.label,
      statusAr: st.ar,
      slaStatus: st.isClosed ? 'مغلقة' : 'أزمة نشطة',
      isBreached: !st.isClosed,
      isClosed: st.isClosed,
      isClosedToday,
      isOpenedToday,
      owner: String(c.owner || 'غير محدد').trim(),
      team: 'إدارة الأزمات',
      createdAtRaw: String(createdRaw || ''),
      createdAtLabel: formatDateTimeShort(createdRaw),
      dueDateLabel: '—',
      closedAtLabel: closedD ? formatDateTimeShort(closedD) : '—',
      notes: truncate(c.rootCause || c.notes || c.impact || '', 130),
    });
  }

  const sortRemaining = (a: DailyReportRow, b: DailyReportRow) => {
    if (a.isBreached !== b.isBreached) return a.isBreached ? -1 : 1;
    if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
    return b.createdAtRaw.localeCompare(a.createdAtRaw);
  };

  const openRemainingRows = rows.filter((r) => !r.isClosed).sort(sortRemaining);
  const closedTodayRows = rows.filter((r) => r.isClosedToday);
  const openedTodayRows = rows.filter((r) => r.isOpenedToday).sort(sortRemaining);
  const closedTotalRows = rows.filter((r) => r.isClosed);

  const supportOpen = openRemainingRows.filter((r) => r.source === 'تذاكر الدعم').length;
  const managedOpen = openRemainingRows.filter((r) => r.source === 'إدارة المشاكل').length;
  const jiraOpen = openRemainingRows.filter((r) => r.source === 'Jira').length;
  const crisisOpen = openRemainingRows.filter((r) => r.source === 'أزمات').length;

  const breachedSla = openRemainingRows.filter((r) => r.isBreached).length;
  const total = rows.length;
  const slaRate = total > 0 ? Math.round(((total - breachedSla) / total) * 100) : 100;

  const ratedRows = rows.filter((r) => typeof r.csat === 'number' && r.csat > 0);
  const avgCsat =
    ratedRows.length > 0
      ? (ratedRows.reduce((acc, r) => acc + (r.csat || 0), 0) / ratedRows.length).toFixed(1)
      : '—';

  const stats = {
    total,
    openRemaining: openRemainingRows.length,
    openedToday: openedTodayRows.length,
    closedToday: closedTodayRows.length,
    closedTotal: closedTotalRows.length,
    breachedSla,
    slaRate,
    avgCsat,
    supportOpen,
    managedOpen,
    jiraOpen,
    crisisOpen,
  };

  // =========================================================================
  // 1) Clean, Minimal RTL WhatsApp Executive Summary Card
  // =========================================================================
  const waLines: string[] = [
    `${RLM}📊 *${reportHeading} — ${appNameRaw}*`,
    `${RLM}${dateTimeLine}`,
    '',
    `${RLM}📝 إجمالي التذاكر: *${stats.total}*`,
    `${RLM}🆕 المفتوحة اليوم: *${stats.openedToday}*`,
    `${RLM}✅ المغلقة اليوم: *${stats.closedToday}*`,
    `${RLM}⏳ المتبقية المفتوحة: *${stats.openRemaining}*`,
    `${RLM}🔴 المتأخرة عن SLA: *${stats.breachedSla}*`,
    `${RLM}🏆 نسبة الالتزام بـ SLA: *${stats.slaRate}%*`,
    ...(stats.avgCsat !== '—'
      ? [`${RLM}⭐ رضا العملاء (CSAT): *${stats.avgCsat}*`]
      : []),
    '',
    `${RLM}📥 *التقرير الكامل في الشيت المرفق:*`,
  ];

  const whatsappText = waLines.join('\n');
  const documentCaption = `${RLM}📎 ملف التقرير الكامل (${dateLabelAr})`;

  // =========================================================================
  // 2) Executive Styled Multi-Sheet Excel Workbook (ExcelJS)
  // =========================================================================
  const wb = new ExcelJS.Workbook();
  wb.creator = appNameRaw;
  wb.created = now;

  // Sheet 1: Executive Dashboard Summary
  const wsSum = wb.addWorksheet('الملخص التنفيذي', {
    views: [{ rightToLeft: true, showGridLines: false }],
    properties: { tabColor: { argb: PALETTE.navy } },
  });
  wsSum.columns = [
    { width: 4 },
    { width: 22 },
    { width: 22 },
    { width: 3 },
    { width: 22 },
    { width: 22 },
    { width: 3 },
    { width: 22 },
    { width: 22 },
    { width: 4 },
  ];

  // Top Hero Banner
  wsSum.mergeCells('B2:I2');
  const hero = wsSum.getCell('B2');
  hero.value = `📊 ${reportHeading} — ${appNameRaw}`;
  hero.fill = solidFill(PALETTE.navy);
  hero.font = { name: FONT_NAME, size: 17, bold: true, color: { argb: PALETTE.white } };
  hero.alignment = { vertical: 'middle', horizontal: 'right', readingOrder: 'rtl', indent: 1 };
  wsSum.getRow(2).height = 42;

  // Date & Time Bar
  wsSum.mergeCells('B3:I3');
  const dtBar = wsSum.getCell('B3');
  dtBar.value = `${dateTimeLine}   •   توقيت القاهرة`;
  dtBar.fill = solidFill(PALETTE.emerald);
  dtBar.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: PALETTE.white } };
  dtBar.alignment = { vertical: 'middle', horizontal: 'right', readingOrder: 'rtl', indent: 1 };
  wsSum.getRow(3).height = 26;

  wsSum.getRow(4).height = 14;

  // KPI Card Builder
  const drawKpiCard = (
    startCol: number,
    endCol: number,
    topRow: number,
    label: string,
    value: string | number,
    bgColor: string,
    accentHex: string,
    textHex: string
  ) => {
    wsSum.mergeCells(topRow, startCol, topRow, endCol);
    wsSum.mergeCells(topRow + 1, startCol, topRow + 1, endCol);
    const lblCell = wsSum.getCell(topRow, startCol);
    lblCell.value = label;
    lblCell.fill = solidFill(bgColor);
    lblCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: textHex } };
    lblCell.alignment = { vertical: 'middle', horizontal: 'center', readingOrder: 'rtl' };
    lblCell.border = {
      top: { style: 'medium', color: { argb: accentHex } },
      left: { style: 'thin', color: { argb: PALETTE.borderStrong } },
      right: { style: 'thin', color: { argb: PALETTE.borderStrong } },
    };

    const valCell = wsSum.getCell(topRow + 1, startCol);
    valCell.value = value;
    valCell.fill = solidFill(PALETTE.white);
    valCell.font = { name: FONT_NAME, size: 22, bold: true, color: { argb: accentHex } };
    valCell.alignment = { vertical: 'middle', horizontal: 'center' };
    valCell.border = {
      bottom: { style: 'thin', color: { argb: PALETTE.borderStrong } },
      left: { style: 'thin', color: { argb: PALETTE.borderStrong } },
      right: { style: 'thin', color: { argb: PALETTE.borderStrong } },
    };
  };

  wsSum.getRow(5).height = 26;
  wsSum.getRow(6).height = 42;
  drawKpiCard(2, 3, 5, '📝 إجمالي التذاكر', stats.total, PALETTE.zebra, PALETTE.navyMid, PALETTE.slate);
  drawKpiCard(5, 6, 5, '🆕 المفتوحة اليوم', stats.openedToday, PALETTE.skyBg, PALETTE.sky, PALETTE.skyText);
  drawKpiCard(8, 9, 5, '✅ المغلقة اليوم', stats.closedToday, PALETTE.emeraldBg, PALETTE.emerald, PALETTE.emeraldText);

  wsSum.getRow(7).height = 12;
  wsSum.getRow(8).height = 26;
  wsSum.getRow(9).height = 42;
  drawKpiCard(2, 3, 8, '⏳ المتبقية المفتوحة', stats.openRemaining, PALETTE.amberBg, PALETTE.amber, PALETTE.amberText);
  drawKpiCard(
    5,
    6,
    8,
    '🔴 المتأخرة عن SLA',
    stats.breachedSla,
    stats.breachedSla > 0 ? PALETTE.roseBg : PALETTE.emeraldBg,
    stats.breachedSla > 0 ? PALETTE.rose : PALETTE.emerald,
    stats.breachedSla > 0 ? PALETTE.roseText : PALETTE.emeraldText
  );
  drawKpiCard(8, 9, 8, '🏆 نسبة الالتزام بـ SLA', `${stats.slaRate}%`, PALETTE.indigoBg, PALETTE.indigo, PALETTE.indigoText);

  wsSum.getRow(10).height = 18;

  // Two side-by-side Breakdown Tables
  const drawBreakdown = (
    startCol: number,
    endCol: number,
    startRow: number,
    heading: string,
    items: Array<[string, number]>
  ) => {
    wsSum.mergeCells(startRow, startCol, startRow, endCol);
    const hdr = wsSum.getCell(startRow, startCol);
    hdr.value = heading;
    hdr.fill = solidFill(PALETTE.navyMid);
    hdr.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: PALETTE.white } };
    hdr.alignment = { vertical: 'middle', horizontal: 'right', readingOrder: 'rtl', indent: 1 };
    wsSum.getRow(startRow).height = 28;

    items.forEach(([label, count], idx) => {
      const r = startRow + 1 + idx;
      wsSum.getRow(r).height = 24;
      const fill = solidFill(idx % 2 === 1 ? PALETTE.zebra : PALETTE.white);
      const lbl = wsSum.getCell(r, startCol);
      lbl.value = label;
      lbl.fill = fill;
      lbl.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyMid } };
      lbl.alignment = { vertical: 'middle', horizontal: 'right', readingOrder: 'rtl', indent: 1 };
      lbl.border = thinBorder();

      const val = wsSum.getCell(r, endCol);
      val.value = count;
      val.fill = fill;
      val.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: PALETTE.navy } };
      val.alignment = { vertical: 'middle', horizontal: 'center' };
      val.border = thinBorder();
    });
  };

  drawBreakdown(2, 3, 11, 'توزيع المتبقية حسب المصدر', [
    ['تذاكر الدعم الفني', supportOpen],
    ['إدارة ومتابعة المشاكل', managedOpen],
    ['تذاكر Jira (الدفع الإلكتروني)', jiraOpen],
    ['سجل الأزمات النشطة', crisisOpen],
  ]);

  drawBreakdown(5, 6, 11, 'توزيع المتبقية حسب الأولوية', [
    ['حرجة', openRemainingRows.filter((r) => r.priorityRank === 0).length],
    ['عالية', openRemainingRows.filter((r) => r.priorityRank === 1).length],
    ['متوسطة', openRemainingRows.filter((r) => r.priorityRank === 2).length],
    ['منخفضة', openRemainingRows.filter((r) => r.priorityRank >= 3).length],
  ]);

  drawBreakdown(8, 9, 11, 'مؤشرات إضافية', [
    ['إجمالي المغلقة تاريخياً', stats.closedTotal],
    ['متوسط رضا العملاء (CSAT)', Number.isFinite(Number(stats.avgCsat)) ? Number(stats.avgCsat) : 0],
    ['أوراق التقرير التفصيلية', 4],
    ['حالة النظام', stats.breachedSla > 0 ? stats.breachedSla : 0],
  ]);
  // Label clarity on last row of additional indicators
  wsSum.getCell(15, 8).value = 'تذاكر تحتاج تدخل عاجل';

  wsSum.getRow(17).height = 14;
  wsSum.mergeCells('B18:I18');
  const foot = wsSum.getCell('B18');
  foot.value = 'تصفح الأوراق التالية للتفاصيل الكاملة:  المتبقية المفتوحة  •  المغلقة اليوم  •  المفتوحة اليوم  •  كل السجل';
  foot.fill = solidFill(PALETTE.softHeader);
  foot.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.slate } };
  foot.alignment = { vertical: 'middle', horizontal: 'center', readingOrder: 'rtl' };
  wsSum.getRow(18).height = 24;

  // Sheets 2–5: Full Styled Detailed Lists
  addDetailedStyledSheet(
    wb,
    'المتبقية المفتوحة',
    `⏳ التذاكر المتبقية المفتوحة حالياً — ${appNameRaw}`,
    dateTimeLine,
    PALETTE.amber,
    openRemainingRows,
    'ممتاز! لا توجد تذاكر مفتوحة متبقية حالياً.'
  );

  addDetailedStyledSheet(
    wb,
    'المغلقة اليوم',
    `✅ التذاكر المغلقة خلال اليوم — ${appNameRaw}`,
    dateTimeLine,
    PALETTE.emerald,
    closedTodayRows,
    'لا توجد تذاكر مغلقة مسجلة خلال اليوم حتى الآن.'
  );

  addDetailedStyledSheet(
    wb,
    'المفتوحة اليوم',
    `🆕 التذاكر الجديدة المفتوحة اليوم — ${appNameRaw}`,
    dateTimeLine,
    PALETTE.sky,
    openedTodayRows,
    'لا توجد تذاكر جديدة فُتحت اليوم حتى الآن.'
  );

  const allSorted = [...rows].sort((a, b) => {
    if (a.isClosed !== b.isClosed) return a.isClosed ? 1 : -1;
    return sortRemaining(a, b);
  });
  addDetailedStyledSheet(
    wb,
    'كل السجل',
    `📁 السجل الكامل للتذاكر — ${appNameRaw}`,
    dateTimeLine,
    PALETTE.indigo,
    allSorted,
    'لا توجد تذاكر مسجلة في المنظومة حالياً.'
  );

  const rawBuf = await wb.xlsx.writeBuffer();
  const excelBuffer = Buffer.isBuffer(rawBuf) ? rawBuf : Buffer.from(rawBuf as ArrayBuffer);

  // =========================================================================
  // 3) Executive HTML Email Body (Matching Hero Banner & KPI Grid)
  // =========================================================================
  const buildHtmlRows = (list: DailyReportRow[]) =>
    list
      .slice(0, 30)
      .map(
        (r, i) => `
      <tr style="background:${i % 2 === 1 ? '#f8fafc' : '#ffffff'};">
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-size:11px;color:#0f172a;font-weight:bold;">${escapeHtml(r.id)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:11px;color:#475569;">${escapeHtml(r.source)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#0f172a;">${escapeHtml(r.clientOrService)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:11px;color:#475569;">${escapeHtml(r.priorityAr)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:11px;color:#475569;">${escapeHtml(r.owner)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:11px;font-weight:bold;color:${r.isBreached ? '#dc2626' : r.isClosed ? '#059669' : '#0284c7'};">${escapeHtml(r.statusAr)}${r.isBreached ? ' (متأخرة)' : ''}</td>
      </tr>`
      )
      .join('');

  const htmlBody = `
    <div dir="rtl" style="font-family:Segoe UI,Tahoma,Arial,sans-serif;background:#eef2f7;padding:24px;">
      <div style="max-width:740px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #cbd5e1;">
        <div style="background:#0f172a;padding:22px 24px;color:#ffffff;">
          <h2 style="margin:0 0 6px;font-size:19px;font-weight:800;">📊 ${escapeHtml(reportHeading)} — ${escapeHtml(appNameRaw)}</h2>
          <p style="margin:0;font-size:12px;color:#cbd5e1;font-weight:600;">${escapeHtml(dateTimeLine)} • بتوقيت القاهرة</p>
        </div>
        <div style="background:#059669;height:4px;"></div>
        <div style="padding:22px 24px;">
          <table style="width:100%;border-collapse:separate;border-spacing:8px;margin-bottom:18px;">
            <tr>
              <td style="width:33%;background:#f8fafc;border:1px solid #e2e8f0;border-top:3px solid #1e293b;border-radius:10px;padding:12px;text-align:center;">
                <div style="font-size:11px;color:#475569;font-weight:700;">إجمالي التذاكر</div>
                <div style="font-size:22px;color:#0f172a;font-weight:800;margin-top:4px;">${stats.total}</div>
              </td>
              <td style="width:33%;background:#f0f9ff;border:1px solid #bae6fd;border-top:3px solid #0284c7;border-radius:10px;padding:12px;text-align:center;">
                <div style="font-size:11px;color:#075985;font-weight:700;">المفتوحة اليوم</div>
                <div style="font-size:22px;color:#0284c7;font-weight:800;margin-top:4px;">${stats.openedToday}</div>
              </td>
              <td style="width:33%;background:#ecfdf5;border:1px solid #a7f3d0;border-top:3px solid #059669;border-radius:10px;padding:12px;text-align:center;">
                <div style="font-size:11px;color:#065f46;font-weight:700;">المغلقة اليوم</div>
                <div style="font-size:22px;color:#059669;font-weight:800;margin-top:4px;">${stats.closedToday}</div>
              </td>
            </tr>
            <tr>
              <td style="width:33%;background:#fffbeb;border:1px solid #fde68a;border-top:3px solid #d97706;border-radius:10px;padding:12px;text-align:center;">
                <div style="font-size:11px;color:#92400e;font-weight:700;">المتبقية المفتوحة</div>
                <div style="font-size:22px;color:#d97706;font-weight:800;margin-top:4px;">${stats.openRemaining}</div>
              </td>
              <td style="width:33%;background:${stats.breachedSla > 0 ? '#fef2f2' : '#ecfdf5'};border:1px solid ${stats.breachedSla > 0 ? '#fecaca' : '#a7f3d0'};border-top:3px solid ${stats.breachedSla > 0 ? '#dc2626' : '#059669'};border-radius:10px;padding:12px;text-align:center;">
                <div style="font-size:11px;color:${stats.breachedSla > 0 ? '#991b1b' : '#065f46'};font-weight:700;">المتأخرة عن SLA</div>
                <div style="font-size:22px;color:${stats.breachedSla > 0 ? '#dc2626' : '#059669'};font-weight:800;margin-top:4px;">${stats.breachedSla}</div>
              </td>
              <td style="width:33%;background:#eef2ff;border:1px solid #c7d2fe;border-top:3px solid #4f46e5;border-radius:10px;padding:12px;text-align:center;">
                <div style="font-size:11px;color:#3730a3;font-weight:700;">الالتزام بـ SLA</div>
                <div style="font-size:22px;color:#4f46e5;font-weight:800;margin-top:4px;">${stats.slaRate}%</div>
              </td>
            </tr>
          </table>
          <h3 style="margin:12px 0 8px;color:#065f46;font-size:14px;">✅ التذاكر المغلقة اليوم (${stats.closedToday})</h3>
          ${
            closedTodayRows.length > 0
              ? `<table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;margin-bottom:18px;"><thead><tr style="background:#0f172a;text-align:right;font-size:11px;color:#ffffff;"><th style="padding:8px;">الكود</th><th style="padding:8px;">المصدر</th><th style="padding:8px;">العميل/النظام</th><th style="padding:8px;">الأولوية</th><th style="padding:8px;">المسؤول</th><th style="padding:8px;">الحالة</th></tr></thead><tbody>${buildHtmlRows(closedTodayRows)}</tbody></table>`
              : `<p style="font-size:12px;color:#64748b;margin-bottom:18px;">لا توجد تذاكر مغلقة مسجلة خلال اليوم.</p>`
          }
          <h3 style="margin:12px 0 8px;color:#0f172a;font-size:14px;">⏳ التذاكر المتبقية المفتوحة (${stats.openRemaining})</h3>
          ${
            openRemainingRows.length > 0
              ? `<table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;"><thead><tr style="background:#0f172a;text-align:right;font-size:11px;color:#ffffff;"><th style="padding:8px;">الكود</th><th style="padding:8px;">المصدر</th><th style="padding:8px;">العميل/النظام</th><th style="padding:8px;">الأولوية</th><th style="padding:8px;">المسؤول</th><th style="padding:8px;">الحالة</th></tr></thead><tbody>${buildHtmlRows(openRemainingRows)}</tbody></table>`
              : `<p style="font-size:12px;color:#059669;font-weight:bold;">لا توجد تذاكر مفتوحة متبقية حالياً.</p>`
          }
          <p style="margin:16px 0 0;font-size:11px;color:#64748b;">📎 مرفق ملف Excel منسّق بالكامل يضم: الملخص التنفيذي • المتبقية المفتوحة • المغلقة اليوم • المفتوحة اليوم • كل السجل.</p>
        </div>
      </div>
    </div>
  `;

  return {
    dateIso: todayKey,
    dateLabelAr,
    timeLabelAr,
    fileName: `${reportKind}-${todayKey}.xlsx`,
    subject: `[${appNameRaw}] ${reportHeading} (${todayKey})`,
    whatsappText,
    documentCaption,
    htmlBody,
    excelBuffer,
    excelMimeType: XLSX_MIME,
    stats,
  };
};
