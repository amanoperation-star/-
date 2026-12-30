import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Radio,
  Video,
  Calendar,
  Mail,
  MessageCircle,
  CheckCircle2,
  XCircle,
  Loader2,
  Clock,
  Copy,
  Send,
  ShieldAlert,
  Trash2,
  CheckSquare,
  Square,
  Plus,
  ExternalLink,
  AlertTriangle,
  FileText,
  BellRing,
  Sparkles,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { CrisisIncident, Issue } from '../types';
import { authFetch, isRateLimitPaused } from '../utils/authSession';
import { showToast } from '../utils/toast';
import {
  createGoogleMeetSpace,
  createCalendarEvent,
  sendGmailMessage,
  isSafeMeetUrl,
  isSafeCalendarUrl,
  GoogleMeetUnauthorizedError,
} from '../utils/googleMeet';
import { ConfirmActionModal } from './ConfirmActionModal';

export interface WarRoomPreset {
  sourceType: 'crisis' | 'ticket' | 'manual';
  sourceId?: string;
  title: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
  systemAffected?: string;
  impact?: string;
  owner?: string;
  attendees?: string[];
}

interface WarRoomChecklistItem {
  id: string;
  label: string;
  done: boolean;
  doneAt?: string;
}

interface WarRoomTimelineEvent {
  id: string;
  at: string;
  author: string;
  text: string;
  kind: 'system' | 'update' | 'alert' | 'resolved';
}

export interface WarRoomRecord {
  id: string;
  title: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
  status: 'active' | 'resolved';
  sourceType: 'crisis' | 'ticket' | 'manual';
  sourceId?: string;
  systemAffected?: string;
  impact?: string;
  owner?: string;
  attendees: string[];
  meetUrl?: string;
  calendarUrl?: string;
  meetCode?: string;
  sentChannels: string[];
  checklist: WarRoomChecklistItem[];
  timeline: WarRoomTimelineEvent[];
  startedAt: string;
  resolvedAt?: string;
  createdBy?: string;
  updatedAt?: string;
}

interface ServerChannelsStatus {
  whatsappConfigured: boolean;
  whatsappReadyCount: number;
  whatsappRecipients: Array<{ id: string; label: string; phone: string; configured: boolean }>;
  telegramConfigured: boolean;
  ntfyConfigured: boolean;
  smtpConfigured: boolean;
}

interface LaunchStepState {
  id: 'meet' | 'calendar' | 'gmail' | 'broadcast' | 'save';
  label: string;
  status: 'pending' | 'running' | 'done' | 'skipped' | 'error';
  detail?: string;
}

interface WarRoomPanelProps {
  accessToken?: string | null;
  onRequestGoogleSignIn?: () => void;
  onUnauthorized?: () => void;
  onOpenNotes?: () => void;
  crisisIncidents?: CrisisIncident[];
  issues?: Issue[];
  initialPreset?: WarRoomPreset | null;
  onPresetConsumed?: () => void;
  compactModal?: boolean;
}

const DEFAULT_CHECKLIST: WarRoomChecklistItem[] = [
  { id: 'chk-1', label: 'تأكيد نطاق العطل والأثر على العملاء', done: false },
  { id: 'chk-2', label: 'تجميع الفريق المسؤول داخل غرفة Google Meet', done: false },
  { id: 'chk-3', label: 'تحديد السبب الجذري المبدئي (RCA)', done: false },
  { id: 'chk-4', label: 'تطبيق الحل المؤقت أو الاسترجاع (Rollback / Fix)', done: false },
  { id: 'chk-5', label: 'التحقق من استقرار الخدمة وإشعار الإدارة', done: false },
];

const formatElapsed = (startIso: string, endIso?: string): string => {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return '00:00';
  const totalSec = Math.max(0, Math.floor((end - start) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

const severityBadgeClass = (sev: string) => {
  if (sev === 'SEV-1') {
    return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-500/40';
  }
  if (sev === 'SEV-2') {
    return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-500/40';
  }
  return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-500/40';
};

export const WarRoomPanel: React.FC<WarRoomPanelProps> = ({
  accessToken,
  onRequestGoogleSignIn,
  onUnauthorized,
  onOpenNotes,
  crisisIncidents = [],
  issues = [],
  initialPreset,
  onPresetConsumed,
  compactModal = false,
}) => {
  const [rooms, setRooms] = useState<WarRoomRecord[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [channels, setChannels] = useState<ServerChannelsStatus>({
    whatsappConfigured: false,
    whatsappReadyCount: 0,
    whatsappRecipients: [],
    telegramConfigured: false,
    ntfyConfigured: false,
    smtpConfigured: false,
  });

  // Live clock tick for active War-Room timers
  const [, setTick] = useState(0);
  useEffect(() => {
    const hasActive = rooms.some((r) => r.status === 'active');
    if (!hasActive) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [rooms]);

  // Composer fields
  const [sourceType, setSourceType] = useState<'crisis' | 'ticket' | 'manual'>('manual');
  const [sourceId, setSourceId] = useState('');
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState<'SEV-1' | 'SEV-2' | 'SEV-3'>('SEV-1');
  const [systemAffected, setSystemAffected] = useState('');
  const [impact, setImpact] = useState('');
  const [owner, setOwner] = useState('');
  const [attendeesInput, setAttendeesInput] = useState('ashraf.elsaqa520@gmail.com');

  // Automation toggles
  const [autoMeet, setAutoMeet] = useState(true);
  const [autoCalendar, setAutoCalendar] = useState(true);
  const [autoGmail, setAutoGmail] = useState(false);
  const [autoBroadcast, setAutoBroadcast] = useState(true);

  // Launch execution state
  const [isLaunching, setIsLaunching] = useState(false);
  const [launchSteps, setLaunchSteps] = useState<LaunchStepState[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Per-room update inputs & modals
  const [updateDrafts, setUpdateDrafts] = useState<Record<string, string>>({});
  const [broadcastUpdateFlags, setBroadcastUpdateFlags] = useState<Record<string, boolean>>({});
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [pendingResolveRoom, setPendingResolveRoom] = useState<WarRoomRecord | null>(null);
  const [pendingDeleteRoomId, setPendingDeleteRoomId] = useState<string | null>(null);
  const [showResolvedArchive, setShowResolvedArchive] = useState(false);

  const loadData = useCallback(async () => {
    if (isRateLimitPaused()) {
      setLoadingRooms(false);
      return;
    }
    try {
      const [roomsRes, chRes] = await Promise.all([
        authFetch('/api/war-rooms'),
        authFetch('/api/war-rooms/channels'),
      ]);
      if (roomsRes.ok) {
        const d = await roomsRes.json().catch(() => null);
        if (Array.isArray(d?.warRooms)) setRooms(d.warRooms);
      }
      if (chRes.ok) {
        const c = await chRes.json().catch(() => null);
        if (c?.channels) setChannels(c.channels);
      }
    } catch {
      // Quietly handle network glitch
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Apply external preset (e.g. from Crisis card or Critical ticket)
  useEffect(() => {
    if (!initialPreset) return;
    setSourceType(initialPreset.sourceType);
    setSourceId(initialPreset.sourceId || '');
    setTitle(initialPreset.title);
    setSeverity(initialPreset.severity);
    setSystemAffected(initialPreset.systemAffected || '');
    setImpact(initialPreset.impact || '');
    setOwner(initialPreset.owner || '');
    if (Array.isArray(initialPreset.attendees) && initialPreset.attendees.length > 0) {
      setAttendeesInput(initialPreset.attendees.join(', '));
    }
    onPresetConsumed?.();
  }, [initialPreset, onPresetConsumed]);

  const openCrisisList = useMemo(
    () =>
      crisisIncidents.filter((c) => {
        const st = String(c.status || '').toLowerCase();
        return st !== 'closed' && st !== 'resolved';
      }),
    [crisisIncidents]
  );

  const urgentTicketsList = useMemo(
    () =>
      issues
        .filter(
          (i) =>
            i.status !== 'Resolved' &&
            i.status !== 'Closed' &&
            (i.priority === 'Critical' || i.priority === 'High')
        )
        .slice(0, 20),
    [issues]
  );

  const handleSelectCrisisPreset = (crisisId: string) => {
    const found = openCrisisList.find((c) => c.id === crisisId);
    if (!found) return;
    setSourceType('crisis');
    setSourceId(found.id);
    const s = String(found.sender || '').toLowerCase();
    setSeverity(s.includes('2') ? 'SEV-2' : s.includes('3') ? 'SEV-3' : 'SEV-1');
    setSystemAffected(found.systemAffected || '');
    setImpact(found.impact || found.description || '');
    setOwner(found.owner || '');
    setTitle(`غرفة عمليات: ${found.systemAffected || found.id}`);
  };

  const handleSelectTicketPreset = (ticketId: string) => {
    const found = urgentTicketsList.find((t) => t.id === ticketId);
    if (!found) return;
    setSourceType('ticket');
    setSourceId(found.id);
    setSeverity(found.priority === 'Critical' ? 'SEV-1' : 'SEV-2');
    setSystemAffected(found.tag || found.type || found.client || '');
    setImpact((found.desc || '').slice(0, 300));
    setOwner(found.owner || '');
    setTitle(`غرفة عمليات [${found.id}]: ${found.client || found.tag || 'حادث حرج'}`);
    if (found.clientEmail && found.clientEmail.includes('@')) {
      setAttendeesInput((prev) =>
        prev.includes(found.clientEmail!) ? prev : `${prev ? `${prev}, ` : ''}${found.clientEmail}`
      );
    }
  };

  const parseEmails = (raw: string): string[] =>
    raw
      .split(/[,\s;]+/)
      .map((s) => s.trim())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));

  const updateStep = (
    id: LaunchStepState['id'],
    status: LaunchStepState['status'],
    detail?: string
  ) => {
    setLaunchSteps((prev) =>
      prev.map((step) => (step.id === id ? { ...step, status, detail } : step))
    );
  };

  const persistWarRoom = async (room: WarRoomRecord): Promise<WarRoomRecord | null> => {
    const res = await authFetch('/api/war-rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ warRoom: room }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.warRoom) {
      throw new Error(data?.error || 'تعذر حفظ غرفة العمليات على الخادم.');
    }
    if (Array.isArray(data.warRooms)) setRooms(data.warRooms);
    return data.warRoom as WarRoomRecord;
  };

  const handleLaunchWarRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast('يرجى إدخال عنوان غرفة العمليات أولاً.', 'warning');
      return;
    }

    const emailList = parseEmails(attendeesInput);
    const hasGoogle = Boolean(accessToken);

    const initialSteps: LaunchStepState[] = [
      { id: 'meet', label: 'إنشاء غرفة Google Meet فورية', status: autoMeet ? 'pending' : 'skipped' },
      { id: 'calendar', label: 'حجز الحدث في Google Calendar', status: autoCalendar ? 'pending' : 'skipped' },
      { id: 'gmail', label: 'إرسال استدعاء عبر Gmail', status: autoGmail ? 'pending' : 'skipped' },
      { id: 'broadcast', label: 'بث التنبيه (WhatsApp / Mobile / SMTP)', status: autoBroadcast ? 'pending' : 'skipped' },
      { id: 'save', label: 'حفظ الغرفة وبدء عداد الزمن الحقيقي', status: 'pending' },
    ];
    setLaunchSteps(initialSteps);
    setIsLaunching(true);

    let meetUrl = '';
    let meetCode = '';
    let calendarUrl = '';
    const sentChannels: string[] = [];
    const timeline: WarRoomTimelineEvent[] = [];
    const nowIso = new Date().toISOString();

    try {
      // 1. Google Meet Space
      if (autoMeet) {
        if (!hasGoogle) {
          updateStep('meet', 'skipped', 'سجّل الدخول بـ Google لإنشاء رابط Meet تلقائياً');
        } else {
          updateStep('meet', 'running', 'جارٍ إنشاء الغرفة...');
          try {
            const space = await createGoogleMeetSpace(accessToken!, { accessType: 'OPEN' });
            meetUrl = space.meetingUri || '';
            meetCode = space.meetingCode || '';
            updateStep('meet', 'done', meetCode || 'تم إنشاء الرابط');
            sentChannels.push('Google Meet');
            timeline.push({
              id: `ev-meet-${Date.now()}`,
              at: new Date().toISOString(),
              author: 'النظام',
              text: `تم إنشاء غرفة Google Meet فورية (${meetCode || meetUrl}).`,
              kind: 'system',
            });
          } catch (err: any) {
            if (err instanceof GoogleMeetUnauthorizedError) onUnauthorized?.();
            updateStep('meet', 'error', err?.message || 'فشل إنشاء غرفة Meet');
          }
        }
      }

      // 2. Google Calendar Event
      if (autoCalendar) {
        if (!hasGoogle) {
          updateStep('calendar', 'skipped', 'يحتاج ربط حساب Google');
        } else {
          updateStep('calendar', 'running', 'جارٍ حجز الموعد...');
          try {
            const start = new Date();
            const end = new Date(start.getTime() + 60 * 60 * 1000);
            const ev = await createCalendarEvent(accessToken!, {
              summary: `[${severity}] ${cleanTitle}`,
              description: [
                systemAffected ? `النظام المتأثر: ${systemAffected}` : '',
                impact ? `الأثر: ${impact}` : '',
                owner ? `المسؤول: ${owner}` : '',
                meetUrl ? `رابط Google Meet: ${meetUrl}` : '',
              ]
                .filter(Boolean)
                .join('\n'),
              startDateTime: start.toISOString(),
              endDateTime: end.toISOString(),
              attendees: emailList,
              addGoogleMeet: !meetUrl,
            });
            calendarUrl = ev.htmlLink || '';
            if (!meetUrl && ev.hangoutLink) meetUrl = ev.hangoutLink;
            updateStep('calendar', 'done', 'تم الحجز في التقويم');
            sentChannels.push('Google Calendar');
          } catch (err: any) {
            if (err instanceof GoogleMeetUnauthorizedError) onUnauthorized?.();
            updateStep('calendar', 'error', err?.message || 'فشل حجز الحدث');
          }
        }
      }

      // 3. Gmail Alert
      if (autoGmail) {
        if (!hasGoogle || emailList.length === 0) {
          updateStep('gmail', 'skipped', !hasGoogle ? 'يحتاج ربط Google' : 'لا يوجد بريد مستلم');
        } else {
          updateStep('gmail', 'running', `جارٍ الإرسال إلى ${emailList.length}...`);
          try {
            const body = [
              `تنبيه غرفة عمليات طارئة [${severity}]`,
              `العنوان: ${cleanTitle}`,
              systemAffected ? `النظام المتأثر: ${systemAffected}` : '',
              impact ? `الأثر: ${impact}` : '',
              owner ? `المسؤول: ${owner}` : '',
              meetUrl ? `رابط الدخول الفوري (Google Meet): ${meetUrl}` : '',
              `الوقت: ${new Date().toLocaleString('ar-EG')}`,
            ]
              .filter(Boolean)
              .join('\n');
            await sendGmailMessage(accessToken!, {
              to: emailList.join(', '),
              subject: `[${severity}] استدعاء غرفة عمليات: ${cleanTitle}`,
              body,
            });
            updateStep('gmail', 'done', `أُرسل إلى ${emailList.length} بريد`);
            sentChannels.push(`Gmail (${emailList.length})`);
          } catch (err: any) {
            if (err instanceof GoogleMeetUnauthorizedError) onUnauthorized?.();
            updateStep('gmail', 'error', err?.message || 'فشل إرسال Gmail');
          }
        }
      }

      // 4. Server Multi-Channel Broadcast (WhatsApp + Telegram + ntfy + SMTP)
      if (autoBroadcast) {
        updateStep('broadcast', 'running', 'جارٍ البث عبر القنوات المفعّلة...');
        try {
          const bRes = await authFetch('/api/war-rooms/broadcast', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: cleanTitle,
              severity,
              systemAffected,
              impact,
              meetUrl,
              channels: { whatsapp: true, telegram: true, ntfy: true, smtp: emailList.length > 0 },
              emailRecipients: emailList,
            }),
          });
          const bData = await bRes.json().catch(() => null);
          if (bData?.status === 'ok') {
            const chList: string[] = Array.isArray(bData.sentChannels) ? bData.sentChannels : [];
            sentChannels.push(...chList);
            updateStep('broadcast', 'done', chList.join(' + '));
            timeline.push({
              id: `ev-bc-${Date.now()}`,
              at: new Date().toISOString(),
              author: 'النظام',
              text: `تم بث استدعاء الطوارئ عبر: ${chList.join(' + ')}.`,
              kind: 'alert',
            });
          } else if (bData?.status === 'no_channels') {
            updateStep('broadcast', 'skipped', 'لا توجد قنوات بث تلقائية مفعّلة بعد');
          } else {
            updateStep('broadcast', 'error', bData?.message || 'تعذر البث');
          }
        } catch {
          updateStep('broadcast', 'error', 'تعذر الاتصال بخادم البث');
        }
      }

      // 5. Persist War-Room Record
      updateStep('save', 'running', 'جارٍ الحفظ...');
      const newRoom: WarRoomRecord = {
        id: `war-${Date.now()}`,
        title: cleanTitle,
        severity,
        status: 'active',
        sourceType,
        sourceId,
        systemAffected: systemAffected.trim(),
        impact: impact.trim(),
        owner: owner.trim(),
        attendees: emailList,
        meetUrl,
        calendarUrl,
        meetCode,
        sentChannels,
        checklist: DEFAULT_CHECKLIST.map((item) => ({ ...item, done: false })),
        timeline: [
          {
            id: `ev-start-${Date.now()}`,
            at: nowIso,
            author: 'النظام',
            text: `تم فتح غرفة العمليات (${severity})${systemAffected ? ` — ${systemAffected}` : ''}.`,
            kind: 'system',
          },
          ...timeline,
        ],
        startedAt: nowIso,
      };
      await persistWarRoom(newRoom);
      updateStep('save', 'done', 'تم التفعيل وبدء العداد');
      showToast('تم إطلاق غرفة العمليات بنجاح!', 'success');

      // Reset title/impact for next room
      setTitle('');
      setImpact('');
      setSourceId('');
      setSourceType('manual');
    } catch (err: any) {
      updateStep('save', 'error', err?.message || 'تعذر حفظ الغرفة');
      showToast(err?.message || 'تعذر إطلاق غرفة العمليات.', 'error');
    } finally {
      setIsLaunching(false);
    }
  };

  const handleToggleChecklist = async (room: WarRoomRecord, itemId: string) => {
    setBusyRoomId(room.id);
    try {
      const nextChecklist = room.checklist.map((item) =>
        item.id === itemId
          ? {
              ...item,
              done: !item.done,
              doneAt: !item.done ? new Date().toISOString() : undefined,
            }
          : item
      );
      await persistWarRoom({ ...room, checklist: nextChecklist });
    } catch (err: any) {
      showToast(err?.message || 'تعذر تحديث قائمة التحقق.', 'error');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleAddTimelineUpdate = async (room: WarRoomRecord) => {
    const text = (updateDrafts[room.id] || '').trim();
    if (!text) return;
    setBusyRoomId(room.id);
    try {
      const wantBroadcast = Boolean(broadcastUpdateFlags[room.id]);
      const nextTimeline: WarRoomTimelineEvent[] = [
        {
          id: `ev-${Date.now()}`,
          at: new Date().toISOString(),
          author: 'فريق العمليات',
          text,
          kind: wantBroadcast ? 'alert' : 'update',
        },
        ...room.timeline,
      ];
      await persistWarRoom({ ...room, timeline: nextTimeline });
      setUpdateDrafts((prev) => ({ ...prev, [room.id]: '' }));
      if (wantBroadcast) {
        const bRes = await authFetch('/api/war-rooms/broadcast', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `تحديث: ${room.title}`,
            severity: room.severity,
            systemAffected: room.systemAffected,
            message: text,
            meetUrl: room.meetUrl,
            channels: { whatsapp: true, telegram: true, ntfy: true, smtp: false },
          }),
        });
        const bData = await bRes.json().catch(() => null);
        if (bData?.status === 'ok') {
          showToast(`تم تسجيل التحديث وبثه عبر: ${bData.sentChannels.join(' + ')}`, 'success');
        } else {
          showToast('تم حفظ التحديث في السجل الزمني.', 'success');
        }
      } else {
        showToast('تمت إضافة التحديث للسجل الزمني.', 'success');
      }
    } catch (err: any) {
      showToast(err?.message || 'تعذر حفظ التحديث.', 'error');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleConfirmResolve = async () => {
    if (!pendingResolveRoom) return;
    const room = pendingResolveRoom;
    setPendingResolveRoom(null);
    setBusyRoomId(room.id);
    try {
      const resolvedAt = new Date().toISOString();
      const durationText = formatElapsed(room.startedAt, resolvedAt);
      const nextTimeline: WarRoomTimelineEvent[] = [
        {
          id: `ev-res-${Date.now()}`,
          at: resolvedAt,
          author: 'فريق العمليات',
          text: `تم حل العطل وإغلاق غرفة العمليات (المدة الإجمالية: ${durationText}).`,
          kind: 'resolved',
        },
        ...room.timeline,
      ];
      await persistWarRoom({ ...room, status: 'resolved', resolvedAt, timeline: nextTimeline });
      await authFetch('/api/war-rooms/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `عودة الخدمة: ${room.title}`,
          severity: room.severity,
          systemAffected: room.systemAffected,
          message: `تم حل الحادث وإغلاق غرفة العمليات بنجاح. المدة الإجمالية: ${durationText}.`,
          channels: { whatsapp: true, telegram: true, ntfy: true, smtp: false },
        }),
      }).catch(() => {});
      showToast(`تم إغلاق غرفة العمليات (المدة: ${durationText}).`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'تعذر إغلاق غرفة العمليات.', 'error');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteRoomId) return;
    const id = pendingDeleteRoomId;
    setPendingDeleteRoomId(null);
    try {
      const res = await authFetch(`/api/war-rooms/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || 'تعذر حذف السجل.', 'error');
        return;
      }
      if (Array.isArray(data?.warRooms)) setRooms(data.warRooms);
      showToast('تم حذف سجل غرفة العمليات.', 'success');
    } catch {
      showToast('تعذر الاتصال بالخادم.', 'error');
    }
  };

  const buildRoomWhatsAppText = (room: WarRoomRecord) =>
    [
      `*[${room.severity}] ${room.title}*`,
      room.status === 'resolved' ? 'الحالة: *تم الحل وإغلاق الغرفة*' : 'الحالة: *نشطة الآن*',
      room.systemAffected ? `• النظام المتأثر: ${room.systemAffected}` : '',
      room.impact ? `• الأثر: ${room.impact}` : '',
      room.owner ? `• المسؤول: ${room.owner}` : '',
      `• المدة: ${formatElapsed(room.startedAt, room.resolvedAt)}`,
      room.meetUrl ? `• رابط Google Meet: ${room.meetUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');

  const handleCopySummary = (room: WarRoomRecord) => {
    navigator.clipboard.writeText(buildRoomWhatsAppText(room));
    setCopiedId(room.id);
    showToast('تم نسخ ملخص غرفة العمليات.', 'success');
    setTimeout(() => setCopiedId(null), 2200);
  };

  const activeRooms = rooms.filter((r) => r.status === 'active');
  const resolvedRooms = rooms.filter((r) => r.status === 'resolved');
  const hasAnyServerChannel =
    channels.whatsappConfigured || channels.telegramConfigured || channels.ntfyConfigured || channels.smtpConfigured;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-l from-rose-50 via-white to-amber-50 dark:from-rose-950/45 dark:via-slate-900/90 dark:to-amber-950/35 border border-rose-200 dark:border-rose-500/35 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-rose-600/25">
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>غرفة عمليات الزمن الحقيقي التلقائية (Auto War-Room Composer)</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              بضغطة واحدة: افتح غرفة Google Meet، احجز التقويم، أرسل تنبيه Gmail، وبث الخبر لجميع أرقام واتساب والموبايل مع عداد زمني وقائمة تحقق حية.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!accessToken && onRequestGoogleSignIn && (
            <button
              type="button"
              onClick={onRequestGoogleSignIn}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-rose-500" />
              <span>ربط Google Meet / Calendar</span>
            </button>
          )}
          {onOpenNotes && (
            <button
              type="button"
              onClick={onOpenNotes}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>ملاحظات الاجتماع الذكية</span>
            </button>
          )}
        </div>
      </div>

      {/* Composer Form */}
      <form
        onSubmit={handleLaunchWarRoom}
        className="p-5 rounded-3xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <span>تجهيز وإطلاق غرفة عمليات جديدة</span>
          </h4>
          {/* Quick import from active crisis or urgent ticket */}
          <div className="flex flex-wrap items-center gap-2">
            {openCrisisList.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleSelectCrisisPreset(e.target.value);
                  e.target.value = '';
                }}
                className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-700/60 text-[11px] font-bold text-rose-800 dark:text-rose-200 focus:outline-none"
              >
                <option value="">استيراد من أزمة نشطة ({openCrisisList.length})</option>
                {openCrisisList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.systemAffected || c.id} — {c.status}
                  </option>
                ))}
              </select>
            )}
            {urgentTicketsList.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleSelectTicketPreset(e.target.value);
                  e.target.value = '';
                }}
                className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/60 text-[11px] font-bold text-amber-800 dark:text-amber-200 focus:outline-none"
              >
                <option value="">استيراد من تذكرة حرجة/عالية ({urgentTicketsList.length})</option>
                {urgentTicketsList.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.id}] {t.client} ({t.priority})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
              عنوان غرفة العمليات *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: توقف بوابة الدفع الإلكتروني - إنتاج"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
              مستوى الخطورة
            </label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as 'SEV-1' | 'SEV-2' | 'SEV-3')}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            >
              <option value="SEV-1">SEV-1 • حرج جداً (توقف كامل)</option>
              <option value="SEV-2">SEV-2 • عالٍ (تأثر جزئي)</option>
              <option value="SEV-3">SEV-3 • متوسط (متابعة سريعة)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
              النظام / الخدمة المتأثرة
            </label>
            <input
              type="text"
              value={systemAffected}
              onChange={(e) => setSystemAffected(e.target.value)}
              placeholder="مثال: Payment Gateway / Core API"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
              وصف الأثر الحالي
            </label>
            <input
              type="text"
              value={impact}
              onChange={(e) => setImpact(e.target.value)}
              placeholder="مثال: تأخر أو فشل المعاملات لبعض العملاء منذ الساعة..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
              قائد الغرفة (Owner)
            </label>
            <input
              type="text"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              placeholder="اسم المسؤول"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
              بريد المدعوين (مفصول بفاصلة)
            </label>
            <input
              type="text"
              dir="ltr"
              value={attendeesInput}
              onChange={(e) => setAttendeesInput(e.target.value)}
              placeholder="ops@company.com, lead@company.com"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>
        </div>

        {/* One-Click Automation Steps Selector */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          <label
            className={`p-3 rounded-2xl border cursor-pointer transition flex items-start gap-2 ${
              autoMeet
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700/70'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/70 opacity-75'
            }`}
          >
            <input
              type="checkbox"
              checked={autoMeet}
              onChange={(e) => setAutoMeet(e.target.checked)}
              className="mt-0.5 accent-emerald-600"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-black text-slate-900 dark:text-white flex items-center gap-1">
                <Video className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>غرفة Google Meet</span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                {accessToken ? 'جاهز ✓' : 'يحتاج ربط Google'}
              </span>
            </div>
          </label>

          <label
            className={`p-3 rounded-2xl border cursor-pointer transition flex items-start gap-2 ${
              autoCalendar
                ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-300 dark:border-sky-700/70'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/70 opacity-75'
            }`}
          >
            <input
              type="checkbox"
              checked={autoCalendar}
              onChange={(e) => setAutoCalendar(e.target.checked)}
              className="mt-0.5 accent-sky-600"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-black text-slate-900 dark:text-white flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span>حجز التقويم</span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                {accessToken ? 'جاهز ✓' : 'يحتاج ربط Google'}
              </span>
            </div>
          </label>

          <label
            className={`p-3 rounded-2xl border cursor-pointer transition flex items-start gap-2 ${
              autoGmail
                ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700/70'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/70 opacity-75'
            }`}
          >
            <input
              type="checkbox"
              checked={autoGmail}
              onChange={(e) => setAutoGmail(e.target.checked)}
              className="mt-0.5 accent-indigo-600"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-black text-slate-900 dark:text-white flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>استدعاء Gmail</span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                {accessToken ? 'جاهز للإرسال' : 'يحتاج ربط Google'}
              </span>
            </div>
          </label>

          <label
            className={`p-3 rounded-2xl border cursor-pointer transition flex items-start gap-2 ${
              autoBroadcast
                ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700/70'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/70 opacity-75'
            }`}
          >
            <input
              type="checkbox"
              checked={autoBroadcast}
              onChange={(e) => setAutoBroadcast(e.target.checked)}
              className="mt-0.5 accent-rose-600"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-black text-slate-900 dark:text-white flex items-center gap-1">
                <BellRing className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>بث الموبايل والواتساب</span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                {hasAnyServerChannel
                  ? [
                      channels.whatsappReadyCount > 0 ? `واتساب (${channels.whatsappReadyCount})` : '',
                      channels.ntfyConfigured ? 'ntfy' : '',
                      channels.telegramConfigured ? 'Telegram' : '',
                      channels.smtpConfigured ? 'SMTP' : '',
                    ]
                      .filter(Boolean)
                      .join(' • ')
                  : 'غير مفعّل بعد'}
              </span>
            </div>
          </label>
        </div>

        {/* Live Step Execution Log */}
        {launchSteps.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="text-[11px] font-black text-slate-700 dark:text-slate-300">
              حالة التنفيذ الفوري:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {launchSteps.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {s.status === 'running' && <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500 shrink-0" />}
                  {s.status === 'done' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                  {s.status === 'error' && <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                  {(s.status === 'pending' || s.status === 'skipped') && (
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 dark:text-slate-100 truncate">{s.label}</div>
                    {s.detail && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{s.detail}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            يُنشأ السجل الزمني وقائمة التحقق تلقائياً ويمكنك تحديثهما في الزمن الحقيقي حتى إغلاق الغرفة.
          </span>
          <button
            type="submit"
            disabled={isLaunching}
            className="px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-black flex items-center gap-2 shadow-md shadow-rose-600/25 cursor-pointer"
          >
            {isLaunching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
            <span>{isLaunching ? 'جارٍ إطلاق غرفة العمليات...' : 'إطلاق غرفة العمليات الآن'}</span>
          </button>
        </div>
      </form>

      {/* Active War-Rooms Board */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
            <span>غرف العمليات النشطة الآن ({activeRooms.length})</span>
          </h4>
        </div>

        {loadingRooms ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>جارٍ تحميل غرف العمليات...</span>
          </div>
        ) : activeRooms.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-1">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              لا توجد غرف عمليات نشطة حالياً — كل الأنظمة مستقرة.
            </p>
            <p className="text-[11px] text-slate-400">
              عند حدوث أي أزمة أو تذكرة حرجة يمكنك إطلاق غرفة عمليات كاملة من النموذج بالأعلى بضغطة واحدة.
            </p>
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${compactModal ? '' : 'xl:grid-cols-2'} gap-4`}>
            {activeRooms.map((room) => {
              const doneCount = room.checklist.filter((c) => c.done).length;
              const isBusy = busyRoomId === room.id;
              return (
                <div
                  key={room.id}
                  className="p-5 rounded-3xl bg-white dark:bg-slate-800/95 border border-rose-200 dark:border-rose-500/40 shadow-sm space-y-4"
                >
                  {/* Top Bar */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-black ${severityBadgeClass(room.severity)}`}>
                          {room.severity}
                        </span>
                        {room.systemAffected && (
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            {room.systemAffected}
                          </span>
                        )}
                      </div>
                      <h5 className="text-sm font-black text-slate-900 dark:text-white">{room.title}</h5>
                      {room.impact && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">{room.impact}</p>
                      )}
                    </div>

                    <div className="flex flex-col items-end shrink-0">
                      <div className="px-3 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 font-mono text-sm font-black text-rose-700 dark:text-rose-300 tabular-nums">
                        {formatElapsed(room.startedAt)}
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1">
                        {room.owner ? `القائد: ${room.owner}` : 'قيد المعالجة'}
                      </span>
                    </div>
                  </div>

                  {/* Quick Action Links */}
                  <div className="flex flex-wrap items-center gap-2">
                    {isSafeMeetUrl(room.meetUrl) && (
                      <a
                        href={room.meetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5"
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>دخول Google Meet</span>
                      </a>
                    )}
                    {isSafeCalendarUrl(room.calendarUrl) && (
                      <a
                        href={room.calendarUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-xs font-bold flex items-center gap-1"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>التقويم</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <a
                      href={`https://wa.me/${channels.whatsappRecipients[0]?.phone || ''}?text=${encodeURIComponent(
                        buildRoomWhatsAppText(room)
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>مشاركة واتساب</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopySummary(room)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === room.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === room.id ? 'نُسخ' : 'نسخ'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setPendingResolveRoom(room)}
                      className="mr-auto px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>تم الحل وإغلاق الغرفة</span>
                    </button>
                  </div>

                  {/* Interactive Runbook Checklist */}
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/70 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-black text-slate-700 dark:text-slate-300">
                      <span>قائمة خطوات الاستجابة ({doneCount}/{room.checklist.length})</span>
                      <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{
                            width: `${room.checklist.length ? Math.round((doneCount / room.checklist.length) * 100) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      {room.checklist.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleChecklist(room, item.id)}
                          className="w-full text-right flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-[11px] cursor-pointer transition"
                        >
                          {item.done ? (
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span
                            className={`flex-1 ${
                              item.done
                                ? 'line-through text-slate-400'
                                : 'text-slate-800 dark:text-slate-200 font-semibold'
                            }`}
                          >
                            {item.label}
                          </span>
                          {item.doneAt && (
                            <span className="text-[9px] font-mono text-slate-400 shrink-0">
                              {new Date(item.doneAt).toLocaleTimeString('ar-EG', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Timeline & Live Update Input */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={updateDrafts[room.id] || ''}
                        onChange={(e) =>
                          setUpdateDrafts((prev) => ({ ...prev, [room.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTimelineUpdate(room);
                          }
                        }}
                        placeholder="أضف تحديثاً فورياً للخط الزمني..."
                        className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                      />
                      <label className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(broadcastUpdateFlags[room.id])}
                          onChange={(e) =>
                            setBroadcastUpdateFlags((prev) => ({
                              ...prev,
                              [room.id]: e.target.checked,
                            }))
                          }
                          className="accent-rose-600"
                        />
                        <span>بث للموبايل</span>
                      </label>
                      <button
                        type="button"
                        disabled={isBusy || !(updateDrafts[room.id] || '').trim()}
                        onClick={() => handleAddTimelineUpdate(room)}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>إضافة</span>
                      </button>
                    </div>

                    <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                      {room.timeline.slice(0, 8).map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-start gap-2 text-[11px] px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800"
                        >
                          <span className="font-mono text-[10px] text-slate-400 shrink-0 mt-0.5">
                            {new Date(ev.at).toLocaleTimeString('ar-EG', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <span className="text-slate-700 dark:text-slate-200 flex-1">{ev.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Resolved War-Rooms Archive */}
      {resolvedRooms.length > 0 && (
        <div className="rounded-3xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowResolvedArchive((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-black text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-500" />
              <span>أرشيف غرف العمليات المغلقة ({resolvedRooms.length})</span>
            </span>
            {showResolvedArchive ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showResolvedArchive && (
            <div className="p-4 pt-0 space-y-2">
              {resolvedRooms.map((room) => (
                <div
                  key={room.id}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${severityBadgeClass(room.severity)}`}>
                        {room.severity}
                      </span>
                      <span className="font-black text-slate-800 dark:text-slate-100 truncate">
                        {room.title}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                      المدة الإجمالية: {formatElapsed(room.startedAt, room.resolvedAt)} •{' '}
                      {new Date(room.startedAt).toLocaleDateString('ar-EG')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopySummary(room)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>نسخ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteRoomId(room.id)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      title="حذف السجل"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ConfirmActionModal
        isOpen={Boolean(pendingResolveRoom)}
        title="تأكيد إغلاق غرفة العمليات"
        message={
          pendingResolveRoom
            ? `سيتم إغلاق "${pendingResolveRoom.title}" وحساب المدة الإجمالية (${formatElapsed(
                pendingResolveRoom.startedAt
              )}) وإرسال إشعار عودة الخدمة للقنوات المفعّلة.`
            : ''
        }
        confirmLabel="نعم، إغلاق الغرفة وبث الحل"
        tone="warning"
        onCancel={() => setPendingResolveRoom(null)}
        onConfirm={handleConfirmResolve}
      />

      <ConfirmActionModal
        isOpen={Boolean(pendingDeleteRoomId)}
        title="حذف سجل غرفة العمليات"
        message="هل تريد حذف هذا السجل من أرشيف غرف العمليات نهائياً؟"
        confirmLabel="حذف"
        tone="danger"
        onCancel={() => setPendingDeleteRoomId(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
