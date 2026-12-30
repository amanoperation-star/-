import React from 'react';
import {
  Headset,
  Wrench,
  Clock,
  CheckCircle2,
  Radio,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Presentation,
  Globe,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  ShieldAlert,
  Lock,
  CheckSquare,
  Bell,
  Ticket,
  Video,
  ClipboardCheck,
} from 'lucide-react';
import { WelcomeHeroBanner } from './WelcomeHeroBanner';
import { Issue, AppUser, GeneralSettings } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { hasPermission } from '../utils/permissions';

type HomeModuleTab =
  | 'home'
  | 'my-tasks'
  | 'handover'
  | 'dashboard'
  | 'issues'
  | 'sla'
  | 'customer'
  | 'admin'
  | 'cab'
  | 'crisis'
  | 'epayment-jira'
  | 'google-meet'
  | 'analytics'
  | 'issue-mgmt'
  | 'presentations';

interface HomeViewProps {
  currentUser: AppUser;
  issues: Issue[];
  generalSettings?: GeneralSettings;
  breachedCount: number;
  onNavigateToIssues: () => void;
  onNavigateToSla: () => void;
  onNavigateToCustomer?: () => void;
  onNavigateToAdmin?: () => void;
  onNavigateToTab?: (tab: HomeModuleTab) => void;
  onSelectTicket?: (issue: Issue) => void;
  onOpenNewTicketModal?: () => void;
  onlineCount?: number;
  managedIssuesCount?: number;
  crisisIncidentsCount?: number;
  epaymentJiraTicketsCount?: number;
  meetRoomsCount?: number;
  myTasksPendingCount?: number;
  myTodaySummary?: {
    newCount: number;
    doneCount: number;
    pendingCount: number;
    onHoldCount: number;
    followUpCount: number;
    nextReminderText?: string;
  };
}

export const HomeView: React.FC<HomeViewProps> = ({
  currentUser,
  issues = [],
  generalSettings,
  breachedCount = 0,
  onNavigateToIssues,
  onNavigateToSla,
  onNavigateToCustomer,
  onNavigateToAdmin,
  onNavigateToTab,
  onlineCount = 1,
  managedIssuesCount = 0,
  crisisIncidentsCount = 0,
  epaymentJiraTicketsCount = 0,
  meetRoomsCount = 0,
  myTasksPendingCount = 0,
  myTodaySummary,
}) => {
  const { language, direction } = useLanguage();
  const isEn = language === 'en';

  const activeIssues = issues.filter(
    (i) => i.status !== 'Resolved' && i.status !== 'Closed'
  );
  const resolvedIssues = issues.filter(
    (i) => i.status === 'Resolved' || i.status === 'Closed'
  );

  const slaCompliance =
    issues.length > 0
      ? Math.round(((issues.length - breachedCount) / issues.length) * 100)
      : 100;

  // Granular page & UI permissions
  const canMyTasks = hasPermission(currentUser, 'page.my_tasks');
  const canIssues = hasPermission(currentUser, 'page.issues');
  const canIssueMgmt = hasPermission(currentUser, 'page.issue_mgmt');
  const canAnalytics = hasPermission(currentUser, 'page.analytics');
  const canPresentations = hasPermission(currentUser, 'page.presentations');
  const canSla = hasPermission(currentUser, 'page.sla');
  const canCustomer = hasPermission(currentUser, 'page.customer');
  const canCab = hasPermission(currentUser, 'page.cab_board');
  const canCrisis = hasPermission(currentUser, 'page.crisis_center');
  const canEpaymentJira = hasPermission(currentUser, 'page.epayment_jira');
  const canGoogleMeet = hasPermission(currentUser, 'page.google_meet');
  const canDashboard = hasPermission(currentUser, 'page.dashboard');
  const canAdmin = currentUser?.role === 'Admin';

  const userPerms = currentUser?.permissions || [];
  const hasAnyUiPerm = userPerms.some((p) => p.startsWith('ui.'));
  const showStatsCards =
    currentUser?.role === 'Admin' ||
    !hasAnyUiPerm ||
    hasPermission(currentUser, 'ui.stats_cards');

  const navigateModule = (tab: HomeModuleTab) => {
    if (tab === 'issues') {
      onNavigateToIssues();
      return;
    }
    if (onNavigateToTab) {
      onNavigateToTab(tab);
      return;
    }
    if (tab === 'sla') onNavigateToSla();
    else if (tab === 'customer' && onNavigateToCustomer) onNavigateToCustomer();
    else if (tab === 'admin' && onNavigateToAdmin) onNavigateToAdmin();
  };

  const availableModules = [
    {
      id: 'my-tasks' as const,
      visible: canMyTasks,
      title: isEn ? 'My Daily Tasks' : 'مهامي اليومية',
      desc: isEn
        ? 'Track New, Done, Pending, On Hold tasks and tomorrow Follow-ups with alarms.'
        : 'تابع مهامك اليومية: New / Done / Pending / On Hold و Follow-up بالتنبيهات.',
      stat:
        myTasksPendingCount > 0
          ? `${myTasksPendingCount} Pending`
          : isEn
          ? 'Personal'
          : 'مساحتك الشخصية',
      icon: CheckSquare,
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border-indigo-200 dark:border-indigo-400/30',
      hoverBorder: 'hover:border-indigo-400 dark:hover:border-indigo-400/60',
      accentText: 'group-hover:text-indigo-600 dark:group-hover:text-indigo-300',
    },
    {
      id: 'handover' as const,
      visible: true,
      title: isEn ? 'Task Handover Log' : 'سجل تسليم المهام',
      desc: isEn
        ? 'Hand over operational tasks with editable weekly shift schedule and WhatsApp delivery.'
        : 'توثيق تسليم المهام اليومي بين الفترات، جدول أسبوعي قابل للتعديل، وإرسال تلقائي عبر واتساب.',
      stat: isEn ? 'Roster & WA' : 'جدول + واتساب',
      icon: ClipboardCheck,
      iconBg: 'bg-cyan-50 dark:bg-[#002B43] text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/35',
      hoverBorder: 'hover:border-cyan-400 dark:hover:border-cyan-400/60',
      accentText: 'group-hover:text-cyan-700 dark:group-hover:text-cyan-300',
    },
    {
      id: 'issues' as const,
      visible: canIssues,
      title: isEn ? 'Direct Client Tickets' : 'بلاغات العملاء المباشرة',
      desc: isEn
        ? 'Receive and track direct client tickets, live work timers, and SLA resolution.'
        : 'استقبال ومتابعة بلاغات وتذاكر العملاء المباشرة وتشغيل عداد الإنجاز حتى الإغلاق.',
      stat: isEn ? `${activeIssues.length} Active` : `${activeIssues.length} نشطة`,
      icon: Headset,
      iconBg: 'bg-sky-100 dark:bg-[#002B43] text-sky-700 dark:text-[#38DFF2] border-sky-200 dark:border-[#00B4C7]/30',
      hoverBorder: 'hover:border-sky-400 dark:hover:border-[#00B4C7]/60',
      accentText: 'group-hover:text-sky-700 dark:group-hover:text-[#38DFF2]',
    },
    {
      id: 'issue-mgmt' as const,
      visible: canIssueMgmt,
      title: isEn ? 'Operational & Service Issues' : 'الأعطال التشغيلية والخدمات',
      desc: isEn
        ? 'Track service outages, import Excel sheets, and inspect full historical action logs.'
        : 'متابعة أعطال الخدمات والأنظمة التشغيلية، استيراد شيتات Excel، وسجل الإجراءات التاريخي.',
      stat: isEn ? `${managedIssuesCount} Cases` : `${managedIssuesCount} حالة`,
      icon: Wrench,
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/30',
      hoverBorder: 'hover:border-emerald-500/50 dark:hover:border-emerald-400/55',
      accentText: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400',
    },
    {
      id: 'analytics' as const,
      visible: canAnalytics,
      title: isEn ? 'Performance Reports' : 'تقارير الأداء والتحليلات',
      desc: isEn
        ? 'Interactive performance charts, resolution rates, and department comparisons.'
        : 'رسوم بيانية تفاعلية لمعدلات الإنجاز، أداء الفرق، وتوزيع الأعطال حسب الأقسام.',
      stat: isEn ? 'Live Analytics' : 'رسوم ومؤشرات',
      icon: BarChart3,
      iconBg: 'bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 border-purple-100 dark:border-purple-500/30',
      hoverBorder: 'hover:border-purple-500/50 dark:hover:border-purple-400/55',
      accentText: 'group-hover:text-purple-600 dark:group-hover:text-purple-400',
    },
    {
      id: 'presentations' as const,
      visible: canPresentations,
      title: isEn ? 'Presentation Center' : 'مركز العروض التقديمية',
      desc: isEn
        ? 'Generate executive presentations and export reports as PowerPoint or PDF.'
        : 'إنشاء وتصدير عروض تقديمية احترافية للإدارة بصيغة PowerPoint و PDF.',
      stat: 'PPTX / PDF',
      icon: Presentation,
      iconBg: 'bg-cyan-50 dark:bg-[#002B43] text-cyan-600 dark:text-cyan-300 border-cyan-100 dark:border-cyan-500/30',
      hoverBorder: 'hover:border-cyan-500/50 dark:hover:border-cyan-400/55',
      accentText: 'group-hover:text-cyan-600 dark:group-hover:text-cyan-300',
    },
    {
      id: 'sla' as const,
      visible: canSla,
      title: isEn ? 'SLA Management' : 'إدارة اتفاقيات SLA',
      desc: isEn
        ? 'Monitor response deadlines, active escalation rules, and breached alerts.'
        : 'مراقبة التزام الأقسام بمواقيت اتفاقية مستوى الخدمة والتنبيهات الاستباقية.',
      stat: breachedCount > 0 ? (isEn ? `${breachedCount} Breached` : `${breachedCount} متأخرة`) : `${slaCompliance}%`,
      icon: Clock,
      iconBg: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-500/30',
      hoverBorder: 'hover:border-amber-500/50 dark:hover:border-amber-400/55',
      accentText: 'group-hover:text-amber-600 dark:group-hover:text-amber-400',
    },
    {
      id: 'customer' as const,
      visible: canCustomer,
      title: isEn ? 'Customer Portal' : 'بوابة متابعة العملاء',
      desc: isEn
        ? 'Self-service tracking, CSAT feedback scores, and direct client communication.'
        : 'متابعة تقييمات رضا العملاء CSAT والتواصل المباشر وبوابة الخدمة الذاتية.',
      stat: isEn ? 'CSAT & Chat' : 'العملاء والرضا',
      icon: Globe,
      iconBg: 'bg-pink-50 dark:bg-pink-950/50 text-pink-600 dark:text-pink-400 border-pink-100 dark:border-pink-500/30',
      hoverBorder: 'hover:border-pink-500/50 dark:hover:border-pink-400/55',
      accentText: 'group-hover:text-pink-600 dark:group-hover:text-pink-400',
    },
    {
      id: 'cab' as const,
      visible: canCab,
      title: isEn ? 'Change Board (CAB)' : 'اعتماد التغييرات (CAB)',
      desc: isEn
        ? 'Schedule maintenance windows, review change risk, and approve deployments.'
        : 'جدولة أعمال الصيانة، تقييم مخاطر التعديلات، واعتماد التغييرات الهندسية.',
      stat: isEn ? 'Change Control' : 'مجلس التغيير',
      icon: Layers,
      iconBg: 'bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 border-teal-100 dark:border-teal-500/30',
      hoverBorder: 'hover:border-teal-500/50 dark:hover:border-teal-400/55',
      accentText: 'group-hover:text-teal-600 dark:group-hover:text-teal-400',
    },
    {
      id: 'crisis' as const,
      visible: canCrisis,
      title: 'Crisis Management Center',
      desc: isEn
        ? 'Track major incidents, root causes, owners, and auto-extract data from alert screenshots.'
        : 'مركز إدارة الأزمات، توثيق الأنظمة المتأثرة والسبب الجذري، واستخراج البيانات من الصور تلقائياً.',
      stat: isEn ? `${crisisIncidentsCount} Crises` : `${crisisIncidentsCount} أزمات`,
      icon: ShieldAlert,
      iconBg: 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-500/30',
      hoverBorder: 'hover:border-rose-500/50 dark:hover:border-rose-400/55',
      accentText: 'group-hover:text-rose-600 dark:group-hover:text-rose-400',
    },
    {
      id: 'epayment-jira' as const,
      visible: canEpaymentJira,
      title: 'E-Payment & Acceptance Jira Ticket',
      desc: isEn
        ? 'Manage E-Payment & Acceptance Jira tickets and auto-import rows from Excel or screenshots.'
        : 'إدارة تذاكر Jira للدفع الإلكتروني والقبول مع رفع شيتات Excel أو الصور وتوزيع البيانات تلقائياً.',
      stat: isEn ? `${epaymentJiraTicketsCount} Tickets` : `${epaymentJiraTicketsCount} تذكرة`,
      icon: Ticket,
      iconBg: 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-300 border-cyan-100 dark:border-cyan-500/30',
      hoverBorder: 'hover:border-cyan-500/50 dark:hover:border-cyan-400/55',
      accentText: 'group-hover:text-cyan-600 dark:group-hover:text-cyan-300',
    },
    {
      id: 'google-meet' as const,
      visible: canGoogleMeet,
      title: isEn ? 'Google Workspace Hub' : 'Google Workspace (Meet • Calendar • Gmail)',
      desc: isEn
        ? 'Instant Meet rooms, Google Calendar scheduling, and Gmail inbox with ticket conversion.'
        : 'غرف Google Meet فورية، وجدولة اجتماعات Calendar، وقراءة بريد Gmail وتحويله لتذاكر.',
      stat: isEn ? `${meetRoomsCount} Rooms` : `${meetRoomsCount} غرفة`,
      icon: Video,
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 border-emerald-100 dark:border-emerald-500/30',
      hoverBorder: 'hover:border-emerald-500/50 dark:hover:border-emerald-400/55',
      accentText: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-300',
    },
    {
      id: 'dashboard' as const,
      visible: canDashboard,
      title: isEn ? 'KPI Dashboard' : 'لوحة المؤشرات العامة',
      desc: isEn
        ? 'Executive overview of operational volume, priorities, and team readiness.'
        : 'ملخص تنفيذي شامل لأحجام البلاغات وتوزيع الأولويات وجاهزية الفرق.',
      stat: 'KPI',
      icon: LayoutDashboard,
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border-indigo-100 dark:border-indigo-500/30',
      hoverBorder: 'hover:border-indigo-500/50 dark:hover:border-indigo-400/55',
      accentText: 'group-hover:text-indigo-600 dark:group-hover:text-indigo-400',
    },
    {
      id: 'admin' as const,
      visible: canAdmin,
      title: isEn ? 'Admin Control Panel' : 'لوحة الإدارة والتحكم',
      desc: isEn
        ? 'Manage users, granular permissions, SLA rules, categories, and cloud sync.'
        : 'إدارة حسابات الموظفين، الصلاحيات، الفئات، وإعدادات المنظومة والربط السحابي.',
      stat: isEn ? 'Full Control' : 'تحكم كامل',
      icon: ShieldCheck,
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/30',
      hoverBorder: 'hover:border-emerald-500/50 dark:hover:border-emerald-400/55',
      accentText: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400',
    },
  ].filter((m) => m.visible);

  return (
    <div className="space-y-6" dir={direction}>
      {/* 1. Professional Welcome Hero Banner */}
      <WelcomeHeroBanner
        currentUser={currentUser}
        onOpenIssues={onNavigateToIssues}
        onOpenAnalytics={() => navigateModule('analytics')}
        onOpenIssueMgmt={() => navigateModule('issue-mgmt')}
        onOpenModules={() => {
          document.getElementById('workspace-modules-grid')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }}
        canOpenIssues={canIssues}
        canOpenAnalytics={canAnalytics}
        canOpenIssueMgmt={canIssueMgmt}
        generalSettings={generalSettings}
        activeTicketsCount={activeIssues.length}
        breachedCount={breachedCount}
      />

      {/* 2. Quick System Pulse KPI Cards */}
      {showStatsCards && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Active Tickets Card */}
          <div
            onClick={canIssues ? onNavigateToIssues : undefined}
            className={`p-4 rounded-2xl bg-white dark:bg-[#083F62]/88 dark:backdrop-blur-xl border border-sky-200/90 dark:border-[#38BDF8]/34 shadow-sm dark:shadow-[0_10px_28px_-10px_rgba(0,180,199,0.24),inset_0_1px_0_rgba(186,230,253,0.16)] transition-all ${
              canIssues
                ? 'hover:shadow-md hover:border-sky-400 dark:hover:border-[#67E8F9]/68 cursor-pointer group'
                : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
                {isEn ? 'Active Tickets' : 'التذاكر النشطة'}
              </span>
              <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-[#002B43] text-sky-700 dark:text-[#38DFF2] border border-sky-200 dark:border-[#00B4C7]/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Headset className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">{activeIssues.length}</span>
              <span className="text-xs text-sky-700 dark:text-[#38DFF2] font-bold">
                {isEn ? 'In Progress' : 'قيد المتابعة'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1 group-hover:text-sky-700 dark:group-hover:text-[#00B4C7] transition-colors">
              <span>
                {canIssues
                  ? isEn
                    ? 'Click to view tickets log'
                    : 'انقر للانتقال إلى سجل التذاكر'
                  : isEn
                  ? 'Active workload summary'
                  : 'ملخص التذاكر المفتوحة'}
              </span>
              {canIssues && <ArrowLeft className={`w-3 h-3 ${isEn ? 'rotate-180' : ''}`} />}
            </p>
          </div>

          {/* SLA Compliance Card */}
          <div
            onClick={canSla ? onNavigateToSla : undefined}
            className={`p-4 rounded-2xl bg-white dark:bg-[#083F62]/88 dark:backdrop-blur-xl border border-slate-200 dark:border-[#38BDF8]/34 shadow-sm dark:shadow-[0_10px_28px_-10px_rgba(0,180,199,0.24),inset_0_1px_0_rgba(186,230,253,0.16)] transition-all ${
              canSla
                ? 'hover:shadow-md hover:border-amber-500/50 dark:hover:border-amber-300/65 cursor-pointer group'
                : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
                {isEn ? 'SLA Compliance' : 'التزام SLA'}
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-transparent dark:border-amber-500/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Clock className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">{slaCompliance}%</span>
              {breachedCount > 0 ? (
                <span className="text-xs text-rose-500 font-bold flex items-center gap-0.5">
                  <AlertTriangle className="w-3 h-3" /> {breachedCount} {isEn ? 'Breached' : 'متأخرة'}
                </span>
              ) : (
                <span className="text-xs text-emerald-500 font-bold">{isEn ? 'Optimal' : 'ممتاز'}</span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1 group-hover:text-amber-400 transition-colors">
              <span>{isEn ? 'Monitor deadlines & alerts' : 'مراقبة المواعيد والإنذارات'}</span>
              {canSla && <ArrowLeft className={`w-3 h-3 ${isEn ? 'rotate-180' : ''}`} />}
            </p>
          </div>

          {/* Resolved Tickets Card */}
          <div
            onClick={canIssues ? onNavigateToIssues : undefined}
            className={`p-4 rounded-2xl bg-white dark:bg-[#083F62]/88 dark:backdrop-blur-xl border border-slate-200 dark:border-[#38BDF8]/34 shadow-sm dark:shadow-[0_10px_28px_-10px_rgba(0,180,199,0.24),inset_0_1px_0_rgba(186,230,253,0.16)] transition-all ${
              canIssues
                ? 'hover:shadow-md hover:border-emerald-500/50 dark:hover:border-emerald-300/65 cursor-pointer group'
                : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
                {isEn ? 'Resolved Tickets' : 'التذاكر المنجزة'}
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-transparent dark:border-emerald-500/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">{resolvedIssues.length}</span>
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                {isEn ? 'Successfully Solved' : 'تم حلها بنجاح'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {isEn ? 'Closed & archived tickets record' : 'سجل التذاكر المغلقة والمؤرشفة'}
            </p>
          </div>

          {/* Live Cloud Presence Card */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#083F62]/88 dark:backdrop-blur-xl border border-slate-200 dark:border-[#38BDF8]/34 shadow-sm dark:shadow-[0_10px_28px_-10px_rgba(0,180,199,0.24),inset_0_1px_0_rgba(186,230,253,0.16)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
                {isEn ? 'Cloud Sync' : 'المزامنة السحابية'}
              </span>
              <div className="w-9 h-9 rounded-xl bg-cyan-50 dark:bg-[#002B43] text-[#00B4C7] dark:text-[#38DFF2] border border-transparent dark:border-[#00B4C7]/30 flex items-center justify-center">
                <Radio className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-black text-emerald-500 flex items-center gap-1.5">
                {isEn ? 'Online' : 'متصل'}
              </span>
              <span className="text-xs text-slate-400 font-bold tabular-nums">
                ({onlineCount} {isEn ? 'users' : 'مستخدم'})
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {isEn ? 'Real-time second-by-second sync' : 'مزامنة فورية لحظية على مدار الساعة'}
            </p>
          </div>
        </div>
      )}

      {/* 2.5 Compact Today's Tasks Snapshot Strip */}
      {canMyTasks && myTodaySummary && (
        <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[#083F62]/88 dark:backdrop-blur-xl border border-indigo-200/90 dark:border-indigo-400/34 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-400/30 flex items-center justify-center">
                <CheckSquare className="w-4 h-4" />
              </div>
              <span className="text-xs font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                {isEn ? "Today's Tasks" : 'ملخص مهامي اليوم'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tabular-nums">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/45 text-cyan-700 dark:text-cyan-300 border border-cyan-200/80 dark:border-cyan-400/25">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-500" />
                {isEn ? 'New' : 'جديد'}: {myTodaySummary.newCount}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/45 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-400/25">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                {isEn ? 'Pending' : 'متبقي'}: {myTodaySummary.pendingCount}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/45 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-400/25">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                {isEn ? 'On Hold' : 'معلّق'}: {myTodaySummary.onHoldCount}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/45 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-400/25">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                {isEn ? 'Follow-up' : 'متابعة'}: {myTodaySummary.followUpCount}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-400/25">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {isEn ? 'Done' : 'منجز'}: {myTodaySummary.doneCount}
              </span>
            </div>

            {myTodaySummary.nextReminderText && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-300">
                <Bell className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[240px]">{myTodaySummary.nextReminderText}</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigateModule('my-tasks')}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span>{isEn ? 'Open My Tasks' : 'فتح مهامي'}</span>
            <ArrowLeft className={`w-3.5 h-3.5 ${isEn ? 'rotate-180' : ''}`} />
          </button>
        </div>
      )}

      {/* 3. Permission-Controlled Quick Access Modules */}
      <section id="workspace-modules-grid" className="space-y-3.5 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              {isEn ? 'Available Workspace Modules' : 'الأقسام المتاحة لك'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn
                ? 'Quick access to the sections enabled for your role and permissions.'
                : 'وصول سريع إلى الأقسام والشاشات المفعّلة ضمن صلاحيات حسابك.'}
            </p>
          </div>
          <span className="text-xs font-bold text-sky-700 dark:text-[#67E8F9] bg-sky-100 dark:bg-[#083F62]/90 border border-sky-300 dark:border-[#38BDF8]/36 px-3 py-1 rounded-xl">
            {availableModules.length} {isEn ? 'Modules' : 'أقسام متاحة'}
          </span>
        </div>

        {availableModules.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {availableModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => navigateModule(mod.id)}
                  className={`text-start p-4 rounded-2xl bg-white dark:bg-[#083F62]/88 dark:backdrop-blur-xl border border-sky-200/90 dark:border-[#38BDF8]/34 shadow-sm dark:shadow-[0_10px_28px_-10px_rgba(0,180,199,0.22),inset_0_1px_0_rgba(186,230,253,0.14)] hover:shadow-md ${mod.hoverBorder} transition-all duration-200 cursor-pointer group flex flex-col justify-between gap-3`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-transform group-hover:scale-105 ${mod.iconBg}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-100 bg-slate-100 dark:bg-[#0A4E78]/85 border border-slate-200/80 dark:border-[#38BDF8]/30 px-2.5 py-1 rounded-lg">
                        {mod.stat}
                      </span>
                    </div>

                    <div>
                      <h4 className={`text-sm font-extrabold text-slate-900 dark:text-white transition-colors ${mod.accentText}`}>
                        {mod.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-300/85 mt-1 leading-relaxed line-clamp-2">
                        {mod.desc}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-[#00B4C7]/15 flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-300">
                    <span className={mod.accentText}>
                      {isEn ? 'Open Module' : 'الدخول للقسم'}
                    </span>
                    <ArrowLeft className={`w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 ${mod.accentText} ${isEn ? 'rotate-180 group-hover:translate-x-0.5' : ''}`} />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-6 rounded-2xl bg-white dark:bg-[#083F62]/88 dark:backdrop-blur-xl border border-slate-200 dark:border-[#38BDF8]/34 text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#0A4E78] text-slate-500 dark:text-[#67E8F9] mx-auto flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-slate-800 dark:text-white">
              {isEn ? 'No modules enabled yet' : 'لا توجد أقسام مفعّلة لهذا الحساب حالياً'}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {isEn
                ? 'Please contact your system administrator to enable page permissions for your account.'
                : 'يرجى التواصل مع مدير النظام لتفعيل صلاحيات الأقسام المطلوبة لحسابك من لوحة الصلاحيات.'}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
