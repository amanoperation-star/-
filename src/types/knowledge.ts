export type KcIconKey =
  | 'server'
  | 'users'
  | 'clipboard'
  | 'bookmark'
  | 'fileText'
  | 'megaphone'
  | 'shield'
  | 'database'
  | 'link'
  | 'folder'
  | 'layers'
  | 'helpCircle'
  | 'key'
  | 'globe'
  | 'briefcase'
  | 'bookOpen';

export type KcAccentKey = 'navy' | 'blue' | 'teal' | 'indigo' | 'amber' | 'slate';

export type KcCategoryType =
  | 'systems'
  | 'contacts'
  | 'procedures'
  | 'references'
  | 'templates'
  | 'announcements'
  | 'custom';

export type KcRole = 'Admin' | 'TeamLeader' | 'ContentOwner' | 'Employee';

export type KcApprovalStatus = 'approved' | 'pending' | 'draft';

export interface KcCategory {
  id: string;
  slug: string;
  type: KcCategoryType;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  icon: KcIconKey;
  accent: KcAccentKey;
  imageUrl?: string;
  order: number;
  active: boolean;
  visibilityRoles: KcRole[];
  createdAt: string;
  updatedAt: string;
}

export interface KcSubcategory {
  id: string;
  categoryId: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  order: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KcAttachment {
  id: string;
  name: string;
  url: string;
  size?: string;
  mimeType?: string;
  version?: string;
}

export interface KcVersionEntry {
  version: string;
  updatedAt: string;
  updatedBy: string;
  note: string;
}

export interface KcItem {
  id: string;
  categoryId: string;
  subcategoryId?: string;
  itemType: KcCategoryType;
  title: string;
  summary: string;
  active: boolean;
  approvalStatus: KcApprovalStatus;
  priority?: 'Normal' | 'Important' | 'Urgent';
  owner?: string;
  reviewDate?: string;
  version?: string;
  tags?: string[];
  attachments?: KcAttachment[];
  relatedLinks?: { label: string; url: string }[];
  relatedSystemIds?: string[];
  // Flexible domain-specific structured details (only real user-entered fields)
  details: {
    // Systems Directory
    systemUrl?: string;
    prodUrl?: string;
    uatUrl?: string;
    drUrl?: string;
    systemOwner?: string;
    responsibleTeam?: string;
    supportContact?: string;
    escalationContact?: string;
    notes?: string;
    // Contacts Directory
    contactName?: string;
    department?: string;
    jobTitle?: string;
    email?: string;
    phone?: string;
    areaOfResponsibility?: string;
    requestTypesHandled?: string;
    alternativeContact?: string;
    // Operational Procedures
    steps?: string[];
    contentOwner?: string;
    // Important References
    referenceType?:
      | 'Transaction Status Codes'
      | 'Response Codes'
      | 'Error Codes'
      | 'Account Types'
      | 'Machine Types'
      | 'Bank & Wallet References'
      | 'System References'
      | 'Approved SQL Queries'
      | 'Important URLs'
      | 'General';
    code?: string;
    meaning?: string;
    recommendedAction?: string;
    sqlQuery?: string;
    // Templates & Documents
    templateType?:
      | 'Excel Template'
      | 'Email Template'
      | 'Investigation Template'
      | 'Reconciliation Sheet'
      | 'Daily Report'
      | 'Standard Form'
      | 'PDF / Word Document';
    fileName?: string;
    bodyContent?: string;
    // Announcements & Updates
    announcementType?:
      | 'System Maintenance'
      | 'New System URL'
      | 'Updated Procedure'
      | 'Contact Change'
      | 'Operational Instruction';
    publicationDate?: string;
    // Generic custom body
    customBody?: string;
  };
  versionHistory?: KcVersionEntry[];
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface KcTip {
  id: string;
  textEn: string;
  textAr: string;
  active: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface KcAuditEntry {
  id: string;
  time: string;
  actor: string;
  action: string;
  targetTitle: string;
  details?: string;
}

export interface KcStore {
  categories: KcCategory[];
  subcategories: KcSubcategory[];
  items: KcItem[];
  tips: KcTip[];
  auditLogs: KcAuditEntry[];
  updatedAt: string;
}

const DEFAULT_ROLES: KcRole[] = ['Admin', 'TeamLeader', 'ContentOwner', 'Employee'];

export function createDefaultKnowledgeCenterStore(): KcStore {
  const now = new Date().toISOString();
  return {
    categories: [
      {
        id: 'cat-systems',
        slug: 'systems-directory',
        type: 'systems',
        nameEn: 'Systems Directory',
        nameAr: 'دليل الأنظمة',
        descriptionEn: 'System URLs, owners and key details.',
        descriptionAr: 'روابط الأنظمة والملاك والبيانات الأساسية.',
        icon: 'server',
        accent: 'navy',
        order: 1,
        active: true,
        visibilityRoles: DEFAULT_ROLES,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cat-contacts',
        slug: 'contacts-directory',
        type: 'contacts',
        nameEn: 'Contacts Directory',
        nameAr: 'دليل جهات الاتصال',
        descriptionEn: 'Key contacts and support teams.',
        descriptionAr: 'جهات الاتصال الرئيسية وفرق الدعم.',
        icon: 'users',
        accent: 'blue',
        order: 2,
        active: true,
        visibilityRoles: DEFAULT_ROLES,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cat-procedures',
        slug: 'operational-procedures',
        type: 'procedures',
        nameEn: 'Operational Procedures',
        nameAr: 'إجراءات التشغيل',
        descriptionEn: 'Step-by-step guides and workflows.',
        descriptionAr: 'الأدلة الإرشادية وخطوات العمل المعتمدة.',
        icon: 'clipboard',
        accent: 'teal',
        order: 3,
        active: true,
        visibilityRoles: DEFAULT_ROLES,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cat-references',
        slug: 'important-references',
        type: 'references',
        nameEn: 'Important References',
        nameAr: 'المراجع والأكواد الهامة',
        descriptionEn: 'Codes, error messages and more.',
        descriptionAr: 'أكواد الحالة والأخطاء والمراجع التشغيلية.',
        icon: 'bookmark',
        accent: 'indigo',
        order: 4,
        active: true,
        visibilityRoles: DEFAULT_ROLES,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cat-templates',
        slug: 'templates-documents',
        type: 'templates',
        nameEn: 'Templates & Documents',
        nameAr: 'النماذج والمستندات',
        descriptionEn: 'Ready-to-use templates and forms.',
        descriptionAr: 'قوالب ونماذج عمل ومستندات جاهزة.',
        icon: 'fileText',
        accent: 'slate',
        order: 5,
        active: true,
        visibilityRoles: DEFAULT_ROLES,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cat-announcements',
        slug: 'announcements-updates',
        type: 'announcements',
        nameEn: 'Announcements & Updates',
        nameAr: 'التحديثات والإعلانات',
        descriptionEn: 'Latest news and updates.',
        descriptionAr: 'آخر الأخبار والتحديثات والتعليمات.',
        icon: 'megaphone',
        accent: 'amber',
        order: 6,
        active: true,
        visibilityRoles: DEFAULT_ROLES,
        createdAt: now,
        updatedAt: now,
      },
    ],
    subcategories: [],
    items: [],
    tips: [
      {
        id: 'tip-1',
        textEn: 'Use the search bar to quickly find system information.',
        textAr: 'استخدم شريط البحث للوصول السريع إلى بيانات الأنظمة والمراجع.',
        active: true,
        order: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tip-2',
        textEn: 'Check the latest procedure version before performing an operation.',
        textAr: 'تحقق من أحدث إصدار لإجراء التشغيل قبل تنفيذ أي خطوة.',
        active: true,
        order: 2,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tip-3',
        textEn: 'Verify the responsible team before escalating a request.',
        textAr: 'تأكد من الفريق المسؤول قبل تصعيد أي طلب أو استفسار.',
        active: true,
        order: 3,
        createdAt: now,
        updatedAt: now,
      },
    ],
    auditLogs: [],
    updatedAt: now,
  };
}
