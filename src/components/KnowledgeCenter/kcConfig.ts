import React from 'react';
import {
  Server,
  Users,
  ClipboardList,
  Bookmark,
  FileText,
  Megaphone,
  Shield,
  Database,
  Link2,
  Folder,
  Layers,
  HelpCircle,
  KeyRound,
  Globe,
  Briefcase,
  BookOpen,
} from 'lucide-react';
import { AppUser } from '../../types';
import { KcAccentKey, KcCategory, KcIconKey, KcItem, KcRole } from '../../types/knowledge';

export const KC_ICON_MAP: Record<KcIconKey, React.FC<{ className?: string }>> = {
  server: Server,
  users: Users,
  clipboard: ClipboardList,
  bookmark: Bookmark,
  fileText: FileText,
  megaphone: Megaphone,
  shield: Shield,
  database: Database,
  link: Link2,
  folder: Folder,
  layers: Layers,
  helpCircle: HelpCircle,
  key: KeyRound,
  globe: Globe,
  briefcase: Briefcase,
  bookOpen: BookOpen,
};

export const KC_ICON_OPTIONS: { key: KcIconKey; labelEn: string; labelAr: string }[] = [
  { key: 'server', labelEn: 'Systems', labelAr: 'الأنظمة' },
  { key: 'users', labelEn: 'Contacts', labelAr: 'جهات الاتصال' },
  { key: 'clipboard', labelEn: 'Procedures', labelAr: 'الإجراءات' },
  { key: 'bookmark', labelEn: 'References', labelAr: 'المراجع' },
  { key: 'fileText', labelEn: 'Documents', labelAr: 'المستندات' },
  { key: 'megaphone', labelEn: 'Announcements', labelAr: 'الإعلانات' },
  { key: 'shield', labelEn: 'Security', labelAr: 'الأمان' },
  { key: 'database', labelEn: 'Database', labelAr: 'قاعدة البيانات' },
  { key: 'link', labelEn: 'Links', labelAr: 'روابط' },
  { key: 'folder', labelEn: 'Folder', labelAr: 'مجلد' },
  { key: 'layers', labelEn: 'Layers', labelAr: 'طبقات' },
  { key: 'helpCircle', labelEn: 'Help', labelAr: 'مساعدة' },
  { key: 'key', labelEn: 'Access', labelAr: 'صلاحيات' },
  { key: 'globe', labelEn: 'Portal', labelAr: 'بوابة' },
  { key: 'briefcase', labelEn: 'Operations', labelAr: 'العمليات' },
  { key: 'bookOpen', labelEn: 'Guide', labelAr: 'دليل' },
];

export const KC_ACCENT_STYLES: Record<
  KcAccentKey,
  {
    labelEn: string;
    labelAr: string;
    iconBg: string;
    iconText: string;
    topBorder: string;
    hoverBorder: string;
    swatch: string;
    softBadge: string;
  }
> = {
  navy: {
    labelEn: 'Ocean Cyan',
    labelAr: 'سماوي بحري',
    iconBg: 'bg-cyan-500/15 border border-cyan-400/30',
    iconText: 'text-cyan-300',
    topBorder: 'bg-gradient-to-r from-[#00AEC7] to-[#38BDF8]',
    hoverBorder: 'hover:border-cyan-400/55',
    swatch: 'bg-[#00AEC7]',
    softBadge: 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/25',
  },
  blue: {
    labelEn: 'Sky Blue',
    labelAr: 'أزرق مضيء',
    iconBg: 'bg-sky-500/15 border border-sky-400/30',
    iconText: 'text-sky-300',
    topBorder: 'bg-gradient-to-r from-sky-500 to-blue-400',
    hoverBorder: 'hover:border-sky-400/55',
    swatch: 'bg-sky-500',
    softBadge: 'bg-sky-500/15 text-sky-200 border border-sky-400/25',
  },
  teal: {
    labelEn: 'Emerald Teal',
    labelAr: 'تركواز',
    iconBg: 'bg-teal-500/15 border border-teal-400/30',
    iconText: 'text-teal-300',
    topBorder: 'bg-gradient-to-r from-teal-400 to-emerald-400',
    hoverBorder: 'hover:border-teal-400/55',
    swatch: 'bg-teal-400',
    softBadge: 'bg-teal-500/15 text-teal-200 border border-teal-400/25',
  },
  indigo: {
    labelEn: 'Electric Indigo',
    labelAr: 'نيلي كهربائي',
    iconBg: 'bg-indigo-500/15 border border-indigo-400/30',
    iconText: 'text-indigo-300',
    topBorder: 'bg-gradient-to-r from-indigo-400 to-violet-400',
    hoverBorder: 'hover:border-indigo-400/55',
    swatch: 'bg-indigo-400',
    softBadge: 'bg-indigo-500/15 text-indigo-200 border border-indigo-400/25',
  },
  amber: {
    labelEn: 'Warm Amber',
    labelAr: 'عنبر دافئ',
    iconBg: 'bg-amber-500/15 border border-amber-400/30',
    iconText: 'text-amber-300',
    topBorder: 'bg-gradient-to-r from-amber-400 to-orange-400',
    hoverBorder: 'hover:border-amber-400/55',
    swatch: 'bg-amber-400',
    softBadge: 'bg-amber-500/15 text-amber-200 border border-amber-400/25',
  },
  slate: {
    labelEn: 'Mist Slate',
    labelAr: 'أزرق رمادي',
    iconBg: 'bg-slate-400/15 border border-slate-300/25',
    iconText: 'text-slate-200',
    topBorder: 'bg-gradient-to-r from-slate-400 to-sky-300',
    hoverBorder: 'hover:border-slate-300/45',
    swatch: 'bg-slate-400',
    softBadge: 'bg-slate-400/15 text-slate-200 border border-slate-300/25',
  },
};

export function resolveKcRole(user: AppUser): KcRole {
  const roleStr = String(user.role || '').toLowerCase();
  if (roleStr === 'admin' || roleStr === 'super_admin' || roleStr === 'superadmin') return 'Admin';
  if (roleStr === 'supervisor') return 'TeamLeader';
  if (Array.isArray((user as any).permissions) && (user as any).permissions.includes('page.admin')) return 'Admin';
  return 'Employee';
}

export function canManageCategories(role: KcRole): boolean {
  return role === 'Admin';
}

export function canApproveContent(role: KcRole): boolean {
  return role === 'Admin' || role === 'TeamLeader';
}

export function canAddOrEditContent(role: KcRole): boolean {
  return role === 'Admin' || role === 'TeamLeader' || role === 'ContentOwner';
}

export function formatKcDate(iso: string | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(isEn ? 'en-US' : 'ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function isSafeHttpUrl(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed);
}

export function isReviewExpired(reviewDate: string | undefined): boolean {
  if (!reviewDate) return false;
  const d = new Date(reviewDate);
  if (Number.isNaN(d.getTime())) return false;
  return d.getTime() < Date.now();
}

export function buildItemSearchBlob(item: KcItem, category?: KcCategory): string {
  const d = item.details || {};
  return [
    item.title,
    item.summary,
    category?.nameEn,
    category?.nameAr,
    item.owner,
    ...(item.tags || []),
    d.systemUrl,
    d.prodUrl,
    d.uatUrl,
    d.drUrl,
    d.systemOwner,
    d.responsibleTeam,
    d.supportContact,
    d.escalationContact,
    d.notes,
    d.contactName,
    d.department,
    d.jobTitle,
    d.email,
    d.phone,
    d.areaOfResponsibility,
    d.requestTypesHandled,
    d.alternativeContact,
    ...(d.steps || []),
    d.contentOwner,
    d.referenceType,
    d.code,
    d.meaning,
    d.recommendedAction,
    d.sqlQuery,
    d.templateType,
    d.fileName,
    d.bodyContent,
    d.announcementType,
    d.customBody,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export const KC_ROLE_LABELS: Record<KcRole, { en: string; ar: string }> = {
  Admin: { en: 'Admin', ar: 'مدير النظام' },
  TeamLeader: { en: 'Team Leader', ar: 'قائد فريق' },
  ContentOwner: { en: 'Content Owner', ar: 'مسؤول محتوى' },
  Employee: { en: 'Employee', ar: 'موظف' },
};

export const KC_REFERENCE_TYPES = [
  'Transaction Status Codes',
  'Response Codes',
  'Error Codes',
  'Account Types',
  'Machine Types',
  'Bank & Wallet References',
  'System References',
  'Approved SQL Queries',
  'Important URLs',
  'General',
] as const;

export const KC_TEMPLATE_TYPES = [
  'Excel Template',
  'Email Template',
  'Investigation Template',
  'Reconciliation Sheet',
  'Daily Report',
  'Standard Form',
  'PDF / Word Document',
] as const;

export const KC_ANNOUNCEMENT_TYPES = [
  'System Maintenance',
  'New System URL',
  'Updated Procedure',
  'Contact Change',
  'Operational Instruction',
] as const;
