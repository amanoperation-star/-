import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Edit3,
  MessageCircle,
  Moon,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AppUser,
  CabBusinessActivity,
  CrisisIncident,
  EpaymentJiraTicket,
  Issue,
  PersonalTask,
} from '../types';
import { ManagedIssue } from '../types/issueMgmt';
import {
  HandoverLogRecord,
  HandoverSnapshot,
  HandoverWhatsAppConfig,
  ShiftCode,
  ShiftRosterMember,
  ShiftRosterStore,
  ShiftRosterWeek,
  ShiftTeamGroup,
  WhatsAppGroupSummary,
} from '../types/handover';
import {
  HANDOVER_SHIFT_OPTIONS,
  SHIFT_DEFINITIONS,
  TEAM_GROUP_STYLES,
  addDaysIso,
  buildDayHeadersFromStartDate,
  buildWeekLabel,
  createInitialRosterStore,
  createInitialRosterWeek,
  formatHandoverWhatsAppMessage,
  getShiftDisplayNameAr,
  getShiftTimeLabel,
  isOffShift,
  normalizeRosterStore,
} from '../utils/handoverSeed';
import { authFetch } from '../utils/authSession';
import { useLanguage } from '../context/LanguageContext';
import { ShiftDigestCard } from './ShiftDigestCard';
import { ConfirmActionModal } from './ConfirmActionModal';

const LOCAL_ROSTER_KEY = 'AMAN_TOOL_SHIFT_ROSTER_V1';
const LOCAL_LOGS_KEY = 'AMAN_TOOL_HANDOVER_LOGS_V1';

interface RecipientSummary {
  id: string;
  label: string;
  phone: string;
}

export interface TaskHandoverViewProps {
  currentUser: AppUser;
  users: AppUser[];
  issues: Issue[];
  crisisIncidents: CrisisIncident[];
  cabActivities: CabBusinessActivity[];
  epaymentJiraTickets: EpaymentJiraTicket[];
  managedIssues: ManagedIssue[];
  personalTasks?: PersonalTask[];
  breachedCount: number;
  onOpenWhatsAppSettings?: () => void;
}

export const TaskHandoverView: React.FC<TaskHandoverViewProps> = ({
  currentUser,
  users = [],
  issues = [],
  crisisIncidents = [],
  cabActivities = [],
  epaymentJiraTickets = [],
  managedIssues = [],
  personalTasks = [],
  breachedCount = 0,
  onOpenWhatsAppSettings,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [activeTab, setActiveTab] = useState<'log' | 'roster'>('log');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Server state
  const [handoverLogs, setHandoverLogs] = useState<HandoverLogRecord[]>(() => {
    try {
      const cached = localStorage.getItem(LOCAL_LOGS_KEY);
      if (cached) return JSON.parse(cached);
    } catch {}
    return [];
  });
  const [rosterStore, setRosterStore] = useState<ShiftRosterStore>(() => {
    try {
      const cached = localStorage.getItem(LOCAL_ROSTER_KEY);
      if (cached) return normalizeRosterStore(JSON.parse(cached));
    } catch {}
    return createInitialRosterStore();
  });
  const [whatsappConnected, setWhatsappConnected] = useState(false);
  const [whatsappConfigured, setWhatsappConfigured] = useState(false);
  const [recipients, setRecipients] = useState<RecipientSummary[]>([]);
  const [availableGroups, setAvailableGroups] = useState<WhatsAppGroupSummary[]>([]);
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [selectedGroupJids, setSelectedGroupJids] = useState<string[]>([]);
  const [extraPhones, setExtraPhones] = useState<string[]>([]);
  const [newExtraPhone, setNewExtraPhone] = useState('');
  const [newManualGroupJid, setNewManualGroupJid] = useState('');
  const [newManualGroupName, setNewManualGroupName] = useState('');
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [savingTargets, setSavingTargets] = useState(false);
  const [showWaTargetsPanel, setShowWaTargetsPanel] = useState(true);

  // Detect shift automatically from local clock (Over = 12 AM - 8 AM, Am = 8 AM - 4 PM, PM = 4 PM - 12 AM)
  const detectCurrentShiftByClock = useCallback((): ShiftCode => {
    const h = new Date().getHours();
    if (h >= 0 && h < 8) return 'Over';
    if (h >= 8 && h < 16) return 'Am';
    return 'PM';
  }, []);

  // Handover creation form state
  const [selectedShift, setSelectedShift] = useState<ShiftCode>(() => {
    const h = new Date().getHours();
    if (h >= 0 && h < 8) return 'Over';
    if (h >= 8 && h < 16) return 'Am';
    return 'PM';
  });
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(() => new Date().getDay());
  const [fromName, setFromName] = useState<string>('');
  const [toName, setToName] = useState<string>('');
  const [manualOverrideNames, setManualOverrideNames] = useState(false);
  const [notes, setNotes] = useState('');
  const [actionItems, setActionItems] = useState('');
  const [autoSendWhatsApp, setAutoSendWhatsApp] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sendingLogId, setSendingLogId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  // Weekly roster edit state
  const [isEditingRoster, setIsEditingRoster] = useState(false);
  const [draftRoster, setDraftRoster] = useState<ShiftRosterStore | null>(null);
  const [savingRoster, setSavingRoster] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberGroup, setNewMemberGroup] = useState<ShiftTeamGroup>('sky');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [showAddMember, setShowAddMember] = useState(false);
  const [confirmDeleteWeekOpen, setConfirmDeleteWeekOpen] = useState(false);
  const [deletingRoster, setDeletingRoster] = useState(false);

  const showToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadHandoverState = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch('/api/handover/state');
      if (!resp.ok) throw new Error('تعذر تحميل سجل تسليم المهام.');
      const data = await resp.json();
      if (Array.isArray(data.handoverLogs)) {
        setHandoverLogs(data.handoverLogs);
        try {
          localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(data.handoverLogs));
        } catch {}
      }
      if (data.shiftRoster) {
        const normalized = normalizeRosterStore(data.shiftRoster);
        setRosterStore(normalized);
        try {
          localStorage.setItem(LOCAL_ROSTER_KEY, JSON.stringify(normalized));
        } catch {}
      }
      const loadedRecipients: RecipientSummary[] = Array.isArray(data.recipients) ? data.recipients : [];
      setWhatsappConnected(Boolean(data.whatsappConnected));
      setWhatsappConfigured(Boolean(data.whatsappConfigured));
      setRecipients(loadedRecipients);
      if (data.handoverWhatsAppConfig) {
        const cfg: HandoverWhatsAppConfig = data.handoverWhatsAppConfig;
        setAvailableGroups(Array.isArray(cfg.savedGroups) ? cfg.savedGroups : []);
        setSelectedGroupJids(Array.isArray(cfg.selectedGroupJids) ? cfg.selectedGroupJids : []);
        setExtraPhones(Array.isArray(cfg.extraPhones) ? cfg.extraPhones : []);
        setSelectedRecipientIds(
          Array.isArray(cfg.selectedRecipientIds) && cfg.selectedRecipientIds.length > 0
            ? cfg.selectedRecipientIds
            : loadedRecipients.map((r) => r.id)
        );
      } else {
        setSelectedRecipientIds(loadedRecipients.map((r) => r.id));
      }
    } catch {
      // Keep cached state silently if offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHandoverState();
  }, [loadHandoverState]);

  const activeWeek: ShiftRosterWeek = useMemo(() => {
    const src = isEditingRoster && draftRoster ? draftRoster : rosterStore;
    return src.weeks.find((w) => w.id === src.activeWeekId) || src.weeks[0] || createInitialRosterWeek();
  }, [isEditingRoster, draftRoster, rosterStore]);

  // Live operational snapshot derived from current app data
  const liveSnapshot: HandoverSnapshot = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const openIssues = issues.filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Closed'
    );
    const openedToday = issues.filter((i) => (i.createdAt || '').slice(0, 10) === todayKey).length;
    const closedToday = issues.filter((i) => {
      const isDone = i.status === 'Resolved' || i.status === 'Closed';
      const refDate = (i.resolvedAt || i.createdAt || '').slice(0, 10);
      return isDone && refDate === todayKey;
    }).length;

    const activeCrisis = crisisIncidents.filter((c) => {
      const s = (c.status || '').toLowerCase();
      return s !== 'closed' && s !== 'resolved';
    }).length;

    const upcomingCab = cabActivities.filter(
      (a) => a.status === 'Pending Approval' || a.status === 'Approved' || a.status === 'Draft'
    ).length;

    const openEpayJira = epaymentJiraTickets.filter((t) => {
      const s = (t.status || '').toLowerCase();
      return s !== 'closed' && s !== 'resolved' && s !== 'done' && s !== 'completed';
    }).length;

    const openManagedIssues = managedIssues.filter((m) => {
      const s = String((m as any).status || '').toLowerCase();
      return s !== 'closed' && s !== 'resolved' && s !== 'done' && s !== 'completed';
    }).length;

    const nowMs = Date.now();
    const criticalTickets = openIssues
      .map((i) => {
        const dueMs = i.dueDate ? new Date(i.dueDate).getTime() : NaN;
        const breached = !i.slaPaused && !Number.isNaN(dueMs) && dueMs < nowMs;
        return {
          id: i.id,
          client: i.client,
          priority: i.priority,
          status: i.status,
          owner: i.owner,
          breached,
        };
      })
      .filter((t) => t.breached || t.priority === 'Critical' || t.priority === 'High')
      .sort((a, b) => Number(Boolean(b.breached)) - Number(Boolean(a.breached)))
      .slice(0, 8);

    return {
      total: issues.length,
      open: openIssues.length,
      openedToday,
      closedToday,
      breachedSla: breachedCount,
      activeCrisis,
      upcomingCab,
      openEpayJira,
      openManagedIssues,
      criticalTickets,
    };
  }, [issues, crisisIncidents, cabActivities, epaymentJiraTickets, managedIssues, breachedCount]);

  // Smart shift coverage & exact handoff transition (fixes 12-8PM -> PM without mixing Over)
  const shiftCoverageForDay = useMemo(() => {
    const safeDay = Math.max(0, Math.min(6, selectedDayIdx));
    const currentShiftMembers = activeWeek.members.filter(
      (m) => (m.shifts[safeDay] || '').toLowerCase() === selectedShift.toLowerCase()
    );
    const orderedNextCandidates: Record<string, string[][]> = {
      Am: [['PM'], ['12-8PM'], ['11-7PM'], ['Over']],
      '11-7PM': [['PM'], ['Over']],
      '12-8PM': [['PM'], ['Over']],
      PM: [['Over'], ['Am']],
      Over: [['Am'], ['11-7PM'], ['12-8PM']],
    };
    const tiers = orderedNextCandidates[selectedShift] || [['PM'], ['Over'], ['Am']];
    let nextShiftMembers: ShiftRosterMember[] = [];
    let resolvedNextShiftCode = '';
    for (const tier of tiers) {
      const matched = activeWeek.members.filter((m) =>
        tier.some((t) => (m.shifts[safeDay] || '').toLowerCase() === t.toLowerCase())
      );
      if (matched.length > 0) {
        nextShiftMembers = matched;
        resolvedNextShiftCode = tier[0];
        break;
      }
    }
    const offMembers = activeWeek.members.filter((m) => isOffShift(m.shifts[safeDay] || ''));
    return {
      currentShiftMembers,
      nextShiftMembers,
      resolvedNextShiftCode,
      offMembers,
    };
  }, [activeWeek, selectedDayIdx, selectedShift]);

  // Automatically populate From / To when day, shift, or roster changes (unless user manually overrode)
  useEffect(() => {
    if (manualOverrideNames) return;
    const autoFrom = shiftCoverageForDay.currentShiftMembers.map((m) => m.name).join(' / ');
    const autoTo = shiftCoverageForDay.nextShiftMembers.map((m) => m.name).join(' / ');
    setFromName(autoFrom || currentUser?.name || '');
    setToName(autoTo || '');
  }, [shiftCoverageForDay, manualOverrideNames, currentUser?.name]);

  const handleResetAutoAssign = () => {
    const detectedShift = detectCurrentShiftByClock();
    setSelectedDayIdx(new Date().getDay());
    setSelectedShift(detectedShift);
    setManualOverrideNames(false);
    showToast('success', `تم التحديد تلقائياً حسب الوقت الحالي (${detectedShift}).`);
  };

  const toggleNameInField = (
    currentValue: string,
    targetName: string,
    setter: (v: string) => void
  ) => {
    setManualOverrideNames(true);
    const parts = currentValue
      .split(/\s*\/\s*|\s*,\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.includes(targetName)) {
      setter(parts.filter((p) => p !== targetName).join(' / '));
    } else {
      setter([...parts, targetName].join(' / '));
    }
  };

  const isNameInField = (fieldValue: string, targetName: string): boolean => {
    return fieldValue
      .split(/\s*\/\s*|\s*,\s*/)
      .map((s) => s.trim().toLowerCase())
      .includes(targetName.trim().toLowerCase());
  };

  const handleFetchWhatsAppGroups = async () => {
    setLoadingGroups(true);
    try {
      const resp = await authFetch('/api/handover/whatsapp-groups');
      const data = await resp.json();
      if (Array.isArray(data.groups)) {
        setAvailableGroups(data.groups);
      }
      if (!data.connected) {
        showToast('info', data.message || 'اربط واتساب بكود QR أولاً لجلب الجروبات تلقائياً.');
      } else if (resp.ok) {
        showToast('success', `تم جلب ${Array.isArray(data.groups) ? data.groups.length : 0} جروب من واتساب.`);
      } else {
        throw new Error(data.error || 'تعذر جلب الجروبات.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'تعذر جلب جروبات واتساب.');
    } finally {
      setLoadingGroups(false);
    }
  };

  const handleAddExtraPhone = () => {
    const clean = newExtraPhone.replace(/[^\d]/g, '');
    const normalized = /^01[0125]\d{8}$/.test(clean) ? `20${clean.slice(1)}` : clean;
    if (!/^\d{8,15}$/.test(normalized)) {
      showToast('error', 'أدخل رقم موبايل صحيح (مثل 01012345678 أو 201012345678).');
      return;
    }
    setExtraPhones((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));
    setNewExtraPhone('');
  };

  const handleAddManualGroup = () => {
    const jid = newManualGroupJid.trim();
    if (!/^[\d-]+@g\.us$/.test(jid)) {
      showToast('error', 'معرّف الجروب يجب أن ينتهي بـ @g.us (مثال: 120363xxxx@g.us).');
      return;
    }
    const name = newManualGroupName.trim() || jid;
    setAvailableGroups((prev) => (prev.some((g) => g.id === jid) ? prev : [...prev, { id: jid, name }]));
    setSelectedGroupJids((prev) => (prev.includes(jid) ? prev : [...prev, jid]));
    setNewManualGroupJid('');
    setNewManualGroupName('');
  };

  const handleSaveDefaultTargets = async () => {
    setSavingTargets(true);
    try {
      const resp = await authFetch('/api/handover/whatsapp-targets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: {
            selectedRecipientIds,
            selectedGroupJids,
            savedGroups: availableGroups,
            extraPhones,
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'تعذر حفظ جهات الإرسال.');
      showToast('success', 'تم حفظ الجروبات والأرقام كافتراضي لكل تسليم مهام.');
    } catch (err: any) {
      showToast('error', err?.message || 'تعذر حفظ جهات الإرسال.');
    } finally {
      setSavingTargets(false);
    }
  };

  const allSelectableNames = useMemo(() => {
    const set = new Set<string>();
    activeWeek.members.forEach((m) => {
      if (m.name.trim()) set.add(m.name.trim());
    });
    users.forEach((u) => {
      if (u.name?.trim()) set.add(u.name.trim());
    });
    if (currentUser?.name?.trim()) set.add(currentUser.name.trim());
    return Array.from(set);
  }, [activeWeek, users, currentUser]);

  const pendingPersonalTasks = useMemo(() => {
    return (personalTasks || []).filter((t) => t && t.bucket !== 'done_today');
  }, [personalTasks]);

  const openCrisisList = useMemo(() => {
    return (crisisIncidents || []).filter((c) => {
      const s = (c.status || '').toLowerCase();
      return s !== 'closed' && s !== 'resolved';
    });
  }, [crisisIncidents]);

  const openJiraHighList = useMemo(() => {
    const open = (epaymentJiraTickets || []).filter((t) => {
      const s = (t.status || '').toLowerCase();
      return s !== 'closed' && s !== 'resolved' && s !== 'done' && s !== 'completed';
    });
    const priorityRank = (p?: string) => {
      const v = (p || '').toLowerCase();
      if (v.includes('highest') || v.includes('blocker') || v.includes('critical')) return 4;
      if (v.includes('high')) return 3;
      if (v.includes('medium')) return 2;
      return 1;
    };
    return [...open].sort((a, b) => priorityRank(b.priority) - priorityRank(a.priority));
  }, [epaymentJiraTickets]);

  const handleGenerateAutoDraft = () => {
    const nowMs = Date.now();
    const noteLines: string[] = [];

    noteLines.push(
      `• الموقف التشغيلي: ${liveSnapshot.open} تذكرة مفتوحة (${liveSnapshot.breachedSla} متجاوزة SLA) • أُغلق اليوم: ${liveSnapshot.closedToday} • أزمات نشطة: ${liveSnapshot.activeCrisis} • E-Payment Jira مفتوحة: ${liveSnapshot.openEpayJira}.`
    );

    if (openCrisisList.length > 0) {
      noteLines.push('• الأزمات الجارية:');
      openCrisisList.slice(0, 4).forEach((c) => {
        noteLines.push(
          `  - [${c.systemAffected || 'نظام'}] (${c.status || 'Open'}) — ${c.impact || c.description?.slice(0, 80) || 'قيد المتابعة'}${c.owner ? ` | المسؤول: ${c.owner}` : ''}`
        );
      });
    }

    if (liveSnapshot.criticalTickets.length > 0) {
      noteLines.push('• أبرز التذاكر الحرجة / المتجاوزة:');
      liveSnapshot.criticalTickets.slice(0, 5).forEach((t) => {
        noteLines.push(
          `  - #${t.id} (${t.client}) — ${t.breached ? 'متجاوز SLA' : t.priority}${t.owner ? ` | ${t.owner}` : ''}`
        );
      });
    }

    const activeCab = (cabActivities || []).filter(
      (a) => a.status === 'Pending Approval' || a.status === 'Approved'
    );
    if (activeCab.length > 0) {
      noteLines.push(`• تغييرات CAB القادمة/المعتمدة (${activeCab.length}):`);
      activeCab.slice(0, 3).forEach((a) => {
        noteLines.push(`  - ${a.activityName || a.id}${a.date ? ` (${a.date})` : ''} (${a.status})`);
      });
    }

    const actionLines: string[] = [];

    // 1. Breached, Pending, or External-owner open tickets needing follow-up
    const followUpIssues = (issues || [])
      .filter((i) => i.status !== 'Resolved' && i.status !== 'Closed')
      .map((i) => {
        const dueMs = i.dueDate ? new Date(i.dueDate).getTime() : NaN;
        const breached = !i.slaPaused && !Number.isNaN(dueMs) && dueMs < nowMs;
        return { issue: i, breached };
      })
      .filter(
        ({ issue, breached }) =>
          breached ||
          issue.status === 'Pending' ||
          issue.isExternalOwner ||
          issue.priority === 'Critical' ||
          issue.priority === 'High'
      )
      .sort((a, b) => Number(b.breached) - Number(a.breached))
      .slice(0, 5);

    followUpIssues.forEach(({ issue, breached }) => {
      const reasonTag = breached
        ? 'متجاوز SLA'
        : issue.isExternalOwner
        ? `بانتظار طرف خارجي (${issue.externalOwnerDetails?.company || issue.owner || 'مورد'})`
        : issue.status === 'Pending'
        ? 'معلقة بانتظار رد'
        : `أولوية ${issue.priority}`;
      actionLines.push(
        `• متابعة التذكرة #${issue.id} (${issue.client}) — ${reasonTag}${issue.owner ? ` | المسؤول: ${issue.owner}` : ''}`
      );
    });

    // 2. Unfinished Personal Tasks (blocked / follow-up / remaining / new)
    const prioritizedTasks = [...pendingPersonalTasks].sort((a, b) => {
      const rank = (bkt: string) =>
        bkt === 'blocked' ? 4 : bkt === 'followup_tomorrow' ? 3 : bkt === 'remaining' ? 2 : 1;
      return rank(b.bucket) - rank(a.bucket);
    });
    prioritizedTasks.slice(0, 5).forEach((t) => {
      const extra: string[] = [];
      if (t.bucket === 'blocked') extra.push(`متوقف على: ${t.waitingOn || 'متابعة'}`);
      if (t.linkedTicketId) extra.push(`تذكرة #${t.linkedTicketId}`);
      if (t.followUpDateTime) extra.push(`موعد: ${t.followUpDateTime.replace('T', ' ')}`);
      actionLines.push(`• مهمة: ${t.title}${extra.length ? ` (${extra.join(' • ')})` : ''}`);
    });

    // 3. Urgent / High-priority open E-Payment Jira tickets
    openJiraHighList.slice(0, 4).forEach((j) => {
      actionLines.push(
        `• متابعة Jira ${j.ticketKey}: ${j.summary}${j.assignee ? ` — [${j.assignee}]` : ''}`
      );
    });

    if (actionLines.length === 0) {
      actionLines.push('• لا توجد أعطال حرجة أو تذاكر متأخرة حالياً؛ استمرار المراقبة الدورية للأنظمة.');
    }

    const draftedNotes = noteLines.join('\n');
    const draftedActions = actionLines.join('\n');

    setNotes((prev) => (prev.trim() ? `${prev.trim()}\n\n${draftedNotes}` : draftedNotes));
    setActionItems((prev) => (prev.trim() ? `${prev.trim()}\n\n${draftedActions}` : draftedActions));
    setShowPreview(true);
    showToast('success', 'تم توليد مسودة التسليم تلقائياً من التذاكر والمهام والأزمات الحية.');
  };

  const previewMessage = useMemo(() => {
    return formatHandoverWhatsAppMessage({
      shiftType: selectedShift,
      fromName: fromName || currentUser?.name || 'غير محدد',
      toName: toName || 'غير محدد',
      createdAt: new Date().toISOString(),
      notes,
      actionItems,
      snapshot: liveSnapshot,
    });
  }, [selectedShift, fromName, toName, currentUser, notes, actionItems, liveSnapshot]);

  const handleCopyMessage = async (text: string, idKey: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(idKey);
      showToast('success', 'تم نسخ نص تسليم المهام وجاهز للصق في واتساب.');
      window.setTimeout(() => setCopiedId((prev) => (prev === idKey ? null : prev)), 2500);
    } catch {
      showToast('error', 'تعذر النسخ التلقائي. يمكنك تحديد النص ونسخه يدوياً.');
    }
  };

  const handleCreateHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromName.trim() || !toName.trim()) {
      showToast('error', 'يرجى تحديد اسم المسلّم والمستلم قبل الحفظ.');
      return;
    }
    setSubmitting(true);
    try {
      const resp = await authFetch('/api/handover/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shiftType: selectedShift,
          fromName: fromName.trim(),
          toName: toName.trim(),
          notes: notes.trim(),
          actionItems: actionItems.trim(),
          snapshot: liveSnapshot,
          sendWhatsApp: autoSendWhatsApp,
          targetRecipientIds: selectedRecipientIds,
          targetGroupJids: selectedGroupJids,
          extraPhones,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.status !== 'ok') {
        throw new Error(data.error || 'تعذر حفظ سجل تسليم المهام.');
      }
      if (Array.isArray(data.handoverLogs)) {
        setHandoverLogs(data.handoverLogs);
        try {
          localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(data.handoverLogs));
        } catch {}
      }
      setNotes('');
      setActionItems('');
      if (autoSendWhatsApp) {
        if (data.record?.whatsappSent) {
          const gCount = data.record.whatsappGroupsCount || 0;
          const pCount = data.record.whatsappPhonesCount || 0;
          const summary = [
            gCount > 0 ? `${gCount} جروب` : '',
            pCount > 0 ? `${pCount} رقم` : '',
          ]
            .filter(Boolean)
            .join(' + ');
          showToast(
            'success',
            `تم حفظ سجل تسليم المهام وإرساله عبر واتساب (${summary || data.record.whatsappRecipientsCount || 1}).`
          );
        } else {
          showToast(
            'info',
            `تم حفظ السجل بنجاح، لكن تعذر الإرسال التلقائي لواتساب: ${data.record?.whatsappError || 'تحقق من ربط واتساب في الإعدادات.'}`
          );
        }
      } else {
        showToast('success', 'تم حفظ سجل تسليم المهام بنجاح.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'حدث خطأ أثناء الحفظ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcknowledge = async (id: string) => {
    try {
      const resp = await authFetch(`/api/handover/logs/${encodeURIComponent(id)}/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acknowledgedBy: currentUser?.name || currentUser?.username || 'مستخدم' }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'تعذر تأكيد الاستلام.');
      if (Array.isArray(data.handoverLogs)) {
        setHandoverLogs(data.handoverLogs);
        try {
          localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(data.handoverLogs));
        } catch {}
      }
      showToast('success', 'تم تأكيد استلام ومراجعة المهام.');
    } catch (err: any) {
      showToast('error', err?.message || 'تعذر تأكيد الاستلام.');
    }
  };

  const handleSendWhatsAppForLog = async (id: string) => {
    setSendingLogId(id);
    try {
      const resp = await authFetch(`/api/handover/logs/${encodeURIComponent(id)}/send-whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRecipientIds: selectedRecipientIds,
          targetGroupJids: selectedGroupJids,
          extraPhones,
        }),
      });
      const data = await resp.json();
      if (Array.isArray(data.handoverLogs)) {
        setHandoverLogs(data.handoverLogs);
        try {
          localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(data.handoverLogs));
        } catch {}
      }
      if (!resp.ok) throw new Error(data.error || 'تعذر الإرسال عبر واتساب.');
      const gCount = data.groupsSent || 0;
      const pCount = data.phonesSent || 0;
      const summary = [
        gCount > 0 ? `${gCount} جروب` : '',
        pCount > 0 ? `${pCount} رقم` : '',
      ]
        .filter(Boolean)
        .join(' + ');
      showToast('success', `تم إرسال سجل تسليم المهام عبر واتساب بنجاح (${summary || data.sentCount || 1}).`);
    } catch (err: any) {
      showToast('error', err?.message || 'تعذر الإرسال عبر واتساب.');
    } finally {
      setSendingLogId(null);
    }
  };

  const handleDeleteLog = async (id: string) => {
    try {
      const resp = await authFetch(`/api/handover/logs/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'تعذر حذف السجل.');
      if (Array.isArray(data.handoverLogs)) {
        setHandoverLogs(data.handoverLogs);
        try {
          localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(data.handoverLogs));
        } catch {}
      }
      showToast('success', 'تم حذف السجل.');
    } catch (err: any) {
      showToast('error', err?.message || 'تعذر حذف السجل.');
    }
  };

  // --- Weekly Roster Editing Helpers ---
  const enterEditRoster = () => {
    setDraftRoster(JSON.parse(JSON.stringify(rosterStore)));
    setIsEditingRoster(true);
  };

  const cancelEditRoster = () => {
    setDraftRoster(null);
    setIsEditingRoster(false);
    setShowAddMember(false);
  };

  const mutateActiveDraftWeek = (updater: (week: ShiftRosterWeek) => ShiftRosterWeek) => {
    setDraftRoster((prev) => {
      const base = prev || JSON.parse(JSON.stringify(rosterStore));
      const weeks = base.weeks.map((w: ShiftRosterWeek) =>
        w.id === base.activeWeekId ? updater({ ...w, dayHeaders: [...w.dayHeaders], members: w.members.map((m) => ({ ...m, shifts: [...m.shifts] })) }) : w
      );
      return { ...base, weeks };
    });
  };

  const handleSelectWeek = (weekId: string) => {
    if (isEditingRoster && draftRoster) {
      setDraftRoster({ ...draftRoster, activeWeekId: weekId });
    } else {
      setRosterStore({ ...rosterStore, activeWeekId: weekId });
    }
  };

  const handleCreateNextWeek = () => {
    const sourceStore: ShiftRosterStore = isEditingRoster && draftRoster
      ? JSON.parse(JSON.stringify(draftRoster))
      : JSON.parse(JSON.stringify(rosterStore));
    const current = sourceStore.weeks.find((w) => w.id === sourceStore.activeWeekId) || sourceStore.weeks[0];
    const nextStartDate = addDaysIso(current.startDate, 7);
    const nextHeaders = buildDayHeadersFromStartDate(nextStartDate);
    const newWeek: ShiftRosterWeek = {
      id: `week-${nextStartDate}-${Date.now().toString().slice(-4)}`,
      label: buildWeekLabel(nextHeaders),
      startDate: nextStartDate,
      dayHeaders: nextHeaders,
      members: current.members.map((m) => ({ ...m, shifts: [...m.shifts] })),
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser?.name || currentUser?.username,
    };
    const updatedStore: ShiftRosterStore = {
      activeWeekId: newWeek.id,
      weeks: [newWeek, ...sourceStore.weeks].slice(0, 16),
    };
    setDraftRoster(updatedStore);
    setIsEditingRoster(true);
    showToast('info', `تم إنشاء أسبوع جديد (${newWeek.label}). عدّل الفترات ثم اضغط حفظ.`);
  };

  const handleChangeStartDate = (isoDate: string) => {
    if (!isoDate) return;
    mutateActiveDraftWeek((week) => {
      const headers = buildDayHeadersFromStartDate(isoDate);
      return {
        ...week,
        startDate: isoDate,
        dayHeaders: headers,
        label: buildWeekLabel(headers),
      };
    });
  };

  const handleChangeCellShift = (memberId: string, dayIdx: number, value: ShiftCode) => {
    mutateActiveDraftWeek((week) => ({
      ...week,
      members: week.members.map((m) => {
        if (m.id !== memberId) return m;
        const shifts = [...m.shifts];
        shifts[dayIdx] = value;
        return { ...m, shifts };
      }),
    }));
  };

  const handleUpdateMemberMeta = (memberId: string, patch: Partial<ShiftRosterMember>) => {
    mutateActiveDraftWeek((week) => ({
      ...week,
      members: week.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
    }));
  };

  const handleRemoveMember = (memberId: string) => {
    mutateActiveDraftWeek((week) => ({
      ...week,
      members: week.members.filter((m) => m.id !== memberId),
    }));
  };

  const handleAddMember = () => {
    const cleanName = newMemberName.trim();
    if (!cleanName) return;
    mutateActiveDraftWeek((week) => ({
      ...week,
      members: [
        ...week.members,
        {
          id: `emp-${Date.now()}`,
          name: cleanName,
          group: newMemberGroup,
          phone: newMemberPhone.trim(),
          shifts: ['Am', 'Am', 'Am', 'Am', 'Am', 'OFF', 'OFF'],
        },
      ],
    }));
    setNewMemberName('');
    setNewMemberPhone('');
    setShowAddMember(false);
  };

  const handleResetActiveWeekToDefault = () => {
    const seed = createInitialRosterWeek();
    mutateActiveDraftWeek((week) => ({
      ...week,
      startDate: seed.startDate,
      dayHeaders: seed.dayHeaders,
      label: seed.label,
      members: seed.members,
    }));
    showToast('info', 'تمت استعادة الجدول الأساسي (اضغط حفظ لتثبيت التغيير).');
  };

  const handleSaveRoster = async () => {
    if (!draftRoster) return;
    setSavingRoster(true);
    try {
      const resp = await authFetch('/api/handover/roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shiftRoster: draftRoster }),
      });
      const data = await resp.json();
      if (!resp.ok || data.status !== 'ok') {
        throw new Error(data.error || 'تعذر حفظ الجدول الأسبوعي.');
      }
      const saved = normalizeRosterStore(data.shiftRoster || draftRoster);
      setRosterStore(saved);
      try {
        localStorage.setItem(LOCAL_ROSTER_KEY, JSON.stringify(saved));
      } catch {}
      setDraftRoster(null);
      setIsEditingRoster(false);
      setShowAddMember(false);
      showToast('success', 'تم حفظ الجدول الأسبوعي بنجاح ومزامنته لجميع الفريق.');
    } catch (err: any) {
      // Save locally as fallback so user doesn't lose edits
      try {
        localStorage.setItem(LOCAL_ROSTER_KEY, JSON.stringify(draftRoster));
      } catch {}
      setRosterStore(draftRoster);
      setDraftRoster(null);
      setIsEditingRoster(false);
      showToast('info', `تم الحفظ محلياً (تعذر الحفظ بالخادم: ${err?.message || 'غير متصل'}).`);
    } finally {
      setSavingRoster(false);
    }
  };

  const handleDeleteActiveWeek = async () => {
    const sourceStore: ShiftRosterStore =
      isEditingRoster && draftRoster
        ? JSON.parse(JSON.stringify(draftRoster))
        : JSON.parse(JSON.stringify(rosterStore));

    const targetId = activeWeek.id;
    const remainingWeeks = sourceStore.weeks.filter((w) => w.id !== targetId);

    const nextStore: ShiftRosterStore =
      remainingWeeks.length > 0
        ? {
            activeWeekId: remainingWeeks[0].id,
            weeks: remainingWeeks,
          }
        : {
            activeWeekId: targetId,
            weeks: [
              {
                ...activeWeek,
                members: [],
                updatedAt: new Date().toISOString(),
                updatedBy: currentUser?.name || currentUser?.username,
              },
            ],
          };

    setDeletingRoster(true);
    try {
      const resp = await authFetch('/api/handover/roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shiftRoster: nextStore }),
      });
      const data = await resp.json();
      if (!resp.ok || data.status !== 'ok') {
        throw new Error(data.error || 'تعذر حذف الجدول الأسبوعي.');
      }
      const saved = normalizeRosterStore(data.shiftRoster || nextStore);
      setRosterStore(saved);
      try {
        localStorage.setItem(LOCAL_ROSTER_KEY, JSON.stringify(saved));
      } catch {}
      setDraftRoster(null);
      setIsEditingRoster(false);
      setShowAddMember(false);
      showToast(
        'success',
        remainingWeeks.length > 0
          ? `تم حذف جدول الأسبوع (${activeWeek.label}) بنجاح.`
          : `تم حذف بيانات جدول الأسبوع (${activeWeek.label}) بنجاح.`
      );
    } catch (err: any) {
      try {
        localStorage.setItem(LOCAL_ROSTER_KEY, JSON.stringify(nextStore));
      } catch {}
      setRosterStore(nextStore);
      setDraftRoster(null);
      setIsEditingRoster(false);
      setShowAddMember(false);
      showToast('info', `تم الحذف محلياً (تعذر المزامنة مع الخادم: ${err?.message || 'غير متصل'}).`);
    } finally {
      setDeletingRoster(false);
    }
  };

  const getShiftCellVisual = (shiftValue: string) => {
    if (isOffShift(shiftValue)) {
      return 'bg-[#E69138] text-slate-950 font-extrabold dark:bg-[#D97706] dark:text-white';
    }
    const lower = shiftValue.trim().toLowerCase();
    if (lower === 'over') {
      return 'bg-indigo-50 text-indigo-900 font-bold dark:bg-indigo-950/60 dark:text-indigo-200';
    }
    return 'bg-white text-slate-900 font-semibold dark:bg-[#082236] dark:text-slate-100';
  };

  const allWeeks = (isEditingRoster && draftRoster ? draftRoster : rosterStore).weeks;

  return (
    <div className="space-y-6 pb-8">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-5 z-50 max-w-md px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-sm font-bold transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-400/50'
              : toast.type === 'error'
              ? 'bg-rose-600 text-white border-rose-400/50'
              : 'bg-[#073A5B] text-white border-cyan-400/50'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span className="leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="mr-auto p-0.5 rounded hover:bg-white/20 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header & Tabs */}
      <div className="rounded-3xl bg-white dark:bg-[#072B44]/95 border border-sky-200/80 dark:border-[#38BDF8]/30 shadow-sm p-5 md:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#00A8C6] to-[#005B96] text-white flex items-center justify-center shadow-md shadow-cyan-500/25 shrink-0">
              <ClipboardCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                {isEn ? 'Task Handover Log' : 'سجل تسليم المهام'}
              </h1>
              <p className="text-xs md:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                {isEn
                  ? 'Daily operational handover with editable weekly schedule and automated WhatsApp delivery.'
                  : 'توثيق تسليم المهام اليومي بين الفترات، مع جدول أسبوعي قابل للتعديل وإرسال تلقائي عبر واتساب.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Live WhatsApp Status */}
            <div
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
                whatsappConnected || whatsappConfigured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-500/35'
                  : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-500/35'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>
                {whatsappConnected
                  ? `واتساب متصل (${recipients.length} مستلم)`
                  : whatsappConfigured
                  ? `واتساب مفعّل (${recipients.length} مستلم)`
                  : 'واتساب غير مربوط بعد'}
              </span>
            </div>

            {onOpenWhatsAppSettings && currentUser.role === 'Admin' && (
              <button
                type="button"
                onClick={onOpenWhatsAppSettings}
                className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                إعدادات واتساب
              </button>
            )}

            <button
              type="button"
              onClick={loadHandoverState}
              disabled={loading}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              title="تحديث البيانات"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 dark:border-slate-700/60 pt-4">
          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'log'
                ? 'bg-[#0077B6] text-white shadow-md shadow-sky-600/25'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0B3B5C] dark:text-slate-200 dark:hover:bg-[#114B73]'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>تسليم جديد والسجل</span>
            <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-white/20 tabular-nums">
              {handoverLogs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('roster')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'roster'
                ? 'bg-[#0077B6] text-white shadow-md shadow-sky-600/25'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0B3B5C] dark:text-slate-200 dark:hover:bg-[#114B73]'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>جدول الفترات الأسبوعي</span>
            <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-white/20">
              {activeWeek.label}
            </span>
          </button>
        </div>
      </div>

      {/* TAB 1: NEW HANDOVER & LOG */}
      {activeTab === 'log' && (
        <div className="space-y-6">
          {/* One-Click Shift Handover Digest */}
          <ShiftDigestCard
            currentUser={currentUser}
            selectedShift={selectedShift}
            fromName={fromName}
            toName={toName}
            issues={issues}
            crisisIncidents={crisisIncidents}
            cabActivities={cabActivities}
            epaymentJiraTickets={epaymentJiraTickets}
            personalTasks={personalTasks}
            whatsappConnected={whatsappConnected}
            whatsappConfigured={whatsappConfigured}
            selectedRecipientIds={selectedRecipientIds}
            selectedGroupJids={selectedGroupJids}
            extraPhones={extraPhones}
            onApplyToForm={(draftNotes, draftActions) => {
              setNotes(draftNotes);
              setActionItems(draftActions);
              setShowPreview(true);
            }}
            onNotify={showToast}
          />

          {/* Live Operational Snapshot */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'التذاكر المفتوحة', value: liveSnapshot.open, tone: 'text-sky-700 dark:text-cyan-300' },
              { label: 'متجاوزة SLA', value: liveSnapshot.breachedSla, tone: liveSnapshot.breachedSla > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400' },
              { label: 'أُغلقت اليوم', value: liveSnapshot.closedToday, tone: 'text-emerald-600 dark:text-emerald-400' },
              { label: 'أزمات نشطة', value: liveSnapshot.activeCrisis, tone: liveSnapshot.activeCrisis > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200' },
              { label: 'E-Payment Jira', value: liveSnapshot.openEpayJira, tone: 'text-cyan-700 dark:text-cyan-300' },
              { label: 'تغييرات CAB', value: liveSnapshot.upcomingCab, tone: 'text-indigo-700 dark:text-indigo-300' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl bg-white dark:bg-[#072B44]/90 border border-slate-200/80 dark:border-[#38BDF8]/25 p-3.5 shadow-xs"
              >
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {stat.label}
                </div>
                <div className={`text-2xl font-black mt-1 tabular-nums ${stat.tone}`}>
                  {stat.value}
                </div>
              </div>
            ))}
          </div>

          {/* New Handover Form + Critical Tickets */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleCreateHandover}
              className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#072B44]/95 border border-sky-200/80 dark:border-[#38BDF8]/30 shadow-sm p-5 md:p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-[#00A8C6]" />
                  <span>تسجيل تسليم مهام جديد</span>
                </h2>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleGenerateAutoDraft}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-l from-[#0077B6] to-[#00A8C6] hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition"
                    title="تجميع تلقائي للتذاكر المفتوحة والمتأخرة، مهامك غير المكتملة، الأزمات، وتذاكر Jira"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>توليد مسودة التسليم تلقائياً</span>
                  </button>
                  {(notes.trim() || actionItems.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotes('');
                        setActionItems('');
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer"
                    >
                      تفريغ
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowPreview((v) => !v)}
                    className="text-xs font-bold text-[#0077B6] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    {showPreview ? 'إخفاء معاينة رسالة واتساب' : 'معاينة رسالة واتساب'}
                  </button>
                </div>
              </div>

              {/* Live Auto-Draft Source Summary Bar */}
              <div className="rounded-xl bg-sky-50/70 dark:bg-[#052338] border border-sky-200/70 dark:border-cyan-500/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                <span className="font-bold text-sky-900 dark:text-cyan-200">
                  مصادر التعبئة التلقائية المتاحة الآن:
                </span>
                <div className="flex flex-wrap items-center gap-3 tabular-nums font-semibold">
                  <span>تذاكر حرجة/متأخرة: {liveSnapshot.criticalTickets.length}</span>
                  <span>• مهامي غير المكتملة: {pendingPersonalTasks.length}</span>
                  <span>• أزمات نشطة: {openCrisisList.length}</span>
                  <span>• Jira مفتوحة: {openJiraHighList.length}</span>
                </div>
              </div>

              {/* Day + Shift selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    يوم التسليم من الجدول ({activeWeek.label})
                  </label>
                  <select
                    value={selectedDayIdx}
                    onChange={(e) => setSelectedDayIdx(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#041E30] border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {activeWeek.dayHeaders.map((h, i) => (
                      <option key={`${h}-${i}`} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    الفترة (توقيت Over: 12:00 AM – 8:00 AM)
                  </label>
                  <select
                    value={selectedShift}
                    onChange={(e) => setSelectedShift(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#041E30] border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {HANDOVER_SHIFT_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.labelAr} — {opt.timeRange}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Auto-detected sleek handoff strip */}
              <div className="rounded-2xl bg-gradient-to-l from-sky-50 via-white to-emerald-50/60 dark:from-[#042338] dark:via-[#052940] dark:to-[#042934] border border-sky-200/80 dark:border-cyan-500/25 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-cyan-200">
                    <Sparkles className="w-3.5 h-3.5 text-[#00A8C6]" />
                    <span>
                      {manualOverrideNames
                        ? 'تحديد يدوي من الجدول'
                        : `تحديد تلقائي حسب الجدول والوقت (${activeWeek.dayHeaders[selectedDayIdx] || ''})`}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 dark:bg-[#0B3B5C] dark:text-cyan-200 text-[11px] font-black" dir="ltr">
                      {selectedShift} → {shiftCoverageForDay.resolvedNextShiftCode || 'Next'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetAutoAssign}
                    className="text-[11px] font-bold text-[#0077B6] dark:text-cyan-300 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>تحديث تلقائي</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3">
                  {/* From Shift */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      المسلّم — فترة ({selectedShift})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {shiftCoverageForDay.currentShiftMembers.length > 0 ? (
                        shiftCoverageForDay.currentShiftMembers.map((m) => {
                          const active = isNameInField(fromName, m.name);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => toggleNameInField(fromName, m.name, setFromName)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#0077B6] text-white border-[#0077B6] shadow-xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-sky-50 dark:bg-[#08304B] dark:text-slate-200 dark:border-slate-600 dark:hover:bg-[#0E4366]'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />}
                              <span>{m.name}</span>
                            </button>
                          );
                        })
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400">لا يوجد مناوب مسجل</span>
                      )}
                    </div>
                  </div>

                  {/* Direction Arrow */}
                  <div className="hidden md:flex w-8 h-8 rounded-full bg-white dark:bg-[#0A3A5C] border border-cyan-300/60 dark:border-cyan-500/40 items-center justify-center text-[#00A8C6] shrink-0">
                    <ArrowLeftRight className="w-4 h-4" />
                  </div>

                  {/* Next Shift */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      المستلم — فترة ({shiftCoverageForDay.resolvedNextShiftCode || 'التالية'})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {shiftCoverageForDay.nextShiftMembers.length > 0 ? (
                        shiftCoverageForDay.nextShiftMembers.map((m) => {
                          const active = isNameInField(toName, m.name);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => toggleNameInField(toName, m.name, setToName)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                  : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50 dark:bg-[#0A3330] dark:text-emerald-200 dark:border-emerald-700/60 dark:hover:bg-[#0E4A45]'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />}
                              <span>{m.name}</span>
                            </button>
                          );
                        })
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400">اختر المستلم يدوياً</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* From / To */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    المسلّم (من)
                  </label>
                  <input
                    list="handover-staff-list"
                    value={fromName}
                    onChange={(e) => {
                      setManualOverrideNames(true);
                      setFromName(e.target.value);
                    }}
                    placeholder="اختر أو اكتب اسم المسلّم"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#041E30] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    المستلم (إلى)
                  </label>
                  <input
                    list="handover-staff-list"
                    value={toName}
                    onChange={(e) => {
                      setManualOverrideNames(true);
                      setToName(e.target.value);
                    }}
                    placeholder="اختر أو اكتب اسم المستلم"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#041E30] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <datalist id="handover-staff-list">
                  {allSelectableNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>

              {/* Notes & Action Items */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    ملخص الموقف وملاحظات التسليم
                  </label>
                  <textarea
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="اكتب أبرز المستجدات، الأنظمة المتأثرة، أو تذاكر تنتظر رد جهة خارجية..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#041E30] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 resize-y"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    المطلوب متابعته في الفترة القادمة
                  </label>
                  <textarea
                    rows={4}
                    value={actionItems}
                    onChange={(e) => setActionItems(e.target.value)}
                    placeholder="مثال: متابعة تذكرة #1042 مع فودافون الساعة 9 صباحاً..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#041E30] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 resize-y"
                  />
                </div>
              </div>

              {/* WhatsApp Preview Box */}
              {showPreview && (
                <div className="rounded-2xl bg-slate-900 text-slate-100 p-4 border border-cyan-500/30 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-cyan-300">
                    <span>معاينة نص رسالة واتساب</span>
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(previewMessage, 'preview')}
                      className="flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      {copiedId === 'preview' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === 'preview' ? 'تم النسخ' : 'نسخ النص'}</span>
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap text-xs font-sans leading-relaxed text-slate-200 max-h-60 overflow-y-auto">
                    {previewMessage}
                  </pre>
                </div>
              )}

              {/* Auto-send WhatsApp options (Phones + Groups) & Submit */}
              <div className="space-y-4 pt-3 border-t border-slate-200/80 dark:border-slate-700/60">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoSendWhatsApp}
                      onChange={(e) => setAutoSendWhatsApp(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#00A8C6] cursor-pointer"
                    />
                    <span>إرسال تلقائي عبر واتساب (جروبات + أرقام) عند الحفظ</span>
                  </label>

                  {autoSendWhatsApp && (
                    <button
                      type="button"
                      onClick={() => setShowWaTargetsPanel((v) => !v)}
                      className="text-xs font-bold text-[#0077B6] dark:text-cyan-300 hover:underline cursor-pointer"
                    >
                      {showWaTargetsPanel
                        ? 'إخفاء اختيار الجهات'
                        : `تعديل الجهات (${selectedGroupJids.length} جروب • ${selectedRecipientIds.length + extraPhones.length} رقم)`}
                    </button>
                  )}
                </div>

                {autoSendWhatsApp && showWaTargetsPanel && (
                  <div className="rounded-2xl bg-slate-50/90 dark:bg-[#042034] border border-emerald-200/80 dark:border-emerald-500/25 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <MessageCircle className="w-4 h-4" />
                        <span>حدد الجروبات وأرقام الموبايل التي ستصلها الرسالة معاً</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleFetchWhatsAppGroups}
                          disabled={loadingGroups}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0A3A5C] border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold flex items-center gap-1 hover:bg-emerald-50 dark:hover:bg-[#0E4D75] cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${loadingGroups ? 'animate-spin' : ''}`} />
                          <span>جلب جروبات واتساب</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveDefaultTargets}
                          disabled={savingTargets}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3 h-3" />
                          <span>حفظ كافتراضي</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Phone numbers */}
                      <div className="space-y-2">
                        <div className="text-[11px] font-black text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-300" />
                          <span>أرقام الموبايل ({selectedRecipientIds.length + extraPhones.length})</span>
                        </div>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto">
                          {recipients.map((r) => {
                            const checked = selectedRecipientIds.includes(r.id);
                            return (
                              <label
                                key={r.id}
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                                  checked
                                    ? 'bg-sky-50 border-sky-300 text-sky-900 dark:bg-[#0A3A5C] dark:border-cyan-500/50 dark:text-cyan-100'
                                    : 'bg-white border-slate-200 text-slate-600 dark:bg-[#06243A] dark:border-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedRecipientIds((prev) =>
                                      prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                                    )
                                  }
                                  className="accent-[#00A8C6]"
                                />
                                <span className="truncate">{r.label || r.phone}</span>
                                <span className="mr-auto font-mono text-[10px] opacity-75" dir="ltr">
                                  {r.phone}
                                </span>
                              </label>
                            );
                          })}
                          {extraPhones.map((phone) => (
                            <div
                              key={phone}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-[#0A3A5C] border border-sky-300 dark:border-cyan-500/40 text-xs font-bold text-sky-900 dark:text-cyan-100"
                            >
                              <span className="font-mono" dir="ltr">{phone}</span>
                              <button
                                type="button"
                                onClick={() => setExtraPhones((prev) => prev.filter((p) => p !== phone))}
                                className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                title="إزالة"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            value={newExtraPhone}
                            onChange={(e) => setNewExtraPhone(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddExtraPhone();
                              }
                            }}
                            placeholder="أضف رقم (مثال 01012345678)"
                            dir="ltr"
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06243A] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={handleAddExtraPhone}
                            className="px-2.5 py-1.5 rounded-lg bg-[#0077B6] hover:bg-[#006399] text-white text-xs font-bold cursor-pointer"
                          >
                            إضافة
                          </button>
                        </div>
                      </div>

                      {/* WhatsApp Groups */}
                      <div className="space-y-2">
                        <div className="text-[11px] font-black text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
                          <span>جروبات واتساب ({selectedGroupJids.length})</span>
                        </div>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto">
                          {availableGroups.length > 0 ? (
                            availableGroups.map((g) => {
                              const checked = selectedGroupJids.includes(g.id);
                              return (
                                <label
                                  key={g.id}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                                    checked
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-500/50 dark:text-emerald-200'
                                      : 'bg-white border-slate-200 text-slate-600 dark:bg-[#06243A] dark:border-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setSelectedGroupJids((prev) =>
                                        prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev, g.id]
                                      )
                                    }
                                    className="accent-emerald-600"
                                  />
                                  <span className="truncate">{g.name}</span>
                                  {typeof g.participantsCount === 'number' && (
                                    <span className="mr-auto text-[10px] opacity-70 tabular-nums">
                                      {g.participantsCount} عضو
                                    </span>
                                  )}
                                </label>
                              );
                            })
                          ) : (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-[#06243A] border border-dashed border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2">
                              اضغط «جلب جروبات واتساب» لعرض جروباتك المربوطة، أو أضف معرّف الجروب يدوياً بالأسفل.
                            </div>
                          )}
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            value={newManualGroupName}
                            onChange={(e) => setNewManualGroupName(e.target.value)}
                            placeholder="اسم الجروب"
                            className="w-24 px-2 py-1.5 rounded-lg bg-white dark:bg-[#06243A] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            value={newManualGroupJid}
                            onChange={(e) => setNewManualGroupJid(e.target.value)}
                            placeholder="120363...@g.us"
                            dir="ltr"
                            className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#06243A] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={handleAddManualGroup}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                          >
                            إضافة
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(previewMessage, 'btn-preview')}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ الرسالة</span>
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#005B96] to-[#00A8C6] hover:from-[#004A7A] hover:to-[#0094B0] text-white text-sm font-black shadow-md shadow-cyan-600/25 flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>{autoSendWhatsApp ? 'حفظ وإرسال واتساب' : 'حفظ التسليم'}</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Right column: Critical tickets included automatically + Shift times */}
            <div className="space-y-4">
              <div className="rounded-3xl bg-white dark:bg-[#072B44]/95 border border-rose-200/70 dark:border-rose-500/30 shadow-sm p-5 space-y-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-500" />
                  <span>التذاكر المرفقة تلقائياً بالتسليم</span>
                </h3>
                {liveSnapshot.criticalTickets.length > 0 ? (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                    {liveSnapshot.criticalTickets.map((t) => (
                      <div
                        key={t.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#041E30] border border-slate-200/80 dark:border-slate-700/70 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            #{t.id} — {t.client}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {t.owner || 'غير معيّن'} • {t.priority}
                          </div>
                        </div>
                        {t.breached && (
                          <span className="shrink-0 px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 text-[10px] font-black">
                            تجاوز SLA
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold py-2">
                    لا توجد تذاكر حرجة أو متجاوزة للـ SLA حالياً.
                  </p>
                )}
              </div>

              {/* Compact Shift Legend */}
              <div className="rounded-3xl bg-white dark:bg-[#072B44]/95 border border-slate-200/80 dark:border-[#38BDF8]/25 shadow-sm p-5 space-y-2.5">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#00A8C6]" />
                  <span>مواعيد الفترات المعتمدة</span>
                </h3>
                <div className="space-y-1.5 text-xs">
                  {SHIFT_DEFINITIONS.filter((s) => !s.isOff).map((def) => (
                    <div
                      key={def.code}
                      className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-700/50 last:border-0"
                    >
                      <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        {def.code === 'Over' ? (
                          <Moon className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-300" />
                        ) : (
                          <Sun className="w-3.5 h-3.5 text-amber-500" />
                        )}
                        {def.code}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-cyan-200" dir="ltr">
                        {def.timeRange}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Archive History */}
          <div className="rounded-3xl bg-white dark:bg-[#072B44]/95 border border-slate-200/80 dark:border-[#38BDF8]/25 shadow-sm p-5 md:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white">
                أرشيف سجلات تسليم المهام
              </h2>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                {handoverLogs.length} سجل
              </span>
            </div>

            {handoverLogs.length === 0 ? (
              <div className="text-center py-10 text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl">
                لا توجد سجلات تسليم محفوظة بعد. ابدأ بتسجيل أول تسليم مهام من النموذج بالأعلى.
              </div>
            ) : (
              <div className="space-y-3">
                {handoverLogs.map((log) => {
                  const dt = new Date(log.createdAt);
                  const dateLabel = Number.isNaN(dt.getTime())
                    ? log.createdAt
                    : dt.toLocaleString('ar-EG', {
                        weekday: 'short',
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                  const messageText = log.formattedMessage || formatHandoverWhatsAppMessage(log);
                  return (
                    <div
                      key={log.id}
                      className="rounded-2xl bg-slate-50/90 dark:bg-[#042034] border border-slate-200/90 dark:border-[#38BDF8]/20 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-lg bg-[#0077B6] text-white text-xs font-bold">
                              {getShiftDisplayNameAr(log.shiftType)}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-lg text-xs font-bold ${
                                log.status === 'acknowledged'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {log.status === 'acknowledged'
                                ? `تم الاستلام (${log.acknowledgedBy || ''})`
                                : 'بانتظار تأكيد الاستلام'}
                            </span>
                            {log.whatsappSent && (
                              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-500/30 text-[11px] font-bold flex items-center gap-1">
                                <MessageCircle className="w-3 h-3" />
                                أُرسل واتساب
                                {(log.whatsappGroupsCount || log.whatsappPhonesCount) ? (
                                  <span className="opacity-85">
                                    ({[
                                      log.whatsappGroupsCount ? `${log.whatsappGroupsCount} جروب` : '',
                                      log.whatsappPhonesCount ? `${log.whatsappPhonesCount} رقم` : '',
                                    ].filter(Boolean).join(' + ')})
                                  </span>
                                ) : null}
                              </span>
                            )}
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                            <span>من: {log.fromName}</span>
                            <span className="text-slate-400">←</span>
                            <span>إلى: {log.toName}</span>
                            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                              • {dateLabel}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {log.status !== 'acknowledged' && (
                            <button
                              type="button"
                              onClick={() => handleAcknowledge(log.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>تأكيد الاستلام</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppForLog(log.id)}
                            disabled={sendingLogId === log.id}
                            className="px-3 py-1.5 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 text-emerald-800 dark:text-emerald-300 border border-emerald-400/40 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            {sendingLogId === log.id ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>{log.whatsappSent ? 'إعادة إرسال واتساب' : 'إرسال واتساب'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopyMessage(messageText, log.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            title="نسخ نص الرسالة"
                          >
                            {copiedId === log.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {(currentUser.role === 'Admin' ||
                            currentUser.role === 'Supervisor' ||
                            log.createdBy === currentUser.username) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLog(log.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              title="حذف السجل"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Mini snapshot summary */}
                      <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#073A5B] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 tabular-nums">
                          مفتوحة: {log.snapshot?.open ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#073A5B] border border-slate-200 dark:border-slate-700 text-rose-700 dark:text-rose-300 tabular-nums">
                          متجاوزة SLA: {log.snapshot?.breachedSla ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#073A5B] border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-300 tabular-nums">
                          أُغلقت اليوم: {log.snapshot?.closedToday ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#073A5B] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 tabular-nums">
                          أزمات: {log.snapshot?.activeCrisis ?? 0}
                        </span>
                      </div>

                      {(log.notes || log.actionItems) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          {log.notes && (
                            <div className="p-2.5 rounded-xl bg-white dark:bg-[#072B44] border border-slate-200/70 dark:border-slate-700/60">
                              <div className="font-black text-slate-600 dark:text-cyan-300 mb-1">
                                ملاحظات التسليم
                              </div>
                              <div className="whitespace-pre-wrap text-slate-800 dark:text-slate-200 leading-relaxed">
                                {log.notes}
                              </div>
                            </div>
                          )}
                          {log.actionItems && (
                            <div className="p-2.5 rounded-xl bg-white dark:bg-[#072B44] border border-slate-200/70 dark:border-slate-700/60">
                              <div className="font-black text-emerald-700 dark:text-emerald-300 mb-1">
                                مطلوب متابعته
                              </div>
                              <div className="whitespace-pre-wrap text-slate-800 dark:text-slate-200 leading-relaxed">
                                {log.actionItems}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {log.whatsappError && !log.whatsappSent && (
                        <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 rounded-lg px-3 py-1.5">
                          تنبيه واتساب: {log.whatsappError}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EDITABLE WEEKLY SHIFT ROSTER */}
      {activeTab === 'roster' && (
        <div className="space-y-5">
          {/* Roster Toolbar */}
          <div className="rounded-3xl bg-white dark:bg-[#072B44]/95 border border-sky-200/80 dark:border-[#38BDF8]/30 shadow-sm p-4 md:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                <Users className="w-4 h-4 text-[#00A8C6]" />
                <span>الأسبوع المعروض:</span>
              </div>

              <select
                value={activeWeek.id}
                onChange={(e) => handleSelectWeek(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#041E30] border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white"
              >
                {allWeeks.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>

              {isEditingRoster && (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    بداية الأسبوع (الأحد):
                  </label>
                  <input
                    type="date"
                    value={activeWeek.startDate}
                    onChange={(e) => handleChangeStartDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#041E30] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                    dir="ltr"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isEditingRoster ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteWeekOpen(true)}
                    disabled={deletingRoster}
                    className="px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Delete Schedule' : 'حذف الجدول'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateNextWeek}
                    className="px-3.5 py-2 rounded-xl border border-sky-300 dark:border-cyan-500/40 text-sky-800 dark:text-cyan-200 hover:bg-sky-50 dark:hover:bg-[#0E5A88] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Add Next Week' : 'إضافة الأسبوع التالي'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={enterEditRoster}
                    className="px-4 py-2 rounded-xl bg-[#0077B6] hover:bg-[#006399] text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Edit Schedule' : 'تعديل الجدول'}</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowAddMember((v) => !v)}
                    className="px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>إضافة موظف</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetActiveWeekToDefault}
                    className="px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/50 text-xs font-bold cursor-pointer"
                  >
                    استعادة الافتراضي
                  </button>
                  <button
                    type="button"
                    onClick={cancelEditRoster}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveRoster}
                    disabled={savingRoster}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {savingRoster ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>حفظ الجدول الأسبوعي</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Add Member Drawer */}
          {isEditingRoster && showAddMember && (
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 p-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  اسم الموظف
                </label>
                <input
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="مثال: Kareem"
                  className="px-3 py-2 rounded-lg bg-white dark:bg-[#041E30] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  المجموعة
                </label>
                <select
                  value={newMemberGroup}
                  onChange={(e) => setNewMemberGroup(e.target.value as ShiftTeamGroup)}
                  className="px-3 py-2 rounded-lg bg-white dark:bg-[#041E30] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white"
                >
                  <option value="green">المجموعة الخضراء</option>
                  <option value="sky">المجموعة السماوية</option>
                  <option value="blue">المجموعة الزرقاء</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  رقم واتساب (اختياري)
                </label>
                <input
                  value={newMemberPhone}
                  onChange={(e) => setNewMemberPhone(e.target.value)}
                  placeholder="2010..."
                  dir="ltr"
                  className="px-3 py-2 rounded-lg bg-white dark:bg-[#041E30] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={handleAddMember}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
              >
                إضافة للجدول
              </button>
            </div>
          )}

          {/* Color-coded Weekly Roster Table matching user's exact spreadsheet */}
          <div className="rounded-3xl bg-white dark:bg-[#072B44]/95 border border-slate-300 dark:border-[#38BDF8]/30 shadow-sm overflow-hidden">
            <div className="overflow-x-auto" dir="ltr">
              <table className="w-full min-w-[780px] border-collapse text-center text-sm">
                <thead>
                  <tr className="bg-[#C9DAF8] dark:bg-[#0D446E] text-slate-950 dark:text-white">
                    <th className="border border-slate-500/60 dark:border-slate-500/50 px-4 py-2.5 font-black text-sm w-[150px]">
                      Name
                    </th>
                    {activeWeek.dayHeaders.map((header, dIdx) => (
                      <th
                        key={`hdr-${dIdx}`}
                        className={`border border-slate-500/60 dark:border-slate-500/50 px-2 py-2.5 font-black text-sm ${
                          !isEditingRoster && dIdx === new Date().getDay()
                            ? 'ring-2 ring-inset ring-cyan-500'
                            : ''
                        }`}
                      >
                        {isEditingRoster ? (
                          <input
                            value={header}
                            onChange={(e) => {
                              const val = e.target.value;
                              mutateActiveDraftWeek((w) => {
                                const dayHeaders = [...w.dayHeaders];
                                dayHeaders[dIdx] = val;
                                return { ...w, dayHeaders, label: buildWeekLabel(dayHeaders) };
                              });
                            }}
                            className="w-full text-center bg-white/80 dark:bg-[#041E30] text-slate-900 dark:text-white font-black text-xs rounded px-1 py-0.5 border border-slate-400/60"
                          />
                        ) : (
                          header
                        )}
                      </th>
                    ))}
                    {isEditingRoster && (
                      <th className="border border-slate-500/60 dark:border-slate-500/50 px-2 py-2.5 font-black text-xs w-[90px]">
                        Action
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {activeWeek.members.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isEditingRoster ? 9 : 8}
                        className="border border-slate-500/40 px-4 py-8 text-center text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-300 bg-slate-50 dark:bg-[#041E30]"
                        dir="auto"
                      >
                        {isEn
                          ? 'No members in this schedule yet. Click "Edit Schedule" then "Add Member".'
                          : 'لا يوجد موظفون في هذا الجدول حالياً — اضغط «تعديل الجدول» ثم «إضافة موظف» أو «استعادة الافتراضي».'}
                      </td>
                    </tr>
                  ) : (
                    activeWeek.members.map((member) => {
                    const groupStyle = TEAM_GROUP_STYLES[member.group] || TEAM_GROUP_STYLES.sky;
                    return (
                      <tr key={member.id}>
                        <td
                          className={`border border-slate-500/60 dark:border-slate-500/50 px-3 py-2 font-bold ${groupStyle.cellBg} ${groupStyle.cellText}`}
                        >
                          {isEditingRoster ? (
                            <div className="space-y-1">
                              <input
                                value={member.name}
                                onChange={(e) =>
                                  handleUpdateMemberMeta(member.id, { name: e.target.value })
                                }
                                className="w-full text-center bg-white/85 dark:bg-[#041E30] text-slate-900 dark:text-white font-bold text-xs rounded px-1.5 py-0.5 border border-slate-400/60"
                              />
                              <select
                                value={member.group}
                                onChange={(e) =>
                                  handleUpdateMemberMeta(member.id, {
                                    group: e.target.value as ShiftTeamGroup,
                                  })
                                }
                                className="w-full text-center bg-white/85 dark:bg-[#041E30] text-slate-900 dark:text-white text-[10px] font-bold rounded px-1 py-0.5"
                              >
                                <option value="green">Green</option>
                                <option value="sky">Light Blue</option>
                                <option value="blue">Blue</option>
                              </select>
                            </div>
                          ) : (
                            member.name
                          )}
                        </td>

                        {member.shifts.slice(0, 7).map((shiftVal, dIdx) => (
                          <td
                            key={`${member.id}-d-${dIdx}`}
                            title={getShiftTimeLabel(shiftVal)}
                            className={`border border-slate-500/60 dark:border-slate-500/50 px-1.5 py-2 transition-colors ${getShiftCellVisual(
                              shiftVal
                            )}`}
                          >
                            {isEditingRoster ? (
                              <select
                                value={shiftVal}
                                onChange={(e) =>
                                  handleChangeCellShift(member.id, dIdx, e.target.value)
                                }
                                className={`w-full text-center text-xs font-bold rounded px-1 py-1 bg-transparent focus:outline-none focus:ring-2 focus:ring-cyan-500 cursor-pointer ${
                                  isOffShift(shiftVal)
                                    ? 'text-slate-950 dark:text-white'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {SHIFT_DEFINITIONS.map((def) => (
                                  <option
                                    key={def.code}
                                    value={def.code}
                                    className="text-slate-900 bg-white dark:bg-slate-900 dark:text-white"
                                  >
                                    {def.code}
                                  </option>
                                ))}
                                {!SHIFT_DEFINITIONS.some((d) => d.code === shiftVal) && (
                                  <option
                                    value={shiftVal}
                                    className="text-slate-900 bg-white dark:bg-slate-900 dark:text-white"
                                  >
                                    {shiftVal}
                                  </option>
                                )}
                              </select>
                            ) : (
                              <span>{shiftVal}</span>
                            )}
                          </td>
                        ))}

                        {isEditingRoster && (
                          <td className="border border-slate-500/60 dark:border-slate-500/50 px-2 py-2 bg-slate-50 dark:bg-[#041E30]">
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(member.id)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer"
                              title="حذف الموظف"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer legend */}
            <div className="p-4 bg-slate-50 dark:bg-[#041E30] border-t border-slate-200 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                {SHIFT_DEFINITIONS.map((def) => (
                  <div
                    key={def.code}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#072B44] border border-slate-200 dark:border-slate-700"
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-sm ${
                        def.isOff
                          ? 'bg-[#E69138]'
                          : def.code === 'Over'
                          ? 'bg-indigo-500'
                          : 'bg-[#00A8C6]'
                      }`}
                    />
                    <span className="font-black text-slate-900 dark:text-white">{def.code}:</span>
                    <span className="text-slate-600 dark:text-slate-300 font-semibold" dir="ltr">
                      {def.timeRange}
                    </span>
                  </div>
                ))}
              </div>
              {activeWeek.updatedAt && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  آخر تحديث: {new Date(activeWeek.updatedAt).toLocaleString('ar-EG')}
                  {activeWeek.updatedBy ? ` (${activeWeek.updatedBy})` : ''}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmActionModal
        isOpen={confirmDeleteWeekOpen}
        title={isEn ? 'Delete Weekly Schedule' : 'حذف الجدول الأسبوعي'}
        message={
          allWeeks.length > 1
            ? isEn
              ? `Are you sure you want to delete the schedule "${activeWeek.label}"? It will be permanently removed for the entire team.`
              : `هل أنت متأكد من حذف جدول الأسبوع «${activeWeek.label}»؟ سيتم حذفه نهائياً لجميع أعضاء الفريق.`
            : isEn
            ? `This is the only schedule week ("${activeWeek.label}"). Confirming will clear all rows from this table so you can start fresh.`
            : `هذا هو الجدول الوحيد المعروض حالياً («${activeWeek.label}»). عند التأكيد سيتم إفراغ جميع الصفوف من الجدول لتتمكن من إعداده من جديد.`
        }
        confirmLabel={isEn ? 'Delete Schedule' : 'حذف الجدول'}
        cancelLabel={isEn ? 'Cancel' : 'إلغاء'}
        onConfirm={handleDeleteActiveWeek}
        onCancel={() => setConfirmDeleteWeekOpen(false)}
      />
    </div>
  );
};
