import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Radio, Check, X, ExternalLink, Trash2, Globe, ArrowRight } from 'lucide-react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { WelcomeHeroBanner } from './components/WelcomeHeroBanner';
import { HomeView } from './components/HomeView';
import { DashboardView } from './components/DashboardView';
import { IssuesView } from './components/IssuesView';
import { AdminView } from './components/AdminView';
import { IssueModal } from './components/IssueModal';
import { DetailsModal } from './components/DetailsModal';
import { ResolveModal } from './components/ResolveModal';
import { CustomerModal } from './components/CustomerModal';
import { MergeTicketsModal } from './components/MergeTicketsModal';
import { SlaManagementView } from './components/SlaManagementView';
import { ImportedSlaRowDraft, SlaSheetImportOptions } from './components/SlaSheetImportModal';
import { CustomerPortalView } from './components/CustomerPortalView';
import { AgentScratchpad } from './components/AgentScratchpad';
import { CabBusinessActivityView } from './components/CabBusinessActivityView';
import { CrisisManagementView } from './components/CrisisManagementView';
import { EpaymentJiraView } from './components/EpaymentJiraView';
import { MyDailyTasksView, getLocalDateKey, parseLocalDateTime, toLocalDateTimeInput, formatReminderDateTime } from './components/MyDailyTasksView';
import { TaskReminderAlarmModal } from './components/TaskReminderAlarmModal';
import { ToastHost } from './components/ToastHost';
import { showToast } from './utils/toast';
import {
  installAuthFetchInterceptor,
  getSessionToken,
  clearSessionToken,
  authFetch,
  isRateLimitPaused,
  recordRateLimitHit,
} from './utils/authSession';
import { getDefaultPasswordForRole, hashPassword, isHashedPassword } from './utils/password';
import { AdminAnalyticsDashboard } from './components/AdminAnalyticsDashboard';
import { CloudSyncImportModal } from './components/CloudSyncImportModal';
import { ProductionResetModal, ResetOptions } from './components/ProductionResetModal';
import { 
  Issue, 
  AppUser, 
  CategoryRule, 
  SoundSettings, 
  SupabaseConfig, 
  AuditLog, 
  NotificationItem, 
  IssueStatus,
  Priority,
  GeneralSettings,
  SystemBackupData,
  ExternalVendor,
  SlaSettings,
  CabBusinessActivity,
  CrisisIncident,
  EpaymentJiraTicket,
  GoogleMeetRoomRecord,
  PersonalTask
} from './types';
import { GoogleMeetView, GoogleMeetLaunchPreset } from './components/GoogleMeetView';
import { TaskHandoverView } from './components/TaskHandoverView';
import { HandoverArrivalModal } from './components/HandoverArrivalModal';
import { realtimeSync, ActiveUserPresence, SyncConnectionStatus } from './utils/realtimeSync';
import { realtimeHub } from './utils/realtimeHub';
import { playNotificationChime } from './utils/audioChime';
import { 
  INITIAL_USERS, 
  INITIAL_CATEGORIES, 
  INITIAL_TAGS, 
  INITIAL_CANNED_RESPONSES, 
  INITIAL_SOUND_SETTINGS,
  INITIAL_AUDIT_LOGS,
  INITIAL_GENERAL_SETTINGS,
  INITIAL_CAB_ACTIVITIES
} from './utils/mockData';
import { isTicketSlaBreached, calculateDueDate, DEFAULT_SLA_SETTINGS } from './utils/sla';
import {
  supabase,
  testSupabaseConnection,
  DEFAULT_SUPABASE_PROJECT_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  isSupabaseNetworkError,
  isSupabaseUrlReachable,
  markSupabaseUrlUnreachable,
  resetSupabaseReachability,
} from './utils/supabaseClient';
import { hasPermission } from './utils/permissions';
import { LoginScreen, PublicAdminContact } from './components/LoginScreen';
import { BadgeStyleProvider } from './components/Badges';
import { collisionManager } from './utils/collisionDetector';
import { useLanguage } from './context/LanguageContext';
import { ManagedIssue } from './types/issueMgmt';
import { INITIAL_MANAGED_ISSUES } from './utils/issueMgmtSeed';
import { IssueManagementView } from './components/IssueMgmt/IssueManagementView';
import { KnowledgeCenterView } from './components/KnowledgeCenter/KnowledgeCenterView';
import { SavedPresentationRecord } from './types/presentation';
import { PresentationCenterView } from './components/Presentation/PresentationCenterView';
import { INITIAL_CRISIS_INCIDENTS } from './utils/crisisSeed';
import { ImportedTicketDraft } from './components/IssuesSheetImportModal';
import toolBgImage from './assets/tool-bg.jpg';
import { recordCloudSyncEvent, isMissingTableError } from './utils/cloudSyncLog';
import { CloudAutoSyncState } from './components/CloudAutoSyncBar';

const STORAGE_KEY = 'ENTERPRISE_ISSUE_TRACKER_PRO_V9';

const LEGACY_APP_NAMES = new Set([
  'منظومة تتبع وإدارة المشاكل',
  'منظومة متابعة وتتبع المشاكل والطلبات المؤسسية',
  'منظومة إدارة البلاغات',
  'TOOL',
]);

const normalizeLegacyBranding = (raw: GeneralSettings): GeneralSettings => {
  const next = { ...INITIAL_GENERAL_SETTINGS, ...raw };
  if (!raw.appName || LEGACY_APP_NAMES.has(raw.appName.trim())) {
    next.appName = 'AMAN TOOL';
  }
  if (!raw.appLogoIcon || raw.appLogoIcon === 'Headset') {
    next.appLogoIcon = 'ToolLogo';
  }
  if (!raw.appBadge || raw.appBadge === 'Enterprise Pro' || raw.appBadge === 'T.O.O.L') {
    next.appBadge = 'AMAN TOOL';
  }
  if (!raw.appSubtitle || raw.appSubtitle.includes('SLA Watcher') || raw.appSubtitle.includes('Track • Optimize')) {
    next.appSubtitle = 'عمليات أكثر ذكاءً.. وتأثير أكبر';
  }
  if (!raw.companyName || raw.companyName === 'منظومة الدعم والعمليات الذكية' || raw.companyName === 'TOOL') {
    next.companyName = 'أمان | AMAN TOOL';
  }
  if (
    !raw.customFooterNote ||
    raw.customFooterNote === 'نظام إدارة البلاغات والتذاكر المؤسسي الموحد' ||
    raw.customFooterNote === 'TOOL — Smarter Operations. Greater Impact.'
  ) {
    next.customFooterNote = 'AMAN TOOL — عمليات أكثر ذكاءً.. وتأثير أكبر';
  }
  if (
    !raw.welcomeBannerBadge ||
    raw.welcomeBannerBadge === 'لوحة التحكم الاحترافية الممتازة' ||
    raw.welcomeBannerBadge === 'TOOL • T.O.O.L'
  ) {
    next.welcomeBannerBadge = 'AMAN TOOL';
  }
  if (
    !raw.welcomeBannerDesc ||
    raw.welcomeBannerDesc.includes('مستر أشرف السقا') ||
    raw.welcomeBannerDesc.includes('منظومة TOOL الموحدة')
  ) {
    next.welcomeBannerDesc = INITIAL_GENERAL_SETTINGS.welcomeBannerDesc;
  }
  return next;
};

export default function App() {
  const { language, direction, setLanguage } = useLanguage();
  useEffect(() => {
    installAuthFetchInterceptor();
  }, []);
  const [adminContacts, setAdminContacts] = useState<PublicAdminContact[]>([]);
  const [publicCreatedTickets, setPublicCreatedTickets] = useState<Issue[]>([]);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      // Clear any legacy localStorage to ensure any fresh link opens on login screen
      localStorage.removeItem(STORAGE_KEY + '_IS_AUTHENTICATED');
      const sessionAuth = sessionStorage.getItem(STORAGE_KEY + '_IS_AUTHENTICATED');
      if (sessionAuth === 'true' && Boolean(getSessionToken())) return true;
      if (sessionAuth === 'true') {
        sessionStorage.removeItem(STORAGE_KEY + '_IS_AUTHENTICATED');
      }
    } catch {}
    // Default to false: Any team member opening the link must log in with username and password!
    return false;
  });

  // Core states (issues are only hydrated from localStorage when a valid session token exists)
  const [issues, setIssues] = useState<Issue[]>(() => {
    try {
      const legacyKeys = [
        'ENTERPRISE_ISSUE_TRACKER_PRO_V8_ISSUES',
        'ENTERPRISE_ISSUE_TRACKER_PRO_V7_ISSUES',
        'ENTERPRISE_HELPDESK_ISSUES',
      ];
      legacyKeys.forEach((k) => {
        try { localStorage.removeItem(k); } catch {}
      });

      const hasValidSession =
        sessionStorage.getItem(STORAGE_KEY + '_IS_AUTHENTICATED') === 'true' && Boolean(getSessionToken());
      if (!hasValidSession) return [];

      let deletedSet = new Set<string>();
      try {
        const deletedSaved = localStorage.getItem(STORAGE_KEY + '_DELETED_ISSUE_IDS');
        if (deletedSaved) {
          const parsedDel = JSON.parse(deletedSaved);
          if (Array.isArray(parsedDel)) deletedSet = new Set(parsedDel);
        }
      } catch {}

      const saved = localStorage.getItem(STORAGE_KEY + '_ISSUES');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((i: any) => !deletedSet.has(i.id));
          return valid;
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  const [users, setUsers] = useState<AppUser[]>(() => {
    try {
      const hasValidSession =
        sessionStorage.getItem(STORAGE_KEY + '_IS_AUTHENTICATED') === 'true' && Boolean(getSessionToken());
      if (hasValidSession) {
        const saved = localStorage.getItem(STORAGE_KEY + '_USERS');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      }
    } catch {}
    return INITIAL_USERS;
  });

  const [currentUser, setCurrentUser] = useState<AppUser>(() => {
    try {
      const savedUserId =
        sessionStorage.getItem(STORAGE_KEY + '_CURRENT_USER_ID') ||
        localStorage.getItem(STORAGE_KEY + '_CURRENT_USER_ID');
      if (savedUserId) {
        const savedUsers = localStorage.getItem(STORAGE_KEY + '_USERS');
        const parsedUsers = savedUsers ? JSON.parse(savedUsers) : null;
        const list: AppUser[] = Array.isArray(parsedUsers) && parsedUsers.length > 0 ? parsedUsers : INITIAL_USERS;
        const found = list.find((u) => u && u.id === savedUserId);
        if (found) return found;
      }
    } catch {}
    return INITIAL_USERS[0];
  });

  const [categories, setCategories] = useState<CategoryRule[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_CATEGORIES');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_CATEGORIES;
  });

  const [tags, setTags] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_TAGS');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_TAGS;
  });

  const [cannedResponses, setCannedResponses] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_CANNED');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_CANNED_RESPONSES;
  });

  const [soundSettings, setSoundSettings] = useState<SoundSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_SOUND');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return { ...INITIAL_SOUND_SETTINGS, ...parsed };
      }
    } catch {}
    return INITIAL_SOUND_SETTINGS;
  });

  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_SUPABASE');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && parsed.url && parsed.url.includes('supabase.co')) {
          return { ...parsed, connected: true };
        }
      }
    } catch {}
    return {
      url: DEFAULT_SUPABASE_PROJECT_URL,
      key: DEFAULT_SUPABASE_PUBLISHABLE_KEY,
      connected: true,
      lastSync: 'الآن',
    };
  });

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_AUDIT');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_AUDIT_LOGS;
  });

  const [generalSettings, setGeneralSettings] = useState<GeneralSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_GENERAL');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return normalizeLegacyBranding(parsed);
      }
    } catch {}
    return INITIAL_GENERAL_SETTINGS;
  });

  const [externalVendors, setExternalVendors] = useState<ExternalVendor[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_EXTERNAL_VENDORS');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [slaSettings, setSlaSettings] = useState<SlaSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_SLA_SETTINGS');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return { ...DEFAULT_SLA_SETTINGS, ...parsed };
      }
    } catch {}
    return DEFAULT_SLA_SETTINGS;
  });

  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_NOTIFICATIONS');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', JSON.stringify(notifications));
    } catch {}
  }, [notifications]);

  // Cross-tab localStorage listener to sync notifications immediately when cleared in another tab/window
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY + '_NOTIFICATIONS') {
        try {
          const updated = e.newValue ? JSON.parse(e.newValue) : [];
          setNotifications(Array.isArray(updated) ? updated : []);
        } catch {
          setNotifications([]);
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const handleClearAllNotifications = (broadcast = true) => {
    setNotifications([]);
    try {
      localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', '[]');
    } catch {}
    if (broadcast) {
      realtimeHub.broadcast('notifications:clear_all', {}, currentUser.name);
      realtimeSync.broadcastClearNotifications(currentUser.name);
    }
  };

  const handleClearSingleNotification = (id: string, broadcast = true) => {
    setNotifications((prev) => {
      const updated = prev.filter((n) => n.id !== id);
      try {
        localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', JSON.stringify(updated));
      } catch {}
      return updated;
    });
    if (broadcast) {
      realtimeHub.broadcast('notification:clear_single', { id }, currentUser.name);
      realtimeSync.broadcastClearSingleNotification(id, currentUser.name);
    }
  };

  const lastToastDedupRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });

  const showActionToast = (
    id: string,
    title: string,
    desc: string,
    ticketId?: string,
    type: 'danger' | 'warning' | 'info' | 'success' = 'info',
    actor?: string,
    location?: string
  ) => {
    const now = Date.now();
    const dedupKey = `${title}::${ticketId || ''}`;
    if (lastToastDedupRef.current.key === dedupKey && now - lastToastDedupRef.current.ts < 2000) {
      return;
    }
    lastToastDedupRef.current = { key: dedupKey, ts: now };

    const resolvedActor = actor || currentUserRef.current.name;
    const resolvedLocation = location || currentUserRef.current.department || 'الفرع المتصل';

    triggerArrivalPulse();
    setLiveToast({
      id: `toast-${id}`,
      title,
      desc,
      ticketId: ticketId || undefined,
      author: resolvedActor,
      location: resolvedLocation,
    });
    setRecentLivePackets((prev) => {
      const pktId = `pkt-${id}`;
      if (prev.some((p) => p.id === pktId)) return prev;
      return [
        {
          id: pktId,
          type: ticketId ? 'ticket:action' : type,
          title,
          desc,
          actor: resolvedActor,
          timestamp: now,
        },
        ...prev.slice(0, 24),
      ];
    });
  };

  // Comprehensive Notification Helper - Bound to all live system and team actions
  const addNotification = (
    title: string,
    desc: string,
    ticketId?: string,
    type: 'danger' | 'warning' | 'info' | 'success' = 'info',
    broadcast = true,
    showToast = true,
    actorName?: string,
    locationName?: string
  ) => {
    const now = Date.now();
    const timeStr = new Date(now).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    const notifId = `notif-${now}-${Math.random().toString(36).substring(2, 6)}`;
    const actor = actorName || currentUserRef.current.name;
    const location = locationName || currentUserRef.current.department || 'الفرع المتصل';
    const newNotif: NotificationItem = {
      id: notifId,
      title,
      desc,
      time: timeStr || 'الآن',
      type,
      ticketId,
    };
    setNotifications((prev) => {
      const next = [newNotif, ...prev.filter((n) => n.id !== newNotif.id).slice(0, 49)];
      try {
        localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', JSON.stringify(next));
      } catch {}
      return next;
    });

    if (showToast) {
      showActionToast(notifId, title, desc, ticketId, type, actor, location);
    }

    if (broadcast) {
      realtimeSync.broadcastAddNotification(
        { ...newNotif, author: actor, location, timestamp: now },
        actor
      );
    }
  };

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('ENTERPRISE_THEME');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [appSkin, setAppSkin] = useState<'standard' | 'amethyst' | 'cyberpunk' | 'ocean'>(() => {
    try {
      const saved = localStorage.getItem('ENTERPRISE_SKIN');
      return (saved === 'standard' || saved === 'cyberpunk' || saved === 'amethyst') ? saved : 'ocean';
    } catch {
      return 'ocean';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('ENTERPRISE_SKIN', appSkin);
    } catch {}
  }, [appSkin]);

  // Tab & Navigation: Default to 'home' (الصفحة الرئيسية) with the welcome banner!
  type AppTabId = 'home' | 'my-tasks' | 'handover' | 'dashboard' | 'issues' | 'sla' | 'customer' | 'admin' | 'cab' | 'crisis' | 'epayment-jira' | 'google-meet' | 'analytics' | 'issue-mgmt' | 'presentations';
  const [currentTab, setCurrentTabState] = useState<AppTabId>('home');
  const [tabHistory, setTabHistory] = useState<AppTabId[]>([]);
  const currentTabRef = useRef<AppTabId>('home');
  const tabHistoryRef = useRef<AppTabId[]>([]);
  currentTabRef.current = currentTab;

  const setCurrentTab = useCallback((nextTab: AppTabId) => {
    const prev = currentTabRef.current;
    if (prev === nextTab) return;
    const nextHist = (
      tabHistoryRef.current[tabHistoryRef.current.length - 1] === prev
        ? tabHistoryRef.current
        : [...tabHistoryRef.current, prev]
    ).slice(-20);
    tabHistoryRef.current = nextHist;
    setTabHistory(nextHist);
    setCurrentTabState(nextTab);
  }, []);

  const handleGoBack = useCallback(() => {
    const hist = tabHistoryRef.current;
    if (hist.length > 0) {
      const target = hist[hist.length - 1];
      const nextHist = hist.slice(0, -1);
      tabHistoryRef.current = nextHist;
      setTabHistory(nextHist);
      setCurrentTabState(target);
    } else if (currentTabRef.current !== 'home') {
      setCurrentTabState('home');
    }
  }, []);

  const canGoBack = tabHistory.length > 0 || currentTab !== 'home';
  const previousTab: AppTabId | undefined =
    tabHistory.length > 0
      ? tabHistory[tabHistory.length - 1]
      : currentTab !== 'home'
      ? 'home'
      : undefined;

  const [openPresentationWizard, setOpenPresentationWizard] = useState(false);

  const [savedPresentations, setSavedPresentations] = useState<SavedPresentationRecord[]>(() => {
    try {
      const saved = localStorage.getItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(savedPresentations));
    } catch {}
  }, [savedPresentations]);

  const handleSavePresentation = (record: SavedPresentationRecord) => {
    const exists = savedPresentationsRef.current.some((p) => p.id === record.id);
    const next = exists
      ? savedPresentationsRef.current.map((p) => (p.id === record.id ? record : p))
      : [record, ...savedPresentationsRef.current];
    savedPresentationsRef.current = next;
    setSavedPresentations(next);
    try { localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ savedPresentations: next });
    addAuditLog(exists ? 'تحديث عرض تقديمي' : 'إنشاء عرض تقديمي', `حفظ العرض "${record.title}" في مركز العروض التقديمية`);
    addNotification(
      exists ? 'تحديث العرض التقديمي 📊' : 'إنشاء وحفظ عرض تقديمي 📊',
      `تم حفظ العرض "${record.title}" في مركز العروض بنجاح`,
      undefined,
      'success'
    );
  };

  const handleDeletePresentation = (id: string) => {
    const target = savedPresentationsRef.current.find((p) => p.id === id);
    const next = savedPresentationsRef.current.filter((p) => p.id !== id);
    savedPresentationsRef.current = next;
    setSavedPresentations(next);
    try { localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ savedPresentations: next });
    addAuditLog('حذف عرض تقديمي', `تم حذف العرض "${target?.title || id}" من مركز العروض`);
    addNotification(
      'حذف عرض تقديمي 🗑️',
      `تم حذف العرض "${target?.title || id}" من السجل`,
      undefined,
      'warning'
    );
  };

  // Personal Daily Tasks state (strictly private & scoped per employee via userId)
  const getPersonalTasksStorageKey = (userId?: string | null): string =>
    userId ? `ENTERPRISE_PERSONAL_TASKS_V1_${userId}` : '';

  const [personalTasks, setPersonalTasks] = useState<PersonalTask[]>(() => {
    try {
      // Remove legacy shared key so employees sharing a browser never see each other's tasks
      localStorage.removeItem('ENTERPRISE_PERSONAL_TASKS_V1');
      if (!isAuthenticated || !currentUser?.id) return [];
      const saved = localStorage.getItem(getPersonalTasksStorageKey(currentUser.id));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((t: any) => t && String(t.userId) === String(currentUser.id));
        }
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    try {
      const ownOnly = personalTasks.filter((t) => t && String(t.userId) === String(currentUser.id));
      localStorage.setItem(getPersonalTasksStorageKey(currentUser.id), JSON.stringify(ownOnly));
    } catch {}
  }, [personalTasks, isAuthenticated, currentUser?.id]);

  const [dueAlarmTasks, setDueAlarmTasks] = useState<PersonalTask[]>([]);

  const loadMyPersonalTasksFromServer = useCallback(async (uid: string) => {
    if (!uid) return;
    try {
      const res = await authFetch('/api/personal-tasks');
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.tasks) && isAuthenticatedRef.current && String(currentUserRef.current?.id) === String(uid)) {
        const ownTasks = data.tasks.filter((t: any) => t && String(t.userId) === String(uid));
        personalTasksRef.current = ownTasks;
        setPersonalTasks(ownTasks);
        try {
          localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(ownTasks));
        } catch {}
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) {
      personalTasksRef.current = [];
      setPersonalTasks([]);
      setDueAlarmTasks([]);
      return;
    }
    const uid = currentUser.id;
    try {
      const saved = localStorage.getItem(getPersonalTasksStorageKey(uid));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const ownCached = parsed.filter((t: any) => t && String(t.userId) === String(uid));
          personalTasksRef.current = ownCached;
          setPersonalTasks(ownCached);
        } else {
          personalTasksRef.current = [];
          setPersonalTasks([]);
        }
      } else {
        personalTasksRef.current = [];
        setPersonalTasks([]);
      }
    } catch {
      personalTasksRef.current = [];
      setPersonalTasks([]);
    }
    loadMyPersonalTasksFromServer(uid);
  }, [isAuthenticated, currentUser?.id, loadMyPersonalTasksFromServer]);

  const handleAddPersonalTask = (task: PersonalTask) => {
    const uid = currentUser.id;
    const scopedTask: PersonalTask = {
      ...task,
      userId: uid,
      userName: currentUser.name,
    };
    const next = [scopedTask, ...personalTasksRef.current.filter((t) => String(t.userId) === String(uid))];
    personalTasksRef.current = next;
    setPersonalTasks(next);
    try { localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(next)); } catch {}
    authFetch('/api/personal-tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: scopedTask }),
    }).catch(() => {});
    upsertSinglePersonalTaskToSupabase(scopedTask).catch(() => {});
  };

  const handleUpdatePersonalTask = (updated: PersonalTask) => {
    const uid = currentUser.id;
    if (updated.userId && String(updated.userId) !== String(uid)) return;
    const scopedTask: PersonalTask = {
      ...updated,
      userId: uid,
      userName: currentUser.name,
    };
    const next = personalTasksRef.current
      .filter((t) => String(t.userId) === String(uid))
      .map((t) => (t.id === scopedTask.id ? scopedTask : t));
    personalTasksRef.current = next;
    setPersonalTasks(next);
    try { localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(next)); } catch {}
    authFetch(`/api/personal-tasks/${encodeURIComponent(scopedTask.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: scopedTask }),
    }).catch(() => {});
    upsertSinglePersonalTaskToSupabase(scopedTask).catch(() => {});
  };

  const handleDeletePersonalTask = (id: string) => {
    const uid = currentUser.id;
    const next = personalTasksRef.current.filter((t) => t.id !== id && String(t.userId) === String(uid));
    personalTasksRef.current = next;
    setPersonalTasks(next);
    setDueAlarmTasks((prev) => prev.filter((t) => t.id !== id));
    try { localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(next)); } catch {}
    authFetch(`/api/personal-tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }).catch(() => {});
    deleteSinglePersonalTaskFromSupabase(id).catch(() => {});
  };

  const handleBulkAddPersonalTasks = (newTasks: PersonalTask[]) => {
    if (!newTasks.length) return;
    const uid = currentUser.id;
    const scopedTasks = newTasks.map((nt) => ({
      ...nt,
      userId: uid,
      userName: currentUser.name,
    }));
    const next = [...scopedTasks, ...personalTasksRef.current.filter((t) => String(t.userId) === String(uid))];
    personalTasksRef.current = next;
    setPersonalTasks(next);
    try { localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(next)); } catch {}
    authFetch('/api/personal-tasks/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tasks: scopedTasks }),
    }).catch(() => {});
    for (const nt of scopedTasks) {
      upsertSinglePersonalTaskToSupabase(nt).catch(() => {});
    }
  };

  const handleDismissTaskAlarm = (task: PersonalTask) => {
    const updated: PersonalTask = {
      ...task,
      reminderDismissed: true,
      reminderTriggeredAt: task.reminderTriggeredAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setDueAlarmTasks((prev) => prev.filter((t) => t.id !== task.id));
    handleUpdatePersonalTask(updated);
  };

  const handleSnoozeTaskAlarm = (task: PersonalTask, minutes = 15) => {
    const nextTime = new Date(Date.now() + minutes * 60 * 1000);
    nextTime.setSeconds(0, 0);
    const updated: PersonalTask = {
      ...task,
      followUpDateTime: toLocalDateTimeInput(nextTime),
      reminderTriggeredAt: undefined,
      reminderDismissed: false,
      updatedAt: new Date().toISOString(),
    };
    setDueAlarmTasks((prev) => prev.filter((t) => t.id !== task.id));
    handleUpdatePersonalTask(updated);
  };

  const handleCompleteTaskFromAlarm = (task: PersonalTask) => {
    const nowIso = new Date().toISOString();
    const updated: PersonalTask = {
      ...task,
      bucket: 'done_today',
      completedAt: nowIso,
      reminderDismissed: true,
      reminderTriggeredAt: task.reminderTriggeredAt || nowIso,
      updatedAt: nowIso,
    };
    setDueAlarmTasks((prev) => prev.filter((t) => t.id !== task.id));
    handleUpdatePersonalTask(updated);
  };
  const [adminSubTab, setAdminSubTab] = useState<'general' | 'backup' | 'users' | 'login_history' | 'tags' | 'audio' | 'reports' | 'categories' | 'canned' | 'supabase' | 'csat' | 'audit'>('general');
  const [initialFilterStatus, setInitialFilterStatus] = useState<string>('ALL');

  // Issue Management (Excel Import & History) State
  const [managedIssues, setManagedIssues] = useState<ManagedIssue[]>(() => {
    try {
      const saved = localStorage.getItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_MANAGED_ISSUES;
  });

  useEffect(() => {
    try {
      localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(managedIssues));
    } catch {}
  }, [managedIssues]);

  const handleAddManagedIssue = (issue: ManagedIssue) => {
    const next = [issue, ...managedIssuesRef.current];
    managedIssuesRef.current = next;
    setManagedIssues(next);
    try { localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ managedIssues: next });
    addAuditLog('إضافة بند إدارة مشاكل', `إضافة "${issue.serviceName}" في سجل إدارة المشاكل`);
    addNotification(
      'إضافة بند في إدارة المشاكل 📋',
      `تم تسجيل "${issue.serviceName}" في إدارة المشاكل بنجاح`,
      undefined,
      'success'
    );
  };

  const handleUpdateManagedIssue = (updated: ManagedIssue) => {
    const next = managedIssuesRef.current.map(i => i.id === updated.id ? updated : i);
    managedIssuesRef.current = next;
    setManagedIssues(next);
    try { localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ managedIssues: next });
    addAuditLog('تحديث بند إدارة مشاكل', `تحديث "${updated.serviceName}" (${updated.status})`);
    addNotification(
      'تحديث إدارة المشاكل 🔄',
      `تم تحديث "${updated.serviceName}" إلى الحالة (${updated.status})`,
      undefined,
      'info'
    );
  };

  const handleImportManagedExcel = (imported: Partial<ManagedIssue>[]) => {
    let copy = [...managedIssuesRef.current];
    imported.forEach(imp => {
      const existingIdx = copy.findIndex(
        c => c.serviceName.toLowerCase() === imp.serviceName?.toLowerCase() &&
             c.description.toLowerCase() === imp.description?.toLowerCase()
      );
      if (existingIdx >= 0) {
        const old = copy[existingIdx];
        const mergedHistory = [...(imp.history || []), ...old.history];
        copy[existingIdx] = {
          ...old,
          ...imp,
          id: old.id,
          history: mergedHistory
        } as ManagedIssue;
      } else {
        copy.unshift(imp as ManagedIssue);
      }
    });
    managedIssuesRef.current = copy;
    setManagedIssues(copy);
    try { localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(copy)); } catch {}
    syncFullStateToServer({ managedIssues: copy });
    addAuditLog('استيراد شيت إدارة المشاكل', `تم استيراد ${imported.length} سجل إلى إدارة المشاكل`);
    addNotification(
      'استيراد شيت إدارة المشاكل 📊',
      `تم استيراد وتحديث ${imported.length} سجل بنجاح`,
      undefined,
      'success'
    );
  };

  const handleClearAllManaged = () => {
    managedIssuesRef.current = [];
    setManagedIssues([]);
    try { localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', '[]'); } catch {}
    syncFullStateToServer({ managedIssues: [] });
    addAuditLog('تفريغ إدارة المشاكل', 'تم مسح كافة سجلات إدارة المشاكل');
    addNotification(
      'تفريغ سجل إدارة المشاكل 🗑️',
      'تم مسح قائمة إدارة المشاكل بالكامل',
      undefined,
      'warning'
    );
  };

  const handleDeleteManagedIssue = (id: string) => {
    const target = managedIssuesRef.current.find((i) => i.id === id);
    const next = managedIssuesRef.current.filter(i => i.id !== id);
    managedIssuesRef.current = next;
    setManagedIssues(next);
    try { localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ managedIssues: next });
    addAuditLog('حذف بند إدارة مشاكل', `تم حذف "${target?.serviceName || id}"`);
    addNotification(
      'حذف سجل إدارة المشاكل 🗑️',
      `تم حذف البند "${target?.serviceName || id}" بنجاح`,
      undefined,
      'warning'
    );
  };
  const [isGlobalCloudImportModalOpen, setIsGlobalCloudImportModalOpen] = useState(false);

  // Dedicated Enterprise Sidebar State
  // Initially false so that on first opening the sidebar does NOT show, instead the welcome hero banner is displayed!
  // When user clicks "سجل المشاكل", isSidebarVisible becomes true and sidebar shows.
  const [isSidebarVisible, setIsSidebarVisible] = useState<boolean>(() => {
    try {
      const saved = sessionStorage.getItem('ENTERPRISE_SIDEBAR_VISIBLE');
      return saved === 'true'; // false on initial fresh open
    } catch {
      return false;
    }
  });

  const handleOpenIssuesAndShowSidebar = () => {
    setIsSidebarVisible(true);
    setCurrentTab('issues');
    try {
      sessionStorage.setItem('ENTERPRISE_SIDEBAR_VISIBLE', 'true');
    } catch {}
  };

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ENTERPRISE_SIDEBAR_COLLAPSED');
      return saved === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('ENTERPRISE_SIDEBAR_COLLAPSED', isSidebarCollapsed ? 'true' : 'false');
    } catch {}
  }, [isSidebarCollapsed]);

  // Cloud-sync per-user UI preferences (theme, appSkin, language, systemBrightness, sidebarCollapsed)
  const prefsLoadedForUserRef = useRef<string | null>(null);
  const prefsApplyingRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) {
      prefsLoadedForUserRef.current = null;
      return;
    }
    if (prefsLoadedForUserRef.current === currentUser.id) return;
    if (isRateLimitPaused()) {
      prefsLoadedForUserRef.current = currentUser.id;
      return;
    }
    let active = true;
    authFetch(`/api/user-preferences/${encodeURIComponent(currentUser.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const prefs = data?.preferences;
        if (prefs && typeof prefs === 'object') {
          prefsApplyingRef.current = true;
          if (prefs.theme === 'dark' || prefs.theme === 'light') {
            setTheme(prefs.theme);
          }
          if (
            prefs.appSkin === 'standard' ||
            prefs.appSkin === 'amethyst' ||
            prefs.appSkin === 'cyberpunk' ||
            prefs.appSkin === 'ocean'
          ) {
            setAppSkin(prefs.appSkin);
          }
          if (prefs.language === 'ar' || prefs.language === 'en') {
            setLanguage(prefs.language);
          }
          if (typeof prefs.sidebarCollapsed === 'boolean') {
            setIsSidebarCollapsed(prefs.sidebarCollapsed);
          }
          if (typeof prefs.systemBrightness === 'number' && Number.isFinite(prefs.systemBrightness)) {
            setGeneralSettings((prev) =>
              prev.systemBrightness === prefs.systemBrightness
                ? prev
                : { ...prev, systemBrightness: prefs.systemBrightness }
            );
          }
          setTimeout(() => {
            prefsApplyingRef.current = false;
          }, 100);
        }
        prefsLoadedForUserRef.current = currentUser.id;
      })
      .catch(() => {
        if (active) prefsLoadedForUserRef.current = currentUser.id;
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser?.id, setLanguage]);

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    if (prefsLoadedForUserRef.current !== currentUser.id) return;
    if (prefsApplyingRef.current) return;
    if (!getSessionToken() || isRateLimitPaused()) return;

    const timer = window.setTimeout(() => {
      if (isRateLimitPaused()) return;
      authFetch(`/api/user-preferences/${encodeURIComponent(currentUser.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preferences: {
            theme,
            appSkin,
            language,
            systemBrightness: generalSettings.systemBrightness,
            sidebarCollapsed: isSidebarCollapsed,
          },
        }),
      }).catch(() => {});
    }, 600);

    return () => window.clearTimeout(timer);
  }, [
    isAuthenticated,
    currentUser?.id,
    theme,
    appSkin,
    language,
    generalSettings.systemBrightness,
    isSidebarCollapsed,
  ]);

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // CAB Business Activities State
  const [cabActivities, setCabActivities] = useState<CabBusinessActivity[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_CAB_ACTIVITIES');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_CAB_ACTIVITIES;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(cabActivities));
    } catch {}
  }, [cabActivities]);

  const handleAddCabActivity = (act: CabBusinessActivity) => {
    const next = [act, ...cabActivities];
    setCabActivities(next);
    try { localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(next)); } catch {}
    realtimeHub.broadcast('cab:created', { activity: act }, currentUser.name);
    syncFullStateToServer({ cabActivities: next });
    upsertSingleCabActivityToSupabase(act);
    addAuditLog('إضافة نشاط CAB', `تم تسجيل نشاط التغيير ${act.id} (${act.activityName}) ومزامنته سحابياً`);
    addNotification('نشاط تغيير CAB جديد 📋', `تم تسجيل نشاط التغيير ${act.id} (${act.activityName})`, undefined, 'success');
  };

  const handleUpdateCabActivity = (act: CabBusinessActivity) => {
    const next = cabActivities.map((a) => (a.id === act.id ? act : a));
    setCabActivities(next);
    try { localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(next)); } catch {}
    realtimeHub.broadcast('cab:updated', { activity: act, details: `تحديث نشاط ${act.id}` }, currentUser.name);
    syncFullStateToServer({ cabActivities: next });
    upsertSingleCabActivityToSupabase(act);
    addAuditLog('تعديل نشاط CAB', `تم تحديث نشاط التغيير ${act.id}`);
    addNotification('تحديث نشاط CAB 🔄', `تم تحديث بيانات نشاط التغيير ${act.id}`, undefined, 'info');
  };

  const handleDeleteCabActivity = (id: string) => {
    const next = cabActivities.filter((a) => a.id !== id);
    setCabActivities(next);
    try { localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(next)); } catch {}
    realtimeHub.broadcast('cab:deleted', { activityId: id }, currentUser.name);
    syncFullStateToServer({ cabActivities: next });
    deleteSingleCabActivityFromSupabase(id);
    addAuditLog('حذف نشاط CAB', `تم حذف نشاط التغيير ${id}`);
    addNotification('حذف نشاط CAB 🗑️', `تم حذف نشاط التغيير ${id}`, undefined, 'warning');
  };

  // Crisis Management Center State
  const [crisisIncidents, setCrisisIncidents] = useState<CrisisIncident[]>(() => {
    try {
      const saved = localStorage.getItem('ENTERPRISE_CRISIS_CENTER_V1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_CRISIS_INCIDENTS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(crisisIncidents));
    } catch {}
  }, [crisisIncidents]);

  const handleAddCrisisIncident = (inc: CrisisIncident) => {
    const next = [inc, ...crisisIncidentsRef.current];
    crisisIncidentsRef.current = next;
    setCrisisIncidents(next);
    try { localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(next)); } catch {}
    upsertSingleCrisisToSupabase(inc);
    syncFullStateToServer({ crisisIncidents: next });
    addAuditLog('إضافة سجل أزمة (Crisis Center)', `تسجيل أزمة ${inc.id} (${inc.systemAffected})`);
    addNotification('تسجيل أزمة جديدة 🚨', `تم تسجيل الأزمة ${inc.id} (${inc.systemAffected})`, undefined, 'warning');
  };

  const handleUpdateCrisisIncident = (inc: CrisisIncident) => {
    const next = crisisIncidentsRef.current.map((c) => (c.id === inc.id ? inc : c));
    crisisIncidentsRef.current = next;
    setCrisisIncidents(next);
    try { localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(next)); } catch {}
    upsertSingleCrisisToSupabase(inc);
    syncFullStateToServer({ crisisIncidents: next });
    const closedSuffix = inc.closedBy ? ` — أُغلقت بواسطة: ${inc.closedBy}` : '';
    addAuditLog('تحديث سجل أزمة', `تحديث بيانات الأزمة ${inc.id} (${inc.status})${closedSuffix}`);
    addNotification('تحديث سجل أزمة 🔄', `تم تحديث حالة الأزمة ${inc.id} إلى (${inc.status})${closedSuffix}`, undefined, 'info');
  };

  const handleDeleteCrisisIncident = (id: string) => {
    const next = crisisIncidentsRef.current.filter((c) => c.id !== id);
    crisisIncidentsRef.current = next;
    setCrisisIncidents(next);
    try { localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(next)); } catch {}
    deleteSingleCrisisFromSupabase(id);
    syncFullStateToServer({ crisisIncidents: next });
    addAuditLog('حذف سجل أزمة', `تم حذف الأزمة ${id} من مركز إدارة الأزمات`);
    addNotification('حذف سجل أزمة 🗑️', `تم حذف الأزمة ${id}`, undefined, 'warning');
  };

  // E-Payment & Acceptance Jira Tickets State
  const [jiraExternalSearch, setJiraExternalSearch] = useState<string>('');
  const [epaymentJiraTickets, setEpaymentJiraTickets] = useState<EpaymentJiraTicket[]>(() => {
    try {
      const saved = localStorage.getItem('ENTERPRISE_EPAYMENT_JIRA_V1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(epaymentJiraTickets));
    } catch {}
  }, [epaymentJiraTickets]);

  const upsertSystemStoreKeyToSupabase = async (key: string, data: any) => {
    if (data === null || data === undefined) return;
    if (!supabaseRef.current || !isSupabaseUrlReachable(supabaseConfigRef.current?.url)) return;
    try {
      const { error } = await supabaseRef.current
        .from('system_cloud_store')
        .upsert([{ key, data, updated_at: new Date().toISOString() }], { onConflict: 'key' });
      if (error) {
        handleSupabaseFailure(error);
      } else {
        setSupabaseConfig((prev) => ({
          ...prev,
          connected: true,
          lastSync: new Date().toLocaleTimeString('ar-EG'),
        }));
      }
    } catch (err) {
      handleSupabaseFailure(err);
    }
  };

  const handleAddEpaymentJiraTicket = (ticket: EpaymentJiraTicket) => {
    const next = [ticket, ...epaymentJiraTicketsRef.current];
    epaymentJiraTicketsRef.current = next;
    setEpaymentJiraTickets(next);
    try { localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ epaymentJiraTickets: next });
    void upsertSystemStoreKeyToSupabase('epayment_jira_tickets', next);
    addAuditLog('إضافة تذكرة E-Payment Jira', `إضافة ${ticket.ticketKey} (${ticket.stream}) — ${ticket.summary}`);
    addNotification('تذكرة Jira جديدة', `تمت إضافة ${ticket.ticketKey} (${ticket.stream})`, undefined, 'info');
  };

  const handleBulkUpsertEpaymentJiraTickets = (
    incoming: EpaymentJiraTicket[],
    mode: 'upsert' | 'skip' | 'append'
  ) => {
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const copy = [...epaymentJiraTicketsRef.current];

    for (const item of incoming) {
      const normalizedKey = (item.ticketKey || '').trim().toUpperCase();
      const existingIdx = normalizedKey
        ? copy.findIndex((t) => (t.ticketKey || '').trim().toUpperCase() === normalizedKey)
        : -1;

      if (existingIdx !== -1 && mode !== 'append') {
        if (mode === 'skip') {
          skipped++;
          continue;
        }
        copy[existingIdx] = {
          ...copy[existingIdx],
          ...item,
          id: copy[existingIdx].id,
          createdAt: copy[existingIdx].createdAt || item.createdAt,
          updatedAt: new Date().toISOString(),
        };
        updated++;
      } else {
        copy.unshift(item);
        added++;
      }
    }

    epaymentJiraTicketsRef.current = copy;
    setEpaymentJiraTickets(copy);
    try { localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(copy)); } catch {}
    syncFullStateToServer({ epaymentJiraTickets: copy });
    void upsertSystemStoreKeyToSupabase('epayment_jira_tickets', copy);
    addAuditLog(
      'استيراد تذاكر E-Payment & Acceptance Jira',
      `إضافة ${added} • تحديث ${updated}${skipped > 0 ? ` • تخطي ${skipped}` : ''}`
    );
    addNotification(
      'تحديث تذاكر Jira',
      `تم استيراد ${added} تذكرة جديدة وتحديث ${updated} تذكرة`,
      undefined,
      'success'
    );
    return { added, updated, skipped };
  };

  const handleUpdateEpaymentJiraTicket = (ticket: EpaymentJiraTicket) => {
    const next = epaymentJiraTicketsRef.current.map((t) => (t.id === ticket.id ? ticket : t));
    epaymentJiraTicketsRef.current = next;
    setEpaymentJiraTickets(next);
    try { localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ epaymentJiraTickets: next });
    void upsertSystemStoreKeyToSupabase('epayment_jira_tickets', next);
    addAuditLog('تحديث تذكرة Jira', `تحديث ${ticket.ticketKey} (${ticket.status})`);
  };

  const handleDeleteEpaymentJiraTicket = (id: string) => {
    const target = epaymentJiraTicketsRef.current.find((t) => t.id === id);
    const next = epaymentJiraTicketsRef.current.filter((t) => t.id !== id);
    epaymentJiraTicketsRef.current = next;
    setEpaymentJiraTickets(next);
    try { localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ epaymentJiraTickets: next });
    void upsertSystemStoreKeyToSupabase('epayment_jira_tickets', next);
    addAuditLog('حذف تذكرة Jira', `حذف التذكرة ${target?.ticketKey || id}`);
  };

  const handleBulkDeleteEpaymentJiraTickets = (ids: string[]) => {
    const idSet = new Set(ids);
    const next = epaymentJiraTicketsRef.current.filter((t) => !idSet.has(t.id));
    epaymentJiraTicketsRef.current = next;
    setEpaymentJiraTickets(next);
    try { localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ epaymentJiraTickets: next });
    void upsertSystemStoreKeyToSupabase('epayment_jira_tickets', next);
    addAuditLog('حذف جماعي لتذاكر Jira', `تم حذف ${ids.length} تذكرة من قسم E-Payment & Acceptance Jira`);
  };

  // Google Meet Collaboration Rooms State
  const [meetLaunchPreset, setMeetLaunchPreset] = useState<GoogleMeetLaunchPreset | null>(null);
  const [meetRooms, setMeetRooms] = useState<GoogleMeetRoomRecord[]>(() => {
    try {
      const saved = localStorage.getItem('ENTERPRISE_GOOGLE_MEET_ROOMS_V1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('ENTERPRISE_GOOGLE_MEET_ROOMS_V1', JSON.stringify(meetRooms));
    } catch {}
  }, [meetRooms]);

  const handleAddMeetRoom = (room: GoogleMeetRoomRecord) => {
    const next = [room, ...meetRoomsRef.current];
    meetRoomsRef.current = next;
    setMeetRooms(next);
    try { localStorage.setItem('ENTERPRISE_GOOGLE_MEET_ROOMS_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ meetRooms: next });
    void upsertSystemStoreKeyToSupabase('google_meet_rooms', next);
    addAuditLog('إنشاء غرفة Google Meet', `تم إنشاء غرفة ${room.meetingCode} (${room.title})`);
    addNotification('غرفة Google Meet جديدة 🎥', `${room.title} (${room.meetingCode})`, undefined, 'success');
  };

  const handleUpdateMeetRoom = (room: GoogleMeetRoomRecord) => {
    const next = meetRoomsRef.current.map((r) => (r.id === room.id ? room : r));
    meetRoomsRef.current = next;
    setMeetRooms(next);
    try { localStorage.setItem('ENTERPRISE_GOOGLE_MEET_ROOMS_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ meetRooms: next });
    void upsertSystemStoreKeyToSupabase('google_meet_rooms', next);
  };

  const handleDeleteMeetRoom = (id: string) => {
    const next = meetRoomsRef.current.filter((r) => r.id !== id);
    meetRoomsRef.current = next;
    setMeetRooms(next);
    try { localStorage.setItem('ENTERPRISE_GOOGLE_MEET_ROOMS_V1', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ meetRooms: next });
    void upsertSystemStoreKeyToSupabase('google_meet_rooms', next);
    addAuditLog('حذف غرفة Google Meet', `تم حذف سجل الغرفة ${id}`);
  };

  const canAccessTab = useCallback((user: AppUser, tab: AppTabId): boolean => {
    switch (tab) {
      case 'home':
        return hasPermission(user, 'page.home');
      case 'my-tasks':
        return hasPermission(user, 'page.my_tasks');
      case 'issues':
        return hasPermission(user, 'page.issues');
      case 'issue-mgmt':
        return hasPermission(user, 'page.issue_mgmt');
      case 'analytics':
        return hasPermission(user, 'page.analytics');
      case 'presentations':
        return hasPermission(user, 'page.presentations');
      case 'sla':
        return hasPermission(user, 'page.sla');
      case 'customer':
        return hasPermission(user, 'page.customer');
      case 'dashboard':
        return hasPermission(user, 'page.dashboard');
      case 'cab':
        return hasPermission(user, 'page.cab_board');
      case 'crisis':
        return hasPermission(user, 'page.crisis_center');
      case 'epayment-jira':
        return hasPermission(user, 'page.epayment_jira');
      case 'google-meet':
        return hasPermission(user, 'page.google_meet');
      case 'handover':
        return true;
      case 'admin':
        return user.role === 'Admin';
      default:
        return true;
    }
  }, []);

  const getFirstAllowedTab = useCallback((user: AppUser): AppTabId => {
    const order: AppTabId[] = [
      'home',
      'my-tasks',
      'handover',
      'issues',
      'issue-mgmt',
      'crisis',
      'epayment-jira',
      'google-meet',
      'analytics',
      'presentations',
      'sla',
      'customer',
      'dashboard',
      'cab',
      'admin',
    ];
    for (const tab of order) {
      if (canAccessTab(user, tab)) return tab;
    }
    return 'home';
  }, [canAccessTab]);

  // Enforce access control based on granular permissions across all tabs
  useEffect(() => {
    if (!canAccessTab(currentUser, currentTab)) {
      const fallback = getFirstAllowedTab(currentUser);
      if (fallback !== currentTab) {
        setCurrentTabState(fallback);
      }
    }
  }, [currentUser, currentTab, canAccessTab, getFirstAllowedTab]);

  // Modals state
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [editingIssue, setEditingIssue] = useState<Issue | null>(null);
  const [isClientSubmission, setIsClientSubmission] = useState(false);
  const [showPublicCustomerPortalModal, setShowPublicCustomerPortalModal] = useState(false);
  const [deepLinkedTicketId, setDeepLinkedTicketId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const t = params.get('ticket');
      return t ? t.trim() : null;
    } catch {
      return null;
    }
  });
  const handledDeepLinkRef = useRef(false);

  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [detailIssue, setDetailIssue] = useState<Issue | null>(null);

  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolvingIssue, setResolvingIssue] = useState<Issue | null>(null);

  // Customer 360 Profile Modal State
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [selectedCustomerName, setSelectedCustomerName] = useState<string | null>(null);

  // Merge Tickets Modal State
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeTicketIds, setMergeTicketIds] = useState<string[]>([]);

  // Production Factory Reset Modal State
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [isResettingSystem, setIsResettingSystem] = useState(false);
  const [resetStepText, setResetStepText] = useState('');

  // Real-time synchronization state across regions
  const [realtimeStatus, setRealtimeStatus] = useState<SyncConnectionStatus>('connected');
  const [onlineUsers, setOnlineUsers] = useState<ActiveUserPresence[]>([]);
  const [totalConnections, setTotalConnections] = useState<number>(1);
  const [liveToast, setLiveToast] = useState<{
    id: string;
    title: string;
    desc: string;
    ticketId?: string;
    author: string;
    location?: string;
  } | null>(null);
  const [isToastPaused, setIsToastPaused] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number>(() => realtimeSync.getLatencyMs() || 14);
  const [recentLivePackets, setRecentLivePackets] = useState<Array<{
    id: string;
    type: string;
    title: string;
    desc: string;
    actor: string;
    timestamp: number;
  }>>([]);
  const [hasRecentArrival, setHasRecentArrival] = useState(false);
  const recentArrivalTimerRef = useRef<any>(null);
  const seenTeamAlertIdsRef = useRef<Set<string>>(new Set());

  const triggerArrivalPulse = () => {
    setHasRecentArrival(true);
    if (recentArrivalTimerRef.current) clearTimeout(recentArrivalTimerRef.current);
    recentArrivalTimerRef.current = setTimeout(() => {
      setHasRecentArrival(false);
    }, 2500);
  };

  const processIncomingTeamAlert = (alertData: any, actorName: string) => {
    if (!alertData) return;
    const alertId: string | undefined = alertData.id;
    if (alertId) {
      if (seenTeamAlertIdsRef.current.has(alertId)) return;
      seenTeamAlertIdsRef.current.add(alertId);
      if (seenTeamAlertIdsRef.current.size > 300) {
        const first = seenTeamAlertIdsRef.current.values().next().value;
        if (first) seenTeamAlertIdsRef.current.delete(first);
      }
    }
    if (alertData.senderId && alertData.senderId === realtimeHub.getClientInstanceId()) {
      return;
    }

    const title = alertData.title || 'تنبيه سحابي فوري ⚡';
    const desc = alertData.desc || '';
    const author = actorName || alertData.author || 'عضو في الفريق';
    const notifId = alertId || `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const timeStr = alertData.time || new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    triggerArrivalPulse();
    setLiveToast({
      id: `toast-${notifId}`,
      title,
      desc,
      ticketId: alertData.ticketId || undefined,
      author,
      location: alertData.location || undefined,
    });

    setNotifications((prev) => {
      if (prev.some((n) => n.id === notifId)) return prev;
      const newNotif: NotificationItem = {
        id: notifId,
        title,
        desc,
        time: timeStr,
        type: alertData.type || 'info',
        ticketId: alertData.ticketId || undefined,
      };
      const next = [newNotif, ...prev].slice(0, 50);
      try {
        localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', JSON.stringify(next));
      } catch {}
      return next;
    });

    setRecentLivePackets((prev) => {
      const pktId = `pkt-${notifId}`;
      if (prev.some((p) => p.id === pktId)) return prev;
      return [
        {
          id: pktId,
          type: 'alert',
          title,
          desc,
          actor: author,
          timestamp: alertData.timestamp || Date.now(),
        },
        ...prev.slice(0, 24),
      ];
    });

    if (!soundSettingsRef.current.muted) {
      playNotificationChime(soundSettingsRef.current.volume || 0.8, soundSettingsRef.current.customNotificationUrl);
    }
  };

  const handleSendTeamAlert = (alert: { title: string; desc: string; type?: 'info' | 'warning' | 'danger' | 'success'; ticketId?: string }) => {
    const alertId = `alert-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const now = Date.now();
    const senderLocation = currentUser.department || 'الفرع المتصل';
    const fullAlert = {
      ...alert,
      id: alertId,
      senderId: realtimeHub.getClientInstanceId(),
      author: currentUser.name,
      location: senderLocation,
      timestamp: now,
    };

    // Mark as seen locally BEFORE broadcasting so echoes across channels never duplicate
    seenTeamAlertIdsRef.current.add(alertId);

    // Broadcast once through realtimeHub (which dispatches to WS or HTTP fallback + BroadcastChannel + Supabase)
    realtimeHub.broadcast('team:alert', { alert: fullAlert }, currentUser.name);

    const timeStr = new Date(now).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    setNotifications((prev) => {
      if (prev.some((n) => n.id === alertId)) return prev;
      const newNotif: NotificationItem = {
        id: alertId,
        title: alert.title,
        desc: alert.desc,
        time: timeStr,
        type: alert.type || 'info',
        ticketId: alert.ticketId || undefined,
      };
      const next = [newNotif, ...prev].slice(0, 50);
      try {
        localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', JSON.stringify(next));
      } catch {}
      return next;
    });

    setLiveToast({
      id: `toast-${alertId}`,
      title: alert.title,
      desc: alert.desc,
      ticketId: alert.ticketId || undefined,
      author: currentUser.name,
      location: senderLocation,
    });
    triggerArrivalPulse();
    setRecentLivePackets((prev) => [
      {
        id: `pkt-${alertId}`,
        type: 'alert',
        title: alert.title,
        desc: alert.desc,
        actor: currentUser.name,
        timestamp: now,
      },
      ...prev.slice(0, 24),
    ]);
    if (!soundSettings.muted) {
      playNotificationChime(soundSettings.volume || 0.8, soundSettings.customNotificationUrl);
    }
  };

  // Auto-dismiss live toast after 25 seconds, paused when hovered so user has ample time to interact
  useEffect(() => {
    if (liveToast && !isToastPaused) {
      const timer = setTimeout(() => setLiveToast(null), 25000);
      return () => clearTimeout(timer);
    }
  }, [liveToast, isToastPaused]);

  // Sync theme with document element and storage
  useEffect(() => {
    try {
      localStorage.setItem('ENTERPRISE_THEME', theme);
    } catch {}
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // Supabase Client Reference (Using singleton global instance)
  const supabaseRef = useRef(supabase);
  supabaseRef.current = supabase;
  const supabaseConfigRef = useRef(supabaseConfig);
  supabaseConfigRef.current = supabaseConfig;
  const supabaseServerProxyActiveRef = useRef<boolean>(false);
  const [cloudAutoSyncState, setCloudAutoSyncState] = useState<CloudAutoSyncState>({
    phase: 'idle',
    autoSyncEnabled: true,
    serverProxyActive: false,
  });

  const proxyUpsertSupabase = async (table: string, rows: any[]): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await authFetch('/api/supabase/proxy/upsert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table, rows }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status !== 'ok') {
        return { ok: false, error: data?.error || `HTTP ${res.status}` };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Proxy upsert error' };
    }
  };

  const proxyDeleteSupabase = async (table: string, ids: string[]): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await authFetch('/api/supabase/proxy/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table, ids }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status !== 'ok') {
        return { ok: false, error: data?.error || `HTTP ${res.status}` };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Proxy delete error' };
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    authFetch('/api/supabase-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d) {
          const proxyActive = Boolean(d.serverProxyActive);
          const autoEnabled = d.autoSyncEnabled !== false;
          if (typeof d.serverProxyActive === 'boolean') {
            supabaseServerProxyActiveRef.current = d.serverProxyActive;
          }
          const lastPush = d.lastAutoPush;
          setCloudAutoSyncState((prev) => ({
            ...prev,
            serverProxyActive: proxyActive,
            autoSyncEnabled: autoEnabled,
            lastPushedAt: lastPush?.pushedAt || prev.lastPushedAt,
            lastSyncLabel: lastPush?.pushedAt
              ? new Date(lastPush.pushedAt).toLocaleTimeString('ar-EG')
              : d.supabaseConfig?.lastSync || prev.lastSyncLabel,
            okCount: typeof lastPush?.okCount === 'number' ? lastPush.okCount : prev.okCount,
            totalCount: typeof lastPush?.totalCount === 'number' ? lastPush.totalCount : prev.totalCount,
            error: lastPush?.error,
            phase: !autoEnabled
              ? 'paused'
              : !proxyActive
              ? 'local_only'
              : lastPush?.status === 'ok'
              ? 'synced'
              : lastPush?.status === 'partial'
              ? 'partial'
              : lastPush?.status === 'error'
              ? 'error'
              : 'idle',
          }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const isSupabaseSyncActive = () => {
    if (supabaseServerProxyActiveRef.current) return true;
    const cfg = supabaseConfigRef.current;
    return Boolean(cfg?.connected && cfg?.url && isSupabaseUrlReachable(cfg.url));
  };

  const handleSupabaseFailure = (err: any) => {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUrlUnreachable(supabaseConfigRef.current?.url);
      realtimeHub.disconnectSupabaseChannel();
      setSupabaseConfig((prev) => (prev.connected ? { ...prev, connected: false } : prev));
      return true;
    }
    return false;
  };

  const alarmAudioRef = useRef<HTMLAudioElement | null>(null);

  // SLA breached count
  const breachedCount = issues.filter((i) =>
    isTicketSlaBreached(i.createdAt, i.dueDate, i.status)
  ).length;

  const isHydratedRef = useRef(false);
  const hasAppliedInitialServerStateRef = useRef(false);
  const deletedIssueIdsRef = useRef<Set<string>>((() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_DELETED_ISSUE_IDS');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return new Set<string>(parsed);
      }
    } catch {}
    return new Set<string>();
  })());
  const deletedUserIdsRef = useRef<Set<string>>((() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_DELETED_USER_IDS');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return new Set<string>(parsed);
      }
    } catch {}
    return new Set<string>();
  })());

  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const issuesRef = useRef(issues);
  issuesRef.current = issues;
  const usersRef = useRef(users);
  usersRef.current = users;
  const tagsRef = useRef(tags);
  tagsRef.current = tags;
  const cannedResponsesRef = useRef(cannedResponses);
  cannedResponsesRef.current = cannedResponses;
  const generalSettingsRef = useRef(generalSettings);
  generalSettingsRef.current = generalSettings;
  const soundSettingsRef = useRef(soundSettings);
  soundSettingsRef.current = soundSettings;
  const auditLogsRef = useRef(auditLogs);
  auditLogsRef.current = auditLogs;
  const externalVendorsRef = useRef(externalVendors);
  externalVendorsRef.current = externalVendors;
  const slaSettingsRef = useRef(slaSettings);
  slaSettingsRef.current = slaSettings;
  const cabActivitiesRef = useRef(cabActivities);
  cabActivitiesRef.current = cabActivities;
  const crisisIncidentsRef = useRef(crisisIncidents);
  crisisIncidentsRef.current = crisisIncidents;
  const epaymentJiraTicketsRef = useRef(epaymentJiraTickets);
  epaymentJiraTicketsRef.current = epaymentJiraTickets;
  const meetRoomsRef = useRef(meetRooms);
  meetRoomsRef.current = meetRooms;
  const managedIssuesRef = useRef(managedIssues);
  managedIssuesRef.current = managedIssues;
  const savedPresentationsRef = useRef(savedPresentations);
  savedPresentationsRef.current = savedPresentations;
  const personalTasksRef = useRef(personalTasks);
  personalTasksRef.current = personalTasks;
  const notificationsRef = useRef(notifications);
  notificationsRef.current = notifications;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;
  const detailIssueRef = useRef(detailIssue);
  detailIssueRef.current = detailIssue;
  const isApplyingServerStateRef = useRef(false);
  const suppressAutoSyncUntilRef = useRef<number>(0);
  const lastSyncedStateFingerprintRef = useRef<string>('');
  const lastSupabaseSyncedFingerprintRef = useRef<string>('');
  const pendingAutoSaveTimersRef = useRef<{ server?: ReturnType<typeof setTimeout>; supabase?: ReturnType<typeof setTimeout> }>({});
  const healthCheckPromiseRef = useRef<{ ts: number; promise: Promise<any> } | null>(null);
  const hasMountedSupabaseConfigRef = useRef(false);

  const getCachedServerHealth = useCallback(async () => {
    const now = Date.now();
    if (healthCheckPromiseRef.current && now - healthCheckPromiseRef.current.ts < 20_000) {
      return healthCheckPromiseRef.current.promise;
    }
    if (isRateLimitPaused()) return null;
    const promise = authFetch('/api/health')
      .then((res) => (res && res.ok ? res.json().catch(() => null) : null))
      .catch(() => null);
    healthCheckPromiseRef.current = { ts: now, promise };
    return promise;
  }, []);

  const computeSyncFingerprint = (payload: Record<string, any>): string => {
    try {
      const { senderId: _s, actor: _a, skipBroadcast: _b, ...rest } = payload;
      return JSON.stringify(rest);
    } catch {
      return String(Date.now());
    }
  };

  const buildFullSyncPayload = (overrides: Record<string, any> = {}) => {
    const uid = currentUserRef.current?.id;
    const scopedPersonalTasks = isAuthenticatedRef.current && uid
      ? (overrides.personalTasks ?? personalTasksRef.current).filter(
          (t: PersonalTask) => t && String(t.userId) === String(uid)
        )
      : undefined;
    return {
      issues: overrides.issues ?? issuesRef.current,
      users: overrides.users ?? usersRef.current,
      categories: overrides.categories ?? categoriesRef.current,
      tags: overrides.tags ?? tagsRef.current,
      cannedResponses: overrides.cannedResponses ?? cannedResponsesRef.current,
      generalSettings: overrides.generalSettings ?? generalSettingsRef.current,
      soundSettings: overrides.soundSettings ?? soundSettingsRef.current,
      auditLogs: (overrides.auditLogs ?? auditLogsRef.current).slice(0, 100),
      externalVendors: overrides.externalVendors ?? externalVendorsRef.current,
      slaSettings: overrides.slaSettings ?? slaSettingsRef.current,
      cabActivities: overrides.cabActivities ?? cabActivitiesRef.current,
      crisisIncidents: overrides.crisisIncidents ?? crisisIncidentsRef.current,
      epaymentJiraTickets: overrides.epaymentJiraTickets ?? epaymentJiraTicketsRef.current,
      meetRooms: overrides.meetRooms ?? meetRoomsRef.current,
      managedIssues: overrides.managedIssues ?? managedIssuesRef.current,
      savedPresentations: overrides.savedPresentations ?? savedPresentationsRef.current,
      ...(scopedPersonalTasks !== undefined ? { personalTasks: scopedPersonalTasks } : {}),
      deletedIssueIds: Array.from(deletedIssueIdsRef.current),
      deletedUserIds: Array.from(deletedUserIdsRef.current),
      notifications: (overrides.notifications ?? notificationsRef.current).slice(0, 50),
      senderId: realtimeHub.getClientInstanceId(),
      actor: currentUserRef.current?.name || 'عضو في الفريق',
    };
  };

  const syncFullStateToServer = async (overrides: Record<string, any> = {}) => {
    const hasExplicitOverrides = Object.keys(overrides).length > 0;
    if (hasExplicitOverrides && pendingAutoSaveTimersRef.current.server) {
      clearTimeout(pendingAutoSaveTimersRef.current.server);
      pendingAutoSaveTimersRef.current.server = undefined;
    }

    const payload = buildFullSyncPayload(overrides);
    const fingerprint = computeSyncFingerprint(payload);
    if (!hasExplicitOverrides && fingerprint === lastSyncedStateFingerprintRef.current) {
      try {
        localStorage.removeItem(STORAGE_KEY + '_PENDING_SYNC');
      } catch {}
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY + '_PENDING_SYNC', '1');
    } catch {}

    if (isRateLimitPaused()) {
      return;
    }

    try {
      setCloudAutoSyncState((prev) => ({
        ...prev,
        phase: prev.autoSyncEnabled ? 'saving' : prev.phase,
      }));
      const res = await authFetch('/api/sync-all', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        lastSyncedStateFingerprintRef.current = fingerprint;
        const savedIso = new Date().toISOString();
        setCloudAutoSyncState((prev) => ({
          ...prev,
          lastSavedAt: savedIso,
          lastSyncLabel: new Date(savedIso).toLocaleTimeString('ar-EG'),
          phase: !prev.autoSyncEnabled
            ? 'paused'
            : prev.serverProxyActive
            ? 'pushing'
            : 'local_only',
        }));
        try {
          localStorage.removeItem(STORAGE_KEY + '_PENDING_SYNC');
        } catch {}
      }
    } catch {
      // Keep _PENDING_SYNC flag so next open/sync retries automatically
      setCloudAutoSyncState((prev) => ({
        ...prev,
        phase: prev.autoSyncEnabled ? 'error' : 'paused',
        error: 'تعذر الحفظ المؤقت على الخادم — ستتم إعادة المحاولة تلقائياً.',
      }));
    }
  };

  const applyAuthoritativeServerState = (serverState: any, senderId?: string) => {
    if (!serverState) return;
    if (senderId && senderId === realtimeHub.getClientInstanceId()) {
      hasAppliedInitialServerStateRef.current = true;
      isHydratedRef.current = true;
      return;
    }

    isApplyingServerStateRef.current = true;
    try {
      let hasPendingLocal = false;
      try {
        hasPendingLocal = localStorage.getItem(STORAGE_KEY + '_PENDING_SYNC') === '1';
      } catch {}

      if (Array.isArray(serverState.deletedIssueIds)) {
        serverState.deletedIssueIds.forEach((id: string) => deletedIssueIdsRef.current.add(id));
        try {
          localStorage.setItem(
            STORAGE_KEY + '_DELETED_ISSUE_IDS',
            JSON.stringify(Array.from(deletedIssueIdsRef.current))
          );
        } catch {}
      }

      if (Array.isArray(serverState.deletedUserIds)) {
        serverState.deletedUserIds.forEach((id: string) => deletedUserIdsRef.current.add(id));
        try {
          localStorage.setItem(
            STORAGE_KEY + '_DELETED_USER_IDS',
            JSON.stringify(Array.from(deletedUserIdsRef.current))
          );
        } catch {}
      }

      // If this browser closed with unconfirmed local changes (_PENDING_SYNC === '1') before initial sync,
      // merge tickets/users cleanly and push all unconfirmed local state back to the server instead of reverting them.
      const preserveLocalPending = !hasAppliedInitialServerStateRef.current && hasPendingLocal;

      // Always merge server users so a new account created on another browser is immediately visible even if local sync is pending
      if (Array.isArray(serverState.users) && serverState.users.length > 0) {
        const deletedUsers = deletedUserIdsRef.current;
        if (preserveLocalPending) {
          const mergedUsersMap = new Map<string, AppUser>();
          for (const su of serverState.users) {
            if (su?.id && !deletedUsers.has(su.id)) mergedUsersMap.set(su.id, su);
          }
          for (const lu of usersRef.current) {
            if (lu?.id && !deletedUsers.has(lu.id)) mergedUsersMap.set(lu.id, lu);
          }
          const mergedUsers = Array.from(mergedUsersMap.values());
          usersRef.current = mergedUsers;
          setUsers(mergedUsers);
          try {
            localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(mergedUsers));
          } catch {}
        } else {
          const validUsers = serverState.users.filter((u: AppUser) => u?.id && !deletedUsers.has(u.id));
          if (validUsers.length > 0) {
            usersRef.current = validUsers;
            setUsers(validUsers);
            try {
              localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(validUsers));
            } catch {}
            const updatedSelf = validUsers.find((u: AppUser) => u.id === currentUserRef.current?.id);
            if (updatedSelf) {
              setCurrentUser(updatedSelf);
            }
          }
        }
      }

      if (Array.isArray(serverState.notifications)) {
        serverState.notifications.forEach((n: any) => {
          if (n?.id && String(n.id).startsWith('alert-')) {
            seenTeamAlertIdsRef.current.add(n.id);
          }
        });
        if (!preserveLocalPending || serverState.notifications.length > 0) {
          notificationsRef.current = serverState.notifications;
          setNotifications(serverState.notifications);
          try {
            localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', JSON.stringify(serverState.notifications));
          } catch {}
        }
      }

      if (!isSupabaseSyncActive() && Array.isArray(serverState.issues)) {
        const serverValid = serverState.issues.filter((i: any) => !deletedIssueIdsRef.current.has(i.id));
        const localValid = (issuesRef.current || []).filter((i: any) => !deletedIssueIdsRef.current.has(i.id));

        if (serverState.isSeeded === false && serverValid.length === 0 && localValid.length > 0) {
          syncFullStateToServer({ issues: localValid });
        } else if (preserveLocalPending && localValid.length > 0) {
          const mergedMap = new Map<string, Issue>();
          serverValid.forEach((item: Issue) => mergedMap.set(item.id, item));
          localValid.forEach((item: Issue) => mergedMap.set(item.id, item));
          const mergedIssues = Array.from(mergedMap.values());
          issuesRef.current = mergedIssues;
          setIssues(mergedIssues);
          try {
            localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(mergedIssues));
          } catch {}
          syncFullStateToServer({ issues: mergedIssues });
        } else if (!preserveLocalPending) {
          issuesRef.current = serverValid;
          setIssues(serverValid);
          try {
            localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(serverValid));
          } catch {}
        }
      }

      if (!preserveLocalPending) {
        if (Array.isArray(serverState.categories) && serverState.categories.length > 0) {
          categoriesRef.current = serverState.categories;
          setCategories(serverState.categories);
          try {
            localStorage.setItem(STORAGE_KEY + '_CATEGORIES', JSON.stringify(serverState.categories));
          } catch {}
        }
        if (Array.isArray(serverState.tags) && serverState.tags.length > 0) {
          tagsRef.current = serverState.tags;
          setTags(serverState.tags);
          try {
            localStorage.setItem(STORAGE_KEY + '_TAGS', JSON.stringify(serverState.tags));
          } catch {}
        }
        if (Array.isArray(serverState.cannedResponses) && serverState.cannedResponses.length > 0) {
          cannedResponsesRef.current = serverState.cannedResponses;
          setCannedResponses(serverState.cannedResponses);
          try {
            localStorage.setItem(STORAGE_KEY + '_CANNED', JSON.stringify(serverState.cannedResponses));
          } catch {}
        }
        if (serverState.generalSettings) {
          const normalized = normalizeLegacyBranding(serverState.generalSettings);
          generalSettingsRef.current = normalized;
          setGeneralSettings(normalized);
          try {
            localStorage.setItem(STORAGE_KEY + '_GENERAL', JSON.stringify(normalized));
          } catch {}
        }
        if (serverState.soundSettings) {
          soundSettingsRef.current = serverState.soundSettings;
          setSoundSettings(serverState.soundSettings);
          try {
            localStorage.setItem(STORAGE_KEY + '_SOUND', JSON.stringify(serverState.soundSettings));
          } catch {}
        }
        if (Array.isArray(serverState.auditLogs) && serverState.auditLogs.length > 0) {
          auditLogsRef.current = serverState.auditLogs;
          setAuditLogs(serverState.auditLogs);
          try {
            localStorage.setItem(STORAGE_KEY + '_AUDIT', JSON.stringify(serverState.auditLogs));
          } catch {}
        }
        if (Array.isArray(serverState.cabActivities)) {
          if (hasAppliedInitialServerStateRef.current || serverState.cabActivities.length > 0 || serverState.isSeeded) {
            cabActivitiesRef.current = serverState.cabActivities;
            setCabActivities(serverState.cabActivities);
            try {
              localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(serverState.cabActivities));
            } catch {}
          }
        }
        if (Array.isArray(serverState.externalVendors)) {
          externalVendorsRef.current = serverState.externalVendors;
          setExternalVendors(serverState.externalVendors);
          try {
            localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(serverState.externalVendors));
          } catch {}
        }
        if (serverState.slaSettings) {
          slaSettingsRef.current = serverState.slaSettings;
          setSlaSettings(serverState.slaSettings);
          try {
            localStorage.setItem(STORAGE_KEY + '_SLA_SETTINGS', JSON.stringify(serverState.slaSettings));
          } catch {}
        }
        if (Array.isArray(serverState.crisisIncidents) && (hasAppliedInitialServerStateRef.current || serverState.crisisIncidents.length > 0)) {
          crisisIncidentsRef.current = serverState.crisisIncidents;
          setCrisisIncidents(serverState.crisisIncidents);
          try {
            localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(serverState.crisisIncidents));
          } catch {}
        }
        if (Array.isArray(serverState.epaymentJiraTickets) && (hasAppliedInitialServerStateRef.current || serverState.epaymentJiraTickets.length > 0)) {
          epaymentJiraTicketsRef.current = serverState.epaymentJiraTickets;
          setEpaymentJiraTickets(serverState.epaymentJiraTickets);
          try {
            localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(serverState.epaymentJiraTickets));
          } catch {}
        }
        if (Array.isArray(serverState.meetRooms) && (hasAppliedInitialServerStateRef.current || serverState.meetRooms.length > 0)) {
          meetRoomsRef.current = serverState.meetRooms;
          setMeetRooms(serverState.meetRooms);
          try {
            localStorage.setItem('ENTERPRISE_GOOGLE_MEET_ROOMS_V1', JSON.stringify(serverState.meetRooms));
          } catch {}
        }
        if (Array.isArray(serverState.managedIssues) && serverState.managedIssues.length > 0) {
          managedIssuesRef.current = serverState.managedIssues;
          setManagedIssues(serverState.managedIssues);
          try {
            localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(serverState.managedIssues));
          } catch {}
        }
        if (Array.isArray(serverState.savedPresentations) && serverState.savedPresentations.length > 0) {
          savedPresentationsRef.current = serverState.savedPresentations;
          setSavedPresentations(serverState.savedPresentations);
          try {
            localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(serverState.savedPresentations));
          } catch {}
        }
        if (
          isAuthenticatedRef.current &&
          currentUserRef.current?.id &&
          Array.isArray(serverState.personalTasks) &&
          (hasAppliedInitialServerStateRef.current || serverState.personalTasks.length > 0)
        ) {
          const ownTasks = serverState.personalTasks.filter(
            (t: any) => t && String(t.userId) === String(currentUserRef.current.id)
          );
          personalTasksRef.current = ownTasks;
          setPersonalTasks(ownTasks);
          try {
            localStorage.setItem(getPersonalTasksStorageKey(currentUserRef.current.id), JSON.stringify(ownTasks));
          } catch {}
        }
        if (Array.isArray(serverState.scheduledReports) && (hasAppliedInitialServerStateRef.current || serverState.scheduledReports.length > 0)) {
          try {
            localStorage.setItem('ENTERPRISE_SCHEDULED_REPORTS', JSON.stringify(serverState.scheduledReports));
          } catch {}
        }
      } else if (isAuthenticatedRef.current) {
        // Flush all unconfirmed local state immediately to server (only for authenticated sessions)
        syncFullStateToServer();
      }

      if (serverState.supabaseConfig && serverState.supabaseConfig.url) {
        const oldUrl = (supabaseConfigRef.current?.url || '').trim().replace(/\/+$/, '');
        const oldKey = (supabaseConfigRef.current?.key || '').trim();
        const incomingUrl = String(serverState.supabaseConfig.url || '').trim().replace(/\/+$/, '');
        const incomingKey = String(serverState.supabaseConfig.key || '').trim();
        const sameTarget = incomingUrl === oldUrl && incomingKey === oldKey;
        const nextSupabaseConfig = sameTarget && supabaseConfigRef.current?.connected
          ? { ...serverState.supabaseConfig, url: incomingUrl, key: incomingKey, connected: true }
          : { ...serverState.supabaseConfig, url: incomingUrl, key: incomingKey };
        setSupabaseConfig(nextSupabaseConfig);
        try {
          localStorage.setItem(STORAGE_KEY + '_SUPABASE', JSON.stringify(nextSupabaseConfig));
        } catch {}
        if (!sameTarget && oldUrl && incomingUrl) {
          setTimeout(() => {
            window.location.reload();
          }, 500);
        }
      }

      hasAppliedInitialServerStateRef.current = true;
      isHydratedRef.current = true;
      suppressAutoSyncUntilRef.current = Date.now() + 2000;
      if (!preserveLocalPending) {
        const fp = computeSyncFingerprint(buildFullSyncPayload());
        lastSyncedStateFingerprintRef.current = fp;
        lastSupabaseSyncedFingerprintRef.current = fp;
        try {
          localStorage.removeItem(STORAGE_KEY + '_PENDING_SYNC');
        } catch {}
      }
    } finally {
      setTimeout(() => {
        isApplyingServerStateRef.current = false;
      }, 250);
    }
  };

  const saveDeletedIssueIds = (idsSet: Set<string>) => {
    try {
      const arr = Array.from(idsSet);
      localStorage.setItem(STORAGE_KEY + '_DELETED_ISSUE_IDS', JSON.stringify(arr));
      if (supabaseRef.current && isSupabaseSyncActive()) {
        Promise.resolve(
          supabaseRef.current.from('system_cloud_store').upsert(
            [{ key: 'deleted_issue_ids', data: arr, updated_at: new Date().toISOString() }],
            { onConflict: 'key' }
          )
        )
          .then(({ error }) => {
            if (error) handleSupabaseFailure(error);
          })
          .catch((err) => {
            handleSupabaseFailure(err);
          });
      }
    } catch (e) {
      console.warn('Error persisting deleted issue IDs:', e);
    }
  };

  // Save ALL core states to LocalStorage synchronously on every change (only when authenticated)
  useEffect(() => {
    if (!isAuthenticated) return;
    try {
      localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(issues));
    } catch (e) {
      console.warn('LocalStorage Quota Warning (Issues)', e);
    }
  }, [issues, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    try { localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(users)); } catch {}
  }, [users, isAuthenticated]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '_CATEGORIES', JSON.stringify(categories)); } catch {}
  }, [categories]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '_TAGS', JSON.stringify(tags)); } catch {}
  }, [tags]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '_CANNED', JSON.stringify(cannedResponses)); } catch {}
  }, [cannedResponses]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '_GENERAL', JSON.stringify(generalSettings)); } catch {}
  }, [generalSettings]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '_SOUND', JSON.stringify(soundSettings)); } catch {}
  }, [soundSettings]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '_AUDIT', JSON.stringify(auditLogs.slice(0, 100))); } catch {}
  }, [auditLogs]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(externalVendors)); } catch {}
  }, [externalVendors]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '_SLA_SETTINGS', JSON.stringify(slaSettings)); } catch {}
  }, [slaSettings]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '_SUPABASE', JSON.stringify(supabaseConfig)); } catch {}
  }, [supabaseConfig]);

  // Continuous Local Server + Supabase Auto-Save
  // Guarantees every change across tickets, users, settings, CAB, issue-mgmt & presentations persists on disk before page close
  useEffect(() => {
    if (
      !isHydratedRef.current ||
      isApplyingServerStateRef.current ||
      !isAuthenticatedRef.current ||
      Date.now() < suppressAutoSyncUntilRef.current
    ) {
      return;
    }

    const currentFp = computeSyncFingerprint(buildFullSyncPayload());
    if (
      currentFp === lastSyncedStateFingerprintRef.current &&
      currentFp === lastSupabaseSyncedFingerprintRef.current
    ) {
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY + '_PENDING_SYNC', '1');
    } catch {}

    const serverTimer = setTimeout(() => {
      pendingAutoSaveTimersRef.current.server = undefined;
      syncFullStateToServer();
    }, 1200);
    pendingAutoSaveTimersRef.current.server = serverTimer;

    const supabaseTimer = setTimeout(async () => {
      pendingAutoSaveTimersRef.current.supabase = undefined;
      try {
        if (supabaseConfigRef.current?.autoSyncEnabled === false) return;
        // When server-side proxy is active, syncFullStateToServer() already triggers
        // an automatic debounced full push to all Supabase tables on the server.
        if (supabaseServerProxyActiveRef.current) return;
        if (
          !isRateLimitPaused() &&
          supabaseRef.current &&
          isSupabaseUrlReachable(supabaseConfigRef.current?.url)
        ) {
          const fpNow = computeSyncFingerprint(buildFullSyncPayload());
          if (fpNow !== lastSupabaseSyncedFingerprintRef.current) {
            await handleSyncSupabaseNow(true);
            lastSupabaseSyncedFingerprintRef.current = fpNow;
          }
        }
      } catch (err) {
        handleSupabaseFailure(err);
      }
    }, 2500);
    pendingAutoSaveTimersRef.current.supabase = supabaseTimer;

    return () => {
      clearTimeout(serverTimer);
      clearTimeout(supabaseTimer);
      pendingAutoSaveTimersRef.current.server = undefined;
      pendingAutoSaveTimersRef.current.supabase = undefined;
    };
  }, [
    issues,
    users,
    categories,
    tags,
    cannedResponses,
    generalSettings,
    soundSettings,
    externalVendors,
    slaSettings,
    cabActivities,
    crisisIncidents,
    epaymentJiraTickets,
    managedIssues,
    savedPresentations,
    personalTasks,
  ]);

  // Flush any unconfirmed local state immediately via sendBeacon when tab/browser closes or hides
  useEffect(() => {
    const flushOnUnload = () => {
      if (!isHydratedRef.current || !isAuthenticatedRef.current || isRateLimitPaused()) return;
      try {
        if (localStorage.getItem(STORAGE_KEY + '_PENDING_SYNC') === '1') {
          const unloadPayload = { ...buildFullSyncPayload(), skipBroadcast: true };
          delete (unloadPayload as any).personalTasks;
          const payloadStr = JSON.stringify(unloadPayload);
          if (typeof fetch === 'function' && getSessionToken()) {
            authFetch('/api/sync-all', {
              method: 'POST',
              keepalive: true,
              headers: { 'Content-Type': 'application/json' },
              body: payloadStr,
            }).catch(() => {});
          }
        }
      } catch {}
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushOnUnload();
    };
    window.addEventListener('pagehide', flushOnUnload);
    window.addEventListener('beforeunload', flushOnUnload);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushOnUnload);
      window.removeEventListener('beforeunload', flushOnUnload);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Initialize Supabase channel only after authentication & health check
  useEffect(() => {
    if (!isAuthenticated) return;
    const isInitialMount = !hasMountedSupabaseConfigRef.current;
    hasMountedSupabaseConfigRef.current = true;

    const timer = setTimeout(async () => {
      try {
        const health = await getCachedServerHealth();
        if (health) {
          if (health.supabaseReachable === false && (!health.supabaseUrl || health.supabaseUrl === supabaseConfigRef.current?.url)) {
            markSupabaseUrlUnreachable(supabaseConfigRef.current?.url);
            setSupabaseConfig((prev) => (prev.connected ? { ...prev, connected: false } : prev));
            return;
          }
          if (health.supabaseReachable) {
            realtimeHub.initSupabaseChannel();
          }
        }
      } catch {}
      if (!isInitialMount) {
        handlePullSupabaseNow(true);
      }
    }, isInitialMount ? 600 : 250);
    return () => clearTimeout(timer);
  }, [isAuthenticated, supabaseConfig.url, supabaseConfig.key, getCachedServerHealth]);

  const mapSingleRowToUser = (row: any): AppUser => {
    return {
      id: row.id,
      name: row.name || 'مستخدم جديد',
      username: row.username || row.email?.split('@')[0] || 'user',
      email: row.email || '',
      role: row.role || 'Agent',
      department: row.department || 'الدعم الفني',
      avatar: row.avatar || row.avatar_url || `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces`,
      permissions: Array.isArray(row.permissions) ? row.permissions : [],
      password: row.password || getDefaultPasswordForRole(row.role),
    };
  };

  const mapSingleRowToCab = (row: any): CabBusinessActivity => {
    return {
      id: row.id,
      activityName: row.activity_name || row.activityName || 'نشاط صيانة',
      scope: row.scope || '',
      impactedServices: row.impacted_services || row.impactedServices || '',
      serviceImpact: row.service_impact || row.serviceImpact || '',
      stopServiceTargetSystem: row.stop_service_target_system || row.stopServiceTargetSystem || 'No',
      stoppedSystemName: row.stopped_system_name || row.stoppedSystemName || '',
      downtimeRequired: row.downtime_required || row.downtimeRequired || 'No',
      date: row.date || '',
      startTime: row.start_time || row.startTime || '',
      endTime: row.end_time || row.endTime || '',
      maintenanceWindow: row.maintenance_window || row.maintenanceWindow || '',
      requestor: row.requestor || '',
      tpm: row.tpm || '',
      changeManagement: row.change_management || row.changeManagement || 'IT Change Management',
      status: row.status || 'Pending Approval',
      riskLevel: row.risk_level || row.riskLevel || 'Low',
      rollbackPlan: row.rollback_plan || row.rollbackPlan || '',
      rollbackReason: row.rollback_reason || row.rollbackReason || '',
      comments: row.comments || [],
      auditTrail: row.audit_trail || row.auditTrail || [],
      createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    };
  };

  const mapSingleRowToCrisis = (row: any): CrisisIncident => {
    return {
      id: row.id,
      sender: row.sender || 'Tech-IM',
      systemAffected: row.system_affected || row.systemAffected || 'Unknown',
      startTime: row.start_time || row.startTime || '',
      closureTime: row.closure_time || row.closureTime || '',
      impact: row.impact || '',
      description: row.description || '',
      rootCause: row.root_cause || row.rootCause || '',
      owner: row.owner || '',
      status: row.status || 'Open',
      severity: row.severity || undefined,
      notes: row.notes || undefined,
      createdBy: row.created_by || row.createdBy || undefined,
      closedBy: row.closed_by || row.closedBy || undefined,
      createdAt: row.created_at || row.createdAt || new Date().toISOString(),
      updatedAt: row.updated_at || row.updatedAt || undefined,
    };
  };

  const mapSingleRowToPersonalTask = (row: any): PersonalTask => {
    return {
      id: row.id,
      userId: row.user_id || row.userId || '',
      userName: row.user_name || row.userName || undefined,
      dateKey: row.date_key || row.dateKey || '',
      bucket: row.bucket || 'new',
      title: row.title || '',
      notes: row.notes || undefined,
      priority: row.priority || 'Normal',
      waitingOn: row.waiting_on || row.waitingOn || undefined,
      followUpAt: row.follow_up_at || row.followUpAt || undefined,
      followUpDateTime: row.follow_up_date_time || row.followUpDateTime || undefined,
      reminderTriggeredAt: row.reminder_triggered_at || row.reminderTriggeredAt || undefined,
      reminderDismissed: Boolean(row.reminder_dismissed ?? row.reminderDismissed),
      linkedTicketId: row.linked_ticket_id || row.linkedTicketId || undefined,
      completedAt: row.completed_at || row.completedAt || undefined,
      createdAt: row.created_at || row.createdAt || new Date().toISOString(),
      updatedAt: row.updated_at || row.updatedAt || new Date().toISOString(),
    };
  };

  const handleIssueRealtime = (payload: any) => {
    console.log('[Realtime Event Received - issues]:', payload);
    if (payload.eventType === 'INSERT' && payload.new) {
      const incoming = mapSingleRowToIssue(payload.new);
      if (deletedIssueIdsRef.current.has(incoming.id)) return;
      setIssues((prev) => {
        if (prev.some((item) => item.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });

      // Play sound and show toast
      setLiveToast({
        id: `toast-${Date.now()}`,
        title: `تذكرة جديدة واردة الآن [${incoming.id}] 🚀`,
        desc: `للعميل: ${incoming.client || 'عميل'} • الأولوية: ${incoming.priority}`,
        ticketId: incoming.id,
        author: incoming.owner || 'زميل في الفريق',
      });
      
      addNotification(
        `تذكرة جديدة [${incoming.id}] 📢`,
        `تم تسجيل بلاغ جديد للعميل ${incoming.client}`,
        incoming.id,
        'info'
      );
      
      if (!soundSettingsRef.current.muted) {
        try {
          const soundUrl = soundSettingsRef.current.customNotificationUrl || soundSettingsRef.current.alarmUrl;
          if (soundUrl) {
            const sound = new Audio(soundUrl);
            sound.volume = soundSettingsRef.current.volume || 0.8;
            sound.play().catch(() => {});
          }
        } catch {}
      }
    } else if (payload.eventType === 'UPDATE' && payload.new) {
      const updated = mapSingleRowToIssue(payload.new);
      setIssues((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (detailIssueRef.current && detailIssueRef.current.id === updated.id) {
        setDetailIssue(updated);
      }
    } else if (payload.eventType === 'DELETE' && payload.old) {
      const oldRow = payload.old;
      if (oldRow && oldRow.id) {
        deletedIssueIdsRef.current.add(oldRow.id);
        saveDeletedIssueIds(deletedIssueIdsRef.current);
        setIssues((prev) => prev.filter((item) => item.id !== oldRow.id));
        if (detailIssueRef.current?.id === oldRow.id) {
          setShowDetailsModal(false);
          setDetailIssue(null);
        }
      }
    }
  };

  const handleUserRealtime = (payload: any) => {
    console.log('[Realtime Event Received - app_users]:', payload);
    if (payload.eventType === 'INSERT' && payload.new) {
      const incoming = mapSingleRowToUser(payload.new);
      setUsers((prev) => {
        if (prev.some((item) => item.id === incoming.id)) return prev;
        return [...prev, incoming];
      });
    } else if (payload.eventType === 'UPDATE' && payload.new) {
      const updated = mapSingleRowToUser(payload.new);
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } else if (payload.eventType === 'DELETE' && payload.old) {
      const oldRow = payload.old;
      if (oldRow && oldRow.id) {
        setUsers((prev) => prev.filter((item) => item.id !== oldRow.id));
      }
    }
  };

  const handleCabRealtime = (payload: any) => {
    console.log('[Realtime Event Received - cab_activities]:', payload);
    if (payload.eventType === 'INSERT' && payload.new) {
      const incoming = mapSingleRowToCab(payload.new);
      setCabActivities((prev) => {
        if (prev.some((item) => item.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });
    } else if (payload.eventType === 'UPDATE' && payload.new) {
      const updated = mapSingleRowToCab(payload.new);
      setCabActivities((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } else if (payload.eventType === 'DELETE' && payload.old) {
      const oldRow = payload.old;
      if (oldRow && oldRow.id) {
        setCabActivities((prev) => prev.filter((item) => item.id !== oldRow.id));
      }
    }
  };

  const handleCrisisRealtime = (payload: any) => {
    console.log('[Realtime Event Received - crisis_incidents]:', payload);
    if (payload.eventType === 'INSERT' && payload.new) {
      const incoming = mapSingleRowToCrisis(payload.new);
      setCrisisIncidents((prev) => {
        if (prev.some((item) => item.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });
    } else if (payload.eventType === 'UPDATE' && payload.new) {
      const updated = mapSingleRowToCrisis(payload.new);
      setCrisisIncidents((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } else if (payload.eventType === 'DELETE' && payload.old) {
      const oldRow = payload.old;
      if (oldRow && oldRow.id) {
        setCrisisIncidents((prev) => prev.filter((item) => item.id !== oldRow.id));
      }
    }
  };

  const handlePersonalTaskRealtime = (payload: any) => {
    if (!isAuthenticatedRef.current || !currentUserRef.current?.id) return;
    const uid = String(currentUserRef.current.id);
    if (payload.eventType === 'INSERT' && payload.new) {
      const incoming = mapSingleRowToPersonalTask(payload.new);
      if (String(incoming.userId) !== uid) return;
      setPersonalTasks((prev) => {
        if (prev.some((item) => item.id === incoming.id)) return prev;
        const next = [incoming, ...prev.filter((item) => String(item.userId) === uid)];
        personalTasksRef.current = next;
        try {
          localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(next));
        } catch {}
        return next;
      });
    } else if (payload.eventType === 'UPDATE' && payload.new) {
      const updated = mapSingleRowToPersonalTask(payload.new);
      if (String(updated.userId) !== uid) return;
      setPersonalTasks((prev) => {
        const ownPrev = prev.filter((item) => String(item.userId) === uid);
        const exists = ownPrev.some((item) => item.id === updated.id);
        const next = exists
          ? ownPrev.map((item) => (item.id === updated.id ? updated : item))
          : [updated, ...ownPrev];
        personalTasksRef.current = next;
        try {
          localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(next));
        } catch {}
        return next;
      });
    } else if (payload.eventType === 'DELETE' && payload.old) {
      const oldRow = payload.old;
      if (oldRow && oldRow.id) {
        setPersonalTasks((prev) => {
          const next = prev.filter((item) => item.id !== oldRow.id && String(item.userId) === uid);
          personalTasksRef.current = next;
          try {
            localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(next));
          } catch {}
          return next;
        });
      }
    }
  };

  const handleAuditRealtime = (payload: any) => {
    console.log('[Realtime Event Received - audit_logs]:', payload);
    if (payload.eventType === 'INSERT' && payload.new) {
      const newLog = payload.new;
      setAuditLogs((prev) => {
        if (prev.some((l) => l.id === newLog.id)) return prev;
        return [newLog, ...prev.slice(0, 99)];
      });
    }
  };

  const handleStoreRealtime = (payload: any) => {
    console.log('[Realtime Event Received - system_cloud_store]:', payload);
    if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && payload.new) {
      const { key, data } = payload.new;
      if (key === 'categories' && Array.isArray(data)) {
        if (JSON.stringify(categoriesRef.current) !== JSON.stringify(data)) {
          setCategories(data);
        }
      } else if (key === 'tags' && Array.isArray(data)) {
        if (JSON.stringify(tagsRef.current) !== JSON.stringify(data)) {
          setTags(data);
        }
      } else if (key === 'canned_responses' && Array.isArray(data)) {
        if (JSON.stringify(cannedResponsesRef.current) !== JSON.stringify(data)) {
          setCannedResponses(data);
        }
      } else if (key === 'general_settings' && data && typeof data === 'object') {
        const normalized = normalizeLegacyBranding(data as GeneralSettings);
        if (JSON.stringify(generalSettingsRef.current) !== JSON.stringify(normalized)) {
          setGeneralSettings(normalized);
        }
      } else if (key === 'sound_settings' && data && typeof data === 'object') {
        if (JSON.stringify(soundSettingsRef.current) !== JSON.stringify(data)) {
          setSoundSettings(data);
        }
      } else if (key === 'audit_logs' && Array.isArray(data)) {
        if (JSON.stringify(auditLogsRef.current) !== JSON.stringify(data)) {
          setAuditLogs(data);
        }
      } else if (key === 'external_vendors' && Array.isArray(data)) {
        if (JSON.stringify(externalVendorsRef.current) !== JSON.stringify(data)) {
          setExternalVendors(data);
        }
      } else if (key === 'sla_settings' && data && typeof data === 'object') {
        if (JSON.stringify(slaSettingsRef.current) !== JSON.stringify(data)) {
          setSlaSettings(data);
        }
      }
    }
  };

  // Supabase Realtime DB Changes Subscription for all tables
  useEffect(() => {
    const client = supabase;
    if (!client || !supabaseConfig.connected || !isSupabaseUrlReachable(supabaseConfig.url)) {
      return;
    }

    let cancelled = false;
    let activeChannel: ReturnType<typeof client.channel> | null = null;

    const startRealtimeSubscription = async () => {
      try {
        const health = await getCachedServerHealth();
        if (cancelled) return;
        if (health && health.supabaseReachable === false) {
          markSupabaseUrlUnreachable(supabaseConfig.url);
          return;
        }
      } catch {}

      if (cancelled || !isSupabaseUrlReachable(supabaseConfig.url)) return;

      activeChannel = client
        .channel('system:global_sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'issues' },
          (payload) => handleIssueRealtime(payload)
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'app_users' },
          (payload) => handleUserRealtime(payload)
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'cab_activities' },
          (payload) => handleCabRealtime(payload)
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'crisis_incidents' },
          (payload) => handleCrisisRealtime(payload)
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'personal_tasks' },
          (payload) => handlePersonalTaskRealtime(payload)
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'audit_logs' },
          (payload) => handleAuditRealtime(payload)
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'system_cloud_store' },
          (payload) => handleStoreRealtime(payload)
        )
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            markSupabaseUrlUnreachable(supabaseConfig.url);
            if (activeChannel) {
              try {
                client.removeChannel(activeChannel);
              } catch {}
              activeChannel = null;
            }
          }
        });
    };

    startRealtimeSubscription();

    return () => {
      cancelled = true;
      if (activeChannel) {
        try {
          client.removeChannel(activeChannel);
        } catch {}
        activeChannel = null;
      }
    };
  }, [supabaseConfig.url, supabaseConfig.key, supabaseConfig.connected]);

  // Accurate stopwatch ticker that triggers synchronized second updates across all running tickets
  const [, setGlobalTimerTick] = useState(0);
  useEffect(() => {
    const hasRunning = issues.some((i) => i.isWorkingNow && i.status !== 'Resolved' && i.status !== 'Closed');
    if (!hasRunning) return;
    const timer = setInterval(() => {
      setGlobalTimerTick((t) => (t + 1) % 1000000);
    }, 1000);

    return () => clearInterval(timer);
  }, [issues]);

  const mapSingleRowToIssue = (row: any): Issue => {
    const desc = row.desc_text || row.desc || row.description || row.title || '';
    return {
      id: row.id,
      client: row.client || 'عميل',
      clientEmail: row.client_email || row.clientEmail || undefined,
      clientPhone: row.client_phone || row.clientPhone || undefined,
      tag: row.tag || 'VIP Client',
      type: row.type || 'تقني / Technical',
      desc: desc,
      assigned: row.assigned || 'فريق الدعم',
      owner: row.owner || 'محمد علي',
      priority: (row.priority as Priority) || 'Medium',
      status: (row.status as IssueStatus) || 'Open',
      workTime: row.worktime ?? row.workTime ?? 0,
      isWorkingNow: row.is_working_now ?? row.isWorkingNow ?? false,
      activeWorker: row.active_worker || row.activeWorker || undefined,
      timerStartedAt: row.timer_started_at || row.timerStartedAt || undefined,
      csat: row.csat ?? 5,
      createdAt: row.created_at || row.createdAt || new Date().toISOString(),
      dueDate: row.due_date || row.dueDate || new Date().toISOString(),
      timeline: Array.isArray(row.timeline) ? row.timeline : [],
      comments: Array.isArray(row.comments) ? row.comments : [],
      resolutionReason: row.resolution_reason || row.resolutionReason || undefined,
      resolvedAt: row.resolved_at || row.resolvedAt || undefined,
      attachment: row.attachment || undefined,
      isExternalOwner: row.is_external_owner ?? row.isExternalOwner ?? false,
      externalOwnerDetails: row.external_owner_details || row.externalOwnerDetails || undefined,
      mergedIntoTicketId: row.merged_into_ticket_id || row.mergedIntoTicketId || undefined,
      mergedTicketIds: Array.isArray(row.merged_ticket_ids) ? row.merged_ticket_ids : (Array.isArray(row.mergedTicketIds) ? row.mergedTicketIds : []),
      clientNotes: row.client_notes || row.clientNotes || undefined,
      slaPaused: row.sla_paused ?? row.slaPaused ?? false,
      slaPausedReason: row.sla_paused_reason || row.slaPausedReason || undefined,
      slaPausedAt: row.sla_paused_at || row.slaPausedAt || undefined,
      slaExtendedHours: row.sla_extended_hours ?? row.slaExtendedHours ?? 0,
      slaExtensionReason: row.sla_extension_reason || row.slaExtensionReason || undefined,
      submittedByClient: row.submitted_by_client ?? row.submittedByClient ?? false,
    };
  };

  // Authenticated workspace hydration (runs after verifying session token, never pre-login)
  const hydrateAuthenticatedWorkspace = useCallback(async () => {
    if (!isAuthenticatedRef.current || !getSessionToken()) return;
    try {
      const shouldSkipSupabase = !isSupabaseUrlReachable(supabaseConfigRef.current?.url);

      if (shouldSkipSupabase) {
        if (!hasAppliedInitialServerStateRef.current) {
          const srvRes = await authFetch('/api/state').catch(() => null);
          if (srvRes?.status === 401) {
            clearSessionToken();
            isAuthenticatedRef.current = false;
            setIsAuthenticated(false);
            try { sessionStorage.removeItem(STORAGE_KEY + '_IS_AUTHENTICATED'); } catch {}
            return;
          }
          if (srvRes && srvRes.ok && isAuthenticatedRef.current) {
            const srvData = await srvRes.json().catch(() => null);
            if (srvData) {
              applyAuthoritativeServerState(srvData.state || srvData);
            }
          }
        }
        return;
      }

      const client = supabase;

      // Fetch direct Supabase tables in parallel
      const [sbIssuesRes, sbUsersRes, sbCabRes, sbCrisisRes, sbJiraRes, sbManagedRes, sbPresRes, sbStoreRes] = await Promise.all([
        Promise.resolve(client.from('issues').select('*').order('created_at', { ascending: false })).catch(() => null),
        Promise.resolve(client.from('app_users').select('*')).catch(() => null),
        Promise.resolve(client.from('cab_activities').select('*')).catch(() => null),
        Promise.resolve(client.from('crisis_incidents').select('*')).catch(() => null),
        Promise.resolve(client.from('epayment_jira_tickets').select('*')).catch(() => null),
        Promise.resolve(client.from('managed_issues').select('*')).catch(() => null),
        Promise.resolve(client.from('saved_presentations').select('*')).catch(() => null),
        Promise.resolve(client.from('system_cloud_store').select('*')).catch(() => null),
      ]);

      if (!isAuthenticatedRef.current) return;

      // 0. Extract deleted tombstones from system_cloud_store if present
      if (sbStoreRes && !sbStoreRes.error && Array.isArray(sbStoreRes.data)) {
        const tombstonesRow = sbStoreRes.data.find((r: any) => r.key === 'deleted_issue_ids');
        if (tombstonesRow && Array.isArray(tombstonesRow.data)) {
          tombstonesRow.data.forEach((id: string) => deletedIssueIdsRef.current.add(id));
          try {
            localStorage.setItem(
              STORAGE_KEY + '_DELETED_ISSUE_IDS',
              JSON.stringify(Array.from(deletedIssueIdsRef.current))
            );
          } catch {}
        }
        const userTombstonesRow = sbStoreRes.data.find((r: any) => r.key === 'deleted_user_ids');
        if (userTombstonesRow && Array.isArray(userTombstonesRow.data)) {
          userTombstonesRow.data.forEach((id: string) => deletedUserIdsRef.current.add(id));
          try {
            localStorage.setItem(
              STORAGE_KEY + '_DELETED_USER_IDS',
              JSON.stringify(Array.from(deletedUserIdsRef.current))
            );
          } catch {}
        }
      }

      // 1. Issues: fetch records and map explicitly
      if (sbIssuesRes) {
        if (sbIssuesRes.error) {
          if (!handleSupabaseFailure(sbIssuesRes.error)) {
            console.warn('Supabase Fetch Notice:', sbIssuesRes.error.message || sbIssuesRes.error);
          }
        } else if (Array.isArray(sbIssuesRes.data)) {
          const validRows = sbIssuesRes.data.filter((row: any) => !deletedIssueIdsRef.current.has(row.id));
          if (validRows.length > 0) {
            const mappedIssues: Issue[] = validRows.map(mapSingleRowToIssue);
            issuesRef.current = mappedIssues;
            setIssues(mappedIssues);
            try {
              localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(mappedIssues));
            } catch {}
          }
        }
      }

      // 2. Users: merge live Supabase users while respecting deletedUserIds
      let loadedUsersFromSupabase = false;
      if (sbUsersRes && !sbUsersRes.error && Array.isArray(sbUsersRes.data) && sbUsersRes.data.length > 0) {
        const mappedUsers: AppUser[] = sbUsersRes.data
          .filter((row: any) => row?.id && !deletedUserIdsRef.current.has(row.id))
          .map((row: any) => ({
            id: row.id,
            name: row.name,
            username: row.username,
            email: row.email,
            role: row.role,
            department: row.department,
            avatar: row.avatar || `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces`,
            permissions: Array.isArray(row.permissions) ? row.permissions : [],
            password: row.password || getDefaultPasswordForRole(row.role),
          }));
        if (mappedUsers.length > 0) {
          const mergedMap = new Map<string, AppUser>();
          for (const u of usersRef.current) {
            if (u?.id && !deletedUserIdsRef.current.has(u.id)) mergedMap.set(u.id, u);
          }
          for (const u of mappedUsers) {
            mergedMap.set(u.id, u);
          }
          const nextUsers = Array.from(mergedMap.values());
          usersRef.current = nextUsers;
          setUsers(nextUsers);
          try {
            localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(nextUsers));
          } catch {}
          loadedUsersFromSupabase = true;
        }
      }

      // Always fall back to local server state when Supabase didn't return users or failed
      if (!loadedUsersFromSupabase && !hasAppliedInitialServerStateRef.current) {
        const srvRes = await authFetch('/api/state').catch(() => null);
        if (srvRes?.status === 401) {
          clearSessionToken();
          isAuthenticatedRef.current = false;
          setIsAuthenticated(false);
          try { sessionStorage.removeItem(STORAGE_KEY + '_IS_AUTHENTICATED'); } catch {}
          return;
        }
        if (srvRes && srvRes.ok && isAuthenticatedRef.current) {
          const srvData = await srvRes.json().catch(() => null);
          if (srvData) {
            applyAuthoritativeServerState(srvData.state || srvData);
          }
        }
      }

      // 3. CAB Activities: prefer live Supabase if available
      if (sbCabRes && Array.isArray(sbCabRes.data) && sbCabRes.data.length > 0) {
        const mappedCab: CabBusinessActivity[] = sbCabRes.data.map((row: any) => ({
          id: row.id,
          activityName: row.activity_name || row.activityName || 'نشاط صيانة',
          scope: row.scope,
          impactedServices: row.impacted_services || row.impactedServices,
          serviceImpact: row.service_impact || row.serviceImpact,
          stopServiceTargetSystem: row.stop_service_target_system || row.stopServiceTargetSystem,
          stoppedSystemName: row.stopped_system_name || row.stoppedSystemName,
          downtimeRequired: row.downtime_required || row.downtimeRequired || 'No',
          date: row.date,
          startTime: row.start_time || row.startTime,
          endTime: row.end_time || row.endTime,
          maintenanceWindow: row.maintenance_window || row.maintenanceWindow,
          requestor: row.requestor,
          tpm: row.tpm,
          changeManagement: row.change_management || row.changeManagement,
          status: row.status || 'Pending Approval',
          riskLevel: row.risk_level || row.riskLevel || 'Low',
          rollbackPlan: row.rollback_plan || row.rollbackPlan,
          rollbackReason: row.rollback_reason || row.rollbackReason,
          comments: row.comments || [],
          auditTrail: row.audit_trail || row.auditTrail || [],
          createdAt: row.created_at || row.createdAt || new Date().toISOString(),
        }));
        cabActivitiesRef.current = mappedCab;
        setCabActivities(mappedCab);
        try {
          localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(mappedCab));
        } catch {}
      }

      // 3.5 Crisis Management Incidents: prefer live Supabase if available
      if (sbCrisisRes && Array.isArray(sbCrisisRes.data) && sbCrisisRes.data.length > 0) {
        const mappedCrisis: CrisisIncident[] = sbCrisisRes.data.map(mapSingleRowToCrisis);
        crisisIncidentsRef.current = mappedCrisis;
        setCrisisIncidents(mappedCrisis);
        try {
          localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(mappedCrisis));
        } catch {}
      }

      // 3.6 Dedicated Supabase tables (fallback to system_cloud_store if not created yet)
      let loadedJiraFromTable = false;
      if (sbJiraRes && !sbJiraRes.error && Array.isArray(sbJiraRes.data) && sbJiraRes.data.length > 0) {
        const mappedJira = sbJiraRes.data.map((r: any) => (r.payload && r.payload.id ? r.payload : r));
        epaymentJiraTicketsRef.current = mappedJira;
        setEpaymentJiraTickets(mappedJira);
        try { localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(mappedJira)); } catch {}
        loadedJiraFromTable = true;
      }
      let loadedManagedFromTable = false;
      if (sbManagedRes && !sbManagedRes.error && Array.isArray(sbManagedRes.data) && sbManagedRes.data.length > 0) {
        const mappedManaged = sbManagedRes.data.map((r: any) => (r.payload && r.payload.id ? r.payload : r));
        managedIssuesRef.current = mappedManaged;
        setManagedIssues(mappedManaged);
        try { localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(mappedManaged)); } catch {}
        loadedManagedFromTable = true;
      }
      let loadedPresFromTable = false;
      if (sbPresRes && !sbPresRes.error && Array.isArray(sbPresRes.data) && sbPresRes.data.length > 0) {
        const mappedPres = sbPresRes.data.map((r: any) => (r.payload && r.payload.id ? r.payload : r));
        savedPresentationsRef.current = mappedPres;
        setSavedPresentations(mappedPres);
        try { localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(mappedPres)); } catch {}
        loadedPresFromTable = true;
      }

      // 4. system_cloud_store integration for settings, categories, tags, canned responses, etc.
      if (sbStoreRes && !sbStoreRes.error && Array.isArray(sbStoreRes.data)) {
        for (const row of sbStoreRes.data) {
          if (row.key === 'categories' && Array.isArray(row.data)) {
            setCategories(row.data);
            try { localStorage.setItem(STORAGE_KEY + '_CATEGORIES', JSON.stringify(row.data)); } catch {}
          } else if (row.key === 'tags' && Array.isArray(row.data)) {
            setTags(row.data);
            try { localStorage.setItem(STORAGE_KEY + '_TAGS', JSON.stringify(row.data)); } catch {}
          } else if (row.key === 'canned_responses' && Array.isArray(row.data)) {
            setCannedResponses(row.data);
            try { localStorage.setItem(STORAGE_KEY + '_CANNED', JSON.stringify(row.data)); } catch {}
          } else if (row.key === 'general_settings' && row.data && typeof row.data === 'object') {
            const normalized = normalizeLegacyBranding(row.data as GeneralSettings);
            setGeneralSettings(normalized);
            try { localStorage.setItem(STORAGE_KEY + '_GENERAL', JSON.stringify(normalized)); } catch {}
          } else if (row.key === 'sound_settings' && row.data && typeof row.data === 'object') {
            setSoundSettings(row.data);
            try { localStorage.setItem(STORAGE_KEY + '_SOUND', JSON.stringify(row.data)); } catch {}
          } else if (row.key === 'audit_logs' && Array.isArray(row.data)) {
            setAuditLogs(row.data);
            try { localStorage.setItem(STORAGE_KEY + '_AUDIT', JSON.stringify(row.data)); } catch {}
          } else if (row.key === 'external_vendors' && Array.isArray(row.data)) {
            setExternalVendors(row.data);
            try { localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(row.data)); } catch {}
          } else if (row.key === 'sla_settings' && row.data && typeof row.data === 'object') {
            setSlaSettings(row.data);
            try { localStorage.setItem(STORAGE_KEY + '_SLA_SETTINGS', JSON.stringify(row.data)); } catch {}
          } else if (!loadedJiraFromTable && row.key === 'epayment_jira_tickets' && Array.isArray(row.data)) {
            epaymentJiraTicketsRef.current = row.data;
            setEpaymentJiraTickets(row.data);
            try { localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(row.data)); } catch {}
          } else if (row.key === 'google_meet_rooms' && Array.isArray(row.data)) {
            meetRoomsRef.current = row.data;
            setMeetRooms(row.data);
            try { localStorage.setItem('ENTERPRISE_GOOGLE_MEET_ROOMS_V1', JSON.stringify(row.data)); } catch {}
          } else if (!loadedManagedFromTable && row.key === 'managed_issues' && Array.isArray(row.data)) {
            managedIssuesRef.current = row.data;
            setManagedIssues(row.data);
            try { localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(row.data)); } catch {}
          } else if (!loadedPresFromTable && row.key === 'saved_presentations' && Array.isArray(row.data)) {
            savedPresentationsRef.current = row.data;
            setSavedPresentations(row.data);
            try { localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(row.data)); } catch {}
          }
        }
      }

      const anySupabaseOk = Boolean(
        (sbIssuesRes && !sbIssuesRes.error) ||
        (sbUsersRes && !sbUsersRes.error) ||
        (sbCabRes && !sbCabRes.error) ||
        (sbCrisisRes && !sbCrisisRes.error) ||
        (sbJiraRes && !sbJiraRes.error) ||
        (sbManagedRes && !sbManagedRes.error) ||
        (sbPresRes && !sbPresRes.error) ||
        (sbStoreRes && !sbStoreRes.error)
      );
      if (anySupabaseOk && isAuthenticatedRef.current) {
        setSupabaseConfig((prev) => ({
          ...prev,
          connected: true,
          lastSync: new Date().toLocaleTimeString('ar-EG'),
        }));
        recordCloudSyncEvent({
          target: 'Supabase',
          action: 'تحميل تلقائي عند الفتح',
          status: 'ok',
          message: 'تم استرجاع البيانات من السحابة بنجاح',
        });
      }
    } catch (err) {
      console.warn('[Cloud] Immediate state fetch error:', err);
    } finally {
      if (isAuthenticatedRef.current && getSessionToken()) {
        suppressAutoSyncUntilRef.current = Date.now() + 2000;
        const fp = computeSyncFingerprint(buildFullSyncPayload());
        lastSyncedStateFingerprintRef.current = fp;
        lastSupabaseSyncedFingerprintRef.current = fp;
        isHydratedRef.current = true;
      }
    }
  }, []);

  // Load minimal public bootstrap on page open; load workspace data only if already authenticated
  useEffect(() => {
    let isMounted = true;
    const loadPublicBootstrap = async () => {
      try {
        const res = await fetch('/api/public/bootstrap');
        if (!res.ok || !isMounted) return;
        const data = await res.json().catch(() => null);
        if (!data || !isMounted) return;
        if (data.generalSettings && typeof data.generalSettings === 'object') {
          const normalized = normalizeLegacyBranding(data.generalSettings as GeneralSettings);
          setGeneralSettings((prev) => ({ ...prev, ...normalized }));
        }
        if (Array.isArray(data.adminContacts)) {
          setAdminContacts(data.adminContacts as PublicAdminContact[]);
        }
      } catch {}
    };
    loadPublicBootstrap();
    if (isAuthenticatedRef.current && getSessionToken()) {
      void hydrateAuthenticatedWorkspace();
    }
    return () => {
      isMounted = false;
    };
  }, [hydrateAuthenticatedWorkspace]);

  // Sync details modal with active issue
  useEffect(() => {
    if (detailIssue) {
      const updated = issues.find((i) => i.id === detailIssue.id);
      if (updated) setDetailIssue(updated);
    }
  }, [issues]);

  // Direct ticket deep link (?ticket=INC-XXXX)
  useEffect(() => {
    if (!deepLinkedTicketId || handledDeepLinkRef.current) return;
    if (!isAuthenticated) {
      setShowPublicCustomerPortalModal(true);
      handledDeepLinkRef.current = true;
      return;
    }
    const found = issues.find(
      (i) => i.id.toLowerCase() === deepLinkedTicketId.toLowerCase()
    );
    if (found) {
      setCurrentTab('issues');
      setDetailIssue(found);
      setShowDetailsModal(true);
      handledDeepLinkRef.current = true;
      try {
        const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
        window.history.replaceState({}, '', cleanUrl);
      } catch {}
    } else if (issues.length > 0 && isHydratedRef.current) {
      showToast(`لم يتم العثور على التذكرة ${deepLinkedTicketId}`, 'warning');
      handledDeepLinkRef.current = true;
    }
  }, [deepLinkedTicketId, isAuthenticated, issues]);

  // SLA Alarm Watcher
  useEffect(() => {
    if (breachedCount > 0 && !soundSettings.muted) {
      if (alarmAudioRef.current) {
        alarmAudioRef.current.volume = soundSettings.volume || 0.8;
        alarmAudioRef.current.play().catch(() => {
          // Autoplay policy prevented audio before user gesture
        });
      }
    } else {
      if (alarmAudioRef.current) {
        alarmAudioRef.current.pause();
        alarmAudioRef.current.currentTime = 0;
      }
    }
  }, [breachedCount, soundSettings.muted, soundSettings.alarmUrl, soundSettings.volume]);

  // Audit Log helper
  const addAuditLog = (action: string, details: string) => {
    const newLog: AuditLog = {
      id: `a-${Date.now()}`,
      time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      user: currentUser.name,
      action,
      details,
    };
    setAuditLogs((prev) => [newLog, ...prev.slice(0, 99)]);
  };

  // Manual trigger for the live toast notification from the user's attached image
  const handleTriggerDemoToast = () => {
    const targetIssue = issues[0] || {
      id: 'INC-1008',
      client: 'مستشفى السلام الدولي',
      priority: 'High',
    };
    setLiveToast({
      id: `toast-${Date.now()}`,
      title: `تذكرة جديدة واردة الآن [${targetIssue.id}] 🚀`,
      desc: `للعميل: ${targetIssue.client || 'مستشفى السلام الدولي'} • الأولوية: ${targetIssue.priority || 'عالية'}`,
      ticketId: targetIssue.id,
      author: 'م/ سارة إبراهيم',
      location: 'الفرع الإقليمي',
    });
    addNotification(
      `تذكرة جديدة [${targetIssue.id}] 📢`,
      `تم استلام تنبيه سحابي فوري تجريبي للتحقق من المزامنة اللحظية مع جميع الأجهزة`,
      targetIssue.id,
      'info'
    );
    if (!soundSettings.muted) {
      try {
        const soundUrl = soundSettings.customNotificationUrl || soundSettings.alarmUrl;
        if (soundUrl) {
          const sound = new Audio(soundUrl);
          sound.volume = soundSettings.volume || 0.8;
          sound.play().catch(() => {});
        }
      } catch {}
    }
  };

  useEffect(() => {
    currentUserRef.current = currentUser;
    realtimeSync.updateCurrentUser(isAuthenticated ? currentUser : null);
  }, [currentUser, isAuthenticated]);

  useEffect(() => {
    soundSettingsRef.current = soundSettings;
  }, [soundSettings]);

  useEffect(() => {
    detailIssueRef.current = detailIssue;
  }, [detailIssue]);

  // Real-Time Multi-Region Sync WebSocket Initialization
  useEffect(() => {
    // 1. Subscribe to Universal Realtime Hub (Supabase Broadcast + Cross-Tab + WebSockets)
    const unsubscribeHub = realtimeHub.subscribe((payload) => {
      console.log('[RealtimeHub Received in App]:', payload.event, payload);
      switch (payload.event) {
        case 'ticket:created': {
          const { issue, location } = payload.data || {};
          if (issue && issue.id && !deletedIssueIdsRef.current.has(issue.id)) {
            setIssues((prev) => {
              if (prev.some((i) => i.id === issue.id)) return prev;
              return [issue, ...prev];
            });

            // Trigger floating live visual alert and audio chime
            setLiveToast({
              id: `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              title: `تذكرة جديدة واردة الآن [${issue.id}] 🚀`,
              desc: `للعميل: ${issue.client || 'عميل'} • الأولوية: ${issue.priority}`,
              ticketId: issue.id,
              author: payload.senderName || 'عضو في الفريق',
              location: location || 'الفرع المتصل',
            });

            addNotification(
              `تذكرة جديدة [${issue.id}] 📢`,
              `تم استلام بلاغ جديد بواسطة ${payload.senderName} (${location || 'فرع متصل'}) للعميل ${issue.client}`,
              issue.id,
              'info',
              false,
              true,
              payload.senderName || 'عضو في الفريق',
              location || 'الفرع المتصل'
            );

            if (!soundSettingsRef.current.muted) {
              playNotificationChime(soundSettingsRef.current.volume || 0.8, soundSettingsRef.current.customNotificationUrl);
            }
          }
          break;
        }

        case 'ticket:updated': {
          const { issue, changeType, details } = payload.data || {};
          if (issue && issue.id) {
            setIssues((prev) =>
              prev.map((i) => (i.id === issue.id ? { ...i, ...issue } : i))
            );
            if (detailIssueRef.current?.id === issue.id) {
              setDetailIssue((prev) => (prev ? { ...prev, ...issue } : prev));
            }
            addNotification(
              `تحديث في التذكرة [${issue.id}] 🔄`,
              `قام ${payload.senderName} بالتحديث: ${details || changeType || issue.status}`,
              issue.id,
              'info',
              false,
              true,
              payload.senderName || 'عضو في الفريق'
            );
          }
          break;
        }

        case 'ticket:deleted': {
          const { issueId } = payload.data || {};
          if (issueId) {
            deletedIssueIdsRef.current.add(issueId);
            saveDeletedIssueIds(deletedIssueIdsRef.current);
            setIssues((prev) => prev.filter((i) => i.id !== issueId));
            if (detailIssueRef.current?.id === issueId) {
              setShowDetailsModal(false);
              setDetailIssue(null);
            }
            addNotification(
              'حذف تذكرة 🗑️',
              `قام ${payload.senderName} بحذف التذكرة ${issueId}`,
              undefined,
              'warning',
              false,
              true,
              payload.senderName || 'عضو في الفريق'
            );
          }
          break;
        }

        case 'ticket:bulk_deleted': {
          const { issueIds } = payload.data || {};
          if (Array.isArray(issueIds)) {
            issueIds.forEach((id: string) => deletedIssueIdsRef.current.add(id));
            saveDeletedIssueIds(deletedIssueIdsRef.current);
            setIssues((prev) => prev.filter((i) => !issueIds.includes(i.id)));
            if (detailIssueRef.current && issueIds.includes(detailIssueRef.current.id)) {
              setShowDetailsModal(false);
              setDetailIssue(null);
            }
            addNotification(
              'حذف جماعي 🗑️',
              `قام ${payload.senderName} بحذف ${issueIds.length} تذكرة`,
              undefined,
              'warning',
              false,
              true,
              payload.senderName || 'عضو في الفريق'
            );
          }
          break;
        }

        case 'ticket:comment': {
          const { issueId, comment } = payload.data || {};
          if (issueId && comment) {
            setIssues((prev) =>
              prev.map((i) => {
                if (i.id === issueId) {
                  const exists = (i.comments || []).some((c: any) => c.id === comment.id);
                  if (exists) return i;
                  return { ...i, comments: [...(i.comments || []), comment] };
                }
                return i;
              })
            );
            if (detailIssueRef.current?.id === issueId) {
              setDetailIssue((prev) =>
                prev ? { ...prev, comments: [...(prev.comments || []), comment] } : prev
              );
            }
            addNotification(
              `رد جديد في [${issueId}] 💬`,
              `أضاف ${payload.senderName}: ${comment.text ? comment.text.substring(0, 50) : 'ملاحظة'}`,
              issueId,
              'info',
              false,
              true,
              payload.senderName || 'عضو في الفريق'
            );
          }
          break;
        }

        case 'cab:created': {
          const { activity } = payload.data || {};
          if (activity && activity.id) {
            setCabActivities((prev) => {
              if (prev.some((a) => a.id === activity.id)) return prev;
              return [activity, ...prev];
            });
            addNotification(
              'نشاط CAB جديد 📋',
              `قام ${payload.senderName} بإضافة نشاط التغيير ${activity.id} (${activity.activityName})`,
              undefined,
              'info',
              false,
              true,
              payload.senderName || 'عضو في الفريق'
            );
          }
          break;
        }

        case 'cab:updated': {
          const { activity, details } = payload.data || {};
          if (activity && activity.id) {
            setCabActivities((prev) =>
              prev.map((a) => (a.id === activity.id ? { ...a, ...activity } : a))
            );
            addNotification(
              'تحديث نشاط CAB 🔄',
              `قام ${payload.senderName} بتحديث نشاط ${activity.id}: ${details || activity.status}`,
              undefined,
              'info',
              false,
              true,
              payload.senderName || 'عضو في الفريق'
            );
          }
          break;
        }

        case 'cab:deleted': {
          const { activityId } = payload.data || {};
          if (activityId) {
            setCabActivities((prev) => prev.filter((a) => a.id !== activityId));
            addNotification(
              'حذف نشاط CAB 🗑️',
              `قام ${payload.senderName} بحذف نشاط التغيير ${activityId}`,
              undefined,
              'warning',
              false,
              true,
              payload.senderName || 'عضو في الفريق'
            );
          }
          break;
        }

        case 'notifications:clear_all': {
          setNotifications([]);
          try {
            localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', '[]');
          } catch {}
          break;
        }

        case 'notification:clear_single': {
          const targetId = payload.data?.id;
          if (targetId) {
            setNotifications((prev) => {
              const updated = prev.filter((n) => n.id !== targetId);
              try {
                localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', JSON.stringify(updated));
              } catch {}
              return updated;
            });
          }
          break;
        }

        case 'system:reset_production': {
          deletedIssueIdsRef.current.clear();
          saveDeletedIssueIds(deletedIssueIdsRef.current);
          setIssues([]);
          setNotifications([]);
          setCabActivities([]);
          setLiveToast(null);
          setShowDetailsModal(false);
          setDetailIssue(null);
          try {
            localStorage.setItem(STORAGE_KEY + '_ISSUES', '[]');
            localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', '[]');
            localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', '[]');
            localStorage.setItem(STORAGE_KEY + '_DELETED_ISSUE_IDS', '[]');
          } catch {}
          if (payload.senderName !== currentUserRef.current.name) {
            addNotification(
              'تهيئة الإنتاج الفعلي 🚀',
              `قام ${payload.senderName} بتهيئة المنظومة للإنتاج ومسح بيانات الاختبار`,
              undefined,
              'info',
              false,
              true,
              payload.senderName || 'عضو في الفريق'
            );
          }
          break;
        }

        case 'team:alert': {
          const alertData = payload.data?.alert;
          if (alertData) {
            processIncomingTeamAlert(alertData, payload.senderName || alertData.author || 'عضو في الفريق');
          }
          break;
        }

        default:
          break;
      }
    });

    // 2. Initialize local WebSocket connection
    realtimeSync.init(
      {
        onTicketCreated: (newIssue: Issue, author: string, location?: string) => {
          setIssues((prev) => {
            if (prev.some((i) => i.id === newIssue.id)) return prev;
            return [newIssue, ...prev];
          });

          addNotification(
            `تذكرة جديدة [${newIssue.id}] 📢`,
            `تم تسجيل بلاغ جديد بواسطة ${author} (${location || 'فرع متصل'}) للعميل ${newIssue.client}`,
            newIssue.id,
            'info',
            false,
            true,
            author,
            location || 'الفرع الإقليمي'
          );

          if (!soundSettingsRef.current.muted) {
            playNotificationChime(soundSettingsRef.current.volume || 0.8, soundSettingsRef.current.customNotificationUrl);
          }
        },

        onTicketUpdated: (updatedIssue: Issue, actor: string, _changeType?: string, details?: string) => {
          setIssues((prev) =>
            prev.map((i) => (i.id === updatedIssue.id ? { ...i, ...updatedIssue } : i))
          );

          if (detailIssueRef.current && detailIssueRef.current.id === updatedIssue.id) {
            setDetailIssue((prev) => (prev ? { ...prev, ...updatedIssue } : prev));
          }

          if (actor !== currentUserRef.current.name) {
            addNotification(
              `تحديث في التذكرة [${updatedIssue.id}] 🔄`,
              `قام ${actor} بالتحديث: ${details || updatedIssue.status}`,
              updatedIssue.id,
              'info',
              false,
              true,
              actor
            );
          }
        },

        onTicketCommentAdded: (issueId: string, comment: any, actor: string) => {
          setIssues((prev) =>
            prev.map((i) => {
              if (i.id === issueId) {
                const exists = (i.comments || []).some((c: any) => c.id === comment.id);
                if (exists) return i;
                return {
                  ...i,
                  comments: [...(i.comments || []), comment],
                };
              }
              return i;
            })
          );

          if (detailIssueRef.current && detailIssueRef.current.id === issueId) {
            setDetailIssue((prev) =>
              prev ? { ...prev, comments: [...(prev.comments || []), comment] } : prev
            );
          }

          if (actor !== currentUserRef.current.name) {
            addNotification(
              `رد جديد في [${issueId}] 💬`,
              `أضاف ${actor}: ${comment.text ? comment.text.substring(0, 50) : 'ملاحظة'}`,
              issueId,
              'info',
              false,
              true,
              actor
            );
          }
        },

        onTicketDeleted: (issueId: string, actor: string) => {
          deletedIssueIdsRef.current.add(issueId);
          saveDeletedIssueIds(deletedIssueIdsRef.current);
          setIssues((prev) => {
            const next = prev.filter((i) => i.id !== issueId);
            try {
              localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(next));
            } catch {}
            return next;
          });
          if (detailIssueRef.current?.id === issueId) {
            setShowDetailsModal(false);
            setDetailIssue(null);
          }
          if (actor !== currentUserRef.current.name) {
            addNotification('حذف تذكرة 🗑️', `قام ${actor} بحذف التذكرة ${issueId}`, undefined, 'warning', false, true, actor);
          }
        },

        onTicketBulkDeleted: (issueIds: string[], actor: string) => {
          issueIds.forEach((id) => deletedIssueIdsRef.current.add(id));
          saveDeletedIssueIds(deletedIssueIdsRef.current);
          setIssues((prev) => {
            const next = prev.filter((i) => !issueIds.includes(i.id));
            try {
              localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(next));
            } catch {}
            return next;
          });
          if (detailIssueRef.current && issueIds.includes(detailIssueRef.current.id)) {
            setShowDetailsModal(false);
            setDetailIssue(null);
          }
          if (actor !== currentUserRef.current.name) {
            addNotification('حذف جماعي 🗑️', `قام ${actor} بحذف ${issueIds.length} تذكرة`, undefined, 'warning', false, true, actor);
          }
        },

        onTicketsCleared: (actor: string) => {
          setIssues((prev) => {
            prev.forEach((i) => deletedIssueIdsRef.current.add(i.id));
            saveDeletedIssueIds(deletedIssueIdsRef.current);
            return [];
          });
          try {
            localStorage.setItem(STORAGE_KEY + '_ISSUES', '[]');
          } catch {}
          setShowDetailsModal(false);
          setDetailIssue(null);
          if (actor !== currentUserRef.current.name) {
            addNotification('تفريغ التذاكر 🗑️', `قام ${actor} بتفريغ كافة التذاكر من المنظومة`, undefined, 'warning', false, true, actor);
          }
        },

        onNotificationsCleared: () => {
          handleClearAllNotifications(false);
        },

        onNotificationClearedSingle: (id: string) => {
          handleClearSingleNotification(id, false);
        },

        onNotificationAdded: (newNotif: any, actor?: string) => {
          let added = false;
          setNotifications((prev) => {
            if (prev.some((n) => n.id === newNotif.id)) return prev;
            added = true;
            const next = [newNotif, ...prev].slice(0, 50);
            try {
              localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', JSON.stringify(next));
            } catch {}
            return next;
          });
          const sender = actor || newNotif.author || 'عضو في الفريق';
          if (added && sender !== currentUserRef.current.name) {
            showActionToast(
              newNotif.id,
              newNotif.title,
              newNotif.desc,
              newNotif.ticketId,
              newNotif.type || 'info',
              sender,
              newNotif.location
            );
            if (!soundSettingsRef.current.muted) {
              playNotificationChime(soundSettingsRef.current.volume || 0.8, soundSettingsRef.current.customNotificationUrl);
            }
          }
        },

        onSystemResetProduction: (actor: string) => {
          deletedIssueIdsRef.current.clear();
          saveDeletedIssueIds(deletedIssueIdsRef.current);
          setIssues([]);
          setNotifications([]);
          setCabActivities([]);
          setLiveToast(null);
          setShowDetailsModal(false);
          setDetailIssue(null);
          try {
            localStorage.setItem(STORAGE_KEY + '_ISSUES', '[]');
            localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', '[]');
            localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', '[]');
            localStorage.setItem(STORAGE_KEY + '_DELETED_ISSUE_IDS', '[]');
          } catch {}
          if (actor !== currentUserRef.current.name) {
            addNotification('تهيئة الإنتاج الفعلي 🚀', `قام ${actor} بتهيئة المنظومة لبيانات المصنع ومسح تذاكر الاختبار`, undefined, 'info', false, true, actor);
          }
        },

        onCabCreated: (activity: CabBusinessActivity, author: string) => {
          setCabActivities((prev) => {
            if (prev.some((a) => a.id === activity.id)) return prev;
            return [activity, ...prev];
          });
          if (author !== currentUserRef.current.name) {
            addNotification('نشاط CAB جديد 📋', `قام ${author} بإضافة نشاط التغيير ${activity.id} (${activity.activityName})`, undefined, 'info', false, true, author);
          }
        },

        onCabUpdated: (activity: CabBusinessActivity, author: string, details?: string) => {
          setCabActivities((prev) =>
            prev.map((a) => (a.id === activity.id ? { ...a, ...activity } : a))
          );
          if (author !== currentUserRef.current.name) {
            addNotification('تحديث نشاط CAB 🔄', `قام ${author} بتحديث نشاط ${activity.id}: ${details || activity.status}`, undefined, 'info', false, true, author);
          }
        },

        onCabDeleted: (activityId: string, author: string) => {
          setCabActivities((prev) => prev.filter((a) => a.id !== activityId));
          if (author !== currentUserRef.current.name) {
            addNotification('حذف نشاط CAB 🗑️', `قام ${author} بحذف نشاط التغيير ${activityId}`, undefined, 'warning', false, true, author);
          }
        },

        onStateSynced: (serverState: any, senderId?: string) => {
          applyAuthoritativeServerState(serverState, senderId);
        },

        onExternalVendorsUpdated: (vendors: ExternalVendor[]) => {
          setExternalVendors(vendors);
          try {
            localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(vendors));
          } catch {}
        },

        onSlaSettingsUpdated: (newSla: SlaSettings) => {
          if (newSla) {
            setSlaSettings(newSla);
            try {
              localStorage.setItem(STORAGE_KEY + '_SLA_SETTINGS', JSON.stringify(newSla));
            } catch {}
          }
        },

        onPresenceUpdated: (usersList: ActiveUserPresence[], total: number) => {
          setOnlineUsers(usersList);
          setTotalConnections(total);
        },

        onLatencyUpdated: (ms: number) => {
          setLatencyMs(ms);
        },

        onTeamAlertReceived: (alert: any, actor: string) => {
          processIncomingTeamAlert(alert, actor || alert?.author || 'عضو في الفريق');
        },

        onLiveEventPacket: (packet: any) => {
          triggerArrivalPulse();
          setRecentLivePackets((prev) => [
            { id: `pkt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`, ...packet },
            ...prev.slice(0, 24),
          ]);
        },

        onStatusChanged: (status: SyncConnectionStatus) => {
          setRealtimeStatus(status);
        },

        onCollisionsUpdated: (collisions: any) => {
          collisionManager.updateServerCollisions(collisions);
        },

        onSupabaseConfigUpdated: (newConfig: any) => {
          if (newConfig && newConfig.url) {
            const oldUrl = (supabaseConfigRef.current?.url || '').trim().replace(/\/+$/, '');
            const oldKey = (supabaseConfigRef.current?.key || '').trim();
            const incomingUrl = String(newConfig.url || '').trim().replace(/\/+$/, '');
            const incomingKey = String(newConfig.key || '').trim();
            const normalizedCfg = { ...newConfig, url: incomingUrl, key: incomingKey };
            setSupabaseConfig(normalizedCfg);
            setCloudAutoSyncState((prev) => ({
              ...prev,
              autoSyncEnabled:
                typeof normalizedCfg.autoSyncEnabled === 'boolean'
                  ? normalizedCfg.autoSyncEnabled
                  : prev.autoSyncEnabled,
              phase:
                normalizedCfg.autoSyncEnabled === false
                  ? 'paused'
                  : prev.serverProxyActive
                  ? prev.phase === 'paused'
                    ? 'idle'
                    : prev.phase
                  : 'local_only',
            }));
            try {
              localStorage.setItem(STORAGE_KEY + '_SUPABASE', JSON.stringify(normalizedCfg));
            } catch {}
            if ((incomingUrl !== oldUrl || incomingKey !== oldKey) && oldUrl && incomingUrl) {
              setTimeout(() => {
                window.location.reload();
              }, 500);
            }
          }
        },

        onSupabaseAutoPushing: (info) => {
          setCloudAutoSyncState((prev) => ({
            ...prev,
            phase: 'pushing',
            serverProxyActive: true,
            autoSyncEnabled:
              typeof info?.autoSyncEnabled === 'boolean'
                ? info.autoSyncEnabled
                : prev.autoSyncEnabled,
            trigger: info?.trigger || 'auto',
          }));
        },

        onSupabaseAutoPushed: (info) => {
          if (!info) return;
          const timeLabel = info.lastSync || new Date(info.pushedAt || Date.now()).toLocaleTimeString('ar-EG');
          setSupabaseConfig((prev) => {
            const next = {
              ...prev,
              connected: info.status !== 'error' || prev.connected,
              lastSync: info.status !== 'error' ? timeLabel : prev.lastSync,
              autoSyncEnabled:
                typeof info.autoSyncEnabled === 'boolean'
                  ? info.autoSyncEnabled
                  : prev.autoSyncEnabled,
            };
            try {
              localStorage.setItem(STORAGE_KEY + '_SUPABASE', JSON.stringify(next));
            } catch {}
            return next;
          });
          setCloudAutoSyncState((prev) => ({
            ...prev,
            serverProxyActive: true,
            autoSyncEnabled:
              typeof info.autoSyncEnabled === 'boolean'
                ? info.autoSyncEnabled
                : prev.autoSyncEnabled,
            phase:
              info.status === 'ok'
                ? 'synced'
                : info.status === 'partial'
                ? 'partial'
                : 'error',
            lastPushedAt: info.pushedAt,
            lastSyncLabel: timeLabel,
            okCount: info.okCount,
            totalCount: info.totalCount,
            error: info.error,
            trigger: info.trigger,
          }));
          if (info.status === 'ok') {
            lastSupabaseSyncedFingerprintRef.current = computeSyncFingerprint(buildFullSyncPayload());
          }
          recordCloudSyncEvent({
            target: 'Supabase (Auto)',
            action: info.trigger === 'manual' ? 'رفع شامل محمي' : 'رفع شامل تلقائي بعد التعديل',
            status: info.status === 'ok' ? 'ok' : 'error',
            message:
              info.status === 'ok'
                ? `تمت المزامنة التلقائية بنجاح (${info.okCount}/${info.totalCount} جدول).`
                : info.error || `اكتمل الرفع جزئياً (${info.okCount}/${info.totalCount} جدول).`,
          });
        },

        onPersonalTasksUpdated: (incomingTasks: any[]) => {
          if (!isAuthenticatedRef.current || !currentUserRef.current?.id) return;
          const uid = String(currentUserRef.current.id);
          const ownTasks = incomingTasks.filter((t: any) => t && String(t.userId) === uid);
          personalTasksRef.current = ownTasks;
          setPersonalTasks(ownTasks);
          try {
            localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(ownTasks));
          } catch {}
        },
      },
      isAuthenticated ? currentUser : null
    );

    // 3. Degraded-WebSocket HTTP fallback poller for team cloud alerts (active only when authenticated, visible & WS is closed)
    const alertFallbackPoller = setInterval(async () => {
      if (
        !isAuthenticatedRef.current ||
        realtimeSync.isSocketOpen() ||
        isRateLimitPaused() ||
        (typeof document !== 'undefined' && document.visibilityState === 'hidden') ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        return;
      }
      try {
        const res = await authFetch('/api/notifications');
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (data && Array.isArray(data.notifications)) {
          const now = Date.now();
          data.notifications.forEach((n: any) => {
            if (
              n?.id &&
              String(n.id).startsWith('alert-') &&
              !seenTeamAlertIdsRef.current.has(n.id) &&
              typeof n.timestamp === 'number' &&
              now - n.timestamp < 60000
            ) {
              processIncomingTeamAlert(n, n.author || 'عضو في الفريق');
            }
          });
        }
      } catch {}
    }, 25000);

    return () => {
      clearInterval(alertFallbackPoller);
      realtimeSync.destroy();
      unsubscribeHub();
    };
  }, []);

  // Real-Time Intelligent Poller Fallback (every 20 seconds when authenticated & visible)
  useEffect(() => {
    const poller = setInterval(async () => {
      if (
        !isAuthenticatedRef.current ||
        !isSupabaseSyncActive() ||
        isRateLimitPaused() ||
        (typeof document !== 'undefined' && document.visibilityState === 'hidden')
      ) {
        return;
      }
      try {
        const client = supabaseRef.current || supabase;
        if (!client) return;
        const { data: latestRows, error } = await client
          .from('issues')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(20);

        if (error) {
          if (String((error as any)?.status) === '429' || /rate\s*exceeded|too\s*many/i.test(error.message || '')) {
            recordRateLimitHit();
            return;
          }
          handleSupabaseFailure(error);
          return;
        }

        if (Array.isArray(latestRows)) {
          const freshIssues = latestRows
            .map(mapSingleRowToIssue)
            .filter((i) => !deletedIssueIdsRef.current.has(i.id));

          setIssues((prev) => {
            const prevIds = new Set(prev.map((i) => i.id));
            const newIncoming: Issue[] = [];
            const now = Date.now();

            freshIssues.forEach((fi) => {
              if (!prevIds.has(fi.id)) {
                newIncoming.push(fi);
                // If created in the last 45 seconds and not created by this user in this millisecond, trigger live toast!
                const createdTime = new Date(fi.createdAt).getTime();
                if (now - createdTime < 45000) {
                  setLiveToast({
                    id: `toast-${fi.id}`,
                    title: `تذكرة جديدة واردة الآن [${fi.id}] 🚀`,
                    desc: `للعميل: ${fi.client || 'عميل'} • الأولوية: ${fi.priority}`,
                    ticketId: fi.id,
                    author: fi.owner || 'زميل في الفريق',
                    location: 'الفرع المتصل',
                  });
                  if (!soundSettingsRef.current.muted) {
                    playNotificationChime(soundSettingsRef.current.volume || 0.8, soundSettingsRef.current.customNotificationUrl);
                  }
                }
              }
            });

            if (newIncoming.length > 0) {
              return [...newIncoming, ...prev];
            }
            return prev;
          });
        }
      } catch {}
    }, 20000);

    return () => clearInterval(poller);
  }, []);

  // Update client phone on issue
  const handleUpdateIssuePhone = (issueId: string, newPhone: string) => {
    const trimmed = newPhone.trim();
    let updatedIssueToPersist: Issue | null = null;
    const nextList = issuesRef.current.map((i) => {
      if (i.id === issueId) {
        const updated = { ...i, clientPhone: trimmed };
        updatedIssueToPersist = updated;
        return updated;
      }
      return i;
    });
    issuesRef.current = nextList;
    setIssues(nextList);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextList)); } catch {}
    syncFullStateToServer({ issues: nextList });

    if (detailIssueRef.current && detailIssueRef.current.id === issueId) {
      setDetailIssue((prev) => (prev ? { ...prev, clientPhone: trimmed } : null));
    }
    if (updatedIssueToPersist) {
      upsertSingleIssueToSupabase(updatedIssueToPersist);
    }
    realtimeHub.broadcast(
      'ticket:updated',
      { issue: { id: issueId, clientPhone: trimmed }, details: `تم تحديث رقم هاتف التذكرة إلى ${trimmed}` },
      currentUser.name
    );
    addAuditLog('تحديث هاتف العميل', `تم تحديث هاتف العميل للتذكرة ${issueId} إلى ${trimmed}`);
    addNotification(`تحديث هاتف العميل [${issueId}] 📞`, `تم تحديث رقم الهاتف إلى: ${trimmed}`, issueId, 'info');
  };

  // General Ticket Updates (SLA extension, external ticket ID, pause, etc.)
  const handleUpdateIssue = (issueId: string, updates: Partial<Issue>) => {
    let updatedIssueToPersist: Issue | null = null;
    const nextList = issuesRef.current.map((i) => {
      if (i.id === issueId) {
        const updated = { ...i, ...updates };
        updatedIssueToPersist = updated;
        return updated;
      }
      return i;
    });
    issuesRef.current = nextList;
    setIssues(nextList);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextList)); } catch {}
    if (detailIssueRef.current && detailIssueRef.current.id === issueId) {
      setDetailIssue((prev) => (prev ? { ...prev, ...updates } : null));
    }
    if (updatedIssueToPersist) {
      upsertSingleIssueToSupabase(updatedIssueToPersist);
      realtimeSync.broadcastTicketUpdate(
        updatedIssueToPersist,
        currentUser.name,
        'تحديث التذكرة',
        `تم تحديث بيانات التذكرة #${issueId}`
      );
    }
    syncFullStateToServer({ issues: nextList });
    addAuditLog('تحديث تذكرة', `تم تحديث بيانات التذكرة #${issueId}`);
    addNotification(`تحديث التذكرة [${issueId}] 🔄`, 'تم حفظ تعديلات التذكرة ومزامنتها سحابياً', issueId, 'info');
  };

  // Update SLA Settings
  const handleUpdateSlaSettings = async (newSettings: SlaSettings) => {
    setSlaSettings(newSettings);
    try {
      localStorage.setItem(STORAGE_KEY + '_SLA_SETTINGS', JSON.stringify(newSettings));
    } catch {}

    if (supabaseRef.current) {
      if (isSupabaseSyncActive() && supabaseRef.current) {
        try {
          const { error } = await supabaseRef.current
            .from('system_cloud_store')
            .upsert([{ key: 'sla_settings', data: newSettings, updated_at: new Date().toISOString() }], { onConflict: 'key' });
          if (error) handleSupabaseFailure(error);
        } catch (err) {
          if (!handleSupabaseFailure(err)) {
            console.warn('Failed to save SLA settings to Supabase:', err);
          }
        }
      }
    }
    addAuditLog('تحديث قواعد SLA', 'تم تحديث سياسات وقواعد اتفاقيات مستوى الخدمة (SLA)');
    addNotification('إعدادات اتفاقية الخدمة SLA ⏱️', 'تم تحديث وحفظ سياسات اتفاقية مستوى الخدمة', undefined, 'info');
  };

  // External Vendors Directory Handlers
  const handleAddExternalVendor = async (vendor: Omit<ExternalVendor, 'id'>) => {
    const newVendor: ExternalVendor = { id: `ext-${Date.now()}`, ...vendor };
    const nextList = [...externalVendors, newVendor];
    setExternalVendors(nextList);
    try {
      localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(nextList));
    } catch {}

    if (isSupabaseSyncActive() && supabaseRef.current) {
      try {
        const { error } = await supabaseRef.current
          .from('system_cloud_store')
          .upsert([{ key: 'external_vendors', data: nextList, updated_at: new Date().toISOString() }], { onConflict: 'key' });
        if (error) handleSupabaseFailure(error);
      } catch (err) {
        if (!handleSupabaseFailure(err)) {
          console.warn('Failed to add external vendor to Supabase:', err);
        }
      }
    }
    addAuditLog('إضافة شريك خارجي', `تمت إضافة (${vendor.name} - ${vendor.company}) إلى دليل الشركاء الخارجيين`);
    addNotification('إضافة شريك خارجي 🏢', `تمت إضافة (${vendor.name} - ${vendor.company}) لدليل الشركاء`, undefined, 'success');
  };

  const handleUpdateExternalVendor = async (id: string, updates: Partial<ExternalVendor>) => {
    const nextList = externalVendors.map((v) => (v.id === id ? { ...v, ...updates } : v));
    setExternalVendors(nextList);
    try {
      localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(nextList));
    } catch {}

    if (isSupabaseSyncActive() && supabaseRef.current) {
      try {
        const { error } = await supabaseRef.current
          .from('system_cloud_store')
          .upsert([{ key: 'external_vendors', data: nextList, updated_at: new Date().toISOString() }], { onConflict: 'key' });
        if (error) handleSupabaseFailure(error);
      } catch (err) {
        if (!handleSupabaseFailure(err)) {
          console.warn('Failed to update external vendor in Supabase:', err);
        }
      }
    }
    addAuditLog('تعديل شريك خارجي', `تم تحديث بيانات الشريك الخارجي في الدليل`);
    addNotification('تحديث شريك خارجي 🏢', 'تم تحديث بيانات الشريك الخارجي في الدليل بنجاح', undefined, 'info');
  };

  const handleDeleteExternalVendor = async (id: string) => {
    const nextList = externalVendors.filter((v) => v.id !== id);
    setExternalVendors(nextList);
    try {
      localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(nextList));
    } catch {}

    if (isSupabaseSyncActive() && supabaseRef.current) {
      try {
        const { error } = await supabaseRef.current
          .from('system_cloud_store')
          .upsert([{ key: 'external_vendors', data: nextList, updated_at: new Date().toISOString() }], { onConflict: 'key' });
        if (error) handleSupabaseFailure(error);
      } catch (err) {
        if (!handleSupabaseFailure(err)) {
          console.warn('Failed to delete external vendor from Supabase:', err);
        }
      }
    }
    addAuditLog('حذف شريك خارجي', `تم حذف الشريك الخارجي من الدليل`);
    addNotification('حذف شريك خارجي 🗑️', 'تم حذف الشريك الخارجي من الدليل', undefined, 'warning');
  };

  // Helper to immediately save/upsert a single ticket into Supabase Table Editor
  const upsertSingleIssueToSupabase = async (issue: Issue) => {
    if (!isSupabaseSyncActive() || !supabaseRef.current) return;
    try {
      const client = supabaseRef.current;

      // Try 1: Full payload with all columns
      const fullPayload = {
        id: issue.id,
        client: issue.client || '',
        client_email: issue.clientEmail || null,
        client_phone: issue.clientPhone || null,
        tag: issue.tag || '',
        type: issue.type || '',
        desc_text: issue.desc || '',
        assigned: issue.assigned || '',
        owner: issue.owner || '',
        priority: issue.priority || 'Medium',
        status: issue.status || 'Open',
        worktime: issue.workTime || 0,
        is_working_now: issue.isWorkingNow ?? false,
        active_worker: issue.activeWorker || null,
        timer_started_at: issue.timerStartedAt || null,
        csat: issue.csat || 5,
        created_at: issue.createdAt,
        due_date: issue.dueDate,
        comments: issue.comments || [],
        timeline: issue.timeline || [],
        is_external_owner: issue.isExternalOwner || false,
        external_owner_details: issue.externalOwnerDetails || null,
        merged_into_ticket_id: issue.mergedIntoTicketId || null,
        merged_ticket_ids: issue.mergedTicketIds || [],
        client_notes: issue.clientNotes || null,
        sla_paused: issue.slaPaused || false,
        sla_paused_reason: issue.slaPausedReason || null,
        sla_paused_at: issue.slaPausedAt || null,
        sla_extended_hours: issue.slaExtendedHours || 0,
        sla_extension_reason: issue.slaExtensionReason || null,
        submitted_by_client: issue.submittedByClient || false,
      };

      if (supabaseServerProxyActiveRef.current) {
        const res = await proxyUpsertSupabase('issues', [fullPayload]);
        if (!res.ok) {
          console.warn('[Supabase Proxy] Single issue upsert notice:', res.error);
        }
        return;
      }

      const { error: error1 } = await client.from('issues').upsert(fullPayload, { onConflict: 'id' });
      if (!error1) return;
      if (handleSupabaseFailure(error1)) return;

      // Try 2: Standard SQL payload (matching AdminView.tsx SQL exactly)
      const standardPayload = {
        id: issue.id,
        client: issue.client || '',
        client_email: issue.clientEmail || null,
        client_phone: issue.clientPhone || null,
        tag: issue.tag || '',
        type: issue.type || '',
        desc_text: issue.desc || '',
        assigned: issue.assigned || '',
        owner: issue.owner || '',
        priority: issue.priority || 'Medium',
        status: issue.status || 'Open',
        worktime: issue.workTime || 0,
        is_working_now: issue.isWorkingNow ?? false,
        active_worker: issue.activeWorker || null,
        timer_started_at: issue.timerStartedAt || null,
        csat: issue.csat || 5,
        created_at: issue.createdAt,
        due_date: issue.dueDate,
        comments: issue.comments || [],
        timeline: issue.timeline || [],
      };

      const { error: error2 } = await client.from('issues').upsert(standardPayload, { onConflict: 'id' });
      if (!error2) return;
      if (handleSupabaseFailure(error2)) return;

      // Try 3: CamelCase fallback payload
      const camelCasePayload = {
        id: issue.id,
        client: issue.client || '',
        clientEmail: issue.clientEmail || null,
        clientPhone: issue.clientPhone || null,
        tag: issue.tag || '',
        type: issue.type || '',
        desc: issue.desc || '',
        description: issue.desc || '',
        title: issue.desc || '',
        assigned: issue.assigned || '',
        owner: issue.owner || '',
        priority: issue.priority || 'Medium',
        status: issue.status || 'Open',
        workTime: issue.workTime || 0,
        isWorkingNow: issue.isWorkingNow ?? false,
        activeWorker: issue.activeWorker || null,
        timerStartedAt: issue.timerStartedAt || null,
        csat: issue.csat || 5,
        createdAt: issue.createdAt,
        dueDate: issue.dueDate,
        comments: issue.comments || [],
        timeline: issue.timeline || [],
      };

      const { error: error3 } = await client.from('issues').upsert(camelCasePayload, { onConflict: 'id' });
      if (!error3) return;
      if (handleSupabaseFailure(error3)) return;

      // Try 4: Minimal barebones payload
      const minimalPayload = {
        id: issue.id,
        client: issue.client || '',
        status: issue.status || 'Open',
        priority: issue.priority || 'Medium',
      };
      const { error: error4 } = await client.from('issues').upsert(minimalPayload, { onConflict: 'id' });
      if (error4 && !handleSupabaseFailure(error4)) {
        console.warn('[Supabase] Single issue upsert fallback warning:', error4.message || error4);
      }
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase] Exception in single issue upsert:', err);
      }
    }
  };

  const getSupabaseClient = () => {
    return supabaseRef.current || supabase;
  };

  const deleteSingleIssueFromSupabase = async (issueId: string) => {
    if (!isSupabaseSyncActive()) return;
    try {
      if (supabaseServerProxyActiveRef.current) {
        await proxyDeleteSupabase('issues', [issueId]);
        return;
      }
      const client = getSupabaseClient();
      const { error } = await client.from('issues').delete().eq('id', issueId);
      if (error && !handleSupabaseFailure(error)) {
        console.warn('[Supabase Delete Single Warning]:', error.message || error);
      }
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase Delete Single Exception]:', err);
      }
    }
  };

  const deleteBulkIssuesFromSupabase = async (issueIds: string[]) => {
    if (!issueIds.length || !isSupabaseSyncActive()) return;
    try {
      if (supabaseServerProxyActiveRef.current) {
        await proxyDeleteSupabase('issues', issueIds);
        return;
      }
      const client = getSupabaseClient();
      const { error } = await client.from('issues').delete().in('id', issueIds);
      if (error && !handleSupabaseFailure(error)) {
        console.warn('[Supabase Delete Bulk Warning]:', error.message || error);
      }
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase Delete Bulk Exception]:', err);
      }
    }
  };

  const upsertSingleUserToSupabase = async (user: AppUser) => {
    if (!supabaseRef.current || !isSupabaseUrlReachable(supabaseConfigRef.current?.url)) return;
    try {
      const basePayload = {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        department: user.department,
        avatar: user.avatar,
        permissions: user.permissions || [],
      };
      if (supabaseServerProxyActiveRef.current) {
        const proxyPayload = user.password ? { ...basePayload, password: user.password } : basePayload;
        const proxyRes = await proxyUpsertSupabase('app_users', [proxyPayload]);
        if (!proxyRes.ok) {
          recordCloudSyncEvent({
            target: 'app_users',
            action: `حفظ المستخدم (${user.username})`,
            status: 'error',
            message: proxyRes.error || 'تعذر حفظ المستخدم عبر الخادم',
          });
        }
        return;
      }
      const res = user.password
        ? await supabaseRef.current.from('app_users').upsert({ ...basePayload, password: user.password }, { onConflict: 'id' })
        : await supabaseRef.current.from('app_users').update(basePayload).eq('id', user.id);
      const { error } = res;
      if (error) {
        if (!handleSupabaseFailure(error)) {
          if (isMissingTableError(error)) {
            console.warn('[Supabase] public.app_users table missing:', error.message || error);
            showToast(
              `تم حفظ حساب "${user.username}" على الخادم بنجاح. لمزامنته مع Supabase، أنشئ جدول public.app_users من SQL Editor.`,
              'info',
              6000
            );
          } else {
            console.warn('[Supabase] User auto-upsert error:', error.message || error);
            recordCloudSyncEvent({
              target: 'app_users',
              action: `حفظ المستخدم (${user.username})`,
              status: 'error',
              message: error.message || 'تعذر حفظ المستخدم في Supabase',
            });
            showToast(`تعذر رفع حساب "${user.username}" إلى Supabase: ${error.message || 'تأكد من جدول app_users'}`, 'warning', 6000);
          }
        }
      } else if (!supabaseConfigRef.current?.connected) {
        setSupabaseConfig((prev) => ({ ...prev, connected: true }));
      }
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase] User auto-upsert note:', err);
      }
    }
  };

  const deleteSingleUserFromSupabase = async (userId: string) => {
    if (!isSupabaseSyncActive()) return;
    try {
      if (supabaseServerProxyActiveRef.current) {
        await proxyDeleteSupabase('app_users', [userId]);
        return;
      }
      if (!supabaseRef.current) return;
      const { error } = await supabaseRef.current.from('app_users').delete().eq('id', userId);
      if (error) handleSupabaseFailure(error);
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase] User delete note:', err);
      }
    }
  };

  const upsertSingleCabActivityToSupabase = async (cab: CabBusinessActivity) => {
    if (!isSupabaseSyncActive() || !supabaseRef.current) return;
    try {
      const payload = {
        id: cab.id,
        activity_name: cab.activityName,
        scope: cab.scope,
        impacted_services: cab.impactedServices,
        service_impact: cab.serviceImpact,
        stop_service_target_system: cab.stopServiceTargetSystem,
        stopped_system_name: cab.stoppedSystemName,
        downtime_required: cab.downtimeRequired,
        date: cab.date,
        start_time: cab.startTime,
        end_time: cab.endTime,
        maintenance_window: cab.maintenanceWindow,
        requestor: cab.requestor,
        tpm: cab.tpm,
        change_management: cab.changeManagement,
        status: cab.status,
        risk_level: cab.riskLevel,
        rollback_plan: cab.rollbackPlan,
        rollback_reason: cab.rollbackReason,
        comments: cab.comments || [],
        audit_trail: cab.auditTrail || [],
        created_at: cab.createdAt || new Date().toISOString(),
      };
      if (supabaseServerProxyActiveRef.current) {
        await proxyUpsertSupabase('cab_activities', [payload]);
        return;
      }
      const { error } = await supabaseRef.current.from('cab_activities').upsert(payload, { onConflict: 'id' });
      if (error) handleSupabaseFailure(error);
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase] CAB auto-upsert note:', err);
      }
    }
  };

  const deleteSingleCabActivityFromSupabase = async (cabId: string) => {
    if (!isSupabaseSyncActive()) return;
    try {
      if (supabaseServerProxyActiveRef.current) {
        await proxyDeleteSupabase('cab_activities', [cabId]);
        return;
      }
      if (!supabaseRef.current) return;
      const { error } = await supabaseRef.current.from('cab_activities').delete().eq('id', cabId);
      if (error) handleSupabaseFailure(error);
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase] CAB delete note:', err);
      }
    }
  };

  const upsertSingleCrisisToSupabase = async (crisis: CrisisIncident) => {
    if (!isSupabaseSyncActive() || !supabaseRef.current) return;
    try {
      const payload = {
        id: crisis.id,
        sender: crisis.sender || 'Tech-IM',
        system_affected: crisis.systemAffected || 'Unknown',
        start_time: crisis.startTime || '',
        closure_time: crisis.closureTime || '',
        impact: crisis.impact || '',
        description: crisis.description || '',
        root_cause: crisis.rootCause || '',
        owner: crisis.owner || '',
        status: crisis.status || 'Open',
        severity: crisis.severity || null,
        notes: crisis.notes || null,
        created_by: crisis.createdBy || null,
        closed_by: crisis.closedBy || null,
        created_at: crisis.createdAt || new Date().toISOString(),
        updated_at: crisis.updatedAt || new Date().toISOString(),
      };
      if (supabaseServerProxyActiveRef.current) {
        await proxyUpsertSupabase('crisis_incidents', [payload]);
        return;
      }
      const { error } = await supabaseRef.current.from('crisis_incidents').upsert(payload, { onConflict: 'id' });
      if (error) handleSupabaseFailure(error);
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase] Crisis auto-upsert note:', err);
      }
    }
  };

  const deleteSingleCrisisFromSupabase = async (crisisId: string) => {
    if (!isSupabaseSyncActive()) return;
    try {
      if (supabaseServerProxyActiveRef.current) {
        await proxyDeleteSupabase('crisis_incidents', [crisisId]);
        return;
      }
      if (!supabaseRef.current) return;
      const { error } = await supabaseRef.current.from('crisis_incidents').delete().eq('id', crisisId);
      if (error) handleSupabaseFailure(error);
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase] Crisis delete note:', err);
      }
    }
  };

  const upsertSinglePersonalTaskToSupabase = async (task: PersonalTask) => {
    if (!isSupabaseSyncActive() || !supabaseRef.current) return;
    try {
      const payload = {
        id: task.id,
        user_id: task.userId,
        user_name: task.userName || null,
        date_key: task.dateKey,
        bucket: task.bucket || 'new',
        title: task.title,
        notes: task.notes || null,
        priority: task.priority || 'Normal',
        waiting_on: task.waitingOn || null,
        follow_up_at: task.followUpAt || null,
        follow_up_date_time: task.followUpDateTime || null,
        reminder_triggered_at: task.reminderTriggeredAt || null,
        reminder_dismissed: Boolean(task.reminderDismissed),
        linked_ticket_id: task.linkedTicketId || null,
        completed_at: task.completedAt || null,
        created_at: task.createdAt || new Date().toISOString(),
        updated_at: task.updatedAt || new Date().toISOString(),
      };
      if (supabaseServerProxyActiveRef.current) {
        await proxyUpsertSupabase('personal_tasks', [payload]);
        return;
      }
      const { error } = await supabaseRef.current.from('personal_tasks').upsert(payload, { onConflict: 'id' });
      if (error && !error.message?.includes('does not exist')) {
        handleSupabaseFailure(error);
      }
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase] PersonalTask upsert note:', err);
      }
    }
  };

  const deleteSinglePersonalTaskFromSupabase = async (taskId: string) => {
    if (!isSupabaseSyncActive()) return;
    try {
      if (supabaseServerProxyActiveRef.current) {
        await proxyDeleteSupabase('personal_tasks', [taskId]);
        return;
      }
      if (!supabaseRef.current) return;
      const { error } = await supabaseRef.current.from('personal_tasks').delete().eq('id', taskId);
      if (error && !error.message?.includes('does not exist')) {
        handleSupabaseFailure(error);
      }
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Supabase] PersonalTask delete note:', err);
      }
    }
  };

  // Global Personal Task Alarm Checker (runs every 10s across all tabs)
  useEffect(() => {
    if (!isAuthenticated || !currentUser) {
      setDueAlarmTasks([]);
      return;
    }

    const checkAlarms = () => {
      const now = Date.now();
      const myTasks = personalTasksRef.current.filter((t) => t.userId === currentUser.id);
      const dueNow: PersonalTask[] = [];
      const newlyTriggeredIds: string[] = [];

      for (const task of myTasks) {
        if (task.bucket === 'done_today' || task.reminderDismissed || !task.followUpDateTime) {
          continue;
        }
        const target = parseLocalDateTime(task.followUpDateTime);
        if (!target) continue;
        if (target.getTime() <= now) {
          dueNow.push(task);
          if (!task.reminderTriggeredAt) {
            newlyTriggeredIds.push(task.id);
          }
        }
      }

      setDueAlarmTasks(dueNow);

      if (newlyTriggeredIds.length > 0) {
        const triggerIso = new Date().toISOString();
        const nextAll = personalTasksRef.current
          .filter((t) => String(t.userId) === String(currentUser.id))
          .map((t) =>
            newlyTriggeredIds.includes(t.id)
              ? { ...t, reminderTriggeredAt: triggerIso, updatedAt: triggerIso }
              : t
          );
        personalTasksRef.current = nextAll;
        setPersonalTasks(nextAll);
        try { localStorage.setItem(getPersonalTasksStorageKey(currentUser.id), JSON.stringify(nextAll)); } catch {}
        syncFullStateToServer({ personalTasks: nextAll });

        if (!soundSettingsRef.current?.muted) {
          playNotificationChime(
            Math.max(soundSettingsRef.current?.volume ?? 0.85, 0.85),
            soundSettingsRef.current?.customNotificationUrl || soundSettingsRef.current?.alarmUrl
          );
        }

        for (const id of newlyTriggeredIds) {
          const task = dueNow.find((d) => d.id === id);
          if (!task) continue;
          addNotification(
            '⏰ تنبيه متابعة مهمة',
            `حان موعد متابعة المهمة: ${task.title}`,
            undefined,
            'warning'
          );
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification('تنبيه متابعة مهمة — مهامي اليومية', {
                body: task.title,
                tag: `personal-task-${task.id}`,
              });
            } catch {}
          }
        }
      }
    };

    checkAlarms();
    const interval = window.setInterval(checkAlarms, 10000);
    return () => window.clearInterval(interval);
  }, [isAuthenticated, currentUser, personalTasks]);

  // Add or Update Ticket
  const handleSaveIssue = async (data: Partial<Issue> & { initialActionNotes?: string }) => {
    if (!isAuthenticatedRef.current) {
      try {
        const res = await fetch('/api/public/customer-tickets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: data.client || '',
            clientEmail: data.clientEmail,
            clientPhone: data.clientPhone,
            tag: data.tag,
            type: data.type,
            desc: data.desc || '',
            priority: data.priority || 'Medium',
          }),
        });
        const resp = await res.json().catch(() => null);
        if (res.ok && resp?.ticket) {
          setPublicCreatedTickets((prev) => [resp.ticket as Issue, ...prev]);
          setShowIssueModal(false);
          setEditingIssue(null);
          showToast(`تم استلام بلاغك بنجاح برقم (${resp.ticket.id})`, 'success');
        } else {
          showToast(resp?.error || 'تعذر تسجيل البلاغ، يرجى المحاولة مجدداً.', 'error');
        }
      } catch {
        showToast('تعذر الاتصال بالخادم، يرجى المحاولة مجدداً.', 'error');
      }
      return;
    }

    const nowIso = new Date().toISOString();
    const currentCat = categories.find((c) => c.name === data.type);
    const slaH = currentCat?.slaHours[data.priority || 'Medium'] || 24;

    if (editingIssue && editingIssue.id) {
      // Update
      const oldStatus = editingIssue.status;
      const oldOwner = editingIssue.owner;

      const updatedTimeline = [...editingIssue.timeline];
      if (oldStatus !== data.status) {
        updatedTimeline.unshift({
          id: `t-${Date.now()}`,
          time: 'الآن',
          actor: currentUser.name,
          title: 'تغيير حالة التذكرة',
          details: `تم تعديل الحالة من (${oldStatus}) إلى (${data.status}).`,
          type: 'status',
        });
      }
      if (oldOwner !== data.owner) {
        updatedTimeline.unshift({
          id: `t-${Date.now() + 1}`,
          time: 'الآن',
          actor: currentUser.name,
          title: 'إعادة تعيين المسؤول',
          details: `تحويل المسؤولية من (${oldOwner}) إلى (${data.owner}).`,
          type: 'assign',
        });
      }

      const nowLabel = new Date().toLocaleString('ar-EG');
      const findLatestMeta = (prefix: string) => {
        for (let idx = 0; idx < editingIssue.timeline.length; idx += 1) {
          const ev = editingIssue.timeline[idx];
          if (ev?.title === prefix && ev.details) {
            return ev.details === 'غير محدد' ? '' : ev.details;
          }
        }
        return '';
      };
      const prevService = editingIssue.serviceSystem ?? findLatestMeta('تحديد الخدمة / النظام');
      const prevNext = editingIssue.nextStep ?? findLatestMeta('تحديث الخطوة القادمة');
      const prevRcOwner =
        editingIssue.rcOwner ??
        (findLatestMeta('الإدارة المسؤولة (RC Owner)') ||
          findLatestMeta('مسؤول السبب الجذري (RC Owner)'));
      const prevRcDept = editingIssue.rcDepartment ?? findLatestMeta('القسم (Department)');
      const prevRootCause = editingIssue.rootCause ?? findLatestMeta('السبب الجذري (Root Cause)');
      const nextService = (data.serviceSystem || '').trim();
      const nextStepVal = (data.nextStep || '').trim();
      const nextRcOwner = (data.rcOwner || '').trim();
      const nextRcDept = (data.rcDepartment || '').trim();
      const nextRootCause = data.rootCause !== undefined ? data.rootCause.trim() : prevRootCause;
      const cleanLastAction = (data.lastAction || '').trim();
      const cleanActionNotes = (data.initialActionNotes || '').trim();

      if (nextService !== prevService) {
        updatedTimeline.unshift({
          id: `t-srv-${Date.now()}`,
          time: nowLabel,
          actor: currentUser.name,
          title: 'تحديد الخدمة / النظام',
          details: nextService || 'غير محدد',
          type: 'status',
        });
      }
      if (nextStepVal !== prevNext) {
        updatedTimeline.unshift({
          id: `t-nxt-${Date.now() + 1}`,
          time: nowLabel,
          actor: currentUser.name,
          title: 'تحديث الخطوة القادمة',
          details: nextStepVal || 'غير محدد',
          type: 'status',
        });
      }
      if (nextRcOwner !== prevRcOwner) {
        updatedTimeline.unshift({
          id: `t-rco-${Date.now() + 2}`,
          time: nowLabel,
          actor: currentUser.name,
          title: 'الإدارة المسؤولة (RC Owner)',
          details: nextRcOwner || 'غير محدد',
          type: 'assign',
        });
      }
      if (nextRcDept !== prevRcDept) {
        updatedTimeline.unshift({
          id: `t-rcd-${Date.now() + 3}`,
          time: nowLabel,
          actor: currentUser.name,
          title: 'القسم (Department)',
          details: nextRcDept || 'غير محدد',
          type: 'status',
        });
      }
      if (nextRootCause !== prevRootCause) {
        updatedTimeline.unshift({
          id: `t-rc-${Date.now() + 4}`,
          time: nowLabel,
          actor: currentUser.name,
          title: 'السبب الجذري (Root Cause)',
          details: nextRootCause || 'غير محدد',
          type: 'status',
        });
      }

      const updatedComments = Array.isArray(editingIssue.comments) ? [...editingIssue.comments] : [];
      if (cleanLastAction || cleanActionNotes) {
        const commentText =
          cleanLastAction && cleanActionNotes
            ? `📌 آخر إجراء: ${cleanLastAction}\n📝 ملاحظات: ${cleanActionNotes}`
            : cleanLastAction
            ? `📌 آخر إجراء: ${cleanLastAction}`
            : cleanActionNotes;
        updatedTimeline.unshift({
          id: `t-act-${Date.now() + 2}`,
          time: nowLabel,
          actor: currentUser.name,
          title: cleanLastAction ? `آخر إجراء: ${cleanLastAction}` : 'تحديث وملاحظات متابعة',
          details: cleanActionNotes || cleanLastAction,
          type: 'comment',
        });
        updatedComments.unshift({
          id: `c-${Date.now()}`,
          user: currentUser.name,
          text: commentText,
          time: nowIso,
        });
      }

      const { initialActionNotes: _ignoredNotes, ...cleanIssueData } = data;
      const nextStatus = cleanIssueData.status || editingIssue.status;
      const isClosingEdit = nextStatus === 'Resolved' || nextStatus === 'Closed';
      const nextClosedBy = isClosingEdit
        ? (cleanIssueData.closedBy?.trim() || editingIssue.closedBy || currentUser.name)
        : undefined;
      const updatedIssue = {
        ...editingIssue,
        ...cleanIssueData,
        serviceSystem: nextService || undefined,
        nextStep: nextStepVal || undefined,
        rcOwner: nextRcOwner || undefined,
        rcDepartment: nextRcDept || undefined,
        rootCause: nextRootCause || undefined,
        resolvedAt: isClosingEdit ? (editingIssue.resolvedAt || nowIso) : undefined,
        closedBy: nextClosedBy,
        lastAction: cleanLastAction || editingIssue.lastAction,
        lastActionAt: cleanLastAction ? nowIso : editingIssue.lastActionAt,
        comments: updatedComments,
        timeline: updatedTimeline,
      } as Issue;

      const nextIssues = issuesRef.current.map((i) => (i.id === editingIssue.id ? updatedIssue : i));
      issuesRef.current = nextIssues;
      setIssues(nextIssues);
      try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}

      // Broadcast update across team
      realtimeHub.broadcast(
        'ticket:updated',
        {
          issue: updatedIssue,
          changeType: 'تعديل تذكرة',
          details: `تم تحديث بيانات التذكرة ${editingIssue.id}`,
        },
        currentUser.name
      );

      // Persist immediately to Express server database so close/reopen keeps changes
      syncFullStateToServer({ issues: nextIssues });

      // Immediately save/upsert to Supabase Table Editor!
      upsertSingleIssueToSupabase(updatedIssue);

      addAuditLog('تعديل تذكرة', `تم تحديث بيانات التذكرة ${editingIssue.id}`);
      addNotification(
        `تحديث التذكرة [${editingIssue.id}] 🔄`,
        `تم تعديل بيانات التذكرة للعميل (${updatedIssue.client}) وحفظ التغييرات`,
        editingIssue.id,
        'info'
      );
      setEditingIssue(null);
    } else {
      // Create new ticket and persist IMMEDIATELY before any network calls
      let nextNum = 1001;
      const existingIds = new Set(issues.map((i) => i.id.toUpperCase()));
      const deletedIds = deletedIssueIdsRef.current;
      while (existingIds.has(`INC-${nextNum}`) || deletedIds.has(`INC-${nextNum}`)) {
        nextNum++;
      }
      const newId = `INC-${nextNum}`;
      const initialStatus = data.status || 'Open';
      const isWorking = initialStatus === 'In Progress';
      const isClosingNew = initialStatus === 'Resolved' || initialStatus === 'Closed';
      const newIssue: Issue = {
        id: newId,
        client: data.client || 'عميل جديد',
        clientEmail: data.clientEmail,
        clientPhone: data.clientPhone,
        tag: data.tag || tags[0] || 'VIP Client',
        type: data.type || categories[0]?.name || 'تقني / Technical',
        desc: data.desc || '',
        assigned: data.assigned || categories[0]?.assignedTeam || 'فريق الدعم',
        owner: data.owner || currentUser.name,
        isExternalOwner: data.isExternalOwner,
        externalOwnerDetails: data.externalOwnerDetails,
        priority: data.priority || 'Medium',
        status: initialStatus,
        createdAt: nowIso,
        dueDate: calculateDueDate(nowIso, data.priority || 'Medium', slaH),
        resolvedAt: isClosingNew ? nowIso : undefined,
        closedBy: isClosingNew ? (data.closedBy?.trim() || currentUser.name) : undefined,
        workTime: 0,
        isWorkingNow: isWorking,
        activeWorker: isWorking ? currentUser.name : null,
        csat: 5,
        submittedByClient: isClientSubmission,
        attachment: data.attachment,
        serviceSystem: data.serviceSystem?.trim() || undefined,
        nextStep: data.nextStep?.trim() || undefined,
        rcOwner: data.rcOwner?.trim() || undefined,
        rcDepartment: data.rcDepartment?.trim() || undefined,
        rootCause: data.rootCause?.trim() || undefined,
        lastAction: data.lastAction?.trim() || undefined,
        lastActionAt: data.lastAction?.trim() ? nowIso : undefined,
        comments: (() => {
          const cleanAct = (data.lastAction || '').trim();
          const cleanNotes = (data.initialActionNotes || '').trim();
          if (!cleanAct && !cleanNotes) return [];
          const commentText =
            cleanAct && cleanNotes
              ? `📌 آخر إجراء: ${cleanAct}\n📝 ملاحظات: ${cleanNotes}`
              : cleanAct
              ? `📌 آخر إجراء: ${cleanAct}`
              : cleanNotes;
          return [
            {
              id: `c-${Date.now()}`,
              user: currentUser.name,
              text: commentText,
              time: nowIso,
            },
          ];
        })(),
        timeline: (() => {
          const nowLabel = new Date().toLocaleString('ar-EG');
          const entries: Issue['timeline'] = [
            {
              id: `t-${Date.now()}`,
              time: 'الآن',
              actor: currentUser.name,
              title: data.isExternalOwner ? 'تكليف طرف خارجي بالبلاغ 🌐' : 'إنشاء التذكرة سحابياً 🌐',
              details: data.isExternalOwner
                ? `تم تسجيل البلاغ وإسناده للطرف الخارجي (${data.owner}) مع تفاصيل المتابعة.`
                : `تم تسجيل البلاغ بحالة (${initialStatus}) ومزامنته سحابياً لجميع أعضاء الفريق بواسطة ${currentUser.name}.`,
              type: 'create',
            },
          ];
          const cleanSrv = (data.serviceSystem || '').trim();
          const cleanNxt = (data.nextStep || '').trim();
          const cleanRcO = (data.rcOwner || '').trim();
          const cleanRcD = (data.rcDepartment || '').trim();
          const cleanRc = (data.rootCause || '').trim();
          const cleanAct = (data.lastAction || '').trim();
          const cleanNotes = (data.initialActionNotes || '').trim();

          if (cleanSrv) {
            entries.unshift({
              id: `t-srv-${Date.now() + 1}`,
              time: nowLabel,
              actor: currentUser.name,
              title: 'تحديد الخدمة / النظام',
              details: cleanSrv,
              type: 'status',
            });
          }
          if (cleanNxt) {
            entries.unshift({
              id: `t-nxt-${Date.now() + 2}`,
              time: nowLabel,
              actor: currentUser.name,
              title: 'تحديث الخطوة القادمة',
              details: cleanNxt,
              type: 'status',
            });
          }
          if (cleanRcO) {
            entries.unshift({
              id: `t-rco-${Date.now() + 3}`,
              time: nowLabel,
              actor: currentUser.name,
              title: 'الإدارة المسؤولة (RC Owner)',
              details: cleanRcO,
              type: 'assign',
            });
          }
          if (cleanRcD) {
            entries.unshift({
              id: `t-rcd-${Date.now() + 4}`,
              time: nowLabel,
              actor: currentUser.name,
              title: 'القسم (Department)',
              details: cleanRcD,
              type: 'status',
            });
          }
          if (cleanRc) {
            entries.unshift({
              id: `t-rc-${Date.now() + 5}`,
              time: nowLabel,
              actor: currentUser.name,
              title: 'السبب الجذري (Root Cause)',
              details: cleanRc,
              type: 'status',
            });
          }
          if (cleanAct || cleanNotes) {
            entries.unshift({
              id: `t-act-${Date.now() + 6}`,
              time: nowLabel,
              actor: currentUser.name,
              title: cleanAct ? `آخر إجراء: ${cleanAct}` : 'تحديث وملاحظات متابعة',
              details: cleanNotes || cleanAct,
              type: 'comment',
            });
          }
          return entries;
        })(),
      };

      const nextIssues = [
        newIssue,
        ...issuesRef.current.map((i) => (i.isWorkingNow ? { ...i, isWorkingNow: false, activeWorker: null } : i)),
      ];

      // 1. Synchronous UI + ref + localStorage update (survives immediate tab close!)
      issuesRef.current = nextIssues;
      setIssues(nextIssues);
      try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}

      // 2. Immediate Realtime Hub broadcast & server DB persistence
      realtimeHub.broadcast(
        'ticket:created',
        { issue: newIssue, location: currentUser.department || 'الفرع الرئيسي' },
        currentUser.name
      );
      syncFullStateToServer({ issues: nextIssues });

      addAuditLog('إنشاء تذكرة', `تم تسجيل بلاغ جديد برقم ${newIssue.id} للعميل ${newIssue.client} وبدء عداد العمل فوراً`);
      addNotification(
        `تذكرة جديدة واردة الآن [${newIssue.id}] 🚀`,
        `للعميل: ${newIssue.client || 'عميل جديد'} • الأولوية: ${newIssue.priority}`,
        newIssue.id,
        'success'
      );

      if (!soundSettingsRef.current.muted) {
        try {
          const soundUrl = soundSettingsRef.current.customNotificationUrl || soundSettingsRef.current.alarmUrl;
          if (soundUrl) {
            const sound = new Audio(soundUrl);
            sound.volume = soundSettingsRef.current.volume || 0.8;
            sound.play().catch(() => {});
          }
        } catch {}
      }

      setDetailIssue(newIssue);
      setShowDetailsModal(true);

      // 3. Background Supabase sync if active (never blocks local/server persistence)
      if (isSupabaseSyncActive()) {
        upsertSingleIssueToSupabase(newIssue).catch(() => {});
      }
    }
  };

  const handleBulkImportIssues = async (drafts: ImportedTicketDraft[], updateExistingById: boolean) => {
    if (!drafts || drafts.length === 0) return;

    const nowIso = new Date().toISOString();
    const existingIds = new Set(issues.map((i) => i.id.toUpperCase()));
    const deletedIds = deletedIssueIdsRef.current;
    let nextNum = 1001;

    const allocNextId = () => {
      while (existingIds.has(`INC-${nextNum}`) || deletedIds.has(`INC-${nextNum}`)) {
        nextNum++;
      }
      const id = `INC-${nextNum}`;
      existingIds.add(id);
      return id;
    };

    let createdCount = 0;
    let updatedCount = 0;
    const upsertedList: Issue[] = [];

    const nextList = [...issuesRef.current];

    drafts.forEach((d) => {
      const cleanId = d.id?.trim();
      const existingIdx =
        updateExistingById && cleanId
          ? nextList.findIndex((item) => item.id.toLowerCase() === cleanId.toLowerCase())
          : -1;

      const hasExternal = Boolean(d.isExternalOwner || d.externalCompany || d.externalTicketId);
      const externalDetails = hasExternal
        ? {
            name: d.owner || 'مسؤول خارجي',
            company: d.externalCompany,
            role: d.externalRole || 'مورد معتمد (Vendor)',
            phone: d.externalPhone,
            email: d.externalEmail,
            externalTicketId: d.externalTicketId,
            notes: d.externalNotes,
          }
        : undefined;

      if (existingIdx >= 0) {
        const old = nextList[existingIdx];
        const nextImportedStatus = d.status || old.status;
        const isClosingImported = nextImportedStatus === 'Resolved' || nextImportedStatus === 'Closed';
        const matchedCat = categories.find((c) => c.name === (d.type || old.type));
        const slaH = matchedCat ? matchedCat.slaHours[d.priority || old.priority] : undefined;
        let createdIso = d.createdAt ? d.createdAt : (old.createdAt || nowIso);
        if (d.createdAt) {
          const parsed = new Date(d.createdAt);
          if (!isNaN(parsed.getTime())) createdIso = parsed.toISOString();
        }

        const updated: Issue = {
          ...old,
          client: d.client || old.client,
          clientEmail: d.clientEmail || old.clientEmail,
          clientPhone: d.clientPhone || old.clientPhone,
          tag: d.tag || old.tag,
          serviceSystem: d.serviceSystem || old.serviceSystem,
          type: d.type || old.type,
          desc: d.desc || old.desc,
          assigned: d.assigned || old.assigned,
          owner: d.owner || old.owner,
          rcOwner: d.rcOwner || old.rcOwner,
          rcDepartment: d.rcDepartment || old.rcDepartment,
          priority: d.priority || old.priority,
          status: nextImportedStatus,
          resolvedAt: isClosingImported ? (old.resolvedAt || nowIso) : undefined,
          closedBy: isClosingImported
            ? (d.closedBy?.trim() || old.closedBy || currentUser.name)
            : undefined,
          createdAt: createdIso,
          dueDate: calculateDueDate(createdIso, d.priority || old.priority || 'Medium', slaH),
          nextStep: d.nextStep || old.nextStep,
          lastAction: d.lastAction || old.lastAction,
          lastActionAt: d.lastAction ? nowIso : old.lastActionAt,
          isExternalOwner: hasExternal ? true : old.isExternalOwner,
          externalOwnerDetails: externalDetails || old.externalOwnerDetails,
          timeline: [
            {
              id: `t-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
              actor: currentUser.name,
              title: 'تحديث بيانات التذكرة عبر استيراد شيت Excel 📊',
              details: d.notes || `تم تحديث التذكرة من الشيت المرفوع بواسطة ${currentUser.name}`,
              type: 'status',
            },
            ...(old.timeline || []),
          ],
        };
        nextList[existingIdx] = updated;
        upsertedList.push(updated);
        updatedCount++;
      } else {
        const finalId =
          cleanId && !existingIds.has(cleanId.toUpperCase()) && !deletedIds.has(cleanId.toUpperCase())
            ? cleanId
            : allocNextId();
        existingIds.add(finalId.toUpperCase());

        const matchedCat = categories.find((c) => c.name === d.type);
        const slaH = matchedCat ? matchedCat.slaHours[d.priority] : undefined;
        let createdIso = nowIso;
        if (d.createdAt) {
          const parsed = new Date(d.createdAt);
          if (!isNaN(parsed.getTime())) createdIso = parsed.toISOString();
        }

        const nowLabel = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
        const timelineEntries: Issue['timeline'] = [
          {
            id: `t-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: 'الآن',
            actor: currentUser.name,
            title: 'استيراد التذكرة من شيت Excel 📊',
            details: d.notes || `تم استيراد المشكلة ضمن دفعة (${drafts.length}) بواسطة ${currentUser.name}`,
            type: 'create',
          },
        ];
        if (d.serviceSystem) {
          timelineEntries.unshift({
            id: `t-imp-srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: nowLabel,
            actor: currentUser.name,
            title: 'تحديد الخدمة / النظام',
            details: d.serviceSystem,
            type: 'status',
          });
        }
        if (d.nextStep) {
          timelineEntries.unshift({
            id: `t-imp-nxt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: nowLabel,
            actor: currentUser.name,
            title: 'تحديث الخطوة القادمة',
            details: d.nextStep,
            type: 'status',
          });
        }
        if (d.rcOwner) {
          timelineEntries.unshift({
            id: `t-imp-rco-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: nowLabel,
            actor: currentUser.name,
            title: 'الإدارة المسؤولة (RC Owner)',
            details: d.rcOwner,
            type: 'assign',
          });
        }
        if (d.rcDepartment) {
          timelineEntries.unshift({
            id: `t-imp-rcd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: nowLabel,
            actor: currentUser.name,
            title: 'القسم (Department)',
            details: d.rcDepartment,
            type: 'status',
          });
        }
        if (d.lastAction) {
          timelineEntries.unshift({
            id: `t-imp-act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: nowLabel,
            actor: currentUser.name,
            title: `آخر إجراء: ${d.lastAction}`,
            details: d.notes || d.lastAction,
            type: 'comment',
          });
        }

        const newImportedStatus = d.status || 'Open';
        const isClosingNewImport = newImportedStatus === 'Resolved' || newImportedStatus === 'Closed';
        const createdIssue: Issue = {
          id: finalId,
          client: d.client || 'عميل مستورد',
          clientEmail: d.clientEmail,
          clientPhone: d.clientPhone,
          tag: d.tag || tags[0] || 'VIP Client',
          serviceSystem: d.serviceSystem,
          type: d.type || categories[0]?.name || 'تقني / Technical',
          desc: d.desc || '',
          assigned: d.assigned || matchedCat?.assignedTeam || 'فريق الدعم',
          owner: d.owner || currentUser.name,
          rcOwner: d.rcOwner,
          rcDepartment: d.rcDepartment,
          priority: d.priority || 'Medium',
          status: newImportedStatus,
          resolvedAt: isClosingNewImport ? nowIso : undefined,
          closedBy: isClosingNewImport
            ? (d.closedBy?.trim() || currentUser.name)
            : (d.closedBy?.trim() || undefined),
          nextStep: d.nextStep,
          lastAction: d.lastAction,
          lastActionAt: d.lastAction ? nowIso : undefined,
          isExternalOwner: hasExternal,
          externalOwnerDetails: externalDetails,
          createdAt: createdIso,
          dueDate: calculateDueDate(createdIso, d.priority || 'Medium', slaH),
          workTime: 0,
          isWorkingNow: false,
          activeWorker: null,
          csat: 5,
          comments: [],
          timeline: timelineEntries,
        };
        nextList.unshift(createdIssue);
        upsertedList.push(createdIssue);
        createdCount++;
      }
    });

    issuesRef.current = nextList;
    setIssues(nextList);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextList)); } catch {}
    syncFullStateToServer({ issues: nextList });

    // Attempt batch sync to Supabase in background
    try {
      if (upsertedList.length > 0 && isSupabaseSyncActive() && supabaseRef.current) {
        const payloads = upsertedList.map((item) => ({
          id: item.id,
          client: item.client || '',
          client_email: item.clientEmail || null,
          client_phone: item.clientPhone || null,
          tag: item.tag || '',
          type: item.type || '',
          desc_text: item.desc || '',
          assigned: item.assigned || '',
          owner: item.owner || '',
          priority: item.priority || 'Medium',
          status: item.status || 'Open',
          worktime: item.workTime || 0,
          csat: item.csat || 5,
          created_at: item.createdAt,
          due_date: item.dueDate,
          comments: item.comments || [],
          timeline: item.timeline || [],
          is_external_owner: item.isExternalOwner || false,
          external_owner_details: item.externalOwnerDetails || null,
        }));
        const { error } = await supabaseRef.current.from('issues').upsert(payloads);
        if (error) handleSupabaseFailure(error);
      }
    } catch (err) {
      if (!handleSupabaseFailure(err)) {
        console.warn('[Bulk Import Supabase Sync Warning]:', err);
      }
    }

    addAuditLog(
      'استيراد شيت مشاكل',
      `تم استيراد ${createdCount} تذكرة جديدة وتحديث ${updatedCount} تذكرة دفعة واحدة`
    );
    addNotification(
      'تم استيراد شيت المشاكل بنجاح 📊',
      `تم إضافة ${createdCount} مشكلة جديدة وتحديث ${updatedCount} مشكلة داخل سجل المشاكل.`,
      undefined,
      'success'
    );
  };

  // Explicitly Start Work Timer on a ticket (guarantees synchronous real-time precision)
  const handleStartTimer = (issue: Issue) => {
    if (issue.isWorkingNow) return;
    const nowIso = new Date().toISOString();
    const updatedTimeline = [...issue.timeline];
    updatedTimeline.unshift({
      id: `t-${Date.now()}`,
      time: 'الآن',
      actor: currentUser.name,
      title: 'بدء جلسة العمل تلقائياً ⏱️',
      details: `بدأ الموظف ${currentUser.name} العمل على التذكرة وتشغيل المؤقت.`,
      type: 'timer',
    });

    const targetUpdated: Issue = {
      ...issue,
      isWorkingNow: true,
      timerStartedAt: nowIso,
      activeWorker: currentUser.name,
      status: issue.status === 'Open' ? ('In Progress' as IssueStatus) : issue.status,
      timeline: updatedTimeline,
    };

    const pausedOthers: Issue[] = [];
    const nextIssues = issuesRef.current.map((item) => {
      if (item.id === issue.id) {
        return targetUpdated;
      } else if (item.isWorkingNow) {
        const elapsed = item.timerStartedAt
          ? Math.max(0, Math.floor((Date.now() - new Date(item.timerStartedAt).getTime()) / 1000))
          : 0;
        const paused: Issue = {
          ...item,
          workTime: (item.workTime || 0) + elapsed,
          isWorkingNow: false,
          timerStartedAt: null,
          activeWorker: null,
        };
        pausedOthers.push(paused);
        return paused;
      }
      return item;
    });
    issuesRef.current = nextIssues;
    setIssues(nextIssues);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}
    syncFullStateToServer({ issues: nextIssues });

    setDetailIssue((prev) => (prev && prev.id === issue.id ? { ...prev, ...targetUpdated } : prev));
    realtimeSync.broadcastTicketUpdate(
      targetUpdated,
      currentUser.name,
      'بدء عداد العمل ⏱️',
      `بدأ العمل الفعلي للتذكرة ${issue.id}`
    );
    realtimeHub.broadcast(
      'ticket:updated',
      {
        issue: targetUpdated,
        changeType: 'بدء عداد العمل ⏱️',
        details: `بدأ العمل الفعلي للتذكرة ${issue.id}`,
      },
      currentUser.name
    );
    upsertSingleIssueToSupabase(targetUpdated);

    pausedOthers.forEach((paused) => {
      realtimeSync.broadcastTicketUpdate(
        paused,
        currentUser.name,
        'إيقاف مؤقت للعداد ⏸️',
        `تم إيقاف مؤقت التذكرة ${paused.id}`
      );
      realtimeHub.broadcast(
        'ticket:updated',
        {
          issue: paused,
          changeType: 'إيقاف مؤقت للعداد ⏸️',
          details: `تم إيقاف مؤقت التذكرة ${paused.id}`,
        },
        currentUser.name
      );
      upsertSingleIssueToSupabase(paused);
    });

    addAuditLog('بدء عداد تذكرة', `تشغيل مؤقت العمل للتذكرة ${issue.id}`);
    addNotification(
      `بدء مؤقت العمل [${issue.id}] ⏱️`,
      `بدأ العمل الفعلي وحساب الوقت المستغرق للتذكرة ${issue.id}`,
      issue.id,
      'info'
    );
  };

  // Explicitly Pause Work Timer on a ticket
  const handlePauseTimer = (issue: Issue) => {
    if (!issue.isWorkingNow) return;
    const elapsed = issue.timerStartedAt
      ? Math.max(0, Math.floor((Date.now() - new Date(issue.timerStartedAt).getTime()) / 1000))
      : 0;
    const newWorkTime = (issue.workTime || 0) + elapsed;
    const updatedTimeline = [...issue.timeline];
    updatedTimeline.unshift({
      id: `t-${Date.now()}`,
      time: 'الآن',
      actor: currentUser.name,
      title: 'إيقاف مؤقت للعداد ⏸️',
      details: `تم إيقاف مؤقت العمل عند ${newWorkTime} ثانية.`,
      type: 'timer',
    });

    const targetUpdated: Issue = {
      ...issue,
      workTime: newWorkTime,
      isWorkingNow: false,
      timerStartedAt: null,
      activeWorker: null,
      timeline: updatedTimeline,
    };

    const nextIssues = issuesRef.current.map((item) => (item.id === issue.id ? targetUpdated : item));
    issuesRef.current = nextIssues;
    setIssues(nextIssues);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}
    syncFullStateToServer({ issues: nextIssues });

    setDetailIssue((prev) => (prev && prev.id === issue.id ? { ...prev, ...targetUpdated } : prev));
    realtimeSync.broadcastTicketUpdate(
      targetUpdated,
      currentUser.name,
      'إيقاف مؤقت للعداد ⏸️',
      `تم إيقاف مؤقت العمل عند ${targetUpdated.workTime} ثانية`
    );
    realtimeHub.broadcast(
      'ticket:updated',
      {
        issue: targetUpdated,
        changeType: 'إيقاف مؤقت للعداد ⏸️',
        details: `تم إيقاف مؤقت العمل عند ${targetUpdated.workTime} ثانية`,
      },
      currentUser.name
    );
    upsertSingleIssueToSupabase(targetUpdated);

    addAuditLog('إيقاف عداد تذكرة', `إيقاف مؤقت العمل للتذكرة ${issue.id}`);
    addNotification(
      `إيقاف مؤقت العمل [${issue.id}] ⏸️`,
      `تم إيقاف مؤقت العمل مؤقتاً للتذكرة ${issue.id}`,
      issue.id,
      'warning'
    );
  };

  // Toggle Work Timer on a ticket
  const handleToggleTimer = (issue: Issue) => {
    if (issue.isWorkingNow) {
      handlePauseTimer(issue);
    } else {
      handleStartTimer(issue);
    }
  };

  // Open ticket details modal and automatically start the stopwatch timer if not closed/resolved
  const handleOpenTicketDetails = (ticket: Issue) => {
    const isUnresolved = ticket.status !== 'Resolved' && ticket.status !== 'Closed';

    if (isUnresolved) {
      if (!ticket.isWorkingNow) {
        handleStartTimer(ticket);
      }
      setDetailIssue(
        ticket.isWorkingNow
          ? ticket
          : {
              ...ticket,
              isWorkingNow: true,
              timerStartedAt: new Date().toISOString(),
              activeWorker: currentUser.name,
              status: ticket.status === 'Open' ? 'In Progress' : ticket.status,
            }
      );
    } else {
      setDetailIssue(ticket);
    }

    setShowDetailsModal(true);
  };

  // Quick Status Change
  const handleQuickStatusChange = (issue: Issue, newStatus: IssueStatus) => {
    let updatedIssueToBroadcast: Issue | null = null;
    const isClosing = newStatus === 'Resolved' || newStatus === 'Closed';

    const nextIssues = issuesRef.current.map((i) => {
      if (i.id === issue.id) {
        const updatedTimeline = [...i.timeline];
        updatedTimeline.unshift({
          id: `t-${Date.now()}`,
          time: 'الآن',
          actor: currentUser.name,
          title: 'تغيير الحالة السريع',
          details: `تم تحويل الحالة من (${i.status}) إلى (${newStatus}).`,
          type: 'status',
        });

        const elapsed = (i.isWorkingNow && i.timerStartedAt)
          ? Math.max(0, Math.floor((Date.now() - new Date(i.timerStartedAt).getTime()) / 1000))
          : 0;

        const updated: Issue = {
          ...i,
          status: newStatus,
          workTime: isClosing ? (i.workTime || 0) + elapsed : i.workTime,
          isWorkingNow: isClosing ? false : i.isWorkingNow,
          timerStartedAt: isClosing ? null : i.timerStartedAt,
          activeWorker: isClosing ? null : i.activeWorker,
          resolvedAt: isClosing ? new Date().toISOString() : undefined,
          closedBy: isClosing ? (i.closedBy || currentUser.name) : undefined,
          timeline: updatedTimeline,
        };
        updatedIssueToBroadcast = updated;
        return updated;
      }
      return i;
    });

    issuesRef.current = nextIssues;
    setIssues(nextIssues);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}
    syncFullStateToServer({ issues: nextIssues });

    if (updatedIssueToBroadcast) {
      realtimeSync.broadcastTicketUpdate(
        updatedIssueToBroadcast,
        currentUser.name,
        'تغيير الحالة',
        `تم تحويل الحالة إلى (${newStatus})`
      );
      upsertSingleIssueToSupabase(updatedIssueToBroadcast);
    }

    addAuditLog('تحديث حالة', `تحويل حالة التذكرة ${issue.id} إلى ${newStatus}`);
    addNotification(
      `تغيير حالة التذكرة [${issue.id}] 🔄`,
      `تم تغيير الحالة إلى (${newStatus}) بنجاح`,
      issue.id,
      'warning'
    );
  };

  // Bulk Status Change
  const handleBulkChangeStatus = (issueIds: string[], newStatus: IssueStatus) => {
    const updatedIssuesToPersist: Issue[] = [];
    const isClosing = newStatus === 'Resolved' || newStatus === 'Closed';

    const nextIssues = issuesRef.current.map((item) => {
      if (issueIds.includes(item.id)) {
        const updatedTimeline = [...item.timeline];
        updatedTimeline.unshift({
          id: `t-${Date.now()}`,
          time: 'الآن',
          actor: currentUser.name,
          title: 'تحديث جماعي للحالة',
          details: `تم تحويل الحالة جماعياً إلى (${newStatus}).`,
          type: 'status',
        });

        const elapsed = (item.isWorkingNow && item.timerStartedAt)
          ? Math.max(0, Math.floor((Date.now() - new Date(item.timerStartedAt).getTime()) / 1000))
          : 0;

        const updated: Issue = {
          ...item,
          status: newStatus,
          workTime: isClosing ? (item.workTime || 0) + elapsed : item.workTime,
          isWorkingNow: isClosing ? false : item.isWorkingNow,
          timerStartedAt: isClosing ? null : item.timerStartedAt,
          activeWorker: isClosing ? null : item.activeWorker,
          resolvedAt: isClosing ? new Date().toISOString() : undefined,
          closedBy: isClosing ? (item.closedBy || currentUser.name) : undefined,
          timeline: updatedTimeline,
        };
        updatedIssuesToPersist.push(updated);
        return updated;
      }
      return item;
    });

    issuesRef.current = nextIssues;
    setIssues(nextIssues);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}
    syncFullStateToServer({ issues: nextIssues });

    updatedIssuesToPersist.forEach((iss) => {
      realtimeSync.broadcastTicketUpdate(
        iss,
        currentUser.name,
        'تحديث جماعي للحالة',
        `تحويل الحالة إلى ${newStatus}`
      );
      upsertSingleIssueToSupabase(iss);
    });
    addAuditLog('تحديث جماعي', `تم تعديل حالة ${issueIds.length} تذكرة إلى ${newStatus}`);
    addNotification(
      `تحديث جماعي للحالة 🔄`,
      `تم تحويل حالة ${issueIds.length} تذكرة إلى (${newStatus})`,
      undefined,
      'info'
    );
  };

  // Bulk Delete Selected Tickets
  const handleBulkDelete = async (issueIds: string[]) => {
    issueIds.forEach((id) => deletedIssueIdsRef.current.add(id));
    saveDeletedIssueIds(deletedIssueIdsRef.current);
    const next = issuesRef.current.filter((i) => !issueIds.includes(i.id));
    issuesRef.current = next;
    setIssues(next);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ issues: next });

    await deleteBulkIssuesFromSupabase(issueIds);
    realtimeHub.broadcast('ticket:bulk_deleted', { issueIds }, currentUser.name);
    addAuditLog('حذف جماعي', `تم حذف ${issueIds.length} تذكرة نهائياً.`);
    addNotification(
      `حذف جماعي للتذاكر 🗑️`,
      `تم حذف ${issueIds.length} تذكرة نهائياً من المنظومة`,
      undefined,
      'danger'
    );
  };

  // Delete Single Issue
  const handleDeleteIssue = async (issueId: string) => {
    deletedIssueIdsRef.current.add(issueId);
    saveDeletedIssueIds(deletedIssueIdsRef.current);
    const next = issuesRef.current.filter((i) => i.id !== issueId);
    issuesRef.current = next;
    setIssues(next);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(next)); } catch {}
    syncFullStateToServer({ issues: next });

    await deleteSingleIssueFromSupabase(issueId);
    realtimeHub.broadcast('ticket:deleted', { issueId }, currentUser.name);
    addAuditLog('حذف تذكرة', `تم حذف التذكرة ${issueId} نهائياً.`);
    addNotification(
      `حذف تذكرة [${issueId}] 🗑️`,
      `تم حذف التذكرة ${issueId} نهائياً من المنظومة`,
      undefined,
      'danger'
    );
  };

  // Delete ALL Tickets (Wipe All)
  const handleClearAllTickets = async () => {
    issuesRef.current.forEach((i) => deletedIssueIdsRef.current.add(i.id));
    saveDeletedIssueIds(deletedIssueIdsRef.current);
    issuesRef.current = [];
    setIssues([]);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', '[]'); } catch {}
    syncFullStateToServer({ issues: [] });

    if (isSupabaseSyncActive()) {
      try {
        const client = getSupabaseClient();
        const { error } = await client.from('issues').delete().neq('id', '0');
        if (error && !handleSupabaseFailure(error)) {
          console.warn('Supabase Clear All Notice:', error.message || error);
        }
      } catch (err) {
        handleSupabaseFailure(err);
      }
    }

    realtimeSync.broadcastClearAllTickets(currentUser.name);
    addAuditLog('تفريغ كافة التذاكر', 'تم مسح وتفريغ كافة التذاكر من المنظومة والسحابة نهائياً.');
    addNotification(
      `تفريغ كافة التذاكر 🗑️`,
      'تم مسح وتفريغ كافة التذاكر من المنظومة وقاعدة البيانات',
      undefined,
      'danger'
    );
  };

  // Resolve Ticket with Reason
  const handleConfirmResolve = (issueId: string, reason: string, rootCause?: string, closedBy?: string) => {
    const nowIso = new Date().toISOString();
    const nowLabel = new Date().toLocaleString('ar-EG');
    const cleanRootCause = (rootCause || '').trim();
    const closerName = (closedBy || '').trim() || currentUser.name;
    let resolvedIssueToBroadcast: Issue | null = null;

    const nextIssues = issuesRef.current.map((item) => {
      if (item.id === issueId) {
        const updatedTimeline = [...item.timeline];
        updatedTimeline.unshift({
          id: `t-${Date.now()}`,
          time: 'الآن',
          actor: closerName,
          title: 'حل وإغلاق البلاغ 🟢',
          details: cleanRootCause
            ? `تم حل المشكلة واعتماد الإجراء: ${reason} • السبب الجذري: ${cleanRootCause} • أُغلقت بواسطة: ${closerName}`
            : `تم حل المشكلة واعتماد الإجراء: ${reason} • أُغلقت بواسطة: ${closerName}`,
          type: 'resolve',
        });

        if (cleanRootCause && cleanRootCause !== (item.rootCause || '').trim()) {
          updatedTimeline.unshift({
            id: `t-rc-${Date.now() + 1}`,
            time: nowLabel,
            actor: closerName,
            title: 'السبب الجذري (Root Cause)',
            details: cleanRootCause,
            type: 'resolve',
          });
        }

        const updatedComments = [...(item.comments || [])];
        updatedComments.push({
          id: `c-${Date.now()}`,
          user: closerName,
          text: cleanRootCause
            ? `🔒 تم حل وإغلاق التذكرة بواسطة (${closerName}). الإجراء المعتمد: ${reason}\n📌 السبب الجذري (Root Cause): ${cleanRootCause}`
            : `🔒 تم حل وإغلاق التذكرة بواسطة (${closerName}). الإجراء المعتمد: ${reason}`,
          time: 'الآن',
        });

        const resolved: Issue = {
          ...item,
          status: 'Resolved' as IssueStatus,
          resolutionReason: reason,
          rootCause: cleanRootCause || item.rootCause,
          resolvedAt: nowIso,
          closedBy: closerName,
          isWorkingNow: false,
          activeWorker: null,
          comments: updatedComments,
          timeline: updatedTimeline,
        };
        resolvedIssueToBroadcast = resolved;
        return resolved;
      }
      return item;
    });

    issuesRef.current = nextIssues;
    setIssues(nextIssues);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}
    syncFullStateToServer({ issues: nextIssues });

    if (resolvedIssueToBroadcast) {
      realtimeSync.broadcastTicketUpdate(
        resolvedIssueToBroadcast,
        currentUser.name,
        'حل التذكرة',
        `تم حل التذكرة: ${reason}`
      );
      upsertSingleIssueToSupabase(resolvedIssueToBroadcast);
    }

    addAuditLog('حل تذكرة', `إغلاق التذكرة ${issueId} وسبب الحل: ${reason}`);
    addNotification(
      `حل وإغلاق التذكرة [${issueId}] 🟢`,
      `تم اعتماد حل التذكرة: ${reason}`,
      issueId,
      'success'
    );
    setResolvingIssue(null);
  };

  // CSAT Rating Update
  const handleUpdateCsat = (issueId: string, rating: number) => {
    let updatedIssueToPersist: Issue | null = null;
    const nextIssues = issuesRef.current.map((item) => {
      if (item.id === issueId) {
        const updatedTimeline = [...item.timeline];
        updatedTimeline.unshift({
          id: `t-${Date.now()}`,
          time: 'الآن',
          actor: currentUser.name,
          title: 'تقييم رضا العميل (CSAT)',
          details: `تم تسجيل تقييم الخدمة (${rating} من 5).`,
          type: 'comment',
        });
        const updated: Issue = {
          ...item,
          csat: rating,
          timeline: updatedTimeline,
        };
        updatedIssueToPersist = updated;
        return updated;
      }
      return item;
    });
    issuesRef.current = nextIssues;
    setIssues(nextIssues);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}
    syncFullStateToServer({ issues: nextIssues });

    if (updatedIssueToPersist) {
      realtimeSync.broadcastTicketUpdate(
        updatedIssueToPersist,
        currentUser.name,
        'تقييم رضا العميل',
        `${rating} من 5`
      );
      upsertSingleIssueToSupabase(updatedIssueToPersist);
    }
    addAuditLog('تقييم رضا العميل', `تم تسجيل تقييم الخدمة للتذكرة ${issueId} (${rating} من 5)`);
    addNotification(
      `تقييم رضا العميل [${issueId}] ⭐`,
      `تم تسجيل تقييم الخدمة (${rating} من 5) للتذكرة ${issueId}`,
      issueId,
      'success'
    );
  };

  // Add Comment to Issue
  const handleAddComment = (
    issueId: string,
    commentText: string,
    attachment?: { name: string; url: string }
  ) => {
    const newComment = {
      id: `c-${Date.now()}`,
      user: currentUser.name,
      text: commentText,
      time: 'الآن',
      attachment,
    };

    let updatedIssueToPersist: Issue | null = null;
    const nextIssues = issuesRef.current.map((item) => {
      if (item.id === issueId) {
        const updatedComments = [...item.comments, newComment];
        const updatedTimeline = [...item.timeline];
        updatedTimeline.unshift({
          id: `t-${Date.now()}`,
          time: 'الآن',
          actor: currentUser.name,
          title: 'إضافة ملاحظة/تعليق',
          details: commentText ? commentText.substring(0, 60) : 'إرفاق ملف توضيحي',
          type: 'comment',
        });

        const updated = {
          ...item,
          comments: updatedComments,
          timeline: updatedTimeline,
        };
        updatedIssueToPersist = updated;
        return updated;
      }
      return item;
    });

    issuesRef.current = nextIssues;
    setIssues(nextIssues);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}
    syncFullStateToServer({ issues: nextIssues });

    if (updatedIssueToPersist) {
      upsertSingleIssueToSupabase(updatedIssueToPersist);
    }

    // Broadcast new comment to all team members
    realtimeHub.broadcast('ticket:comment', { issueId, comment: newComment }, currentUser.name);
    addNotification(
      `إضافة ملاحظة [${issueId}] 💬`,
      commentText ? (commentText.length > 50 ? commentText.substring(0, 50) + '...' : commentText) : 'تم إرفاق ملف توضيحي',
      issueId,
      'info'
    );
  };

  // User Management
  const handleLogin = (user: AppUser, rememberMe?: boolean) => {
    setCurrentUser(user);
    currentUserRef.current = user;
    isAuthenticatedRef.current = true;
    tabHistoryRef.current = [];
    setTabHistory([]);
    setCurrentTabState(getFirstAllowedTab(user));
    setIsAuthenticated(true);
    realtimeSync.identifyUserToken(getSessionToken());
    void hydrateAuthenticatedWorkspace();
    try {
      sessionStorage.setItem(STORAGE_KEY + '_IS_AUTHENTICATED', 'true');
      sessionStorage.setItem(STORAGE_KEY + '_CURRENT_USER_ID', user.id);
      localStorage.setItem(STORAGE_KEY + '_CURRENT_USER_ID', user.id);
      if (rememberMe) {
        localStorage.setItem(STORAGE_KEY + '_REMEMBER_ME', 'true');
        localStorage.setItem(STORAGE_KEY + '_REMEMBERED_IDENTIFIER', user.username || user.email || '');
      } else if (rememberMe === false) {
        localStorage.removeItem(STORAGE_KEY + '_REMEMBER_ME');
        localStorage.removeItem(STORAGE_KEY + '_REMEMBERED_IDENTIFIER');
      }
    } catch (e) {
      console.error(e);
    }
    loadMyPersonalTasksFromServer(user.id);
    addAuditLog('تسجيل دخول', `قام الموظف ${user.name} (${user.role}) بتسجيل الدخول إلى المنظومة.`);
    addNotification(
      `تم تسجيل الدخول 🔐`,
      `أهلاً بك ${user.name} (${user.role}) — تم ربط الجلسة بالرادار السحابي`,
      undefined,
      'success',
      false,
      true,
      user.name,
      user.department
    );
  };

  const handleLogout = () => {
    addAuditLog('تسجيل خروج', `قام الموظف ${currentUser.name} بتسجيل الخروج من المنظومة.`);
    clearSessionToken();
    realtimeSync.identifyUserToken(null);
    prefsLoadedForUserRef.current = null;
    isAuthenticatedRef.current = false;
    hasAppliedInitialServerStateRef.current = false;
    isHydratedRef.current = false;
    personalTasksRef.current = [];
    setPersonalTasks([]);
    setDueAlarmTasks([]);
    issuesRef.current = [];
    setIssues([]);
    setIsAuthenticated(false);
    try {
      sessionStorage.removeItem(STORAGE_KEY + '_IS_AUTHENTICATED');
      sessionStorage.removeItem(STORAGE_KEY + '_CURRENT_USER_ID');
      localStorage.removeItem(STORAGE_KEY + '_IS_AUTHENTICATED');
      localStorage.removeItem(STORAGE_KEY + '_ISSUES');
      localStorage.removeItem(STORAGE_KEY + '_USERS');
    } catch (e) {
      console.error(e);
    }
  };

  const handleSwitchUser = (user: AppUser) => {
    setCurrentUser(user);
    currentUserRef.current = user;
    personalTasksRef.current = [];
    setPersonalTasks([]);
    setDueAlarmTasks([]);
    if (user.role !== 'Admin' && (currentTab === 'dashboard' || currentTab === 'admin')) {
      setCurrentTab('issues');
    }
    try {
      localStorage.setItem(STORAGE_KEY + '_CURRENT_USER_ID', user.id);
    } catch {}
    loadMyPersonalTasksFromServer(user.id);
    addAuditLog('تبديل مستخدم', `تم تبديل جلسة العمل إلى ${user.name} (${user.role})`);
    addNotification(
      `تبديل المستخدم 👤`,
      `تم تبديل المستخدم الحالي إلى ${user.name} (${user.role})`,
      undefined,
      'info'
    );
  };

  const handleUpdateUserPassword = (userId: string, newPassword: string) => {
    const applyUpdate = (finalPassword: string) => {
      const nextUsers = usersRef.current.map((item) =>
        item.id === userId ? { ...item, password: finalPassword } : item
      );
      const updatedUser = nextUsers.find((item) => item.id === userId);
      usersRef.current = nextUsers;
      setUsers(nextUsers);
      try { localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(nextUsers)); } catch {}
      if (updatedUser && currentUserRef.current?.id === userId) {
        setCurrentUser(updatedUser);
      }
      if (updatedUser) {
        upsertSingleUserToSupabase(updatedUser);
      }
      syncFullStateToServer({ users: nextUsers });
      addAuditLog('تغيير كلمة المرور', `تم تحديث كلمة المرور للموظف (${updatedUser?.name || userId}) بنجاح.`);
      addNotification('تغيير كلمة المرور 🔐', `تم تحديث كلمة المرور للموظف (${updatedUser?.name || userId}) بنجاح`, undefined, 'info');
    };
    if (isHashedPassword(newPassword)) {
      applyUpdate(newPassword);
    } else {
      void hashPassword(newPassword).then(applyUpdate);
    }
  };

  const handleAddUser = (userData: Omit<AppUser, 'id'>) => {
    const create = (finalPassword: string) => {
      const newUser: AppUser = {
        id: `usr-${Date.now()}`,
        ...userData,
        password: finalPassword,
      };
      const nextUsers = [...usersRef.current, newUser];
      usersRef.current = nextUsers;
      setUsers(nextUsers);
      try { localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(nextUsers)); } catch {}
      upsertSingleUserToSupabase(newUser);
      syncFullStateToServer({ users: nextUsers });
      addAuditLog('إضافة موظف', `تم إنشاء حساب ${userData.name} بالدور ${userData.role} وتحديد كلمة المرور والصلاحيات`);
      addNotification(
        `إضافة موظف جديد 👤`,
        `تم إنشاء حساب ${userData.name} بالدور (${userData.role})`,
        undefined,
        'success'
      );
    };
    const rawPass = userData.password || getDefaultPasswordForRole(userData.role);
    if (isHashedPassword(rawPass)) {
      create(rawPass);
    } else {
      void hashPassword(rawPass).then(create);
    }
  };

  const handleBulkImportUsers = ({
    toAdd,
    toUpdate,
  }: {
    toAdd: Omit<AppUser, 'id'>[];
    toUpdate: { userId: string; updates: Partial<AppUser> }[];
  }) => {
    const baseTs = Date.now();
    const addedUsers: AppUser[] = toAdd.map((userData, idx) => ({
      id: `usr-${baseTs}-${idx}`,
      ...userData,
    }));

    const updateMap = new Map(toUpdate.map((u) => [u.userId, u.updates]));
    const updatedExisting = usersRef.current.map((item) => {
      const patch = updateMap.get(item.id);
      if (!patch) return item;
      const merged = { ...item, ...patch };
      if (patch.name && !patch.avatar && (!item.avatar || item.avatar.length <= 2)) {
        merged.avatar = patch.name.trim().charAt(0).toUpperCase() || item.avatar;
      }
      return merged;
    });

    const nextUsers = [...updatedExisting, ...addedUsers];
    usersRef.current = nextUsers;
    setUsers(nextUsers);
    try { localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(nextUsers)); } catch {}

    for (const nu of addedUsers) {
      upsertSingleUserToSupabase(nu);
    }
    for (const u of toUpdate) {
      const full = nextUsers.find((item) => item.id === u.userId);
      if (full) {
        upsertSingleUserToSupabase(full);
        if (currentUserRef.current?.id === full.id) setCurrentUser(full);
      }
    }
    syncFullStateToServer({ users: nextUsers });

    addAuditLog(
      'استيراد حسابات موظفين (Excel)',
      `تم إضافة ${addedUsers.length} حساب جديد وتحديث ${toUpdate.length} حساب موجود من شيت Excel.`
    );
    addNotification(
      'استيراد شيت اليوزرات بنجاح',
      `تم إضافة ${addedUsers.length} موظف${toUpdate.length > 0 ? ` وتحديث ${toUpdate.length}` : ''} بنجاح`,
      undefined,
      'success'
    );
  };

  const handleUpdateUser = (userId: string, updates: Partial<AppUser>) => {
    const applyUpdate = (resolvedUpdates: Partial<AppUser>) => {
      const nextUsers = usersRef.current.map((item) => {
        if (item.id === userId) {
          const cleanUpdates = { ...resolvedUpdates };
          if (cleanUpdates.name && !cleanUpdates.avatar) {
            const isSingleCharAvatar = !item.avatar || item.avatar.length <= 2;
            if (isSingleCharAvatar) {
              cleanUpdates.avatar = cleanUpdates.name.trim().charAt(0) || item.avatar;
            }
          }
          return { ...item, ...cleanUpdates };
        }
        return item;
      });

      const updatedUser = nextUsers.find((item) => item.id === userId);
      if (!updatedUser) return;

      usersRef.current = nextUsers;
      setUsers(nextUsers);
      try { localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(nextUsers)); } catch {}

      if (currentUserRef.current?.id === userId) {
        setCurrentUser(updatedUser);
      }

      upsertSingleUserToSupabase(updatedUser);
      syncFullStateToServer({ users: nextUsers });

      addAuditLog(
        'تعديل بيانات موظف',
        `تم تحديث بيانات الموظف (${updatedUser.name} - ${updatedUser.role} • ${updatedUser.department}) بنجاح.`
      );
      addNotification(
        'تعديل بيانات موظف ✏️',
        `تم تحديث بيانات الموظف (${updatedUser.name}) وحفظها بنجاح`,
        undefined,
        'success'
      );
    };

    if (updates.password && !isHashedPassword(updates.password)) {
      void hashPassword(updates.password).then((hashed) => {
        applyUpdate({ ...updates, password: hashed });
      });
    } else {
      applyUpdate(updates);
    }
  };

  const handleUpdateUserPermissions = (userId: string, newPermissions: string[]) => {
    const nextUsers = usersRef.current.map((item) =>
      item.id === userId ? { ...item, permissions: newPermissions } : item
    );
    const updatedUser = nextUsers.find((item) => item.id === userId);
    usersRef.current = nextUsers;
    setUsers(nextUsers);
    try { localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(nextUsers)); } catch {}
    if (updatedUser && currentUserRef.current?.id === userId) {
      setCurrentUser(updatedUser);
    }
    if (updatedUser) {
      upsertSingleUserToSupabase(updatedUser);
    }
    syncFullStateToServer({ users: nextUsers });
    addAuditLog('تعديل صلاحيات موظف', `تم تحديث صلاحيات الموظف (${updatedUser?.name || userId}) بنجاح.`);
    addNotification('تعديل صلاحيات موظف 🛡️', `تم تحديث صلاحيات الموظف (${updatedUser?.name || userId}) بنجاح`, undefined, 'info');
  };

  const handleDeleteUser = async (userId: string) => {
    const u = usersRef.current.find((item) => item.id === userId);
    if (!u) return;

    if (String(currentUserRef.current?.id) === String(userId)) {
      showToast('لا يمكنك حذف حسابك الحالي أثناء تسجيل الدخول.', 'warning');
      return;
    }

    if (usersRef.current.length <= 1) {
      showToast('لا يمكن حذف الحساب الوحيد المتبقي في المنظومة.', 'warning');
      return;
    }

    if (u.role === 'Admin') {
      const remainingAdmins = usersRef.current.filter(
        (item) => item.role === 'Admin' && item.id !== userId
      );
      if (remainingAdmins.length === 0) {
        showToast('لا يمكن حذف آخر حساب مدير نظام (Admin) في المنظومة.', 'warning');
        return;
      }
    }

    let serverHandled = false;
    try {
      const actor = currentUserRef.current?.name || 'مدير النظام';
      const res = await authFetch(
        `/api/users/${encodeURIComponent(userId)}?actor=${encodeURIComponent(actor)}`,
        { method: 'DELETE' }
      );
      const data = await res.json().catch(() => null);

      if (res.status === 401) {
        clearSessionToken();
        showToast(
          'انتهت صلاحية جلسة الأمان، يرجى تسجيل الدخول مجدداً بحساب مدير النظام لتنفيذ الحذف.',
          'warning',
          6000
        );
        return;
      }
      if (res.status === 403) {
        showToast(data?.error || 'هذا الإجراء متاح فقط لحساب مدير النظام (Admin).', 'warning');
        return;
      }
      if (res.status === 400) {
        showToast(data?.error || 'تعذر حذف هذا الحساب.', 'warning');
        return;
      }
      if (res.ok) {
        serverHandled = true;
      }
    } catch {
      // Offline / static preview fallback handled below
    }

    deletedUserIdsRef.current.add(userId);
    try {
      localStorage.setItem(
        STORAGE_KEY + '_DELETED_USER_IDS',
        JSON.stringify(Array.from(deletedUserIdsRef.current))
      );
    } catch {}

    const nextUsers = usersRef.current.filter((item) => item.id !== userId);
    usersRef.current = nextUsers;
    setUsers(nextUsers);
    try {
      localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(nextUsers));
    } catch {}

    deleteSingleUserFromSupabase(userId);
    void upsertSystemStoreKeyToSupabase(
      'deleted_user_ids',
      Array.from(deletedUserIdsRef.current)
    );

    if (serverHandled) {
      lastSyncedStateFingerprintRef.current = computeSyncFingerprint(
        buildFullSyncPayload({ users: nextUsers })
      );
      try {
        localStorage.removeItem(STORAGE_KEY + '_PENDING_SYNC');
      } catch {}
    } else {
      syncFullStateToServer({
        users: nextUsers,
        deletedUserIds: Array.from(deletedUserIdsRef.current),
      });
    }

    addAuditLog('حذف مستخدم', `تم حذف الحساب ${u.name} نهائياً`);
    addNotification(`حذف مستخدم 🗑️`, `تم حذف حساب المستخدم (${u.name}) نهائياً`, undefined, 'warning');
    showToast(`تم حذف الحساب (${u.name}) نهائياً بنجاح`, 'success');
  };

  // Tag Management
  const handleAddTag = (newTag: string) => {
    if (tags.includes(newTag)) {
      showToast('هذا الوسم مضاف مسبقاً!', 'warning');
      return;
    }
    setTags((prev) => [...prev, newTag]);
    addAuditLog('إضافة وسم', `تمت إضافة الوسم ${newTag}`);
    addNotification('إضافة وسم جديد 🏷️', `تمت إضافة الوسم (${newTag}) بنجاح`, undefined, 'success');
  };

  const handleDeleteTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
    addAuditLog('حذف وسم', `تم حذف الوسم ${tagToRemove}`);
    addNotification('حذف وسم 🗑️', `تم حذف الوسم (${tagToRemove})`, undefined, 'warning');
  };

  // Category Management
  const handleAddCategory = (catData: Omit<CategoryRule, 'id'>) => {
    const newCat: CategoryRule = {
      id: `cat-${Date.now()}`,
      active: true,
      ...catData,
    };
    setCategories((prev) => [...prev, newCat]);
    addAuditLog('إضافة قسم جديد', `تمت إضافة قسم "${catData.name}" وتعيين فريق التوجيه "${catData.assignedTeam}"`);
    addNotification(`إضافة قسم جديد 🏷️`, `تمت إضافة قسم "${catData.name}" بنجاح`, undefined, 'info');
  };

  const handleUpdateCategory = (updatedCat: CategoryRule) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === updatedCat.id ? updatedCat : c))
    );
    addAuditLog('تعديل قسم', `تم تحديث بيانات وقواعد توجيه القسم "${updatedCat.name}"`);
    addNotification(`تعديل قسم 🏷️`, `تم تحديث بيانات وقواعد توجيه القسم "${updatedCat.name}"`, undefined, 'info');
  };

  const handleDeleteCategory = (catId: string) => {
    const target = categories.find((c) => c.id === catId);
    setCategories((prev) => prev.filter((c) => c.id !== catId));
    if (target) {
      addAuditLog('حذف قسم', `تم حذف قسم "${target.name}" وقواعد توجيهه.`);
      addNotification(`حذف قسم 🗑️`, `تم حذف قسم "${target.name}"`, undefined, 'warning');
    }
  };

  const handleBulkDeleteCategories = (catIds: string[]) => {
    setCategories((prev) => prev.filter((c) => !catIds.includes(c.id)));
    addAuditLog('حذف جماعي للأقسام', `تم حذف ${catIds.length} من الأقسام وقواعد التوجيه.`);
    addNotification('حذف جماعي للأقسام 🗑️', `تم حذف ${catIds.length} قسم وقواعد توجيهها`, undefined, 'warning');
  };

  const handleToggleCategoryActive = (catId: string, active: boolean) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === catId ? { ...c, active } : c))
    );
    const target = categories.find((c) => c.id === catId);
    addAuditLog('تغيير حالة قسم', `${active ? 'تفعيل' : 'تعطيل'} قسم ${target?.name || catId}`);
    addNotification(
      'تغيير حالة قسم 🔄',
      `تم ${active ? 'تفعيل' : 'تعطيل'} قسم "${target?.name || catId}"`,
      undefined,
      active ? 'success' : 'warning'
    );
  };

  const handleBulkToggleCategoriesActive = (catIds: string[], active: boolean) => {
    setCategories((prev) =>
      prev.map((c) => (catIds.includes(c.id) ? { ...c, active } : c))
    );
    addAuditLog('تعديل حالة جماعي', `${active ? 'تفعيل' : 'تعطيل'} ${catIds.length} من الأقسام.`);
    addNotification('تحديث حالة الأقسام 🔄', `تم ${active ? 'تفعيل' : 'تعطيل'} ${catIds.length} قسم بنجاح`, undefined, 'info');
  };

  const handleUpdateSlaRules = (catId: string, rules: Record<Priority, number>) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === catId ? { ...c, slaHours: rules } : c))
    );
    const target = categories.find((c) => c.id === catId);
    addAuditLog('تعديل قواعد SLA', `تم تعديل ساعات اتفاقية مستوى الخدمة للقسم "${target?.name || catId}"`);
    addNotification('تعديل قواعد SLA ⏱️', `تم تحديث ساعات SLA للقسم "${target?.name || catId}"`, undefined, 'info');
  };

  const handleBulkImportSla = (
    drafts: ImportedSlaRowDraft[],
    options: SlaSheetImportOptions
  ) => {
    if (!Array.isArray(drafts) || drafts.length === 0) return;

    const currentCats = categoriesRef.current;
    const nextCats = [...currentCats];
    let updatedCount = 0;
    let createdCount = 0;

    drafts.forEach((draft, idx) => {
      const targetIdx = nextCats.findIndex(
        (c) =>
          (draft.matchedCategoryId && c.id === draft.matchedCategoryId) ||
          (draft.categoryId && c.id.toLowerCase() === draft.categoryId.toLowerCase()) ||
          c.name.trim().toLowerCase() === draft.categoryName.trim().toLowerCase()
      );

      if (targetIdx >= 0) {
        const existing = nextCats[targetIdx];
        nextCats[targetIdx] = {
          ...existing,
          assignedTeam: draft.assignedTeam || existing.assignedTeam,
          defaultOwner: draft.defaultOwner || existing.defaultOwner,
          description: draft.description ?? existing.description,
          businessHoursOnly:
            draft.businessHoursOnly !== undefined
              ? draft.businessHoursOnly
              : existing.businessHoursOnly,
          slaHours: { ...draft.slaHours },
        };
        updatedCount += 1;
      } else if (options.createMissingCategories && draft.categoryName.trim()) {
        nextCats.push({
          id: draft.categoryId || `cat-sla-${Date.now()}-${idx}`,
          name: draft.categoryName.trim(),
          assignedTeam: draft.assignedTeam || 'فريق الدعم الفني',
          defaultOwner: draft.defaultOwner || currentUser.name || 'مشرف النظام',
          description: draft.description || '',
          active: true,
          businessHoursOnly: draft.businessHoursOnly,
          slaHours: { ...draft.slaHours },
        });
        createdCount += 1;
      }
    });

    categoriesRef.current = nextCats;
    setCategories(nextCats);

    let recalculatedCount = 0;
    let nextIssuesList: Issue[] | null = null;
    if (options.recalculateOpenTicketsDueDate) {
      const activeSla = slaSettingsRef.current;
      nextIssuesList = issuesRef.current.map((issue) => {
        if (issue.status === 'Resolved' || issue.status === 'Closed') return issue;
        const cat = nextCats.find(
          (c) => c.name.trim().toLowerCase() === (issue.type || '').trim().toLowerCase()
        );
        if (!cat) return issue;
        const customHours = cat.slaHours?.[issue.priority];
        if (!customHours) return issue;
        const useBusinessHours =
          cat.businessHoursOnly !== undefined
            ? cat.businessHoursOnly
            : activeSla.businessHoursOnly;
        const newDue = calculateDueDate(
          issue.createdAt,
          issue.priority,
          customHours,
          useBusinessHours
            ? {
                businessHoursOnly: true,
                workStartHour: activeSla.workStartHour,
                workEndHour: activeSla.workEndHour,
                workDays: activeSla.workDays,
              }
            : undefined
        );
        recalculatedCount += 1;
        return { ...issue, dueDate: newDue };
      });

      issuesRef.current = nextIssuesList;
      setIssues(nextIssuesList);
    }

    syncFullStateToServer({
      categories: nextCats,
      ...(nextIssuesList ? { issues: nextIssuesList } : {}),
    });

    const summaryParts = [
      updatedCount > 0 ? `تحديث ${updatedCount} قسم` : '',
      createdCount > 0 ? `إضافة ${createdCount} قسم جديد` : '',
      recalculatedCount > 0 ? `إعادة احتساب مهلة ${recalculatedCount} تذكرة مفتوحة` : '',
    ]
      .filter(Boolean)
      .join(' • ');

    addAuditLog('استيراد شيت SLA', summaryParts || 'تم استيراد قواعد SLA من شيت');
    addNotification(
      'استيراد شيت SLA 📊',
      summaryParts || 'تم تحديث مصفوفة SLA بنجاح من الشيت',
      undefined,
      'success'
    );
  };

  // Canned Responses
  const handleAddCanned = (text: string) => {
    setCannedResponses((prev) => [...prev, text]);
    addAuditLog('إضافة رد سريع', text.substring(0, 30));
    addNotification('إضافة رد سريع 💬', `تم حفظ الرد الجاهز: ${text.substring(0, 45)}`, undefined, 'success');
  };

  const handleDeleteCanned = (index: number) => {
    setCannedResponses((prev) => prev.filter((_, i) => i !== index));
    addAuditLog('حذف رد سريع', `تم حذف رد جاهز من القائمة`);
    addNotification('حذف رد سريع 🗑️', 'تم حذف الرد الجاهز من القائمة', undefined, 'warning');
  };

  // Supabase save
  const handleSaveSupabase = async (url: string, key: string) => {
    const cleanUrl = url.trim();
    const cleanKey = key.trim();
    const newConfig: SupabaseConfig = {
      url: cleanUrl,
      key: cleanKey,
      connected: !!(cleanUrl && cleanKey),
      lastSync: new Date().toLocaleTimeString('ar-EG'),
    };
    setSupabaseConfig(newConfig);
    try {
      localStorage.setItem(STORAGE_KEY + '_SUPABASE', JSON.stringify(newConfig));
    } catch {}

    let serverSyncBlocked = false;
    try {
      const cfgRes = await authFetch('/api/supabase-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig),
      });
      if (cfgRes.status === 401 || cfgRes.status === 403) {
        serverSyncBlocked = true;
        showToast('تم الحفظ محلياً، ويلزم تسجيل الدخول مجدداً بحساب مدير النظام لمزامنة إعدادات السحابة مع الخادم.', 'warning');
      }
    } catch {}

    addAuditLog('إعداد السحابة', 'تم حفظ وتحديث بيانات السحابة (Project URL & API Key) مركزياً لكافة الأجهزة');
    if (!serverSyncBlocked) {
      showToast('تم حفظ بيانات السحابة مركزياً بنجاح! جاري إعادة التحميل...', 'success');
    }
    setTimeout(() => {
      window.location.reload();
    }, serverSyncBlocked ? 1800 : 900);
  };

  // Test Supabase Connection with Publishable API Key
  const handleTestSupabaseConnection = async (
    url: string,
    key: string
  ): Promise<{ success: boolean; message: string }> => {
    const cleanUrl = url.trim();
    const cleanKey = key.trim();

    if (!cleanUrl || !cleanKey) {
      return {
        success: false,
        message: 'يرجى إدخال رابط المشروع Project URL ومفتاح Publishable API Key أولاً.',
      };
    }

    if (!cleanUrl.startsWith('https://')) {
      return {
        success: false,
        message: 'رابط Project URL يجب أن يبدأ بـ https://',
      };
    }

    const res = await testSupabaseConnection(cleanUrl, cleanKey);
    if (res.success) {
      const updatedConfig = { url: cleanUrl, key: cleanKey, connected: true, lastSync: new Date().toLocaleTimeString('ar-EG') };
      setSupabaseConfig((prev) => ({ ...prev, ...updatedConfig }));
    }
    return res;
  };

  // Full Push to Supabase (Issues, Users, CAB, Settings)
  const handleSyncSupabaseNow = async (silent = false) => {
    const isSilent = silent === true;
    if (!isSilent && isAuthenticatedRef.current) {
      await syncFullStateToServer();
    }
    if (supabaseServerProxyActiveRef.current && isAuthenticatedRef.current) {
      try {
        const res = await authFetch('/api/supabase/proxy/push', { method: 'POST' });
        const data = await res.json().catch(() => null);
        if (res.ok && data) {
          setSupabaseConfig((prev) => ({
            ...prev,
            connected: true,
            lastSync: new Date().toLocaleTimeString('ar-EG'),
          }));
          recordCloudSyncEvent({
            target: 'Supabase (Proxy)',
            action: isSilent ? 'مزامنة تلقائية محمية' : 'رفع شامل محمي عبر الخادم',
            status: data.status === 'ok' ? 'ok' : 'error',
            message:
              data.status === 'ok'
                ? 'تم الرفع الآمن عبر الخادم لجميع الجداول.'
                : 'اكتمل الرفع جزئياً — راجع حالة الجداول في لوحة الحماية.',
          });
          if (!isSilent) {
            showToast(
              data.status === 'ok'
                ? 'تمت المزامنة الآمنة عبر الخادم بنجاح لجميع الجداول.'
                : 'اكتملت المزامنة جزئياً عبر الخادم — راجع حالة الجداول في لوحة Supabase.',
              data.status === 'ok' ? 'success' : 'warning',
              5000
            );
          }
          return;
        }
        if (!isSilent) {
          showToast(data?.error || 'تعذر تنفيذ المزامنة الآمنة عبر الخادم.', 'error', 5000);
        }
        return;
      } catch (err: any) {
        if (!isSilent) {
          showToast(`تعذر الاتصال بالخادم للمزامنة: ${err?.message || ''}`, 'error', 5000);
        }
        return;
      }
    }
    if (!supabaseRef.current) {
      if (!isSilent) showToast('يرجى التأكد من إدخال Project URL و Publishable API Key صالحين أولاً!', 'warning');
      return;
    }
    if (!isSilent) {
      resetSupabaseReachability(supabaseConfigRef.current?.url);
    } else if (!isSupabaseUrlReachable(supabaseConfigRef.current?.url)) {
      return;
    }

    try {
      const client = supabaseRef.current;
      const liveIssues = issuesRef.current || [];
      const liveUsers = usersRef.current || [];
      const liveCab = cabActivitiesRef.current || [];
      const liveCrisis = crisisIncidentsRef.current || [];
      const livePersonalTasks = personalTasksRef.current || [];
      const liveCategories = categoriesRef.current || [];
      const liveTags = tagsRef.current || [];
      const liveCanned = cannedResponsesRef.current || [];
      const liveGeneral = generalSettingsRef.current;
      const liveSound = soundSettingsRef.current;
      const liveAudit = auditLogsRef.current || [];
      const liveVendors = externalVendorsRef.current || [];
      const liveSla = slaSettingsRef.current;
      const liveJira = epaymentJiraTicketsRef.current || [];
      const liveMeetRooms = meetRoomsRef.current || [];
      const liveManagedIssues = managedIssuesRef.current || [];
      const livePresentations = savedPresentationsRef.current || [];

      // 1. Upsert issues (only active non-deleted tickets)
      const activeIssuesToSync = liveIssues.filter((i) => !deletedIssueIdsRef.current.has(i.id));
      if (activeIssuesToSync.length > 0) {
        const payload1 = activeIssuesToSync.map((i) => ({
          id: i.id,
          client: i.client || '',
          client_email: i.clientEmail || null,
          client_phone: i.clientPhone || null,
          tag: i.tag || '',
          type: i.type || '',
          desc_text: i.desc || '',
          assigned: i.assigned || '',
          owner: i.owner || '',
          priority: i.priority || 'Medium',
          status: i.status || 'Open',
          worktime: i.workTime || 0,
          csat: i.csat || 5,
          created_at: i.createdAt,
          due_date: i.dueDate,
          comments: i.comments || [],
          timeline: i.timeline || [],
          is_external_owner: i.isExternalOwner || false,
          external_owner_details: i.externalOwnerDetails || null,
          merged_into_ticket_id: i.mergedIntoTicketId || null,
          merged_ticket_ids: i.mergedTicketIds || [],
          client_notes: i.clientNotes || null,
          sla_paused: i.slaPaused || false,
          sla_paused_reason: i.slaPausedReason || null,
          sla_paused_at: i.slaPausedAt || null,
          sla_extended_hours: i.slaExtendedHours || 0,
          sla_extension_reason: i.slaExtensionReason || null,
          submitted_by_client: i.submittedByClient || false,
        }));

        const { error: issuesError1 } = await client.from('issues').upsert(payload1, { onConflict: 'id' });
        if (issuesError1) {
          if (handleSupabaseFailure(issuesError1)) {
            if (!isSilent) {
              showToast('تعذر الوصول إلى خادم Supabase (DNS/Network). تم حفظ كافة التعديلات محلياً وعلى الخادم بنجاح.', 'warning', 6000);
              addNotification('وضع العمل المحلي نشط', 'تعذر الوصول إلى Supabase حالياً؛ تم حفظ كافة التعديلات محلياً وعلى الخادم.', undefined, 'info', false);
            }
            return;
          }
          const payload2 = activeIssuesToSync.map((i) => ({
            id: i.id,
            client: i.client || '',
            client_email: i.clientEmail || null,
            client_phone: i.clientPhone || null,
            tag: i.tag || '',
            type: i.type || '',
            desc_text: i.desc || '',
            assigned: i.assigned || '',
            owner: i.owner || '',
            priority: i.priority || 'Medium',
            status: i.status || 'Open',
            worktime: i.workTime || 0,
            csat: i.csat || 5,
            created_at: i.createdAt,
            due_date: i.dueDate,
            comments: i.comments || [],
            timeline: i.timeline || [],
          }));
          const { error: issuesError2 } = await client.from('issues').upsert(payload2, { onConflict: 'id' });
          if (issuesError2 && !handleSupabaseFailure(issuesError2)) {
            const payload3 = activeIssuesToSync.map((i) => ({
              id: i.id,
              client: i.client || '',
              priority: i.priority || 'Medium',
              status: i.status || 'Open',
            }));
            const { error: issuesError3 } = await client.from('issues').upsert(payload3, { onConflict: 'id' });
            if (issuesError3 && !handleSupabaseFailure(issuesError3)) {
              console.warn('[Supabase] Bulk issues sync minimal fallback notice:', issuesError3.message || issuesError3);
            }
          }
        }
      }

      // 2. Upsert app_users (never overwrite an existing password when omitted/sanitized from server)
      const usersWithPassword = liveUsers.filter((u) => Boolean(u.password));
      const usersWithoutPassword = liveUsers.filter((u) => !u.password);

      if (usersWithPassword.length > 0) {
        const payload = usersWithPassword.map((u) => ({
          id: u.id,
          name: u.name,
          username: u.username,
          email: u.email,
          role: u.role,
          department: u.department,
          avatar: u.avatar,
          permissions: u.permissions || [],
          password: u.password,
        }));
        const { error: usersError } = await client.from('app_users').upsert(payload, { onConflict: 'id' });
        if (usersError) {
          if (handleSupabaseFailure(usersError)) {
            recordCloudSyncEvent({ target: 'app_users', action: 'رفع المستخدمين', status: 'error', message: usersError.message || 'تعذر الوصول إلى Supabase' });
            if (!isSilent) {
              showToast('تعذر الوصول إلى خادم Supabase (DNS/Network). تم حفظ كافة التعديلات محلياً وعلى الخادم بنجاح.', 'warning', 6000);
            }
            return;
          }
          if (!isMissingTableError(usersError)) {
            recordCloudSyncEvent({ target: 'app_users', action: 'رفع المستخدمين', status: 'error', message: usersError.message || 'خطأ في مزامنة المستخدمين' });
            console.warn('Users sync note:', usersError);
          }
        }
      }

      if (usersWithoutPassword.length > 0) {
        for (const u of usersWithoutPassword) {
          const { error: updErr } = await client
            .from('app_users')
            .update({
              name: u.name,
              username: u.username,
              email: u.email,
              role: u.role,
              department: u.department,
              avatar: u.avatar,
              permissions: u.permissions || [],
            })
            .eq('id', u.id);
          if (updErr && handleSupabaseFailure(updErr)) {
            break;
          }
        }
      }

      // 3. Upsert cab_activities if available
      if (liveCab.length > 0) {
        const cabPayload = liveCab.map((c) => ({
          id: c.id,
          activity_name: c.activityName,
          scope: c.scope,
          impacted_services: c.impactedServices,
          service_impact: c.serviceImpact,
          stop_service_target_system: c.stopServiceTargetSystem,
          stopped_system_name: c.stoppedSystemName,
          downtime_required: c.downtimeRequired,
          date: c.date,
          start_time: c.startTime,
          end_time: c.endTime,
          maintenance_window: c.maintenanceWindow,
          requestor: c.requestor,
          tpm: c.tpm,
          change_management: c.changeManagement,
          status: c.status,
          risk_level: c.riskLevel,
          rollback_plan: c.rollbackPlan,
          rollback_reason: c.rollbackReason,
          comments: c.comments || [],
          audit_trail: c.auditTrail || [],
          created_at: c.createdAt,
        }));
        const { error: cabError } = await client.from('cab_activities').upsert(cabPayload, { onConflict: 'id' });
        if (cabError && !cabError.message?.includes('does not exist')) {
          console.warn('CAB sync note:', cabError);
        }
      }

      // 3.5 Upsert crisis_incidents if available
      if (liveCrisis.length > 0) {
        const crisisPayload = liveCrisis.map((c) => ({
          id: c.id,
          sender: c.sender || 'Tech-IM',
          system_affected: c.systemAffected || 'Unknown',
          start_time: c.startTime || '',
          closure_time: c.closureTime || '',
          impact: c.impact || '',
          description: c.description || '',
          root_cause: c.rootCause || '',
          owner: c.owner || '',
          status: c.status || 'Open',
          severity: c.severity || null,
          notes: c.notes || null,
          created_by: c.createdBy || null,
          closed_by: c.closedBy || null,
          created_at: c.createdAt || new Date().toISOString(),
          updated_at: c.updatedAt || new Date().toISOString(),
        }));
        const { error: crisisError } = await client.from('crisis_incidents').upsert(crisisPayload, { onConflict: 'id' });
        if (crisisError && !crisisError.message?.includes('does not exist')) {
          console.warn('Crisis sync note:', crisisError);
        }
      }

      // 3.6 Upsert current user's personal_tasks if available
      const ownSyncTasks = isAuthenticatedRef.current && currentUserRef.current?.id
        ? livePersonalTasks.filter((t) => String(t.userId) === String(currentUserRef.current.id))
        : [];
      if (ownSyncTasks.length > 0) {
        const ptPayload = ownSyncTasks.map((t) => ({
          id: t.id,
          user_id: t.userId,
          user_name: t.userName || null,
          date_key: t.dateKey,
          bucket: t.bucket || 'new',
          title: t.title,
          notes: t.notes || null,
          priority: t.priority || 'Normal',
          waiting_on: t.waitingOn || null,
          follow_up_at: t.followUpAt || null,
          follow_up_date_time: t.followUpDateTime || null,
          reminder_triggered_at: t.reminderTriggeredAt || null,
          reminder_dismissed: Boolean(t.reminderDismissed),
          linked_ticket_id: t.linkedTicketId || null,
          completed_at: t.completedAt || null,
          created_at: t.createdAt || new Date().toISOString(),
          updated_at: t.updatedAt || new Date().toISOString(),
        }));
        const { error: ptError } = await client.from('personal_tasks').upsert(ptPayload, { onConflict: 'id' });
        if (ptError && !ptError.message?.includes('does not exist')) {
          console.warn('PersonalTasks sync note:', ptError);
        }
      }

      // 3.7 Upsert dedicated tables: epayment_jira_tickets, managed_issues, saved_presentations
      const nowIso = new Date().toISOString();
      if (liveJira.length > 0) {
        const jiraRows = liveJira.map((t: any) => ({
          id: String(t.id),
          ticket_key: t.ticketKey || null,
          stream: t.stream || null,
          summary: t.summary || '',
          status: t.status || 'Open',
          priority: t.priority || 'Medium',
          assignee: t.assignee || null,
          reporter: t.reporter || null,
          created_date: t.createdDate || null,
          updated_date: t.updatedDate || null,
          due_date: t.dueDate || null,
          payload: t,
          updated_at: nowIso,
        }));
        const { error: jiraErr } = await client.from('epayment_jira_tickets').upsert(jiraRows, { onConflict: 'id' });
        if (jiraErr) {
          if (!isMissingTableError(jiraErr)) {
            recordCloudSyncEvent({ target: 'epayment_jira_tickets', action: 'رفع تذاكر Jira', status: 'error', message: jiraErr.message || 'خطأ في جدول Jira' });
          }
        }
      }

      if (liveManagedIssues.length > 0) {
        const managedRows = liveManagedIssues.map((m: any) => ({
          id: String(m.id),
          title: m.serviceName || m.description || '',
          status: m.status || 'Open',
          priority: 'Medium',
          owner: m.lastHandler || null,
          payload: m,
          updated_at: nowIso,
        }));
        const { error: managedErr } = await client.from('managed_issues').upsert(managedRows, { onConflict: 'id' });
        if (managedErr && !isMissingTableError(managedErr)) {
          recordCloudSyncEvent({ target: 'managed_issues', action: 'رفع المشاكل المُدارة', status: 'error', message: managedErr.message || 'خطأ في جدول managed_issues' });
        }
      }

      if (livePresentations.length > 0) {
        const presRows = livePresentations.map((p: any) => ({
          id: String(p.id),
          title: p.title || '',
          created_by: p.createdBy || null,
          payload: p,
          updated_at: nowIso,
        }));
        const { error: presErr } = await client.from('saved_presentations').upsert(presRows, { onConflict: 'id' });
        if (presErr && !isMissingTableError(presErr)) {
          recordCloudSyncEvent({ target: 'saved_presentations', action: 'رفع العروض التقديمية', status: 'error', message: presErr.message || 'خطأ في جدول saved_presentations' });
        }
      }

      // 4. Upsert system_cloud_store (all shared modules & settings + fallback copy)
      const systemStorePayload = [
        { key: 'categories', data: liveCategories, updated_at: nowIso },
        { key: 'tags', data: liveTags, updated_at: nowIso },
        { key: 'canned_responses', data: liveCanned, updated_at: nowIso },
        { key: 'general_settings', data: liveGeneral, updated_at: nowIso },
        { key: 'sound_settings', data: liveSound, updated_at: nowIso },
        { key: 'audit_logs', data: liveAudit.slice(0, 100), updated_at: nowIso },
        { key: 'external_vendors', data: liveVendors, updated_at: nowIso },
        { key: 'sla_settings', data: liveSla, updated_at: nowIso },
        { key: 'epayment_jira_tickets', data: liveJira, updated_at: nowIso },
        { key: 'google_meet_rooms', data: liveMeetRooms, updated_at: nowIso },
        { key: 'managed_issues', data: liveManagedIssues, updated_at: nowIso },
        { key: 'saved_presentations', data: livePresentations, updated_at: nowIso },
      ].filter((row) => row.data !== null && row.data !== undefined);

      const { error: storeError } = await client.from('system_cloud_store').upsert(systemStorePayload, { onConflict: 'key' });
      if (storeError) {
        if (handleSupabaseFailure(storeError)) {
          recordCloudSyncEvent({ target: 'system_cloud_store', action: 'رفع الإعدادات', status: 'error', message: storeError.message || 'تعذر الوصول إلى Supabase' });
          if (!isSilent) {
            showToast('تعذر الوصول إلى خادم Supabase (DNS/Network). تم حفظ كافة التعديلات محلياً وعلى الخادم بنجاح.', 'warning', 6000);
          }
          return;
        }
        if (!isMissingTableError(storeError)) {
          recordCloudSyncEvent({ target: 'system_cloud_store', action: 'رفع الإعدادات', status: 'error', message: storeError.message || 'خطأ في حفظ الإعدادات' });
          console.warn('Store sync note:', storeError);
        }
      }

      setSupabaseConfig((prev) => ({
        ...prev,
        connected: true,
        lastSync: new Date().toLocaleTimeString('ar-EG'),
      }));

      recordCloudSyncEvent({
        target: 'Supabase',
        action: isSilent ? 'مزامنة تلقائية' : 'مزامنة يدوية شاملة',
        status: 'ok',
        message: `${liveIssues.length} تذكرة • ${liveUsers.length} مستخدم • ${liveJira.length} Jira • ${liveManagedIssues.length} مشكلة مُدارة`,
      });

      if (!isSilent) {
        showToast(
          `تمت المزامنة الشاملة بنجاح (${liveIssues.length} تذكرة • ${liveUsers.length} مستخدم • ${liveCab.length} CAB • ${liveCrisis.length} أزمة • ${liveJira.length} Jira • ${ownSyncTasks.length} مهمة)`,
          'success',
          5000
        );
        addAuditLog('مزامنة سحابية شاملة', `تم حفظ وتحديث ${liveIssues.length} تذكرة و ${liveUsers.length} مستخدم و ${liveCab.length} نشاط CAB و ${liveCrisis.length} سجل أزمة و ${liveJira.length} تذكرة Jira في Supabase`);
      }
    } catch (e: any) {
      recordCloudSyncEvent({
        target: 'Supabase',
        action: isSilent ? 'مزامنة تلقائية' : 'مزامنة يدوية شاملة',
        status: 'error',
        message: e?.message || 'حدث خطأ غير متوقع أثناء المزامنة',
      });
      if (!isSilent) {
        showToast(`تنبيه المزامنة: ${e.message || 'تأكد من إنشاء الجداول عبر كود SQL المتاح في المنظومة'}`, 'error', 5000);
      }
    }
  };

  // Full Pull from Supabase (Issues, Users, CAB, Settings)
  const handlePullSupabaseNow = async (silent = false) => {
    const isSilent = silent === true;
    if (supabaseServerProxyActiveRef.current && isAuthenticatedRef.current) {
      try {
        const res = await authFetch('/api/supabase/proxy/pull', { method: 'POST' });
        const body = await res.json().catch(() => null);
        if (!res.ok || body?.status !== 'ok' || !body.data) {
          if (!isSilent) {
            showToast(body?.error || 'تعذر السحب الآمن عبر الخادم.', 'error', 5000);
          }
          return;
        }
        const d = body.data;
        const pulledIssuesRows = Array.isArray(d.issues)
          ? d.issues.filter((row: any) => !deletedIssueIdsRef.current.has(row.id))
          : [];
        if (pulledIssuesRows.length > 0) {
          const mappedIssues: Issue[] = pulledIssuesRows.map(mapSingleRowToIssue);
          setIssues(mappedIssues);
          try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(mappedIssues)); } catch {}
        }
        if (Array.isArray(d.app_users) && d.app_users.length > 0) {
          const mappedUsers: AppUser[] = d.app_users
            .filter((row: any) => row?.id && !deletedUserIdsRef.current.has(row.id))
            .map((row: any) => ({
              id: row.id,
              name: row.name,
              username: row.username,
              email: row.email,
              role: row.role,
              department: row.department,
              avatar: row.avatar || `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces`,
              permissions: Array.isArray(row.permissions) ? row.permissions : [],
            }));
          if (mappedUsers.length > 0) {
            usersRef.current = mappedUsers;
            setUsers(mappedUsers);
            try { localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(mappedUsers)); } catch {}
          }
        }
        if (Array.isArray(d.cab_activities) && d.cab_activities.length > 0) {
          const mappedCab: CabBusinessActivity[] = d.cab_activities.map((row: any) => ({
            id: row.id,
            activityName: row.activity_name || row.activityName || 'نشاط صيانة',
            scope: row.scope,
            impactedServices: row.impacted_services || row.impactedServices,
            serviceImpact: row.service_impact || row.serviceImpact,
            stopServiceTargetSystem: row.stop_service_target_system || row.stopServiceTargetSystem,
            stoppedSystemName: row.stopped_system_name || row.stoppedSystemName,
            downtimeRequired: row.downtime_required || row.downtimeRequired || 'No',
            date: row.date,
            startTime: row.start_time || row.startTime,
            endTime: row.end_time || row.endTime,
            maintenanceWindow: row.maintenance_window || row.maintenanceWindow,
            requestor: row.requestor,
            tpm: row.tpm,
            changeManagement: row.change_management || row.changeManagement,
            status: row.status || 'Pending Approval',
            riskLevel: row.risk_level || row.riskLevel || 'Low',
            rollbackPlan: row.rollback_plan || row.rollbackPlan,
            rollbackReason: row.rollback_reason || row.rollbackReason,
            comments: row.comments || [],
            auditTrail: row.audit_trail || row.auditTrail || [],
            createdAt: row.created_at || row.createdAt || new Date().toISOString(),
          }));
          setCabActivities(mappedCab);
          try { localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(mappedCab)); } catch {}
        }
        if (Array.isArray(d.crisis_incidents) && d.crisis_incidents.length > 0) {
          const mappedCrisis: CrisisIncident[] = d.crisis_incidents.map(mapSingleRowToCrisis);
          crisisIncidentsRef.current = mappedCrisis;
          setCrisisIncidents(mappedCrisis);
          try { localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(mappedCrisis)); } catch {}
        }
        if (Array.isArray(d.personal_tasks) && d.personal_tasks.length > 0 && currentUserRef.current?.id) {
          const uid = String(currentUserRef.current.id);
          const mappedPt: PersonalTask[] = d.personal_tasks
            .map(mapSingleRowToPersonalTask)
            .filter((t: PersonalTask) => String(t.userId) === uid);
          personalTasksRef.current = mappedPt;
          setPersonalTasks(mappedPt);
          try { localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(mappedPt)); } catch {}
        }
        if (Array.isArray(d.epayment_jira_tickets) && d.epayment_jira_tickets.length > 0) {
          const mappedJira = d.epayment_jira_tickets.map((r: any) => (r.payload && r.payload.id ? r.payload : r));
          epaymentJiraTicketsRef.current = mappedJira;
          setEpaymentJiraTickets(mappedJira);
          try { localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(mappedJira)); } catch {}
        }
        if (Array.isArray(d.managed_issues) && d.managed_issues.length > 0) {
          const mappedManaged = d.managed_issues.map((r: any) => (r.payload && r.payload.id ? r.payload : r));
          managedIssuesRef.current = mappedManaged;
          setManagedIssues(mappedManaged);
          try { localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(mappedManaged)); } catch {}
        }
        if (Array.isArray(d.saved_presentations) && d.saved_presentations.length > 0) {
          const mappedPres = d.saved_presentations.map((r: any) => (r.payload && r.payload.id ? r.payload : r));
          savedPresentationsRef.current = mappedPres;
          setSavedPresentations(mappedPres);
          try { localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(mappedPres)); } catch {}
        }
        if (!isSilent) {
          showToast(
            `تم السحب الآمن عبر الخادم (${pulledIssuesRows.length} تذكرة • ${(d.app_users || []).length} مستخدم • ${(d.cab_activities || []).length} CAB • ${(d.crisis_incidents || []).length} أزمة).`,
            'success',
            5000
          );
        }
        return;
      } catch (err: any) {
        if (!isSilent) {
          showToast(`تعذر السحب الآمن عبر الخادم: ${err?.message || ''}`, 'error', 5000);
        }
        return;
      }
    }
    if (!isSilent) {
      resetSupabaseReachability(supabaseConfigRef.current?.url);
    } else if (!isSupabaseUrlReachable(supabaseConfigRef.current?.url)) {
      return;
    }
    const client = supabase;
    try {
      let pulledIssues = 0;
      let pulledUsers = 0;
      let pulledCats = 0;
      let pulledCab = 0;
      let pulledCrisis = 0;

      // 0. Pull system_cloud_store first so deleted tombstones filter issues & users cleanly
      const { data: storeData, error: storeErr } = await client.from('system_cloud_store').select('*');
      if (!storeErr && Array.isArray(storeData)) {
        const issueTombRow = storeData.find((r: any) => r.key === 'deleted_issue_ids');
        if (issueTombRow && Array.isArray(issueTombRow.data)) {
          issueTombRow.data.forEach((id: string) => deletedIssueIdsRef.current.add(id));
          try {
            localStorage.setItem(
              STORAGE_KEY + '_DELETED_ISSUE_IDS',
              JSON.stringify(Array.from(deletedIssueIdsRef.current))
            );
          } catch {}
        }
        const userTombRow = storeData.find((r: any) => r.key === 'deleted_user_ids');
        if (userTombRow && Array.isArray(userTombRow.data)) {
          userTombRow.data.forEach((id: string) => deletedUserIdsRef.current.add(id));
          try {
            localStorage.setItem(
              STORAGE_KEY + '_DELETED_USER_IDS',
              JSON.stringify(Array.from(deletedUserIdsRef.current))
            );
          } catch {}
        }
      }

      // 1. Pull issues
      const { data: issuesData, error: issuesErr } = await client.from('issues').select('*');
      if (issuesErr) {
        if (handleSupabaseFailure(issuesErr)) {
          if (!silent) {
            addNotification('وضع العمل المحلي نشط', 'خادم Supabase غير متاح حالياً؛ تعمل المنظومة عبر قاعدة البيانات المحلية.', undefined, 'info', false);
          }
          return;
        }
        console.warn('Supabase Fetch Notice in handlePullSupabaseNow:', issuesErr.message || issuesErr);
      }
      if (!issuesErr && Array.isArray(issuesData)) {
        const validRows = issuesData.filter((row: any) => !deletedIssueIdsRef.current.has(row.id));
        if (validRows.length > 0) {
          const mappedIssues: Issue[] = validRows.map(mapSingleRowToIssue);
          setIssues(mappedIssues);
          try {
            localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(mappedIssues));
          } catch {}
          pulledIssues = mappedIssues.length;
        } else if (!silent && validRows.length === 0) {
          pulledIssues = 0;
        }
      }

      // 2. Pull app_users (filtering out deleted tombstones)
      const { data: usersData, error: usersErr } = await client.from('app_users').select('*');
      if (!usersErr && usersData && usersData.length > 0) {
        const mappedUsers: AppUser[] = usersData
          .filter((row: any) => row?.id && !deletedUserIdsRef.current.has(row.id))
          .map((row: any) => ({
            id: row.id,
            name: row.name,
            username: row.username,
            email: row.email,
            role: row.role,
            department: row.department,
            avatar: row.avatar || `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces`,
            permissions: Array.isArray(row.permissions) ? row.permissions : [],
            password: row.password || getDefaultPasswordForRole(row.role),
          }));
        if (mappedUsers.length > 0) {
          usersRef.current = mappedUsers;
          setUsers(mappedUsers);
          try {
            localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(mappedUsers));
          } catch {}
          pulledUsers = mappedUsers.length;
        }
      }

      // 3. Pull cab_activities
      const { data: cabData, error: cabErr } = await client.from('cab_activities').select('*');
      if (!cabErr && cabData && cabData.length > 0) {
        const mappedCab: CabBusinessActivity[] = cabData.map((row: any) => ({
          id: row.id,
          activityName: row.activity_name || row.activityName || 'نشاط صيانة',
          scope: row.scope,
          impactedServices: row.impacted_services || row.impactedServices,
          serviceImpact: row.service_impact || row.serviceImpact,
          stopServiceTargetSystem: row.stop_service_target_system || row.stopServiceTargetSystem,
          stoppedSystemName: row.stopped_system_name || row.stoppedSystemName,
          downtimeRequired: row.downtime_required || row.downtimeRequired || 'No',
          date: row.date,
          startTime: row.start_time || row.startTime,
          endTime: row.end_time || row.endTime,
          maintenanceWindow: row.maintenance_window || row.maintenanceWindow,
          requestor: row.requestor,
          tpm: row.tpm,
          changeManagement: row.change_management || row.changeManagement,
          status: row.status || 'Pending Approval',
          riskLevel: row.risk_level || row.riskLevel || 'Low',
          rollbackPlan: row.rollback_plan || row.rollbackPlan,
          rollbackReason: row.rollback_reason || row.rollbackReason,
          comments: row.comments || [],
          auditTrail: row.audit_trail || row.auditTrail || [],
          createdAt: row.created_at || row.createdAt || new Date().toISOString(),
        }));
        setCabActivities(mappedCab);
        try {
          localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(mappedCab));
        } catch {}
        pulledCab = mappedCab.length;
      }

      // 3.5 Pull crisis_incidents
      const { data: crisisData, error: crisisErr } = await client.from('crisis_incidents').select('*');
      if (!crisisErr && crisisData && crisisData.length > 0) {
        const mappedCrisis: CrisisIncident[] = crisisData.map(mapSingleRowToCrisis);
        crisisIncidentsRef.current = mappedCrisis;
        setCrisisIncidents(mappedCrisis);
        try {
          localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(mappedCrisis));
        } catch {}
        pulledCrisis = mappedCrisis.length;
      }

      // 3.6 Pull only the currently authenticated user's personal_tasks
      if (isAuthenticatedRef.current && currentUserRef.current?.id) {
        const uid = String(currentUserRef.current.id);
        const { data: ptData, error: ptErr } = await client
          .from('personal_tasks')
          .select('*')
          .eq('user_id', uid);
        if (!ptErr && ptData && ptData.length > 0) {
          const mappedPt: PersonalTask[] = ptData
            .map(mapSingleRowToPersonalTask)
            .filter((t) => String(t.userId) === uid);
          personalTasksRef.current = mappedPt;
          setPersonalTasks(mappedPt);
          try {
            localStorage.setItem(getPersonalTasksStorageKey(uid), JSON.stringify(mappedPt));
          } catch {}
        }
      }

      // 3.7 Pull dedicated tables (with fallback to system_cloud_store below)
      let pulledJiraFromTable = false;
      const { data: jiraTableData, error: jiraTableErr } = await client.from('epayment_jira_tickets').select('*');
      if (!jiraTableErr && Array.isArray(jiraTableData) && jiraTableData.length > 0) {
        const mappedJira = jiraTableData.map((r: any) => (r.payload && r.payload.id ? r.payload : r));
        epaymentJiraTicketsRef.current = mappedJira;
        setEpaymentJiraTickets(mappedJira);
        try { localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(mappedJira)); } catch {}
        pulledJiraFromTable = true;
      }

      let pulledManagedFromTable = false;
      const { data: managedTableData, error: managedTableErr } = await client.from('managed_issues').select('*');
      if (!managedTableErr && Array.isArray(managedTableData) && managedTableData.length > 0) {
        const mappedManaged = managedTableData.map((r: any) => (r.payload && r.payload.id ? r.payload : r));
        managedIssuesRef.current = mappedManaged;
        setManagedIssues(mappedManaged);
        try { localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(mappedManaged)); } catch {}
        pulledManagedFromTable = true;
      }

      let pulledPresFromTable = false;
      const { data: presTableData, error: presTableErr } = await client.from('saved_presentations').select('*');
      if (!presTableErr && Array.isArray(presTableData) && presTableData.length > 0) {
        const mappedPres = presTableData.map((r: any) => (r.payload && r.payload.id ? r.payload : r));
        savedPresentationsRef.current = mappedPres;
        setSavedPresentations(mappedPres);
        try { localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(mappedPres)); } catch {}
        pulledPresFromTable = true;
      }

      // 4. Process already-fetched system_cloud_store
      if (!storeErr && storeData) {
        for (const row of storeData) {
          if (row.key === 'categories' && Array.isArray(row.data)) {
            setCategories(row.data);
            try {
              localStorage.setItem(STORAGE_KEY + '_CATEGORIES', JSON.stringify(row.data));
            } catch {}
            pulledCats = row.data.length;
          } else if (row.key === 'tags' && Array.isArray(row.data)) {
            setTags(row.data);
            try {
              localStorage.setItem(STORAGE_KEY + '_TAGS', JSON.stringify(row.data));
            } catch {}
          } else if (row.key === 'canned_responses' && Array.isArray(row.data)) {
            setCannedResponses(row.data);
            try {
              localStorage.setItem(STORAGE_KEY + '_CANNED', JSON.stringify(row.data));
            } catch {}
          } else if (row.key === 'general_settings' && row.data && typeof row.data === 'object') {
            const normalized = normalizeLegacyBranding(row.data as GeneralSettings);
            setGeneralSettings(normalized);
            try {
              localStorage.setItem(STORAGE_KEY + '_GENERAL', JSON.stringify(normalized));
            } catch {}
          } else if (row.key === 'sound_settings' && row.data && typeof row.data === 'object') {
            setSoundSettings(row.data);
            try {
              localStorage.setItem(STORAGE_KEY + '_SOUND', JSON.stringify(row.data));
            } catch {}
          } else if (row.key === 'audit_logs' && Array.isArray(row.data)) {
            setAuditLogs(row.data);
            try {
              localStorage.setItem(STORAGE_KEY + '_AUDIT', JSON.stringify(row.data));
            } catch {}
          } else if (row.key === 'external_vendors' && Array.isArray(row.data)) {
            setExternalVendors(row.data);
            try {
              localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(row.data));
            } catch {}
          } else if (row.key === 'sla_settings' && row.data && typeof row.data === 'object') {
            setSlaSettings(row.data);
            try {
              localStorage.setItem(STORAGE_KEY + '_SLA_SETTINGS', JSON.stringify(row.data));
            } catch {}
          } else if (!pulledJiraFromTable && row.key === 'epayment_jira_tickets' && Array.isArray(row.data)) {
            epaymentJiraTicketsRef.current = row.data;
            setEpaymentJiraTickets(row.data);
            try {
              localStorage.setItem('ENTERPRISE_EPAYMENT_JIRA_V1', JSON.stringify(row.data));
            } catch {}
          } else if (row.key === 'google_meet_rooms' && Array.isArray(row.data)) {
            meetRoomsRef.current = row.data;
            setMeetRooms(row.data);
            try {
              localStorage.setItem('ENTERPRISE_GOOGLE_MEET_ROOMS_V1', JSON.stringify(row.data));
            } catch {}
          } else if (!pulledManagedFromTable && row.key === 'managed_issues' && Array.isArray(row.data)) {
            managedIssuesRef.current = row.data;
            setManagedIssues(row.data);
            try {
              localStorage.setItem('ENTERPRISE_ISSUE_MANAGEMENT_DATA_V1', JSON.stringify(row.data));
            } catch {}
          } else if (!pulledPresFromTable && row.key === 'saved_presentations' && Array.isArray(row.data)) {
            savedPresentationsRef.current = row.data;
            setSavedPresentations(row.data);
            try {
              localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(row.data));
            } catch {}
          }
        }
      }

      setSupabaseConfig((prev) => ({
        ...prev,
        connected: true,
        lastSync: new Date().toLocaleTimeString('ar-EG'),
      }));

      recordCloudSyncEvent({
        target: 'Supabase',
        action: isSilent ? 'استيراد تلقائي' : 'استيراد يدوي شامل',
        status: 'ok',
        message: `${pulledIssues} تذكرة • ${pulledUsers} مستخدم • ${pulledCab} CAB • ${pulledCrisis} أزمة`,
      });

      if (!isSilent) {
        addAuditLog('استيراد سحابي شامل', `تم استيراد ${pulledIssues} تذكرة و ${pulledUsers} مستخدم و ${pulledCab} نشاط CAB و ${pulledCrisis} سجل أزمة من Supabase`);
      }
      suppressAutoSyncUntilRef.current = Date.now() + 2000;
      const fp = computeSyncFingerprint(buildFullSyncPayload());
      lastSupabaseSyncedFingerprintRef.current = fp;
      lastSyncedStateFingerprintRef.current = fp;
    } catch (e: any) {
      recordCloudSyncEvent({
        target: 'Supabase',
        action: isSilent ? 'استيراد تلقائي' : 'استيراد يدوي شامل',
        status: 'error',
        message: e?.message || 'تعذر الاستيراد من السحابة',
      });
      console.warn('Pull cloud error:', e);
    }
  };

  // Dedicated Handler for CloudSyncImportModal
  const handleImportCloudData = (importedData: {
    issues?: Issue[];
    users?: AppUser[];
    cabActivities?: CabBusinessActivity[];
    crisisIncidents?: CrisisIncident[];
    categories?: CategoryRule[];
    generalSettings?: GeneralSettings;
  }) => {
    if (Array.isArray(importedData.issues)) {
      setIssues(importedData.issues);
      try {
        localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(importedData.issues));
      } catch {}
    }
    if (Array.isArray(importedData.users) && importedData.users.length > 0) {
      setUsers(importedData.users);
      try {
        localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(importedData.users));
      } catch {}
    }
    if (Array.isArray(importedData.cabActivities)) {
      setCabActivities(importedData.cabActivities);
      try {
        localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(importedData.cabActivities));
      } catch {}
    }
    if (Array.isArray(importedData.crisisIncidents)) {
      crisisIncidentsRef.current = importedData.crisisIncidents;
      setCrisisIncidents(importedData.crisisIncidents);
      try {
        localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(importedData.crisisIncidents));
      } catch {}
    }
    if (Array.isArray(importedData.categories) && importedData.categories.length > 0) {
      setCategories(importedData.categories);
      try {
        localStorage.setItem(STORAGE_KEY + '_CATEGORIES', JSON.stringify(importedData.categories));
      } catch {}
    }
    if (importedData.generalSettings) {
      const normalized = normalizeLegacyBranding(importedData.generalSettings);
      setGeneralSettings(normalized);
      try {
        localStorage.setItem(STORAGE_KEY + '_GENERAL', JSON.stringify(normalized));
      } catch {}
    }
    addAuditLog('استيراد بيانات السحابة', `تم استيراد وتطبيق ${importedData.issues?.length || 0} تذكرة و ${importedData.users?.length || 0} مستخدم و ${importedData.crisisIncidents?.length || 0} أزمة من Supabase`);
    addNotification(
      'استيراد بيانات السحابة ☁️',
      `تم استيراد وتطبيق ${importedData.issues?.length || 0} تذكرة و ${importedData.users?.length || 0} مستخدم و ${importedData.crisisIncidents?.length || 0} أزمة من Supabase`,
      undefined,
      'success'
    );
  };

  // Open ticket directly by ID from notifications or direct click
  const handleSelectTicketById = (ticketId: string) => {
    const cleanId = ticketId.trim();
    const foundIssue = issues.find((i) => i.id.toLowerCase() === cleanId.toLowerCase());
    if (foundIssue) {
      setCurrentTab('issues');
      handleOpenTicketDetails(foundIssue);
    } else {
      setCurrentTab('issues');
    }
  };

  // Toggle cloud live state (simulates or activates/deactivates connection)
  const handleToggleSupabaseConnected = () => {
    const nextConnected = !supabaseConfig.connected;
    setSupabaseConfig((prev) => ({
      ...prev,
      connected: nextConnected,
      lastSync: nextConnected ? new Date().toLocaleTimeString('ar-EG') : prev.lastSync,
    }));
    addAuditLog('تبديل حالة السحابة', nextConnected ? 'تشغيل السحابة وتوهج الزر بالأخضر 🟢' : 'إيقاف السحابة ⚪');
    addNotification(
      nextConnected ? 'تفعيل المزامنة السحابية ☁️' : 'إيقاف المزامنة السحابية ⚪',
      nextConnected ? 'تم تفعيل الاتصال السحابي المباشر بنجاح' : 'تم إيقاف المزامنة السحابية مؤقتاً',
      undefined,
      nextConnected ? 'success' : 'warning'
    );
  };

  // Quick jump directly to Supabase settings in Admin view (Admin only)
  const handleNavigateToSupabaseSettings = () => {
    if (currentUser.role === 'Admin') {
      setAdminSubTab('supabase');
      setCurrentTab('admin');
    }
  };

  // Full System Restore handler (Overwrite or Merge)
  const handleRestoreBackup = (backup: SystemBackupData, mode: 'overwrite' | 'merge') => {
    const syncPayload: Record<string, any> = {};
    if (mode === 'overwrite') {
      if (Array.isArray(backup.issues)) {
        issuesRef.current = backup.issues;
        setIssues(backup.issues);
        syncPayload.issues = backup.issues;
      }
      if (Array.isArray(backup.users) && backup.users.length > 0) {
        usersRef.current = backup.users;
        setUsers(backup.users);
        syncPayload.users = backup.users;
      }
      if (Array.isArray(backup.categories) && backup.categories.length > 0) {
        categoriesRef.current = backup.categories;
        setCategories(backup.categories);
        syncPayload.categories = backup.categories;
      }
      if (Array.isArray(backup.tags) && backup.tags.length > 0) {
        tagsRef.current = backup.tags;
        setTags(backup.tags);
        syncPayload.tags = backup.tags;
      }
      if (Array.isArray(backup.cannedResponses) && backup.cannedResponses.length > 0) {
        cannedResponsesRef.current = backup.cannedResponses;
        setCannedResponses(backup.cannedResponses);
        syncPayload.cannedResponses = backup.cannedResponses;
      }
      if (backup.soundSettings) {
        soundSettingsRef.current = backup.soundSettings;
        setSoundSettings(backup.soundSettings);
        syncPayload.soundSettings = backup.soundSettings;
      }
      if (backup.generalSettings) {
        generalSettingsRef.current = backup.generalSettings;
        setGeneralSettings(backup.generalSettings);
        syncPayload.generalSettings = backup.generalSettings;
      }
      if (Array.isArray(backup.auditLogs)) {
        auditLogsRef.current = backup.auditLogs;
        setAuditLogs(backup.auditLogs);
        syncPayload.auditLogs = backup.auditLogs;
      }
      if (Array.isArray(backup.externalVendors)) {
        externalVendorsRef.current = backup.externalVendors;
        setExternalVendors(backup.externalVendors);
        try { localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(backup.externalVendors)); } catch {}
        syncPayload.externalVendors = backup.externalVendors;
      }
      if (backup.slaSettings) {
        slaSettingsRef.current = backup.slaSettings;
        setSlaSettings(backup.slaSettings);
        try { localStorage.setItem(STORAGE_KEY + '_SLA_SETTINGS', JSON.stringify(backup.slaSettings)); } catch {}
        syncPayload.slaSettings = backup.slaSettings;
      }
      if (Array.isArray(backup.cabActivities)) {
        cabActivitiesRef.current = backup.cabActivities;
        setCabActivities(backup.cabActivities);
        try { localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(backup.cabActivities)); } catch {}
        syncPayload.cabActivities = backup.cabActivities;
      }
      if (Array.isArray(backup.crisisIncidents)) {
        crisisIncidentsRef.current = backup.crisisIncidents;
        setCrisisIncidents(backup.crisisIncidents);
        try { localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(backup.crisisIncidents)); } catch {}
        syncPayload.crisisIncidents = backup.crisisIncidents;
      }
      if (Array.isArray(backup.personalTasks) && currentUser?.id) {
        const ownBackupTasks = backup.personalTasks.filter(
          (t: PersonalTask) => t && String(t.userId) === String(currentUser.id)
        );
        personalTasksRef.current = ownBackupTasks;
        setPersonalTasks(ownBackupTasks);
        try { localStorage.setItem(getPersonalTasksStorageKey(currentUser.id), JSON.stringify(ownBackupTasks)); } catch {}
        syncPayload.personalTasks = ownBackupTasks;
      }
      if (Array.isArray(backup.savedPresentations)) {
        savedPresentationsRef.current = backup.savedPresentations;
        setSavedPresentations(backup.savedPresentations);
        try { localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(backup.savedPresentations)); } catch {}
        syncPayload.savedPresentations = backup.savedPresentations;
      }
      if (Array.isArray(backup.scheduledReports)) {
        try { localStorage.setItem('ENTERPRISE_SCHEDULED_REPORTS', JSON.stringify(backup.scheduledReports)); } catch {}
        syncPayload.scheduledReports = backup.scheduledReports;
        authFetch('/api/scheduled-reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scheduledReports: backup.scheduledReports }),
        }).catch(() => {});
      }
      if (Object.keys(syncPayload).length > 0) {
        syncFullStateToServer(syncPayload);
      }
      addAuditLog('استعادة نسخة احتياطية', `استبدال شامل لكافة بيانات المنظومة من نسخة احتياطية (${backup.issues?.length || 0} تذكرة)`);
      addNotification(
        'استعادة نسخة احتياطية',
        `تم استبدال واستعادة كافة بيانات المنظومة بنجاح (${backup.issues?.length || 0} تذكرة)`,
        undefined,
        'success'
      );
    } else {
      // Merge mode: Add missing items without overwriting existing IDs
      const mergeById = <T extends { id?: string }>(prev: T[], incoming: T[]): T[] => {
        const existingIds = new Set(prev.map((item) => item.id).filter(Boolean));
        const additions = incoming.filter((item) => !item.id || !existingIds.has(item.id));
        return [...prev, ...additions];
      };
      if (Array.isArray(backup.issues)) {
        const next = mergeById(issuesRef.current, backup.issues);
        issuesRef.current = next;
        setIssues(next);
        syncPayload.issues = next;
      }
      if (Array.isArray(backup.categories)) {
        const existingCatNames = new Set(categoriesRef.current.map((c) => c.name.toLowerCase()));
        const newCats = backup.categories.filter((c) => !existingCatNames.has(c.name.toLowerCase()));
        const next = [...categoriesRef.current, ...newCats];
        categoriesRef.current = next;
        setCategories(next);
        syncPayload.categories = next;
      }
      if (Array.isArray(backup.users)) {
        const existingUsernames = new Set(usersRef.current.map((u) => u.username.toLowerCase()));
        const newUsers = backup.users.filter((u) => !existingUsernames.has(u.username.toLowerCase()));
        const next = [...usersRef.current, ...newUsers];
        usersRef.current = next;
        setUsers(next);
        syncPayload.users = next;
      }
      if (Array.isArray(backup.tags)) {
        const next = Array.from(new Set([...tagsRef.current, ...backup.tags]));
        tagsRef.current = next;
        setTags(next);
        syncPayload.tags = next;
      }
      if (Array.isArray(backup.cannedResponses)) {
        const next = Array.from(new Set([...cannedResponsesRef.current, ...backup.cannedResponses]));
        cannedResponsesRef.current = next;
        setCannedResponses(next);
        syncPayload.cannedResponses = next;
      }
      if (Array.isArray(backup.externalVendors)) {
        const next = mergeById(externalVendorsRef.current, backup.externalVendors);
        externalVendorsRef.current = next;
        setExternalVendors(next);
        try { localStorage.setItem(STORAGE_KEY + '_EXTERNAL_VENDORS', JSON.stringify(next)); } catch {}
        syncPayload.externalVendors = next;
      }
      if (Array.isArray(backup.cabActivities)) {
        const next = mergeById(cabActivitiesRef.current, backup.cabActivities);
        cabActivitiesRef.current = next;
        setCabActivities(next);
        try { localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', JSON.stringify(next)); } catch {}
        syncPayload.cabActivities = next;
      }
      if (Array.isArray(backup.crisisIncidents)) {
        const next = mergeById(crisisIncidentsRef.current, backup.crisisIncidents);
        crisisIncidentsRef.current = next;
        setCrisisIncidents(next);
        try { localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', JSON.stringify(next)); } catch {}
        syncPayload.crisisIncidents = next;
      }
      if (Array.isArray(backup.personalTasks) && currentUser?.id) {
        const ownBackupTasks = backup.personalTasks.filter(
          (t: PersonalTask) => t && String(t.userId) === String(currentUser.id)
        );
        const next = mergeById(personalTasksRef.current, ownBackupTasks);
        personalTasksRef.current = next;
        setPersonalTasks(next);
        try { localStorage.setItem(getPersonalTasksStorageKey(currentUser.id), JSON.stringify(next)); } catch {}
        syncPayload.personalTasks = next;
      }
      if (Array.isArray(backup.savedPresentations)) {
        const next = mergeById(savedPresentationsRef.current, backup.savedPresentations);
        savedPresentationsRef.current = next;
        setSavedPresentations(next);
        try { localStorage.setItem('ENTERPRISE_PRESENTATIONS_ARCHIVE_V1', JSON.stringify(next)); } catch {}
        syncPayload.savedPresentations = next;
      }
      if (Array.isArray(backup.scheduledReports)) {
        let existingReports: any[] = [];
        try {
          const raw = localStorage.getItem('ENTERPRISE_SCHEDULED_REPORTS');
          if (raw) existingReports = JSON.parse(raw);
        } catch {}
        const mergedReports = mergeById(Array.isArray(existingReports) ? existingReports : [], backup.scheduledReports);
        try { localStorage.setItem('ENTERPRISE_SCHEDULED_REPORTS', JSON.stringify(mergedReports)); } catch {}
        syncPayload.scheduledReports = mergedReports;
        authFetch('/api/scheduled-reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scheduledReports: mergedReports }),
        }).catch(() => {});
      }
      if (Object.keys(syncPayload).length > 0) {
        syncFullStateToServer(syncPayload);
      }
      addAuditLog('دمج نسخة احتياطية', `تم دمج بيانات جديدة من نسخة احتياطية ذكياً`);
      addNotification('دمج نسخة احتياطية', 'تم دمج البيانات الجديدة من النسخة الاحتياطية بنجاح', undefined, 'success');
    }
  };

  // Open Production Reset Confirmation Modal
  const handleResetSystemToDefault = () => {
    setShowResetConfirmModal(true);
  };

  // Execute Customizable Production / Factory Reset
  const handleConfirmResetProduction = async (options: ResetOptions) => {
    setIsResettingSystem(true);
    setResetStepText('1/4: مسح وتصفير العناصر المحددة والتخزين المحلي...');

    try {
      // 1. Reset local state according to selected options
      if (options.clearTickets) {
        deletedIssueIdsRef.current.clear();
        saveDeletedIssueIds(deletedIssueIdsRef.current);
        setIssues([]);
        setCabActivities([]);
        crisisIncidentsRef.current = [];
        setCrisisIncidents([]);
        setLiveToast(null);
        setDetailIssue(null);
        setShowDetailsModal(false);
        setEditingIssue(null);
        try {
          localStorage.setItem(STORAGE_KEY + '_ISSUES', '[]');
          localStorage.setItem(STORAGE_KEY + '_CAB_ACTIVITIES', '[]');
          localStorage.setItem('ENTERPRISE_CRISIS_CENTER_V1', '[]');
          localStorage.setItem(STORAGE_KEY + '_DELETED_ISSUE_IDS', '[]');
        } catch (e) {}
      }

      if (options.clearNotifications) {
        setNotifications([]);
        try { localStorage.setItem(STORAGE_KEY + '_NOTIFICATIONS', '[]'); } catch (e) {}
      }

      if (options.clearUsers) {
        const adminUsers = INITIAL_USERS.filter((u) => u.role === 'Admin');
        const resetUsers = adminUsers.length > 0 ? adminUsers : INITIAL_USERS;
        setUsers(resetUsers);
        try { localStorage.setItem(STORAGE_KEY + '_USERS', JSON.stringify(resetUsers)); } catch (e) {}
      }

      if (options.clearCategories) {
        setCategories(INITIAL_CATEGORIES);
        try { localStorage.setItem(STORAGE_KEY + '_CATEGORIES', JSON.stringify(INITIAL_CATEGORIES)); } catch (e) {}
      }

      if (options.clearTagsAndCanned) {
        setTags(INITIAL_TAGS);
        setCannedResponses(INITIAL_CANNED_RESPONSES);
        try {
          localStorage.setItem(STORAGE_KEY + '_TAGS', JSON.stringify(INITIAL_TAGS));
          localStorage.setItem(STORAGE_KEY + '_CANNED', JSON.stringify(INITIAL_CANNED_RESPONSES));
        } catch (e) {}
      }

      if (options.resetGeneralSettings) {
        setSoundSettings(INITIAL_SOUND_SETTINGS);
        setGeneralSettings(INITIAL_GENERAL_SETTINGS);
        try {
          localStorage.setItem(STORAGE_KEY + '_SOUND', JSON.stringify(INITIAL_SOUND_SETTINGS));
          localStorage.setItem(STORAGE_KEY + '_GENERAL', JSON.stringify(INITIAL_GENERAL_SETTINGS));
        } catch (e) {}
      }

      const resetDetailsText = [
        options.clearTickets ? 'مسح التذاكر' : '',
        options.clearAuditLogs ? 'مسح سجل التدقيق' : '',
        options.clearUsers ? 'تصفير المستخدمين' : '',
        options.clearCategories ? 'تصفير الأقسام' : '',
        options.clearNotifications ? 'تصفير التنبيهات' : '',
        options.clearTagsAndCanned ? 'مسح الوسوم' : '',
        options.resetGeneralSettings ? 'تصفير المظهر' : '',
      ].filter(Boolean).join(' • ');

      const initialProdLog: AuditLog = {
        id: `a-${Date.now()}`,
        time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        user: currentUser.name || 'مدير النظام',
        action: 'تهيئة مخصصة للنظام 🚀',
        details: `تم تنفيذ تهيئة مخصصة للإنتاج: (${resetDetailsText})`,
      };

      if (options.clearAuditLogs) {
        setAuditLogs([initialProdLog]);
        try { localStorage.setItem(STORAGE_KEY + '_AUDIT', JSON.stringify([initialProdLog])); } catch (e) {}
      } else {
        addAuditLog('تهيئة مخصصة للنظام 🚀', `تم مسح العناصر المحددة: ${resetDetailsText}`);
      }

      setResetStepText('2/4: تفريغ ومسح البيانات المحددة في Supabase Cloud...');
      // 2. Direct Supabase Cloud Wipe
      if (isSupabaseSyncActive()) {
        try {
          const client = getSupabaseClient();
          if (client) {
            if (options.clearTickets) {
              const { error } = await client.from('issues').delete().neq('id', 'dummy_clean_id_zero');
              if (!error || !handleSupabaseFailure(error)) {
                try { await client.from('cab_activities').delete().neq('id', 'dummy_clean_id_zero'); } catch {}
                try { await client.from('crisis_incidents').delete().neq('id', 'dummy_clean_id_zero'); } catch {}
                try { await client.from('system_store').upsert({ key: 'deleted_issue_ids', value: [] }); } catch {}
              }
            }
            if (options.clearUsers && isSupabaseSyncActive()) {
              try { await client.from('system_cloud_store').upsert({ key: 'users', data: INITIAL_USERS }); } catch {}
            }
            if (options.clearCategories && isSupabaseSyncActive()) {
              try { await client.from('system_cloud_store').upsert({ key: 'categories', data: INITIAL_CATEGORIES }); } catch {}
            }
          }
        } catch (err) {
          if (!handleSupabaseFailure(err)) {
            console.warn('[Supabase-Wipe-Client] Error:', err);
          }
        }
      }

      setResetStepText('3/4: تصفير ذاكرة الخادم وقاعدة البيانات السحابية (db.json)...');
      // 3. Backend API Reset
      try {
        const resetRes = await authFetch('/api/system/reset-production', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actor: currentUser.name, options }),
        });
        if (resetRes.status === 401 || resetRes.status === 403) {
          showToast('يلزم تسجيل الدخول مجدداً بحساب مدير النظام لإتمام مسح بيانات الخادم.', 'warning');
        }
      } catch (err) {
        console.warn('[Server-Reset] Error:', err);
      }

      setResetStepText('4/4: بث تحديث التهيئة المخصصة لكافة الشاشات والأعضاء...');
      // 4. Realtime Broadcast
      realtimeSync.broadcastResetProduction(currentUser.name);
      realtimeHub.broadcast('system:reset_production', { actor: currentUser.name, options }, currentUser.name);

      addNotification(
        'تهيئة المنظومة بنجاح 🚀',
        `تم مسح العناصر المحددة (${resetDetailsText}) وتهيئة المنظومة كلياً للعمل الفعلي`,
        undefined,
        'success'
      );

      setTimeout(() => {
        setIsResettingSystem(false);
        setShowResetConfirmModal(false);
        setCurrentTab('issues');
      }, 700);
    } catch (error) {
      console.error('Reset system error:', error);
      setIsResettingSystem(false);
      setShowResetConfirmModal(false);
    }
  };

  // Open Customer 360 profile
  const handleOpenCustomerProfile = (clientName: string) => {
    setSelectedCustomerName(clientName);
    setShowCustomerModal(true);
  };

  // Open Merge Tickets Modal
  const handleOpenMergeModal = (ticketIds: string[] | string) => {
    const ids = Array.isArray(ticketIds) ? ticketIds : [ticketIds];
    setMergeTicketIds(ids);
    setShowMergeModal(true);
  };

  // Confirm and execute tickets merge
  const handleConfirmMerge = (
    primaryTicketId: string,
    secondaryTicketIds: string[],
    options: {
      combineWorkTime: boolean;
      copyComments: boolean;
      mergeNote: string;
    }
  ) => {
    const primaryTicket = issues.find((i) => i.id === primaryTicketId);
    if (!primaryTicket) return;

    const secondaryTickets = issues.filter((i) => secondaryTicketIds.includes(i.id));
    const nowIso = new Date().toISOString();

    let addedWorkTime = 0;
    if (options.combineWorkTime) {
      addedWorkTime = secondaryTickets.reduce((sum, s) => sum + (s.workTime || 0), 0);
    }

    let extraComments: any[] = [];
    if (options.copyComments) {
      secondaryTickets.forEach((sec) => {
        if (sec.comments && sec.comments.length > 0) {
          extraComments.push(
            ...sec.comments.map((c) => ({
              ...c,
              id: `c-m-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
              text: `[منقول من التذكرة ${sec.id}]: ${c.text}`,
            }))
          );
        }
      });
    }

    const updatedPrimaryTimeline = [...primaryTicket.timeline];
    updatedPrimaryTimeline.unshift({
      id: `t-m-${Date.now()}`,
      time: 'الآن',
      actor: currentUser.name,
      title: 'دمج تذاكر مكررة 🔗',
      details: `تم دمج التذاكر (${secondaryTicketIds.join(', ')}) في هذه التذكرة. ${options.mergeNote}`,
      type: 'merge',
    });

    const updatedMergedTicketIds = Array.from(
      new Set([...(primaryTicket.mergedTicketIds || []), ...secondaryTicketIds])
    );

    const nextIssues = issuesRef.current.map((item) => {
      if (item.id === primaryTicketId) {
        return {
          ...item,
          workTime: (item.workTime || 0) + addedWorkTime,
          comments: [...item.comments, ...extraComments],
          timeline: updatedPrimaryTimeline,
          mergedTicketIds: updatedMergedTicketIds,
        };
      }
      if (secondaryTicketIds.includes(item.id)) {
        const secTimeline = [...item.timeline];
        secTimeline.unshift({
          id: `t-ms-${Date.now()}`,
          time: 'الآن',
          actor: currentUser.name,
          title: `تم دمج التذكرة مع ${primaryTicketId} 🔗`,
          details: `أغلقت كنسخة مدمجة مع التذكرة الرئيسية ${primaryTicketId}. ${options.mergeNote}`,
          type: 'merge',
        });

        return {
          ...item,
          status: 'Resolved' as IssueStatus,
          mergedIntoTicketId: primaryTicketId,
          resolutionReason: `تم الدمج مع التذكرة الرئيسية ${primaryTicketId}`,
          resolvedAt: nowIso,
          closedBy: currentUser.name,
          isWorkingNow: false,
          timeline: secTimeline,
        };
      }
      return item;
    });
    issuesRef.current = nextIssues;
    setIssues(nextIssues);
    try { localStorage.setItem(STORAGE_KEY + '_ISSUES', JSON.stringify(nextIssues)); } catch {}
    syncFullStateToServer({ issues: nextIssues });

    if (detailIssue) {
      if (detailIssue.id === primaryTicketId) {
        setDetailIssue((prev) =>
          prev
            ? {
                ...prev,
                workTime: (prev.workTime || 0) + addedWorkTime,
                comments: [...prev.comments, ...extraComments],
                timeline: updatedPrimaryTimeline,
                mergedTicketIds: updatedMergedTicketIds,
              }
            : null
        );
      } else if (secondaryTicketIds.includes(detailIssue.id)) {
        setDetailIssue((prev) =>
          prev
            ? {
                ...prev,
                status: 'Resolved',
                mergedIntoTicketId: primaryTicketId,
                resolutionReason: `تم الدمج مع التذكرة الرئيسية ${primaryTicketId}`,
              }
            : null
        );
      }
    }

    addAuditLog(
      'دمج تذاكر',
      `تم دمج التذاكر (${secondaryTicketIds.join(', ')}) في التذكرة ${primaryTicketId}`
    );

    addNotification(
      'تحديث تذكرة',
      `تم دمج ${secondaryTicketIds.length} تذكرة في البلاغ الرئيسي ${primaryTicketId}`,
      primaryTicketId
    );
  };

  if (!isAuthenticated) {
    if (showPublicCustomerPortalModal) {
      return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col font-['Cairo',sans-serif]" dir="rtl">
          <div className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 font-black text-sm text-white">
              <span className="w-8 h-8 rounded-lg bg-[#00518A]/70 border border-[#00D5E5]/35 flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4 text-[#00D5E5]" />
              </span>
              <span>بوابة العملاء ومتابعة التذاكر</span>
            </div>
            <button
              type="button"
              onClick={() => setShowPublicCustomerPortalModal(false)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5 text-[#00D5E5]" />
              <span>العودة لصفحة تسجيل الدخول</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <CustomerPortalView
              issues={publicCreatedTickets}
              initialTicketId={deepLinkedTicketId}
              publicMode={true}
              onUpdateIssue={(id, updates) => {
                setPublicCreatedTickets((prev) =>
                  prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
                );
              }}
              onOpenNewTicketModal={() => {
                setIsClientSubmission(true);
                setEditingIssue(null);
                setShowIssueModal(true);
              }}
            />
          </div>

          <IssueModal
            isOpen={showIssueModal}
            onClose={() => {
              setShowIssueModal(false);
              setEditingIssue(null);
            }}
            onSave={handleSaveIssue}
            initialData={editingIssue}
            categories={categories}
            tags={tags}
            users={[]}
            currentUser={{ ...currentUser, name: 'عميل البوابة', role: 'Agent' }}
            externalVendors={[]}
            onSaveVendor={handleAddExternalVendor}
            issues={publicCreatedTickets}
          />
        </div>
      );
    }

    return (
      <LoginScreen
        users={users}
        adminContacts={adminContacts}
        generalSettings={generalSettings}
        onLogin={handleLogin}
        onOpenCustomerPortal={() => setShowPublicCustomerPortalModal(true)}
      />
    );
  }

  const getDynamicStyles = () => {
    if (theme === 'dark') return '';
    
    let pageBg = '#EBF4FC';
    if (generalSettings.lightThemeBgColor === 'pure_white') pageBg = '#ffffff';
    else if (generalSettings.lightThemeBgColor === 'soft_gray') pageBg = '#f1f5f9';
    else if (generalSettings.lightThemeBgColor === 'warm_beige') pageBg = '#fffbf7';
    else if (generalSettings.lightThemeBgColor === 'ice_blue') pageBg = '#f0f9ff';
    else if (generalSettings.lightThemeBgColor === 'soft_mint') pageBg = '#f0fdf4';
    else if (generalSettings.lightThemeBgColor === 'custom' && generalSettings.customLightBgHex) {
      pageBg = generalSettings.customLightBgHex;
    }

    let cardBg = '';
    if (generalSettings.lightCardBgColor === 'custom' && generalSettings.customCardBgHex) {
      cardBg = generalSettings.customCardBgHex;
    }

    let headerBg = '';
    if (generalSettings.lightHeaderBgColor === 'custom' && generalSettings.customHeaderBgHex) {
      headerBg = generalSettings.customHeaderBgHex;
    }

    let styles = `
      :root:not(.dark) .min-h-screen,
      :root:not(.dark) body,
      :root:not(.dark) .skin-standard,
      :root:not(.dark) .skin-ocean,
      :root:not(.dark) .skin-amethyst,
      :root:not(.dark) .skin-emerald,
      :root:not(.dark) .skin-cyberpunk {
        background-color: ${pageBg} !important;
        background-image: radial-gradient(circle at 85% 8%, rgba(2, 132, 199, 0.11) 0%, transparent 45%) !important;
      }
    `;
    if (cardBg) {
      styles += `
        :root:not(.dark) .bg-white,
        :root:not(.dark) .cab-activity-card {
          background-color: ${cardBg} !important;
        }
      `;
    }
    if (headerBg) {
      styles += `
        :root:not(.dark) header .floating-nav,
        :root:not(.dark) .sticky .floating-nav {
          background-color: ${headerBg} !important;
        }
      `;
    }
    return styles;
  };

  return (
    <BadgeStyleProvider style={generalSettings.badgeStyle || 'clean-arabic'}>
      <style dangerouslySetInnerHTML={{ __html: getDynamicStyles() }} />
      <div className={`min-h-screen bg-[#F4F9FF] dark:bg-[#063A5A] text-slate-900 dark:text-slate-100 flex font-['Cairo',sans-serif] transition-all duration-300 skin-${appSkin} relative overflow-x-hidden`} dir={direction}>
        {/* Fixed Internal TOOL Background with dynamic user-adjustable illumination */}
        {(() => {
          const brightnessPct = Math.min(145, Math.max(85, generalSettings.systemBrightness ?? 118));
          const factor = brightnessPct / 100;
          const imgBrightness = (factor * 1.18).toFixed(2);
          const extraLightOpacity = brightnessPct > 100 ? Math.min(0.22, ((brightnessPct - 100) / 45) * 0.22) : 0;
          const dimOpacity = brightnessPct < 100 ? Math.min(0.22, ((100 - brightnessPct) / 15) * 0.22) : 0;

          return (
            <>
              <div className="hidden dark:block fixed inset-0 z-0 pointer-events-none select-none bg-[#063A5A]" dir="ltr">
                <img
                  src={toolBgImage}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-right transition-[filter] duration-200"
                  style={{ filter: `brightness(${imgBrightness}) contrast(1.04) saturate(1.10)` }}
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(14, 96, 148, 0.24) 0%, rgba(10, 74, 114, 0.08) 55%, rgba(14, 90, 138, 0.18) 100%), radial-gradient(circle at 18% 18%, rgba(56, 189, 248, 0.30) 0%, transparent 52%), radial-gradient(circle at 72% 82%, rgba(34, 211, 238, 0.24) 0%, transparent 50%)',
                  }}
                />
              </div>
              {extraLightOpacity > 0 && (
                <div
                  className="fixed inset-0 z-[1] pointer-events-none select-none transition-opacity duration-200"
                  style={{
                    backgroundColor: theme === 'dark' ? '#E0F2FE' : '#FFFFFF',
                    opacity: extraLightOpacity,
                  }}
                />
              )}
              {dimOpacity > 0 && (
                <div
                  className="fixed inset-0 z-[1] pointer-events-none select-none transition-opacity duration-200 bg-slate-950"
                  style={{ opacity: dimOpacity }}
                />
              )}
            </>
          );
        })()}

        {/* Dedicated Modern Sidebar Navigation */}
        <Sidebar
          currentTab={currentTab}
          setCurrentTab={setCurrentTab}
          onGoBack={handleGoBack}
          canGoBack={canGoBack}
          previousTab={previousTab}
          currentUser={currentUser}
          users={users}
          onSwitchUser={handleSwitchUser}
          onLogout={handleLogout}
          issues={issues}
          cabActivities={cabActivities}
          crisisIncidents={crisisIncidents}
          epaymentJiraTickets={epaymentJiraTickets}
          meetRoomsCount={meetRooms.length}
          personalTasks={isAuthenticated ? personalTasks.filter((pt) => String(pt.userId) === String(currentUser.id)) : []}
          breachedCount={breachedCount}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
          isVisible={isSidebarVisible}
          onCloseSidebar={() => setIsSidebarVisible(false)}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onOpenNewTicketModal={() => {
            setEditingIssue(null);
            setShowIssueModal(true);
          }}
          onSyncSupabaseNow={handleSyncSupabaseNow}
          onOpenCloudImportModal={() => setIsGlobalCloudImportModalOpen(true)}
          notifications={notifications}
          onClearNotifications={() => handleClearAllNotifications(true)}
          onClearSingleNotification={(id) => handleClearSingleNotification(id, true)}
          onSelectTicket={handleSelectTicketById}
          onTriggerDemoToast={handleTriggerDemoToast}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          realtimeStatus={realtimeStatus}
          onlineUsers={onlineUsers}
          totalConnections={totalConnections}
          generalSettings={generalSettings}
          appSkin={appSkin}
          onToggleSkin={setAppSkin}
        />

        {/* Workspace Canvas (Fluid responsive container with right margin for the sidebar) */}
        <div className={`flex-1 flex flex-col min-w-0 relative z-10 transition-all duration-300 ${
          !isSidebarVisible ? 'mr-0' : isSidebarCollapsed ? 'lg:mr-20' : 'lg:mr-72'
        }`}>
          {/* Main Header */}
          <Header
            currentTab={currentTab}
            setCurrentTab={setCurrentTab}
            onGoBack={handleGoBack}
            canGoBack={canGoBack}
            previousTab={previousTab}
            currentUser={currentUser}
            users={users}
            issues={issues}
            epaymentJiraTickets={epaymentJiraTickets}
            onSwitchUser={handleSwitchUser}
            onLogout={handleLogout}
            breachedCount={breachedCount}
            soundSettings={soundSettings}
            onToggleMute={() =>
              setSoundSettings((prev) => ({ ...prev, muted: !prev.muted }))
            }
            supabaseConnected={supabaseConfig.connected}
            onToggleSupabaseConnected={handleToggleSupabaseConnected}
            onSyncSupabaseNow={handleSyncSupabaseNow}
            onNavigateToSupabaseSettings={handleNavigateToSupabaseSettings}
            onOpenCloudImportModal={() => setIsGlobalCloudImportModalOpen(true)}
            notifications={notifications}
            onClearNotifications={() => handleClearAllNotifications(true)}
            onClearSingleNotification={(id) => handleClearSingleNotification(id, true)}
            onSelectTicket={handleSelectTicketById}
            onSelectJiraTicket={(ticketKey) => {
              setJiraExternalSearch(ticketKey);
              setCurrentTab('epayment-jira');
            }}
            onUpsertJiraTicketsFromSearch={(found) =>
              handleBulkUpsertEpaymentJiraTickets(found, 'upsert')
            }
            onOpenNewTicketModal={() => {
              setEditingIssue(null);
              setShowIssueModal(true);
            }}
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            appSkin={appSkin}
            onToggleSkin={setAppSkin}
            generalSettings={generalSettings}
            realtimeStatus={realtimeStatus}
            onlineUsers={onlineUsers}
            totalConnections={totalConnections}
            onRefreshRealtime={() => realtimeSync.requestImmediateResync()}
            onTriggerDemoToast={handleTriggerDemoToast}
            latencyMs={latencyMs}
            onSendTeamAlert={handleSendTeamAlert}
            onOpenMobileSidebar={() => {
              setIsMobileSidebarOpen(true);
              setIsSidebarVisible(true);
            }}
            onToggleSidebarCollapse={() => {
              if (!isSidebarVisible) {
                setIsSidebarVisible(true);
              } else {
                setIsSidebarCollapsed((prev) => !prev);
              }
            }}
            isSidebarCollapsed={!isSidebarVisible ? true : isSidebarCollapsed}
            hideSecondaryNav={true}
          />

      {/* Floating Multi-Region Live Notification Bar */}
      {liveToast && (() => {
        const isDeleteAlert = /حذف|delete|removed/i.test(`${liveToast.title} ${liveToast.desc}`);
        const isEn = language === 'en';
        const cleanTitle = liveToast.title.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
        const accentBorder = isDeleteAlert
          ? 'border-rose-300/80 dark:border-rose-400/40 shadow-[0_12px_32px_-12px_rgba(244,63,94,0.35)]'
          : 'border-cyan-300/80 dark:border-cyan-400/35 shadow-[0_12px_32px_-12px_rgba(6,182,212,0.32)]';
        const iconWrap = isDeleteAlert
          ? 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
          : 'bg-cyan-500/12 text-cyan-600 dark:bg-cyan-400/15 dark:text-cyan-300';
        const titleColor = isDeleteAlert
          ? 'text-rose-700 dark:text-rose-300'
          : 'text-cyan-700 dark:text-cyan-300';
        const barGradient = isDeleteAlert
          ? 'from-rose-500 via-rose-400 to-amber-400'
          : 'from-cyan-400 via-sky-400 to-emerald-400';

        return (
          <div
            dir={direction}
            onMouseEnter={() => setIsToastPaused(true)}
            onMouseLeave={() => setIsToastPaused(false)}
            role="status"
            aria-live="polite"
            className={`fixed bottom-4 left-4 z-[85] w-[calc(100%-2rem)] sm:w-auto sm:min-w-[360px] sm:max-w-[540px] rounded-2xl bg-white/95 dark:bg-[#07334F]/95 border ${accentBorder} backdrop-blur-xl overflow-hidden transition-all duration-300`}
          >
            <div className="flex items-center gap-3 px-3.5 py-2.5">
              {/* Compact Icon */}
              <div className={`relative w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${iconWrap}`}>
                {isDeleteAlert ? (
                  <Trash2 className="w-4 h-4" />
                ) : (
                  <Radio className="w-4 h-4" />
                )}
                <span
                  className={`absolute -top-0.5 -end-0.5 w-2 h-2 rounded-full ${
                    isDeleteAlert ? 'bg-rose-500' : 'bg-emerald-400'
                  } ring-2 ring-white dark:ring-[#07334F]`}
                />
              </div>

              {/* Compact Content */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={`text-[11px] font-extrabold truncate ${titleColor}`}>
                    {cleanTitle || (isEn ? 'Live Update' : 'تحديث مباشر')}
                  </span>
                  <span className="text-[10px] text-slate-400 dark:text-slate-400/80 shrink-0">•</span>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-300/80 shrink-0">
                    {isToastPaused ? (isEn ? 'Paused' : 'مثبّت') : (isEn ? 'Just now' : 'الآن')}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-800 dark:text-white/95 truncate mt-0.5" title={liveToast.desc}>
                  {liveToast.desc}
                </p>
                {(liveToast.author || liveToast.location) && (
                  <p className="text-[10px] text-slate-500 dark:text-slate-300/70 truncate mt-0.5">
                    {liveToast.author}
                    {liveToast.location ? ` • ${liveToast.location}` : ''}
                  </p>
                )}
              </div>

              {/* Inline Actions */}
              <div className="flex items-center gap-1 shrink-0">
                {liveToast.ticketId ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (liveToast.ticketId) handleSelectTicketById(liveToast.ticketId);
                      setLiveToast(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>{isEn ? 'Open' : 'فتح'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setLiveToast(null)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      isDeleteAlert
                        ? 'bg-rose-500/12 hover:bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-300/60 dark:border-rose-400/30'
                        : 'bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border border-emerald-300/60 dark:border-emerald-400/30'
                    }`}
                    title={isEn ? 'Acknowledge' : 'تم الاستلام'}
                  >
                    <Check className="w-3 h-3" />
                    <span>{isEn ? 'OK' : 'تم'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLiveToast(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-300/70 dark:hover:text-white dark:hover:bg-white/10 transition cursor-pointer"
                  title={isEn ? 'Dismiss' : 'إغلاق'}
                  aria-label={isEn ? 'Close' : 'إغلاق'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Ultra-thin accent bar */}
            <div className="h-[2px] w-full bg-slate-100 dark:bg-white/5 overflow-hidden">
              <div
                className={`h-full w-full bg-gradient-to-l ${barGradient} ${
                  isToastPaused ? 'opacity-100' : 'opacity-80 animate-pulse'
                }`}
              />
            </div>
          </div>
        );
      })()}

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 py-6 flex-grow w-full space-y-6 relative z-10">
        {/* Prominent Professional Dark-Mode RTL Sub-Page Navigation & Back Bar */}
        {currentTab !== 'home' && (() => {
          const tabNames: Record<AppTabId, { ar: string; en: string }> = {
            home: { ar: 'الرئيسية', en: 'Home' },
            'my-tasks': { ar: 'مهامي اليومية', en: 'My Daily Tasks' },
            issues: { ar: 'بلاغات العملاء المباشرة', en: 'Direct Client Tickets' },
            dashboard: { ar: 'لوحة المؤشرات العامة', en: 'KPI Dashboard' },
            sla: { ar: 'إدارة اتفاقيات SLA', en: 'SLA Management' },
            customer: { ar: 'بوابة متابعة العميل', en: 'Customer Portal' },
            cab: { ar: 'اعتماد التغييرات (CAB)', en: 'CAB Board' },
            crisis: { ar: 'مركز إدارة الأزمات', en: 'Crisis Management Center' },
            'epayment-jira': { ar: 'E-Payment & Acceptance Jira Ticket', en: 'E-Payment & Acceptance Jira Ticket' },
            'google-meet': { ar: 'Google Workspace (Meet • Calendar • Gmail)', en: 'Google Workspace Hub' },
            handover: { ar: 'سجل تسليم المهام', en: 'Task Handover Log' },
            analytics: { ar: 'تقارير الأداء', en: 'Performance Analytics' },
            'issue-mgmt': { ar: 'دليل الأنظمة والدعم', en: 'Support & Systems Hub' },
            presentations: { ar: 'مركز العروض التقديمية', en: 'Presentation Center' },
            admin: { ar: 'لوحة الإدارة والضبط الشامل', en: 'Admin & Control Panel' },
          };
          const prevLabel = previousTab
            ? (language === 'en' ? tabNames[previousTab].en : tabNames[previousTab].ar)
            : (language === 'en' ? 'Home' : 'الرئيسية');
          const currLabel = language === 'en' ? tabNames[currentTab].en : tabNames[currentTab].ar;

          return (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white/95 dark:bg-[#073A5B]/90 border border-sky-200 dark:border-[#38BDF8]/36 shadow-[0_8px_24px_-8px_rgba(14,165,233,0.22)] dark:shadow-[0_10px_28px_-8px_rgba(34,211,238,0.28),inset_0_1px_0_rgba(186,230,253,0.16)] backdrop-blur-xl">
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={handleGoBack}
                  className="back-btn btn-gradient-pill pill-cyan-turquoise"
                  aria-label={language === 'en' ? 'Back' : 'رجوع'}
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
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400 font-semibold">
                    {language === 'en' ? `Previous: ${prevLabel}` : `الصفحة السابقة: ${prevLabel}`}
                  </span>
                  <span className="text-cyan-500/60">•</span>
                  <span className="text-cyan-300 font-bold">{currLabel}</span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Dedicated الصفحة الرئيسية View with Welcome Hero Banner */}
        {hasPermission(currentUser, 'page.home') && currentTab === 'home' && (
          <HomeView
            currentUser={currentUser}
            issues={issues}
            generalSettings={generalSettings}
            breachedCount={breachedCount}
            onNavigateToIssues={handleOpenIssuesAndShowSidebar}
            onNavigateToSla={() => setCurrentTab('sla')}
            onNavigateToCustomer={() => setCurrentTab('customer')}
            onNavigateToAdmin={() => setCurrentTab('admin')}
            onNavigateToTab={(tab) => setCurrentTab(tab)}
            onSelectTicket={(ticket) => handleOpenTicketDetails(ticket)}
            onOpenNewTicketModal={() => {
              setEditingIssue(null);
              setShowIssueModal(true);
            }}
            onlineCount={totalConnections || 1}
            managedIssuesCount={managedIssues.length}
            crisisIncidentsCount={crisisIncidents.length}
            epaymentJiraTicketsCount={epaymentJiraTickets.length}
            meetRoomsCount={meetRooms.length}
            myTasksPendingCount={personalTasks.filter(
              (pt) =>
                pt.userId === currentUser.id &&
                pt.dateKey === getLocalDateKey() &&
                (pt.bucket === 'new' || pt.bucket === 'remaining' || pt.bucket === 'blocked')
            ).length}
            myTodaySummary={(() => {
              const todayKey = getLocalDateKey();
              const mineToday = personalTasks.filter(
                (pt) => pt.userId === currentUser.id && pt.dateKey === todayKey
              );
              const upcoming = personalTasks
                .filter(
                  (pt) =>
                    pt.userId === currentUser.id &&
                    pt.bucket !== 'done_today' &&
                    !pt.reminderDismissed &&
                    pt.followUpDateTime
                )
                .map((pt) => ({ task: pt, dt: parseLocalDateTime(pt.followUpDateTime) }))
                .filter((x) => x.dt !== null)
                .sort((a, b) => (a.dt!.getTime() - b.dt!.getTime()));
              const nextRem = upcoming[0];
              return {
                newCount: mineToday.filter((pt) => pt.bucket === 'new').length,
                doneCount: mineToday.filter((pt) => pt.bucket === 'done_today').length,
                pendingCount: mineToday.filter((pt) => pt.bucket === 'remaining').length,
                onHoldCount: mineToday.filter((pt) => pt.bucket === 'blocked').length,
                followUpCount: mineToday.filter((pt) => pt.bucket === 'followup_tomorrow').length,
                nextReminderText: nextRem
                  ? `${formatReminderDateTime(nextRem.task.followUpDateTime, language === 'en')} — ${nextRem.task.title}`
                  : undefined,
              };
            })()}
          />
        )}

        {/* Dedicated Personal Employee Daily Tasks View */}
        {hasPermission(currentUser, 'page.my_tasks') && currentTab === 'my-tasks' && (
          <MyDailyTasksView
            tasks={personalTasks.filter((pt) => String(pt.userId) === String(currentUser.id))}
            currentUser={currentUser}
            issues={issues}
            onAddTask={handleAddPersonalTask}
            onUpdateTask={handleUpdatePersonalTask}
            onDeleteTask={handleDeletePersonalTask}
            onBulkAddTasks={handleBulkAddPersonalTasks}
          />
        )}

        {/* Dedicated Task Handover Log (سجل تسليم المهام) & Editable Weekly Shift Roster */}
        {currentTab === 'handover' && (
          <TaskHandoverView
            currentUser={currentUser}
            users={users}
            issues={issues}
            crisisIncidents={crisisIncidents}
            cabActivities={cabActivities}
            epaymentJiraTickets={epaymentJiraTickets}
            managedIssues={managedIssues}
            personalTasks={isAuthenticated ? personalTasks.filter((pt) => String(pt.userId) === String(currentUser.id)) : []}
            breachedCount={breachedCount}
            onOpenWhatsAppSettings={
              currentUser.role === 'Admin'
                ? () => {
                    setAdminSubTab('reports');
                    setCurrentTab('admin');
                  }
                : undefined
            }
          />
        )}

        {hasPermission(currentUser, 'page.dashboard') && currentTab === 'dashboard' && (
          <DashboardView
            issues={issues}
            users={users}
            categories={categories}
            onSelectTicket={handleOpenTicketDetails}
            onFilterByStatus={(status) => {
              setInitialFilterStatus(status);
              setCurrentTab('issues');
            }}
            onOpenCustomerProfile={handleOpenCustomerProfile}
          />
        )}

        {hasPermission(currentUser, 'page.issues') && currentTab === 'issues' && (
          <IssuesView
            issues={issues}
            tags={tags}
            users={users}
            currentUser={currentUser}
            initialFilterStatus={initialFilterStatus}
            onOpenDetails={handleOpenTicketDetails}
            onOpenEdit={(issue) => {
              setEditingIssue(issue);
              setShowIssueModal(true);
            }}
            onOpenResolve={(issue) => {
              setResolvingIssue(issue);
              setShowResolveModal(true);
            }}
            onDeleteIssue={handleDeleteIssue}
            onToggleTimer={handleToggleTimer}
            onQuickStatusChange={handleQuickStatusChange}
            onBulkChangeStatus={handleBulkChangeStatus}
            onBulkDelete={handleBulkDelete}
            onClearAllTickets={handleClearAllTickets}
            onOpenCustomerProfile={handleOpenCustomerProfile}
            onOpenMergeModal={handleOpenMergeModal}
            onUpdatePhone={handleUpdateIssuePhone}
            categories={categories}
            onBulkImportIssues={handleBulkImportIssues}
            onOpenNewTicketModal={() => {
              setIsClientSubmission(false);
              setEditingIssue(null);
              setShowIssueModal(true);
            }}
            appSkin={appSkin}
          />
        )}

        {/* Dedicated SLA Management View */}
        {hasPermission(currentUser, 'page.sla') && currentTab === 'sla' && (
          <SlaManagementView
            issues={issues}
            categories={categories}
            slaSettings={slaSettings}
            onUpdateSlaSettings={handleUpdateSlaSettings}
            onUpdateCategorySla={handleUpdateSlaRules}
            onBulkImportSla={handleBulkImportSla}
            onUpdateIssue={handleUpdateIssue}
            onSelectTicket={handleSelectTicketById}
            currentUser={currentUser}
            externalVendors={externalVendors}
          />
        )}

        {/* Dedicated Customer Portal View */}
        {hasPermission(currentUser, 'page.customer') && currentTab === 'customer' && (
          <CustomerPortalView
            issues={issues}
            initialTicketId={deepLinkedTicketId}
            onSelectTicket={handleSelectTicketById}
            onUpdateIssue={handleUpdateIssue}
            onAddComment={handleAddComment}
            currentUser={currentUser}
            onOpenNewTicketModal={() => setShowIssueModal(true)}
          />
        )}

        {/* Dedicated CAB Business Activity View */}
        {hasPermission(currentUser, 'page.cab_board') && currentTab === 'cab' && (
          <CabBusinessActivityView
            activities={cabActivities}
            onAddActivity={handleAddCabActivity}
            onUpdateActivity={handleUpdateCabActivity}
            onDeleteActivity={handleDeleteCabActivity}
            currentUser={currentUser}
            appSkin={appSkin}
            cabDesignStyle={generalSettings.cabDesignStyle || 'dynamic_table'}
          />
        )}

        {/* Dedicated Crisis Management Center View */}
        {hasPermission(currentUser, 'page.crisis_center') && currentTab === 'crisis' && (
          <CrisisManagementView
            incidents={crisisIncidents}
            onAddIncident={handleAddCrisisIncident}
            onUpdateIncident={handleUpdateCrisisIncident}
            onDeleteIncident={handleDeleteCrisisIncident}
            currentUser={currentUser}
          />
        )}

        {/* Dedicated E-Payment & Acceptance Jira Ticket View */}
        {hasPermission(currentUser, 'page.epayment_jira') && currentTab === 'epayment-jira' && (
          <EpaymentJiraView
            tickets={epaymentJiraTickets}
            onAddTicket={handleAddEpaymentJiraTicket}
            onBulkUpsertTickets={handleBulkUpsertEpaymentJiraTickets}
            onUpdateTicket={handleUpdateEpaymentJiraTicket}
            onDeleteTicket={handleDeleteEpaymentJiraTicket}
            onBulkDeleteTickets={handleBulkDeleteEpaymentJiraTickets}
            currentUser={currentUser}
            externalSearchQuery={jiraExternalSearch}
            onExternalSearchApplied={() => setJiraExternalSearch('')}
          />
        )}

        {/* Dedicated Google Meet Collaboration Hub */}
        {hasPermission(currentUser, 'page.google_meet') && currentTab === 'google-meet' && (
          <GoogleMeetView
            currentUser={currentUser}
            rooms={meetRooms}
            onAddRoom={handleAddMeetRoom}
            onUpdateRoom={handleUpdateMeetRoom}
            onDeleteRoom={handleDeleteMeetRoom}
            issues={issues}
            epaymentJiraTickets={epaymentJiraTickets}
            crisisIncidents={crisisIncidents}
            cabActivities={cabActivities}
            launchPreset={meetLaunchPreset}
            onLaunchPresetApplied={() => setMeetLaunchPreset(null)}
            onCreateTicketFromEmail={(emailPreset) => {
              setIsClientSubmission(true);
              setEditingIssue({
                id: '',
                client: emailPreset.client,
                clientEmail: emailPreset.clientEmail,
                tag: tags[0] || 'General',
                type: categories[0]?.name || 'تقني / Technical',
                desc: emailPreset.desc,
                assigned: categories[0]?.assignedTeam || 'فريق الدعم البرمجي',
                owner: currentUser.name,
                priority: 'Medium',
                status: 'Open',
                workTime: 0,
                csat: 5,
                createdAt: new Date().toISOString(),
                dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                timeline: [],
                comments: [],
              } as Issue);
              setShowIssueModal(true);
            }}
          />
        )}

        {/* Dedicated Analytics & Recharts Distribution View */}
        {hasPermission(currentUser, 'page.analytics') && currentTab === 'analytics' && (
          <div className="space-y-6">
            {currentUser.role === 'Admin' && (
              <div className="p-4 rounded-2xl bg-gradient-to-l from-emerald-50 via-white to-sky-50 dark:from-emerald-950/45 dark:via-slate-900/80 dark:to-sky-950/35 border border-emerald-200 dark:border-emerald-500/35 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                    إعدادات واتساب والموبايل والتقرير الليلي (9:00 م)
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    أضف أكثر من رقم واتساب أو فعّل ntfy وTelegram وSMTP لاستلام التقرير الليلي تلقائياً ومشاركته فوراً.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAdminSubTab('reports');
                    setCurrentTab('admin');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer shadow-xs shrink-0"
                >
                  فتح إعدادات واتساب والتقرير الليلي
                </button>
              </div>
            )}
            <AdminAnalyticsDashboard
              issues={issues}
              categories={categories}
            />
          </div>
        )}

        {/* Dedicated Backoffice Knowledge Center View */}
        {hasPermission(currentUser, 'page.issue_mgmt') && currentTab === 'issue-mgmt' && (
          <KnowledgeCenterView
            currentUser={currentUser}
            onNavigateHome={() => setCurrentTab('home')}
            onNavigateIssues={() => setCurrentTab('issues')}
          />
        )}

        {/* Dedicated Presentation Center & PowerPoint / PDF Exporter */}
        {hasPermission(currentUser, 'page.presentations') && currentTab === 'presentations' && (
          <PresentationCenterView
            issues={managedIssues}
            presentations={savedPresentations}
            onSavePresentation={handleSavePresentation}
            onDeletePresentation={handleDeletePresentation}
            currentUserName={currentUser.name}
            initialOpenWizard={openPresentationWizard}
            onConsumeInitialWizard={() => setOpenPresentationWizard(false)}
          />
        )}

        {currentUser.role === 'Admin' && currentTab === 'admin' && (
          <AdminView
            initialTab={adminSubTab}
            users={users}
            onAddUser={handleAddUser}
            onBulkImportUsers={handleBulkImportUsers}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
            onUpdateUserPermissions={handleUpdateUserPermissions}
            onUpdateUserPassword={handleUpdateUserPassword}
            tags={tags}
            onAddTag={handleAddTag}
            onDeleteTag={handleDeleteTag}
            categories={categories}
            onAddCategory={handleAddCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onBulkDeleteCategories={handleBulkDeleteCategories}
            onToggleCategoryActive={handleToggleCategoryActive}
            onBulkToggleCategoryActive={handleBulkToggleCategoriesActive}
            onUpdateSlaRules={handleUpdateSlaRules}
            cannedResponses={cannedResponses}
            onAddCannedResponse={handleAddCanned}
            onDeleteCannedResponse={handleDeleteCanned}
            soundSettings={soundSettings}
            onUpdateSoundSettings={(nextSound) => {
              setSoundSettings(nextSound);
              try { localStorage.setItem(STORAGE_KEY + '_SOUND', JSON.stringify(nextSound)); } catch {}
              syncFullStateToServer({ soundSettings: nextSound });
              addNotification('تحديث إعدادات الصوت 🔊', 'تم حفظ إعدادات الصوت والتنبيهات بنجاح', undefined, 'info');
            }}
            supabaseConfig={supabaseConfig}
            cloudAutoSyncState={cloudAutoSyncState}
            onSaveSupabaseConfig={handleSaveSupabase}
            onSyncSupabaseNow={handleSyncSupabaseNow}
            onPullSupabaseNow={handlePullSupabaseNow}
            onImportCloudData={handleImportCloudData}
            onTestSupabaseConnection={handleTestSupabaseConnection}
            auditLogs={auditLogs}
            onClearAuditLogs={() => {
              setAuditLogs([]);
              addNotification('مسح سجل التدقيق 🗑️', 'تم تفريغ سجل حركات التدقيق بنجاح', undefined, 'warning');
            }}
            issues={issues}
            generalSettings={generalSettings}
            onUpdateGeneralSettings={(nextGeneral) => {
              setGeneralSettings(nextGeneral);
              try { localStorage.setItem(STORAGE_KEY + '_GENERAL', JSON.stringify(nextGeneral)); } catch {}
              syncFullStateToServer({ generalSettings: nextGeneral });
              addNotification('تحديث الإعدادات العامة ⚙️', 'تم حفظ وتطبيق الإعدادات العامة للمنظومة', undefined, 'success');
            }}
            onRestoreBackup={handleRestoreBackup}
            onResetSystemToDefault={handleResetSystemToDefault}
            realtimeStatus={realtimeStatus}
            onlineUsers={onlineUsers}
            totalConnections={totalConnections}
            latencyMs={latencyMs}
            onRefreshRealtime={() => realtimeSync.fetchServerState()}
            currentUser={currentUser}
            externalVendors={externalVendors}
            onAddExternalVendor={handleAddExternalVendor}
            onUpdateExternalVendor={handleUpdateExternalVendor}
            onDeleteExternalVendor={handleDeleteExternalVendor}
            onNavigateToSla={() => setCurrentTab('sla')}
            cabActivities={cabActivities}
            crisisIncidents={crisisIncidents}
            personalTasks={personalTasks.filter((pt) => String(pt.userId) === String(currentUser.id))}
            savedPresentations={savedPresentations}
            slaSettings={slaSettings}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Footer with Dynamic Copyright & Custom Note */}
      {generalSettings.showFooterCopyright !== false && (
        <footer className="border-t border-sky-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/80 py-4 px-4 text-center text-xs text-slate-500 dark:text-slate-400 transition-colors duration-150">
          <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-2 text-right">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {generalSettings.copyrightText || 'جميع الحقوق محفوظة'}
              </span>
              {generalSettings.companyName && (
                <>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span className="font-semibold text-slate-600 dark:text-slate-400">{generalSettings.companyName}</span>
                </>
              )}
              {generalSettings.customFooterNote && (
                <>
                  <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
                  <span className="text-slate-400 dark:text-slate-500 hidden sm:inline">{generalSettings.customFooterNote}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span>حالة المهام: {breachedCount > 0 ? `⚠️ ${breachedCount} متأخرة عن SLA` : '🟢 كل التذاكر ملتزمة باتفاقية الخدمة'}</span>
              <span>•</span>
              <span className="text-slate-400 dark:text-slate-600">v8.4 Production</span>
            </div>
          </div>
        </footer>
      )}
        </div>

      {/* Modals */}
      <IssueModal
        isOpen={showIssueModal}
        onClose={() => {
          setShowIssueModal(false);
          setEditingIssue(null);
        }}
        onSave={handleSaveIssue}
        initialData={editingIssue}
        categories={categories}
        tags={tags}
        users={users}
        currentUser={currentUser}
        externalVendors={externalVendors}
        onSaveVendor={handleAddExternalVendor}
        issues={issues}
        cannedResponses={cannedResponses}
      />

      <DetailsModal
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false);
          setDetailIssue(null);
        }}
        issue={detailIssue}
        currentUser={currentUser}
        cannedResponses={cannedResponses}
        onToggleTimer={handleToggleTimer}
        onStartTimer={handleStartTimer}
        onPauseTimer={handlePauseTimer}
        onUpdateCsat={handleUpdateCsat}
        onAddComment={handleAddComment}
        onOpenCustomerProfile={handleOpenCustomerProfile}
        onOpenMergeModal={handleOpenMergeModal}
        onNavigateToTicket={handleSelectTicketById}
        onUpdatePhone={handleUpdateIssuePhone}
        onUpdateIssue={handleUpdateIssue}
        issues={issues}
        onLaunchGoogleMeet={
          hasPermission(currentUser, 'page.google_meet')
            ? (preset) => {
                setMeetLaunchPreset(preset);
                setCurrentTab('google-meet');
              }
            : undefined
        }
      />

      <ResolveModal
        isOpen={showResolveModal}
        onClose={() => {
          setShowResolveModal(false);
          setResolvingIssue(null);
        }}
        issue={resolvingIssue}
        cannedResponses={cannedResponses}
        issues={issues}
        currentUserName={currentUser.name}
        onConfirmResolve={handleConfirmResolve}
      />

      <CustomerModal
        isOpen={showCustomerModal}
        onClose={() => {
          setShowCustomerModal(false);
          setSelectedCustomerName(null);
        }}
        clientName={selectedCustomerName}
        issues={issues}
        currentUser={currentUser}
        onUpdatePhone={handleUpdateIssuePhone}
        onOpenTicketDetails={handleOpenTicketDetails}
        onOpenNewTicketForClient={(name, phone, email) => {
          setEditingIssue({
            client: name,
            clientPhone: phone,
            clientEmail: email,
          } as any);
          setShowIssueModal(true);
        }}
      />

      <MergeTicketsModal
        isOpen={showMergeModal}
        onClose={() => {
          setShowMergeModal(false);
          setMergeTicketIds([]);
        }}
        availableIssues={issues}
        initialTicketIds={mergeTicketIds}
        currentUser={currentUser}
        onConfirmMerge={handleConfirmMerge}
      />

      {isAuthenticated && currentUser && (
        <>
          <AgentScratchpad
            currentUser={currentUser}
            appSkin={appSkin}
          />
          <HandoverArrivalModal
            currentUser={currentUser}
            onOpenHandoverLog={() => setCurrentTab('handover')}
            onSelectTicketById={handleSelectTicketById}
          />
        </>
      )}

      {/* Global Cloud Import & Explorer Modal */}
      <CloudSyncImportModal
        isOpen={isGlobalCloudImportModalOpen}
        onClose={() => setIsGlobalCloudImportModalOpen(false)}
        supabaseConfig={supabaseConfig}
        currentStats={{
          issuesCount: issues.length,
          usersCount: users.length,
          cabCount: cabActivities?.length || 0,
          crisisCount: crisisIncidents?.length || 0,
          categoriesCount: categories.length,
        }}
        onImportComplete={handleImportCloudData}
      />

      {/* Production Factory Reset Confirmation Modal */}
      <ProductionResetModal
        isOpen={showResetConfirmModal}
        onClose={() => {
          if (!isResettingSystem) setShowResetConfirmModal(false);
        }}
        onConfirm={handleConfirmResetProduction}
        isLoading={isResettingSystem}
        stepText={resetStepText}
        counts={{
          issuesCount: issues.length,
          auditLogsCount: auditLogs.length,
          usersCount: users.length,
          categoriesCount: categories.length,
          notificationsCount: notifications.length,
        }}
      />

      {isAuthenticated && currentUser && dueAlarmTasks.length > 0 && (
        <TaskReminderAlarmModal
          tasks={dueAlarmTasks}
          onDismiss={handleDismissTaskAlarm}
          onSnooze={handleSnoozeTaskAlarm}
          onComplete={handleCompleteTaskFromAlarm}
          onOpenMyTasks={() => setCurrentTab('my-tasks')}
        />
      )}
      <ToastHost />
    </div>
    </BadgeStyleProvider>
  );
}
