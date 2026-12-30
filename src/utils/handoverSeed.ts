import type {
  HandoverLogRecord,
  HandoverSnapshot,
  ShiftCode,
  ShiftRosterStore,
  ShiftRosterWeek,
  ShiftTeamGroup,
} from '../types/handover.ts';

export interface ShiftDefinition {
  code: ShiftCode;
  labelAr: string;
  labelEn: string;
  timeRange: string;
  shortDesc: string;
  isOff?: boolean;
}

/**
 * Shift definitions aligned with user specification:
 * Over = 12:00 AM – 8:00 AM
 */
export const SHIFT_DEFINITIONS: ShiftDefinition[] = [
  {
    code: 'Am',
    labelAr: 'صباحي (Am)',
    labelEn: 'Morning (Am)',
    timeRange: '8:00 AM – 4:00 PM',
    shortDesc: 'الفترة الصباحية',
  },
  {
    code: '11-7PM',
    labelAr: 'وسط اليوم (11-7PM)',
    labelEn: 'Mid (11-7PM)',
    timeRange: '11:00 AM – 7:00 PM',
    shortDesc: 'تغطية الذروة',
  },
  {
    code: '12-8PM',
    labelAr: 'ظهيرة (12-8PM)',
    labelEn: 'Afternoon (12-8PM)',
    timeRange: '12:00 PM – 8:00 PM',
    shortDesc: 'تغطية مسائية مبكرة',
  },
  {
    code: 'PM',
    labelAr: 'مسائي (PM)',
    labelEn: 'Evening (PM)',
    timeRange: '4:00 PM – 12:00 AM',
    shortDesc: 'الفترة المسائية',
  },
  {
    code: 'Over',
    labelAr: 'ليلي (Over)',
    labelEn: 'Overnight (Over)',
    timeRange: '12:00 AM – 8:00 AM',
    shortDesc: 'الفترة الليلية',
  },
  {
    code: 'OFF',
    labelAr: 'إجازة (OFF)',
    labelEn: 'Day Off (OFF)',
    timeRange: 'راحة أسبوعية',
    shortDesc: 'غير مكلّف',
    isOff: true,
  },
  {
    code: 'OFF/OnCall',
    labelAr: 'إجازة / استعداد (OnCall)',
    labelEn: 'OFF / On-Call',
    timeRange: 'استعداد عند الطوارئ',
    shortDesc: 'دعم عند الطلب',
    isOff: true,
  },
];

export const HANDOVER_SHIFT_OPTIONS: ShiftDefinition[] = SHIFT_DEFINITIONS.filter(
  (d) => !d.isOff
);

export const TEAM_GROUP_STYLES: Record<
  ShiftTeamGroup,
  {
    labelAr: string;
    labelEn: string;
    cellBg: string;
    cellText: string;
    borderAccent: string;
    swatch: string;
  }
> = {
  green: {
    labelAr: 'المجموعة الخضراء',
    labelEn: 'Green Team',
    cellBg: 'bg-[#8CC63F] dark:bg-[#6FA82F]',
    cellText: 'text-slate-950 dark:text-white',
    borderAccent: 'border-[#73AD2A]',
    swatch: '#8CC63F',
  },
  sky: {
    labelAr: 'المجموعة السماوية',
    labelEn: 'Light Blue Team',
    cellBg: 'bg-[#CFE2F3] dark:bg-[#2F6690]',
    cellText: 'text-slate-900 dark:text-white',
    borderAccent: 'border-[#9FC5E8]',
    swatch: '#CFE2F3',
  },
  blue: {
    labelAr: 'المجموعة الزرقاء',
    labelEn: 'Blue Team',
    cellBg: 'bg-[#9FC5E8] dark:bg-[#1E4F7A]',
    cellText: 'text-slate-900 dark:text-white',
    borderAccent: 'border-[#6FA8DC]',
    swatch: '#9FC5E8',
  },
};

export const isOffShift = (shift: string): boolean => {
  const normalized = String(shift || '').trim().toUpperCase();
  return normalized === 'OFF' || normalized.startsWith('OFF/');
};

export const getShiftMeta = (code: string): ShiftDefinition | undefined => {
  const target = String(code || '').trim().toLowerCase();
  return SHIFT_DEFINITIONS.find((s) => s.code.toLowerCase() === target);
};

export const getShiftTimeLabel = (code: string): string => {
  const found = getShiftMeta(code);
  return found ? found.timeRange : code;
};

export const getShiftDisplayNameAr = (code: string): string => {
  const found = getShiftMeta(code);
  return found ? `${found.labelAr} • ${found.timeRange}` : code;
};

const DAY_SHORT_NAMES = ['Sun', 'Mon', 'Tues', 'Wed', 'Thur', 'Fri', 'Sat'];

/** Generates 7 headers (Sun..Sat) from a Sunday ISO date string (YYYY-MM-DD). */
export const buildDayHeadersFromStartDate = (startDateIso: string): string[] => {
  const parsed = new Date(`${startDateIso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return ['Sun 27', 'Mon 28', 'Tues 29', 'Wed 30', 'Thur 31', 'Fri 1', 'Sat 2'];
  }
  const result: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(parsed);
    d.setDate(parsed.getDate() + i);
    const name = DAY_SHORT_NAMES[d.getDay()] || 'Day';
    result.push(`${name} ${d.getDate()}`);
  }
  return result;
};

export const addDaysIso = (dateIso: string, days: number): string => {
  const parsed = new Date(`${dateIso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  parsed.setDate(parsed.getDate() + days);
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const getCurrentSundayIso = (ref = new Date()): string => {
  const d = new Date(ref);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const buildWeekLabel = (dayHeaders: string[]): string => {
  if (!dayHeaders.length) return 'الأسبوع الحالي';
  return `${dayHeaders[0]} – ${dayHeaders[dayHeaders.length - 1]}`;
};

/**
 * Exact initial weekly shift schedule from the uploaded reference image:
 * Columns: Sun 27 | Mon 28 | Tues 29 | Wed 30 | Thur 31 | Fri 1 | Sat 2
 */
export const createInitialRosterWeek = (): ShiftRosterWeek => ({
  id: 'week-2026-09-27',
  label: 'Sun 27 – Sat 2',
  startDate: '2026-09-27',
  dayHeaders: ['Sun 27', 'Mon 28', 'Tues 29', 'Wed 30', 'Thur 31', 'Fri 1', 'Sat 2'],
  updatedAt: new Date().toISOString(),
  updatedBy: 'الجدول الأساسي',
  members: [
    // Green Group
    {
      id: 'emp-ahmed',
      name: 'Ahmed',
      group: 'green',
      shifts: ['OFF', 'OFF', 'PM', 'PM', 'PM', 'PM', 'OFF'],
    },
    {
      id: 'emp-zidan',
      name: 'Zidan',
      group: 'green',
      shifts: ['PM', 'PM', '12-8PM', '12-8PM', 'OFF', 'OFF', 'PM'],
    },
    {
      id: 'emp-farouk',
      name: 'Farouk',
      group: 'green',
      shifts: ['11-7PM', '11-7PM', 'OFF', 'OFF', 'Am', 'Am', 'Am'],
    },
    {
      id: 'emp-elsayed',
      name: 'Elsayed',
      group: 'green',
      shifts: ['Am', 'Am', 'Am', 'Am', 'Am', 'OFF', 'OFF'],
    },
    // Light Blue Group
    {
      id: 'emp-samuel',
      name: 'Samuel',
      group: 'sky',
      shifts: ['Am', 'Am', 'Am', 'Am', 'OFF', 'OFF', 'OFF/OnCall'],
    },
    {
      id: 'emp-hossam',
      name: 'Hossam',
      group: 'sky',
      shifts: ['OFF', 'OFF', 'PM', 'PM', 'PM', 'PM', 'PM'],
    },
    {
      id: 'emp-mamdouh',
      name: 'Mamdouh',
      group: 'sky',
      shifts: ['PM', 'PM', 'OFF', 'OFF', 'Over', 'Over', 'Over'],
    },
    {
      id: 'emp-rostoum',
      name: 'Rostoum',
      group: 'sky',
      shifts: ['Over', 'Over', 'Over', 'Over', 'OFF', 'OFF', 'Am'],
    },
    // Blue Group
    {
      id: 'emp-nourhan',
      name: 'Nourhan',
      group: 'blue',
      shifts: ['PM', 'PM', 'PM', 'OFF', 'OFF', 'Am', 'Am'],
    },
    {
      id: 'emp-nermen',
      name: 'Nermen',
      group: 'blue',
      shifts: ['Am', 'Am', 'Am', 'Am', 'Am', 'OFF', 'OFF'],
    },
    {
      id: 'emp-aya',
      name: 'Aya',
      group: 'blue',
      shifts: ['OFF', 'OFF', 'Am', 'PM', 'PM', 'PM', 'PM'],
    },
  ],
});

export const createInitialRosterStore = (): ShiftRosterStore => {
  const initialWeek = createInitialRosterWeek();
  return {
    activeWeekId: initialWeek.id,
    weeks: [initialWeek],
  };
};

export const normalizeRosterStore = (raw: any): ShiftRosterStore => {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.weeks) || raw.weeks.length === 0) {
    return createInitialRosterStore();
  }
  const weeks: ShiftRosterWeek[] = raw.weeks
    .filter((w: any) => w && typeof w === 'object' && Array.isArray(w.members))
    .map((w: any, idx: number) => {
      const startDate = typeof w.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.startDate)
        ? w.startDate
        : '2026-09-27';
      const dayHeaders =
        Array.isArray(w.dayHeaders) && w.dayHeaders.length === 7
          ? w.dayHeaders.map((h: any) => String(h || '').trim() || 'Day')
          : buildDayHeadersFromStartDate(startDate);
      const members = w.members
        .filter((m: any) => m && typeof m.name === 'string' && m.name.trim())
        .map((m: any, mIdx: number) => {
          const group: ShiftTeamGroup =
            m.group === 'green' || m.group === 'sky' || m.group === 'blue' ? m.group : 'sky';
          const rawShifts = Array.isArray(m.shifts) ? m.shifts : [];
          const shifts: ShiftCode[] = Array.from({ length: 7 }, (_, i) =>
            String(rawShifts[i] ?? 'OFF').trim() || 'OFF'
          );
          return {
            id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `emp-${idx}-${mIdx}`,
            name: m.name.trim(),
            group,
            shifts,
            phone: typeof m.phone === 'string' ? m.phone.trim() : '',
          };
        });
      return {
        id: typeof w.id === 'string' && w.id.trim() ? w.id.trim() : `week-${idx + 1}`,
        label: typeof w.label === 'string' && w.label.trim() ? w.label.trim() : buildWeekLabel(dayHeaders),
        startDate,
        dayHeaders,
        members,
        updatedAt: typeof w.updatedAt === 'string' ? w.updatedAt : new Date().toISOString(),
        updatedBy: typeof w.updatedBy === 'string' ? w.updatedBy : undefined,
      };
    });

  if (weeks.length === 0) return createInitialRosterStore();
  const activeWeekId = weeks.some((w) => w.id === raw.activeWeekId)
    ? raw.activeWeekId
    : weeks[0].id;
  return { activeWeekId, weeks };
};

export const formatHandoverWhatsAppMessage = (record: {
  shiftType: string;
  fromName: string;
  toName: string;
  createdAt: string;
  notes: string;
  actionItems: string;
  snapshot: HandoverSnapshot;
}): string => {
  const dt = new Date(record.createdAt);
  const dateStr = Number.isNaN(dt.getTime())
    ? new Date().toLocaleString('ar-EG')
    : dt.toLocaleString('ar-EG', {
        weekday: 'long',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

  const shiftLabel = getShiftDisplayNameAr(record.shiftType);
  const lines: string[] = [
    '📋 *سجل تسليم المهام — AMAN TOOL*',
    '━━━━━━━━━━━━━━━━━━━━',
    `🕒 *التاريخ والوقت:* ${dateStr}`,
    `⏱ *الفترة:* ${shiftLabel}`,
    `👤 *المسلّم:* ${record.fromName || 'غير محدد'}`,
    `🤝 *المستلم:* ${record.toName || 'غير محدد'}`,
    '',
    '📊 *ملخص الموقف التشغيلي:*',
    `• إجمالي التذاكر: ${record.snapshot.total}`,
    `• تذاكر مفتوحة / جارية: ${record.snapshot.open}`,
    `• فُتحت اليوم: ${record.snapshot.openedToday} | أُغلقت اليوم: ${record.snapshot.closedToday}`,
    `• متجاوزة للـ SLA: ${record.snapshot.breachedSla}`,
    `• أزمات نشطة (Crisis): ${record.snapshot.activeCrisis}`,
    `• أعطال تشغيلية مفتوحة: ${record.snapshot.openManagedIssues}`,
    `• تذاكر E-Payment Jira مفتوحة: ${record.snapshot.openEpayJira}`,
    `• طلبات تغيير CAB قائمة: ${record.snapshot.upcomingCab}`,
  ];

  if (record.snapshot.criticalTickets && record.snapshot.criticalTickets.length > 0) {
    lines.push('', '🚨 *أبرز التذاكر الحرجة / المتأخرة:*');
    record.snapshot.criticalTickets.slice(0, 6).forEach((t) => {
      const flag = t.breached ? ' (تجاوز SLA)' : '';
      lines.push(`• #${t.id} — ${t.client} [${t.priority}]${flag}`);
    });
  }

  if (record.notes && record.notes.trim()) {
    lines.push('', '📝 *ملاحظات التسليم:*', record.notes.trim());
  }

  if (record.actionItems && record.actionItems.trim()) {
    lines.push('', '✅ *مطلوب متابعته في الفترة القادمة:*', record.actionItems.trim());
  }

  lines.push('', '━━━━━━━━━━━━━━━━━━━━', 'تم الإنشاء تلقائياً عبر منصة AMAN TOOL');
  return lines.join('\n');
};

export const createEmptyHandoverSnapshot = (): HandoverSnapshot => ({
  total: 0,
  open: 0,
  openedToday: 0,
  closedToday: 0,
  breachedSla: 0,
  activeCrisis: 0,
  upcomingCab: 0,
  openEpayJira: 0,
  openManagedIssues: 0,
  criticalTickets: [],
});

export type { HandoverLogRecord };
