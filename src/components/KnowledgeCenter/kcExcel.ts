import * as XLSX from 'xlsx';
import {
  KcApprovalStatus,
  KcCategory,
  KcCategoryType,
  KcItem,
  KcSubcategory,
} from '../../types/knowledge';

export interface KcExcelFieldDef {
  key: string;
  labelEn: string;
  labelAr: string;
  required?: boolean;
  aliases: string[];
}

const COMMON_TAIL_FIELDS: KcExcelFieldDef[] = [
  {
    key: 'owner',
    labelEn: 'Content Owner',
    labelAr: 'مالك المحتوى',
    aliases: ['owner', 'content owner', 'مالك المحتوى', 'المسؤول', 'المالك', 'مسؤول المحتوى'],
  },
  {
    key: 'version',
    labelEn: 'Version',
    labelAr: 'الإصدار',
    aliases: ['version', 'ver', 'الإصدار', 'النسخة', 'رقم الإصدار'],
  },
  {
    key: 'reviewDate',
    labelEn: 'Review Date (YYYY-MM-DD)',
    labelAr: 'تاريخ المراجعة',
    aliases: ['review date', 'review', 'تاريخ المراجعة', 'موعد المراجعة'],
  },
  {
    key: 'tags',
    labelEn: 'Tags (comma separated)',
    labelAr: 'الوسوم (مفصولة بفاصلة)',
    aliases: ['tags', 'tag', 'keywords', 'الوسوم', 'كلمات مفتاحية', 'وسوم'],
  },
];

export function getExcelFieldsForCategory(type: KcCategoryType): KcExcelFieldDef[] {
  const titleField: KcExcelFieldDef = {
    key: 'title',
    labelEn:
      type === 'systems'
        ? 'System Name'
        : type === 'contacts'
        ? 'Contact Name'
        : type === 'procedures'
        ? 'Procedure Title'
        : 'Title',
    labelAr:
      type === 'systems'
        ? 'اسم النظام'
        : type === 'contacts'
        ? 'اسم جهة الاتصال'
        : type === 'procedures'
        ? 'عنوان الإجراء'
        : 'العنوان',
    required: true,
    aliases: [
      'title',
      'name',
      'system name',
      'system',
      'contact name',
      'contact',
      'procedure title',
      'procedure',
      'subject',
      'العنوان',
      'الاسم',
      'اسم النظام',
      'النظام',
      'اسم جهة الاتصال',
      'جهة الاتصال',
      'عنوان الإجراء',
      'الإجراء',
    ],
  };

  const summaryField: KcExcelFieldDef = {
    key: 'summary',
    labelEn: 'Description / Summary',
    labelAr: 'الوصف / الملخص',
    aliases: ['summary', 'description', 'desc', 'details', 'الوصف', 'الملخص', 'نبذة', 'الشرح'],
  };

  const subcategoryField: KcExcelFieldDef = {
    key: 'subcategoryName',
    labelEn: 'Subcategory',
    labelAr: 'القسم الفرعي',
    aliases: ['subcategory', 'sub category', 'group', 'category', 'القسم الفرعي', 'التصنيف الفرعي', 'المجموعة', 'الفئة'],
  };

  let specific: KcExcelFieldDef[] = [];

  if (type === 'systems') {
    specific = [
      { key: 'systemUrl', labelEn: 'System URL', labelAr: 'الرابط الرئيسي', aliases: ['system url', 'url', 'link', 'website', 'الرابط', 'الرابط الرئيسي', 'رابط النظام'] },
      { key: 'prodUrl', labelEn: 'Production URL', labelAr: 'رابط الإنتاج (Prod)', aliases: ['prod url', 'production url', 'prod', 'production', 'رابط الإنتاج', 'انتاج'] },
      { key: 'uatUrl', labelEn: 'UAT URL', labelAr: 'رابط الاختبار (UAT)', aliases: ['uat url', 'uat', 'test url', 'staging', 'رابط الاختبار'] },
      { key: 'drUrl', labelEn: 'DR URL', labelAr: 'رابط الطوارئ (DR)', aliases: ['dr url', 'dr', 'disaster recovery', 'رابط الطوارئ'] },
      { key: 'systemOwner', labelEn: 'System Owner', labelAr: 'مالك النظام', aliases: ['system owner', 'مالك النظام'] },
      { key: 'responsibleTeam', labelEn: 'Responsible Team', labelAr: 'الفريق المسؤول', aliases: ['responsible team', 'team', 'الفريق المسؤول', 'الفريق'] },
      { key: 'supportContact', labelEn: 'Support Contact', labelAr: 'جهة الدعم', aliases: ['support contact', 'support', 'جهة الدعم', 'الدعم'] },
      { key: 'escalationContact', labelEn: 'Escalation Contact', labelAr: 'جهة التصعيد', aliases: ['escalation contact', 'escalation', 'جهة التصعيد', 'التصعيد'] },
      { key: 'notes', labelEn: 'Important Notes', labelAr: 'ملاحظات هامة', aliases: ['notes', 'note', 'important notes', 'ملاحظات', 'ملاحظات هامة'] },
    ];
  } else if (type === 'contacts') {
    specific = [
      { key: 'department', labelEn: 'Department / Team', labelAr: 'الإدارة / الفريق', aliases: ['department', 'dept', 'team', 'الإدارة', 'الفريق', 'القسم'] },
      { key: 'jobTitle', labelEn: 'Job Title', labelAr: 'المسمى الوظيفي', aliases: ['job title', 'role', 'position', 'title job', 'المسمى الوظيفي', 'الوظيفة', 'الدور'] },
      { key: 'email', labelEn: 'Email Address', labelAr: 'البريد الإلكتروني', aliases: ['email', 'e-mail', 'mail', 'email address', 'البريد', 'البريد الإلكتروني', 'ايميل'] },
      { key: 'phone', labelEn: 'Phone Number', labelAr: 'رقم الهاتف', aliases: ['phone', 'mobile', 'tel', 'number', 'extension', 'ext', 'الهاتف', 'رقم الهاتف', 'الموبايل', 'التليفون', 'رقم التواصل'] },
      { key: 'areaOfResponsibility', labelEn: 'Area of Responsibility', labelAr: 'نطاق المسؤولية', aliases: ['area of responsibility', 'responsibility', 'scope', 'نطاق المسؤولية', 'المسؤولية'] },
      { key: 'requestTypesHandled', labelEn: 'Requests Handled', labelAr: 'الطلبات المعالجة', aliases: ['requests handled', 'types of requests handled', 'requests', 'الطلبات', 'أنواع الطلبات', 'الطلبات المعالجة'] },
      { key: 'escalationContact', labelEn: 'Escalation Contact', labelAr: 'جهة التصعيد', aliases: ['escalation contact', 'escalation', 'جهة التصعيد', 'التصعيد'] },
      { key: 'alternativeContact', labelEn: 'Alternative Contact', labelAr: 'جهة اتصال بديلة', aliases: ['alternative contact', 'backup', 'alt contact', 'بديل', 'جهة اتصال بديلة'] },
    ];
  } else if (type === 'procedures') {
    specific = [
      { key: 'steps', labelEn: 'Steps (separate by | or new line)', labelAr: 'الخطوات (افصل بـ | أو سطر جديد)', aliases: ['steps', 'step-by-step', 'instructions', 'procedure steps', 'الخطوات', 'خطوات التنفيذ', 'التعليمات'] },
      { key: 'responsibleTeam', labelEn: 'Responsible Team', labelAr: 'الفريق المسؤول', aliases: ['responsible team', 'team', 'الفريق المسؤول', 'الفريق'] },
      { key: 'notes', labelEn: 'Related Systems / Notes', labelAr: 'الأنظمة المرتبطة / ملاحظات', aliases: ['related systems', 'systems', 'notes', 'الأنظمة المرتبطة', 'ملاحظات'] },
    ];
  } else if (type === 'references') {
    specific = [
      { key: 'referenceType', labelEn: 'Reference Type', labelAr: 'نوع المرجع', aliases: ['reference type', 'type', 'نوع المرجع', 'النوع'] },
      { key: 'code', labelEn: 'Code / Key', labelAr: 'الكود / الرمز', aliases: ['code', 'error code', 'status code', 'key', 'الكود', 'الرمز', 'كود الخطأ'] },
      { key: 'meaning', labelEn: 'Meaning / Explanation', labelAr: 'المعنى / التفسير', aliases: ['meaning', 'explanation', 'message', 'المعنى', 'التفسير', 'الرسالة'] },
      { key: 'recommendedAction', labelEn: 'Recommended Action', labelAr: 'الإجراء المطلوب', aliases: ['recommended action', 'action', 'resolution', 'solution', 'الإجراء', 'الإجراء المطلوب', 'الحل'] },
      { key: 'sqlQuery', labelEn: 'Approved SQL Query', labelAr: 'استعلام SQL معتمد', aliases: ['sql', 'sql query', 'query', 'استعلام sql', 'استعلام'] },
    ];
  } else if (type === 'templates') {
    specific = [
      { key: 'templateType', labelEn: 'Template Type', labelAr: 'نوع القالب', aliases: ['template type', 'type', 'نوع القالب', 'النوع'] },
      { key: 'fileName', labelEn: 'File Name', labelAr: 'اسم الملف', aliases: ['file name', 'filename', 'file', 'اسم الملف', 'الملف'] },
      { key: 'bodyContent', labelEn: 'Template Text / Content', labelAr: 'نص القالب / المحتوى', aliases: ['content', 'body', 'template text', 'text', 'النص', 'المحتوى', 'نص القالب'] },
    ];
  } else if (type === 'announcements') {
    specific = [
      { key: 'announcementType', labelEn: 'Announcement Type', labelAr: 'نوع الإعلان', aliases: ['announcement type', 'type', 'نوع الإعلان', 'النوع'] },
      { key: 'priority', labelEn: 'Priority (Normal / Important / Urgent)', labelAr: 'الأولوية (Normal / Important / Urgent)', aliases: ['priority', 'الأولوية', 'الأهمية'] },
      { key: 'publicationDate', labelEn: 'Publication Date (YYYY-MM-DD)', labelAr: 'تاريخ النشر', aliases: ['publication date', 'date', 'published', 'تاريخ النشر', 'التاريخ'] },
    ];
  } else {
    specific = [
      { key: 'customBody', labelEn: 'Detailed Content', labelAr: 'المحتوى التفصيلي', aliases: ['content', 'body', 'custom body', 'notes', 'المحتوى', 'التفاصيل', 'المحتوى التفصيلي', 'ملاحظات'] },
    ];
  }

  return [titleField, summaryField, subcategoryField, ...specific, ...COMMON_TAIL_FIELDS];
}

function normalizeHeader(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[_/\\\-()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function autoMapHeaders(headers: string[], categoryType: KcCategoryType): Record<string, string> {
  const fields = getExcelFieldsForCategory(categoryType);
  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  for (const field of fields) {
    const candidates = [field.labelEn, field.labelAr, field.key, ...field.aliases].map(normalizeHeader);
    let matched = '';
    // Exact normalized match first
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const nh = normalizeHeader(h);
      if (!nh) continue;
      if (candidates.includes(nh)) {
        matched = h;
        break;
      }
    }
    // Partial contains match fallback
    if (!matched) {
      for (const h of headers) {
        if (usedHeaders.has(h)) continue;
        const nh = normalizeHeader(h);
        if (!nh || nh.length < 2) continue;
        if (candidates.some((c) => c.length >= 3 && (nh.includes(c) || c.includes(nh)))) {
          matched = h;
          break;
        }
      }
    }
    if (matched) {
      mapping[field.key] = matched;
      usedHeaders.add(matched);
    }
  }
  return mapping;
}

export async function readExcelWorkbook(file: File): Promise<{ workbook: XLSX.WorkBook; sheetNames: string[] }> {
  const buf = await file.arrayBuffer();
  const workbook = XLSX.read(buf, { type: 'array', cellDates: true });
  return { workbook, sheetNames: workbook.SheetNames || [] };
}

export function extractSheetRows(
  workbook: XLSX.WorkBook,
  sheetName: string
): { headers: string[]; rows: Record<string, string>[] } {
  const ws = workbook.Sheets[sheetName];
  if (!ws) return { headers: [], rows: [] };
  const raw = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
  const headerSet = new Set<string>();
  const rows = raw.map((r) => {
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) {
      const ck = String(k || '').trim();
      if (!ck || ck.startsWith('__EMPTY')) {
        if (String(v ?? '').trim()) {
          headerSet.add(ck);
          cleaned[ck] = formatExcelCellValue(v);
        }
        continue;
      }
      headerSet.add(ck);
      cleaned[ck] = formatExcelCellValue(v);
    }
    return cleaned;
  });
  return { headers: Array.from(headerSet), rows };
}

function formatExcelCellValue(v: any): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

export function normalizePriority(val: string): 'Normal' | 'Important' | 'Urgent' {
  const low = String(val || '').toLowerCase();
  if (low.includes('urgent') || low.includes('عاجل') || low.includes('high') || low.includes('حرج')) return 'Urgent';
  if (low.includes('important') || low.includes('مهم') || low.includes('medium')) return 'Important';
  return 'Normal';
}

export function convertRowsToKcItems(
  rows: Record<string, string>[],
  mapping: Record<string, string>,
  category: KcCategory,
  options: {
    defaultSubcategoryId?: string;
    subcategories: KcSubcategory[];
    currentUserName: string;
    defaultApprovalStatus: KcApprovalStatus;
  }
): { items: KcItem[]; skippedCount: number } {
  const now = new Date().toISOString();
  const items: KcItem[] = [];
  let skippedCount = 0;

  const getVal = (row: Record<string, string>, fieldKey: string): string => {
    const col = mapping[fieldKey];
    if (!col) return '';
    return String(row[col] ?? '').trim();
  };

  const catSubs = options.subcategories.filter((s) => s.categoryId === category.id);

  rows.forEach((row, idx) => {
    const title = getVal(row, 'title');
    if (!title) {
      skippedCount += 1;
      return;
    }

    const summary = getVal(row, 'summary');
    const subName = getVal(row, 'subcategoryName');
    let subcategoryId = options.defaultSubcategoryId || undefined;
    if (subName) {
      const matchedSub = catSubs.find(
        (s) =>
          s.nameEn.toLowerCase() === subName.toLowerCase() ||
          s.nameAr.toLowerCase() === subName.toLowerCase()
      );
      if (matchedSub) subcategoryId = matchedSub.id;
    }

    const owner = getVal(row, 'owner') || options.currentUserName;
    const version = getVal(row, 'version') || '1.0';
    const reviewDate = getVal(row, 'reviewDate') || undefined;
    const tagsRaw = getVal(row, 'tags');
    const tags = tagsRaw
      ? tagsRaw
          .split(/[,،;]/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const details: KcItem['details'] = {};

    if (category.type === 'systems') {
      details.systemUrl = getVal(row, 'systemUrl') || undefined;
      details.prodUrl = getVal(row, 'prodUrl') || undefined;
      details.uatUrl = getVal(row, 'uatUrl') || undefined;
      details.drUrl = getVal(row, 'drUrl') || undefined;
      details.systemOwner = getVal(row, 'systemOwner') || undefined;
      details.responsibleTeam = getVal(row, 'responsibleTeam') || undefined;
      details.supportContact = getVal(row, 'supportContact') || undefined;
      details.escalationContact = getVal(row, 'escalationContact') || undefined;
      details.notes = getVal(row, 'notes') || undefined;
    } else if (category.type === 'contacts') {
      details.department = getVal(row, 'department') || undefined;
      details.jobTitle = getVal(row, 'jobTitle') || undefined;
      details.email = getVal(row, 'email') || undefined;
      details.phone = getVal(row, 'phone') || undefined;
      details.areaOfResponsibility = getVal(row, 'areaOfResponsibility') || undefined;
      details.requestTypesHandled = getVal(row, 'requestTypesHandled') || undefined;
      details.escalationContact = getVal(row, 'escalationContact') || undefined;
      details.alternativeContact = getVal(row, 'alternativeContact') || undefined;
    } else if (category.type === 'procedures') {
      const stepsRaw = getVal(row, 'steps');
      details.steps = stepsRaw
        ? stepsRaw
            .split(/\r?\n|\|/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      details.responsibleTeam = getVal(row, 'responsibleTeam') || undefined;
      details.notes = getVal(row, 'notes') || undefined;
    } else if (category.type === 'references') {
      details.referenceType = (getVal(row, 'referenceType') as any) || 'General';
      details.code = getVal(row, 'code') || undefined;
      details.meaning = getVal(row, 'meaning') || undefined;
      details.recommendedAction = getVal(row, 'recommendedAction') || undefined;
      details.sqlQuery = getVal(row, 'sqlQuery') || undefined;
    } else if (category.type === 'templates') {
      details.templateType = (getVal(row, 'templateType') as any) || 'Standard Form';
      details.fileName = getVal(row, 'fileName') || undefined;
      details.bodyContent = getVal(row, 'bodyContent') || undefined;
    } else if (category.type === 'announcements') {
      details.announcementType = (getVal(row, 'announcementType') as any) || 'Operational Instruction';
      details.publicationDate = getVal(row, 'publicationDate') || now.slice(0, 10);
    } else {
      details.customBody = getVal(row, 'customBody') || undefined;
    }

    const priority = category.type === 'announcements' ? normalizePriority(getVal(row, 'priority')) : undefined;

    items.push({
      id: `kci-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      categoryId: category.id,
      subcategoryId,
      itemType: category.type,
      title,
      summary,
      active: true,
      approvalStatus: options.defaultApprovalStatus,
      priority,
      owner,
      reviewDate,
      version,
      tags,
      attachments: [],
      relatedLinks: [],
      details,
      versionHistory: [
        {
          version,
          updatedAt: now,
          updatedBy: options.currentUserName,
          note: 'Imported from Excel sheet',
        },
      ],
      createdBy: options.currentUserName,
      updatedBy: options.currentUserName,
      createdAt: now,
      updatedAt: now,
    });
  });

  return { items, skippedCount };
}

export function downloadCategoryExcelTemplate(category: KcCategory, isEn: boolean) {
  const fields = getExcelFieldsForCategory(category.type);
  const headers = fields.map((f) => (isEn ? f.labelEn : f.labelAr));
  const wsData = XLSX.utils.aoa_to_sheet([headers]);
  wsData['!cols'] = headers.map((h) => ({ wch: Math.max(20, Math.min(36, h.length + 6)) }));

  const guideRows = fields.map((f) => ({
    [isEn ? 'Column Header' : 'اسم العمود']: isEn ? f.labelEn : f.labelAr,
    [isEn ? 'English Name' : 'الاسم بالإنجليزية']: f.labelEn,
    [isEn ? 'Required' : 'مطلوب']: f.required ? (isEn ? 'Yes' : 'نعم') : isEn ? 'Optional' : 'اختياري',
  }));
  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 30 }, { wch: 30 }, { wch: 14 }];

  const wb = XLSX.utils.book_new();
  const safeSheetName = (isEn ? category.nameEn : category.nameAr).replace(/[\\/?*[\]:]/g, '').slice(0, 28) || 'Data';
  XLSX.utils.book_append_sheet(wb, wsData, safeSheetName);
  XLSX.utils.book_append_sheet(wb, wsGuide, isEn ? 'Instructions' : 'التعليمات');
  XLSX.writeFile(wb, `KC_Template_${category.slug || category.type}.xlsx`);
}

export function exportCategoryItemsToExcel(
  category: KcCategory,
  items: KcItem[],
  subcategories: KcSubcategory[],
  isEn: boolean
) {
  const fields = getExcelFieldsForCategory(category.type);
  const subMap = new Map(subcategories.map((s) => [s.id, isEn ? s.nameEn : s.nameAr]));

  const rows = items.map((item) => {
    const d = item.details || {};
    const out: Record<string, string> = {};
    for (const f of fields) {
      const header = isEn ? f.labelEn : f.labelAr;
      switch (f.key) {
        case 'title': out[header] = item.title || ''; break;
        case 'summary': out[header] = item.summary || ''; break;
        case 'subcategoryName': out[header] = item.subcategoryId ? subMap.get(item.subcategoryId) || '' : ''; break;
        case 'owner': out[header] = item.owner || ''; break;
        case 'version': out[header] = item.version || ''; break;
        case 'reviewDate': out[header] = item.reviewDate || ''; break;
        case 'tags': out[header] = (item.tags || []).join(', '); break;
        case 'steps': out[header] = (d.steps || []).join(' | '); break;
        case 'priority': out[header] = item.priority || ''; break;
        default: out[header] = String((d as Record<string, any>)[f.key] ?? ''); break;
      }
    }
    return out;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = fields.map((f) => ({ wch: Math.max(20, f.labelEn.length + 6) }));
  const wb = XLSX.utils.book_new();
  const safeSheetName = (isEn ? category.nameEn : category.nameAr).replace(/[\\/?*[\]:]/g, '').slice(0, 28) || 'Export';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  XLSX.writeFile(wb, `KC_${category.slug || category.type}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
