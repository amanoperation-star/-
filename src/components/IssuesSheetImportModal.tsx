import React, { useMemo, useState } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Download,
  Trash2,
  Layers,
  Filter,
  SlidersHorizontal,
  Search,
  CheckSquare,
  Square,
  Sparkles,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { IssueStatus, Priority, CategoryRule } from '../types';
import { useLanguage } from '../context/LanguageContext';

export interface ImportedTicketDraft {
  id?: string;
  client: string;
  clientEmail?: string;
  clientPhone?: string;
  tag: string;
  serviceSystem?: string;
  type: string;
  desc: string;
  assigned: string;
  owner: string;
  rcOwner?: string;
  rcDepartment?: string;
  priority: Priority;
  status: IssueStatus;
  closedBy?: string;
  nextStep?: string;
  lastAction?: string;
  createdAt?: string;
  notes?: string;
  isExternalOwner?: boolean;
  externalCompany?: string;
  externalRole?: string;
  externalPhone?: string;
  externalEmail?: string;
  externalTicketId?: string;
  externalNotes?: string;
}

interface InternalDraft extends ImportedTicketDraft {
  _key: string;
  _sheetName: string;
}

interface ParsedSheetEntry {
  name: string;
  headers: string[];
  rows: Record<string, any>[];
}

interface ColumnOverrides {
  id: string;
  client: string;
  clientEmail: string;
  clientPhone: string;
  tag: string;
  serviceSystem: string;
  type: string;
  desc: string;
  assigned: string;
  owner: string;
  rcOwner: string;
  rcDepartment: string;
  priority: string;
  status: string;
  closedBy: string;
  createdAt: string;
  nextStep: string;
  lastAction: string;
  notes: string;
}

type MappableFieldKey = keyof ColumnOverrides;

const EMPTY_OVERRIDES: ColumnOverrides = {
  id: '',
  client: '',
  clientEmail: '',
  clientPhone: '',
  tag: '',
  serviceSystem: '',
  type: '',
  desc: '',
  assigned: '',
  owner: '',
  rcOwner: '',
  rcDepartment: '',
  priority: '',
  status: '',
  closedBy: '',
  createdAt: '',
  nextStep: '',
  lastAction: '',
  notes: '',
};

function normalizeHeaderText(raw: string): string {
  return String(raw || '')
    .replace(/^\uFEFF/, '')
    .replace(/[\u200E\u200F\u202A-\u202E\u061C\u00A0]/g, ' ')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[_\-/:()[\]#.,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function normalizeDigitsAndMarks(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/[\u200E\u200F\u202A-\u202E\u061C\u00A0]/g, ' ')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/صباحا|صباحاً/g, ' AM ')
    .replace(/مساءا|مساءاً|مساءً|مساء/g, ' PM ')
    .replace(/(^|[\s\d:])ص(?=$|[\s,.])/g, '$1 AM ')
    .replace(/(^|[\s\d:])م(?=$|[\s,.])/g, '$1 PM ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 0, january: 0, يناير: 0, 'كانون الثاني': 0,
  feb: 1, february: 1, فبراير: 1, شباط: 1,
  mar: 2, march: 2, مارس: 2, اذار: 2, آذار: 2,
  apr: 3, april: 3, ابريل: 3, أبريل: 3, نيسان: 3,
  may: 4, مايو: 4, ايار: 4, أيار: 4,
  jun: 5, june: 5, يونيو: 5, حزيران: 5,
  jul: 6, july: 6, يوليو: 6, تموز: 6,
  aug: 7, august: 7, اغسطس: 7, أغسطس: 7, اب: 7, آب: 7,
  sep: 8, sept: 8, september: 8, سبتمبر: 8, ايلول: 8, أيلول: 8,
  oct: 9, october: 9, اكتوبر: 9, أكتوبر: 9, 'تشرين الأول': 9, 'تشرين الاول': 9,
  nov: 10, november: 10, نوفمبر: 10, 'تشرين الثاني': 10,
  dec: 11, december: 11, ديسمبر: 11, 'كانون الأول': 11, 'كانون الاول': 11,
};

function parseTimePart(rawTimeStr: string): { h: number; m: number; s: number } | null {
  const s = normalizeDigitsAndMarks(rawTimeStr);
  const match = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(AM|PM)?/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const sec = match[3] ? parseInt(match[3], 10) : 0;
  const ampm = match[4]?.toUpperCase();
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  if (h < 0 || h > 23 || m < 0 || m > 59 || sec < 0 || sec > 59) return null;
  return { h, m, s: sec };
}

function buildValidLocalDate(
  year: number,
  monthIndex: number,
  day: number,
  h = 0,
  m = 0,
  s = 0
): Date | null {
  const fullYear = year < 100 ? (year >= 70 ? 1900 + year : 2000 + year) : year;
  if (fullYear < 1990 || fullYear > 2100) return null;
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const dt = new Date(fullYear, monthIndex, day, h, m, s);
  if (
    isNaN(dt.getTime()) ||
    dt.getFullYear() !== fullYear ||
    dt.getMonth() !== monthIndex ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

function applySeparateTime(baseDate: Date, rawTime: unknown): Date {
  if (rawTime === undefined || rawTime === null || rawTime === '') return baseDate;
  if (baseDate.getHours() !== 0 || baseDate.getMinutes() !== 0 || baseDate.getSeconds() !== 0) {
    return baseDate;
  }
  if (typeof rawTime === 'number' && !isNaN(rawTime) && rawTime > 0 && rawTime < 1) {
    const totalSeconds = Math.round(rawTime * 86400);
    const h = Math.floor(totalSeconds / 3600) % 24;
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), h, m, s);
  }
  if (rawTime instanceof Date && !isNaN(rawTime.getTime())) {
    return new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      rawTime.getHours(),
      rawTime.getMinutes(),
      rawTime.getSeconds()
    );
  }
  const timeStr = normalizeDigitsAndMarks(String(rawTime));
  if (/^\d+(\.\d+)?$/.test(timeStr)) {
    const num = Number(timeStr);
    if (num > 0 && num < 1) {
      const totalSeconds = Math.round(num * 86400);
      const h = Math.floor(totalSeconds / 3600) % 24;
      const m = Math.floor((totalSeconds % 3600) / 60);
      const s = totalSeconds % 60;
      return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), h, m, s);
    }
  }
  const parsedTime = parseTimePart(timeStr);
  if (parsedTime) {
    return new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      parsedTime.h,
      parsedTime.m,
      parsedTime.s
    );
  }
  return baseDate;
}

function parseSheetDateValue(raw: unknown, rawTime?: unknown): string | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;

  let result: Date | null = null;

  if (raw instanceof Date) {
    if (!isNaN(raw.getTime())) result = new Date(raw.getTime());
  } else {
    const rawNum =
      typeof raw === 'number'
        ? raw
        : (() => {
            const cleaned = normalizeDigitsAndMarks(String(raw)).replace(/,/g, '');
            return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
          })();

    if (!isNaN(rawNum) && rawNum > 20000 && rawNum < 80000) {
      // Real Excel serial date (covers ~1954 to ~2119) — use local clock time so it matches Excel
      const excelDate = XLSX.SSF.parse_date_code(rawNum);
      if (excelDate && excelDate.y) {
        result = buildValidLocalDate(
          excelDate.y,
          excelDate.m - 1,
          excelDate.d,
          excelDate.H || 0,
          excelDate.M || 0,
          Math.floor(excelDate.S || 0)
        );
      }
    }

    if (!result) {
      const text = normalizeDigitsAndMarks(String(raw));
      if (!text) return undefined;

      // Compact YYYYMMDD or YYYYMMDDHHmmss
      const compactMatch = text.match(/^(\d{4})(\d{2})(\d{2})(?:(\d{2})(\d{2})(\d{2})?)?$/);
      if (compactMatch) {
        result = buildValidLocalDate(
          parseInt(compactMatch[1], 10),
          parseInt(compactMatch[2], 10) - 1,
          parseInt(compactMatch[3], 10),
          compactMatch[4] ? parseInt(compactMatch[4], 10) : 0,
          compactMatch[5] ? parseInt(compactMatch[5], 10) : 0,
          compactMatch[6] ? parseInt(compactMatch[6], 10) : 0
        );
      }

      // YYYY/MM/DD or YYYY-MM-DD or YYYY.MM.DD with optional time (before ISO fallback so AM/PM & dots work)
      if (!result) {
        const ymdMatch = text.match(
          /^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:[T\s,]+(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:\s*(?:AM|PM))?))?/i
        );
        if (ymdMatch && !/[zZ]|[+\-]\d{2}:?\d{2}$/.test(text)) {
          const t = ymdMatch[4] ? parseTimePart(ymdMatch[4]) : null;
          result = buildValidLocalDate(
            parseInt(ymdMatch[1], 10),
            parseInt(ymdMatch[2], 10) - 1,
            parseInt(ymdMatch[3], 10),
            t?.h || 0,
            t?.m || 0,
            t?.s || 0
          );
        }
      }

      // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (or 2-digit year) — default to day-first (Egypt/Arab/UK)
      if (!result) {
        const dmyMatch = text.match(
          /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:[T\s,\-]+(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:\s*(?:AM|PM))?))?/i
        );
        if (dmyMatch) {
          const p1 = parseInt(dmyMatch[1], 10);
          const p2 = parseInt(dmyMatch[2], 10);
          const yr = parseInt(dmyMatch[3], 10);
          const t = dmyMatch[4] ? parseTimePart(dmyMatch[4]) : null;
          let day = p1;
          let month = p2;
          if (p1 <= 12 && p2 > 12) {
            month = p1;
            day = p2;
          }
          result = buildValidLocalDate(yr, month - 1, day, t?.h || 0, t?.m || 0, t?.s || 0);
        }
      }

      // Named month: "25-Dec-2026", "25 ديسمبر 2026 10:30 PM", "Dec 25, 2026 2:30 PM"
      if (!result) {
        const lower = text.toLowerCase();
        const t = parseTimePart(text);
        const dayMonthYear = lower.match(
          /^(\d{1,2})[\s\-\/.,]+([a-z\u0600-\u06FF]+(?:\s+(?:الثاني|الأول|الاول))?)[\s\-\/.,]+(\d{2,4})/i
        );
        if (dayMonthYear) {
          const mIdx = MONTH_NAME_MAP[dayMonthYear[2].trim()];
          if (mIdx !== undefined) {
            result = buildValidLocalDate(
              parseInt(dayMonthYear[3], 10),
              mIdx,
              parseInt(dayMonthYear[1], 10),
              t?.h || 0,
              t?.m || 0,
              t?.s || 0
            );
          }
        }
        if (!result) {
          const monthDayYear = lower.match(
            /^([a-z\u0600-\u06FF]+(?:\s+(?:الثاني|الأول|الاول))?)[\s\-\/.,]+(\d{1,2})[\s\-\/.,]+(\d{2,4})/i
          );
          if (monthDayYear) {
            const mIdx = MONTH_NAME_MAP[monthDayYear[1].trim()];
            if (mIdx !== undefined) {
              result = buildValidLocalDate(
                parseInt(monthDayYear[3], 10),
                mIdx,
                parseInt(monthDayYear[2], 10),
                t?.h || 0,
                t?.m || 0,
                t?.s || 0
              );
            }
          }
        }
      }

      // ISO / timezone-aware fallback
      if (!result) {
        const isoDt = new Date(text);
        if (!isNaN(isoDt.getTime()) && isoDt.getFullYear() >= 1990 && isoDt.getFullYear() <= 2100) {
          result = isoDt;
        }
      }
    }
  }

  if (!result || isNaN(result.getTime())) return undefined;
  result = applySeparateTime(result, rawTime);
  return result.toISOString();
}

function isDateLikeHeader(normHeader: string): boolean {
  return (
    normHeader.includes('date') ||
    normHeader.includes('time') ||
    normHeader.includes('timestamp') ||
    normHeader.includes('تاريخ') ||
    normHeader.includes('وقت') ||
    normHeader.includes('created at') ||
    normHeader.includes('opened at') ||
    normHeader.includes('reported at') ||
    normHeader.includes('logged at')
  );
}

function isExcludedFromCreatedAt(normHeader: string): boolean {
  return (
    normHeader.includes(' by') ||
    normHeader.startsWith('by ') ||
    normHeader.includes('بواسطه') ||
    normHeader.includes('creator') ||
    normHeader.includes('author') ||
    normHeader.includes('closed') ||
    normHeader.includes('resolved') ||
    normHeader.includes('due') ||
    normHeader.includes('deadline') ||
    normHeader.includes('end date') ||
    normHeader.includes('اغلقت') ||
    normHeader.includes('اغلاق') ||
    normHeader.includes('حل') ||
    normHeader.includes('استحقاق') ||
    normHeader.includes('تسليم') ||
    normHeader.includes('نهايه')
  );
}

const TIME_ONLY_CANDIDATES = [
  'وقت الفتح',
  'وقت الانشاء',
  'وقت البلاغ',
  'الوقت',
  'وقت',
  'open time',
  'created time',
  'ticket time',
  'time opened',
  'time created',
  'time',
];

const FIELD_SYNONYMS: Array<{ key: MappableFieldKey | 'createdAt'; candidates: string[] }> = [
  {
    key: 'id',
    candidates: [
      'كود المشكلة (اختياري)',
      'كود المشكلة',
      'رقم التذكرة',
      'الكود',
      'ticket id',
      'incident id',
      'issue id',
      'case id',
      'ticket no',
      'ticket number',
      'ticket #',
      'case #',
      'reference',
      'ref',
      'code',
      'id',
    ],
  },
  {
    key: 'owner',
    candidates: [
      'المسؤول الحالي',
      'المسؤول',
      'اسم المسؤول',
      'فاتح التذكرة',
      'منشئ التذكرة',
      'ticket created by',
      'created by',
      'opened by',
      'reported by',
      'raised by',
      'submitted by',
      'logged by',
      'owner',
      'current owner',
      'assignee',
      'agent',
      'requester',
      'last handler',
      'handler',
      'staff',
      'creator',
      'author',
    ],
  },
  {
    key: 'rcOwner',
    candidates: [
      'الإدارة المسؤولة (RC Owner)',
      'الإدارة المسؤولة',
      'الاداره المسؤوله',
      'الجهة المسؤولة',
      'مسؤول السبب الجذري (RC Owner)',
      'مسؤول السبب الجذري',
      'rc owner',
      'root cause owner',
      'responsible department',
      'responsible dept',
      'responsible management',
      'owner department',
      'owning team',
      'accountable team',
    ],
  },
  {
    key: 'rcDepartment',
    candidates: [
      'القسم (Department)',
      'القسم المعني',
      'القسم',
      'department',
      'dept',
      'rc department',
      'division',
      'section',
      'business unit',
    ],
  },
  {
    key: 'client',
    candidates: [
      'اسم العميل',
      'العميل',
      'اسم التاجر',
      'التاجر',
      'اسم الشركة',
      'client name',
      'client',
      'customer name',
      'customer',
      'merchant name',
      'merchant',
      'partner',
      'account name',
      'account',
      'company',
      'entity',
      'biller',
      'bank',
    ],
  },
  {
    key: 'serviceSystem',
    candidates: [
      'الخدمة / النظام',
      'الخدمة النظام',
      'الخدمة',
      'النظام',
      'السيستم',
      'service / system',
      'service system',
      'issue service / system',
      'issue service system',
      'affected system',
      'impacted system',
      'service name',
      'system name',
      'service',
      'system',
      'platform',
      'application',
      'app',
      'module',
      'channel',
      'product',
    ],
  },
  {
    key: 'desc',
    candidates: [
      'وصف المشكلة',
      'الوصف',
      'تفاصيل المشكلة',
      'ملخص المشكلة',
      'التفاصيل',
      'المشكلة',
      'issue description',
      'ticket description',
      'incident description',
      'description',
      'desc',
      'details',
      'case details',
      'problem',
      'issue',
      'incident',
      'summary',
      'subject',
      'title',
    ],
  },
  {
    key: 'type',
    candidates: [
      'نوع المشكلة',
      'الفئة',
      'التصنيف',
      'النوع',
      'issue type',
      'ticket type',
      'incident type',
      'issue category',
      'category',
      'type',
      'classification',
      'sub category',
    ],
  },
  {
    key: 'assigned',
    candidates: [
      'الفريق المستلم',
      'الفريق المختص',
      'الفريق',
      'assigned team',
      'support team',
      'handling team',
      'assigned group',
      'escalated to',
      'assigned',
      'team',
      'group',
    ],
  },
  {
    key: 'priority',
    candidates: [
      'الأولوية',
      'مستوى الأهمية',
      'الخطورة',
      'ticket priority',
      'priority',
      'prio',
      'severity',
      'urgency',
      'impact',
    ],
  },
  {
    key: 'status',
    candidates: [
      'الحالة',
      'حالة التذكرة',
      'الوضع الحالي',
      'ticket status',
      'current status',
      'status / next step',
      'status',
      'state',
      'stage',
    ],
  },
  {
    key: 'closedBy',
    candidates: [
      'أُغلقت بواسطة (Closed By)',
      'أُغلقت بواسطة',
      'اغلقت بواسطه',
      'أغلق التذكرة',
      'من أغلق التذكرة',
      'مغلق التذكرة',
      'closed by',
      'resolved by',
      'ticket closed by',
      'closer',
    ],
  },
  {
    key: 'nextStep',
    candidates: [
      'الخطوة القادمة',
      'الإجراء القادم',
      'المطلوب',
      'next step',
      'next action',
      'action plan',
      'pending action',
      'required action',
      'follow up',
    ],
  },
  {
    key: 'lastAction',
    candidates: [
      'آخر إجراء',
      'الإجراء المتخذ',
      'آخر تحديث',
      'last action',
      'latest action',
      'action taken',
      'last update',
      'latest update',
      'update',
    ],
  },
  {
    key: 'notes',
    candidates: [
      'ملاحظات المتابعة',
      'ملاحظات',
      'تعليق',
      'notes',
      'initial notes',
      'follow up notes',
      'comments',
      'comment',
      'remarks',
    ],
  },
  {
    key: 'clientEmail',
    candidates: [
      'البريد الإلكتروني للعميل',
      'البريد الإلكتروني',
      'إيميل العميل',
      'client email',
      'customer email',
      'email',
      'e-mail',
      'mail',
    ],
  },
  {
    key: 'clientPhone',
    candidates: [
      'رقم هاتف العميل',
      'هاتف العميل',
      'رقم الهاتف',
      'الهاتف',
      'الموبايل',
      'الجوال',
      'client phone',
      'customer phone',
      'phone',
      'mobile',
      'tel',
      'telephone',
      'contact number',
    ],
  },
  {
    key: 'tag',
    candidates: ['الوسم', 'العلامة', 'tag', 'tags', 'label'],
  },
  {
    key: 'createdAt',
    candidates: [
      'تاريخ الفتح',
      'تاريخ الانشاء',
      'تاريخ فتح التذكره',
      'تاريخ انشاء التذكره',
      'تاريخ ووقت الفتح',
      'تاريخ ووقت الانشاء',
      'تاريخ البلاغ',
      'تاريخ التذكره',
      'تاريخ المشكله',
      'تاريخ التسجيل',
      'تاريخ الشكوي',
      'تاريخ الورود',
      'تاريخ',
      'التاريخ',
      'open date',
      'opened date',
      'date opened',
      'date time opened',
      'opened at',
      'opened on',
      'opening date',
      'created date',
      'date created',
      'creation date',
      'create date',
      'created at',
      'created on',
      'created time',
      'ticket created at',
      'ticket created date',
      'ticket created',
      'issue created at',
      'issue created date',
      'issue date',
      'ticket date',
      'incident date',
      'report date',
      'reported date',
      'reported at',
      'log date',
      'logged date',
      'logged at',
      'raised date',
      'raised at',
      'submitted date',
      'submitted at',
      'submission date',
      'start date',
      'created',
      'opened',
      'timestamp',
      'date',
      'last time update',
    ],
  },
];

function autoDetectColumnMap(headers: string[]): Record<MappableFieldKey | 'createdAt', string> {
  const result = {
    id: '',
    client: '',
    clientEmail: '',
    clientPhone: '',
    tag: '',
    serviceSystem: '',
    type: '',
    desc: '',
    assigned: '',
    owner: '',
    rcOwner: '',
    rcDepartment: '',
    priority: '',
    status: '',
    closedBy: '',
    createdAt: '',
    nextStep: '',
    lastAction: '',
    notes: '',
  } as Record<MappableFieldKey | 'createdAt', string>;

  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    norm: normalizeHeaderText(h),
  }));
  const claimedRaw = new Set<string>();

  // Pass 1: Exact normalized match
  for (const field of FIELD_SYNONYMS) {
    for (const cand of field.candidates) {
      const normCand = normalizeHeaderText(cand);
      const found = normalizedHeaders.find(
        (h) =>
          !claimedRaw.has(h.raw) &&
          h.norm === normCand &&
          (field.key !== 'createdAt' || !isExcludedFromCreatedAt(h.norm))
      );
      if (found) {
        result[field.key] = found.raw;
        claimedRaw.add(found.raw);
        break;
      }
    }
  }

  // Pass 2: Partial / phrase match on remaining unclaimed headers
  // Prioritize createdAt before generic fields like desc ('issue') or lastAction ('update')
  const pass2Fields = [
    ...FIELD_SYNONYMS.filter((f) => f.key === 'createdAt'),
    ...FIELD_SYNONYMS.filter((f) => f.key !== 'createdAt'),
  ];
  for (const field of pass2Fields) {
    if (result[field.key]) continue;
    for (const cand of field.candidates) {
      const normCand = normalizeHeaderText(cand);
      if (normCand.length < 3) continue;
      const found = normalizedHeaders.find((h) => {
        if (claimedRaw.has(h.raw) || h.norm.length < 3) return false;
        if (field.key === 'createdAt') {
          if (isExcludedFromCreatedAt(h.norm)) return false;
          // Don't let short generic token 'date' match unrelated columns unless date-like
          if (normCand === 'date' && !h.norm.includes('date')) return false;
          if (normCand === 'created' && h.norm.includes('by')) return false;
          if (normCand === 'opened' && h.norm.includes('by')) return false;
        } else if (
          isDateLikeHeader(h.norm) &&
          field.key !== 'owner' &&
          field.key !== 'closedBy'
        ) {
          return false;
        }
        return h.norm.includes(normCand) || normCand.includes(h.norm);
      });
      if (found) {
        result[field.key] = found.raw;
        claimedRaw.add(found.raw);
        break;
      }
    }
  }

  return result;
}

function detectSeparateTimeColumn(headers: string[], createdAtCol: string): string {
  const normCreated = normalizeHeaderText(createdAtCol);
  for (const cand of TIME_ONLY_CANDIDATES) {
    const normCand = normalizeHeaderText(cand);
    const exact = headers.find((h) => h !== createdAtCol && normalizeHeaderText(h) === normCand);
    if (exact && !normCreated.includes('time') && !normCreated.includes('وقت')) return exact;
  }
  return '';
}

interface IssuesSheetImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmImport: (drafts: ImportedTicketDraft[], updateExistingById: boolean) => void;
  defaultOwnerName: string;
  defaultTags: string[];
  categories: CategoryRule[];
}

function normalizePriority(raw: unknown): Priority {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('crit') || s.includes('حرج') || s.includes('عاجل') || s.includes('طوارئ') || s === 'p1') return 'Critical';
  if (s.includes('high') || s.includes('عالي') || s.includes('مرتفع') || s === 'p2') return 'High';
  if (s.includes('low') || s.includes('منخفض') || s === 'p4') return 'Low';
  return 'Medium';
}

function normalizeStatus(raw: unknown): IssueStatus {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('progress') || s.includes('قيد') || s.includes('تنفيذ') || s.includes('جاري')) return 'In Progress';
  if (s.includes('pend') || s.includes('معلق') || s.includes('انتظار') || s.includes('waiting') || s.includes('external')) return 'Pending';
  if (s.includes('resolv') || s.includes('محلول') || s.includes('تم الحل')) return 'Resolved';
  if (s.includes('clos') || s.includes('مغلق') || s.includes('done')) return 'Closed';
  return 'Open';
}

function normalizeBoolean(raw: unknown): boolean {
  const s = String(raw || '').toLowerCase().trim();
  return (
    s === 'yes' ||
    s === 'true' ||
    s === '1' ||
    s === 'نعم' ||
    s === 'خارجي' ||
    s === 'جهة خارجية'
  );
}

function pickColSmart(
  row: Record<string, any>,
  candidates: string[],
  overrideCol?: string,
  autoDetectedCol?: string
): string {
  if (overrideCol && row[overrideCol] !== undefined && row[overrideCol] !== null) {
    const val = String(row[overrideCol]).trim();
    if (val !== '') return val;
  }
  if (autoDetectedCol && row[autoDetectedCol] !== undefined && row[autoDetectedCol] !== null) {
    const val = String(row[autoDetectedCol]).trim();
    if (val !== '') return val;
  }
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const exact = row[cand];
    if (exact !== undefined && exact !== null && String(exact).trim() !== '') {
      return String(exact).trim();
    }
    const normCand = normalizeHeaderText(cand);
    const foundKey = keys.find((k) => normalizeHeaderText(k) === normCand);
    if (foundKey && row[foundKey] !== undefined && row[foundKey] !== null && String(row[foundKey]).trim() !== '') {
      return String(row[foundKey]).trim();
    }
  }
  return '';
}

function pickColSmartRaw(
  row: Record<string, any>,
  candidates: string[],
  overrideCol?: string,
  autoDetectedCol?: string,
  excludeFn?: (normHeader: string) => boolean
): unknown {
  if (overrideCol && row[overrideCol] !== undefined && row[overrideCol] !== null) {
    if (String(row[overrideCol]).trim() !== '') return row[overrideCol];
  }
  if (autoDetectedCol && row[autoDetectedCol] !== undefined && row[autoDetectedCol] !== null) {
    if (String(row[autoDetectedCol]).trim() !== '') return row[autoDetectedCol];
  }
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const exact = row[cand];
    if (exact !== undefined && exact !== null && String(exact).trim() !== '') {
      if (!excludeFn || !excludeFn(normalizeHeaderText(cand))) return exact;
    }
    const normCand = normalizeHeaderText(cand);
    const foundKey = keys.find(
      (k) => normalizeHeaderText(k) === normCand && (!excludeFn || !excludeFn(normalizeHeaderText(k)))
    );
    if (foundKey && row[foundKey] !== undefined && row[foundKey] !== null && String(row[foundKey]).trim() !== '') {
      return row[foundKey];
    }
  }
  return '';
}

export const IssuesSheetImportModal: React.FC<IssuesSheetImportModalProps> = ({
  isOpen,
  onClose,
  onConfirmImport,
  defaultOwnerName,
  defaultTags,
  categories,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [fileName, setFileName] = useState('');
  const [parsedSheets, setParsedSheets] = useState<ParsedSheetEntry[]>([]);
  const [sheetMode, setSheetMode] = useState<'all_tabs' | 'specific_tabs'>('specific_tabs');
  const [selectedTabs, setSelectedTabs] = useState<string[]>([]);
  const [selectionFocus, setSelectionFocus] = useState<'tabs' | 'custom'>('tabs');
  const [columnOverrides, setColumnOverrides] = useState<ColumnOverrides>(EMPTY_OVERRIDES);
  const [showColumnMapper, setShowColumnMapper] = useState(false);
  const [rowSearch, setRowSearch] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(new Set());
  const [updateExistingById, setUpdateExistingById] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const activeSheets = useMemo(() => {
    if (parsedSheets.length === 0) return [];
    if (sheetMode === 'all_tabs') {
      return parsedSheets.filter((s) => s.rows.length > 0);
    }
    return parsedSheets.filter((s) => selectedTabs.includes(s.name));
  }, [parsedSheets, sheetMode, selectedTabs]);

  const availableHeaders = useMemo(() => {
    const headerSet = new Set<string>();
    activeSheets.forEach((s) => s.headers.forEach((h) => headerSet.add(h)));
    return Array.from(headerSet);
  }, [activeSheets]);

  const detectedColumns = useMemo(
    () => autoDetectColumnMap(availableHeaders),
    [availableHeaders]
  );

  const detectedCount = useMemo(
    () => Object.values(detectedColumns).filter(Boolean).length,
    [detectedColumns]
  );

  const allDrafts = useMemo<InternalDraft[]>(() => {
    const synMap = new Map(FIELD_SYNONYMS.map((s) => [s.key, s.candidates]));
    const list: InternalDraft[] = [];

    activeSheets.forEach((sheet) => {
      const sheetAutoMap = autoDetectColumnMap(sheet.headers);
      sheet.rows.forEach((row, idx) => {
        const key = `${sheet.name}::${idx}`;
        if (removedKeys.has(key)) return;

        const rawId = pickColSmart(
          row,
          synMap.get('id') || [],
          columnOverrides.id,
          sheetAutoMap.id
        );
        const client =
          pickColSmart(
            row,
            synMap.get('client') || [],
            columnOverrides.client,
            sheetAutoMap.client
          ) || `عميل مستورد ${list.length + 1}`;

        const clientEmail = pickColSmart(
          row,
          synMap.get('clientEmail') || [],
          columnOverrides.clientEmail,
          sheetAutoMap.clientEmail
        );
        const clientPhone = pickColSmart(
          row,
          synMap.get('clientPhone') || [],
          columnOverrides.clientPhone,
          sheetAutoMap.clientPhone
        );
        const tag =
          pickColSmart(row, synMap.get('tag') || [], columnOverrides.tag, sheetAutoMap.tag) ||
          defaultTags[0] ||
          'VIP Client';
        const serviceSystem = pickColSmart(
          row,
          synMap.get('serviceSystem') || [],
          columnOverrides.serviceSystem,
          sheetAutoMap.serviceSystem
        );
        const type =
          pickColSmart(row, synMap.get('type') || [], columnOverrides.type, sheetAutoMap.type) ||
          categories[0]?.name ||
          'تقني / Technical';
        const desc =
          pickColSmart(row, synMap.get('desc') || [], columnOverrides.desc, sheetAutoMap.desc) ||
          serviceSystem ||
          client;

        const assigned =
          pickColSmart(
            row,
            synMap.get('assigned') || [],
            columnOverrides.assigned,
            sheetAutoMap.assigned
          ) ||
          categories.find((c) => c.name === type)?.assignedTeam ||
          categories[0]?.assignedTeam ||
          'فريق الدعم';

        const owner =
          pickColSmart(
            row,
            synMap.get('owner') || [],
            columnOverrides.owner,
            sheetAutoMap.owner
          ) || defaultOwnerName;

        const rcOwner = pickColSmart(
          row,
          synMap.get('rcOwner') || [],
          columnOverrides.rcOwner,
          sheetAutoMap.rcOwner
        );
        const rcDepartment = pickColSmart(
          row,
          synMap.get('rcDepartment') || [],
          columnOverrides.rcDepartment,
          sheetAutoMap.rcDepartment
        );

        const priority = normalizePriority(
          pickColSmart(
            row,
            synMap.get('priority') || [],
            columnOverrides.priority,
            sheetAutoMap.priority
          )
        );
        const status = normalizeStatus(
          pickColSmart(row, synMap.get('status') || [], columnOverrides.status, sheetAutoMap.status)
        );
        const closedBy = pickColSmart(
          row,
          synMap.get('closedBy') || [],
          columnOverrides.closedBy,
          sheetAutoMap.closedBy
        );
        const nextStep = pickColSmart(
          row,
          synMap.get('nextStep') || [],
          columnOverrides.nextStep,
          sheetAutoMap.nextStep
        );
        const lastAction = pickColSmart(
          row,
          synMap.get('lastAction') || [],
          columnOverrides.lastAction,
          sheetAutoMap.lastAction
        );
        const notes = pickColSmart(
          row,
          synMap.get('notes') || [],
          columnOverrides.notes,
          sheetAutoMap.notes
        );
        const rawCreatedAt = pickColSmartRaw(
          row,
          synMap.get('createdAt') || [],
          columnOverrides.createdAt,
          sheetAutoMap.createdAt,
          isExcludedFromCreatedAt
        );
        const separateTimeCol = detectSeparateTimeColumn(
          sheet.headers,
          columnOverrides.createdAt || sheetAutoMap.createdAt
        );
        const rawCreatedTime = separateTimeCol ? row[separateTimeCol] : undefined;
        const parsedCreatedAt = parseSheetDateValue(rawCreatedAt, rawCreatedTime);

        const isExternalOwner = normalizeBoolean(
          pickColSmart(row, ['جهة خارجية؟ (نعم/لا)', 'جهة خارجية', 'external owner', 'is external'])
        );
        const externalCompany = pickColSmart(row, [
          'اسم الشركة / الجهة الخارجية',
          'الشركة / الجهة الخارجية',
          'external company',
        ]);
        const externalRole = pickColSmart(row, ['صفة الجهة الخارجية', 'external role']);
        const externalPhone = pickColSmart(row, [
          'هاتف الجهة الخارجية',
          'هاتف المسؤول الخارجي',
          'external phone',
        ]);
        const externalEmail = pickColSmart(row, ['بريد الجهة الخارجية', 'external email']);
        const externalTicketId = pickColSmart(row, [
          'رقم التذكرة الخارجي',
          'external ticket id',
          'external ref',
        ]);
        const externalNotes = pickColSmart(row, ['ملاحظات الجهة الخارجية', 'external notes']);

        if (!client && !desc) return;

        list.push({
          _key: key,
          _sheetName: sheet.name,
          id: rawId || undefined,
          client,
          clientEmail: clientEmail || undefined,
          clientPhone: clientPhone || undefined,
          tag,
          serviceSystem: serviceSystem || undefined,
          type,
          desc,
          assigned,
          owner,
          rcOwner: rcOwner || undefined,
          rcDepartment: rcDepartment || undefined,
          priority,
          status,
          closedBy: closedBy || undefined,
          nextStep: nextStep || undefined,
          lastAction: lastAction || undefined,
          createdAt: parsedCreatedAt || undefined,
          notes: notes || undefined,
          isExternalOwner: isExternalOwner || undefined,
          externalCompany: externalCompany || undefined,
          externalRole: externalRole || undefined,
          externalPhone: externalPhone || undefined,
          externalEmail: externalEmail || undefined,
          externalTicketId: externalTicketId || undefined,
          externalNotes: externalNotes || undefined,
        });
      });
    });
    return list;
  }, [activeSheets, removedKeys, columnOverrides, defaultTags, categories, defaultOwnerName]);

  const filteredDrafts = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    if (!q) return allDrafts;
    return allDrafts.filter(
      (d) =>
        d.client.toLowerCase().includes(q) ||
        d.desc.toLowerCase().includes(q) ||
        d.owner.toLowerCase().includes(q) ||
        (d.closedBy || '').toLowerCase().includes(q) ||
        d.type.toLowerCase().includes(q) ||
        (d.serviceSystem || '').toLowerCase().includes(q) ||
        (d.rcOwner || '').toLowerCase().includes(q) ||
        (d.rcDepartment || '').toLowerCase().includes(q) ||
        (d.id || '').toLowerCase().includes(q) ||
        d._sheetName.toLowerCase().includes(q)
    );
  }, [allDrafts, rowSearch]);

  const checkedDrafts = useMemo(
    () => allDrafts.filter((d) => selectedKeys.has(d._key)),
    [allDrafts, selectedKeys]
  );

  if (!isOpen) return null;

  const resetState = () => {
    setFileName('');
    setParsedSheets([]);
    setSheetMode('specific_tabs');
    setSelectedTabs([]);
    setSelectionFocus('tabs');
    setColumnOverrides(EMPTY_OVERRIDES);
    setShowColumnMapper(false);
    setRowSearch('');
    setSelectedKeys(new Set());
    setRemovedKeys(new Set());
    setErrorMsg('');
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleDownloadSampleTemplate = () => {
    const sampleRows = [
      {
        'كود المشكلة (اختياري)': '',
        'اسم العميل': 'شركة أمان للمدفوعات',
        'البريد الإلكتروني للعميل': 'support@client.com',
        'رقم هاتف العميل': '01000000000',
        'الوسم': defaultTags[0] || 'VIP Client',
        'الخدمة / النظام': 'بوابة الدفع الإلكتروني (Aman Pay)',
        'نوع المشكلة': categories[0]?.name || 'تقني / Technical',
        'وصف المشكلة': 'بطء في استجابة بوابة الدفع الإلكتروني عند الذروة',
        'الفريق المستلم': categories[0]?.assignedTeam || 'فريق الدعم البرمجي',
        'المسؤول الحالي': defaultOwnerName,
        'الإدارة المسؤولة (RC Owner)': 'إدارة التكامل والربط',
        'Department': 'Integration / Backoffice',
        'الأولوية': 'High',
        'الحالة': 'Open',
        'أُغلقت بواسطة (Closed By)': '',
        'تاريخ الفتح': new Date().toISOString().replace('T', ' ').slice(0, 19),
        'الخطوة القادمة': 'مراجعة السجلات مع فريق التكامل وإفادة العميل',
        'آخر إجراء': 'تم فتح التذكرة ومراجعة الطلب المبدئي',
        'ملاحظات المتابعة': 'متابعة دورية كل ساعة مع العميل',
        'جهة خارجية؟ (نعم/لا)': 'لا',
        'اسم الشركة / الجهة الخارجية': '',
        'صفة الجهة الخارجية': '',
        'هاتف الجهة الخارجية': '',
        'بريد الجهة الخارجية': '',
        'رقم التذكرة الخارجي': '',
        'ملاحظات الجهة الخارجية': '',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = Object.keys(sampleRows[0]).map((header) => ({
      wch: Math.max(header.length + 6, 22),
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Tickets');
    XLSX.writeFile(wb, 'Tickets_Import_Template.xlsx');
  };

  const selectAllFromSheets = (sheets: ParsedSheetEntry[]) => {
    const next = new Set<string>();
    sheets.forEach((s) => {
      s.rows.forEach((_, idx) => next.add(`${s.name}::${idx}`));
    });
    setSelectedKeys(next);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFileName(file.name);
    setErrorMsg('');
    setRemovedKeys(new Set());
    setColumnOverrides(EMPTY_OVERRIDES);
    setRowSearch('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        if (!data) {
          setErrorMsg(isEn ? 'Failed to read file.' : 'تعذر قراءة الملف.');
          return;
        }
        const wb = XLSX.read(data, { type: 'array' });
        if (!wb.SheetNames || wb.SheetNames.length === 0) {
          setErrorMsg(isEn ? 'No sheets found in workbook.' : 'لم يتم العثور على صفحات داخل الملف.');
          return;
        }

        const sheets: ParsedSheetEntry[] = wb.SheetNames.map((name) => {
          const ws = wb.Sheets[name];
          const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
          const nonEmptyRows = (rawRows || []).filter((row) =>
            Object.values(row).some((val) => String(val ?? '').trim() !== '')
          );
          const headerSet = new Set<string>();
          nonEmptyRows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
          return {
            name,
            headers: Array.from(headerSet),
            rows: nonEmptyRows,
          };
        });

        const nonEmptySheets = sheets.filter((s) => s.rows.length > 0);
        if (nonEmptySheets.length === 0) {
          setParsedSheets([]);
          setErrorMsg(isEn ? 'The uploaded workbook has no data rows.' : 'الملف المرفوع فارغ ولا يحتوي على صفوف بيانات.');
          return;
        }

        setParsedSheets(sheets);
        const initialTab = nonEmptySheets[0].name;
        setSheetMode('specific_tabs');
        setSelectedTabs([initialTab]);
        setSelectionFocus('tabs');
        setShowColumnMapper(false);
        selectAllFromSheets([nonEmptySheets[0]]);
      } catch (err: any) {
        setErrorMsg(
          isEn
            ? `Error parsing file: ${err?.message || 'Invalid format'}`
            : `حدث خطأ أثناء قراءة الملف: ${err?.message || 'صيغة غير مدعومة'}`
        );
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSwitchSheetMode = (mode: 'all_tabs' | 'specific_tabs') => {
    setSheetMode(mode);
    setSelectionFocus('tabs');
    if (mode === 'all_tabs') {
      const nonEmpty = parsedSheets.filter((s) => s.rows.length > 0);
      selectAllFromSheets(nonEmpty);
    } else {
      const nextTabs =
        selectedTabs.length > 0
          ? selectedTabs
          : parsedSheets.filter((s) => s.rows.length > 0).slice(0, 1).map((s) => s.name);
      setSelectedTabs(nextTabs);
      selectAllFromSheets(parsedSheets.filter((s) => nextTabs.includes(s.name)));
    }
  };

  const handleToggleTab = (tabName: string) => {
    setSheetMode('specific_tabs');
    setSelectedTabs((prev) => {
      const exists = prev.includes(tabName);
      const next = exists ? prev.filter((t) => t !== tabName) : [...prev, tabName];
      const nextSheets = parsedSheets.filter((s) => next.includes(s.name));
      selectAllFromSheets(nextSheets);
      return next;
    });
  };

  const handleToggleRow = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allFilteredSelected =
    filteredDrafts.length > 0 && filteredDrafts.every((d) => selectedKeys.has(d._key));

  const handleToggleAllFiltered = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredDrafts.forEach((d) => next.delete(d._key));
      } else {
        filteredDrafts.forEach((d) => next.add(d._key));
      }
      return next;
    });
  };

  const handleRemoveDraft = (key: string) => {
    setRemovedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const handleImportSubmit = () => {
    if (checkedDrafts.length === 0) return;
    const payload: ImportedTicketDraft[] = checkedDrafts.map(({ _key, _sheetName, ...rest }) => rest);
    onConfirmImport(payload, updateExistingById);
    resetState();
    onClose();
  };

  const nonEmptySheetsCount = parsedSheets.filter((s) => s.rows.length > 0).length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white dark:bg-[#02192D] border border-slate-200 dark:border-[#00B5C5]/25 rounded-3xl w-full max-w-[96vw] 2xl:max-w-[1440px] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#00B5C5]/20 flex items-center justify-between bg-slate-50 dark:bg-[#011322]/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {isEn ? 'Bulk Import Tickets from Excel / CSV' : 'رفع واستيراد شيت المشاكل دفعة واحدة (Excel / CSV)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-sky-100/70">
                {isEn
                  ? 'Smart auto-matching for Arabic & English columns (e.g. Ticket Created By → Owner), plus bottom tab & row picking.'
                  : 'يتعرف تلقائياً على أعمدة الشيت بالعربية والإنجليزية (مثل Ticket Created By ← المسؤول الحالي) مع اختيار التابات والصفوف'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* Upload Dropzone & Sample Template */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-50 dark:bg-[#011322]/70 border border-dashed border-slate-300 dark:border-[#00B5C5]/30 rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <Upload className="w-6 h-6 text-emerald-500 shrink-0" />
              <div>
                <p className="font-bold text-slate-800 dark:text-white">
                  {fileName
                    ? `${isEn ? 'Selected File:' : 'الملف المختار:'} ${fileName}`
                    : isEn
                    ? 'Choose an Excel (.xlsx / .xls) or CSV file'
                    : 'اختر ملف Excel (.xlsx / .xls) أو ملف CSV'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-sky-100/65">
                  {isEn
                    ? 'Template includes all New Ticket fields: Client, Service/System, Responsible Dept (RC Owner), Department, Next Step & more'
                    : 'النموذج يحتوي على جميع حقول فتح التذكرة: العميل، الخدمة/النظام، الإدارة المسؤولة (RC Owner)، القسم، الخطوة القادمة، والجهة الخارجية'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadSampleTemplate}
                className="px-3.5 py-2 bg-white dark:bg-[#04243D] hover:bg-slate-100 dark:hover:bg-[#073152] text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-[#00B5C5]/30 rounded-xl font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#0082B8] dark:text-[#69E8F0]" />
                <span>{isEn ? 'Download Full Ticket Template' : 'تحميل نموذج فتح التذكرة'}</span>
              </button>

              <label className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-emerald-600/20 whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{isEn ? 'Select Sheet File' : 'اختيار ملف الشيت'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Interactive Workbook Scope & Custom Selection Prompt */}
          {parsedSheets.length > 0 && (
            <div className="rounded-2xl border border-[#00518A]/20 dark:border-[#00B5C5]/30 bg-slate-50/90 dark:bg-[#03233B]/80 p-4 space-y-3.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 font-black text-[#003B66] dark:text-white text-xs sm:text-sm">
                    <Layers className="w-4 h-4 text-[#00B5C5] shrink-0" />
                    <span>
                      {isEn
                        ? `Found ${parsedSheets.length} sheet tab(s) — choose how to import`
                        : `تم العثور على (${parsedSheets.length}) تاب في الملف — تحب تستورد إزاي؟`}
                    </span>
                    {detectedCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        <Sparkles className="w-3 h-3 shrink-0" />
                        <span>
                          {isEn
                            ? `Auto-matched ${detectedCount} columns`
                            : `تم التعرف تلقائياً على ${detectedCount} عمود`}
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-sky-100/70">
                    {isEn
                      ? 'Pick all bottom tabs, select specific tab(s), or pick specific rows and columns.'
                      : 'اختر من التابات الموجودة تحت في الإكسل أو حدد صفوف وأعمدة معينة من داخل الشيت.'}
                  </p>
                </div>

                {/* Primary Choice Switch: Bottom Tabs vs Specific Pick */}
                <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white dark:bg-[#011322] border border-slate-200 dark:border-[#00B5C5]/25 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSwitchSheetMode('all_tabs')}
                    className={`px-3 py-1.5 rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      sheetMode === 'all_tabs' && selectionFocus === 'tabs'
                        ? 'bg-[#00518A] dark:bg-[#0082B8] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isEn ? `All Tabs (${nonEmptySheetsCount})` : `كل التابات (${nonEmptySheetsCount})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchSheetMode('specific_tabs')}
                    className={`px-3 py-1.5 rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      sheetMode === 'specific_tabs' && selectionFocus === 'tabs'
                        ? 'bg-[#00518A] dark:bg-[#0082B8] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isEn ? 'Choose Bottom Tabs' : 'اختيار من التابات السفلية'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectionFocus('custom');
                      setShowColumnMapper(true);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectionFocus === 'custom'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>{isEn ? 'Pick Specific Rows / Columns' : 'اختيار حاجة معينة من الشيت'}</span>
                  </button>
                </div>
              </div>

              {/* Bottom Excel Tabs Strip */}
              <div className="pt-2 border-t border-slate-200/80 dark:border-[#00B5C5]/20 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500 dark:text-sky-100/70 whitespace-nowrap">
                  {isEn ? 'Workbook Tabs:' : 'التابات الموجودة أسفل الشيت:'}
                </span>
                {parsedSheets.map((sheet) => {
                  const isActive =
                    sheetMode === 'all_tabs'
                      ? sheet.rows.length > 0
                      : selectedTabs.includes(sheet.name);
                  const isEmpty = sheet.rows.length === 0;
                  return (
                    <button
                      key={sheet.name}
                      type="button"
                      disabled={isEmpty}
                      onClick={() => handleToggleTab(sheet.name)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                        isEmpty
                          ? 'opacity-45 cursor-not-allowed bg-slate-100 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-400'
                          : isActive
                          ? 'bg-[#00518A]/12 dark:bg-[#00B5C5]/20 border-[#00518A]/40 dark:border-[#00B5C5]/60 text-[#003B66] dark:text-[#69E8F0] cursor-pointer'
                          : 'bg-white dark:bg-[#011322] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#00B5C5]/50 cursor-pointer'
                      }`}
                    >
                      {isActive && !isEmpty ? (
                        <CheckSquare className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span>{sheet.name}</span>
                      <span className="font-mono tabular-nums text-[10px] opacity-80">
                        ({sheet.rows.length})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Custom Selection Controls: Filter Rows + Optional Column Picker */}
              <div className="pt-2 border-t border-slate-200/80 dark:border-[#00B5C5]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={rowSearch}
                    onChange={(e) => setRowSearch(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Search rows inside selected sheet(s)...'
                        : 'ابحث داخل الصفوف لاختيار مشاكل معينة...'
                    }
                    className="w-full ps-8 pe-3 py-1.5 rounded-xl bg-white dark:bg-[#011322] border border-slate-200 dark:border-[#00B5C5]/25 text-xs text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00B5C5]/40"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleAllFiltered}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#011322] border border-slate-200 dark:border-[#00B5C5]/25 text-[11px] font-bold text-slate-700 dark:text-sky-100 hover:bg-slate-100 dark:hover:bg-[#04243D] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Filter className="w-3.5 h-3.5 text-[#00B5C5]" />
                    <span>
                      {allFilteredSelected
                        ? isEn
                          ? 'Uncheck Shown Rows'
                          : 'إلغاء تحديد الظاهر'
                        : isEn
                        ? 'Check All Shown Rows'
                        : 'تحديد كل الصفوف الظاهرة'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowColumnMapper((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      showColumnMapper
                        ? 'bg-[#00518A] text-white border-[#00518A]'
                        : 'bg-white dark:bg-[#011322] border-slate-200 dark:border-[#00B5C5]/25 text-slate-700 dark:text-sky-100 hover:bg-slate-100 dark:hover:bg-[#04243D]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Choose / Review Columns' : 'مراجعة وتعديل ربط الأعمدة'}</span>
                  </button>
                </div>
              </div>

              {/* Optional Column Mapper showing auto-detected header per field */}
              {showColumnMapper && availableHeaders.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 pt-2 border-t border-slate-200/80 dark:border-[#00B5C5]/20">
                  {(
                    [
                      { key: 'client', label: isEn ? 'Client Name' : 'اسم العميل' },
                      { key: 'clientPhone', label: isEn ? 'Client Phone' : 'هاتف العميل' },
                      { key: 'clientEmail', label: isEn ? 'Client Email' : 'بريد العميل' },
                      { key: 'tag', label: isEn ? 'Tag' : 'الوسم' },
                      { key: 'serviceSystem', label: isEn ? 'Service / System' : 'الخدمة / النظام' },
                      { key: 'type', label: isEn ? 'Issue Type' : 'نوع المشكلة' },
                      { key: 'desc', label: isEn ? 'Description' : 'وصف المشكلة' },
                      { key: 'assigned', label: isEn ? 'Assigned Team' : 'الفريق المستلم' },
                      { key: 'owner', label: isEn ? 'Current Owner' : 'المسؤول الحالي' },
                      {
                        key: 'rcOwner',
                        label: isEn ? 'Responsible Dept (RC Owner)' : 'الإدارة المسؤولة (RC Owner)',
                      },
                      { key: 'rcDepartment', label: 'Department' },
                      { key: 'priority', label: isEn ? 'Priority' : 'الأولوية' },
                      { key: 'status', label: isEn ? 'Status' : 'الحالة' },
                      { key: 'closedBy', label: isEn ? 'Closed By' : 'أُغلقت بواسطة' },
                      { key: 'createdAt', label: isEn ? 'Created Date' : 'تاريخ الفتح' },
                      { key: 'nextStep', label: isEn ? 'Next Step' : 'الخطوة القادمة' },
                      { key: 'lastAction', label: isEn ? 'Last Action' : 'آخر إجراء' },
                      { key: 'notes', label: isEn ? 'Notes' : 'ملاحظات المتابعة' },
                      { key: 'id', label: isEn ? 'Ticket ID' : 'كود المشكلة' },
                    ] as const
                  ).map((field) => {
                    const autoMatched = detectedColumns[field.key];
                    return (
                      <label key={field.key} className="space-y-1">
                        <span className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/75 truncate" title={field.label}>
                          {field.label}
                        </span>
                        <select
                          value={columnOverrides[field.key]}
                          onChange={(e) =>
                            setColumnOverrides((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className={`w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#011322] border text-[11px] font-semibold text-slate-800 dark:text-white focus:outline-none ${
                            autoMatched || columnOverrides[field.key]
                              ? 'border-emerald-500/45 dark:border-emerald-400/45'
                              : 'border-slate-200 dark:border-[#00B5C5]/30'
                          }`}
                        >
                          <option value="">
                            {autoMatched
                              ? `${isEn ? 'Auto' : 'تلقائي'} ← ${autoMatched}`
                              : isEn
                              ? 'Auto (Not Found)'
                              : 'تلقائي (غير موجود)'}
                          </option>
                          {availableHeaders.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {parsedSheets.length > 0 && activeSheets.length === 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-bold text-center">
              {isEn
                ? 'Select at least one non-empty tab above to preview and import tickets.'
                : 'اختر تاباً واحداً على الأقل من التابات الموجودة بالأعلى لمعاينة المشاكل واستيرادها.'}
            </div>
          )}

          {allDrafts.length > 0 && (
            <>
              {!columnOverrides.createdAt && !detectedColumns.createdAt && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-700 dark:text-amber-300 font-bold flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {isEn
                        ? 'No "Created Date" column was auto-detected — tickets without a date will use today\'s date. Open column mapping to pick your date column manually.'
                        : 'لم يتم التعرف تلقائياً على عمود "تاريخ الفتح" — سيتم استخدام تاريخ اليوم إن لم يُحدد. اضغط لربط عمود التاريخ يدوياً.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowColumnMapper(true)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-[11px] font-black cursor-pointer whitespace-nowrap"
                  >
                    {isEn ? 'Map Date Column' : 'تحديد عمود التاريخ'}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="tabular-nums">
                    {isEn
                      ? `Selected ${checkedDrafts.length} of ${allDrafts.length} rows ready to import`
                      : `تم تحديد ${checkedDrafts.length} من أصل ${allDrafts.length} مشكلة جاهزة للاستيراد`}
                  </span>
                </div>

                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateExistingById}
                    onChange={(e) => setUpdateExistingById(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>
                    {isEn
                      ? 'Update existing tickets if ID matches (avoid duplicates)'
                      : 'تحديث التذاكر الحالية إذا تطابق كود المشكلة (منع التكرار)'}
                  </span>
                </label>
              </div>

              <div className="border border-slate-200 dark:border-[#00B5C5]/25 rounded-2xl overflow-hidden bg-white dark:bg-[#02192D]">
                <div className="max-h-80 overflow-auto">
                  <table className="w-full min-w-[1040px] table-fixed text-xs text-start border-collapse">
                    <thead className="bg-slate-100/95 dark:bg-[#011322] text-slate-600 dark:text-sky-100/85 font-bold sticky top-0 z-10 border-b border-slate-200 dark:border-[#00B5C5]/25">
                      <tr className="divide-x rtl:divide-x-reverse divide-slate-200/80 dark:divide-[#00B5C5]/15">
                        <th className="px-2 py-2.5 text-center w-9 whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={allFilteredSelected}
                            onChange={handleToggleAllFiltered}
                            className="accent-emerald-600 cursor-pointer"
                            title={isEn ? 'Select / Deselect All Shown' : 'تحديد / إلغاء تحديد الكل'}
                          />
                        </th>
                        <th className="px-2.5 py-2.5 text-start w-[78px] whitespace-nowrap"># / الكود</th>
                        {activeSheets.length > 1 && (
                          <th className="px-2.5 py-2.5 text-start w-[88px] whitespace-nowrap">
                            {isEn ? 'Tab' : 'التاب'}
                          </th>
                        )}
                        <th className="px-2.5 py-2.5 text-start w-[150px] whitespace-nowrap">
                          {isEn ? 'Client & Service' : 'العميل والخدمة'}
                        </th>
                        <th className="px-2.5 py-2.5 text-start w-auto whitespace-nowrap">
                          {isEn ? 'Description & Next Step' : 'الوصف والخطوة القادمة'}
                        </th>
                        <th className="px-2.5 py-2.5 text-start w-[125px] whitespace-nowrap">
                          {isEn ? 'Type & Team' : 'التصنيف والفريق'}
                        </th>
                        <th
                          className="px-2.5 py-2.5 text-start w-[112px] whitespace-nowrap"
                          title={isEn ? 'Opened By / Current Owner' : 'فاتح التذكرة / المسؤول الحالي'}
                        >
                          {isEn ? 'Opened By' : 'فاتح التذكرة'}
                        </th>
                        <th
                          className="px-2.5 py-2.5 text-start w-[112px] whitespace-nowrap"
                          title={isEn ? 'Closed By' : 'أُغلقت بواسطة (Closed By)'}
                        >
                          {isEn ? 'Closed By' : 'أُغلقت بواسطة'}
                        </th>
                        <th
                          className="px-2.5 py-2.5 text-start w-[135px] whitespace-nowrap"
                          title={isEn ? 'Responsible Dept (RC Owner) / Department' : 'الإدارة المسؤولة (RC Owner) / القسم'}
                        >
                          {isEn ? 'Dept & RC Owner' : 'الإدارة / القسم'}
                        </th>
                        <th className="px-2.5 py-2.5 text-start w-[108px] whitespace-nowrap">
                          {isEn ? 'Created Date' : 'تاريخ الفتح'}
                        </th>
                        <th className="px-2.5 py-2.5 text-start w-[92px] whitespace-nowrap">
                          {isEn ? 'Priority / Status' : 'الأولوية / الحالة'}
                        </th>
                        <th className="px-2 py-2.5 text-center w-11 whitespace-nowrap">
                          {isEn ? 'Del' : 'حذف'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-[#00B5C5]/15 text-slate-700 dark:text-slate-200">
                      {filteredDrafts.map((d, idx) => {
                        const isChecked = selectedKeys.has(d._key);
                        return (
                          <tr
                            key={d._key}
                            onClick={() => handleToggleRow(d._key)}
                            className={`divide-x rtl:divide-x-reverse divide-slate-200/60 dark:divide-[#00B5C5]/10 cursor-pointer transition-colors align-top ${
                              isChecked
                                ? 'bg-emerald-500/[0.04] hover:bg-emerald-500/[0.08]'
                                : 'opacity-55 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="px-2 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleRow(d._key)}
                                className="accent-emerald-600 cursor-pointer"
                              />
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap overflow-hidden">
                              <div className="font-mono tabular-nums text-[10px] text-slate-400">
                                #{idx + 1}
                              </div>
                              <div className="font-mono font-bold text-[#0082B8] dark:text-[#69E8F0] truncate">
                                {d.id || 'Auto'}
                              </div>
                            </td>
                            {activeSheets.length > 1 && (
                              <td className="px-2.5 py-2 font-semibold text-[#0082B8] dark:text-[#69E8F0] truncate" title={d._sheetName}>
                                {d._sheetName}
                              </td>
                            )}
                            <td className="px-2.5 py-2 overflow-hidden">
                              <div className="font-bold text-slate-900 dark:text-white truncate" title={d.client}>
                                {d.client}
                              </div>
                              <div
                                className="text-[11px] text-slate-500 dark:text-sky-100/70 truncate mt-0.5"
                                title={d.serviceSystem || ''}
                              >
                                {d.serviceSystem || '—'}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 overflow-hidden">
                              <div className="truncate font-medium" title={d.desc}>
                                {d.desc}
                              </div>
                              {d.nextStep && (
                                <div
                                  className="text-[11px] text-[#0082B8] dark:text-[#69E8F0]/90 truncate mt-0.5"
                                  title={d.nextStep}
                                >
                                  {isEn ? 'Next:' : 'القادمة:'} {d.nextStep}
                                </div>
                              )}
                            </td>
                            <td className="px-2.5 py-2 overflow-hidden">
                              <div className="font-medium truncate" title={d.type}>{d.type}</div>
                              <div className="text-[11px] text-slate-500 dark:text-sky-100/65 truncate mt-0.5" title={d.assigned}>
                                {d.assigned}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 overflow-hidden">
                              <span className="block font-semibold text-slate-800 dark:text-white truncate" title={d.owner}>
                                {d.owner}
                              </span>
                            </td>
                            <td className="px-2.5 py-2 overflow-hidden">
                              {d.closedBy ? (
                                <span className="block font-semibold text-emerald-600 dark:text-emerald-400 truncate" title={d.closedBy}>
                                  {d.closedBy}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-600">—</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 overflow-hidden">
                              <div className="font-medium text-slate-700 dark:text-slate-200 truncate" title={d.rcOwner || ''}>
                                {d.rcOwner || '—'}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-sky-100/65 truncate mt-0.5" title={d.rcDepartment || ''}>
                                {d.rcDepartment || '—'}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 overflow-hidden whitespace-nowrap">
                              {d.createdAt ? (
                                (() => {
                                  const dt = new Date(d.createdAt);
                                  if (isNaN(dt.getTime())) {
                                    return (
                                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                        {isEn ? 'Today' : 'تاريخ اليوم'}
                                      </span>
                                    );
                                  }
                                  return (
                                    <div className="leading-tight tabular-nums">
                                      <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                        {dt.toLocaleDateString(isEn ? 'en-GB' : 'ar-EG', {
                                          year: 'numeric',
                                          month: '2-digit',
                                          day: '2-digit',
                                        })}
                                      </div>
                                      <div className="text-[10px] text-slate-500 dark:text-sky-100/65 mt-0.5">
                                        {dt.toLocaleTimeString(isEn ? 'en-US' : 'ar-EG', {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })}
                                      </div>
                                    </div>
                                  );
                                })()
                              ) : (
                                <span
                                  className="text-[10px] font-bold text-amber-600 dark:text-amber-400"
                                  title={isEn ? 'No opening date parsed — will use today' : 'لم يُقرأ تاريخ — سيُستخدم تاريخ اليوم'}
                                >
                                  {isEn ? 'Today (no date)' : 'تاريخ اليوم'}
                                </span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 overflow-hidden">
                              <div className="font-bold truncate">{d.priority}</div>
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-sky-100/75 truncate mt-0.5">
                                {d.status}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleRemoveDraft(d._key)}
                                className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                                title={isEn ? 'Remove row' : 'إزالة الصف'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-[#00B5C5]/20 flex items-center justify-end gap-3 bg-slate-50 dark:bg-[#011322]/90">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isEn ? 'Cancel' : 'إلغاء'}
          </button>
          <button
            type="button"
            disabled={checkedDrafts.length === 0}
            onClick={handleImportSubmit}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs font-black transition shadow-lg shadow-emerald-600/25 flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span className="tabular-nums">
              {isEn
                ? `Import ${checkedDrafts.length} Selected Tickets`
                : `تأكيد واستيراد (${checkedDrafts.length}) مشكلة محددة`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
