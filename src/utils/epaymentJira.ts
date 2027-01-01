import * as XLSX from 'xlsx';
import { EpaymentJiraStream, EpaymentJiraTicket } from '../types';

export const JIRA_STREAMS: EpaymentJiraStream[] = ['E-Payment', 'Acceptance', 'Both'];

export const JIRA_ISSUE_TYPES = [
  'Bug',
  'Incident',
  'Task',
  'Story',
  'Service Request',
  'Change',
  'Sub-task',
  'Investigation',
];

export const JIRA_STATUSES = [
  'Open',
  'To Do',
  'In Progress',
  'Waiting for Support',
  'Waiting for Vendor',
  'Blocked',
  'QA / UAT',
  'Resolved',
  'Closed',
  'Done',
];

export const JIRA_PRIORITIES = [
  'Critical',
  'Highest',
  'High',
  'Medium',
  'Low',
  'Lowest',
];

export const JIRA_ENVIRONMENTS = ['Production', 'UAT', 'Staging', 'Sandbox', 'Dev'];

export type JiraImportFieldKey =
  | 'ticketKey'
  | 'summary'
  | 'stream'
  | 'issueType'
  | 'status'
  | 'priority'
  | 'assignee'
  | 'reporter'
  | 'component'
  | 'merchantOrClient'
  | 'environment'
  | 'sprint'
  | 'description'
  | 'rootCauseOrNotes'
  | 'createdDate'
  | 'updatedDate'
  | 'dueDate'
  | 'jiraUrl';

export interface JiraFieldDefinition {
  key: JiraImportFieldKey;
  labelAr: string;
  labelEn: string;
  aliases: string[];
}

export const JIRA_FIELD_DEFINITIONS: JiraFieldDefinition[] = [
  {
    key: 'ticketKey',
    labelAr: 'رقم التذكرة (Key)',
    labelEn: 'Ticket Key',
    aliases: [
      'issue key', 'ticket key', 'jira key', 'jira id', 'ticket id', 'issue id',
      'key', 'ticket no', 'ticket number', 'ticket #', 'ref', 'reference', 'code', 'id',
      'رقم التذكرة', 'رقم التيكت', 'كود التذكرة', 'رقم البلاغ', 'الكود', 'تيكت', 'جيرا',
    ],
  },
  {
    key: 'summary',
    labelAr: 'العنوان / الملخص (Summary)',
    labelEn: 'Summary',
    aliases: [
      'summary', 'title', 'subject', 'issue summary', 'ticket summary', 'topic',
      'issue title', 'problem', 'issue', 'name', 'short description',
      'العنوان', 'الملخص', 'الموضوع', 'عنوان التذكرة', 'اسم المشكلة', 'وصف مختصر',
    ],
  },
  {
    key: 'stream',
    labelAr: 'المسار (E-Payment / Acceptance)',
    labelEn: 'Stream',
    aliases: [
      'stream', 'domain', 'project', 'project name', 'project key', 'track',
      'team', 'department', 'squad', 'business unit', 'bu', 'lob', 'area', 'category',
      'المسار', 'المشروع', 'القسم', 'الفريق', 'المجال', 'التصنيف',
    ],
  },
  {
    key: 'issueType',
    labelAr: 'نوع التذكرة (Issue Type)',
    labelEn: 'Issue Type',
    aliases: [
      'issue type', 'issuetype', 'ticket type', 'type', 'request type', 'work type',
      'النوع', 'نوع التذكرة', 'نوع المشكلة', 'نوع البلاغ',
    ],
  },
  {
    key: 'status',
    labelAr: 'الحالة (Status)',
    labelEn: 'Status',
    aliases: [
      'status', 'state', 'stage', 'ticket status', 'current status', 'workflow status',
      'الحالة', 'حالة التذكرة', 'الوضع',
    ],
  },
  {
    key: 'priority',
    labelAr: 'الأولوية (Priority)',
    labelEn: 'Priority',
    aliases: [
      'priority', 'severity', 'urgency', 'impact level', 'sev',
      'الأولوية', 'الاهمية', 'الأهمية', 'درجة الخطورة', 'الخطورة',
    ],
  },
  {
    key: 'assignee',
    labelAr: 'المسؤول (Assignee)',
    labelEn: 'Assignee',
    aliases: [
      'assignee', 'assigned to', 'owner', 'handler', 'developer', 'engineer',
      'responsible', 'pic', 'current owner',
      'المسؤول', 'المعين له', 'المكلف', 'صاحب التذكرة', 'المنفذ', 'المتابع',
    ],
  },
  {
    key: 'reporter',
    labelAr: 'المبلّغ (Reporter)',
    labelEn: 'Reporter',
    aliases: [
      'reporter', 'reported by', 'creator', 'created by', 'sender', 'requester',
      'raised by', 'submitted by',
      'المبلغ', 'المبلّغ', 'الراسل', 'الطالب', 'أنشئ بواسطة', 'مقدم الطلب',
    ],
  },
  {
    key: 'component',
    labelAr: 'الخدمة / المكون (Component)',
    labelEn: 'Component / Service',
    aliases: [
      'component', 'components', 'service', 'system', 'system affected', 'channel',
      'biller', 'product', 'module', 'sub category', 'subcategory', 'feature',
      'الخدمة', 'النظام', 'المكون', 'القناة', 'المزود', 'النظام المتأثر',
    ],
  },
  {
    key: 'merchantOrClient',
    labelAr: 'التاجر / العميل (Merchant / Client)',
    labelEn: 'Merchant / Client',
    aliases: [
      'merchant', 'merchant name', 'merchant id', 'mid', 'client', 'customer',
      'partner', 'bank', 'organization', 'organizations', 'vendor', 'company', 'account',
      'التاجر', 'اسم التاجر', 'العميل', 'البنك', 'الشريك', 'المورد', 'الشركة', 'الجهة',
    ],
  },
  {
    key: 'environment',
    labelAr: 'البيئة (Environment)',
    labelEn: 'Environment',
    aliases: [
      'environment', 'env', 'stage env', 'platform env',
      'البيئة', 'بيئة العمل',
    ],
  },
  {
    key: 'sprint',
    labelAr: 'السبرنت / الوسوم (Sprint / Labels)',
    labelEn: 'Sprint / Labels',
    aliases: [
      'sprint', 'labels', 'label', 'tags', 'tag', 'release', 'fix version',
      'fix versions', 'version', 'epic', 'epic link',
      'السبرنت', 'الوسوم', 'الإصدار', 'النسخة',
    ],
  },
  {
    key: 'description',
    labelAr: 'الوصف التفصيلي (Description)',
    labelEn: 'Description',
    aliases: [
      'description', 'details', 'issue description', 'ticket description', 'body', 'problem description',
      'الوصف', 'التفاصيل', 'تفاصيل المشكلة', 'شرح المشكلة',
    ],
  },
  {
    key: 'rootCauseOrNotes',
    labelAr: 'السبب الجذري / الملاحظات / آخر إجراء',
    labelEn: 'Root Cause / Notes',
    aliases: [
      'root cause', 'resolution', 'notes', 'note', 'comment', 'comments', 'last comment',
      'last action', 'action', 'action taken', 'update', 'latest update', 'next step',
      'remarks', 'rca', 'solution',
      'السبب الجذري', 'الملاحظات', 'ملاحظات', 'الحل', 'آخر إجراء', 'الإجراء الأخير', 'الخطوة القادمة', 'تعليقات',
    ],
  },
  {
    key: 'createdDate',
    labelAr: 'تاريخ الإنشاء (Created)',
    labelEn: 'Created Date',
    aliases: [
      'created', 'created date', 'created at', 'date created', 'open date', 'opened',
      'start date', 'start time', 'date', 'raised date',
      'تاريخ الإنشاء', 'تاريخ الفتح', 'تاريخ البلاغ', 'التاريخ',
    ],
  },
  {
    key: 'updatedDate',
    labelAr: 'تاريخ التحديث (Updated)',
    labelEn: 'Updated Date',
    aliases: [
      'updated', 'updated date', 'updated at', 'last updated', 'last update',
      'modified', 'resolved', 'resolved date', 'closed date', 'closure time',
      'تاريخ التحديث', 'آخر تحديث', 'تاريخ الإغلاق', 'تاريخ الحل',
    ],
  },
  {
    key: 'dueDate',
    labelAr: 'تاريخ الاستحقاق (Due Date)',
    labelEn: 'Due Date',
    aliases: [
      'due date', 'due', 'target date', 'deadline', 'sla due', 'eta', 'expected date',
      'تاريخ الاستحقاق', 'الموعد النهائي', 'تاريخ التسليم',
    ],
  },
  {
    key: 'jiraUrl',
    labelAr: 'رابط Jira (URL)',
    labelEn: 'Jira URL',
    aliases: [
      'url', 'link', 'jira url', 'jira link', 'ticket link', 'ticket url', 'web link',
      'الرابط', 'رابط التذكرة', 'رابط جيرا',
    ],
  },
];

const normalizeHeader = (h: string): string =>
  String(h || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F]/g, '') // strip Arabic diacritics
    .replace(/[_\-\/\\()[\]{}:;,.#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function autoDetectColumnMapping(
  headers: string[]
): Record<JiraImportFieldKey, string> {
  const mapping = {} as Record<JiraImportFieldKey, string>;
  const usedHeaders = new Set<string>();

  for (const field of JIRA_FIELD_DEFINITIONS) {
    mapping[field.key] = '';
  }

  // Pass 1: exact match against normalized aliases
  for (const field of JIRA_FIELD_DEFINITIONS) {
    const aliasSet = new Set(field.aliases.map(normalizeHeader));
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const nh = normalizeHeader(h);
      if (nh && aliasSet.has(nh)) {
        mapping[field.key] = h;
        usedHeaders.add(h);
        break;
      }
    }
  }

  // Pass 2: substring / contains match for remaining unmapped fields
  for (const field of JIRA_FIELD_DEFINITIONS) {
    if (mapping[field.key]) continue;
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const nh = normalizeHeader(h);
      if (!nh) continue;
      const matched = field.aliases.some((alias) => {
        const na = normalizeHeader(alias);
        if (na.length < 3) return false;
        return nh.includes(na) || na.includes(nh);
      });
      if (matched) {
        mapping[field.key] = h;
        usedHeaders.add(h);
        break;
      }
    }
  }

  return mapping;
}

export function detectJiraStream(hints: {
  stream?: string;
  ticketKey?: string;
  summary?: string;
  component?: string;
  description?: string;
  merchantOrClient?: string;
}): EpaymentJiraStream {
  const explicit = String(hints.stream || '').toLowerCase();
  const hasEpayExplicit = /e[\s\-_]*pay|epayment|bill|wallet|recharge|prepaid| دفع/.test(explicit);
  const hasAccExplicit = /accept|acquir|pos|merchant|qr|terminal|softpos|mpos|card|قبول/.test(explicit);
  if (hasEpayExplicit && hasAccExplicit) return 'Both';
  if (hasEpayExplicit) return 'E-Payment';
  if (hasAccExplicit) return 'Acceptance';

  const combined = [
    hints.ticketKey,
    hints.component,
    hints.summary,
    hints.description,
    hints.merchantOrClient,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const epayScore = (
    combined.match(
      /\b(epay|e-pay|epayment|biller|billers|bill|recharge|electricity|electric|water|gas|telecom|topup|top-up|wallet|prepaid|fawry|sahl|utility|utilities|paymob-bills|instapay|disbursement|payout)\b|كهرباء|مياه|غاز|شحن|فواتير|محفظة|دفع إلكتروني/gi
    ) || []
  ).length;

  const accScore = (
    combined.match(
      /\b(accept|acceptance|acquiring|acquirer|pos|mpos|softpos|terminal|terminals|merchant|merchants|mid|tid|qr|settlement|chargeback|refund|void|capture|3ds|cybersource|mpgs|meeza|visa|mastercard|card|gateway|checkout|ecommerce|e-commerce|nfc|tap|ecr)\b|تاجر|ماكينة|قبول|تسوية|استرداد|بوابة دفع/gi
    ) || []
  ).length;

  if (epayScore > 0 && accScore > 0) {
    if (epayScore >= accScore * 2) return 'E-Payment';
    if (accScore >= epayScore * 2) return 'Acceptance';
    return 'Both';
  }
  if (accScore > 0) return 'Acceptance';
  return 'E-Payment';
}

export function normalizeJiraStatus(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return 'Open';
  const lower = s.toLowerCase();
  if (/^(done|completed|fixed)$|مكتمل|منجز/.test(lower)) return 'Done';
  if (/closed|close|مغلق|مغلقة/.test(lower)) return 'Closed';
  if (/resolved|resolve|تم الحل|محلول/.test(lower)) return 'Resolved';
  if (/qa|uat|test|testing|review|verification|اختبار|مراجعة/.test(lower)) return 'QA / UAT';
  if (/waiting.*vendor|third.?party|external|biller|bank|مزود|خارجي/.test(lower)) return 'Waiting for Vendor';
  if (/waiting.*support|waiting.*customer|pending|on hold|معلق|بانتظار/.test(lower)) return 'Waiting for Support';
  if (/block|blocked|escalat|معطل|متوقف|مصعد/.test(lower)) return 'Blocked';
  if (/in\s*progress|working|investigat|active|قيد العمل|قيد التنفيذ|جاري/.test(lower)) return 'In Progress';
  if (/to\s*do|backlog|new|جديد/.test(lower)) return 'To Do';
  if (/open|مفتوح|مفتوحة/.test(lower)) return 'Open';
  return s;
}

export function normalizeJiraPriority(raw?: string): string {
  const p = String(raw || '').trim();
  if (!p) return 'Medium';
  const lower = p.toLowerCase();
  if (/critical|blocker|sev\s*1|p0|p1|حرج|حرجة/.test(lower)) return 'Critical';
  if (/highest|urgent|عاجل|أعلى/.test(lower)) return 'Highest';
  if (/high|major|sev\s*2|p2|عالي|عالية/.test(lower)) return 'High';
  if (/lowest|trivial|أدنى/.test(lower)) return 'Lowest';
  if (/low|minor|sev\s*4|p4|منخفض|منخفضة/.test(lower)) return 'Low';
  if (/medium|normal|moderate|sev\s*3|p3|متوسط|متوسطة/.test(lower)) return 'Medium';
  return p;
}

export function isJiraClosedStatus(status?: string): boolean {
  const lower = String(status || '').trim().toLowerCase();
  return lower === 'closed' || lower === 'resolved' || lower === 'done' || lower === 'completed';
}

export function formatExcelCellValue(val: any): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const yyyy = val.getFullYear();
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const dd = String(val.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return String(val).trim();
}

export function mapExcelRowToTicket(
  row: Record<string, any>,
  mapping: Record<JiraImportFieldKey, string>,
  currentUserName: string,
  rowIndex: number
): EpaymentJiraTicket | null {
  const get = (key: JiraImportFieldKey) => {
    const col = mapping[key];
    return col ? formatExcelCellValue(row[col]) : '';
  };

  const summary = get('summary');
  const ticketKeyRaw = get('ticketKey');
  const description = get('description');
  const component = get('component');

  // Skip completely empty rows
  if (!summary && !ticketKeyRaw && !description && !component) {
    return null;
  }

  const stream = detectJiraStream({
    stream: get('stream'),
    ticketKey: ticketKeyRaw,
    summary,
    component,
    description,
    merchantOrClient: get('merchantOrClient'),
  });

  const prefix = stream === 'Acceptance' ? 'ACC' : 'EPAY';
  const ticketKey =
    ticketKeyRaw || `${prefix}-${new Date().getFullYear().toString().slice(-2)}${String(rowIndex + 1).padStart(3, '0')}`;

  const nowIso = new Date().toISOString();
  const rawCreatedDate = get('createdDate');
  const parsedCreatedDateIso = (() => {
    if (!rawCreatedDate) return '';
    const dmy = rawCreatedDate.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (dmy) {
      const p1 = parseInt(dmy[1], 10);
      const p2 = parseInt(dmy[2], 10);
      const yr = parseInt(dmy[3], 10);
      const fullYear = yr < 100 ? 2000 + yr : yr;
      const day = p1 <= 12 && p2 > 12 ? p2 : p1;
      const month = p1 <= 12 && p2 > 12 ? p1 : p2;
      const dt = new Date(fullYear, month - 1, day);
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
    const dt = new Date(rawCreatedDate);
    return !Number.isNaN(dt.getTime()) ? dt.toISOString() : '';
  })();

  return {
    id: `JIRA-${ticketKey.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now().toString(36).slice(-4)}-${rowIndex}`,
    ticketKey,
    summary: summary || description.slice(0, 90) || `Jira Ticket ${ticketKey}`,
    stream,
    issueType: get('issueType') || 'Incident',
    status: normalizeJiraStatus(get('status')),
    priority: normalizeJiraPriority(get('priority')),
    assignee: get('assignee') || '',
    reporter: get('reporter') || currentUserName || '',
    component,
    merchantOrClient: get('merchantOrClient'),
    environment: get('environment') || 'Production',
    sprint: get('sprint'),
    description,
    rootCauseOrNotes: get('rootCauseOrNotes'),
    createdDate: (parsedCreatedDateIso || rawCreatedDate || nowIso).slice(0, 10),
    updatedDate: get('updatedDate') || nowIso.slice(0, 10),
    dueDate: get('dueDate'),
    jiraUrl: get('jiraUrl'),
    source: 'excel',
    createdAt: parsedCreatedDateIso || nowIso,
    updatedAt: nowIso,
    createdBy: currentUserName || 'Excel Import',
  };
}

export function parseJiraText(rawText: string, currentUserName = ''): Partial<EpaymentJiraTicket> {
  const result: Partial<EpaymentJiraTicket> = {};
  if (!rawText || !rawText.trim()) return result;

  // Detect inline Jira Key like EPAY-1234, ACC-99, PAY-456
  const keyMatch = rawText.match(/\b([A-Z]{2,10}-\d{1,7})\b/);
  if (keyMatch) {
    result.ticketKey = keyMatch[1];
  }

  const lines = rawText.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);

  const labelRules: Array<{ key: JiraImportFieldKey; pattern: RegExp }> = [
    { key: 'ticketKey', pattern: /^(?:issue\s*key|ticket\s*key|jira\s*key|ticket\s*id|key|رقم\s*التذكرة)\s*[:;\-]\s*(.+)$/i },
    { key: 'summary', pattern: /^(?:summary|title|subject|عنوان|الملخص|الموضوع)\s*[:;\-]\s*(.+)$/i },
    { key: 'stream', pattern: /^(?:stream|project|domain|team|المسار|المشروع|القسم)\s*[:;\-]\s*(.+)$/i },
    { key: 'issueType', pattern: /^(?:issue\s*type|type|النوع|نوع\s*التذكرة)\s*[:;\-]\s*(.+)$/i },
    { key: 'status', pattern: /^(?:status|state|الحالة)\s*[:;\-]\s*(.+)$/i },
    { key: 'priority', pattern: /^(?:priority|severity|الأولوية|الخطورة)\s*[:;\-]\s*(.+)$/i },
    { key: 'assignee', pattern: /^(?:assignee|assigned\s*to|owner|المسؤول|المعين)\s*[:;\-]\s*(.+)$/i },
    { key: 'reporter', pattern: /^(?:reporter|creator|created\s*by|sender|المبلغ|الراسل)\s*[:;\-]\s*(.+)$/i },
    { key: 'component', pattern: /^(?:component|components|service|system|biller|channel|الخدمة|النظام)\s*[:;\-]\s*(.+)$/i },
    { key: 'merchantOrClient', pattern: /^(?:merchant|client|customer|partner|bank|التاجر|العميل|البنك)\s*[:;\-]\s*(.+)$/i },
    { key: 'environment', pattern: /^(?:environment|env|البيئة)\s*[:;\-]\s*(.+)$/i },
    { key: 'sprint', pattern: /^(?:sprint|labels?|release|fix\s*version|السبرنت|الوسم)\s*[:;\-]\s*(.+)$/i },
    { key: 'description', pattern: /^(?:description|details|الوصف|التفاصيل)\s*[:;\-]\s*(.+)$/i },
    { key: 'rootCauseOrNotes', pattern: /^(?:root\s*cause|resolution|notes?|comments?|last\s*action|السبب\s*الجذري|ملاحظات|الحل)\s*[:;\-]\s*(.+)$/i },
    { key: 'createdDate', pattern: /^(?:created|open\s*date|start\s*date|تاريخ\s*الإنشاء)\s*[:;\-]\s*(.+)$/i },
    { key: 'updatedDate', pattern: /^(?:updated|last\s*updated|تاريخ\s*التحديث)\s*[:;\-]\s*(.+)$/i },
    { key: 'dueDate', pattern: /^(?:due\s*date|target\s*date|deadline|تاريخ\s*الاستحقاق)\s*[:;\-]\s*(.+)$/i },
    { key: 'jiraUrl', pattern: /^(?:url|link|jira\s*link|الرابط)\s*[:;\-]\s*(.+)$/i },
  ];

  let activeKey: JiraImportFieldKey | null = null;
  for (const line of lines) {
    let matched = false;
    for (const rule of labelRules) {
      const m = line.match(rule.pattern);
      if (m) {
        activeKey = rule.key;
        (result as any)[rule.key] = m[1].trim();
        matched = true;
        break;
      }
    }
    if (!matched && activeKey && (activeKey === 'description' || activeKey === 'rootCauseOrNotes' || activeKey === 'summary')) {
      (result as any)[activeKey] = `${(result as any)[activeKey]} ${line}`.trim();
    }
  }

  // URL detection fallback
  if (!result.jiraUrl) {
    const urlMatch = rawText.match(/https?:\/\/[^\s"'<>]+/i);
    if (urlMatch) result.jiraUrl = urlMatch[0];
  }

  if (!result.summary && lines.length > 0) {
    const candidate = lines.find((l) => l.length > 10 && !/^https?:/i.test(l));
    if (candidate) result.summary = candidate.slice(0, 140);
  }

  result.stream = detectJiraStream({
    stream: result.stream,
    ticketKey: result.ticketKey,
    summary: result.summary,
    component: result.component,
    description: result.description || rawText,
    merchantOrClient: result.merchantOrClient,
  });

  if (result.status) result.status = normalizeJiraStatus(result.status);
  if (result.priority) result.priority = normalizeJiraPriority(result.priority);
  if (!result.reporter && currentUserName) result.reporter = currentUserName;

  return result;
}

const upscaleImageForOcr = (dataUrl: string): Promise<string> =>
  new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > 0 && img.width < 1200 ? Math.min(2.5, Math.ceil(1200 / img.width)) : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, img.width * scale);
        canvas.height = Math.max(1, img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });

export async function extractJiraFromImageLocally(
  dataUrl: string,
  currentUserName = ''
): Promise<Partial<EpaymentJiraTicket> | null> {
  const preparedUrl = await upscaleImageForOcr(dataUrl);
  const tesseractModule: any = await import('tesseract.js');
  const recognizeFn = tesseractModule?.recognize || tesseractModule?.default?.recognize;
  if (typeof recognizeFn !== 'function') {
    throw new Error('Browser OCR engine failed to initialize.');
  }

  const engRes = await recognizeFn(preparedUrl, 'eng');
  const engText = String(engRes?.data?.text || '').trim();
  if (!engText) return null;

  const parsed = parseJiraText(engText, currentUserName);
  if (!parsed.description) {
    parsed.description = engText.slice(0, 1200);
  }
  return parsed.ticketKey || parsed.summary ? parsed : null;
}

export function formatJiraTicketText(ticket: EpaymentJiraTicket): string {
  const lines = [
    `Ticket Key: ${ticket.ticketKey}`,
    `Summary: ${ticket.summary}`,
    `Stream: ${ticket.stream}`,
    `Type: ${ticket.issueType || 'Incident'}`,
    `Status: ${ticket.status}`,
    `Priority: ${ticket.priority}`,
    ...(ticket.component ? [`Component: ${ticket.component}`] : []),
    ...(ticket.merchantOrClient ? [`Merchant/Client: ${ticket.merchantOrClient}`] : []),
    ...(ticket.assignee ? [`Assignee: ${ticket.assignee}`] : []),
    ...(ticket.reporter ? [`Reporter: ${ticket.reporter}`] : []),
    ...(ticket.environment ? [`Environment: ${ticket.environment}`] : []),
    ...(ticket.sprint ? [`Sprint/Labels: ${ticket.sprint}`] : []),
    ...(ticket.dueDate ? [`Due Date: ${ticket.dueDate}`] : []),
    ...(ticket.description ? [`Description: ${ticket.description}`] : []),
    ...(ticket.rootCauseOrNotes ? [`Root Cause / Notes: ${ticket.rootCauseOrNotes}`] : []),
    ...(ticket.jiraUrl ? [`Jira URL: ${ticket.jiraUrl}`] : []),
  ];
  return lines.join('\n');
}

export function downloadJiraExcelTemplate() {
  const templateRows = [
    {
      'Ticket Key': 'EPAY-1042',
      Summary: 'Example: Timeout on Electricity Prepaid recharge biller',
      Stream: 'E-Payment',
      'Issue Type': 'Incident',
      Status: 'In Progress',
      Priority: 'High',
      Assignee: 'Ahmed Ali',
      Reporter: 'Operations Team',
      Component: 'Billers / Electricity',
      'Merchant / Client': 'Middle Egypt Electricity',
      Environment: 'Production',
      Sprint: 'Sprint 24',
      Description: 'Sample row — replace or delete before uploading your real Jira sheet.',
      'Root Cause / Notes': 'Investigating timeout with external biller gateway.',
      Created: new Date().toISOString().slice(0, 10),
      Updated: new Date().toISOString().slice(0, 10),
      'Due Date': '',
      URL: '',
    },
    {
      'Ticket Key': 'ACC-2088',
      Summary: 'Example: POS settlement report mismatch for merchant batch',
      Stream: 'Acceptance',
      'Issue Type': 'Bug',
      Status: 'Open',
      Priority: 'Medium',
      Assignee: 'Sara Hassan',
      Reporter: 'Merchant Support',
      Component: 'POS / Settlement',
      'Merchant / Client': 'Demo Retail Merchant',
      Environment: 'Production',
      Sprint: 'Sprint 24',
      Description: 'Sample row showing Acceptance stream mapping.',
      'Root Cause / Notes': 'Pending acquirer reconciliation log.',
      Created: new Date().toISOString().slice(0, 10),
      Updated: new Date().toISOString().slice(0, 10),
      'Due Date': '',
      URL: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(templateRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Jira Tickets');
  XLSX.writeFile(wb, 'E-Payment_Acceptance_Jira_Template.xlsx');
}

export function exportJiraTicketsToExcel(tickets: EpaymentJiraTicket[]) {
  const rows = tickets.map((t) => ({
    'Ticket Key': t.ticketKey,
    Summary: t.summary,
    Stream: t.stream,
    'Issue Type': t.issueType,
    Status: t.status,
    Priority: t.priority,
    Assignee: t.assignee,
    Reporter: t.reporter,
    Component: t.component || '',
    'Merchant / Client': t.merchantOrClient || '',
    Environment: t.environment || '',
    Sprint: t.sprint || '',
    Description: t.description || '',
    'Root Cause / Notes': t.rootCauseOrNotes || '',
    Created: t.createdDate || '',
    Updated: t.updatedDate || '',
    'Due Date': t.dueDate || '',
    URL: t.jiraUrl || '',
    Source: t.source || 'manual',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'E-Payment & Acceptance Jira');
  XLSX.writeFile(wb, `E-Payment_Acceptance_Jira_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
