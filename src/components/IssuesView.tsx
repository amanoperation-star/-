import React, { useState, useEffect } from 'react';
import { 
  Search, 
  FileSpreadsheet, 
  Play, 
  Pause, 
  Eye, 
  Edit3, 
  CheckCircle2, 
  Trash2, 
  Tag as TagIcon, 
  Clock, 
  AlertTriangle,
  User,
  GitMerge,
  MessageSquare,
  Phone,
  Globe,
  Building,
  Trello,
  LayoutGrid,
  List,
  Upload,
  Plus,
  Headset,
  Server
} from 'lucide-react';
import { Issue, AppUser, Priority, IssueStatus, CategoryRule } from '../types';
import { isTicketSlaBreached, getRemainingTimeFormatted, formatSecondsToHMS, calculateEffectiveWorkTime } from '../utils/sla';
import { exportTicketsToCSV } from '../utils/export';
import { hasPermission } from '../utils/permissions';
import { PriorityBadge, StatusBadge } from './Badges';
import { useAllTicketCollisions } from '../utils/collisionDetector';
import { CollisionAlertBanner } from './CollisionAlertBanner';
import { WhatsAppChatModal } from './WhatsAppChatModal';
import { IssuesSheetImportModal, ImportedTicketDraft } from './IssuesSheetImportModal';
import { ConfirmActionModal } from './ConfirmActionModal';
import { useLanguage } from '../context/LanguageContext';
import { StaleTicketsBanner } from './StaleTicketsBanner';
import { getStaleTickets, formatIdleDaysAr } from '../utils/staleTickets';
import { IssuesAnalyticsPanel } from './IssuesAnalyticsPanel';
import { LivePlaybookPanel } from './LivePlaybookPanel';

interface IssuesViewProps {
  issues: Issue[];
  tags: string[];
  users: AppUser[];
  currentUser: AppUser;
  onOpenDetails: (issue: Issue) => void;
  onOpenEdit: (issue: Issue) => void;
  onOpenResolve: (issue: Issue) => void;
  onDeleteIssue: (issueId: string) => void;
  onToggleTimer: (issue: Issue) => void;
  onQuickStatusChange: (issue: Issue, newStatus: IssueStatus) => void;
  onBulkChangeStatus: (issueIds: string[], newStatus: IssueStatus) => void;
  onBulkDelete: (issueIds: string[]) => void;
  onOpenCustomerProfile?: (clientName: string) => void;
  onOpenMergeModal?: (ticketIds: string[]) => void;
  initialFilterStatus?: string;
  onUpdatePhone?: (issueId: string, phone: string) => void;
  onClearAllTickets?: () => void;
  categories?: CategoryRule[];
  onBulkImportIssues?: (drafts: ImportedTicketDraft[], updateExistingById: boolean) => void;
  onOpenNewTicketModal?: () => void;
  appSkin?: 'standard' | 'amethyst' | 'cyberpunk' | 'ocean';
}

const MONTHS_AR = [
 "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
 "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
];

const isSameDay = (isoStr: string | undefined, y: number, m: number, d: number) => {
  if (!isoStr) return false;
  const date = new Date(isoStr);
  return date.getFullYear() === y && date.getMonth() === m && date.getDate() === d;
};

export const IssuesView: React.FC<IssuesViewProps> = ({
  issues,
  tags,
  users,
  currentUser,
  onOpenDetails,
  onOpenEdit,
  onOpenResolve,
  onDeleteIssue,
  onToggleTimer,
  onQuickStatusChange,
  onBulkChangeStatus,
  onBulkDelete,
  onOpenCustomerProfile,
  onOpenMergeModal,
  initialFilterStatus = 'ALL',
  onUpdatePhone,
  onClearAllTickets,
  categories = [],
  onBulkImportIssues,
  onOpenNewTicketModal,
  appSkin = 'standard',
}) => {
  const { language, direction, t } = useLanguage();
  const isEn = language === 'en';
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'kanban' | 'calendar'>(() => {
    try {
      const saved = localStorage.getItem('ISSUES_VIEW_MODE');
      return (saved === 'kanban' || saved === 'calendar') ? (saved as any) : 'table';
 } catch {
      return 'table';
 }
 });

  useEffect(() => {
    try {
      localStorage.setItem('ISSUES_VIEW_MODE', viewMode);
 } catch {}
 }, [viewMode]);

  // Calendar states
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [whatsAppIssue, setWhatsAppIssue] = useState<Issue | null>(null);
  const [draggedOverCol, setDraggedOverCol] = useState<string | null>(null);
  const [isSheetImportOpen, setIsSheetImportOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
 } | null>(null);

  // Hook to watch collisions on all tickets in real-time
  const collisionsMap = useAllTicketCollisions(currentUser);

  // Live ticker to update active running stopwatch timers smoothly every 1000ms
  const [, setIssuesTimerTick] = useState(0);
  useEffect(() => {
    const hasRunning = issues.some((i) => i.isWorkingNow && i.status !== 'Resolved' && i.status !== 'Closed');
    if (!hasRunning) return;
    const interval = setInterval(() => {
      setIssuesTimerTick((t) => (t + 1) % 1000000);
 }, 1000);
    return () => clearInterval(interval);
 }, [issues]);
  const [filterTag, setFilterTag] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState(initialFilterStatus);
  const [filterPriority, setFilterPriority] = useState('ALL');
  const [filterOwner, setFilterOwner] = useState('ALL');
  const [filterService, setFilterService] = useState('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [ticketSourceFilter, setTicketSourceFilter] = useState<'ALL' | 'CLIENT' | 'INTERNAL'>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Status Counts for fast status switching
  const openCount = issues.filter((i) => i.status === 'Open').length;
  const inProgressCount = issues.filter((i) => i.status === 'In Progress').length;
  const breachedCount = issues.filter((i) => isTicketSlaBreached(i.createdAt, i.dueDate, i.status)).length;
  const resolvedCount = issues.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length;
  const externalCount = issues.filter((i) => i.isExternalOwner).length;
  const clientTicketsCount = issues.filter((i) => i.submittedByClient).length;
  const internalTicketsCount = issues.filter((i) => !i.submittedByClient).length;
  const totalCount = issues.length;

  // Filtering
  const filteredIssues = issues.filter((item) => {
    const breached = isTicketSlaBreached(item.createdAt, item.dueDate, item.status);
    
    // Ticket source filter
    if (ticketSourceFilter === 'CLIENT' && !item.submittedByClient) return false;
    if (ticketSourceFilter === 'INTERNAL' && item.submittedByClient) return false;

    // Status filter
    if (filterStatus === 'Breached') {
      if (!breached) return false;
 } else if (filterStatus !== 'ALL') {
      if (item.status !== filterStatus) return false;
 }

    // Tag filter
    if (filterTag !== 'ALL' && item.tag !== filterTag) return false;

    // Priority filter
    if (filterPriority !== 'ALL' && item.priority !== filterPriority) return false;

    // Owner filter
    if (filterOwner === 'EXTERNAL_ALL') {
      if (!item.isExternalOwner) return false;
 } else if (filterOwner === 'INTERNAL_ALL') {
      if (item.isExternalOwner) return false;
 } else if (filterOwner !== 'ALL' && !item.owner.includes(filterOwner)) {
      return false;
 }

    // Service / System filter (from analytics chart)
    if (filterService !== 'ALL') {
      const directSrv = (item.serviceSystem || '').trim();
      let resolvedSrv = directSrv && directSrv !== 'غير محدد' ? directSrv : '';
      if (!resolvedSrv && Array.isArray(item.timeline)) {
        for (let idx = 0; idx < item.timeline.length; idx += 1) {
          const ev = item.timeline[idx];
          if (ev?.title === 'تحديد الخدمة / النظام' && ev.details && ev.details !== 'غير محدد') {
            resolvedSrv = ev.details.trim();
            break;
          }
        }
      }
      if (resolvedSrv !== filterService) return false;
    }

    // Category filter (from analytics chart)
    if (filterCategory !== 'ALL' && (item.type || '').trim() !== filterCategory) return false;

    // Search query
    if (search.trim()) {
      const q = search.toLowerCase();
      const match =
        item.client.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.tag && item.tag.toLowerCase().includes(q)) ||
        item.desc.toLowerCase().includes(q) ||
        item.owner.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q) ||
        (item.serviceSystem && item.serviceSystem.toLowerCase().includes(q)) ||
        (item.externalOwnerDetails?.company && item.externalOwnerDetails.company.toLowerCase().includes(q)) ||
        (item.externalOwnerDetails?.name && item.externalOwnerDetails.name.toLowerCase().includes(q)) ||
        (item.externalOwnerDetails?.externalTicketId && item.externalOwnerDetails.externalTicketId.toLowerCase().includes(q));
      if (!match) return false;
 }

    return true;
 });

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(filteredIssues.map((i) => i.id));
 } else {
      setSelectedIds([]);
 }
 };

  const handleSelectOne = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => [...prev, id]);
 } else {
      setSelectedIds((prev) => prev.filter((item) => item !== id));
 }
 };

  const getPriorityBadge = (p: Priority) => <PriorityBadge priority={p} />;

  const getStatusBadge = (st: IssueStatus) => <StatusBadge status={st} />;

  const staleById = React.useMemo(() => {
    const map = new Map<string, { idleDays: number; severity: 'warning' | 'danger' }>();
    getStaleTickets(issues, 2).forEach((s) => {
      map.set(String(s.issue.id), { idleDays: s.idleDays, severity: s.severity });
    });
    return map;
  }, [issues]);

  return (
    <div className="space-y-4">
      {/* Unified Section Header & Quick Guide — Direct Tickets & Technical Issues Log */}
      <div className="rounded-2xl bg-gradient-to-l from-sky-600 to-blue-700 dark:from-sky-900/90 dark:to-blue-950/90 border border-sky-400/35 px-4 py-3.5 text-white shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Headset className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-white">
                  {isEn ? 'Direct Client Tickets & Technical Issues' : 'بلاغات العملاء المباشرة'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white border border-white/25">
                  {isEn ? 'Unified Log' : 'سجل موحّد لكل البلاغات والمشاكل'}
                </span>
              </div>
              <p className="text-[11px] text-sky-100/90 mt-0.5">
                {isEn
                  ? 'Central hub to log and track all client requests, technical issues, and affected systems with full SLA & history.'
                  : 'المركز الرئيسي لتسجيل ومتابعة بلاغات العملاء والمشاكل الفنية والأنظمة مع عداد SLA وسجل الإجراءات الكامل.'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
          <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2">
            <div className="font-black text-white mb-0.5">
              {isEn ? 'What gets logged here' : 'إيه اللي بيتسجل هنا؟'}
            </div>
            <p className="text-sky-100/90 leading-snug">
              {isEn
                ? 'Everything in one place: client complaints & requests, technical incidents, affected systems/services, and vendor cases.'
                : 'كل التذاكر في مكان واحد: شكاوى وطلبات العملاء، المشاكل الفنية، وأعطال الأنظمة والخدمات أو الجهات الخارجية.'}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2">
            <div className="font-black text-white mb-0.5">
              {isEn ? 'Tracked details' : 'البيانات المتابعة هنا'}
            </div>
            <p className="text-sky-100/90 leading-snug">
              {isEn
                ? 'Service/System, next step, last action & history timeline, ticket opener, live SLA & work timer, and 2-day alert.'
                : 'الخدمة / النظام + الخطوة القادمة + آخر إجراء وسجل التحديثات + فاتح التذكرة + SLA وعداد العمل + تنبيه اليومين.'}
            </p>
          </div>
          <div className="rounded-xl bg-sky-950/35 border border-white/15 px-3 py-2">
            <div className="font-black text-cyan-200 mb-0.5">
              {isEn ? 'Live analytics & table' : 'التحليلات والمتابعة الفورية'}
            </div>
            <p className="text-sky-100/90 leading-snug">
              {isEn
                ? 'Top affected systems and status distribution with click-to-filter synced directly to the Technical Issues Log Table.'
                : 'عرض فوري لأبرز الأنظمة تأثراً وتوزيع الحالات مع تصفية مباشرة داخل «جدول سجل المشاكل الفنية».'}
            </p>
          </div>
        </div>
      </div>

      {/* Professional Stale Tickets Radar (2+ days open without any comment) */}
      <StaleTicketsBanner
        issues={issues}
        onOpenDetails={onOpenDetails}
        defaultThresholdDays={2}
      />

      {/* Modern Interactive Analytics: Top Affected Systems & Status Distribution */}
      <IssuesAnalyticsPanel
        issues={issues}
        isEn={isEn}
        activeStatus={filterStatus}
        activeService={filterService}
        activeCategory={filterCategory}
        onSelectStatus={setFilterStatus}
        onSelectService={setFilterService}
        onSelectCategory={setFilterCategory}
        onSelectExternalWaiting={() => {
          setFilterOwner('EXTERNAL_ALL');
          setFilterStatus('ALL');
        }}
      />

      {/* Live Solution Playbook (Auto-built catalog & instant lookup from resolved tickets) */}
      <LivePlaybookPanel
        issues={issues}
        onOpenDetails={onOpenDetails}
        isEn={isEn}
      />

      {/* Top Filter and Controls Bar (Clean 2-Row Executive Toolbar) */}
      <div className="bg-white dark:bg-slate-900/95 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
        {/* Row 1: Search Input + Primary Action + Secondary Utilities + View Switcher */}
        <div className="flex flex-col xl:flex-row gap-2.5 xl:items-center justify-between">
          {/* Search Input (generous breathing room) */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isEn
                  ? 'Search by client, code (INC-..), tag, system, or assignee...'
                  : 'بحث سريع باسم العميل، الكود (INC-..)، الخدمة، الوسم، أو المسؤول...'
              }
              className="w-full pr-9 pl-3 py-2 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 transition-colors"
            />
          </div>

          {/* Actions Group + View Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Primary CTA: New Ticket */}
            {onOpenNewTicketModal && hasPermission(currentUser, 'tickets.create') && (
              <button
                type="button"
                onClick={onOpenNewTicketModal}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                title={isEn ? 'Create a new ticket' : 'إضافة تذكرة جديدة'}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'New Ticket' : 'إضافة تذكرة جديدة'}</span>
              </button>
            )}

            {/* Secondary Utility Actions (Subdued Outlined Style) */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer border whitespace-nowrap shrink-0 ${
                  showAdvancedFilters
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-700'
                    : 'bg-white dark:bg-slate-950/60 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/80'
                }`}
                title="تصفية وعرض متقدم للتذاكر"
              >
                <span>{isEn ? 'Filters' : 'التصفية المتقدمة'}</span>
                {(filterTag !== 'ALL' || filterStatus !== 'ALL' || filterPriority !== 'ALL' || filterOwner !== 'ALL') && (
                  <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">•</span>
                )}
              </button>

              {onBulkImportIssues && (
                <button
                  type="button"
                  onClick={() => setIsSheetImportOpen(true)}
                  className="px-3 py-2 bg-white dark:bg-slate-950/60 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  title={isEn ? 'Upload Excel/CSV sheet to import multiple tickets at once' : 'رفع شيت إكسل أو CSV لاستيراد المشاكل مرة واحدة'}
                >
                  <Upload className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span>{isEn ? 'Upload Sheet' : 'رفع شيت مشاكل'}</span>
                </button>
              )}

              {(hasPermission(currentUser, 'ui.export_tools') || hasPermission(currentUser, 'reports.export')) && (
                <button
                  type="button"
                  onClick={() => exportTicketsToCSV(filteredIssues)}
                  className="px-3 py-2 bg-white dark:bg-slate-950/60 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  title="تصدير تقرير إكسيل كامل يدعم اللغة العربية بـ UTF-8 BOM"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="hidden sm:inline">{isEn ? 'Export CSV' : 'تصدير CSV'}</span>
                </button>
              )}
            </div>

            {/* Clean Segmented View Switcher */}
            <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950/80 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 gap-0.5 select-none shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="عرض القائمة المدمجة وكثافة البيانات (Compact List View)"
              >
                <List className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'List' : 'القائمة المدمجة'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  viewMode === 'kanban'
                    ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="عرض لوحة كانبان التفاعلية"
              >
                <Trello className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Kanban' : 'الكانبان'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  viewMode === 'calendar'
                    ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="عرض تقويم المهام الشهري ومواعيد الاستحقاق"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Calendar' : 'التقويم'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Calm Unified Filter Strip (Source | Status) */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-2.5">
          {/* Group A: Source Segmented Control */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 shrink-0 hidden sm:inline">
              {isEn ? 'Source:' : 'المصدر:'}
            </span>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 dark:bg-slate-950/75 border border-slate-200/80 dark:border-slate-800 gap-0.5 text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => setTicketSourceFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  ticketSourceFilter === 'ALL'
                    ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>كل التذاكر</span>
                <span className="font-mono tabular-nums opacity-75">({totalCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setTicketSourceFilter('CLIENT')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  ticketSourceFilter === 'CLIENT'
                    ? 'bg-white dark:bg-slate-800 text-purple-700 dark:text-purple-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Globe className="w-3 h-3 shrink-0" />
                <span>بلاغات العملاء الواردة</span>
                <span className="font-mono tabular-nums opacity-75">({clientTicketsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setTicketSourceFilter('INTERNAL')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  ticketSourceFilter === 'INTERNAL'
                    ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>التذاكر الداخلية (فريق العمل)</span>
                <span className="font-mono tabular-nums opacity-75">({internalTicketsCount})</span>
              </button>
            </div>
          </div>

          {/* Group B: Status Segmented Control */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 shrink-0 hidden sm:inline">
              {isEn ? 'Status:' : 'الحالة:'}
            </span>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 dark:bg-slate-950/75 border border-slate-200/80 dark:border-slate-800 gap-0.5 text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFilterStatus('ALL');
                  setFilterOwner('ALL');
                  setFilterService('ALL');
                  setFilterCategory('ALL');
                }}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  filterStatus === 'ALL' && filterOwner === 'ALL' && filterService === 'ALL' && filterCategory === 'ALL'
                    ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>جميع التذاكر (الكل)</span>
                <span className="font-mono tabular-nums opacity-75">({totalCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterStatus('Open')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  filterStatus === 'Open'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>التذاكر المفتوحة (Open)</span>
                <span className="font-mono tabular-nums opacity-75">({openCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterStatus('In Progress')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  filterStatus === 'In Progress'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>قيد العمل (In Progress)</span>
                <span className="font-mono tabular-nums opacity-75">({inProgressCount})</span>
              </button>

              {breachedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setFilterStatus('Breached')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    filterStatus === 'Breached'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                  }`}
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>متأخرة SLA</span>
                  <span className="font-mono tabular-nums opacity-90">({breachedCount})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setFilterStatus('Resolved')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  filterStatus === 'Resolved'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>تم الحل والإغلاق</span>
                <span className="font-mono tabular-nums opacity-75">({resolvedCount})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFilterOwner('EXTERNAL_ALL');
                  setFilterStatus('ALL');
                }}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  filterOwner === 'EXTERNAL_ALL'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Globe className="w-3 h-3 shrink-0" />
                <span>أطراف خارجية (External)</span>
                <span className="font-mono tabular-nums opacity-75">({externalCount})</span>
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-3">

          {/* Collapsible Advanced Filters Shelf */}
          {showAdvancedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-slate-50/50 dark:bg-slate-900/35 border border-slate-200 dark:border-slate-800/80 rounded-2xl animate-fadeIn">
              {/* Tag Filter */}
              <div className="space-y-1">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400">فلترة بالوسم (Tag):</label>
                <select
                  value={filterTag}
                  onChange={(e) => setFilterTag(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-350 dark:border-slate-750 text-slate-700 dark:text-slate-200 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="ALL">جميع الوسوم (Tags)</option>
                  {tags.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div className="space-y-1">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400">فلترة بالحالة (Status):</label>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-350 dark:border-slate-750 text-slate-700 dark:text-slate-200 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="ALL">جميع الحالات</option>
                  <option value="Open">Open (مفتوحة)</option>
                  <option value="In Progress">In Progress (قيد العمل)</option>
                  <option value="Pending">Pending (معلقة)</option>
                  <option value="Resolved">Resolved (تم الحل)</option>
                  <option value="Closed">Closed (مغلقة)</option>
                  <option value="Breached">تجاوزت الـ SLA فقط</option>
                </select>
              </div>

              {/* Priority Filter */}
              <div className="space-y-1">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400">فلترة بالأولوية (Priority):</label>
                <select
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-350 dark:border-slate-750 text-slate-700 dark:text-slate-200 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="ALL">جميع الأولويات</option>
                  <option value="Critical">Critical (حرج)</option>
                  <option value="High">High (عالي)</option>
                  <option value="Medium">Medium (متوسط)</option>
                  <option value="Low">Low (منخفض)</option>
                </select>
              </div>

              {/* Owner Filter */}
              <div className="space-y-1">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400">فلترة بالمسؤول (Owner):</label>
                <select
                  value={filterOwner}
                  onChange={(e) => setFilterOwner(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-350 dark:border-slate-750 text-slate-700 dark:text-slate-200 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="ALL">جميع المسؤولين (داخلي وخارجي)</option>
                  <option value="EXTERNAL_ALL">جميع الأطراف الخارجية (External)</option>
                  <option value="INTERNAL_ALL">فريق العمل الداخلي فقط (Internal)</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Bulk Actions Banner */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-2xl">
            <span className="text-xs font-bold text-indigo-800 dark:text-indigo-300">
              تم تحديد ({selectedIds.length}) تذكرة
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenMergeModal && selectedIds.length >= 2 && (
                <button
                  onClick={() => onOpenMergeModal(selectedIds)}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-xs"
                  title="دمج التذاكر المحددة في تذكرة رئيسية واحدة"
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  <span>دمج التذاكر المحددة ({selectedIds.length})</span>
                </button>
              )}
              <button
                onClick={() => {
                  onBulkChangeStatus(selectedIds, 'In Progress');
                  setSelectedIds([]);
 }}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition"
              >
                تحويل إلى قيد العمل
              </button>
              <button
                onClick={() => {
                  onBulkChangeStatus(selectedIds, 'Resolved');
                  setSelectedIds([]);
 }}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition"
              >
                تحويل إلى تم الحل
              </button>
              <button
                type="button"
                onClick={() => {
                  const idsToDelete = [...selectedIds];
                  setConfirmState({
                    title: isEn ? 'Delete Selected Tickets' : 'حذف التذاكر المحددة',
                    message: isEn
                      ? `Are you sure you want to permanently delete ${idsToDelete.length} selected ticket(s)?`
                      : `هل أنت متأكد من حذف ${idsToDelete.length} تذكرة محددة نهائياً من السحابة والشبكة؟`,
                    confirmLabel: isEn ? 'Delete Selected' : 'تأكيد حذف المحدد',
                    onConfirm: () => {
                      onBulkDelete(idsToDelete);
                      setSelectedIds([]);
 },
 });
 }}
                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition shadow shadow-rose-600/20 cursor-pointer"
              >
                حذف المحدد
              </button>

              {onClearAllTickets && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmState({
                      title: isEn ? 'Clear All Tickets' : 'تفريغ كافة التذاكر',
                      message: isEn
                        ? 'Final warning: permanently delete all tickets from the system and cloud database? This cannot be undone.'
                        : 'تحذير نهائي: هل أنت متأكد من مسح وتفريغ كافة التذاكر والبلاغات نهائياً من المنظومة وقاعدة البيانات وسحابة Supabase؟ لا يمكن استرجاعها بعد الحذف.',
                      confirmLabel: isEn ? 'Clear All' : 'تأكيد التفريغ النهائي',
                      onConfirm: () => {
                        onClearAllTickets();
                        setSelectedIds([]);
 },
 });
 }}
                  className="px-2.5 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-bold transition border border-rose-400/40 shadow cursor-pointer"
                >
                  تفريغ كافة التذاكر
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Drag & Drop Handlers */}
      {(() => {
        const handleDragStart = (e: React.DragEvent, ticketId: string) => {
          e.dataTransfer.setData('text/plain', ticketId);
 };

        const handleDragOver = (e: React.DragEvent, colStatus: string) => {
          e.preventDefault();
          if (draggedOverCol !== colStatus) {
            setDraggedOverCol(colStatus);
 }
 };

        const handleDrop = (e: React.DragEvent, targetStatus: IssueStatus) => {
          e.preventDefault();
          setDraggedOverCol(null);
          const ticketId = e.dataTransfer.getData('text/plain');
          if (!ticketId) return;
          const ticket = issues.find((i) => i.id === ticketId);
          if (ticket && ticket.status !== targetStatus) {
            if (onQuickStatusChange) {
              onQuickStatusChange(ticket, targetStatus);
 }
 }
 };

        return (
          <>
            {viewMode === 'table' ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden animate-fadeIn">
                {/* Table Section Title Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60">
                  <div className="flex items-center gap-2 min-w-0">
                    <Server className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {isEn ? 'Technical Issues Log Table' : 'جدول سجل المشاكل الفنية'}
                    </h3>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {isEn ? `${filteredIssues.length} records` : `${filteredIssues.length} سجل`}
                    </span>
                  </div>
                  {(filterService !== 'ALL' || filterCategory !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterService('ALL');
                        setFilterCategory('ALL');
                      }}
                      className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {filterService !== 'ALL'
                        ? (isEn ? `System: ${filterService} (Clear)` : `النظام: ${filterService} (إلغاء)`)
                        : (isEn ? `Category: ${filterCategory} (Clear)` : `التصنيف: ${filterCategory} (إلغاء)`)}
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto custom-scrollbar">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-slate-100/90 dark:bg-slate-950/90 border-b border-slate-200/90 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold text-[11px] select-none sticky top-0 z-10 backdrop-blur-xs">
                      <tr>
                        <th className="py-2.5 px-2.5 w-8 text-center">
                          <input
                            type="checkbox"
                            checked={
                              filteredIssues.length > 0 && selectedIds.length === filteredIssues.length
 }
                            onChange={(e) => handleSelectAll(e.target.checked)}
                            className="rounded bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 cursor-pointer"
                          />
                        </th>
                        <th className="py-2.5 px-2.5 w-24 font-mono">{isEn ? 'Code' : 'الكود'}</th>
                        <th className="py-2.5 px-2.5 min-w-[160px]">{isEn ? 'Client & Tag' : 'العميل والوسم'}</th>
                        <th className="py-2.5 px-2.5 min-w-[190px]">{isEn ? 'Category & Title' : 'التصنيف والوصف'}</th>
                        <th
                          className="py-2.5 px-2.5 min-w-[160px] whitespace-nowrap"
                          title="الخدمة / النظام (Issue Service / System)"
                        >
                          {isEn ? 'Service / System' : 'الخدمة / النظام'}
                        </th>
                        <th className="py-2.5 px-2.5 w-36">{isEn ? 'Assignee' : 'المُسنَد إليه'}</th>
                        <th className="py-2.5 px-2.5 w-28 whitespace-nowrap">{isEn ? 'Work Timer' : 'عداد العمل'}</th>
                        <th className="py-2.5 px-2.5 w-20 text-center whitespace-nowrap">{isEn ? 'Priority' : 'الأولوية'}</th>
                        <th className="py-2.5 px-2.5 w-24 text-center whitespace-nowrap">{isEn ? 'Status' : 'الحالة'}</th>
                        <th className="py-2.5 px-2.5 w-24 text-center whitespace-nowrap">{isEn ? 'SLA Due' : 'مهلة SLA'}</th>
                        <th className="py-2.5 px-2.5 w-28 text-center whitespace-nowrap">{isEn ? 'Actions' : 'الإجراءات'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-150 dark:divide-slate-800/70 text-xs">
                      {filteredIssues.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="text-center py-10 text-slate-500 dark:text-slate-400">
                            <div className="max-w-md mx-auto space-y-2.5">
                              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                {filterStatus === 'Open'
                                  ? 'لا توجد تذاكر جديدة بحالة مفتوحة حالياً (تم حل أو معالجة كافة البلاغات)'
                                  : 'لا توجد تذاكر تطابق شروط البحث والفلترة'}
                              </p>
                              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                                {filterStatus === 'Open'
                                  ? 'يمكنك استعراض التذاكر قيد العمل أو جميع التذاكر من الأزرار أدناه:'
                                  : 'جرب تغيير معايير الفلترة أو مسح حقول البحث'}
                              </p>
                              <div className="flex flex-wrap justify-center gap-2 pt-1.5">
                                {filterStatus !== 'ALL' && (
                                  <button
                                    type="button"
                                    onClick={() => setFilterStatus('ALL')}
                                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                                  >
                                    عرض الكل ({totalCount})
                                  </button>
                                )}
                                {inProgressCount > 0 && filterStatus !== 'In Progress' && (
                                  <button
                                    type="button"
                                    onClick={() => setFilterStatus('In Progress')}
                                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                                  >
                                    قيد العمل ({inProgressCount})
                                  </button>
                                )}
                                {resolvedCount > 0 && filterStatus !== 'Resolved' && (
                                  <button
                                    type="button"
                                    onClick={() => setFilterStatus('Resolved')}
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                                  >
                                    المحلولة ({resolvedCount})
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredIssues.map((item) => {
                          const isBreached = isTicketSlaBreached(item.createdAt, item.dueDate, item.status);
                          const remaining = getRemainingTimeFormatted(item.dueDate, item.status);
                          const isSelected = selectedIds.includes(item.id);
                          const hasCollision = collisionsMap[item.id] && collisionsMap[item.id].length > 0;

                          // Side color line based on status / priority / breach
                          const borderClass = hasCollision
                            ? 'border-r-amber-500 bg-amber-500/5 dark:bg-amber-500/10'
                            : isBreached
                            ? 'border-r-rose-500 bg-rose-50/40 dark:bg-rose-950/20'
                            : item.isWorkingNow
                            ? 'border-r-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20'
                            : item.status === 'In Progress'
                            ? 'border-r-blue-500'
                            : item.status === 'Resolved' || item.status === 'Closed'
                            ? 'border-r-emerald-400'
                            : 'border-r-slate-300 dark:border-r-slate-700';

                          return (
                            <tr
                              key={item.id}
                              onClick={(e) => {
                                const target = e.target as HTMLElement;
                                if (target.closest('input[type="checkbox"], button, a')) return;
                                onOpenDetails(item);
 }}
                              className={`cursor-pointer transition-all duration-150 border-r-[3.5px] ${borderClass} ${
                                isSelected
                                  ? 'bg-indigo-50/70 dark:bg-indigo-950/40'
                                  : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/60'
 }`}
                            >
                              {/* Checkbox */}
                              <td className="py-2 px-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={(e) => handleSelectOne(item.id, e.target.checked)}
                                  className="rounded bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 cursor-pointer"
                                />
                              </td>

                              {/* Ticket ID */}
                              <td className="py-2 px-2.5 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onOpenDetails(item)}
                                    className="font-mono font-black text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300 hover:underline flex items-center gap-1 cursor-pointer"
                                  >
                                    {item.isWorkingNow && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block shrink-0"></span>
                                    )}
                                    <span>{item.id}</span>
                                  </button>
                                  {staleById.has(String(item.id)) && (() => {
                                    const st = staleById.get(String(item.id))!;
                                    return (
                                      <span
                                        title={`مفتوحة بدون أي تعليق منذ ${formatIdleDaysAr(st.idleDays)}`}
                                        className={`px-1.5 py-0.5 rounded-md text-[9px] font-black border ${
                                          st.severity === 'danger'
                                            ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                                            : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                                        }`}
                                      >
                                        +{st.idleDays}ي
                                      </span>
                                    );
                                  })()}
                                </div>
                              </td>

                              {/* Client & Tag */}
                              <td className="py-2 px-2.5">
                                <div className="space-y-0.5 max-w-[220px]">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-slate-900 dark:text-slate-100 text-xs truncate max-w-[130px]" title={item.client}>
                                      {item.client}
                                    </span>
                                    {onOpenCustomerProfile && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onOpenCustomerProfile(item.client);
 }}
                                        className="p-0.5 rounded text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950 transition cursor-pointer"
                                        title={`عرض بطاقة العميل الشاملة 360° لـ (${item.client})`}
                                      >
                                        <User className="w-2.5 h-2.5" />
                                      </button>
                                    )}

                                    {/* 1-Click WhatsApp Quick Action */}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setWhatsAppIssue(item);
 }}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-[9px] font-bold transition cursor-pointer active:scale-95"
                                      title={`مراسلة العميل (${item.client}) عبر واتساب بنقرة واحدة`}
                                    >
                                      <MessageSquare className="w-2.5 h-2.5 fill-emerald-600/20 text-emerald-600 dark:text-emerald-400" />
                                      <span>واتساب</span>
                                    </button>
                                  </div>

                                  {/* Collision Detection Live Chip */}
                                  {collisionsMap[item.id] && collisionsMap[item.id].length > 0 && (
                                    <div>
                                      <CollisionAlertBanner viewers={collisionsMap[item.id]} compact />
                                    </div>
                                  )}

                                  <div className="flex items-center gap-1 flex-wrap">
                                    {item.tag && (
                                      <span className="inline-flex items-center gap-0.5 text-[9px] text-amber-700 dark:text-amber-400 font-semibold bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.2 rounded">
                                        <TagIcon className="w-2 h-2" />
                                        <span>{item.tag}</span>
                                      </span>
                                    )}
                                    {item.mergedIntoTicketId && (
                                      <span className="inline-flex items-center gap-0.5 text-[9px] px-1 py-0.2 rounded font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                                        <GitMerge className="w-2 h-2" />
                                        <span>مدمجة مع {item.mergedIntoTicketId}</span>
                                      </span>
                                    )}
                                    {item.mergedTicketIds && item.mergedTicketIds.length > 0 && (
                                      <span className="inline-flex items-center gap-0.5 text-[9px] px-1 py-0.2 rounded font-bold bg-indigo-100 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800">
                                        <GitMerge className="w-2 h-2" />
                                        <span>مدمج ({item.mergedTicketIds.length})</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* Category & Description */}
                              <td className="py-2 px-2.5">
                                <div className="space-y-0.5 max-w-[240px] xl:max-w-xs">
                                  <span className="inline-block text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                                    {item.type}
                                  </span>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight" title={item.desc}>
                                    {item.desc || 'لا يوجد وصف إضافي'}
                                  </p>
                                </div>
                              </td>

                              {/* Issue Service / System */}
                              <td className="py-2 px-2.5">
                                {(() => {
                                  const directSrv = (item.serviceSystem || '').trim();
                                  let srv = directSrv && directSrv !== 'غير محدد' ? directSrv : '';
                                  if (!srv && Array.isArray(item.timeline)) {
                                    for (let idx = 0; idx < item.timeline.length; idx += 1) {
                                      const ev = item.timeline[idx];
                                      if (ev?.title === 'تحديد الخدمة / النظام' && ev.details && ev.details !== 'غير محدد') {
                                        srv = ev.details.trim();
                                        break;
                                      }
                                    }
                                  }
                                  return srv ? (
                                    <span
                                      dir="auto"
                                      title={srv}
                                      className="inline-block text-[11px] font-semibold text-sky-700 dark:text-sky-300 max-w-[170px] truncate align-middle"
                                    >
                                      {srv}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-400 dark:text-slate-600">—</span>
                                  );
                                })()}
                              </td>

                              {/* Assignee & Team */}
                              <td className="py-2 px-2.5">
                                {item.isExternalOwner ? (
                                  <div className="space-y-0.5 max-w-[140px]">
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950/70 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-bold text-[9px]">
                                      <Globe className="w-2 h-2" />
                                      <span>خارجي: {item.owner}</span>
                                    </span>
                                    {item.externalOwnerDetails?.company && (
                                      <span className="text-[9px] text-slate-500 dark:text-slate-400 block truncate" title={item.externalOwnerDetails.company}>
{item.externalOwnerDetails.company}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="space-y-0.5 max-w-[130px]">
                                    <span className="font-bold text-slate-800 dark:text-slate-200 text-xs block truncate" title={item.owner}>
                                      {item.owner}
                                    </span>
                                    <span className="text-[10px] text-slate-400 dark:text-slate-500 block truncate" title={item.assigned}>
                                      {item.assigned}
                                    </span>
                                  </div>
                                )}
                              </td>

                              {/* Work Timer */}
                              <td className="py-2 px-2.5 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span className={`font-mono text-xs font-bold flex items-center gap-1 ${item.isWorkingNow ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}>
                                    <Clock className={`w-3 h-3 ${item.isWorkingNow ? 'text-emerald-500 animate-spin' : 'text-slate-400'}`} />
                                    <span>{formatSecondsToHMS(calculateEffectiveWorkTime(item))}</span>
                                  </span>
                                  {item.status !== 'Resolved' && item.status !== 'Closed' && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onToggleTimer(item);
 }}
                                      className={`p-1 rounded-md transition cursor-pointer shadow-2xs ${
                                        item.isWorkingNow
                                          ? 'bg-rose-600 text-white'
                                          : 'bg-slate-100 hover:bg-emerald-600 hover:text-white dark:bg-slate-800 text-slate-600 dark:text-slate-400'
 }`}
                                      title={item.isWorkingNow ? 'إيقاف مؤقت للعداد' : 'بدء العمل وتشغيل العداد'}
                                    >
                                      {item.isWorkingNow ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                                    </button>
                                  )}
                                </div>
                              </td>

                              {/* Priority */}
                              <td className="py-2 px-2.5 whitespace-nowrap text-center">
                                <div className="inline-flex justify-center scale-95 origin-center">
                                  {getPriorityBadge(item.priority)}
                                </div>
                              </td>

                              {/* Status */}
                              <td className="py-2 px-2.5 whitespace-nowrap text-center">
                                <div className="inline-flex justify-center scale-95 origin-center">
                                  {getStatusBadge(item.status)}
                                </div>
                              </td>

                              {/* SLA */}
                              <td className="py-2 px-2.5 font-mono text-center whitespace-nowrap">
                                {isBreached ? (
                                  <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-900 text-[10px] font-black">
                                    <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                    <span>{remaining.text}</span>
                                  </div>
                                ) : (
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                      item.status === 'Resolved' || item.status === 'Closed'
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                                        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300'
 }`}
                                  >
                                    {remaining.text}
                                  </span>
                                )}
                              </td>

                              {/* Actions */}
                              <td className="py-2 px-2.5 text-center whitespace-nowrap">
                                <div className="inline-flex items-center justify-center gap-1">
                                  {/* WhatsApp Client Direct Chat */}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setWhatsAppIssue(item);
 }}
                                    className="p-1 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 rounded-md transition cursor-pointer"
                                    title={`مراسلة العميل (${item.client}) عبر واتساب`}
                                  >
                                    <MessageSquare className="w-3.5 h-3.5 fill-emerald-600/20" />
                                  </button>

                                  {/* View Details */}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenDetails(item);
 }}
                                    className="p-1 text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition cursor-pointer"
                                    title="عرض التفاصيل والتايم لاين"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Edit */}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenEdit(item);
 }}
                                    className="p-1 text-amber-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition cursor-pointer"
                                    title="تعديل بيانات التذكرة"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Resolve (if open) */}
                                  {item.status !== 'Resolved' && item.status !== 'Closed' && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenResolve(item);
 }}
                                      className="p-1 text-emerald-600 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition cursor-pointer"
                                      title="حل وإغلاق التذكرة"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  {/* Delete */}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConfirmState({
                                        title: isEn ? `Delete Ticket ${item.id}` : `حذف التذكرة ${item.id}`,
                                        message: isEn
                                          ? `Are you sure you want to permanently delete ticket ${item.id}?`
                                          : `هل أنت متأكد من حذف التذكرة ${item.id} نهائياً؟`,
                                        confirmLabel: isEn ? 'Delete Ticket' : 'حذف التذكرة',
                                        onConfirm: () => {
                                          onDeleteIssue(item.id);
                                          setSelectedIds((prev) => prev.filter((id) => id !== item.id));
 },
 });
 }}
                                    className="p-1 text-rose-600 dark:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition cursor-pointer"
                                    title={isEn ? 'Delete Ticket' : 'حذف التذكرة'}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
 })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : viewMode === 'kanban' ? (
              /* KANBAN BOARD VIEW WITH PREMIUM 3D GLASSMORPHIC CARDS */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 overflow-x-auto pb-4 animate-fadeIn [perspective:1000px]" dir={direction}>
                {[
                  { status: 'Open', label: '🆕 مفتوحة (Open)', bgClass: 'bg-rose-500/5', borderClass: 'border-rose-500/20', textClass: 'text-rose-600 dark:text-rose-400' },
                  { status: 'In Progress', label: 'قيد العمل (In Progress)', bgClass: 'bg-indigo-500/5', borderClass: 'border-indigo-500/20', textClass: 'text-indigo-600 dark:text-indigo-400' },
                  { status: 'Pending', label: '⏳ معلقة (Pending)', bgClass: 'bg-amber-500/5', borderClass: 'border-amber-500/20', textClass: 'text-amber-600 dark:text-amber-400' },
                  { status: 'Resolved', label: 'تم الحل (Resolved)', bgClass: 'bg-emerald-500/5', borderClass: 'border-emerald-500/20', textClass: 'text-emerald-600 dark:text-emerald-400' },
                  { status: 'Closed', label: 'مغلقة (Closed)', bgClass: 'bg-slate-500/5', borderClass: 'border-slate-500/20', textClass: 'text-slate-600 dark:text-slate-400' },
                ].map((col) => {
                  const colIssues = filteredIssues.filter((i) => i.status === col.status);
                  
                  // Compute theme-specific columns styling
                  const isOver = draggedOverCol === col.status;
                  let columnGlowClass = "";
                  if (appSkin === 'amethyst') {
                    columnGlowClass = isOver 
                      ? "shadow-[0_10px_40px_rgba(139,92,246,0.3)] border-purple-500 bg-purple-500/15 scale-[1.02] backdrop-blur-md" 
                      : "shadow-[0_4px_25px_rgba(139,92,246,0.06)] border-purple-200/40 dark:border-purple-900/30 bg-purple-500/5 dark:bg-indigo-950/10 backdrop-blur-md";
 } else if (appSkin === 'cyberpunk') {
                    columnGlowClass = isOver 
                      ? "shadow-[0_10px_40px_rgba(244,63,94,0.35)] border-rose-500 bg-rose-500/15 scale-[1.02] backdrop-blur-md" 
                      : "shadow-[0_4px_25px_rgba(244,63,94,0.06)] border-rose-300/30 dark:border-rose-950/20 bg-rose-500/5 dark:bg-slate-950/30 backdrop-blur-md";
 } else if (appSkin === 'ocean') {
                    columnGlowClass = isOver 
                      ? "shadow-[0_10px_40px_rgba(14,165,233,0.3)] border-sky-400 bg-sky-500/15 scale-[1.02] backdrop-blur-md" 
                      : "shadow-[0_4px_25px_rgba(14,165,233,0.06)] border-sky-300/30 dark:border-sky-950/30 bg-sky-500/5 dark:bg-slate-900/10 backdrop-blur-md";
 } else {
                    columnGlowClass = isOver 
                      ? "shadow-lg border-indigo-500 bg-indigo-500/10 scale-[1.02] dark:bg-indigo-950/20" 
                      : "border-slate-200 dark:border-slate-800 bg-slate-500/5";
 }

                  return (
                    <div
                      key={col.status}
                      onDragOver={(e) => handleDragOver(e, col.status)}
                      onDragLeave={() => setDraggedOverCol(null)}
                      onDrop={(e) => handleDrop(e, col.status as IssueStatus)}
                      className={`rounded-3xl p-3 flex flex-col space-y-3 min-h-[520px] border transition-all duration-300 ${columnGlowClass}`}
                    >
                      {/* Column Header */}
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                        <span className={`font-black text-xs ${col.textClass}`}>{col.label}</span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-900 font-bold text-slate-600 dark:text-slate-400">
                          {colIssues.length}
                        </span>
                      </div>

                      {/* Cards Container */}
                      <div className="flex-1 space-y-3 overflow-y-auto max-h-[600px] pr-0.5">
                        {colIssues.length === 0 ? (
                          <div className="text-center py-12 text-slate-400 text-[10px] font-bold border-2 border-dashed border-slate-200 dark:border-slate-850 rounded-2xl">
                            اسحب تذكرة هنا
                          </div>
                        ) : (
                          colIssues.map((item) => {
                            const isBreached = isTicketSlaBreached(item.createdAt, item.dueDate, item.status);
                            const remaining = getRemainingTimeFormatted(item.dueDate, item.status);
                            const hasCollision = collisionsMap[item.id] && collisionsMap[item.id].length > 0;

                            // Compute dynamic card-skin classes for luxurious 3D look
                            let cardSkinClasses = "p-3.5 rounded-2xl shadow-md space-y-3 cursor-grab hover:scale-[1.03] active:cursor-grabbing [transform-style:preserve-3d] hover:[transform:perspective(800px)_rotateX(2.5deg)_rotateY(-2.5deg)_translateZ(8px)] transition-all duration-300 ease-out relative border-r-4 ";
                            
                            if (hasCollision) {
                              cardSkinClasses += "border-r-amber-500 ";
 } else if (isBreached) {
                              cardSkinClasses += "border-r-rose-500 ";
 } else {
                              cardSkinClasses += "border-r-indigo-500 ";
 }

                            if (appSkin === 'amethyst') {
                              cardSkinClasses += "bg-white/70 dark:bg-indigo-950/20 backdrop-blur-lg border border-purple-200/40 dark:border-purple-900/30 hover:shadow-[0_10px_25px_rgba(168,85,247,0.25)]";
 } else if (appSkin === 'cyberpunk') {
                              cardSkinClasses += "bg-white/65 dark:bg-slate-950/45 backdrop-blur-lg border border-rose-300/30 dark:border-rose-950/45 hover:shadow-[0_10px_25px_rgba(244,63,94,0.3)]";
 } else if (appSkin === 'ocean') {
                              cardSkinClasses += "bg-white/70 dark:bg-slate-900/40 backdrop-blur-lg border border-sky-200/40 dark:border-sky-950/30 hover:shadow-[0_10px_25px_rgba(14,165,233,0.25)]";
 } else {
                              cardSkinClasses += "bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 hover:shadow-lg";
 }

                            return (
                              <div
                                key={item.id}
                                draggable
                                onDragStart={(e) => handleDragStart(e, item.id)}
                                onClick={() => onOpenDetails(item)}
                                className={cardSkinClasses}
                              >
                                {/* Card ID & Priority */}
                                <div className="flex items-center justify-between">
                                  <span className="font-mono font-bold text-xs text-indigo-600 dark:text-indigo-400">
                                    {item.id}
                                  </span>
                                  <PriorityBadge priority={item.priority} size="sm" />
                                </div>

                                {/* Client & Department */}
                                <div>
                                  <h4 className="font-black text-xs text-slate-900 dark:text-white truncate">
                                    {item.client}
                                  </h4>
                                  <p className="text-[10px] text-slate-500 mt-0.5 truncate">{item.type}</p>
                                </div>

                                {/* Collision badge if teammate inside */}
                                {hasCollision && (
                                  <div className="mt-1">
                                    <CollisionAlertBanner viewers={collisionsMap[item.id]} compact />
                                  </div>
                                )}

                                {/* Work Timer Indicator */}
                                <div className="pt-2 border-t border-slate-100 dark:border-slate-700/80 flex items-center justify-between text-[10px]">
                                  <div className="flex items-center gap-1.5">
                                    <span className={`font-mono font-bold flex items-center gap-1 ${item.isWorkingNow ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}>
                                      <Clock className={`w-3 h-3 ${item.isWorkingNow ? 'text-emerald-500 animate-spin' : 'text-slate-400'}`} />
                                      <span>{formatSecondsToHMS(calculateEffectiveWorkTime(item))}</span>
                                    </span>
                                  </div>
                                  {item.status !== 'Resolved' && item.status !== 'Closed' && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onToggleTimer(item);
 }}
                                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold flex items-center gap-1 transition cursor-pointer ${
                                        item.isWorkingNow
                                          ? 'bg-rose-600 text-white'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-emerald-600 hover:text-white'
 }`}
                                      title={item.isWorkingNow ? 'إيقاف مؤقت للعداد' : 'بدء العمل وتشغيل العداد'}
                                    >
                                      {item.isWorkingNow ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                                      <span>{item.isWorkingNow ? 'إيقاف' : 'بدء'}</span>
                                    </button>
                                  )}
                                </div>

                                {/* Timeline / SLA Indicator */}
                                <div className="pt-2 border-t border-slate-100 dark:border-slate-700/80 flex items-center justify-between text-[10px]">
                                  <div className="flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
                                    <Clock className="w-3 h-3 text-indigo-500" />
                                    <span>المهلة:</span>
                                  </div>
                                  <span className={`font-mono font-bold ${isBreached ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
                                    {item.status === 'Resolved' || item.status === 'Closed' ? '✓ مكتملة' : remaining.text}
                                  </span>
                                </div>

                                {/* Card Footer Actions */}
                                <div className="pt-2 border-t border-slate-100 dark:border-slate-700/80 flex items-center justify-between text-[10px]">
                                  <span className="font-bold text-slate-700 dark:text-slate-300 truncate max-w-[100px]">
{item.owner}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    {/* WhatsApp Quick Link */}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setWhatsAppIssue(item);
 }}
                                      className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-emerald-600 dark:text-emerald-400 transition cursor-pointer"
                                      title="مراسلة واتساب"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenEdit(item);
 }}
                                      className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-amber-600 dark:text-amber-400 transition cursor-pointer"
                                      title="تعديل"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
 })
                        )}
                      </div>
                    </div>
                  );
 })}
              </div>
            ) : (
              /* CALENDAR & DATE INQUIRY VIEW (تقويم الـ SLA والبحث الفوري عن التذاكر حسب التاريخ) */
              <div className="space-y-6 animate-fadeIn">
                {/* Info Alert Banner */}
                <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/50 dark:border-indigo-900/40 text-xs text-indigo-800 dark:text-indigo-300 flex items-center gap-2 font-bold">
                  <span className="text-sm"></span>
                  <span>هذه الواجهة مخصصة لمتابعة استحقاقات اتفاقية الخدمة (SLA) بشكل شهري تفاعلي ومراقبة تدفق البلاغات الواردة في أي تاريخ محدد!</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left Column: Calendar Grid */}
                  <div className="lg:col-span-2 bg-white/80 dark:bg-slate-900/85 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-slate-800/80 p-6 shadow-xl space-y-4">
                    
                    {/* Calendar Title & Month Navigation */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-2xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400">
                          <Clock className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-black text-sm sm:text-base text-slate-900 dark:text-white">
تقويم استحقاق الـ SLA وتذاكر الموظفين
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            استعرض مواعيد الحل النهائية واضغط على أي يوم لمعاينة تذاكره بالتفصيل.
                          </p>
                        </div>
                      </div>

                      {/* Month Swinger Navigation */}
                      <div className="flex items-center justify-between sm:justify-end gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-2xl border border-slate-200 dark:border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => {
                            const prev = new Date(calendarDate);
                            prev.setMonth(prev.getMonth() - 1);
                            setCalendarDate(prev);
                            setSelectedDay(null);
 }}
                          className="px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 border border-slate-200/40 dark:border-slate-800 transition shadow-2xs cursor-pointer"
                        >
                          ◀ السابق
                        </button>
                        <span className="font-black text-xs text-slate-900 dark:text-white px-3 font-mono min-w-[100px] text-center">
                          {MONTHS_AR[calendarDate.getMonth()]} {calendarDate.getFullYear()}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = new Date(calendarDate);
                            next.setMonth(next.getMonth() + 1);
                            setCalendarDate(next);
                            setSelectedDay(null);
 }}
                          className="px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 border border-slate-200/40 dark:border-slate-800 transition shadow-2xs cursor-pointer"
                        >
                          التالي ▶
                        </button>
                      </div>
                    </div>

                    {/* Weekday Names (Arabic Labels starting on Sunday) */}
                    <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] sm:text-xs font-black text-slate-500 dark:text-slate-400 py-2 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-850">
                      <div>الأحد</div>
                      <div>الإثنين</div>
                      <div>الثلاثاء</div>
                      <div>الأربعاء</div>
                      <div>الخميس</div>
                      <div>الجمعة</div>
                      <div>السبت</div>
                    </div>

                    {/* Calendar Days Cells Grid */}
                    <div className="grid grid-cols-7 gap-2">
                      {/* Previous month filler cells */}
                      {(() => {
                        const year = calendarDate.getFullYear();
                        const month = calendarDate.getMonth();
                        const firstDayIdx = new Date(year, month, 1).getDay();
                        const prevTotalDays = new Date(year, month, 0).getDate();
                        
                        return Array.from({ length: firstDayIdx }).map((_, idx) => {
                          const dayNum = prevTotalDays - firstDayIdx + idx + 1;
                          return (
                            <div
                              key={`prev-${idx}`}
                              className="aspect-square p-1.5 bg-slate-100/10 dark:bg-slate-950/10 text-slate-400/40 dark:text-slate-700/40 rounded-xl sm:rounded-2xl flex flex-col justify-between border border-transparent select-none text-[10px] font-mono"
                            >
                              <span>{dayNum}</span>
                            </div>
                          );
 });
 })()}

                      {/* Current Month Days Cells */}
                      {(() => {
                        const year = calendarDate.getFullYear();
                        const month = calendarDate.getMonth();
                        const totalDays = new Date(year, month + 1, 0).getDate();
                        const today = new Date();

                        return Array.from({ length: totalDays }).map((_, idx) => {
                          const dayNum = idx + 1;
                          const isToday = 
                            today.getDate() === dayNum && 
                            today.getMonth() === month && 
                            today.getFullYear() === year;
                          
                          const isSelected = selectedDay === dayNum;

                          // Open tickets due today (SLA)
                          const dueOnDay = issues.filter(item => 
                            item.status !== 'Resolved' && 
                            item.status !== 'Closed' && 
                            isSameDay(item.dueDate, year, month, dayNum)
                          );

                          // Tickets created today
                          const openedOnDay = issues.filter(item => 
                            isSameDay(item.createdAt, year, month, dayNum)
                          );

                          // Dynamic skin border styles
                          let cellClasses = "aspect-square p-2 rounded-xl sm:rounded-2xl border flex flex-col justify-between transition cursor-pointer relative select-none ";
                          
                          if (isSelected) {
                            if (appSkin === 'amethyst') {
                              cellClasses += "bg-purple-500/20 border-purple-500 dark:border-purple-400 ring-2 ring-purple-500/40 shadow-[0_0_15px_rgba(168,85,247,0.4)]";
 } else if (appSkin === 'cyberpunk') {
                              cellClasses += "bg-rose-500/20 border-rose-500 dark:border-rose-400 ring-2 ring-rose-500/40 shadow-[0_0_15px_rgba(244,63,94,0.4)]";
 } else if (appSkin === 'ocean') {
                              cellClasses += "bg-cyan-500/20 border-sky-500 dark:border-sky-400 ring-2 ring-sky-500/40 shadow-[0_0_15px_rgba(14,165,233,0.4)]";
 } else {
                              cellClasses += "bg-indigo-600/15 dark:bg-indigo-500/20 border-indigo-500 dark:border-indigo-400 ring-2 ring-indigo-500/40 shadow-[0_0_15px_rgba(99,102,241,0.3)]";
 }
 } else if (isToday) {
                            cellClasses += "bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-600 font-bold ring-1 ring-slate-400/20";
 } else {
                            cellClasses += "bg-slate-50/50 dark:bg-slate-900/35 hover:bg-slate-100 dark:hover:bg-slate-850/60 border-slate-200/80 dark:border-slate-800/50";
 }

                          return (
                            <div
                              key={`day-${dayNum}`}
                              onClick={() => {
                                setSelectedDay(dayNum);
                                const formattedDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                                setSelectedDateFilter(formattedDate);
 }}
                              className={cellClasses}
                            >
                              {/* Day Number and Today indicator */}
                              <div className="flex justify-between items-center w-full">
                                <span className={`font-mono text-[11px] sm:text-xs font-black ${
                                  isToday 
                                    ? 'text-indigo-600 dark:text-indigo-400 underline decoration-2' 
                                    : 'text-slate-800 dark:text-slate-200'
 }`}>
                                  {dayNum}
                                </span>
                                {isToday && (
                                  <span className="text-[8px] bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 px-1 rounded-sm font-bold scale-90 sm:scale-100">
                                    اليوم
                                  </span>
                                )}
                              </div>

                              {/* Glowing Task Counts inside cell */}
                              <div className="space-y-1 w-full text-right mt-1.5">
                                {dueOnDay.length > 0 && (
                                  <div className="flex items-center gap-1">
                                    <span className="relative flex h-1.5 w-1.5">
                                      <span className=" absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500"></span>
                                    </span>
                                    <span className="text-[8px] sm:text-[9px] text-rose-600 dark:text-rose-400 font-extrabold leading-none truncate" title={`${dueOnDay.length} تذكرة مستحقة الـ SLA`}>
                                      {dueOnDay.length} مستحق
                                    </span>
                                  </div>
                                )}
                                {openedOnDay.length > 0 && (
                                  <div className="flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                    <span className="text-[8px] sm:text-[9px] text-emerald-600 dark:text-emerald-400 font-extrabold leading-none truncate" title={`${openedOnDay.length} تذكرة تم افتتاحها اليوم`}>
                                      {openedOnDay.length} افتتحت
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
 });
 })()}

                      {/* Next month filler cells */}
                      {(() => {
                        const year = calendarDate.getFullYear();
                        const month = calendarDate.getMonth();
                        const firstDayIdx = new Date(year, month, 1).getDay();
                        const totalDays = new Date(year, month + 1, 0).getDate();
                        const nextFillerCount = (42 - (totalDays + firstDayIdx)) % 7;
                        
                        return Array.from({ length: nextFillerCount }).map((_, idx) => {
                          const dayNum = idx + 1;
                          return (
                            <div
                              key={`next-${idx}`}
                              className="aspect-square p-1.5 bg-slate-100/10 dark:bg-slate-950/10 text-slate-400/40 dark:text-slate-700/40 rounded-xl sm:rounded-2xl flex flex-col justify-between border border-transparent select-none text-[10px] font-mono"
                            >
                              <span>{dayNum}</span>
                            </div>
                          );
 });
 })()}
                    </div>
                  </div>

                  {/* Right Column: Custom Date Inquiry and Details Lists */}
                  <div className="space-y-4">
                    
                    {/* Interactive Date Picker Container */}
                    <div className="bg-white/80 dark:bg-slate-900/85 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-lg space-y-3">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-emerald-500" />
                        <h4 className="font-extrabold text-xs text-slate-800 dark:text-slate-200">
استعلام فوري عن التذاكر حسب تاريخ الإنشاء
                        </h4>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        اختر أي تاريخ بالأسفل من اختيارك أو اضغط يوماً بالتقويم لجلب كل البلاغات التي **تفتتحت** أو **استحقت** في ذلك التاريخ تلقائياً.
                      </p>

                      <div className="flex gap-2">
                        <input
                          type="date"
                          value={selectedDateFilter}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSelectedDateFilter(val);
                            if (val) {
                              const d = new Date(val);
                              // Sync calendar active month if they select a different month
                              if (d.getMonth() !== calendarDate.getMonth() || d.getFullYear() !== calendarDate.getFullYear()) {
                                setCalendarDate(d);
 }
                              setSelectedDay(d.getDate());
 } else {
                              setSelectedDay(null);
 }
 }}
                          className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-750 rounded-xl text-xs font-bold text-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                        />
                        {selectedDateFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDateFilter('');
                              setSelectedDay(null);
 }}
                            className="px-3 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-900/40 rounded-xl text-xs font-black transition cursor-pointer"
                          >
                            مسح
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Tickets Lists Panel (Lists for selected date) */}
                    <div className="bg-white/80 dark:bg-slate-900/85 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-lg space-y-4">
                      {selectedDateFilter ? (
                        <>
                          {/* Selected Date Header */}
                          <div className="border-b border-slate-100 dark:border-slate-800 pb-2.5 flex justify-between items-center">
                            <h4 className="font-black text-xs text-indigo-600 dark:text-indigo-400">
تفاصيل يوم: {selectedDateFilter}
                            </h4>
                            <span className="text-[10px] bg-slate-100 dark:bg-slate-850 text-slate-600 dark:text-slate-300 px-2.5 py-1 rounded-lg font-bold">
                              {new Date(selectedDateFilter).toLocaleDateString('ar-EG', { weekday: 'long' })}
                            </span>
                          </div>

                          {/* 1. SLA Due (Open/In Progress/Pending due on selected date) */}
                          <div className="space-y-2">
                            <h5 className="text-[11px] font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                              <span>⏳ تذاكر مستحقة الـ SLA (مطلوب حلها):</span>
                            </h5>

                            {(() => {
                              const d = new Date(selectedDateFilter);
                              const list = issues.filter(item => 
                                item.status !== 'Resolved' && 
                                item.status !== 'Closed' && 
                                isSameDay(item.dueDate, d.getFullYear(), d.getMonth(), d.getDate())
                              );

                              if (list.length === 0) {
                                return (
                                  <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center py-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-xl border border-dashed border-slate-200/60 dark:border-slate-800/50">
                                    لا توجد تذاكر مستحقة الـ SLA في هذا اليوم
                                  </p>
                                );
 }

                              return (
                                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                  {list.map(ticket => (
                                    <div
                                      key={ticket.id}
                                      onClick={() => onOpenDetails(ticket)}
                                      className="p-3 bg-white dark:bg-slate-950/45 hover:bg-slate-50 dark:hover:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl transition cursor-pointer text-right text-xs relative overflow-hidden group hover:border-indigo-400"
                                    >
                                      <div className="flex justify-between items-center mb-1">
                                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 group-hover:underline">
                                          {ticket.id}
                                        </span>
                                        <PriorityBadge priority={ticket.priority} size="sm" />
                                      </div>
                                      <div className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                        {ticket.client}
                                      </div>
                                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                        {ticket.desc}
                                      </div>
                                      <div className="mt-2 pt-1.5 border-t border-slate-100/50 dark:border-slate-900/50 flex justify-between items-center text-[9px] text-slate-400">
                                        <span>{ticket.owner}</span>
                                        <span className="text-rose-500 font-extrabold">
                                          مستحق: {new Date(ticket.dueDate).toLocaleTimeString('ar-EG', {hour: '2-digit', minute:'2-digit'})}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              );
 })()}
                          </div>

                          {/* 2. Opened on this day (Created on selected date) */}
                          <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                            <h5 className="text-[11px] font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              <span>🆕 تذاكر تم افتتاحها في هذا اليوم (تاريخ الإنشاء):</span>
                            </h5>

                            {(() => {
                              const d = new Date(selectedDateFilter);
                              const list = issues.filter(item => 
                                isSameDay(item.createdAt, d.getFullYear(), d.getMonth(), d.getDate())
                              );

                              if (list.length === 0) {
                                return (
                                  <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center py-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-xl border border-dashed border-slate-200/60 dark:border-slate-800/50">
                                    لا توجد تذاكر تم افتتاحها في هذا اليوم
                                  </p>
                                );
 }

                              return (
                                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                  {list.map(ticket => (
                                    <div
                                      key={ticket.id}
                                      onClick={() => onOpenDetails(ticket)}
                                      className="p-3 bg-white dark:bg-slate-950/45 hover:bg-slate-50 dark:hover:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl transition cursor-pointer text-right text-xs relative overflow-hidden group hover:border-emerald-400"
                                    >
                                      <div className="flex justify-between items-center mb-1">
                                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 group-hover:underline">
                                          {ticket.id}
                                        </span>
                                        <div className="flex items-center gap-1">
                                          <StatusBadge status={ticket.status} />
                                          <PriorityBadge priority={ticket.priority} size="sm" />
                                        </div>
                                      </div>
                                      <div className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                        {ticket.client}
                                      </div>
                                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                        {ticket.desc}
                                      </div>
                                      <div className="mt-2 pt-1.5 border-t border-slate-100/50 dark:border-slate-900/50 flex justify-between items-center text-[9px] text-slate-400">
                                        <span>{ticket.owner}</span>
                                        <span className="text-indigo-500 font-extrabold">
                                          أنشئ: {new Date(ticket.createdAt).toLocaleTimeString('ar-EG', {hour: '2-digit', minute:'2-digit'})}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              );
 })()}
                          </div>
                        </>
                      ) : (
                        <div className="text-center py-16 space-y-3">
                          <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-950/50 rounded-full flex items-center justify-center mx-auto text-indigo-500 text-lg">
                            📅
                          </div>
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            انقر على أي يوم بالتقويم
                          </p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-xs mx-auto leading-relaxed">
                            أو حدد تاريخًا معينًا من الحقل بالأعلى لعرض البلاغات المستحقة أو التي تم افتتاحها في هذا التاريخ فوراً وبأقصى سرعة!
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        );
 })()}

      {/* 1-Click WhatsApp Direct Chat Modal */}
      <WhatsAppChatModal
        isOpen={Boolean(whatsAppIssue)}
        onClose={() => setWhatsAppIssue(null)}
        issue={whatsAppIssue}
        currentUser={currentUser}
        onUpdatePhone={onUpdatePhone}
      />

      {/* Bulk Excel/CSV Sheet Import Modal */}
      {onBulkImportIssues && (
        <IssuesSheetImportModal
          isOpen={isSheetImportOpen}
          onClose={() => setIsSheetImportOpen(false)}
          onConfirmImport={onBulkImportIssues}
          defaultOwnerName={currentUser.name}
          defaultTags={tags}
          categories={categories}
        />
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
