import React, { useState, useRef, useEffect, useMemo } from 'react';
import { UserAvatar } from './UserAvatar';
import { 
  Headset, 
  Home,
  LayoutDashboard, 
  ShieldCheck, 
  ShieldAlert,
  Shield,
  Clock,
  Cloud, 
  CloudOff, 
  Bell, 
  Plus, 
  AlertTriangle, 
  Volume2, 
  VolumeX, 
  X, 
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Sun,
  Moon,
  Gem,
  Check,
  RefreshCw,
  Signal,
  Settings,
  Power,
  ExternalLink,
  Briefcase,
  Cpu,
  LifeBuoy,
  Sparkles,
  HelpCircle,
  Layers,
  Sliders,
  Globe,
  Radio,
  Wifi,
  WifiOff,
  Users,
  Lock,
  LogOut,
  BarChart3,
  Download,
  BellOff,
  Grid,
  Compass,
  Workflow,
  Wrench,
  CheckCircle,
  HelpCircle as QuestionIcon,
  Menu,
  PanelRightClose,
  Presentation,
  CheckSquare,
  Ticket,
  Video,
  ClipboardCheck
} from 'lucide-react';
import { AppUser, NotificationItem, SoundSettings, GeneralSettings, Issue, EpaymentJiraTicket } from '../types';
import { ActiveUserPresence, SyncConnectionStatus } from '../utils/realtimeSync';
import { hasPermission } from '../utils/permissions';

import { useLanguage } from '../context/LanguageContext';
import { ToolLogoMark } from './ToolLogoMark';
import { AmanToolLogo } from './AmanToolLogo';
import { verifyPassword } from '../utils/password';
import { authFetch } from '../utils/authSession';
import { getStaleTickets, formatIdleDaysAr } from '../utils/staleTickets';

interface HeaderProps {
  currentTab: 'home' | 'my-tasks' | 'handover' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'google-meet' | 'analytics' | 'issue-mgmt' | 'presentations';
  setCurrentTab: (tab: 'home' | 'my-tasks' | 'handover' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'google-meet' | 'analytics' | 'issue-mgmt' | 'presentations') => void;
  onGoBack?: () => void;
  canGoBack?: boolean;
  previousTab?: 'home' | 'my-tasks' | 'handover' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'google-meet' | 'analytics' | 'issue-mgmt' | 'presentations';
  currentUser: AppUser;
  users: AppUser[];
  issues?: Issue[];
  epaymentJiraTickets?: EpaymentJiraTicket[];
  onSwitchUser: (user: AppUser) => void;
  onLogout?: () => void;
  breachedCount: number;
  soundSettings: SoundSettings;
  onToggleMute: () => void;
  supabaseConnected: boolean;
  onToggleSupabaseConnected?: () => void;
  onSyncSupabaseNow?: () => void;
  onNavigateToSupabaseSettings?: () => void;
  onOpenCloudImportModal?: () => void;
  notifications: NotificationItem[];
  onClearNotifications: () => void;
  onClearSingleNotification?: (notificationId: string) => void;
  onSelectTicket?: (ticketId: string) => void;
  onSelectJiraTicket?: (ticketKey: string) => void;
  onUpsertJiraTicketsFromSearch?: (tickets: EpaymentJiraTicket[]) => void;
  onOpenNewTicketModal: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  appSkin?: 'standard' | 'amethyst' | 'cyberpunk' | 'ocean';
  onToggleSkin?: (skin: 'standard' | 'amethyst' | 'cyberpunk' | 'ocean') => void;
  generalSettings?: GeneralSettings;
  realtimeStatus?: SyncConnectionStatus;
  onlineUsers?: ActiveUserPresence[];
  totalConnections?: number;
  onRefreshRealtime?: () => void;
  onTriggerDemoToast?: () => void;
  onOpenMobileSidebar?: () => void;
  onToggleSidebarCollapse?: () => void;
  isSidebarCollapsed?: boolean;
  hideSecondaryNav?: boolean;
  onOpenSectionsHubModal?: () => void;
  latencyMs?: number;
  onSendTeamAlert?: (alert: { title: string; desc: string; type?: 'info' | 'warning' | 'danger' | 'success'; ticketId?: string }) => void;
}

interface SectionDefinition {
  id: 'issues' | 'dashboard' | 'sla' | 'customer' | 'cab' | 'crisis' | 'analytics' | 'admin';
  title: string;
  shortTitle: string;
  subtitle: string;
  category: 'operations' | 'monitoring' | 'management';
  categoryLabel: string;
  icon: any;
  color: string;
  activeBg: string;
  iconColor: string;
  adminOnly?: boolean;
  description: string;
  features: string[];
}

const SYSTEM_SECTIONS: SectionDefinition[] = [
  {
    id: 'issues',
    title: 'بلاغات العملاء المباشرة',
    shortTitle: 'بلاغات العملاء',
    subtitle: 'استقبال ومتابعة بلاغات وتذاكر العملاء',
    category: 'operations',
    categoryLabel: 'العمليات والتشغيل الميداني',
    icon: Headset,
    color: 'sky',
    activeBg: 'bg-sky-600 dark:bg-blue-600 text-white shadow-md shadow-sky-600/30 ring-2 ring-sky-400/30',
    iconColor: 'text-sky-600 dark:text-sky-400',
    description: 'استقبال بلاغات العملاء المباشرة، عدادات العمل الفورية، متابعة الحالات، وتعيين الفنيين والحلول.',
    features: ['إدارة ومتابعة البلاغات', 'عدادات أزمنة العمل', 'إغلاق وحل المشاكل', 'فرز وتصدير البيانات']
 },
  {
    id: 'dashboard',
    title: 'لوحة المؤشرات العامة',
    shortTitle: 'المؤشرات والـ KPI',
    subtitle: 'نظرة شمولية عليا لكفاءة الفريق ونسب الإنجاز',
    category: 'monitoring',
    categoryLabel: 'المتابعة والحوكمة والـ SLA',
    icon: LayoutDashboard,
    color: 'indigo',
    activeBg: 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 ring-2 ring-indigo-400/30',
    iconColor: 'text-indigo-500 dark:text-indigo-400',
    adminOnly: true,
    description: 'ملخص رقمي تنفيذي لنسب الإنجاز، مؤشرات الامتثال الزمني، وتحليلات سرعة المعالجة والجاهزية.',
    features: ['معدلات حل التذاكر', 'إحصاءات زمن الاستجابة', 'توزيع الأولويات والأقسام']
 },
  {
    id: 'sla',
    title: 'إدارة اتفاقيات SLA',
    shortTitle: 'مراقبة SLA',
    subtitle: 'رصد المواعيد والتنبيهات الاستباقية للمتأخرات',
    category: 'monitoring',
    categoryLabel: 'المتابعة والحوكمة والـ SLA',
    icon: Clock,
    color: 'amber',
    activeBg: 'bg-amber-600 text-white shadow-md shadow-amber-600/30 ring-2 ring-amber-400/30',
    iconColor: 'text-amber-500 dark:text-amber-400',
    description: 'مراقبة التزام الأقسام بمواقيت اتفاقيات مستوى الخدمة مع إنذار صوتي ومرئي للتذاكر المتأخرة.',
    features: ['إنذارات فورية للمتأخرات', 'تخصيص مدد الاستجابة', 'سجل وإحصاء المتأخرات']
 },
  {
    id: 'customer',
    title: 'بوابة متابعة العميل',
    shortTitle: 'بوابة العملاء',
    subtitle: 'الخدمة الذاتية وتواصل العملاء المباشر',
    category: 'operations',
    categoryLabel: 'العمليات والتشغيل الميداني',
    icon: Globe,
    color: 'purple',
    activeBg: 'bg-purple-600 text-white shadow-md shadow-purple-600/30 ring-2 ring-purple-400/30',
    iconColor: 'text-purple-500 dark:text-purple-400',
    description: 'منصة تفاعلية للعملاء لمتابعة حالة بلاغاتهم، تقييم مستوى الرضا CSAT، والتواصل عبر واتساب.',
    features: ['تتبع ذاتي لحالة البلاغ', 'محادثات الدعم واتساب', 'تقييمات الرضا CSAT']
 },
  {
    id: 'cab',
    title: 'اعتماد التغييرات (CAB)',
    shortTitle: 'مجلس التغيير CAB',
    subtitle: 'إدارة وجدولة أعمال الصيانة والتحديثات التقنية',
    category: 'operations',
    categoryLabel: 'العمليات والتشغيل الميداني',
    icon: Layers,
    color: 'cyan',
    activeBg: 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30 ring-2 ring-cyan-400/30',
    iconColor: 'text-cyan-500 dark:text-cyan-400',
    description: 'جدولة فترات التوقف المخططة، دراسة أثر التعديلات التقنية، وتنسيق أنشطة الفرق الهندسية.',
    features: ['جدولة فترات التوقف', 'تقييم المخاطر التقنية', 'سجل الموافقات والأنشطة']
 },
  {
    id: 'crisis',
    title: 'مركز إدارة الأزمات (Crisis Center)',
    shortTitle: 'Crisis Center',
    subtitle: 'رصد الأعطال الكبرى واستيراد الحقول من الصور تلقائياً',
    category: 'operations',
    categoryLabel: 'العمليات والتشغيل الميداني',
    icon: ShieldAlert,
    color: 'rose',
    activeBg: 'bg-rose-600 text-white shadow-md shadow-rose-600/30 ring-2 ring-rose-400/30',
    iconColor: 'text-rose-500 dark:text-rose-400',
    description: 'إدارة وتوثيق الأزمات التشغيلية، الأنظمة المتأثرة، الأسباب الجذرية واستخراج البيانات من لقطات الشاشة.',
    features: ['استخراج آلي من الصور', 'تتبع الأسباب الجذرية', 'نسخ وتصدير التقارير']
 },
  {
    id: 'analytics',
    title: 'تقارير الأداء',
    shortTitle: 'تقارير الأداء',
    subtitle: 'لوحة تحكم تحليلية للمشاكل المسجلة باستخدام مكتبة Recharts',
    category: 'monitoring',
    categoryLabel: 'المتابعة والحوكمة والـ SLA',
    icon: BarChart3,
    color: 'sky',
    activeBg: 'bg-sky-600 text-white shadow-md shadow-sky-600/30 ring-2 ring-sky-400/30',
    iconColor: 'text-sky-500 dark:text-sky-400',
    description: 'تقارير إحصائية معمقة ورسوم بيانية لتوزيع المشاكل حسب الأقسام، الفنيين، والمدد الزمنية باستخدام Recharts.',
    features: ['مخططات بيانية ديناميكية', 'مقارنة إنتاجية الفنيين', 'تحليل فئات وتوزيع الأعطال']
 },
  {
    id: 'admin',
    title: 'لوحة الإدارة والضبط الشامل',
    shortTitle: 'الإدارة والتحكم',
    subtitle: 'إدارة المستخدمين والصلاحيات والربط السحابي',
    category: 'management',
    categoryLabel: 'الإدارة والتحكم المركزي',
    icon: ShieldCheck,
    color: 'emerald',
    activeBg: 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-2 ring-emerald-400/30',
    iconColor: 'text-emerald-500 dark:text-emerald-400',
    adminOnly: true,
    description: 'التحكم بكافة إعدادات المنظومة، صلاحيات الفريق، هيكلة الفئات، النسخ الاحتياطي والإنتاج الفعلي.',
    features: ['إدارة صلاحيات المستخدمين', 'هيكلة الفئات والأقسام', 'النسخ الاحتياطي والإنتاج']
 }
];

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  currentUser,
  users,
  issues = [],
  epaymentJiraTickets = [],
  onSwitchUser,
  onLogout,
  breachedCount,
  soundSettings,
  onToggleMute,
  notifications = [],
  onClearNotifications,
  onClearSingleNotification,
  onSelectTicket,
  onSelectJiraTicket,
  onUpsertJiraTicketsFromSearch,
  onTriggerDemoToast,
  generalSettings,
  theme,
  onToggleTheme,
  appSkin = 'standard',
  onToggleSkin,
  onOpenMobileSidebar,
  onToggleSidebarCollapse,
  isSidebarCollapsed = false,
  hideSecondaryNav = false,
  onOpenSectionsHubModal,
}) => {
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [showSectionsHub, setShowSectionsHub] = useState(false);

  const activeTicketsCount = issues?.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed').length ?? 0;
  const staleTickets = useMemo(() => getStaleTickets(issues || [], 2), [issues]);
  const totalBellCount = notifications.length + staleTickets.length;

  // Switch User Password Modal state
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [targetUser, setTargetUser] = useState<AppUser | null>(null);
  const [switchPasswordInput, setSwitchPasswordInput] = useState('');
  const [switchPasswordError, setSwitchPasswordError] = useState('');

  const { language, setLanguage, t } = useLanguage();
  const [showLangDropdown, setShowLangDropdown] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchingLiveJira, setIsSearchingLiveJira] = useState(false);
  const [liveJiraFeedback, setLiveJiraFeedback] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  const langMenuRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Keyboard shortcut: CTRL + K to open search/command
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setShowLangDropdown(false);
        setShowNotifications(false);
        setShowUserDropdown(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setShowLangDropdown(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getCardStyle = () => {
    if (soundSettings.alarmStyle === 'amber-warning') {
      return {
        card: 'bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-slate-100/50 dark:from-amber-950/40 dark:via-slate-900/90 dark:to-slate-900/95 border-amber-300 dark:border-amber-500/40 text-amber-950 dark:text-amber-100',
        badge: 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300',
        ping: 'bg-amber-500',
        button: 'bg-amber-600 hover:bg-amber-500 text-white',
 };
 } else if (soundSettings.alarmStyle === 'dark-rose') {
      return {
        card: 'bg-gradient-to-r from-purple-950/20 via-slate-900/80 to-rose-950/20 dark:from-purple-950/40 dark:via-slate-900/90 dark:to-rose-950/40 border-purple-300 dark:border-purple-800/60 text-purple-950 dark:text-purple-100',
        badge: 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300',
        ping: 'bg-purple-500',
        button: 'bg-purple-600 hover:bg-purple-500 text-white',
 };
 } else {
      return {
        card: 'bg-gradient-to-r from-rose-500/10 via-red-500/5 to-slate-100/50 dark:from-rose-950/40 dark:via-slate-900/90 dark:to-slate-900/95 border-rose-300/80 dark:border-rose-500/40 text-rose-950 dark:text-rose-100',
        badge: 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300',
        ping: 'bg-rose-500',
        button: 'bg-rose-600 hover:bg-rose-500 text-white',
 };
 }
 };

  const style = getCardStyle();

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
        return <ToolLogoMark className="w-7 h-6 drop-shadow-[0_4px_10px_rgba(8,102,255,0.35)]" />;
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
        return 'from-indigo-600 via-indigo-500 to-emerald-500 shadow-indigo-600/30';
 }
 };

  const filteredSearchTickets = (issues || []).filter((t) => {
    if (!searchQuery.trim()) return false;
    const q = searchQuery.trim().toLowerCase();
    return (
      t.id.toLowerCase().includes(q) ||
      t.desc.toLowerCase().includes(q) ||
      t.tag.toLowerCase().includes(q) ||
      (t.client && t.client.toLowerCase().includes(q)) ||
      (t.owner && t.owner.toLowerCase().includes(q))
    );
 }).slice(0, 8);

  const canViewJiraTickets = hasPermission(currentUser, 'page.epayment_jira');

  const filteredJiraSearchTickets = canViewJiraTickets
    ? (epaymentJiraTickets || [])
        .filter((t) => {
          if (!searchQuery.trim()) return false;
          const q = searchQuery.trim().toLowerCase();
          return [
            t.ticketKey,
            t.summary,
            t.stream,
            t.status,
            t.assignee,
            t.component,
            t.merchantOrClient,
            t.sprint,
            t.description,
            t.rootCauseOrNotes,
            t.reporter,
            t.priority,
          ]
            .filter(Boolean)
            .some((val) => String(val).toLowerCase().includes(q));
        })
        .slice(0, 8)
    : [];

  const lastAutoJiraKeyRef = useRef<string>('');

  const handleLiveJiraHeaderSearch = async () => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2 || !canViewJiraTickets) return;
    setIsSearchingLiveJira(true);
    setLiveJiraFeedback(null);
    try {
      const resp = await authFetch(`/api/jira/search-live?q=${encodeURIComponent(trimmed)}`);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setLiveJiraFeedback({
          type: 'error',
          text: data?.error || (language === 'en' ? 'Jira live search failed.' : 'تعذر البحث المباشر في Jira.'),
        });
        return;
      }
      const found: EpaymentJiraTicket[] = Array.isArray(data?.tickets) ? data.tickets : [];
      if (found.length > 0 && onUpsertJiraTicketsFromSearch) {
        onUpsertJiraTicketsFromSearch(found);
      }
      setLiveJiraFeedback({
        type: 'info',
        text:
          found.length > 0
            ? language === 'en'
              ? `Found ${found.length} Jira ticket(s) from Jira Cloud.`
              : `تم العثور على ${found.length} تذكرة من Jira مباشرة وحفظها محلياً.`
            : language === 'en'
            ? `No Jira tickets found for "${trimmed}".`
            : `لم يتم العثور على أي تذكرة في Jira مطابقة لـ "${trimmed}".`,
      });
    } catch {
      setLiveJiraFeedback({
        type: 'error',
        text: language === 'en' ? 'Connection error while searching Jira.' : 'حدث خطأ أثناء الاتصال بخدمة Jira.',
      });
    } finally {
      setIsSearchingLiveJira(false);
    }
  };

  useEffect(() => {
    if (!isSearchOpen || !canViewJiraTickets) return;
    const trimmed = searchQuery.trim();
    const isExactJiraKey = /^[A-Z][A-Z0-9_]{0,19}-\d+$/i.test(trimmed);
    if (!isExactJiraKey) {
      lastAutoJiraKeyRef.current = '';
      return;
    }
    const upperKey = trimmed.toUpperCase();
    const alreadyLocal = (epaymentJiraTickets || []).some(
      (t) => String(t.ticketKey || '').trim().toUpperCase() === upperKey
    );
    if (alreadyLocal || lastAutoJiraKeyRef.current === upperKey) return;

    const timer = window.setTimeout(() => {
      lastAutoJiraKeyRef.current = upperKey;
      void handleLiveJiraHeaderSearch();
    }, 550);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, isSearchOpen, canViewJiraTickets]);

  return (
    <>
      {/* ==================== STREAMLINED SINGLE-ROW HEADER ==================== */}
      <header className="w-full max-w-[1700px] mx-auto p-1.5 sm:p-2.5 sticky top-0 z-40 select-none">
        <div className="floating-nav rounded-2xl px-2.5 sm:px-3.5 py-2 flex flex-nowrap items-center justify-between gap-2 sm:gap-3 relative overflow-visible w-full max-w-full">

          {/* RIGHT SIDE (RTL START): SIDEBAR TOGGLE + BRAND + HOME */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Mobile Sidebar Hamburger Trigger */}
            {onOpenMobileSidebar && (
              <button
                type="button"
                onClick={onOpenMobileSidebar}
                className="lg:hidden p-1.5 rounded-lg bg-sky-100 hover:bg-sky-200/80 text-sky-800 border border-sky-300 dark:bg-[#0A4A72]/88 dark:hover:bg-[#0E5A88] dark:text-white dark:border-[#38BDF8]/36 transition cursor-pointer shrink-0"
                title="فتح القائمة الجانبية"
              >
                <i className="fa-solid fa-bars text-xs"></i>
              </button>
            )}

            {/* Desktop Sidebar Collapse Toggle */}
            {onToggleSidebarCollapse && (
              <button
                type="button"
                onClick={onToggleSidebarCollapse}
                className="hidden lg:flex p-1.5 rounded-lg bg-sky-100 hover:bg-sky-200/80 text-sky-800 border border-sky-300 dark:bg-[#0A4A72]/88 dark:hover:bg-[#0E5A88] dark:text-white dark:border-[#38BDF8]/36 transition cursor-pointer shrink-0"
                title={isSidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
              >
                <i className={`fa-solid fa-angles-right text-xs transition-transform ${isSidebarCollapsed ? 'rotate-180 text-sky-700 dark:text-[#67E8F9]' : 'text-sky-700 dark:text-slate-100'}`}></i>
              </button>
            )}

            {/* AMAN TOOL Brand Lockup */}
            <button
              type="button"
              onClick={() => setCurrentTab('home')}
              className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white/90 hover:bg-sky-50 border border-sky-200/90 hover:border-[#00B5C5]/60 dark:bg-[#06324E]/92 dark:hover:bg-[#084064] dark:border-[#38BDF8]/35 dark:hover:border-[#69E8F0]/70 transition cursor-pointer shrink-0 active:scale-95 whitespace-nowrap shadow-2xs"
              title={generalSettings?.appSubtitle || 'AMAN TOOL — عمليات أكثر ذكاءً.. وتأثير أكبر'}
            >
              {(generalSettings?.appLogoIcon || 'ToolLogo') === 'ToolLogo' ? (
                <>
                  <AmanToolLogo
                    systemName={generalSettings?.appName || 'AMAN TOOL'}
                    variant="light"
                    size="sm"
                    className="dark:hidden"
                  />
                  <AmanToolLogo
                    systemName={generalSettings?.appName || 'AMAN TOOL'}
                    variant="dark"
                    size="sm"
                    className="hidden dark:inline-flex"
                  />
                </>
              ) : (
                <>
                  <span className={`w-6 h-6 rounded-lg bg-gradient-to-tr ${getGradientClass()} flex items-center justify-center text-white shrink-0`}>
                    {getLogoIcon()}
                  </span>
                  <span className="text-sm font-black tracking-[0.04em] text-[#003B64] dark:text-white whitespace-nowrap hidden sm:inline">
                    {generalSettings?.appName || 'AMAN TOOL'}
                  </span>
                </>
              )}
            </button>

            {/* Primary Home Quick Link */}
            {hasPermission(currentUser, 'page.home') && (
              <button
                type="button"
                onClick={() => setCurrentTab('home')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 active:scale-95 ${
                  currentTab === 'home'
                    ? 'bg-gradient-to-r from-sky-500 to-sky-600 dark:from-[#00B4C7] dark:to-[#0866FF] text-white shadow-sm shadow-sky-600/25'
                    : 'bg-sky-50/80 hover:bg-sky-100 text-slate-700 hover:text-sky-800 border border-sky-200/80 dark:bg-[#053554]/90 dark:text-slate-200 dark:border-[#38BDF8]/30 dark:hover:text-white dark:hover:bg-[#094468]'
                }`}
                title={language === 'en' ? 'Home & Welcome Screen' : 'الصفحة الرئيسية وشاشة الترحيب'}
              >
                <Home className={`w-3.5 h-3.5 shrink-0 ${currentTab === 'home' ? 'text-white' : 'text-sky-600 dark:text-[#00B4C7]'}`} />
                <span className="hidden sm:inline">{t('nav_home')}</span>
              </button>
            )}
          </div>

          {/* CENTER: TICKET COMMAND SEARCH BAR */}
          <div className="flex-1 min-w-0 max-w-xl mx-auto">
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="command-search rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-slate-500 dark:text-slate-300 text-xs cursor-pointer w-full whitespace-nowrap text-right"
            >
              <div className="flex items-center gap-2 min-w-0 overflow-hidden">
                <i className="fa-solid fa-magnifying-glass text-sky-600 dark:text-[#00B4C7] text-xs shrink-0"></i>
                <span className="truncate text-slate-600 dark:text-slate-200 text-xs">{t('search_placeholder')}</span>
              </div>
              <kbd className="hidden sm:inline-flex bg-white border border-sky-300 text-sky-700 dark:bg-[#00243A] dark:border-[#00B4C7]/30 dark:text-cyan-200 px-1.5 py-0.5 rounded text-[9px] font-mono shrink-0">CTRL + K</kbd>
            </button>
          </div>

          {/* LEFT SIDE (RTL END): LANGUAGE & USER SWITCHER */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            {/* Language Switcher: Flag + Language Name */}
            <div className={`relative ${showLangDropdown ? 'z-50' : 'z-20'}`} ref={langMenuRef}>
              <div className="bg-white border border-sky-300/80 hover:border-sky-400 dark:bg-[#0A4A72]/88 dark:border-[#38BDF8]/36 dark:hover:border-[#67E8F9]/68 rounded-xl p-0.5 flex items-center transition shadow-2xs">
                <button
                  type="button"
                  onClick={() => setShowLangDropdown(!showLangDropdown)}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-bold text-slate-700 hover:text-sky-800 hover:bg-sky-100/80 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
                  title={language === 'ar' ? 'تبديل اللغة إلى الإنجليزية (Switch to English)' : 'Switch language to Arabic (التبديل إلى العربية)'}
                >
                  <span className="text-sm leading-none" role="img" aria-label="Flag">
                    {language === 'ar' ? '🇸🇦' : '🇬🇧'}
                  </span>
                  <span className="hidden md:inline text-[11px] font-bold">
                    {language === 'ar' ? 'العربية' : 'English'}
                  </span>
                  <i className={`fa-solid fa-chevron-down text-[8px] text-slate-400 transition-transform ${showLangDropdown ? 'rotate-180 text-sky-600 dark:text-emerald-400' : ''}`}></i>
                </button>
              </div>

              {/* Language Dropdown Popover */}
              {showLangDropdown && (
                <div className={`absolute top-full mt-2 w-40 bg-white dark:bg-slate-900/98 border border-sky-300 dark:border-slate-800 rounded-xl shadow-2xl p-1.5 z-50 text-xs space-y-1 backdrop-blur-xl ${language === 'ar' ? 'left-0' : 'right-0'}`}>
                  <div className="px-2.5 py-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span>{language === 'ar' ? 'اختر لغة المنظومة:' : 'System Language:'}</span>
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono">i18n</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLanguage('ar');
                      setShowLangDropdown(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg font-bold flex items-center justify-between transition cursor-pointer ${
                      language === 'ar'
                        ? 'bg-sky-100 text-sky-800 border border-sky-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-base leading-none">🇸🇦</span>
                      <span>العربية</span>
                    </div>
                    {language === 'ar' && <i className="fa-solid fa-check text-sky-600 dark:text-emerald-400 text-xs"></i>}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLanguage('en');
                      setShowLangDropdown(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg font-bold flex items-center justify-between transition cursor-pointer ${
                      language === 'en'
                        ? 'bg-sky-100 text-sky-800 border border-sky-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-base leading-none">🇬🇧</span>
                      <span>English</span>
                    </div>
                    {language === 'en' && <i className="fa-solid fa-check text-sky-600 dark:text-emerald-400 text-xs"></i>}
                  </button>
                </div>
              )}
            </div>

            {/* Compact Live Notifications Box next to Language Switcher */}
            <div className={`relative ${showNotifications ? 'z-50' : 'z-20'}`} ref={notifMenuRef}>
              <div className="bg-white border border-sky-300/80 hover:border-sky-400 dark:bg-[#0A4A72]/88 dark:border-[#38BDF8]/36 dark:hover:border-[#67E8F9]/68 rounded-xl p-0.5 flex items-center transition shadow-2xs">
                <button
                  type="button"
                  onClick={() => setShowNotifications((prev) => !prev)}
                  className="relative flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-bold text-slate-700 hover:text-sky-800 hover:bg-sky-100/80 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
                  title={language === 'en' ? 'Live Notifications' : 'الإشعارات المباشرة والتذاكر الصامتة'}
                >
                  <Bell className={`w-3.5 h-3.5 shrink-0 ${totalBellCount > 0 ? 'text-sky-600 dark:text-cyan-300' : 'text-slate-500 dark:text-slate-400'}`} />
                  {staleTickets.length > 0 && (
                    <span className="w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-[#0A4A72] animate-pulse shrink-0" />
                  )}
                  <span
                    className={`text-[10px] font-mono tabular-nums font-black px-1.5 py-0.2 rounded-full leading-tight ${
                      totalBellCount > 0
                        ? staleTickets.length > 0
                          ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-2xs'
                          : 'bg-gradient-to-r from-sky-500 to-sky-600 dark:from-cyan-500 dark:to-indigo-600 text-white shadow-2xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {totalBellCount > 99 ? '99+' : totalBellCount}
                  </span>
                </button>
              </div>

              {showNotifications && (
                <div className={`fixed sm:absolute top-16 sm:top-full sm:mt-2 left-3 right-3 sm:w-80 bg-white dark:bg-slate-900/98 border border-sky-300 dark:border-slate-700 rounded-2xl shadow-2xl p-3 z-50 text-xs space-y-2 backdrop-blur-xl ${language === 'ar' ? 'sm:left-0 sm:right-auto' : 'sm:right-0 sm:left-auto'}`}>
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

                  {staleTickets.length > 0 && (
                    <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 p-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-black text-amber-800 dark:text-amber-300">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>
                            {language === 'en'
                              ? `No comment for 2+ days (${staleTickets.length})`
                              : `تذاكر بدون تعليق +يومين (${staleTickets.length})`}
                          </span>
                        </span>
                      </div>
                      <div className="space-y-1 max-h-32 overflow-y-auto custom-scrollbar">
                        {staleTickets.slice(0, 5).map(({ issue, idleDays, severity }) => (
                          <button
                            key={issue.id}
                            type="button"
                            onClick={() => {
                              if (onSelectTicket) {
                                onSelectTicket(issue.id);
                                setShowNotifications(false);
                              }
                            }}
                            className="w-full text-right px-2 py-1.5 rounded-lg bg-white/85 dark:bg-slate-900/70 hover:bg-amber-100/70 dark:hover:bg-slate-800 border border-amber-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[11px] text-slate-900 dark:text-white truncate">
                                #{issue.id} — {issue.client}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {issue.owner || 'غير مسندة'}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                                severity === 'danger'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              }`}
                            >
                              {formatIdleDaysAr(idleDays)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="max-h-72 overflow-y-auto space-y-2 pr-0.5 custom-scrollbar">
                    {notifications.length === 0 && staleTickets.length === 0 ? (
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

            {/* Profile Card & User Switcher */}
            <div className={`relative ${showUserDropdown ? 'z-50' : 'z-20'}`} ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setShowUserDropdown(!showUserDropdown)}
                className="flex items-center gap-1.5 bg-sky-100/75 hover:bg-sky-100 border border-sky-300/80 hover:border-sky-400 dark:bg-[#0A4A72]/90 dark:hover:bg-[#0E5A88] dark:border-[#38BDF8]/40 dark:hover:border-[#67E8F9]/70 p-1 px-1.5 rounded-xl cursor-pointer transition select-none text-right active:scale-95 whitespace-nowrap"
                title={language === 'en' ? 'Switch user or log out' : 'تبديل المستخدم أو تسجيل الخروج'}
              >
                <UserAvatar
                  avatar={currentUser.avatar}
                  name={currentUser.name}
                  fallbackText="أ"
                  className="w-6 h-6 rounded-lg bg-gradient-to-tr from-sky-500 to-sky-600 dark:from-[#00B4C7] dark:via-[#0866FF] dark:to-[#8B24FF] text-white font-extrabold text-[11px] flex items-center justify-center shrink-0"
                />
                <div className="hidden sm:flex flex-col text-right pl-0.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate max-w-[110px]">{currentUser.name || 'أحمد العتيبي'}</span>
                  <span className="text-[8px] text-sky-700 dark:text-[#67E8F9] font-bold leading-tight uppercase">{currentUser.role || 'Admin'}</span>
                </div>
                <i className={`fa-solid fa-chevron-down text-[8px] text-slate-500 dark:text-slate-300 px-0.5 transition-transform duration-150 ${showUserDropdown ? 'rotate-180 text-sky-600 dark:text-[#00D5E5]' : ''}`}></i>
              </button>

              {showUserDropdown && (
                <div className="absolute left-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900/98 border border-sky-300 dark:border-slate-800 rounded-2xl shadow-2xl p-2 z-50 text-xs space-y-1.5 backdrop-blur-xl">
                  <div className="px-3 py-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span>{language === 'en' ? 'Switch User Account:' : 'تبديل حساب المستخدم:'}</span>
                    <i className="fa-solid fa-lock text-slate-400 text-xs"></i>
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1 custom-scrollbar">
                    {users.map((u) => (
                      <button
                        key={u.id}
                        type="button"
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
                            ? 'bg-sky-100 text-sky-800 font-bold border border-sky-300 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/40'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <UserAvatar
                            avatar={u.avatar}
                            name={u.name}
                            className="w-6 h-6 rounded-lg bg-sky-600 dark:bg-indigo-600 text-white font-bold flex items-center justify-center text-[10px]"
                          />
                          <span>{u.name}</span>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 font-bold">
                          {u.role}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Appearance Controls: Skin & Day/Night Theme Toggle */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 px-1">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Gem className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" />
                        <span>{language === 'en' ? 'Theme & Skin' : 'المظهر والوضع'}</span>
                      </span>
                      <button
                        type="button"
                        onClick={onToggleTheme}
                        className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs ${
                          theme === 'dark'
                            ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-400'
                            : 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700'
                        }`}
                        title={theme === 'dark' ? 'التحويل للوضع النهاري' : 'التحويل للوضع الليلي'}
                      >
                        {theme === 'dark' ? (
                          <Sun className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {theme === 'dark'
                            ? language === 'en' ? 'Day' : 'النهاري'
                            : language === 'en' ? 'Night' : 'الليلي'}
                        </span>
                      </button>
                    </div>

                    {onToggleSkin && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: 'amethyst', label: language === 'en' ? 'Amethyst' : 'الياقوت', color: 'text-sky-700 dark:text-cyan-400' },
                          { id: 'standard', label: language === 'en' ? 'Classic' : 'الكلاسيكي', color: 'text-slate-700 dark:text-slate-200' },
                          { id: 'cyberpunk', label: language === 'en' ? 'Cyberpunk' : 'السايبربانك', color: 'text-rose-600 dark:text-pink-400' },
                          { id: 'ocean', label: language === 'en' ? 'Ocean' : 'المحيط', color: 'text-sky-700 dark:text-sky-400' },
                        ].map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => onToggleSkin(s.id as 'standard' | 'amethyst' | 'cyberpunk' | 'ocean')}
                            className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] flex items-center justify-between transition cursor-pointer border ${
                              appSkin === s.id
                                ? 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-indigo-500/20 dark:text-cyan-300 dark:border-indigo-500/40'
                                : 'bg-slate-50/80 hover:bg-slate-100 text-slate-700 border-slate-200/70 dark:bg-slate-800/60 dark:hover:bg-slate-800 dark:text-slate-300 dark:border-slate-700/60'
                            }`}
                          >
                            <span className={`truncate ${s.color}`}>{s.label}</span>
                            {appSkin === s.id && <Check className="w-3 h-3 text-sky-600 dark:text-cyan-400 shrink-0" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {onLogout && (
                    <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setShowUserDropdown(false);
                          onLogout();
                        }}
                        className="w-full text-right px-3 py-2 rounded-xl flex items-center justify-between text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition font-bold cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <i className="fa-solid fa-arrow-right-from-bracket text-xs"></i>
                          <span>{language === 'en' ? 'Log Out / Lock System' : 'تسجيل الخروج / قفل المنظومة'}</span>
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>

        </div>
      </header>

      {/* Smart Command & Search Modal (CTRL + K) */}
      {isSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/70 backdrop-blur-md flex items-start justify-center pt-20 px-4"
          onClick={() => setIsSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-slate-900 border border-sky-300 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
              <i className="fa-solid fa-magnifying-glass text-sky-600 dark:text-indigo-400 text-lg"></i>
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (liveJiraFeedback) setLiveJiraFeedback(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canViewJiraTickets && searchQuery.trim().length >= 2) {
                    e.preventDefault();
                    void handleLiveJiraHeaderSearch();
                  }
                }}
                placeholder={
                  language === 'en'
                    ? 'Search ticket (INC-..., Jira SA-...), client, summary... (Enter = Live Jira)'
                    : 'ابحث عن تذكرة عميل أو Jira (مثل EP-123)... اضغط Enter للبحث المباشر'
                }
                className="w-full bg-transparent text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-sm focus:outline-none"
              />
              {canViewJiraTickets && searchQuery.trim().length >= 2 && (
                <button
                  type="button"
                  onClick={handleLiveJiraHeaderSearch}
                  disabled={isSearchingLiveJira}
                  className="px-2.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition"
                  title={language === 'en' ? 'Search Jira Cloud directly' : 'بحث مباشر في Jira Cloud'}
                >
                  <RefreshCw className={`w-3 h-3 ${isSearchingLiveJira ? 'animate-spin' : ''}`} />
                  <span className="whitespace-nowrap">
                    {isSearchingLiveJira
                      ? language === 'en'
                        ? 'Searching...'
                        : 'جاري البحث...'
                      : language === 'en'
                      ? 'Search Jira'
                      : 'بحث مباشر في Jira'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>
            </div>

            {liveJiraFeedback && (
              <div
                className={`mx-3 mt-2.5 px-3 py-2 rounded-xl text-[11px] font-bold border ${
                  liveJiraFeedback.type === 'error'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                    : 'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-200 dark:border-cyan-500/30 text-cyan-800 dark:text-cyan-200'
                }`}
              >
                {liveJiraFeedback.text}
              </div>
            )}

            <div className="p-3 max-h-96 overflow-y-auto space-y-2">
              {searchQuery.trim() === '' ? (
                <div className="p-4 text-center text-slate-500 dark:text-slate-400 text-xs">
                  اكتب للبحث السريع في التذاكر وتذاكر Jira والعملاء، أو اضغط <kbd className="bg-sky-100 border border-sky-300 text-sky-800 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 px-1.5 py-0.5 rounded text-[10px]">ESC</kbd> للإغلاق
                </div>
              ) : filteredSearchTickets.length === 0 && filteredJiraSearchTickets.length === 0 ? (
                <div className="p-4 text-center text-slate-500 dark:text-slate-400 text-xs space-y-2.5">
                  <p>لم يتم العثور على أي نتائج محلية مطابقة لـ "{searchQuery}"</p>
                  {canViewJiraTickets && searchQuery.trim().length >= 2 && (
                    <button
                      type="button"
                      onClick={handleLiveJiraHeaderSearch}
                      disabled={isSearchingLiveJira}
                      className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSearchingLiveJira ? 'animate-spin' : ''}`} />
                      <span>
                        {language === 'en'
                          ? `Search Jira Cloud for "${searchQuery.trim()}"`
                          : `بحث مباشر في Jira عن "${searchQuery.trim()}"`}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {filteredJiraSearchTickets.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="px-1 text-[10px] font-extrabold text-cyan-700 dark:text-cyan-300 uppercase tracking-wide flex items-center gap-1.5">
                        <Ticket className="w-3 h-3" />
                        <span>
                          {language === 'en'
                            ? `Jira Tickets (${filteredJiraSearchTickets.length})`
                            : `تذاكر Jira (${filteredJiraSearchTickets.length})`}
                        </span>
                      </div>
                      {filteredJiraSearchTickets.map((jt) => (
                        <div
                          key={jt.id}
                          onClick={() => {
                            if (onSelectJiraTicket) {
                              onSelectJiraTicket(jt.ticketKey);
                            } else {
                              setCurrentTab('epayment-jira');
                            }
                            setIsSearchOpen(false);
                          }}
                          className="p-3 rounded-xl bg-cyan-50/70 hover:bg-cyan-100/80 dark:bg-[#00243A]/85 dark:hover:bg-[#0A4A72] border border-cyan-200 dark:border-cyan-500/30 cursor-pointer flex items-center justify-between gap-3 transition"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-xs text-cyan-700 dark:text-cyan-300">
                                {jt.ticketKey}
                              </span>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/70 text-cyan-800 dark:text-cyan-200 border border-cyan-200 dark:border-cyan-500/30">
                                Jira • {jt.stream}
                              </span>
                              <span className="text-slate-900 dark:text-white text-xs font-bold truncate">
                                {jt.summary}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-300 mt-1 truncate">
                              {(jt.merchantOrClient || jt.component || jt.assignee || 'Jira Cloud')} • {jt.status}
                            </p>
                          </div>
                          <i className="fa-solid fa-arrow-left text-xs text-cyan-600 dark:text-cyan-300 shrink-0"></i>
                        </div>
                      ))}
                    </div>
                  )}

                  {filteredSearchTickets.length > 0 && (
                    <div className="space-y-1.5">
                      {filteredJiraSearchTickets.length > 0 && (
                        <div className="px-1 pt-1 text-[10px] font-extrabold text-sky-700 dark:text-sky-300 uppercase tracking-wide">
                          {language === 'en'
                            ? `Client Tickets (${filteredSearchTickets.length})`
                            : `بلاغات العملاء (${filteredSearchTickets.length})`}
                        </div>
                      )}
                      {filteredSearchTickets.map((ticket) => (
                        <div
                          key={ticket.id}
                          onClick={() => {
                            if (onSelectTicket) onSelectTicket(ticket.id);
                            setIsSearchOpen(false);
                          }}
                          className="p-3 rounded-xl bg-slate-50 hover:bg-sky-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/60 cursor-pointer flex items-center justify-between transition"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs text-sky-700 dark:text-indigo-400">{ticket.id}</span>
                              <span className="text-slate-900 dark:text-white text-xs font-bold">{ticket.tag || ticket.desc}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{ticket.client || 'عميل'} • {ticket.status}</p>
                          </div>
                          <i className="fa-solid fa-arrow-left text-xs text-slate-400 dark:text-slate-500"></i>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Secondary Dedicated Navigation Bar (شريط التبويبات الفاخر - يتم إخفاؤه تلقائياً عند تفعيل القائمة الجانبية الفاخرة) */}
      {!hideSecondaryNav && (
        <div className="bg-white/95 dark:bg-[#063656]/94 border-t border-b border-slate-200 dark:border-[#38BDF8]/28 px-4 py-2 select-none shadow-xs">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            {/* Main Navigation Tabs - Single Line Overflow Scroll Without Wrapping */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 min-w-0 flex-1">
              {/* 1. Issues / Tickets List */}
              {hasPermission(currentUser, 'page.issues') && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('issues')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 ${
                    currentTab === 'issues'
                      ? 'bg-sky-600 dark:bg-blue-600 text-white shadow-md shadow-sky-600/30 ring-1 ring-sky-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
 }`}
                >
                  <Headset className={`w-3.5 h-3.5 ${currentTab === 'issues' ? 'text-white' : 'text-sky-600 dark:text-sky-400'}`} />
                  <span className="whitespace-nowrap">بلاغات العملاء المباشرة</span>
                </button>
              )}

              {/* 2. Dashboard (Controlled by page.dashboard permission) */}
              {hasPermission(currentUser, 'page.dashboard') && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('dashboard')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 ${
                    currentTab === 'dashboard'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-indigo-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
 }`}
                >
                  <LayoutDashboard className={`w-3.5 h-3.5 ${currentTab === 'dashboard' ? 'text-white' : 'text-indigo-500 dark:text-indigo-400'}`} />
                  <span className="whitespace-nowrap">لوحة المؤشرات العامة</span>
                </button>
              )}

              {/* 3. SLA Management */}
              {hasPermission(currentUser, 'page.sla') && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('sla')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 relative ${
                    currentTab === 'sla'
                      ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30 ring-1 ring-amber-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
 }`}
                >
                  <Clock className={`w-3.5 h-3.5 ${currentTab === 'sla' ? 'text-white' : 'text-amber-500 dark:text-amber-400'}`} />
                  <span className="whitespace-nowrap">إدارة اتفاقيات SLA</span>
                  {breachedCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-500 text-white font-mono font-black">
                      {breachedCount}
                    </span>
                  )}
                </button>
              )}

              {/* Vertical Separator Divider */}
              <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />

              {/* 4. Customer Portal */}
              {hasPermission(currentUser, 'page.customer') && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('customer')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 ${
                    currentTab === 'customer'
                      ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 ring-1 ring-purple-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
 }`}
                >
                  <Globe className={`w-3.5 h-3.5 ${currentTab === 'customer' ? 'text-white' : 'text-purple-500 dark:text-purple-400'}`} />
                  <span className="whitespace-nowrap">بوابة متابعة العميل</span>
                </button>
              )}

              {/* 5. CAB Board (Controlled by page.cab_board permission) */}
              {hasPermission(currentUser, 'page.cab_board') && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('cab')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 ${
                    currentTab === 'cab'
                      ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30 ring-1 ring-cyan-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
 }`}
                >
                  <Layers className={`w-3.5 h-3.5 ${currentTab === 'cab' ? 'text-white' : 'text-cyan-500 dark:text-cyan-400'}`} />
                  <span className="whitespace-nowrap">اعتماد التغييرات (CAB)</span>
                </button>
              )}

              {/* 5b. Crisis Management Center */}
              {hasPermission(currentUser, 'page.crisis_center') && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('crisis')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 ${
                    currentTab === 'crisis'
                      ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30 ring-1 ring-rose-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
 }`}
                >
                  <ShieldAlert className={`w-3.5 h-3.5 ${currentTab === 'crisis' ? 'text-white' : 'text-rose-500 dark:text-rose-400'}`} />
                  <span className="whitespace-nowrap">Crisis Management Center</span>
                </button>
              )}

              {/* 5c. E-Payment & Acceptance Jira Ticket */}
              {hasPermission(currentUser, 'page.epayment_jira') && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('epayment-jira')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 ${
                    currentTab === 'epayment-jira'
                      ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30 ring-1 ring-cyan-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  <Ticket className={`w-3.5 h-3.5 ${currentTab === 'epayment-jira' ? 'text-white' : 'text-cyan-500 dark:text-cyan-400'}`} />
                  <span className="whitespace-nowrap">E-Payment &amp; Acceptance Jira Ticket</span>
                </button>
              )}

              {/* 5d. Google Meet Hub */}
              {hasPermission(currentUser, 'page.google_meet') && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('google-meet')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 ${
                    currentTab === 'google-meet'
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-emerald-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  <Video className={`w-3.5 h-3.5 ${currentTab === 'google-meet' ? 'text-white' : 'text-emerald-500 dark:text-emerald-400'}`} />
                  <span className="whitespace-nowrap">Google Workspace</span>
                </button>
              )}

              {/* Vertical Separator Divider */}
              {(hasPermission(currentUser, 'page.analytics') || currentUser.role === 'Admin') && (
                <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />
              )}

              {/* 6. Analytics (Controlled by page.analytics permission) */}
              {hasPermission(currentUser, 'page.analytics') && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('analytics')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 ${
                    currentTab === 'analytics'
                      ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30 ring-1 ring-sky-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
 }`}
                >
                  <BarChart3 className={`w-3.5 h-3.5 ${currentTab === 'analytics' ? 'text-white' : 'text-sky-500 dark:text-sky-400'}`} />
                  <span className="whitespace-nowrap">التحليلات والرسوم البيانية</span>
                </button>
              )}

              {/* 7. Admin View (Admin only) */}
              {currentUser.role === 'Admin' && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('admin')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-2 cursor-pointer shrink-0 ${
                    currentTab === 'admin'
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-emerald-400/40'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 border border-transparent'
 }`}
                >
                  <ShieldCheck className={`w-3.5 h-3.5 ${currentTab === 'admin' ? 'text-white' : 'text-emerald-500 dark:text-emerald-400'}`} />
                  <span className="whitespace-nowrap">لوحة الإدارة الشاملة</span>
                </button>
              )}
            </div>

            {/* Fixed "دليل وخريطة الأقسام" Button on the side - Controlled by page.sections_hub permission */}
            {hasPermission(currentUser, 'page.sections_hub') && (
              <div className="shrink-0 flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenSectionsHubModal) onOpenSectionsHubModal();
                    else setShowSectionsHub(true);
 }}
                  className="px-3.5 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200/80 text-sky-800 border-sky-300 dark:bg-indigo-950/80 dark:hover:bg-indigo-900/90 dark:text-indigo-200 dark:border-indigo-700/60 text-xs font-bold transition flex items-center gap-2 border shadow-sm cursor-pointer active:scale-95 whitespace-nowrap"
                  title="عرض خريطة ودليل الأقسام الشامل لكافة خدمات المنظومة"
                >
                  <Compass className="w-4 h-4 text-sky-600 dark:text-indigo-400 animate-spin-slow" />
                  <span>دليل وخريطة الأقسام</span>
                  <span className="bg-sky-600 dark:bg-indigo-600 text-white text-[10px] px-1.5 py-0.2 rounded-md font-mono font-black">
                    {[
                      hasPermission(currentUser, 'page.my_tasks'),
                      hasPermission(currentUser, 'page.issues'),
                      hasPermission(currentUser, 'page.issue_mgmt'),
                      hasPermission(currentUser, 'page.analytics'),
                      hasPermission(currentUser, 'page.presentations'),
                      hasPermission(currentUser, 'page.dashboard'),
                      hasPermission(currentUser, 'page.sla'),
                      hasPermission(currentUser, 'page.customer'),
                      hasPermission(currentUser, 'page.cab_board'),
                      hasPermission(currentUser, 'page.crisis_center'),
                      hasPermission(currentUser, 'page.epayment_jira'),
                      hasPermission(currentUser, 'page.google_meet'),
                      currentUser.role === 'Admin',
                    ].filter(Boolean).length}{' '}
                    أقسام
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SLA Breach Alert - Modern Floating Banner */}
      {breachedCount > 0 && !bannerDismissed && (
        <div className="max-w-7xl mx-auto px-4 pb-3 pt-0">
          <div
            className={`rounded-2xl border px-3.5 py-2.5 transition-all shadow-xs backdrop-blur-md flex flex-wrap items-center justify-between gap-3 ${style.card}`}
          >
            {/* Left side: Beacon, Icon and Detailed Text */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex items-center justify-center shrink-0">
                <span className="relative flex h-3 w-3">
                  <span className={` absolute inline-flex h-full w-full rounded-full opacity-75 ${style.ping}`}></span>
                  <span className={`relative inline-flex rounded-full h-3 w-3 ${style.ping}`}></span>
                </span>
              </div>

              <div className="w-8 h-8 rounded-xl bg-rose-500/10 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/20">
                <ShieldAlert className="w-4 h-4" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-extrabold text-rose-700 dark:text-rose-300 flex items-center gap-1">
                    <span>تنبيه اتفاقية مستوى الخدمة:</span>
                  </span>
                  <span className="text-slate-700 dark:text-slate-200">
                    توجد <span className="font-bold text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-900/60 px-1.5 py-0.5 rounded-md">{breachedCount} تذاكر</span> تجاوزت الوقت المخصص للحل (SLA).
                  </span>
                </div>
              </div>
            </div>

            {/* Right side: Modern Action Buttons */}
            <div className="flex items-center gap-2 shrink-0 mr-auto sm:mr-0">
              {/* Sound Toggle Button */}
              <button
                onClick={onToggleMute}
                className="px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-800/90 hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition border border-slate-200 dark:border-slate-700 shadow-2xs"
                title={soundSettings.muted ? 'تشغيل صوت الإنذار' : 'كتم صوت الإنذار'}
              >
                {soundSettings.muted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                    <span>مكتوم</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>صوت مفعّل</span>
                  </>
                )}
              </button>

              {/* View Issues Button */}
              <button
                onClick={() => setCurrentTab('sla')}
                className={`px-3.5 py-1.5 rounded-xl font-bold text-xs shadow-xs hover:shadow transition flex items-center gap-1.5 active:scale-95 ${style.button}`}
              >
                <span>عرض المتأخرات في SLA</span>
                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>

              {/* Dismiss Button */}
              <button
                onClick={() => setBannerDismissed(true)}
                className="w-7 h-7 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800 flex items-center justify-center transition text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
                title="تصغير شريط التنبيه"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Switch User Password Verification Modal */}
      {showSwitchModal && targetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-sm rounded-3xl shadow-2xl p-5 space-y-4 text-xs text-right animate-fadeIn">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">تأكيد كلمة المرور للموظف</h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">لتبديل الحساب إلى: {targetUser.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSwitchModal(false)}
                className="w-7 h-7 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {switchPasswordError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold">
                {switchPasswordError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await verifyPassword(switchPasswordInput, targetUser.password, targetUser.role);
                if (!ok) {
                  setSwitchPasswordError('كلمة المرور غير صحيحة، يرجى المحاولة ثانية.');
                  return;
 }
                onSwitchUser(targetUser);
                setShowSwitchModal(false);
 }}
              className="space-y-3"
            >
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  أدخل كلمة مرور ({targetUser.name}):
                </label>
                <input
                  type="password"
                  autoFocus
                  required
                  value={switchPasswordInput}
                  onChange={(e) => {
                    setSwitchPasswordInput(e.target.value);
                    setSwitchPasswordError('');
 }}
                  placeholder="أدخل كلمة المرور"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition cursor-pointer"
                >
                  تأكيد والتبديل
                </button>
                <button
                  type="button"
                  onClick={() => setShowSwitchModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Sections Directory & Workspaces Hub Modal (نافذة مدمجة مصغرة جداً تناسب الشاشة تماماً بدون شريط علوي) */}
      {showSectionsHub && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3 animate-fadeIn">
          <div className="bg-white dark:bg-[#080e1a] border border-sky-300 dark:border-slate-800 w-full max-w-3xl rounded-2xl shadow-2xl p-2.5 space-y-2 text-right my-auto">
            {/* Modal Simple Header */}
            <div className="flex items-center justify-between pb-1.5 border-b border-sky-200 dark:border-slate-800/90 gap-2">
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-5 rounded-md bg-sky-100 dark:bg-blue-600/20 text-sky-700 dark:text-blue-400 flex items-center justify-center border border-sky-300 dark:border-blue-500/30 shrink-0">
                  <Compass className="w-3 h-3 animate-spin-slow" />
                </div>
                <h3 className="font-extrabold text-[11px] sm:text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span>بطاقات التنقل وخريطة الأقسام (9 أقسام)</span>
                  <span className="text-[8.5px] bg-sky-100 dark:bg-blue-950 text-sky-800 dark:text-blue-300 border border-sky-300 dark:border-blue-800/80 px-1.5 py-0.2 rounded-full font-mono font-bold">
                    مصغر ذكي
                  </span>
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setShowSectionsHub(false)}
                className="w-5 h-5 rounded-md bg-slate-100 hover:bg-sky-100 dark:bg-slate-800/80 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 hover:text-sky-700 dark:text-slate-300 dark:hover:text-white transition cursor-pointer border border-slate-200 dark:border-slate-700/60 text-xs font-bold shrink-0"
                title="إغلاق"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            {/* Navigation Cards Container: Ultra Compact Nano Grid Layout */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {[
                {
                  id: 'my-tasks' as const,
                  title: 'مهامي اليومية',
                  badgeText: 'متابعة شخصية',
                  badgeStyle: 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-[#1a1f42] dark:border-indigo-700/50 dark:text-indigo-300',
                  iconBoxStyle: 'bg-indigo-100 border-indigo-200 text-indigo-600 dark:bg-[#1c234d] dark:border-indigo-700/50 dark:text-indigo-400',
                  icon: CheckSquare,
                  permission: 'page.my_tasks',
                  adminOnly: false,
 },
                {
                  id: 'issues' as const,
                  title: 'بلاغات العملاء المباشرة',
                  badgeText: `${activeTicketsCount} تذكرة`,
                  badgeStyle: 'bg-sky-100 border-sky-300 text-sky-800 dark:bg-[#13284f] dark:border-[#1e40af]/60 dark:text-blue-300',
                  iconBoxStyle: 'bg-sky-100 border-sky-300 text-sky-700 dark:bg-[#132c54] dark:border-[#1d4ed8]/50 dark:text-blue-400',
                  icon: Headset,
                  permission: 'page.issues',
                  adminOnly: false,
 },
                {
                  id: 'issue-mgmt' as const,
                  title: 'الأعطال التشغيلية والخدمات',
                  badgeText: 'متابعة الحالات',
                  badgeStyle: 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-[#112d28] dark:border-emerald-800/50 dark:text-emerald-300',
                  iconBoxStyle: 'bg-emerald-100 border-emerald-200 text-emerald-600 dark:bg-[#112d28] dark:border-emerald-700/50 dark:text-emerald-400',
                  icon: Wrench,
                  permission: 'page.issue_mgmt',
                  adminOnly: false,
 },
                {
                  id: 'analytics' as const,
                  title: 'التحليلات والرسوم',
                  badgeText: 'محدث اليوم',
                  badgeStyle: 'bg-slate-100 border-slate-200 text-slate-700 dark:bg-[#182235] dark:border-slate-700/70 dark:text-slate-300',
                  iconBoxStyle: 'bg-purple-100 border-purple-200 text-purple-600 dark:bg-[#241738] dark:border-purple-800/50 dark:text-purple-400',
                  icon: BarChart3,
                  permission: 'page.analytics',
                  adminOnly: false,
 },
                {
                  id: 'presentations' as const,
                  title: 'العروض التقديمية',
                  badgeText: 'PPTX / PDF',
                  badgeStyle: 'bg-cyan-50 border-cyan-200 text-cyan-700 dark:bg-[#12283a] dark:border-cyan-800/50 dark:text-cyan-300',
                  iconBoxStyle: 'bg-cyan-100 border-cyan-200 text-cyan-600 dark:bg-[#0f2938] dark:border-cyan-700/50 dark:text-cyan-400',
                  icon: Presentation,
                  permission: 'page.presentations',
                  adminOnly: false,
 },
                {
                  id: 'dashboard' as const,
                  title: 'لوحة المؤشرات العامة',
                  badgeText: 'KPI',
                  badgeStyle: 'bg-teal-50 border-teal-200 text-teal-700 dark:bg-[#14292e] dark:border-teal-800/50 dark:text-teal-300',
                  iconBoxStyle: 'bg-emerald-100 border-emerald-200 text-emerald-600 dark:bg-[#112d28] dark:border-emerald-700/50 dark:text-emerald-400',
                  icon: LayoutDashboard,
                  permission: 'page.dashboard',
                  adminOnly: false,
 },
                {
                  id: 'sla' as const,
                  title: 'إدارة اتفاقيات SLA',
                  badgeText: breachedCount > 0 ? `${breachedCount} متأخرة` : '100% التزام',
                  badgeStyle: breachedCount > 0 ? 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-[#3b1515] dark:border-rose-800/60 dark:text-rose-300' : 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-[#2c1d10] dark:border-amber-800/50 dark:text-amber-300',
                  iconBoxStyle: breachedCount > 0 ? 'bg-rose-100 border-rose-200 text-rose-600 dark:bg-[#3b1515] dark:border-rose-700/50 dark:text-rose-400' : 'bg-amber-100 border-amber-200 text-amber-600 dark:bg-[#33200d] dark:border-amber-700/50 dark:text-amber-400',
                  icon: Clock,
                  permission: 'page.sla',
                  adminOnly: false,
 },
                {
                  id: 'customer' as const,
                  title: 'بوابة العميل',
                  badgeText: 'خدمة ذاتية',
                  badgeStyle: 'bg-purple-50 border-purple-200 text-purple-700 dark:bg-[#26153b] dark:border-purple-800/50 dark:text-purple-300',
                  iconBoxStyle: 'bg-pink-100 border-pink-200 text-pink-600 dark:bg-[#2b1338] dark:border-pink-700/50 dark:text-pink-400',
                  icon: Globe,
                  permission: 'page.customer',
                  adminOnly: false,
 },
                {
                  id: 'cab' as const,
                  title: 'اعتماد التغييرات (CAB)',
                  badgeText: 'إدارة مخاطر',
                  badgeStyle: 'bg-sky-100 border-sky-300 text-sky-800 dark:bg-[#12283a] dark:border-cyan-800/50 dark:text-cyan-300',
                  iconBoxStyle: 'bg-sky-100 border-sky-300 text-sky-700 dark:bg-[#0f2938] dark:border-cyan-700/50 dark:text-cyan-400',
                  icon: Layers,
                  permission: 'page.cab_board',
                  adminOnly: false,
 },
                {
                  id: 'crisis' as const,
                  title: 'Crisis Management Center',
                  badgeText: 'إدارة الأزمات',
                  badgeStyle: 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-[#3b1515] dark:border-rose-800/60 dark:text-rose-300',
                  iconBoxStyle: 'bg-rose-100 border-rose-200 text-rose-600 dark:bg-[#3b1515] dark:border-rose-700/50 dark:text-rose-400',
                  icon: ShieldAlert,
                  permission: 'page.crisis_center',
                  adminOnly: false,
 },
                {
                  id: 'epayment-jira' as const,
                  title: 'E-Payment & Acceptance Jira Ticket',
                  badgeText: 'Jira + Excel/OCR',
                  badgeStyle: 'bg-cyan-50 border-cyan-200 text-cyan-700 dark:bg-[#0e2d3b] dark:border-cyan-800/60 dark:text-cyan-300',
                  iconBoxStyle: 'bg-cyan-100 border-cyan-200 text-cyan-600 dark:bg-[#0f2f3d] dark:border-cyan-700/50 dark:text-cyan-400',
                  icon: Ticket,
                  permission: 'page.epayment_jira',
                  adminOnly: false,
                },
                {
                  id: 'google-meet' as const,
                  title: 'اجتماعات Google Meet',
                  badgeText: 'اجتماعات فورية',
                  badgeStyle: 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-[#132e22] dark:border-emerald-800/60 dark:text-emerald-300',
                  iconBoxStyle: 'bg-emerald-100 border-emerald-200 text-emerald-600 dark:bg-[#132e22] dark:border-emerald-700/50 dark:text-emerald-400',
                  icon: Video,
                  permission: 'page.google_meet',
                  adminOnly: false,
                },
                {
                  id: 'handover' as const,
                  title: 'سجل تسليم المهام',
                  badgeText: 'جدول + واتساب',
                  badgeStyle: 'bg-cyan-50 border-cyan-200 text-cyan-700 dark:bg-[#0e2d3b] dark:border-cyan-800/60 dark:text-cyan-300',
                  iconBoxStyle: 'bg-cyan-100 border-cyan-200 text-cyan-600 dark:bg-[#0f2f3d] dark:border-cyan-700/50 dark:text-cyan-400',
                  icon: ClipboardCheck,
                  permission: '',
                  adminOnly: false,
                },
                {
                  id: 'admin' as const,
                  title: 'لوحة الإدارة والضبط',
                  badgeText: 'تحكم كامل',
                  badgeStyle: 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-[#162a22] dark:border-emerald-800/50 dark:text-emerald-300',
                  iconBoxStyle: 'bg-emerald-100 border-emerald-200 text-emerald-600 dark:bg-[#132e22] dark:border-emerald-700/50 dark:text-emerald-400',
                  icon: ShieldCheck,
                  permission: '',
                  adminOnly: true,
 },
              ].map((card) => {
                const isCurrent = currentTab === card.id;
                const IconComponent = card.icon;
                const isRestricted = card.adminOnly
                  ? currentUser.role !== 'Admin'
                  : Boolean(card.permission && !hasPermission(currentUser, card.permission));

                return (
                  <div
                    key={card.id}
                    onClick={() => {
                      if (isRestricted) return;
                      setCurrentTab(card.id);
                      setShowSectionsHub(false);
 }}
                    className={`p-1.5 rounded-lg transition-all duration-150 flex flex-col justify-between select-none relative group ${
                      isRestricted
                        ? 'opacity-50 bg-slate-50 dark:bg-[#080d19] border border-slate-200 dark:border-slate-800/80 cursor-not-allowed'
                        : isCurrent
                        ? 'bg-sky-100 dark:bg-[#0e1b33] border border-sky-500 dark:border-blue-500 shadow-xs ring-1 ring-sky-500/40 dark:ring-blue-500/50 cursor-pointer'
                        : 'bg-sky-100/55 dark:bg-[#0c1322] border border-sky-200 dark:border-slate-800/90 hover:border-sky-400 hover:bg-sky-100/90 dark:hover:border-slate-700 dark:hover:bg-[#0e1628] cursor-pointer'
 }`}
                  >
                    {/* Header Row: Badge on Left, Icon Box on Right */}
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className={`px-1 py-0.2 rounded text-[8px] font-bold border shrink-0 ${card.badgeStyle}`}>
                        {card.badgeText}
                      </span>
                      <div className={`w-4 h-4 rounded-md flex items-center justify-center border shrink-0 ${card.iconBoxStyle}`}>
                        <IconComponent className="w-2.5 h-2.5" />
                      </div>
                    </div>

                    {/* Body: Title */}
                    <div className="mb-1 text-right">
                      <h4 className="text-[10px] font-extrabold text-slate-900 dark:text-white group-hover:text-sky-700 dark:group-hover:text-blue-400 transition-colors truncate">
                        {card.title}
                      </h4>
                    </div>

                    {/* Footer Row: Action Text on Right, Arrow on Left */}
                    <div className="flex items-center justify-between text-[8px] font-bold pt-1 border-t border-sky-200/80 dark:border-slate-800/70">
                      {isRestricted ? (
                        <span className="text-rose-500 dark:text-rose-400 text-[8px] flex items-center gap-1">
                          <Lock className="w-2 h-2" />
                          <span>بدون صلاحية</span>
                        </span>
                      ) : (
                        <>
                          <ArrowLeft className={`w-2 h-2 rtl:rotate-0 transition-transform ${isCurrent ? 'text-sky-700 dark:text-blue-400 -translate-x-0.5' : 'text-slate-400 group-hover:text-sky-700 dark:group-hover:text-white'}`} />
                          <span className={isCurrent ? 'text-sky-700 dark:text-blue-400 font-bold' : 'text-slate-500 dark:text-slate-400 group-hover:text-sky-800 dark:group-hover:text-white'}>
                            {isCurrent ? 'القسم الحالي' : 'انتقال'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
 })}
            </div>

            {/* Modal Footer */}
            <div className="pt-1 border-t border-sky-200 dark:border-slate-800 flex items-center justify-between text-[9px] text-slate-500 dark:text-slate-400">
              <span>انقر على أي قسم للانتقال المباشر.</span>
              <button
                type="button"
                onClick={() => setShowSectionsHub(false)}
                className="px-2.5 py-0.5 bg-sky-100 hover:bg-sky-200 text-sky-800 border border-sky-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-white dark:border-slate-700/60 font-bold rounded-lg transition cursor-pointer text-[10px]"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
