import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { User } from 'firebase/auth';
import {
  Video,
  Plus,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  LogOut,
  Users,
  Clock,
  ShieldCheck,
  Trash2,
  PhoneOff,
  Loader2,
  AlertCircle,
  Search,
  Link2,
  Film,
  ChevronDown,
  ChevronUp,
  Ticket,
  ShieldAlert,
  Layers,
  Headset,
  Calendar,
  Mail,
  Sparkles,
} from 'lucide-react';
import {
  AppUser,
  CabBusinessActivity,
  CrisisIncident,
  EpaymentJiraTicket,
  GoogleMeetLinkedType,
  GoogleMeetRoomRecord,
  Issue,
} from '../types';
import {
  DEFAULT_GOOGLE_MEET_EMAIL,
  GoogleMeetUnauthorizedError,
  MeetConferenceRecord,
  MeetParticipant,
  MeetRecording,
  createGoogleMeetSpace,
  endGoogleMeetActiveConference,
  getGoogleMeetSpace,
  initGoogleMeetAuth,
  isSafeMeetUrl,
  listConferenceParticipants,
  listConferenceRecordings,
  listGoogleMeetConferenceRecords,
  signInWithGoogleMeet,
  signOutGoogleMeet,
} from '../utils/googleMeet';
import { useLanguage } from '../context/LanguageContext';
import { ConfirmActionModal } from './ConfirmActionModal';
import { GoogleCalendarPanel } from './GoogleCalendarPanel';
import { GmailPanel, EmailToTicketPreset } from './GmailPanel';
import { MeetingNotesPanel } from './MeetingNotesPanel';
import { WarRoomPanel } from './WarRoomPanel';

export interface GoogleMeetLaunchPreset {
  linkedType: GoogleMeetLinkedType;
  linkedRefId?: string;
  linkedLabel?: string;
  suggestedTitle?: string;
}

interface GoogleMeetViewProps {
  currentUser: AppUser;
  rooms: GoogleMeetRoomRecord[];
  onAddRoom: (room: GoogleMeetRoomRecord) => void;
  onUpdateRoom: (room: GoogleMeetRoomRecord) => void;
  onDeleteRoom: (id: string) => void;
  issues?: Issue[];
  epaymentJiraTickets?: EpaymentJiraTicket[];
  crisisIncidents?: CrisisIncident[];
  cabActivities?: CabBusinessActivity[];
  launchPreset?: GoogleMeetLaunchPreset | null;
  onLaunchPresetApplied?: () => void;
  onCreateTicketFromEmail?: (preset: EmailToTicketPreset) => void;
}

const formatDateTimeLocal = (iso?: string, isEn = false): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(isEn ? 'en-US' : 'ar-EG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

export const GoogleMeetView: React.FC<GoogleMeetViewProps> = ({
  currentUser,
  rooms,
  onAddRoom,
  onUpdateRoom,
  onDeleteRoom,
  issues = [],
  epaymentJiraTickets = [],
  crisisIncidents = [],
  cabActivities = [],
  launchPreset,
  onLaunchPresetApplied,
  onCreateTicketFromEmail,
}) => {
  const { language, direction } = useLanguage();
  const isEn = language === 'en';

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'meet' | 'calendar' | 'gmail' | 'notes' | 'warroom'>('meet');

  // Google Workspace OAuth & Auth State (in-memory token only)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Room creation form
  const [roomTitle, setRoomTitle] = useState('');
  const [linkedType, setLinkedType] = useState<GoogleMeetLinkedType>('general');
  const [linkedRefId, setLinkedRefId] = useState('');
  const [accessType, setAccessType] = useState<'OPEN' | 'TRUSTED' | 'RESTRICTED'>('TRUSTED');
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [roomSearch, setRoomSearch] = useState('');

  // Live Google Meet API conference records state
  const [conferenceRecords, setConferenceRecords] = useState<MeetConferenceRecord[]>([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [expandedConferenceName, setExpandedConferenceName] = useState<string | null>(null);
  const [participantsMap, setParticipantsMap] = useState<Record<string, MeetParticipant[]>>({});
  const [recordingsMap, setRecordingsMap] = useState<Record<string, MeetRecording[]>>({});
  const [loadingDetailsFor, setLoadingDetailsFor] = useState<string | null>(null);

  // Space live status inspection & confirmation modals
  const [checkingSpaceId, setCheckingSpaceId] = useState<string | null>(null);
  const [activeConferenceByRoomId, setActiveConferenceByRoomId] = useState<Record<string, boolean>>({});
  const [confirmEndRoom, setConfirmEndRoom] = useState<GoogleMeetRoomRecord | null>(null);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<GoogleMeetRoomRecord | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  }, []);

  // Apply external preset when launched from a ticket / crisis / CAB item
  useEffect(() => {
    if (launchPreset) {
      setActiveWorkspaceTab('meet');
      setLinkedType(launchPreset.linkedType);
      setLinkedRefId(launchPreset.linkedRefId || '');
      if (launchPreset.suggestedTitle) {
        setRoomTitle(launchPreset.suggestedTitle);
      }
      onLaunchPresetApplied?.();
    }
  }, [launchPreset, onLaunchPresetApplied]);

  const handleWorkspaceUnauthorized = useCallback((message?: string) => {
    setAccessToken(null);
    setNeedsAuth(true);
    setAuthNotice(
      message ||
        (isEn
          ? 'Your Google session expired. Please sign in again.'
          : 'انتهت صلاحية جلسة Google، يرجى إعادة ربط الحساب.')
    );
  }, [isEn]);

  const fetchConferenceRecords = useCallback(
    async (tokenToUse: string) => {
      setIsLoadingRecords(true);
      setRecordsError(null);
      try {
        const records = await listGoogleMeetConferenceRecords(tokenToUse, 25);
        setConferenceRecords(records);
      } catch (err: any) {
        if (err instanceof GoogleMeetUnauthorizedError) {
          setAccessToken(null);
          setNeedsAuth(true);
          setAuthNotice(err.message);
        } else {
          setRecordsError(
            err?.message ||
              (isEn ? 'Failed to load conference records from Google Meet.' : 'تعذر تحميل سجلات الاجتماعات من Google Meet.')
          );
        }
      } finally {
        setIsLoadingRecords(false);
      }
    },
    [isEn]
  );

  // Initialize Firebase Auth listener (in-memory token only)
  useEffect(() => {
    const unsubscribe = initGoogleMeetAuth(
      (signedInUser, token) => {
        setGoogleUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        void fetchConferenceRecords(token);
      },
      () => {
        setGoogleUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, [fetchConferenceRecords]);

  const handleGoogleSignIn = async (loginHint?: string) => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await signInWithGoogleMeet(loginHint);
      if (result) {
        setGoogleUser(result.user);
        setAccessToken(result.accessToken);
        setNeedsAuth(false);
        void fetchConferenceRecords(result.accessToken);
      }
    } catch (err: any) {
      setAuthNotice(
        err?.message ||
          (isEn
            ? 'Google sign-in was cancelled or blocked. Please allow pop-ups and try again.'
            : 'تم إلغاء تسجيل الدخول بحساب Google أو حظره. يرجى السماح بالنوافذ المنبثقة والمحاولة مرة أخرى.')
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleMeet();
    setGoogleUser(null);
    setAccessToken(null);
    setConferenceRecords([]);
    setParticipantsMap({});
    setRecordingsMap({});
    setNeedsAuth(true);
  };

  // Linked reference options based on linkedType
  const linkedOptions = useMemo(() => {
    if (linkedType === 'issue') {
      return issues.slice(0, 150).map((i) => ({
        id: i.id,
        label: `${i.id} — ${i.client || i.tag || i.desc.slice(0, 45)}`,
      }));
    }
    if (linkedType === 'jira') {
      return epaymentJiraTickets.slice(0, 150).map((t) => ({
        id: t.ticketKey,
        label: `${t.ticketKey} — ${t.summary.slice(0, 50)}`,
      }));
    }
    if (linkedType === 'crisis') {
      return crisisIncidents.slice(0, 100).map((c) => ({
        id: c.id,
        label: `${c.systemAffected || c.id} — ${c.impact || c.description?.slice(0, 40) || c.status}`,
      }));
    }
    if (linkedType === 'cab') {
      return cabActivities.slice(0, 100).map((a) => ({
        id: a.id,
        label: `${a.activityName || a.id} (${a.status || 'Draft'})`,
      }));
    }
    return [];
  }, [linkedType, issues, epaymentJiraTickets, crisisIncidents, cabActivities]);

  const handleCreateMeetRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) {
      setNeedsAuth(true);
      return;
    }
    setIsCreatingRoom(true);
    try {
      const space = await createGoogleMeetSpace(accessToken, { accessType });
      if (!space.meetingUri || !isSafeMeetUrl(space.meetingUri)) {
        throw new Error(
          isEn ? 'Received invalid Google Meet URL.' : 'تم استلام رابط Google Meet غير صالح.'
        );
      }

      const matchedOpt = linkedOptions.find((o) => o.id === linkedRefId);
      const cleanTitle =
        roomTitle.trim() ||
        (matchedOpt
          ? `${matchedOpt.label}`
          : isEn
          ? `Operations Meeting (${space.meetingCode})`
          : `اجتماع فريق العمليات (${space.meetingCode})`);

      const newRoom: GoogleMeetRoomRecord = {
        id: `MEET-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        meetingUri: space.meetingUri,
        meetingCode: space.meetingCode,
        spaceName: space.name,
        accessType,
        linkedType,
        linkedRefId: linkedRefId || undefined,
        linkedLabel: matchedOpt?.label,
        createdBy: googleUser?.email || currentUser.name,
        createdAt: new Date().toISOString(),
        status: 'active',
      };

      onAddRoom(newRoom);
      setActiveConferenceByRoomId((prev) => ({ ...prev, [newRoom.id]: true }));
      setRoomTitle('');
      showNotice(
        'success',
        isEn
          ? `Google Meet room created: ${space.meetingCode}`
          : `تم إنشاء غرفة Google Meet بنجاح (${space.meetingCode})`
      );
    } catch (err: any) {
      if (err instanceof GoogleMeetUnauthorizedError) {
        setAccessToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        showNotice(
          'error',
          err?.message ||
            (isEn ? 'Failed to create Google Meet space.' : 'تعذر إنشاء غرفة Google Meet.')
        );
      }
    } finally {
      setIsCreatingRoom(false);
    }
  };

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      showNotice('error', isEn ? 'Could not copy link.' : 'تعذر نسخ الرابط.');
    }
  };

  const handleCheckSpaceStatus = async (room: GoogleMeetRoomRecord) => {
    if (!accessToken) {
      setNeedsAuth(true);
      return;
    }
    setCheckingSpaceId(room.id);
    try {
      const space = await getGoogleMeetSpace(accessToken, room.spaceName);
      const isActive = Boolean(space.activeConference?.conferenceRecord);
      setActiveConferenceByRoomId((prev) => ({ ...prev, [room.id]: isActive }));
      onUpdateRoom({
        ...room,
        status: isActive ? 'active' : 'ended',
      });
      showNotice(
        'success',
        isActive
          ? isEn
            ? `Meeting ${room.meetingCode} currently has an active call.`
            : `الاجتماع ${room.meetingCode} نشط حالياً.`
          : isEn
          ? `No active call right now in ${room.meetingCode}.`
          : `لا توجد مكالمة نشطة حالياً في الغرفة ${room.meetingCode}.`
      );
    } catch (err: any) {
      if (err instanceof GoogleMeetUnauthorizedError) {
        setAccessToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        showNotice(
          'error',
          err?.message || (isEn ? 'Failed to inspect Meet space.' : 'تعذر فحص حالة الغرفة من Google Meet.')
        );
      }
    } finally {
      setCheckingSpaceId(null);
    }
  };

  const executeEndActiveConference = async (room: GoogleMeetRoomRecord) => {
    if (!accessToken) {
      setNeedsAuth(true);
      return;
    }
    try {
      await endGoogleMeetActiveConference(accessToken, room.spaceName);
      setActiveConferenceByRoomId((prev) => ({ ...prev, [room.id]: false }));
      onUpdateRoom({ ...room, status: 'ended' });
      showNotice(
        'success',
        isEn
          ? `Ended active conference for ${room.meetingCode}.`
          : `تم إنهاء المكالمة النشطة في الغرفة ${room.meetingCode} بنجاح.`
      );
      void fetchConferenceRecords(accessToken);
    } catch (err: any) {
      if (err instanceof GoogleMeetUnauthorizedError) {
        setAccessToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        showNotice(
          'error',
          err?.message ||
            (isEn ? 'No active conference to end or permission denied.' : 'لا توجد مكالمة نشطة للإنهاء أو تعذر تنفيذ الإجراء.')
        );
      }
    }
  };

  const handleToggleConferenceDetails = async (conferenceName: string) => {
    if (expandedConferenceName === conferenceName) {
      setExpandedConferenceName(null);
      return;
    }
    setExpandedConferenceName(conferenceName);
    if (!accessToken) return;
    if (participantsMap[conferenceName] && recordingsMap[conferenceName]) return;

    setLoadingDetailsFor(conferenceName);
    try {
      const [parts, recs] = await Promise.all([
        listConferenceParticipants(accessToken, conferenceName).catch(() => []),
        listConferenceRecordings(accessToken, conferenceName).catch(() => []),
      ]);
      setParticipantsMap((prev) => ({ ...prev, [conferenceName]: parts }));
      setRecordingsMap((prev) => ({ ...prev, [conferenceName]: recs }));
    } catch (err: any) {
      if (err instanceof GoogleMeetUnauthorizedError) {
        setAccessToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      }
    } finally {
      setLoadingDetailsFor(null);
    }
  };

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) =>
      [r.title, r.meetingCode, r.linkedRefId, r.linkedLabel, r.createdBy]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [rooms, roomSearch]);

  const getLinkedBadge = (room: GoogleMeetRoomRecord) => {
    switch (room.linkedType) {
      case 'issue':
        return {
          label: room.linkedRefId ? `Ticket ${room.linkedRefId}` : isEn ? 'Client Ticket' : 'بلاغ عميل',
          icon: Headset,
          cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-500/35',
        };
      case 'jira':
        return {
          label: room.linkedRefId ? `Jira ${room.linkedRefId}` : 'Jira Ticket',
          icon: Ticket,
          cls: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-500/35',
        };
      case 'crisis':
        return {
          label: isEn ? 'Crisis War Room' : 'غرفة طوارئ وأزمات',
          icon: ShieldAlert,
          cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-500/35',
        };
      case 'cab':
        return {
          label: 'CAB Session',
          icon: Layers,
          cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-500/35',
        };
      default:
        return {
          label: isEn ? 'General Meeting' : 'اجتماع عام',
          icon: Video,
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/35',
        };
    }
  };

  // Loading spinner during initial auth check
  if (isCheckingAuth) {
    return (
      <div
        dir={direction}
        className="rounded-3xl bg-white dark:bg-[#06324E]/85 border border-sky-200 dark:border-[#38BDF8]/30 p-12 text-center space-y-3"
      >
        <Loader2 className="w-8 h-8 mx-auto text-sky-600 dark:text-cyan-300 animate-spin" />
        <p className="text-xs font-bold text-slate-600 dark:text-sky-100/80">
          {isEn ? 'Checking Google Meet connection...' : 'جاري التحقق من حالة الربط مع Google Meet...'}
        </p>
      </div>
    );
  }

  // Standalone Meeting Notes or War-Room view accessible even when signed out of Google
  if (needsAuth && (activeWorkspaceTab === 'notes' || activeWorkspaceTab === 'warroom')) {
    return (
      <div dir={direction} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveWorkspaceTab('meet')}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 dark:bg-[#06324E] dark:hover:bg-[#0A4A72] dark:text-sky-100 dark:border-[#38BDF8]/30 text-xs font-bold cursor-pointer"
          >
            {isEn ? '← Back to Google Workspace Sign-In' : '← العودة لربط Google Meet / Calendar / Gmail'}
          </button>
        </div>
        {activeWorkspaceTab === 'notes' ? (
          <MeetingNotesPanel />
        ) : (
          <WarRoomPanel
            accessToken={null}
            onRequestGoogleSignIn={() => void handleGoogleSignIn(DEFAULT_GOOGLE_MEET_EMAIL)}
            onOpenNotes={() => setActiveWorkspaceTab('notes')}
            crisisIncidents={crisisIncidents}
            issues={issues}
          />
        )}
      </div>
    );
  }

  // Signed-out gate (no fake/mocked Google Meet data before sign-in)
  if (needsAuth) {
    return (
      <div dir={direction} className="space-y-6">
        <div className="rounded-3xl bg-white dark:bg-[#06324E]/90 border border-sky-200 dark:border-[#38BDF8]/30 p-8 sm:p-10 shadow-sm">
          <div className="max-w-2xl mx-auto text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-sky-600 text-white flex items-center justify-center shadow-lg shadow-teal-600/25">
              <Video className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                {isEn
                  ? 'Connect Google Workspace'
                  : 'ربط المنظومة مع Google Meet وCalendar وGmail'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-100/80 leading-relaxed">
                {isEn
                  ? 'Sign in with your Google account to create instant Google Meet rooms, schedule CAB & crisis meetings on Google Calendar, read Gmail messages to convert into tickets, and send confirmed replies.'
                  : 'سجّل الدخول بحساب Google لإنشاء غرف Google Meet فورية، وجدولة اجتماعات CAB والطوارئ على Google Calendar، وقراءة رسائل Gmail وتحويلها إلى تذاكر وإرسال الردود بعد تأكيدك.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-start pt-2">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#00243A]/80 border border-slate-200 dark:border-[#38BDF8]/20 space-y-1">
                <Video className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  {isEn ? 'Google Meet' : 'غرف Google Meet'}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-sky-100/70">
                  {isEn ? 'Instant links tied to tickets and live attendance logs.' : 'إنشاء روابط فورية وربطها بالتذاكر وسجلات الحضور.'}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#00243A]/80 border border-slate-200 dark:border-[#38BDF8]/20 space-y-1">
                <Calendar className="w-4 h-4 text-sky-600 dark:text-cyan-300" />
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  {isEn ? 'Google Calendar' : 'تقويم Google Calendar'}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-sky-100/70">
                  {isEn ? 'Schedule, edit, and manage CAB & crisis events with Meet links.' : 'جدولة وتعديل اجتماعات CAB والطوارئ مع روابط Meet.'}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#00243A]/80 border border-slate-200 dark:border-[#38BDF8]/20 space-y-1">
                <Mail className="w-4 h-4 text-rose-600 dark:text-rose-300" />
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  {isEn ? 'Gmail Inbox' : 'بريد Gmail'}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-sky-100/70">
                  {isEn ? 'Read emails, convert them to tickets, and send confirmed replies.' : 'قراءة الرسائل وتحويلها لتذاكر وإرسال الردود بعد التأكيد.'}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/35 text-xs font-bold text-emerald-800 dark:text-emerald-200">
              <span>{isEn ? 'Default Workspace Account:' : 'الحساب المعتمد للربط:'}</span>
              <span dir="ltr" className="font-mono font-black">
                {DEFAULT_GOOGLE_MEET_EMAIL}
              </span>
            </div>

            {authNotice && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authNotice}</span>
              </div>
            )}

            <div className="pt-2 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => void handleGoogleSignIn(DEFAULT_GOOGLE_MEET_EMAIL)}
                disabled={isLoggingIn}
                className="gsi-material-button inline-flex items-center gap-3 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-[#1f1f1f] border border-[#747775]/40 shadow-sm hover:shadow transition font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block', width: '20px', height: '20px' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </span>
                <span>
                  {isLoggingIn
                    ? isEn
                      ? 'Connecting Google Meet...'
                      : 'جاري تسجيل الدخول بحساب Google...'
                    : 'Sign in with Google'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleGoogleSignIn('')}
                disabled={isLoggingIn}
                className="text-xs font-bold text-sky-700 hover:text-sky-600 dark:text-cyan-300 dark:hover:text-cyan-200 underline underline-offset-4 cursor-pointer disabled:opacity-60"
              >
                {isEn ? 'Choose a different Google account' : 'اختيار حساب Google آخر'}
              </button>

              <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setActiveWorkspaceTab('warroom')}
                  className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 dark:text-rose-200 dark:border-rose-500/35 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Auto War-Room Composer' : 'غرفة العمليات التلقائية'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveWorkspaceTab('notes')}
                  className="px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 dark:text-indigo-200 dark:border-indigo-500/35 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {isEn
                    ? 'Open Smart Meeting Notes (No Google Sign-In Needed)'
                    : 'فتح مساعد ملاحظات الاجتماعات الذكي مباشرةً'}
                </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div dir={direction} className="space-y-6">
      {/* Top Connected Header Card */}
      <div className="rounded-3xl bg-white dark:bg-[#06324E]/90 border border-sky-200 dark:border-[#38BDF8]/30 p-5 sm:p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Video className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                {isEn
                  ? 'Google Workspace Hub (Meet • Calendar • Gmail)'
                  : 'مركز Google Workspace (Meet • Calendar • Gmail)'}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/35 text-[11px] font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {isEn ? 'Connected' : 'متصل'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-sky-100/75 truncate mt-0.5">
              {googleUser?.displayName ? `${googleUser.displayName} • ` : ''}
              <span dir="ltr">{googleUser?.email || 'Google Account'}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeWorkspaceTab === 'meet' && (
            <button
              type="button"
              onClick={() => accessToken && void fetchConferenceRecords(accessToken)}
              disabled={isLoadingRecords}
              className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 dark:bg-[#0A4A72] dark:hover:bg-[#0E5A88] dark:text-cyan-200 dark:border-[#38BDF8]/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRecords ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Refresh Records' : 'تحديث السجلات'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleGoogleSignIn('')}
            disabled={isLoggingIn}
            className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800/70 dark:hover:bg-slate-700/70 dark:text-slate-200 dark:border-slate-600/50 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            <span>{isEn ? 'Switch Account' : 'تبديل الحساب'}</span>
          </button>
          <button
            type="button"
            onClick={handleGoogleSignOut}
            className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 dark:text-rose-300 dark:border-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isEn ? 'Disconnect Google' : 'فصل حساب Google'}</span>
          </button>
        </div>
      </div>

      {/* Unified Workspace Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#06324E]/80 border border-sky-200 dark:border-[#38BDF8]/25 shadow-sm w-fit">
        <button
          type="button"
          onClick={() => setActiveWorkspaceTab('meet')}
          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer ${
            activeWorkspaceTab === 'meet'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-sky-100/80 dark:hover:bg-[#0A4A72]/70'
          }`}
        >
          <Video className="w-4 h-4" />
          <span>{isEn ? 'Google Meet' : 'غرف Google Meet'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveWorkspaceTab('calendar')}
          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer ${
            activeWorkspaceTab === 'calendar'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-sky-100/80 dark:hover:bg-[#0A4A72]/70'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>{isEn ? 'Google Calendar' : 'التقويم (Calendar)'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveWorkspaceTab('gmail')}
          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer ${
            activeWorkspaceTab === 'gmail'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-sky-100/80 dark:hover:bg-[#0A4A72]/70'
          }`}
        >
          <Mail className="w-4 h-4" />
          <span>{isEn ? 'Gmail' : 'البريد (Gmail)'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveWorkspaceTab('notes')}
          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer ${
            activeWorkspaceTab === 'notes'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-sky-100/80 dark:hover:bg-[#0A4A72]/70'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>{isEn ? 'AI Meeting Notes' : 'ملاحظات الاجتماعات (AI)'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveWorkspaceTab('warroom')}
          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer ${
            activeWorkspaceTab === 'warroom'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-sky-100/80 dark:hover:bg-[#0A4A72]/70'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>{isEn ? 'Auto War-Room' : 'غرفة العمليات (War-Room)'}</span>
        </button>
      </div>

      {activeWorkspaceTab === 'notes' && <MeetingNotesPanel />}

      {activeWorkspaceTab === 'warroom' && (
        <WarRoomPanel
          accessToken={accessToken}
          onRequestGoogleSignIn={() => void handleGoogleSignIn(DEFAULT_GOOGLE_MEET_EMAIL)}
          onUnauthorized={handleWorkspaceUnauthorized}
          onOpenNotes={() => setActiveWorkspaceTab('notes')}
          crisisIncidents={crisisIncidents}
          issues={issues}
        />
      )}

      {activeWorkspaceTab === 'calendar' && accessToken && (
        <GoogleCalendarPanel
          accessToken={accessToken}
          onUnauthorized={handleWorkspaceUnauthorized}
          cabActivities={cabActivities}
          crisisIncidents={crisisIncidents}
        />
      )}

      {activeWorkspaceTab === 'gmail' && accessToken && (
        <GmailPanel
          accessToken={accessToken}
          onUnauthorized={handleWorkspaceUnauthorized}
          onCreateTicketFromEmail={onCreateTicketFromEmail}
        />
      )}

      {activeWorkspaceTab === 'meet' && (
        <>
      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Create Instant Google Meet Space */}
      <form
        onSubmit={handleCreateMeetRoom}
        className="rounded-3xl bg-white dark:bg-[#06324E]/85 border border-sky-200 dark:border-[#38BDF8]/25 p-5 sm:p-6 space-y-4 shadow-sm"
      >
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            {isEn ? 'Create Instant Google Meet Room' : 'إنشاء غرفة Google Meet فورية'}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-sky-100/80 mb-1">
              {isEn ? 'Meeting Title / Topic' : 'عنوان أو موضوع الاجتماع'}
            </label>
            <input
              type="text"
              value={roomTitle}
              onChange={(e) => setRoomTitle(e.target.value)}
              placeholder={
                isEn
                  ? 'e.g. Incident INC-1042 Triage or Daily Ops Sync'
                  : 'مثال: اجتماع متابعة بلاغ INC-1042 أو غرفة طوارئ'
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-sky-100/80 mb-1">
              {isEn ? 'Link to Module' : 'ربط الاجتماع بقسم'}
            </label>
            <select
              value={linkedType}
              onChange={(e) => {
                setLinkedType(e.target.value as GoogleMeetLinkedType);
                setLinkedRefId('');
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="general">{isEn ? 'General Meeting' : 'اجتماع عام'}</option>
              <option value="issue">{isEn ? 'Client Ticket (INC)' : 'بلاغ عميل مباشر'}</option>
              <option value="jira">{isEn ? 'E-Payment Jira Ticket' : 'تذكرة Jira'}</option>
              <option value="crisis">{isEn ? 'Crisis Incident' : 'أزمة / عطل طارئ'}</option>
              <option value="cab">{isEn ? 'CAB Change Activity' : 'جلسة اعتماد تغيير (CAB)'}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-sky-100/80 mb-1">
              {isEn ? 'Access Level' : 'صلاحية الانضمام للغرفة'}
            </label>
            <select
              value={accessType}
              onChange={(e) =>
                setAccessType(e.target.value as 'OPEN' | 'TRUSTED' | 'RESTRICTED')
              }
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="TRUSTED">
                {isEn ? 'Trusted (Org + Invited)' : 'الموثوقون (نفس المؤسسة والمدعوون)'}
              </option>
              <option value="OPEN">
                {isEn ? 'Open (Anyone with link)' : 'مفتوح (أي شخص لديه الرابط)'}
              </option>
              <option value="RESTRICTED">
                {isEn ? 'Restricted (Invited only)' : 'مقيّد (المدعوون فقط)'}
              </option>
            </select>
          </div>
        </div>

        {linkedType !== 'general' && (
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-sky-100/80 mb-1">
              {isEn ? 'Select Related Item (Optional)' : 'اختيار التذكرة أو السجل المرتبط (اختياري)'}
            </label>
            <select
              value={linkedRefId}
              onChange={(e) => setLinkedRefId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">{isEn ? '— None selected —' : '— بدون تحديد سجل معين —'}</option>
              {linkedOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isCreatingRoom}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-white text-xs font-black flex items-center gap-2 shadow-md shadow-emerald-600/20 cursor-pointer transition"
          >
            {isCreatingRoom ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Video className="w-4 h-4" />
            )}
            <span>
              {isCreatingRoom
                ? isEn
                  ? 'Creating Room...'
                  : 'جاري إنشاء غرفة Google Meet...'
                : isEn
                ? 'Create Google Meet Room'
                : 'إنشاء غرفة Google Meet فورية'}
            </span>
          </button>
        </div>
      </form>

      {/* Main Split Grid: Saved Team Meet Rooms + Live Google Meet Conference Records */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Saved System Meet Rooms */}
        <div className="rounded-3xl bg-white dark:bg-[#06324E]/85 border border-sky-200 dark:border-[#38BDF8]/25 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-sky-600 dark:text-cyan-300" />
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {isEn ? `Team Meet Rooms (${rooms.length})` : `غرف اجتماعات الفريق (${rooms.length})`}
              </h3>
            </div>
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                placeholder={isEn ? 'Search rooms or codes...' : 'بحث في الغرف أو الأكواد...'}
                className="w-full ps-8 pe-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {filteredRooms.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-200 dark:border-[#38BDF8]/25 space-y-2">
              <Video className="w-8 h-8 mx-auto text-slate-400 dark:text-cyan-400/60" />
              <p className="text-xs font-bold text-slate-700 dark:text-white">
                {rooms.length === 0
                  ? isEn
                    ? 'No Google Meet rooms created yet'
                    : 'لم يتم إنشاء أي غرف Google Meet بعد'
                  : isEn
                  ? 'No rooms match your search'
                  : 'لا توجد غرف مطابقة لبحثك'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-sky-100/70">
                {isEn
                  ? 'Create a room above to share a live Meet link with your team.'
                  : 'استخدم النموذج أعلاه لإنشاء رابط اجتماع فوري ومشاركته مع الفريق.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pe-1">
              {filteredRooms.map((room) => {
                const badge = getLinkedBadge(room);
                const BadgeIcon = badge.icon;
                const safeHref = isSafeMeetUrl(room.meetingUri) ? room.meetingUri : '#';
                const liveActive = activeConferenceByRoomId[room.id];
                return (
                  <div
                    key={room.id}
                    className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-[#00243A]/85 border border-slate-200 dark:border-[#38BDF8]/20 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold ${badge.cls}`}
                          >
                            <BadgeIcon className="w-3 h-3" />
                            <span>{badge.label}</span>
                          </span>
                          <span className="font-mono text-[11px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 px-2 py-0.5 rounded-lg">
                            {room.meetingCode}
                          </span>
                          {liveActive === true && (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-500 text-white text-[10px] font-black">
                              {isEn ? 'LIVE' : 'نشط الآن'}
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug">
                          {room.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-sky-100/70">
                          {room.createdBy} • {formatDateTimeLocal(room.createdAt, isEn)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-[#38BDF8]/15">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {safeHref !== '#' && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Join Meet' : 'دخول الاجتماع'}</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(room.id, room.meetingUri)}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-700 dark:text-sky-100 hover:border-sky-400 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          {copiedId === room.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{isEn ? 'Copy' : 'نسخ'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleCheckSpaceStatus(room)}
                          disabled={checkingSpaceId === room.id}
                          title={isEn ? 'Check live room status' : 'فحص الحالة المباشرة'}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:text-slate-300 dark:hover:text-cyan-300 dark:hover:bg-[#0A4A72] transition cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${checkingSpaceId === room.id ? 'animate-spin' : ''}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmEndRoom(room)}
                          title={isEn ? 'End active conference' : 'إنهاء المكالمة النشطة للجميع'}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:text-slate-300 dark:hover:text-amber-300 dark:hover:bg-amber-950/50 transition cursor-pointer"
                        >
                          <PhoneOff className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRoom(room)}
                          title={isEn ? 'Remove from list' : 'حذف من القائمة'}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-300 dark:hover:text-rose-300 dark:hover:bg-rose-950/50 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Google Meet Conference Records */}
        <div className="rounded-3xl bg-white dark:bg-[#06324E]/85 border border-sky-200 dark:border-[#38BDF8]/25 p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-300" />
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {isEn ? 'Live Google Meet Conference Records' : 'سجل اجتماعات Google Meet المباشر'}
              </h3>
            </div>
            <span className="text-[11px] font-bold text-slate-500 dark:text-sky-100/70 tabular-nums">
              {conferenceRecords.length} {isEn ? 'records' : 'سجل'}
            </span>
          </div>

          {recordsError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
              <span>{recordsError}</span>
              <button
                type="button"
                onClick={() => accessToken && void fetchConferenceRecords(accessToken)}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] cursor-pointer"
              >
                {isEn ? 'Retry' : 'إعادة المحاولة'}
              </button>
            </div>
          )}

          {isLoadingRecords ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-slate-100/80 dark:bg-[#00243A]/70 animate-pulse space-y-2"
                >
                  <div className="h-3.5 w-44 bg-slate-200 dark:bg-slate-700 rounded" />
                  <div className="h-3 w-64 bg-slate-200 dark:bg-slate-700 rounded" />
                </div>
              ))}
            </div>
          ) : conferenceRecords.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-200 dark:border-[#38BDF8]/25 space-y-2">
              <Users className="w-8 h-8 mx-auto text-slate-400 dark:text-cyan-400/60" />
              <p className="text-xs font-bold text-slate-700 dark:text-white">
                {isEn ? 'No conference records found yet' : 'لا توجد سجلات اجتماعات سابقة بعد'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-sky-100/70">
                {isEn
                  ? 'Completed or active Google Meet calls on your account will appear here with participants and recordings.'
                  : 'ستظهر هنا الاجتماعات النشطة والمنتهية على حسابك مع تفاصيل المشاركين والتسجيلات تلقائياً.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pe-1">
              {conferenceRecords.map((rec) => {
                const isExpanded = expandedConferenceName === rec.name;
                const parts = participantsMap[rec.name] || [];
                const recs = recordingsMap[rec.name] || [];
                const isActiveNow = Boolean(rec.startTime && !rec.endTime);

                return (
                  <div
                    key={rec.name}
                    className="rounded-2xl bg-slate-50/90 dark:bg-[#00243A]/85 border border-slate-200 dark:border-[#38BDF8]/20 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleConferenceDetails(rec.name)}
                      className="w-full p-3.5 text-start flex items-center justify-between gap-2 hover:bg-sky-50/60 dark:hover:bg-[#0A4A72]/40 transition cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-black text-sky-700 dark:text-cyan-300 truncate">
                            {rec.space || rec.name}
                          </span>
                          {isActiveNow ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black">
                              {isEn ? 'Active' : 'جاري الآن'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                              {isEn ? 'Ended' : 'منتهي'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-sky-100/75 flex flex-wrap items-center gap-2">
                          <span>
                            {isEn ? 'Started:' : 'بدأ:'} {formatDateTimeLocal(rec.startTime, isEn)}
                          </span>
                          {rec.endTime && (
                            <span>
                              • {isEn ? 'Ended:' : 'انتهى:'} {formatDateTimeLocal(rec.endTime, isEn)}
                            </span>
                          )}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200 dark:border-[#38BDF8]/15 space-y-3 text-xs">
                        {loadingDetailsFor === rec.name ? (
                          <div className="flex items-center gap-2 text-slate-500 dark:text-sky-100/75 py-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{isEn ? 'Loading participants & recordings...' : 'جاري تحميل المشاركين والتسجيلات...'}</span>
                          </div>
                        ) : (
                          <>
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-extrabold text-slate-700 dark:text-sky-100 flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-sky-500" />
                                <span>
                                  {isEn ? `Participants (${parts.length})` : `المشاركون (${parts.length})`}
                                </span>
                              </div>
                              {parts.length === 0 ? (
                                <p className="text-[11px] text-slate-400">
                                  {isEn ? 'No participant details available.' : 'لا توجد بيانات مشاركين متاحة.'}
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {parts.map((p) => {
                                    const label =
                                      p.signedinUser?.displayName ||
                                      p.anonymousUser?.displayName ||
                                      p.phoneUser?.displayName ||
                                      (isEn ? 'Participant' : 'مشارك');
                                    return (
                                      <span
                                        key={p.name}
                                        className="px-2 py-1 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/20 text-[11px] font-bold text-slate-700 dark:text-sky-100"
                                      >
                                        {label}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            <div className="space-y-1.5">
                              <div className="text-[11px] font-extrabold text-slate-700 dark:text-sky-100 flex items-center gap-1.5">
                                <Film className="w-3.5 h-3.5 text-emerald-500" />
                                <span>
                                  {isEn ? `Recordings (${recs.length})` : `التسجيلات (${recs.length})`}
                                </span>
                              </div>
                              {recs.length === 0 ? (
                                <p className="text-[11px] text-slate-400">
                                  {isEn ? 'No recordings for this conference.' : 'لا توجد تسجيلات لهذا الاجتماع.'}
                                </p>
                              ) : (
                                <div className="space-y-1">
                                  {recs.map((r) => (
                                    <div
                                      key={r.name}
                                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/20 text-[11px]"
                                    >
                                      <span className="font-bold text-slate-700 dark:text-sky-100">
                                        {r.state || 'FILE_GENERATED'} • {formatDateTimeLocal(r.startTime, isEn)}
                                      </span>
                                      {r.driveDestination?.exportUri &&
                                        /^https:\/\//i.test(r.driveDestination.exportUri) && (
                                          <a
                                            href={r.driveDestination.exportUri}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-sky-600 dark:text-cyan-300 font-bold hover:underline inline-flex items-center gap-1"
                                          >
                                            <ExternalLink className="w-3 h-3" />
                                            <span>{isEn ? 'Open' : 'فتح'}</span>
                                          </a>
                                        )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Modal: End Active Conference in Google Meet */}
      <ConfirmActionModal
        isOpen={Boolean(confirmEndRoom)}
        tone="warning"
        title={isEn ? 'End Active Google Meet Call?' : 'تأكيد إنهاء مكالمة Google Meet للجميع'}
        message={
          confirmEndRoom
            ? isEn
              ? `Are you sure you want to end the active conference in "${confirmEndRoom.title}" (${confirmEndRoom.meetingCode}) for all participants?`
              : `هل أنت متأكد من إنهاء المكالمة النشطة حالياً في الغرفة "${confirmEndRoom.title}" (${confirmEndRoom.meetingCode}) لجميع المشاركين؟`
            : ''
        }
        confirmLabel={isEn ? 'End Conference' : 'إنهاء المكالمة'}
        onCancel={() => setConfirmEndRoom(null)}
        onConfirm={() => {
          if (confirmEndRoom) {
            void executeEndActiveConference(confirmEndRoom);
          }
        }}
      />

      {/* Explicit Confirmation Modal: Remove Room from Team List */}
      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteRoom)}
        tone="danger"
        title={isEn ? 'Delete Meet Room Record?' : 'حذف سجل غرفة الاجتماع'}
        message={
          confirmDeleteRoom
            ? isEn
              ? `Remove "${confirmDeleteRoom.title}" (${confirmDeleteRoom.meetingCode}) from your saved team rooms list?`
              : `هل تريد حذف سجل الغرفة "${confirmDeleteRoom.title}" (${confirmDeleteRoom.meetingCode}) من قائمة غرف الفريق؟`
            : ''
        }
        confirmLabel={isEn ? 'Delete Record' : 'تأكيد الحذف'}
        onCancel={() => setConfirmDeleteRoom(null)}
        onConfirm={() => {
          if (confirmDeleteRoom) {
            onDeleteRoom(confirmDeleteRoom.id);
          }
        }}
      />
        </>
      )}
    </div>
  );
};
