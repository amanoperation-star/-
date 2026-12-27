import React, { useState, useRef, useEffect } from 'react';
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
  RefreshCw,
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
  Ticket
} from 'lucide-react';
import { AppUser, NotificationItem, SoundSettings, GeneralSettings, Issue } from '../types';
import { ActiveUserPresence, SyncConnectionStatus } from '../utils/realtimeSync';
import { hasPermission } from '../utils/permissions';

import { useLanguage } from '../context/LanguageContext';
import { ToolLogoMark } from './ToolLogoMark';
import { verifyPassword } from '../utils/password';

interface HeaderProps {
  currentTab: 'home' | 'my-tasks' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'analytics' | 'issue-mgmt' | 'presentations';
  setCurrentTab: (tab: 'home' | 'my-tasks' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'analytics' | 'issue-mgmt' | 'presentations') => void;
  onGoBack?: () => void;
  canGoBack?: boolean;
  previousTab?: 'home' | 'my-tasks' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'analytics' | 'issue-mgmt' | 'presentations';
  currentUser: AppUser;
  users: AppUser[];
  issues?: Issue[];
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
  onGoBack,
  canGoBack = false,
  previousTab,
  currentUser,
  users,
  issues = [],
  onSwitchUser,
  onLogout,
  breachedCount,
  soundSettings,
  onToggleMute,
  supabaseConnected,
  onToggleSupabaseConnected,
  onSyncSupabaseNow,
  onNavigateToSupabaseSettings,
  onOpenCloudImportModal,
  notifications,
  onClearNotifications,
  onClearSingleNotification,
  onSelectTicket,
  onOpenNewTicketModal,
  theme,
  onToggleTheme,
  appSkin = 'standard',
  onToggleSkin,
  generalSettings,
  realtimeStatus = 'connected',
  onlineUsers = [],
  totalConnections = 1,
  onRefreshRealtime,
  onTriggerDemoToast,
  onOpenMobileSidebar,
  onToggleSidebarCollapse,
  isSidebarCollapsed = false,
  hideSecondaryNav = false,
  onOpenSectionsHubModal,
  latencyMs = 14,
  onSendTeamAlert,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [showSectionsHub, setShowSectionsHub] = useState(false);
  const [selectedDensity, setSelectedDensity] = useState<'compact' | 'micro' | 'standard' | 'horizontal_bar'>(
    () => generalSettings?.navCardDensity || 'compact'
  );

  useEffect(() => {
    if (generalSettings?.navCardDensity) {
      setSelectedDensity(generalSettings.navCardDensity);
 }
 }, [generalSettings?.navCardDensity]);

  const activeTicketsCount = issues?.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed').length ?? 0;

  // Switch User Password Modal state
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [targetUser, setTargetUser] = useState<AppUser | null>(null);
  const [switchPasswordInput, setSwitchPasswordInput] = useState('');
  const [switchPasswordError, setSwitchPasswordError] = useState('');

  const { language, setLanguage, toggleLanguage, t } = useLanguage();
  const [showSkinDropdown, setShowSkinDropdown] = useState(false);
  const [showLangDropdown, setShowLangDropdown] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);

  const skinMenuRef = useRef<HTMLDivElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);

  // Keyboard shortcut: CTRL + K to open search/command
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
 }
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
 }
 };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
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

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
 }
      if (skinMenuRef.current && !skinMenuRef.current.contains(e.target as Node)) {
        setShowSkinDropdown(false);
 }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setShowLangDropdown(false);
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
    const q = searchQuery.toLowerCase();
    return (
      t.id.toLowerCase().includes(q) ||
      t.desc.toLowerCase().includes(q) ||
      t.tag.toLowerCase().includes(q) ||
      (t.client && t.client.toLowerCase().includes(q)) ||
      (t.owner && t.owner.toLowerCase().includes(q))
    );
 }).slice(0, 8);

  return (
    <>
      {/* ==================== NEXT-GEN FLOATING DOCK HEADER ==================== */}
      <header className="w-full max-w-[1700px] mx-auto p-1.5 sm:p-2.5 sticky top-0 z-40 select-none">
        <div className="floating-nav rounded-2xl px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-2 relative overflow-visible w-full max-w-full">

          {/* RIGHT SIDE: BRAND & PRIMARY ACTIONS */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
            {/* Mobile Sidebar Hamburger Trigger */}
            {onOpenMobileSidebar && (
              <button
                type="button"
                onClick={onOpenMobileSidebar}
                className="lg:hidden p-1.5 rounded-lg bg-sky-100 hover:bg-sky-200/80 text-sky-800 border border-sky-300 dark:bg-[#0A4A72]/88 dark:hover:bg-[#0E5A88] dark:text-white dark:border-[#38BDF8]/36 transition cursor-pointer"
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
                className="hidden lg:flex p-1.5 rounded-lg bg-sky-100 hover:bg-sky-200/80 text-sky-800 border border-sky-300 dark:bg-[#0A4A72]/88 dark:hover:bg-[#0E5A88] dark:text-white dark:border-[#38BDF8]/36 transition cursor-pointer"
                title={isSidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
              >
                <i className={`fa-solid fa-angles-right text-xs transition-transform ${isSidebarCollapsed ? 'rotate-180 text-sky-700 dark:text-[#67E8F9]' : 'text-sky-700 dark:text-slate-100'}`}></i>
              </button>
            )}

            {/* TOOL Brand Lockup */}
            <button
              type="button"
              onClick={() => setCurrentTab('home')}
              className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-sky-100/75 hover:bg-sky-100 border border-sky-300/80 hover:border-sky-400 dark:bg-[#094468]/92 dark:hover:bg-[#0C507A] dark:border-[#38BDF8]/40 dark:hover:border-[#67E8F9]/70 transition cursor-pointer shrink-0 active:scale-95"
              title={generalSettings?.appSubtitle || 'Track • Optimize • Operate • Lead'}
            >
              {(generalSettings?.appLogoIcon || 'ToolLogo') === 'ToolLogo' ? (
                <ToolLogoMark className="w-6 h-5 shrink-0" />
              ) : (
                <span className={`w-6 h-6 rounded-lg bg-gradient-to-tr ${getGradientClass()} flex items-center justify-center text-white shrink-0`}>
                  {getLogoIcon()}
                </span>
              )}
              <span className="text-sm font-black tracking-[0.06em] text-slate-900 dark:text-white whitespace-nowrap">
                {generalSettings?.appName || 'TOOL'}
              </span>
            </button>

            {/* Back Button (الرجوع للصفحة السابقة) */}
            {onGoBack && (() => {
              const tabLabels: Record<HeaderProps['currentTab'], { ar: string; en: string }> = {
                home: { ar: 'الرئيسية', en: 'Home' },
 'my-tasks': { ar: 'مهامي اليومية', en: 'My Tasks' },
                issues: { ar: 'بلاغات العملاء', en: 'Client Tickets' },
                dashboard: { ar: 'لوحة المؤشرات', en: 'Dashboard' },
                sla: { ar: 'مراقبة SLA', en: 'SLA' },
                customer: { ar: 'بوابة العملاء', en: 'Customer Portal' },
                cab: { ar: 'مجلس التغيير CAB', en: 'CAB Board' },
                crisis: { ar: 'مركز إدارة الأزمات', en: 'Crisis Center' },
                'epayment-jira': { ar: 'E-Payment & Acceptance Jira Ticket', en: 'E-Payment Jira' },
                analytics: { ar: 'تقارير الأداء', en: 'Analytics' },
 'issue-mgmt': { ar: 'الأعطال التشغيلية', en: 'Service Ops' },
                presentations: { ar: 'العروض التقديمية', en: 'Presentations' },
                admin: { ar: 'الإدارة والتحكم', en: 'Admin' },
 };
              const prevLabel = previousTab
                ? (language === 'en' ? tabLabels[previousTab].en : tabLabels[previousTab].ar)
                : '';
              return (
                <button
                  type="button"
                  onClick={onGoBack}
                  disabled={!canGoBack}
                  className="back-btn btn-gradient-pill pill-cyan-turquoise is-compact"
                  aria-label={language === 'en' ? 'Back' : 'رجوع'}
                  title={
                    canGoBack && prevLabel
                      ? (language === 'en' ? `Back to ${prevLabel}` : `رجوع إلى: ${prevLabel}`)
                      : (language === 'en' ? 'Back to previous page' : 'رجوع للصفحة السابقة')
 }
                >
                  <svg
                    className="btn-arrow"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    style={language === 'en' ? { transform: 'scaleX(-1)' } : undefined}
                  >
                    <path d="M5 12h14" />
                    <path d="m13 6 6 6-6 6" />
                  </svg>
                  <span>{language === 'en' ? 'Back' : 'رجوع'}</span>
                </button>
              );
 })()}

            {/* New Ticket Button */}
            <button
              type="button"
              onClick={onOpenNewTicketModal}
              className="action-btn-glow flex items-center gap-1.5 text-white font-bold text-xs px-3 py-1.5 rounded-xl cursor-pointer active:scale-95 whitespace-nowrap"
            >
              <i className="fa-solid fa-plus text-xs"></i>
              <span>{t('new_ticket')}</span>
            </button>

            {/* Cloud Data Sync Button */}
            <button
              type="button"
              onClick={handleSyncClick}
              className="flex items-center gap-1.5 bg-white hover:bg-sky-100 text-slate-700 hover:text-sky-800 border border-sky-300/80 dark:bg-[#0A4A72]/88 dark:hover:bg-[#0E5A88] dark:text-white dark:border-[#38BDF8]/36 px-2.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 whitespace-nowrap shadow-2xs"
              title={language === 'en' ? 'Fetch and sync cloud data' : 'جلب ومزامنة بيانات السحابة'}
            >
              <i className={`fa-solid fa-arrows-rotate text-sky-600 dark:text-[#67E8F9] text-xs ${isSyncing ? 'fa-spin' : ''}`}></i>
              <span className="hidden sm:inline">{language === 'en' ? 'Sync Data' : 'جلب البيانات'}</span>
            </button>

            {/* Top Navigation Tabs */}
            {(hasPermission(currentUser, 'page.home') ||
              hasPermission(currentUser, 'page.my_tasks') ||
              hasPermission(currentUser, 'page.issues') ||
              hasPermission(currentUser, 'page.analytics') ||
              hasPermission(currentUser, 'page.issue_mgmt') ||
              hasPermission(currentUser, 'page.crisis_center') ||
              hasPermission(currentUser, 'page.epayment_jira') ||
              hasPermission(currentUser, 'page.presentations')) && (
              <div className="flex flex-wrap items-center gap-0.5 bg-sky-100/80 border border-sky-300/80 dark:bg-[#053554]/92 dark:border-[#38BDF8]/35 p-0.5 rounded-xl max-w-full">
                {hasPermission(currentUser, 'page.home') && (
                  <button
                    type="button"
                    onClick={() => setCurrentTab('home')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      currentTab === 'home'
                        ? 'bg-gradient-to-r from-sky-500 to-sky-600 dark:from-[#00B4C7] dark:to-[#0866FF] text-white shadow-xs'
                        : 'text-slate-700 hover:text-sky-800 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-[#002B43]'
 }`}
                    title={language === 'en' ? 'Home & Welcome Screen' : 'الصفحة الرئيسية وشاشة الترحيب'}
                  >
                    <i className={`fa-solid fa-house text-[11px] ${currentTab === 'home' ? 'text-white' : 'text-sky-600 dark:text-[#00B4C7]'}`}></i>
                    <span className="hidden sm:inline">{t('nav_home')}</span>
                  </button>
                )}

                {hasPermission(currentUser, 'page.issues') && (
                  <button
                    type="button"
                    onClick={() => setCurrentTab('issues')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      currentTab === 'issues'
                        ? 'bg-sky-600 dark:bg-blue-600 text-white shadow-xs'
                        : 'text-slate-700 hover:text-sky-800 hover:bg-white dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/80'
 }`}
                    title={language === 'en' ? 'Go to Direct Client Tickets' : 'الانتقال إلى بلاغات العملاء المباشرة'}
                  >
                    <i className={`fa-solid fa-headset text-[11px] ${currentTab === 'issues' ? 'text-white' : 'text-sky-600 dark:text-sky-400'}`}></i>
                    <span className="hidden sm:inline">{language === 'en' ? 'Client Tickets' : 'بلاغات العملاء'}</span>
                  </button>
                )}

                {hasPermission(currentUser, 'page.analytics') && (
                  <button
                    type="button"
                    onClick={() => setCurrentTab('analytics')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer relative active:scale-95 whitespace-nowrap shrink-0 ${
                      currentTab === 'analytics'
                        ? 'bg-sky-600 dark:bg-gradient-to-r dark:from-sky-500 dark:to-indigo-600 text-white shadow-xs border border-sky-500/60 dark:border-sky-400/40'
                        : 'text-slate-700 hover:text-sky-800 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/80'
 }`}
                    title={language === 'en' ? 'Executive analytics and issue trends' : 'لوحة تحكم تحليلية للمشاكل المسجلة باستخدام مكتبة Recharts'}
                  >
                    <i className={`fa-solid fa-chart-pie text-[11px] ${currentTab === 'analytics' ? 'text-white' : 'text-sky-600 dark:text-cyan-400'}`}></i>
                    <span className="font-bold">{language === 'en' ? 'Analytics' : 'تقارير الأداء'}</span>
                    {currentTab === 'analytics' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white dark:bg-cyan-300"></span>
                    )}
                  </button>
                )}

                {hasPermission(currentUser, 'page.issue_mgmt') && (
                  <button
                    type="button"
                    onClick={() => setCurrentTab('issue-mgmt')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer relative active:scale-95 whitespace-nowrap shrink-0 ${
                      currentTab === 'issue-mgmt'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 hover:text-emerald-700 hover:bg-emerald-50/80 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/80'
 }`}
                    title={language === 'en' ? 'Operational & Service Issues (Excel)' : 'الأعطال التشغيلية والخدمات واستيراد إكسل'}
                  >
                    <i className={`fa-solid fa-screwdriver-wrench text-[11px] ${currentTab === 'issue-mgmt' ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}></i>
                    <span className="font-bold">{language === 'en' ? 'Service Ops' : 'الأعطال التشغيلية'}</span>
                  </button>
                )}

                {hasPermission(currentUser, 'page.presentations') && (
                  <button
                    type="button"
                    onClick={() => setCurrentTab('presentations')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer relative active:scale-95 whitespace-nowrap ${
                      currentTab === 'presentations'
                        ? 'bg-sky-600 text-white dark:bg-[#00AEC7] dark:text-slate-950 shadow-xs'
                        : 'text-slate-700 hover:text-sky-800 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/80'
 }`}
                    title={language === 'en' ? 'Presentation Center (PPTX / PDF)' : 'مركز العروض التقديمية (PPTX / PDF)'}
                  >
                    <Presentation className={`w-3.5 h-3.5 ${currentTab === 'presentations' ? 'text-white dark:text-slate-950' : 'text-sky-600 dark:text-[#00AEC7]'}`} />
                    <span className="font-bold">{language === 'en' ? 'Presentations' : 'العروض التقديمية'}</span>
                  </button>
                )}

                {hasPermission(currentUser, 'page.my_tasks') && (
                  <button
                    type="button"
                    onClick={() => setCurrentTab('my-tasks')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer relative active:scale-95 whitespace-nowrap shrink-0 ${
                      currentTab === 'my-tasks'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-700 hover:text-indigo-700 hover:bg-indigo-50/80 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/80'
 }`}
                    title={language === 'en' ? 'My personal daily tasks & follow-ups' : 'مهامي اليومية الشخصية ومتابعة المتبقي والمتعطل'}
                  >
                    <CheckSquare className={`w-3.5 h-3.5 ${currentTab === 'my-tasks' ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                    <span className="font-bold">{language === 'en' ? 'My Tasks' : 'مهامي اليومية'}</span>
                  </button>
                )}

                {hasPermission(currentUser, 'page.crisis_center') && (
                  <button
                    type="button"
                    onClick={() => setCurrentTab('crisis')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer relative active:scale-95 whitespace-nowrap ${
                      currentTab === 'crisis'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-700 hover:text-rose-700 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/80'
 }`}
                    title="Crisis Management Center"
                  >
                    <ShieldAlert className={`w-3.5 h-3.5 ${currentTab === 'crisis' ? 'text-white' : 'text-rose-600 dark:text-rose-400'}`} />
                    <span className="font-bold">Crisis Center</span>
                  </button>
                )}

                {hasPermission(currentUser, 'page.epayment_jira') && (
                  <button
                    type="button"
                    onClick={() => setCurrentTab('epayment-jira')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer relative active:scale-95 whitespace-nowrap ${
                      currentTab === 'epayment-jira'
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'text-slate-700 hover:text-cyan-700 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/80'
                    }`}
                    title="E-Payment & Acceptance Jira Ticket"
                  >
                    <Ticket className={`w-3.5 h-3.5 ${currentTab === 'epayment-jira' ? 'text-white' : 'text-cyan-600 dark:text-cyan-400'}`} />
                    <span className="font-bold">E-Payment Jira</span>
                  </button>
                )}
              </div>
            )}



            {/* SLA Alert Badge if breached */}
            {breachedCount > 0 && (
              <button
                type="button"
                onClick={() => setCurrentTab('sla')}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 dark:text-rose-400 dark:bg-rose-500/10 dark:border-rose-500/20 dark:hover:bg-rose-500/20 transition cursor-pointer whitespace-nowrap"
                title="تذاكر متأخرة عن موعد الـ SLA"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 dark:bg-rose-400"></span>
                <span>{breachedCount} متأخرة</span>
              </button>
            )}
          </div>

          {/* CENTER: SMART COMMAND / SEARCH BAR */}
          <div className="flex-1 min-w-[160px] max-w-xl mx-0.5">
            <div
              onClick={() => setIsSearchOpen(true)}
              className="command-search rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-slate-500 dark:text-slate-300 text-xs cursor-pointer w-full whitespace-nowrap"
            >
              <div className="flex items-center gap-2 min-w-0 overflow-hidden">
                <i className="fa-solid fa-magnifying-glass text-sky-600 dark:text-[#00B4C7] text-xs shrink-0"></i>
                <span className="truncate text-slate-600 dark:text-slate-200 text-xs">{t('search_placeholder')}</span>
              </div>
              <kbd className="bg-white border border-sky-300 text-sky-700 dark:bg-[#00243A] dark:border-[#00B4C7]/30 dark:text-cyan-200 px-1.5 py-0.5 rounded text-[9px] font-mono shrink-0">CTRL + K</kbd>
            </div>
          </div>

          {/* LEFT SIDE: CONTROLS & USER PROFILE */}
          <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0 max-w-full ms-auto">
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
                  <span className="inline text-[11px] font-bold">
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

            {/* Theme & Mode Selector Group */}
            <div className={`relative ${showSkinDropdown ? 'z-50' : 'z-20'}`} ref={skinMenuRef}>
              <div className="bg-white border border-sky-300/80 dark:bg-slate-900/80 dark:border-slate-800 rounded-xl p-0.5 flex items-center gap-0.5 shadow-2xs">
                {/* Theme Dropdown */}
                <button
                  type="button"
                  onClick={() => setShowSkinDropdown(!showSkinDropdown)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-sky-800 hover:bg-sky-100/80 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
                >
                  <i className="fa-solid fa-gem text-sky-600 dark:text-cyan-400 text-[11px]"></i>
                  <span className="hidden sm:inline">
                    {appSkin === 'amethyst' && 'الياقوت'}
                    {appSkin === 'standard' && 'الكلاسيكي'}
                    {appSkin === 'cyberpunk' && 'السايبربانك'}
                    {appSkin === 'ocean' && 'المحيط'}
                  </span>
                  <i className={`fa-solid fa-chevron-down text-[8px] text-slate-400 dark:text-slate-500 transition-transform ${showSkinDropdown ? 'rotate-180 text-sky-600 dark:text-cyan-400' : ''}`}></i>
                </button>

                <div className="h-3.5 w-[1px] bg-sky-200 dark:bg-slate-800"></div>

                {/* Day Mode Toggle */}
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    theme === 'dark' ? 'text-amber-400 hover:bg-amber-400/10' : 'text-sky-700 hover:bg-sky-100'
 }`}
                  title={theme === 'dark' ? 'التحويل إلى الوضع النهاري' : 'التحويل إلى الوضع الليلي'}
                >
                  <i className={`fa-solid ${theme === 'dark' ? 'fa-sun text-[11px]' : 'fa-moon text-[11px]'}`}></i>
                  <span className="hidden md:inline">{theme === 'dark' ? 'النهاري' : 'الليلي'}</span>
                </button>
              </div>

              {/* Skin Dropdown Popover */}
              {showSkinDropdown && (
                <div className="absolute left-0 top-full mt-2 w-48 bg-white dark:bg-slate-900/98 border border-sky-300 dark:border-slate-800 rounded-xl shadow-2xl p-1.5 z-50 text-xs space-y-1 backdrop-blur-xl">
                  <div className="px-3 py-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">اختر مظهر المنظومة:</div>
                  {[
                    { id: 'amethyst', label: 'الياقوت النيون', color: 'text-sky-700 dark:text-cyan-400' },
                    { id: 'standard', label: 'الكلاسيكي', color: 'text-slate-700 dark:text-slate-200' },
                    { id: 'cyberpunk', label: 'السايبربانك', color: 'text-rose-600 dark:text-pink-400' },
                    { id: 'ocean', label: 'المحيط الهادئ', color: 'text-sky-700 dark:text-sky-400' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onToggleSkin && onToggleSkin(s.id as any);
                        setShowSkinDropdown(false);
 }}
                      className={`w-full text-right px-3 py-1.5 rounded-lg font-bold flex items-center justify-between transition cursor-pointer ${
                        appSkin === s.id
                          ? 'bg-sky-100 text-sky-800 border border-sky-300 dark:bg-indigo-500/20 dark:text-cyan-300 dark:border-indigo-500/40'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
 }`}
                    >
                      <span className={s.color}>{s.label}</span>
                      {appSkin === s.id && <span className="w-1.5 h-1.5 rounded-full bg-sky-600 dark:bg-cyan-400"></span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Notifications Badge */}
            <div className={`relative ${showNotifications ? 'z-50' : 'z-20'}`} ref={notifMenuRef}>
              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                className={`h-8 rounded-xl bg-white border border-sky-300/80 text-slate-700 hover:text-sky-800 hover:bg-sky-100/80 dark:bg-slate-900/80 dark:border-slate-800 dark:text-slate-300 dark:hover:text-white flex items-center justify-center transition relative cursor-pointer active:scale-95 shadow-2xs ${
                  notifications.length > 0 ? 'px-2.5 gap-1.5' : 'w-8'
 }`}
                title="الإشعارات والتنبيهات المباشرة"
              >
                <i className={`fa-regular fa-bell text-xs ${notifications.length > 0 ? 'text-sky-600 dark:text-cyan-300' : ''}`}></i>
                {notifications.length > 0 ? (
                  <span className="bg-gradient-to-r from-sky-500 to-sky-600 dark:from-cyan-500 dark:to-indigo-600 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full shadow-xs">
                    {notifications.length > 99 ? '99+' : notifications.length}
                  </span>
                ) : (
                  <span className="absolute top-2 left-2 w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-600"></span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute left-0 top-full mt-2 w-80 sm:w-84 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900/98 border border-sky-300 dark:border-slate-800 rounded-2xl shadow-2xl p-3 z-50 text-xs space-y-2 backdrop-blur-xl">
                  <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-2">
                    <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <i className="fa-regular fa-bell text-sky-600 dark:text-indigo-400"></i>
                      <span>التنبيهات المباشرة ({notifications.length})</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {onTriggerDemoToast && (
                        <button
                          type="button"
                          onClick={onTriggerDemoToast}
                          className="text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-transparent hover:bg-emerald-100 dark:hover:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/40 px-2 py-0.5 rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                          title="تجربة ظهور التنبيه السحابي الفوري"
                        >
                          <i className="fa-solid fa-signal text-emerald-600 dark:text-emerald-400"></i>
                          <span>تجربة التنبيه</span>
                        </button>
                      )}
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearNotifications}
                          className="text-rose-600 dark:text-rose-400 hover:underline text-[10px] font-bold cursor-pointer"
                        >
                          مسح الكل
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto space-y-2 pr-0.5 custom-scrollbar">
                    {notifications.length === 0 ? (
                      <div className="py-8 px-3 text-center space-y-2.5">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-100 dark:bg-slate-800/60 border border-sky-200 dark:border-transparent flex items-center justify-center text-sky-600 dark:text-slate-400 shadow-inner">
                          <i className="fa-regular fa-bell-slash text-lg"></i>
                        </div>
                        <div className="space-y-1">
                          <p className="font-bold text-slate-800 dark:text-slate-200 text-xs">لا توجد إشعارات حالياً</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-[240px] mx-auto">
                            ستظهر هنا التنبيهات الفورية تلقائياً لأي نشاط أو تعديل تجريه في المنظومة وبلاغات التيم المباشرة.
                          </p>
                        </div>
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
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-transparent px-1.5 py-0.5 rounded">{n.time}</span>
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
                                    <i className="fa-solid fa-xmark text-xs"></i>
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                              {n.desc}
                            </p>

                            {/* Ticket Quick Link Badge */}
                            {ticketMatch && (
                              <div className="pt-1.5 mt-1 border-t border-sky-200 dark:border-slate-700/60 flex items-center justify-between text-[10px]">
                                <span className="font-mono font-bold bg-sky-100 dark:bg-indigo-950/80 text-sky-800 dark:text-indigo-300 px-1.5 py-0.5 rounded border border-sky-300 dark:border-indigo-800">
                                  {ticketMatch}
                                </span>
                                <span className="text-sky-700 dark:text-indigo-400 font-bold group-hover:underline flex items-center gap-1">
                                  <span>انقر لفتح التذكرة مباشرة</span>
                                  <i className="fa-solid fa-arrow-left text-[10px]"></i>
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

            {/* Profile Card */}
            <div className={`relative ${showUserDropdown ? 'z-50' : 'z-20'}`} ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setShowUserDropdown(!showUserDropdown)}
                className="flex items-center gap-1.5 bg-sky-100/75 hover:bg-sky-100 border border-sky-300/80 hover:border-sky-400 dark:bg-[#0A4A72]/88 dark:border-[#38BDF8]/36 dark:hover:border-[#67E8F9]/68 p-1 px-1.5 rounded-xl cursor-pointer transition select-none text-right active:scale-95"
                title={language === 'en' ? 'Switch user or log out' : 'تبديل المستخدم أو تسجيل الخروج'}
              >
                <UserAvatar
                  avatar={currentUser.avatar}
                  name={currentUser.name}
                  fallbackText="أ"
                  className="w-6 h-6 rounded-lg bg-gradient-to-tr from-sky-500 to-sky-600 dark:from-[#00B4C7] dark:via-[#0866FF] dark:to-[#8B24FF] text-white font-extrabold text-[11px] flex items-center justify-center shrink-0"
                />
                <div className="hidden sm:flex flex-col text-right pl-0.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate max-w-[85px]">{currentUser.name || 'أحمد العتيبي'}</span>
                  <span className="text-[8px] text-sky-700 dark:text-[#38DFF2] font-bold leading-tight uppercase">{currentUser.role || 'Admin'}</span>
                </div>
                <i className={`fa-solid fa-chevron-down text-[8px] text-slate-400 px-0.5 transition-transform duration-150 ${showUserDropdown ? 'rotate-180 text-sky-600 dark:text-[#00B4C7]' : ''}`}></i>
              </button>

              {showUserDropdown && (
                <div className="absolute left-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900/98 border border-sky-300 dark:border-slate-800 rounded-2xl shadow-2xl p-2 z-50 text-xs space-y-1 backdrop-blur-xl">
                  <div className="px-3 py-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span>{language === 'en' ? 'Switch User Account:' : 'تبديل حساب المستخدم:'}</span>
                    <i className="fa-solid fa-lock text-slate-400 text-xs"></i>
                  </div>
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
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن رقم التذكرة (INC-...)، اسم العميل، المشكلة..."
                className="w-full bg-transparent text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>
            </div>

            <div className="p-3 max-h-96 overflow-y-auto space-y-2">
              {searchQuery.trim() === '' ? (
                <div className="p-4 text-center text-slate-500 dark:text-slate-400 text-xs">
                  اكتب للبحث السريع في التذاكر والعملاء، أو اضغط <kbd className="bg-sky-100 border border-sky-300 text-sky-800 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 px-1.5 py-0.5 rounded text-[10px]">ESC</kbd> للإغلاق
                </div>
              ) : filteredSearchTickets.length === 0 ? (
                <div className="p-4 text-center text-slate-500 dark:text-slate-400 text-xs">
                  لم يتم العثور على أي نتائج مطابقة لـ "{searchQuery}"
                </div>
              ) : (
                filteredSearchTickets.map((ticket) => (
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
                ))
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
