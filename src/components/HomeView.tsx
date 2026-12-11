import React from 'react';
import {
  ListTodo,
  Clock,
  CheckCircle2,
  Radio,
  AlertTriangle,
  ArrowLeft,
  FolderKanban,
  BarChart3,
  Presentation,
  Globe,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  ShieldAlert,
  Lock,
} from 'lucide-react';
import { WelcomeHeroBanner } from './WelcomeHeroBanner';
import { Issue, AppUser, GeneralSettings } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { hasPermission } from '../utils/permissions';

type HomeModuleTab =
  | 'home'
  | 'dashboard'
  | 'issues'
  | 'sla'
  | 'customer'
  | 'admin'
  | 'cab'
  | 'crisis'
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
  const canIssues = hasPermission(currentUser, 'page.issues');
  const canIssueMgmt = hasPermission(currentUser, 'page.issue_mgmt');
  const canAnalytics = hasPermission(currentUser, 'page.analytics');
  const canPresentations = hasPermission(currentUser, 'page.presentations');
  const canSla = hasPermission(currentUser, 'page.sla');
  const canCustomer = hasPermission(currentUser, 'page.customer');
  const canCab = hasPermission(currentUser, 'page.cab_board');
  const canCrisis = hasPermission(currentUser, 'page.crisis_center');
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
      id: 'issues' as const,
      visible: canIssues,
      title: isEn ? 'Issues & Tickets Log' : 'سجل المشاكل والبلاغات',
      desc: isEn
        ? 'Track, assign, and resolve active technical support tickets and live work timers.'
        : 'متابعة التذاكر الفنية، تشغيل عداد الإنجاز، وتوجيه البلاغات حتى الحل والإغلاق.',
      stat: isEn ? `${activeIssues.length} Active` : `${activeIssues.length} نشطة`,
      icon: ListTodo,
      iconBg: 'bg-sky-100 dark:bg-[#002B43] text-sky-700 dark:text-[#38DFF2] border-sky-200 dark:border-[#00B4C7]/30',
      hoverBorder: 'hover:border-sky-400 dark:hover:border-[#00B4C7]/60',
      accentText: 'group-hover:text-sky-700 dark:group-hover:text-[#38DFF2]',
    },
    {
      id: 'issue-mgmt' as const,
      visible: canIssueMgmt,
      title: isEn ? 'Issue Management (Excel)' : 'إدارة المشاكل واستيراد إكسل',
      desc: isEn
        ? 'Import Excel sheets, update issue statuses, and inspect full historical logs.'
        : 'استيراد شيتات Excel، متابعة الحالات التشغيلية، واستعراض السجل التاريخي للحلول.',
      stat: isEn ? `${managedIssuesCount} Cases` : `${managedIssuesCount} حالة`,
      icon: FolderKanban,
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
            className={`p-4 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-sky-200/90 dark:border-[#00B4C7]/22 shadow-sm transition-all ${
              canIssues
                ? 'hover:shadow-md hover:border-sky-400 dark:hover:border-[#00B4C7]/55 cursor-pointer group'
                : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
                {isEn ? 'Active Tickets' : 'التذاكر النشطة'}
              </span>
              <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-[#002B43] text-sky-700 dark:text-[#38DFF2] border border-sky-200 dark:border-[#00B4C7]/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <ListTodo className="w-5 h-5" />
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
            className={`p-4 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-slate-200 dark:border-[#00B4C7]/22 shadow-sm transition-all ${
              canSla
                ? 'hover:shadow-md hover:border-amber-500/50 dark:hover:border-amber-400/55 cursor-pointer group'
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
            className={`p-4 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-slate-200 dark:border-[#00B4C7]/22 shadow-sm transition-all ${
              canIssues
                ? 'hover:shadow-md hover:border-emerald-500/50 dark:hover:border-emerald-400/55 cursor-pointer group'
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
          <div className="p-4 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-slate-200 dark:border-[#00B4C7]/22 shadow-sm">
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

      {/* 3. Permission-Controlled Quick Access Modules */}
      <section className="space-y-3.5">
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
          <span className="text-xs font-bold text-sky-700 dark:text-[#38DFF2] bg-sky-100 dark:bg-[#00243A]/90 border border-sky-300 dark:border-[#00B4C7]/30 px-3 py-1 rounded-xl">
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
                  className={`text-start p-4 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-sky-200/90 dark:border-[#00B4C7]/22 shadow-sm hover:shadow-md ${mod.hoverBorder} transition-all duration-200 cursor-pointer group flex flex-col justify-between gap-3`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-transform group-hover:scale-105 ${mod.iconBg}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-[#001D2F]/80 border border-slate-200/80 dark:border-[#00B4C7]/20 px-2.5 py-1 rounded-lg">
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
          <div className="p-6 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-slate-200 dark:border-[#00B4C7]/22 text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#002B43] text-slate-400 dark:text-[#38DFF2] mx-auto flex items-center justify-center">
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
