import React, { useState, useEffect } from 'react';
import { UserAvatar } from './UserAvatar';
import { 
  Home,
  LayoutDashboard, 
  Clock, 
  Globe, 
  Layers, 
  BarChart3, 
  ShieldCheck, 
  Compass, 
  Plus, 
  ChevronRight, 
  ChevronLeft, 
  X, 
  Sun, 
  Moon, 
  LogOut, 
  Lock, 
  User, 
  Radio, 
  Headset, 
  Briefcase, 
  Cpu, 
  LifeBuoy, 
  Sparkles, 
  ShieldAlert,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Bell,
  BellOff,
  Gem,
  Check,
  Signal,
  Wrench,
  Presentation,
  CheckSquare,
  Ticket
} from 'lucide-react';
import { AppUser, Issue, CabBusinessActivity, CrisisIncident, EpaymentJiraTicket, GeneralSettings, NotificationItem, PersonalTask } from '../types';
import { ActiveUserPresence, SyncConnectionStatus } from '../utils/realtimeSync';
import { hasPermission } from '../utils/permissions';
import { useLanguage } from '../context/LanguageContext';
import { ToolLogoMark } from './ToolLogoMark';
import { verifyPassword } from '../utils/password';

export interface SidebarProps {
  currentTab: 'home' | 'my-tasks' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'analytics' | 'issue-mgmt' | 'presentations';
  setCurrentTab: (tab: 'home' | 'my-tasks' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'analytics' | 'issue-mgmt' | 'presentations') => void;
  onGoBack?: () => void;
  canGoBack?: boolean;
  previousTab?: 'home' | 'my-tasks' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'analytics' | 'issue-mgmt' | 'presentations';
  currentUser: AppUser;
  users: AppUser[];
  onSwitchUser: (user: AppUser) => void;
  onLogout?: () => void;
  issues: Issue[];
  cabActivities?: CabBusinessActivity[];
  crisisIncidents?: CrisisIncident[];
  epaymentJiraTickets?: EpaymentJiraTicket[];
  personalTasks?: PersonalTask[];
  breachedCount: number;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isVisible?: boolean;
  onCloseSidebar?: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenNewTicketModal: () => void;
  onSyncSupabaseNow?: () => void;
  onOpenCloudImportModal?: () => void;
  onOpenSectionsHub?: () => void;
  notifications?: NotificationItem[];
  onClearNotifications?: () => void;
  onClearSingleNotification?: (notificationId: string) => void;
  onSelectTicket?: (ticketId: string) => void;
  onTriggerDemoToast?: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  realtimeStatus?: SyncConnectionStatus;
  onlineUsers?: ActiveUserPresence[];
  totalConnections?: number;
  generalSettings?: GeneralSettings;
  appSkin?: 'standard' | 'amethyst' | 'cyberpunk' | 'ocean';
  onToggleSkin?: (skin: 'standard' | 'amethyst' | 'cyberpunk' | 'ocean') => void;
}

interface NavItemDef {
  id: 'home' | 'my-tasks' | 'issues' | 'dashboard' | 'sla' | 'customer' | 'cab' | 'crisis' | 'epayment-jira' | 'analytics' | 'admin' | 'issue-mgmt' | 'presentations';
  title: string;
  subtitle: string;
  icon: any;
  color: string;
  activeColorClass: string;
  badge?: string | number | null;
  badgeType?: 'danger' | 'info' | 'default';
  adminOnly?: boolean;
  permission?: string;
}

type SidebarGroupId = 'core' | 'operations' | 'monitoring' | 'admin';

const getGroupForTab = (tab: SidebarProps['currentTab']): SidebarGroupId => {
  switch (tab) {
    case 'home':
    case 'my-tasks':
      return 'core';
    case 'issues':
    case 'issue-mgmt':
    case 'crisis':
    case 'epayment-jira':
    case 'presentations':
    case 'customer':
    case 'cab':
      return 'operations';
    case 'dashboard':
    case 'sla':
    case 'analytics':
      return 'monitoring';
    case 'admin':
      return 'admin';
    default:
      return 'core';
 }
};

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  onGoBack,
  canGoBack = false,
  previousTab,
  currentUser,
  users,
  onSwitchUser,
  onLogout,
  issues = [],
  cabActivities = [],
  crisisIncidents = [],
  epaymentJiraTickets = [],
  personalTasks = [],
  breachedCount = 0,
  isCollapsed,
  onToggleCollapse,
  isVisible = true,
  onCloseSidebar,
  isMobileOpen,
  onCloseMobile,
  onOpenNewTicketModal,
  onSyncSupabaseNow,
  onOpenCloudImportModal,
  onOpenSectionsHub,
  notifications = [],
  onClearNotifications,
  onClearSingleNotification,
  onSelectTicket,
  onTriggerDemoToast,
  theme,
  onToggleTheme,
  realtimeStatus = 'connected',
  onlineUsers = [],
  totalConnections = 1,
  generalSettings,
  appSkin = 'standard',
  onToggleSkin,
}) => {
  const { language } = useLanguage();
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSkinDropdown, setShowSkinDropdown] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [targetUser, setTargetUser] = useState<AppUser | null>(null);
  const [switchPasswordInput, setSwitchPasswordInput] = useState('');
  const [switchPasswordError, setSwitchPasswordError] = useState('');
  const [expandedGroupId, setExpandedGroupId] = useState<SidebarGroupId | null>(() => getGroupForTab(currentTab));

  const notifMenuRef = React.useRef<HTMLDivElement>(null);
  const skinMenuRef = React.useRef<HTMLDivElement>(null);
  const userMenuRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    setExpandedGroupId(getGroupForTab(currentTab));
  }, [currentTab]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (skinMenuRef.current && !skinMenuRef.current.contains(e.target as Node)) {
        setShowSkinDropdown(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserDropdown(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNotifications(false);
        setShowSkinDropdown(false);
        setShowUserDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const handleSyncClick = () => {
    setIsSyncing(true);
    if (onSyncSupabaseNow) {
      onSyncSupabaseNow();
    } else if (onOpenCloudImportModal) {
      onOpenCloudImportModal();
    }
    setTimeout(() => {
      setIsSyncing(false);
    }, 1200);
  };

  const tabLabels: Record<SidebarProps['currentTab'], { ar: string; en: string }> = {
    home: { ar: 'الرئيسية', en: 'Home' },
    'my-tasks': { ar: 'مهامي اليومية', en: 'My Tasks' },
    issues: { ar: 'بلاغات العملاء', en: 'Client Tickets' },
    dashboard: { ar: 'لوحة المؤشرات', en: 'Dashboard' },
    sla: { ar: 'مراقبة SLA', en: 'SLA' },
    customer: { ar: 'بوابة العملاء', en: 'Customer Portal' },
    cab: { ar: 'مجلس التغيير CAB', en: 'CAB Board' },
    crisis: { ar: 'مركز إدارة الأزمات', en: 'Crisis Center' },
    'epayment-jira': { ar: 'تذاكر E-Payment Jira', en: 'E-Payment Jira' },
    analytics: { ar: 'تقارير الأداء', en: 'Analytics' },
    'issue-mgmt': { ar: 'الأعطال التشغيلية', en: 'Service Ops' },
    presentations: { ar: 'العروض التقديمية', en: 'Presentations' },
    admin: { ar: 'الإدارة والتحكم', en: 'Admin' },
  };
  const prevLabel = previousTab
    ? (language === 'en' ? tabLabels[previousTab].en : tabLabels[previousTab].ar)
    : '';
  const skinLabel =
    appSkin === 'amethyst'
      ? (language === 'en' ? 'Amethyst' : 'الياقوت')
      : appSkin === 'cyberpunk'
      ? (language === 'en' ? 'Cyberpunk' : 'السايبربانك')
      : appSkin === 'ocean'
      ? (language === 'en' ? 'Ocean' : 'المحيط')
      : (language === 'en' ? 'Classic' : 'الكلاسيكي');

  const activeTicketsCount = issues.filter(
    (i) => i.status !== 'Resolved' && i.status !== 'Closed'
  ).length;

  const pendingCabCount = cabActivities.filter(
    (a) => a.status === 'Pending Approval' || a.status === 'Draft'
  ).length;

  const openCrisisCount = crisisIncidents.filter((c) => {
    const s = (c.status || '').toLowerCase();
    return s !== 'closed' && s !== 'resolved';
 }).length;

  const openEpayJiraCount = epaymentJiraTickets.filter((t) => {
    const s = (t.status || '').toLowerCase();
    return s !== 'closed' && s !== 'resolved' && s !== 'done' && s !== 'completed';
  }).length;

  const todayKey = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
 })();

  const myPendingTasksCount = personalTasks.filter(
    (pt) =>
      pt.userId === currentUser.id &&
      pt.dateKey === todayKey &&
      (pt.bucket === 'new' || pt.bucket === 'remaining' || pt.bucket === 'blocked')
  ).length;

  const navGroups: {
    id: SidebarGroupId;
    groupTitle: string;
    groupIcon: any;
    items: NavItemDef[];
 }[] = [
    {
      id: 'core',
      groupTitle: language === 'en' ? 'Core & Discovery' : 'الرئيسية والاستكشاف',
      groupIcon: Home,
      items: [
        {
          id: 'home',
          title: language === 'en' ? 'Home Overview' : 'الصفحة الرئيسية',
          subtitle: language === 'en' ? 'Welcome & system KPIs' : 'شاشة الترحيب ومؤشرات المنظومة',
          icon: Home,
          color: 'cyan',
          activeColorClass: 'bg-gradient-to-r from-sky-500 to-sky-600 dark:from-[#00B4C7] dark:via-[#0866FF] dark:to-[#8B24FF] text-white font-black shadow-md shadow-sky-600/30 dark:shadow-[#0866FF]/30 border border-sky-400/60 dark:border-[#00B4C7]/40',
          permission: 'page.home',
 },
        {
          id: 'my-tasks',
          title: language === 'en' ? 'My Daily Tasks' : 'مهامي اليومية',
          subtitle: language === 'en' ? 'Done, remaining, blocked & follow-ups' : 'إنجازك اليومي والمتبقي والمتعطل والـ Follow-up',
          icon: CheckSquare,
          color: 'indigo',
          activeColorClass: 'bg-indigo-600 text-white font-black shadow-md shadow-indigo-600/30 border border-indigo-400/50',
          badge: myPendingTasksCount > 0 ? myPendingTasksCount : null,
          badgeType: 'info',
          permission: 'page.my_tasks',
 },
      ],
 },
    {
      id: 'operations',
      groupTitle: language === 'en' ? 'Operations & Tickets' : 'العمليات والتشغيل',
      groupIcon: Briefcase,
      items: [
        {
          id: 'issues',
          title: language === 'en' ? 'Direct Client Tickets' : 'بلاغات العملاء المباشرة',
          subtitle: language === 'en' ? 'Direct client reports & live SLA timers' : 'استقبال ومتابعة بلاغات وتذاكر العملاء',
          icon: Headset,
          color: 'sky',
          activeColorClass: 'bg-sky-600 dark:bg-blue-600 text-white shadow-md shadow-sky-600/30',
          badge: activeTicketsCount > 0 ? activeTicketsCount : null,
          badgeType: 'info',
          permission: 'page.issues',
 },
        {
          id: 'issue-mgmt',
          title: language === 'en' ? 'Operational & Service Issues' : 'الأعطال التشغيلية والخدمات',
          subtitle: language === 'en' ? 'Service outages, status & action history' : 'متابعة أعطال الخدمات وسجل الإجراءات',
          icon: Wrench,
          color: 'emerald',
          activeColorClass: 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30',
          permission: 'page.issue_mgmt',
 },
        {
          id: 'presentations',
          title: language === 'en' ? 'Presentation Center' : 'إنشاء العروض التقديمية',
          subtitle: language === 'en' ? 'Generate & export AMAN PPTX/PDF' : 'توليد وتصدير عروض PowerPoint و PDF',
          icon: Presentation,
          color: 'cyan',
          activeColorClass: 'bg-[#062A46] text-[#00AEC7] border border-[#00AEC7]/40 shadow-md',
          permission: 'page.presentations',
 },
        {
          id: 'customer',
          title: language === 'en' ? 'Customer Portal' : 'بوابة متابعة العميل',
          subtitle: language === 'en' ? 'Self-service and direct interaction' : 'الخدمة الذاتية وتواصل العملاء المباشر',
          icon: Globe,
          color: 'purple',
          activeColorClass: 'bg-purple-600 text-white shadow-md shadow-purple-600/30',
          permission: 'page.customer',
 },
        {
          id: 'cab',
          title: language === 'en' ? 'Change Advisory (CAB)' : 'اعتماد التغييرات (CAB)',
          subtitle: language === 'en' ? 'Maintenance and change council' : 'جدولة أعمال الصيانة ومجلس التغيير',
          icon: Layers,
          color: 'cyan',
          activeColorClass: 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30',
          badge: pendingCabCount > 0 ? pendingCabCount : null,
          badgeType: 'default',
          permission: 'page.cab_board',
 },
        {
          id: 'crisis',
          title: 'Crisis Management Center',
          subtitle: language === 'en' ? 'Major outages & image OCR import' : 'مركز إدارة الأزمات واستيراد الصور',
          icon: ShieldAlert,
          color: 'rose',
          activeColorClass: 'bg-rose-600 text-white shadow-md shadow-rose-600/30',
          badge: openCrisisCount > 0 ? openCrisisCount : null,
          badgeType: 'danger',
          permission: 'page.crisis_center',
 },
        {
          id: 'epayment-jira',
          title: 'E-Payment & Acceptance Jira Ticket',
          subtitle: language === 'en' ? 'Excel & screenshot Jira ticket import' : 'تذاكر جيرا + رفع Excel وصور',
          icon: Ticket,
          color: 'cyan',
          activeColorClass: 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30',
          badge: openEpayJiraCount > 0 ? openEpayJiraCount : null,
          badgeType: 'info',
          permission: 'page.epayment_jira',
        },
      ],
 },
    {
      id: 'monitoring',
      groupTitle: language === 'en' ? 'Monitoring & SLA' : 'المتابعة والحوكمة',
      groupIcon: BarChart3,
      items: [
        {
          id: 'dashboard',
          title: language === 'en' ? 'Executive Dashboard' : 'لوحة المؤشرات العامة',
          subtitle: language === 'en' ? 'Performance summary and KPIs' : 'ملخص رقمي لكفاءة الفريق والـ KPI',
          icon: LayoutDashboard,
          color: 'indigo',
          activeColorClass: 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30',
          permission: 'page.dashboard',
 },
        {
          id: 'sla',
          title: language === 'en' ? 'SLA Governance' : 'إدارة اتفاقيات SLA',
          subtitle: language === 'en' ? 'Due dates & proactive breach alerts' : 'رصد المواعيد والتنبيهات الاستباقية',
          icon: Clock,
          color: 'amber',
          activeColorClass: 'bg-amber-600 text-white shadow-md shadow-amber-600/30',
          badge: breachedCount > 0 ? (language === 'en' ? `${breachedCount} Breached` : `${breachedCount} متأخرة`) : null,
          badgeType: 'danger',
          permission: 'page.sla',
 },
        {
          id: 'analytics',
          title: language === 'en' ? 'Analytics Reports' : 'تقارير الأداء (Recharts)',
          subtitle: language === 'en' ? 'Issue trends and visual breakdown' : 'لوحة تحليلات ورسوم بيانية للمشاكل المسجلة',
          icon: BarChart3,
          color: 'sky',
          activeColorClass: 'bg-sky-600 text-white shadow-md shadow-sky-600/30',
          permission: 'page.analytics',
 },
      ],
 },
    {
      id: 'admin',
      groupTitle: language === 'en' ? 'Administration' : 'الإدارة والتحكم',
      groupIcon: ShieldCheck,
      items: [
        {
          id: 'admin',
          title: language === 'en' ? 'Admin & Settings' : 'لوحة الإدارة والضبط الشامل',
          subtitle: language === 'en' ? 'Users, permissions, and database' : 'المستخدمين، الصلاحيات، والربط السحابي',
          icon: ShieldCheck,
          color: 'emerald',
          activeColorClass: 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30',
          adminOnly: true,
 },
      ],
 },
  ];

  const getLogoIcon = () => {
    const iconName = generalSettings?.appLogoIcon || 'ToolLogo';
    switch (iconName) {
      case 'ShieldCheck': return <ShieldCheck className="w-5 h-5" />;
      case 'Briefcase': return <Briefcase className="w-5 h-5" />;
      case 'Cpu': return <Cpu className="w-5 h-5" />;
      case 'LifeBuoy': return <LifeBuoy className="w-5 h-5" />;
      case 'Sparkles': return <Sparkles className="w-5 h-5" />;
      case 'Layers': return <Layers className="w-5 h-5" />;
      case 'Headset': return <Headset className="w-5 h-5" />;
      case 'ToolLogo':
      default:
        return <ToolLogoMark className="w-8 h-7 drop-shadow-[0_4px_10px_rgba(8,102,255,0.35)]" />;
 }
 };

  const getGradientClass = () => {
    const preset = generalSettings?.headerColorPreset || 'indigo-emerald';
    switch (preset) {
      case 'blue-cyan':
        return 'from-blue-600 via-sky-500 to-cyan-400 shadow-blue-500/30';
      case 'violet-fuchsia':
        return 'from-purple-600 via-violet-500 to-fuchsia-400 shadow-purple-500/30';
      case 'rose-orange':
        return 'from-rose-600 via-pink-500 to-amber-500 shadow-rose-500/30';
      case 'emerald-teal':
        return 'from-emerald-600 via-teal-500 to-cyan-500 shadow-emerald-500/30';
      case 'amber-yellow':
        return 'from-amber-600 via-amber-500 to-yellow-400 shadow-amber-500/30';
      case 'indigo-emerald':
      default:
        return 'from-[#00B4C7] via-[#0866FF] to-[#8B24FF] shadow-[#0866FF]/35';
 }
 };

  const handleItemClick = (id: any) => {
    setCurrentTab(id);
    if (isMobileOpen) {
      onCloseMobile();
 }
 };

  const handleConfirmSwitch = async () => {
    if (!targetUser) return;
    const ok = await verifyPassword(switchPasswordInput, targetUser.password, targetUser.role);
    if (ok) {
      onSwitchUser(targetUser);
      setShowSwitchModal(false);
      setTargetUser(null);
      setSwitchPasswordInput('');
      setSwitchPasswordError('');
 } else {
      setSwitchPasswordError('كلمة المرور غير صحيحة، يرجى المحاولة مرة أخرى');
 }
 };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 lg:hidden transition-opacity duration-300"
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Shell (Right-aligned for RTL) */}
      <aside
        className={`fixed top-0 bottom-0 right-0 z-50 flex flex-col bg-white dark:bg-[#063452]/94 dark:backdrop-blur-2xl border-l border-sky-200 dark:border-[#38BDF8]/32 shadow-2xl lg:shadow-xs transition-all duration-300 ease-in-out select-none ${
          isCollapsed ? 'w-20' : 'w-72'
 } ${
          isMobileOpen
            ? 'translate-x-0'
            : isVisible
            ? 'translate-x-full lg:translate-x-0'
            : 'translate-x-full lg:translate-x-full'
 }`}
        dir="rtl"
      >
        {/* Sidebar Header: Brand & Collapse Toggle */}
        <div className="h-16 px-4 border-b border-sky-200/80 dark:border-[#38BDF8]/28 flex items-center justify-between shrink-0 bg-sky-100/60 dark:bg-[#083E61]/85">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                (generalSettings?.appLogoIcon || 'ToolLogo') === 'ToolLogo'
                  ? 'bg-white dark:bg-[#0A4A72]/95 border border-sky-300 dark:border-[#38BDF8]/45 shadow-sm shadow-sky-600/15 dark:shadow-[#22D3EE]/25'
                  : `bg-gradient-to-tr ${getGradientClass()} text-white shadow-md`
 }`}
            >
              {getLogoIcon()}
            </div>
            {!isCollapsed && (
              <div className="min-w-0 flex-1 truncate">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base font-black tracking-[0.06em] text-slate-900 dark:text-white truncate">
                    {generalSettings?.appName || 'TOOL'}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[10px] font-bold text-sky-700 dark:text-[#38DFF2] bg-sky-100 dark:bg-[#002B43]/80 px-1.5 py-0.2 rounded border border-sky-300 dark:border-[#00B4C7]/30">
                    {generalSettings?.appBadge || 'T.O.O.L'}
                  </span>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">v9.4</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Desktop Collapse / Expand Toggle Button */}
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden lg:flex w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 items-center justify-center transition cursor-pointer border border-slate-200 dark:border-slate-700/60 active:scale-95 shadow-2xs shrink-0"
              title={isCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
            >
              {isCollapsed ? (
                <ChevronLeft className="w-4 h-4 rtl:rotate-0" />
              ) : (
                <ChevronRight className="w-4 h-4 rtl:rotate-0" />
              )}
            </button>

            {/* Desktop Close/Hide Sidebar Button */}
            {onCloseSidebar && !isCollapsed && (
              <button
                type="button"
                onClick={onCloseSidebar}
                className="hidden lg:flex w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 items-center justify-center transition cursor-pointer border border-slate-200 dark:border-slate-700/60 active:scale-95 shadow-2xs shrink-0"
                title="إخفاء القائمة الجانبية وعرض الشاشة بالكامل"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex lg:hidden w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 items-center justify-center transition cursor-pointer"
            title="إغلاق القائمة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Launch CTA & Moved Action Controls */}
        <div className="p-3 border-b border-sky-200/80 dark:border-[#00B4C7]/15 shrink-0 space-y-2">
          <button
            type="button"
            onClick={() => {
              onOpenNewTicketModal();
              if (isMobileOpen) onCloseMobile();
            }}
            className={`w-full rounded-2xl bg-gradient-to-r from-sky-500 to-sky-600 dark:from-[#00B4C7] dark:via-[#0866FF] dark:to-[#8B24FF] hover:brightness-105 text-white font-bold text-xs transition shadow-md shadow-sky-600/30 dark:shadow-[#0866FF]/30 active:scale-95 cursor-pointer flex items-center justify-center gap-2 ${
              isCollapsed ? 'h-11 px-0' : 'py-2.5 px-3'
            }`}
            title={language === 'en' ? 'Create new ticket' : 'تسجيل تذكرة وبلاغ فني جديد'}
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            {!isCollapsed && <span className="truncate">{language === 'en' ? 'New Ticket' : 'تسجيل تذكرة جديدة'}</span>}
          </button>

          {/* Sync Data & Back Actions */}
          {(onSyncSupabaseNow || onOpenCloudImportModal || onGoBack) && (
            <div className={isCollapsed ? 'flex flex-col gap-1.5' : 'grid grid-cols-2 gap-1.5'}>
              {(onSyncSupabaseNow || onOpenCloudImportModal) && (
                <button
                  type="button"
                  onClick={handleSyncClick}
                  className={`flex items-center justify-center gap-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-slate-700 hover:text-sky-800 border border-sky-200/90 dark:bg-[#094468]/85 dark:hover:bg-[#0E5A88] dark:text-slate-100 dark:border-[#38BDF8]/30 text-[11px] font-bold transition cursor-pointer active:scale-95 shadow-2xs ${
                    isCollapsed ? 'h-9 px-0' : 'px-2.5 py-2'
                  }`}
                  title={language === 'en' ? 'Fetch and sync cloud data' : 'جلب ومزامنة بيانات السحابة'}
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-sky-600 dark:text-[#67E8F9] shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
                  {!isCollapsed && <span className="truncate">{language === 'en' ? 'Sync Data' : 'جلب البيانات'}</span>}
                </button>
              )}

              {onGoBack && (
                <button
                  type="button"
                  onClick={() => {
                    onGoBack();
                    if (isMobileOpen) onCloseMobile();
                  }}
                  disabled={!canGoBack}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border text-[11px] font-bold transition ${
                    isCollapsed ? 'h-9 px-0' : 'px-2.5 py-2'
                  } ${
                    canGoBack
                      ? 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-[#0A4A72]/88 dark:hover:bg-[#0E5A88] dark:text-cyan-200 dark:border-[#38BDF8]/36 cursor-pointer active:scale-95 shadow-2xs'
                      : 'bg-slate-50 text-slate-400 border-slate-200/70 dark:bg-slate-900/40 dark:text-slate-600 dark:border-slate-800/60 cursor-not-allowed opacity-60'
                  }`}
                  aria-label={language === 'en' ? 'Back' : 'رجوع'}
                  title={
                    canGoBack && prevLabel
                      ? (language === 'en' ? `Back to ${prevLabel}` : `رجوع إلى: ${prevLabel}`)
                      : (language === 'en' ? 'Back to previous page' : 'رجوع للصفحة السابقة')
                  }
                >
                  {language === 'en' ? (
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  )}
                  {!isCollapsed && <span className="truncate">{language === 'en' ? 'Back' : 'رجوع'}</span>}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Navigation Groups */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2.5 text-xs">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((item) => {
              if (item.adminOnly && currentUser.role !== 'Admin') return false;
              if (item.permission && !hasPermission(currentUser, item.permission)) return false;
              return true;
 });

            if (visibleItems.length === 0) return null;

            const GroupIcon = group.groupIcon;
            const isExpanded = isCollapsed || expandedGroupId === group.id;
            const hasActiveChild = visibleItems.some((item) => item.id === currentTab);
            const hasBreachAlert = group.id === 'monitoring' && breachedCount > 0;

            return (
              <div key={group.id} className="space-y-1">
                {/* Accordion Group Header (Expanded Sidebar) or Divider (Collapsed Sidebar) */}
                {!isCollapsed ? (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGroupId((prev) => (prev === group.id ? null : group.id))
 }
                    aria-expanded={isExpanded}
                    aria-controls={`sidebar-group-${group.id}`}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 dark:focus-visible:outline-indigo-500 ${
                      isExpanded || hasActiveChild
                        ? 'bg-sky-100/85 dark:bg-slate-800/65 border-sky-300/85 dark:border-slate-700/70 text-slate-900 dark:text-white'
                        : 'bg-transparent border-transparent text-slate-600 dark:text-slate-300 hover:bg-sky-100/65 dark:hover:bg-slate-800/45 hover:text-sky-800 dark:hover:text-white'
 }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <GroupIcon
                        className={`w-4 h-4 shrink-0 ${
                          isExpanded || hasActiveChild
                            ? 'text-sky-700 dark:text-cyan-400'
                            : 'text-slate-400 dark:text-slate-500'
 }`}
                      />
                      <span className="truncate">{group.groupTitle}</span>
                    </span>

                    <span className="flex items-center gap-2 shrink-0">
                      {!isExpanded && hasBreachAlert && (
                        <span
                          className="text-rose-600 dark:text-rose-400 flex items-center"
                          title={language === 'en' ? `${breachedCount} SLA breached` : `${breachedCount} تذاكر متأخرة`}
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 dark:text-slate-500 transition-transform duration-200 motion-reduce:transition-none ${
                          isExpanded ? 'rotate-180 text-sky-700 dark:text-cyan-400' : ''
 }`}
                      />
                    </span>
                  </button>
                ) : (
                  <div className="h-px bg-sky-200 dark:bg-slate-800/80 my-2 mx-2" />
                )}

                {/* Collapsible Items Container */}
                <div
                  id={`sidebar-group-${group.id}`}
                  aria-hidden={!isExpanded}
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
                    isExpanded
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0 pointer-events-none'
 }`}
                >
                  <div className="overflow-hidden">
                    <div className={`space-y-1 ${!isCollapsed ? 'pt-1 pb-1.5' : ''}`}>
                      {visibleItems.map((item) => {
                        const isActive = currentTab === item.id;
                        const IconComponent = item.icon;

                        return (
                          <div key={item.id} className="relative group">
                            <button
                              type="button"
                              tabIndex={isExpanded ? 0 : -1}
                              onClick={() => handleItemClick(item.id)}
                              className={`w-full rounded-2xl transition-all duration-150 flex items-center gap-3 cursor-pointer ${
                                isCollapsed
                                  ? 'justify-center p-2.5 h-12'
                                  : 'px-3 py-2.5'
 } ${
                                isActive
                                  ? `${item.activeColorClass} font-black`
                                  : 'text-slate-600 dark:text-slate-300 hover:bg-sky-100/70 dark:hover:bg-slate-800/70 hover:text-sky-800 dark:hover:text-white font-bold'
 }`}
                            >
                              <div
                                className={`shrink-0 flex items-center justify-center ${
                                  isActive
                                    ? 'text-white'
                                    : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'
 }`}
                              >
                                <IconComponent className="w-5 h-5" />
                              </div>

                              {!isCollapsed && (
                                <div className="flex-1 text-right min-w-0">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="truncate text-xs leading-tight">
                                      {item.title}
                                    </span>
                                    {item.badge && (
                                      <span
                                        className={`text-[10px] font-mono tabular-nums font-black px-1.5 py-0.2 rounded-full shrink-0 ${
                                          item.badgeType === 'danger'
                                            ? 'bg-rose-500 text-white'
                                            : item.badgeType === 'info'
                                            ? isActive
                                              ? 'bg-white/20 text-white'
                                              : 'bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                            : isActive
                                            ? 'bg-white/20 text-white'
                                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
 }`}
                                      >
                                        {item.badge}
                                      </span>
                                    )}
                                  </div>
                                  <p
                                    className={`text-[10px] truncate mt-0.5 ${
                                      isActive
                                        ? 'text-white/80'
                                        : 'text-slate-400 dark:text-slate-500'
 }`}
                                  >
                                    {item.subtitle}
                                  </p>
                                </div>
                              )}

                              {/* Collapsed Active Indicator Dot */}
                              {isCollapsed && isActive && (
                                <span className="absolute right-1 top-1/2 -translate-y-1/2 w-1 h-5 rounded-full bg-white"></span>
                              )}

                              {/* Collapsed Badge Indicator */}
                              {isCollapsed && item.badge && (
                                <span className="absolute top-1.5 left-1.5 w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                              )}
                            </button>

                            {/* Floating Tooltip in Collapsed Mode */}
                            {isCollapsed && (
                              <div className="absolute top-1/2 -translate-y-1/2 right-[calc(100%+10px)] pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50 w-52 bg-slate-900 text-white p-2.5 rounded-2xl shadow-2xl border border-slate-700/80 text-right">
                                <div className="flex items-center justify-between gap-1.5 mb-1">
                                  <span className="font-bold text-xs text-white">{item.title}</span>
                                  {item.badge && (
                                    <span className="bg-rose-500 text-white text-[9px] font-mono tabular-nums font-bold px-1.5 py-0.2 rounded-full">
                                      {item.badge}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-300 leading-tight">
                                  {item.subtitle}
                                </p>
                              </div>
                            )}
                          </div>
                        );
 })}
                    </div>
                  </div>
                </div>
              </div>
            );
 })}

          {/* Quick System Directory Shortcut */}
          {hasPermission(currentUser, 'page.sections_hub') && onOpenSectionsHub && (
            <div className="pt-2 border-t border-sky-200 dark:border-slate-800/80">
              <button
                type="button"
                onClick={() => {
                  onOpenSectionsHub();
                  if (isMobileOpen) onCloseMobile();
 }}
                className={`w-full rounded-2xl transition flex items-center gap-3 text-sky-800 dark:text-indigo-300 bg-sky-100/50 hover:bg-sky-100 dark:bg-transparent dark:hover:bg-indigo-950/50 border border-sky-300/80 dark:border-indigo-800/50 font-bold ${
                  isCollapsed ? 'justify-center p-2.5 h-12' : 'px-3 py-2.5'
 }`}
                title="عرض خريطة ودليل الأقسام الشامل"
              >
                <Compass className="w-5 h-5 text-sky-600 dark:text-indigo-500 animate-spin-slow shrink-0" />
                {!isCollapsed && (
                  <div className="flex-1 text-right min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs">دليل وخريطة الأقسام</span>
                      <span className="bg-sky-600 dark:bg-indigo-600 text-white text-[9px] px-1.5 py-0.2 rounded-md font-mono font-bold">
                        {currentUser.role === 'Admin' ? '7' : '4'}
                      </span>
                    </div>
                    <span className="text-[10px] text-sky-700/85 dark:text-indigo-500/80 block truncate">
                      استعراض كافة خدمات المنظومة
                    </span>
                  </div>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Moved Utility Controls: Notifications & Theme/Skin Selector */}
        <div className="px-3 py-2 border-t border-sky-200 dark:border-[#38BDF8]/25 bg-sky-50/70 dark:bg-[#073654]/80 shrink-0 space-y-1.5">
          {/* Live Notifications Trigger + Popover */}
          <div className="relative" ref={notifMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowNotifications((prev) => !prev);
                setShowSkinDropdown(false);
                setShowUserDropdown(false);
              }}
              className={`w-full rounded-xl border transition flex items-center cursor-pointer active:scale-[0.99] shadow-2xs ${
                isCollapsed ? 'h-10 justify-center px-0 relative' : 'justify-between px-2.5 py-2 gap-2'
              } ${
                showNotifications || notifications.length > 0
                  ? 'bg-white dark:bg-[#09466B]/95 border-sky-300 dark:border-[#38BDF8]/45 text-slate-800 dark:text-white'
                  : 'bg-white/90 hover:bg-white dark:bg-slate-900/75 dark:hover:bg-slate-800 border-sky-200/90 dark:border-slate-700/70 text-slate-700 dark:text-slate-200'
              }`}
              title={language === 'en' ? 'Live Notifications' : 'الإشعارات والتنبيهات المباشرة'}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Bell className={`w-4 h-4 shrink-0 ${notifications.length > 0 ? 'text-sky-600 dark:text-cyan-300' : 'text-slate-500 dark:text-slate-400'}`} />
                {!isCollapsed && (
                  <span className="text-[11px] font-bold truncate">
                    {language === 'en' ? 'Notifications' : 'الإشعارات المباشرة'}
                  </span>
                )}
              </span>

              {!isCollapsed ? (
                <span
                  className={`text-[10px] font-mono tabular-nums font-black px-1.5 py-0.5 rounded-full shrink-0 ${
                    notifications.length > 0
                      ? 'bg-gradient-to-r from-sky-500 to-sky-600 dark:from-cyan-500 dark:to-indigo-600 text-white shadow-2xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {notifications.length > 99 ? '99+' : notifications.length}
                </span>
              ) : notifications.length > 0 ? (
                <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-sky-500 to-sky-600 dark:from-cyan-500 dark:to-indigo-600 text-white text-[9px] font-mono tabular-nums font-black flex items-center justify-center shadow">
                  {notifications.length > 99 ? '99+' : notifications.length}
                </span>
              ) : null}
            </button>

            {showNotifications && (
              <div className="fixed lg:absolute bottom-24 right-3 left-3 lg:bottom-0 lg:left-auto lg:right-[calc(100%+10px)] lg:w-80 bg-white dark:bg-slate-900/98 border border-sky-300 dark:border-slate-700 rounded-2xl shadow-2xl p-3 z-50 text-xs space-y-2 backdrop-blur-xl">
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-2 gap-2">
                  <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                    <Bell className="w-3.5 h-3.5 text-sky-600 dark:text-indigo-400 shrink-0" />
                    <span className="truncate tabular-nums">
                      {language === 'en' ? `Live Alerts (${notifications.length})` : `التنبيهات المباشرة (${notifications.length})`}
                    </span>
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {onTriggerDemoToast && (
                      <button
                        type="button"
                        onClick={onTriggerDemoToast}
                        className="text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-transparent hover:bg-emerald-100 dark:hover:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/40 px-2 py-0.5 rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                        title="تجربة ظهور التنبيه السحابي الفوري"
                      >
                        <Signal className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>{language === 'en' ? 'Test' : 'تجربة'}</span>
                      </button>
                    )}
                    {notifications.length > 0 && onClearNotifications && (
                      <button
                        type="button"
                        onClick={onClearNotifications}
                        className="text-rose-600 dark:text-rose-400 hover:underline text-[10px] font-bold cursor-pointer"
                      >
                        {language === 'en' ? 'Clear All' : 'مسح الكل'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2 pr-0.5 custom-scrollbar">
                  {notifications.length === 0 ? (
                    <div className="py-7 px-3 text-center space-y-2">
                      <div className="w-11 h-11 mx-auto rounded-2xl bg-sky-100 dark:bg-slate-800/60 border border-sky-200 dark:border-transparent flex items-center justify-center text-sky-600 dark:text-slate-400">
                        <BellOff className="w-5 h-5" />
                      </div>
                      <p className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                        {language === 'en' ? 'No notifications right now' : 'لا توجد إشعارات حالياً'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-[230px] mx-auto">
                        {language === 'en'
                          ? 'Real-time activity and team alerts will appear here automatically.'
                          : 'ستظهر هنا التنبيهات الفورية تلقائياً لأي نشاط أو تعديل في المنظومة وبلاغات الفريق.'}
                      </p>
                    </div>
                  ) : (
                    notifications.map((n) => {
                      const ticketMatch = n.ticketId || n.title.match(/(INC-\d+)/i)?.[1] || n.desc.match(/(INC-\d+)/i)?.[1];
                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            if (ticketMatch && onSelectTicket) {
                              onSelectTicket(ticketMatch);
                              setShowNotifications(false);
                              if (isMobileOpen) onCloseMobile();
                            }
                          }}
                          className={`p-2.5 rounded-xl border space-y-1.5 transition-all duration-150 relative ${
                            ticketMatch
                              ? 'cursor-pointer hover:border-sky-500 hover:bg-sky-100/80 dark:hover:border-indigo-400 dark:hover:bg-slate-800/80 hover:shadow-xs group'
                              : ''
                          } ${
                            n.type === 'danger'
                              ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60'
                              : n.type === 'warning'
                              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60'
                              : n.type === 'success'
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60'
                              : 'bg-sky-100/55 dark:bg-slate-800/50 border-sky-200 dark:border-slate-700/60'
                          }`}
                        >
                          <div className="flex justify-between items-start gap-2">
                            <span
                              className={`font-bold flex items-center gap-1.5 text-xs leading-snug ${
                                n.type === 'danger'
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : n.type === 'warning'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : n.type === 'success'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-sky-800 dark:text-indigo-400'
                              }`}
                            >
                              {ticketMatch && (
                                <span className="w-2 h-2 rounded-full bg-sky-600 dark:bg-indigo-500 inline-block shrink-0"></span>
                              )}
                              <span>{n.title}</span>
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-transparent px-1.5 py-0.5 rounded">
                                {n.time}
                              </span>
                              {onClearSingleNotification && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onClearSingleNotification(n.id);
                                  }}
                                  className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-md transition cursor-pointer"
                                  title="مسح هذا التنبيه"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                            {n.desc}
                          </p>

                          {ticketMatch && (
                            <div className="pt-1.5 mt-1 border-t border-sky-200 dark:border-slate-700/60 flex items-center justify-between text-[10px]">
                              <span className="font-mono font-bold bg-sky-100 dark:bg-indigo-950/80 text-sky-800 dark:text-indigo-300 px-1.5 py-0.5 rounded border border-sky-300 dark:border-indigo-800">
                                {ticketMatch}
                              </span>
                              <span className="text-sky-700 dark:text-indigo-400 font-bold group-hover:underline flex items-center gap-1">
                                <span>{language === 'en' ? 'Open ticket' : 'فتح التذكرة'}</span>
                                <ArrowLeft className="w-3 h-3" />
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Skin Picker & Light/Dark Theme Toggle */}
          <div className={`relative ${isCollapsed ? 'flex flex-col gap-1.5' : 'flex items-center gap-1.5'}`} ref={skinMenuRef}>
            {onToggleSkin && (
              <button
                type="button"
                onClick={() => {
                  setShowSkinDropdown((prev) => !prev);
                  setShowNotifications(false);
                  setShowUserDropdown(false);
                }}
                className={`rounded-xl bg-white hover:bg-sky-50 dark:bg-slate-900/80 dark:hover:bg-slate-800 border border-sky-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 transition cursor-pointer flex items-center shadow-2xs ${
                  isCollapsed ? 'w-full h-9 justify-center px-0' : 'flex-1 justify-between px-2.5 py-1.5 gap-1.5'
                }`}
                title={language === 'en' ? `App Theme: ${skinLabel}` : `مظهر المنظومة: ${skinLabel}`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Gem className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400 shrink-0" />
                  {!isCollapsed && <span className="text-[11px] font-bold truncate">{skinLabel}</span>}
                </span>
                {!isCollapsed && (
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ${showSkinDropdown ? 'rotate-180 text-sky-600 dark:text-cyan-400' : ''}`} />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              className={`rounded-xl bg-white dark:bg-slate-900/80 border border-sky-200/90 dark:border-slate-700/80 flex items-center justify-center gap-1.5 hover:bg-sky-50 dark:hover:bg-slate-800 transition cursor-pointer shadow-2xs font-bold text-[11px] ${
                isCollapsed ? 'w-full h-9 px-0' : onToggleSkin ? 'px-2.5 py-1.5 shrink-0' : 'w-full py-2 px-3'
              } ${
                theme === 'dark' ? 'text-amber-400' : 'text-sky-700'
              }`}
              title={theme === 'dark' ? 'التحويل للوضع النهاري' : 'التحويل للوضع الليلي'}
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Moon className="w-3.5 h-3.5 shrink-0" />
              )}
              {!isCollapsed && (
                <span>{theme === 'dark' ? (language === 'en' ? 'Day' : 'النهاري') : (language === 'en' ? 'Night' : 'الليلي')}</span>
              )}
            </button>

            {showSkinDropdown && onToggleSkin && (
              <div className="fixed lg:absolute bottom-24 right-3 left-3 lg:bottom-0 lg:left-auto lg:right-[calc(100%+10px)] lg:w-52 bg-white dark:bg-slate-900/98 border border-sky-300 dark:border-slate-700 rounded-2xl shadow-2xl p-1.5 z-50 text-xs space-y-1 backdrop-blur-xl">
                <div className="px-3 py-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  {language === 'en' ? 'Select App Skin:' : 'اختر مظهر المنظومة:'}
                </div>
                {[
                  { id: 'amethyst', label: language === 'en' ? 'Neon Amethyst' : 'الياقوت النيون', color: 'text-sky-700 dark:text-cyan-400' },
                  { id: 'standard', label: language === 'en' ? 'Classic' : 'الكلاسيكي', color: 'text-slate-700 dark:text-slate-200' },
                  { id: 'cyberpunk', label: language === 'en' ? 'Cyberpunk' : 'السايبربانك', color: 'text-rose-600 dark:text-pink-400' },
                  { id: 'ocean', label: language === 'en' ? 'Calm Ocean' : 'المحيط الهادئ', color: 'text-sky-700 dark:text-sky-400' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onToggleSkin(s.id as 'standard' | 'amethyst' | 'cyberpunk' | 'ocean');
                      setShowSkinDropdown(false);
                    }}
                    className={`w-full text-right px-3 py-1.5 rounded-xl font-bold flex items-center justify-between transition cursor-pointer ${
                      appSkin === s.id
                        ? 'bg-sky-100 text-sky-800 border border-sky-300 dark:bg-indigo-500/20 dark:text-cyan-300 dark:border-indigo-500/40'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <span className={s.color}>{s.label}</span>
                    {appSkin === s.id && <Check className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Realtime Status Indicator Card */}
        <div className="px-3 py-2 border-t border-sky-200 dark:border-[#38BDF8]/25 bg-sky-100/50 dark:bg-[#073858]/70 shrink-0">
          {!isCollapsed ? (
            <div className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-[#09466B]/90 border border-sky-200 dark:border-[#38BDF8]/32 shadow-2xs text-[11px]">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span
                    className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                      realtimeStatus === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  ></span>
                </span>
                <span className="font-bold text-slate-700 dark:text-slate-100">
                  {realtimeStatus === 'connected' ? 'السحابة متصلة لحظياً' : 'جاري الاتصال...'}
                </span>
              </div>
              <span className="text-[10px] font-mono tabular-nums font-bold text-sky-800 dark:text-[#67E8F9] bg-sky-100 dark:bg-[#0C527D] border border-sky-300/80 dark:border-[#38BDF8]/30 px-1.5 py-0.5 rounded">
                {totalConnections} متصل
              </span>
            </div>
          ) : (
            <div className="flex justify-center py-1">
              <span
                className={`w-3 h-3 rounded-full ${
                  realtimeStatus === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
                title={`حالة المزامنة السحابية: ${realtimeStatus === 'connected' ? 'متصل' : 'جاري الاتصال'}`}
              ></span>
            </div>
          )}
        </div>

        {/* Sidebar Footer: User Card & Logout */}
        <div ref={userMenuRef} className="p-3 border-t border-sky-200 dark:border-[#38BDF8]/28 bg-sky-100/45 dark:bg-[#083E61]/85 shrink-0 relative">
          <div className="flex items-center justify-between gap-2">
            {/* User Info Capsule */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  setShowUserDropdown(!showUserDropdown);
                  setShowNotifications(false);
                  setShowSkinDropdown(false);
                }}
                className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-sky-600 dark:from-indigo-600 dark:to-purple-600 text-white font-bold flex items-center justify-center text-xs shadow-md shrink-0 cursor-pointer hover:opacity-90 transition active:scale-95 overflow-hidden"
                title="تبديل المستخدم"
              >
                <UserAvatar avatar={currentUser.avatar} name={currentUser.name} className="w-full h-full flex items-center justify-center" />
              </button>
              {!isCollapsed && (
                <div className="min-w-0 flex-1 text-right">
                  <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                    {currentUser.name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {currentUser.role} • {currentUser.department}
                  </p>
                </div>
              )}
            </div>

            {/* Logout Action */}
            {onLogout && !isCollapsed && (
              <button
                type="button"
                onClick={onLogout}
                className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center hover:bg-rose-100 dark:hover:bg-rose-900/60 transition cursor-pointer shrink-0"
                title="تسجيل الخروج"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* User Switcher Dropdown Popover */}
          {showUserDropdown && (
            <div className={`absolute bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-2 z-50 text-xs space-y-1 ${
              isCollapsed
                ? 'bottom-2 right-[calc(100%+10px)] w-64'
                : 'bottom-full right-2 left-2 mb-2'
            }`}>
              <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span>تبديل حساب المستخدم:</span>
                <Lock className="w-3.5 h-3.5 text-slate-400" />
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1 custom-scrollbar">
                {users.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => {
                      if (currentUser.id === u.id) {
                        setShowUserDropdown(false);
                        return;
                      }
                      setTargetUser(u);
                      setSwitchPasswordInput('');
                      setSwitchPasswordError('');
                      setShowSwitchModal(true);
                      setShowUserDropdown(false);
                    }}
                    className={`w-full text-right px-3 py-2 rounded-xl flex items-center justify-between transition cursor-pointer ${
                      currentUser.id === u.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold border border-indigo-200 dark:border-indigo-800'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <UserAvatar
                        avatar={u.avatar}
                        name={u.name}
                        className="w-6 h-6 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-[10px]"
                      />
                      <span className="font-bold">{u.name}</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {u.role}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Switch User Password Modal */}
      {showSwitchModal && targetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-sm shadow-2xl text-right animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
              <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-500" />
                <span>التحقق الأمني للتبديل</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowSwitchModal(false)}
                className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center py-2 space-y-2">
              <UserAvatar
                avatar={targetUser.avatar}
                name={targetUser.name}
                className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-bold flex items-center justify-center text-xl mx-auto shadow-lg"
              />
              <div>
                <p className="font-black text-sm text-slate-900 dark:text-white">{targetUser.name}</p>
                <p className="text-xs text-slate-500">{targetUser.role} • {targetUser.department}</p>
              </div>
            </div>

            <div className="space-y-3 mt-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  أدخل كلمة مرور الحساب للمتابعة:
                </label>
                <input
                  type="password"
                  value={switchPasswordInput}
                  onChange={(e) => {
                    setSwitchPasswordInput(e.target.value);
                    setSwitchPasswordError('');
 }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleConfirmSwitch();
 }}
                  placeholder="كلمة المرور (الافتراضية: 123 أو admin)"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center"
                  autoFocus
                />
                {switchPasswordError && (
                  <p className="text-[11px] font-bold text-rose-500 mt-1">{switchPasswordError}</p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleConfirmSwitch}
                  className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-md cursor-pointer"
                >
                  تأكيد الدخول
                </button>
                <button
                  type="button"
                  onClick={() => setShowSwitchModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
