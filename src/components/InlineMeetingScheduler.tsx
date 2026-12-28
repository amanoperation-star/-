import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Video,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  GoogleMeetUnauthorizedError,
  createCalendarEvent,
  getCalendarEventMeetLink,
  getGoogleMeetAccessToken,
  initGoogleMeetAuth,
  signInWithGoogleMeet,
} from '../utils/googleMeet';
import { useLanguage } from '../context/LanguageContext';

export interface InlineMeetingConfig {
  enabled: boolean;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  attendees: string; // comma-separated emails
  addGoogleMeet: boolean;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export const getDefaultMeetingDate = (offsetHours = 1): { date: string; startTime: string; endTime: string } => {
  const start = new Date(Date.now() + offsetHours * 60 * 60 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    date: `${start.getFullYear()}-${pad2(start.getMonth() + 1)}-${pad2(start.getDate())}`,
    startTime: `${pad2(start.getHours())}:${pad2(start.getMinutes())}`,
    endTime: `${pad2(end.getHours())}:${pad2(end.getMinutes())}`,
  };
};

export const createDefaultInlineMeetingConfig = (
  overrides?: Partial<InlineMeetingConfig>
): InlineMeetingConfig => {
  const slot = getDefaultMeetingDate(1);
  return {
    enabled: false,
    title: '',
    date: slot.date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    attendees: '',
    addGoogleMeet: true,
    ...overrides,
  };
};

export const scheduleInlineGoogleMeeting = async (
  config: InlineMeetingConfig,
  context: {
    fallbackTitle: string;
    description?: string;
  }
): Promise<{
  ok: boolean;
  meetLink: string | null;
  htmlLink?: string;
  error?: string;
}> => {
  if (!config.enabled) {
    return { ok: false, meetLink: null };
  }

  const token = await getGoogleMeetAccessToken();
  if (!token) {
    return {
      ok: false,
      meetLink: null,
      error: 'يرجى ربط حساب Google أولاً لجدولة الاجتماع.',
    };
  }

  const startDate = new Date(`${config.date}T${config.startTime}:00`);
  const endDate = new Date(`${config.date}T${config.endTime}:00`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return {
      ok: false,
      meetLink: null,
      error: 'تاريخ أو وقت الاجتماع غير صالح.',
    };
  }
  if (endDate <= startDate) {
    return {
      ok: false,
      meetLink: null,
      error: 'يجب أن يكون وقت نهاية الاجتماع بعد وقت البداية.',
    };
  }

  const attendees = config.attendees
    .split(/[,;\n]+/)
    .map((e) => e.trim())
    .filter((e) => e.includes('@'));

  try {
    const created = await createCalendarEvent(token, {
      summary: (config.title || context.fallbackTitle).trim(),
      description: context.description,
      startDateTime: startDate.toISOString(),
      endDateTime: endDate.toISOString(),
      attendees,
      addGoogleMeet: config.addGoogleMeet,
    });
    return {
      ok: true,
      meetLink: getCalendarEventMeetLink(created),
      htmlLink: created.htmlLink,
    };
  } catch (err: any) {
    if (err instanceof GoogleMeetUnauthorizedError) {
      return { ok: false, meetLink: null, error: err.message };
    }
    return {
      ok: false,
      meetLink: null,
      error: err?.message || 'تعذر إنشاء اجتماع Google Calendar.',
    };
  }
};

interface InlineMeetingSchedulerProps {
  value: InlineMeetingConfig;
  onChange: (next: InlineMeetingConfig) => void;
  defaultTitlePlaceholder?: string;
  suggestedAttendeeEmail?: string;
  variant?: 'auto' | 'dark';
}

export const InlineMeetingScheduler: React.FC<InlineMeetingSchedulerProps> = ({
  value,
  onChange,
  defaultTitlePlaceholder,
  suggestedAttendeeEmail,
  variant = 'auto',
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [isConnected, setIsConnected] = useState(false);
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  useEffect(() => {
    void getGoogleMeetAccessToken().then((t) => {
      if (t) setIsConnected(true);
    });
    const unsub = initGoogleMeetAuth(
      (user) => {
        setIsConnected(true);
        setConnectedEmail(user.email || null);
      },
      () => {
        setIsConnected(false);
        setConnectedEmail(null);
      }
    );
    return unsub;
  }, []);

  const handleConnectGoogle = async () => {
    setIsConnecting(true);
    setConnectError(null);
    try {
      const res = await signInWithGoogleMeet();
      if (res) {
        setIsConnected(true);
        setConnectedEmail(res.user.email || null);
      }
    } catch (err: any) {
      setConnectError(
        err?.message ||
          (isEn
            ? 'Sign-in was cancelled or blocked. Allow pop-ups and try again.'
            : 'تم إلغاء تسجيل الدخول بحساب Google أو حظره.')
      );
    } finally {
      setIsConnecting(false);
    }
  };

  const addSuggestedAttendee = () => {
    if (!suggestedAttendeeEmail || !suggestedAttendeeEmail.includes('@')) return;
    const existing = value.attendees
      .split(/[,;\n]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (existing.includes(suggestedAttendeeEmail.trim().toLowerCase())) return;
    const next = value.attendees.trim()
      ? `${value.attendees.trim()}, ${suggestedAttendeeEmail.trim()}`
      : suggestedAttendeeEmail.trim();
    onChange({ ...value, attendees: next });
  };

  const isDarkSurface = variant === 'dark';

  const containerCls = isDarkSurface
    ? value.enabled
      ? 'bg-emerald-950/35 border-emerald-500/45'
      : 'bg-slate-800/50 border-slate-700/80'
    : value.enabled
    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-500/45'
    : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80';

  const inputCls = isDarkSurface
    ? 'w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500'
    : 'w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500';

  const labelCls = isDarkSurface
    ? 'block text-[10px] font-bold text-slate-300 mb-1'
    : 'block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1';

  return (
    <div className={`rounded-2xl border p-3 transition-all ${containerCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2.5 cursor-pointer select-none flex-1 min-w-0">
          <input
            type="checkbox"
            checked={value.enabled}
            onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
            className="w-4 h-4 accent-emerald-600 rounded shrink-0"
          />
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div
              className={`text-xs font-black flex items-center gap-1.5 flex-wrap ${
                isDarkSurface ? 'text-white' : 'text-slate-900 dark:text-white'
              }`}
            >
              <span>
                {isEn
                  ? 'Schedule Google Calendar + Meet with this item'
                  : 'جدولة اجتماع Google Calendar + رابط Meet مع الفتح'}
              </span>
              {isConnected && (
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  {connectedEmail ? connectedEmail.split('@')[0] : isEn ? 'Connected' : 'متصل'}
                </span>
              )}
            </div>
            <p
              className={`text-[10px] truncate ${
                isDarkSurface ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {isEn
                ? 'Automatically creates the Calendar event and attaches a Meet link upon saving.'
                : 'يتم إنشاء الحدث على التقويم وإرفاق رابط Google Meet تلقائياً فور الحفظ.'}
            </p>
          </div>
        </label>

        <button
          type="button"
          onClick={() => onChange({ ...value, enabled: !value.enabled })}
          className={`p-1.5 rounded-lg cursor-pointer transition ${
            isDarkSurface
              ? 'text-slate-400 hover:text-white'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
          aria-label={value.enabled ? 'Collapse meeting scheduler' : 'Expand meeting scheduler'}
        >
          {value.enabled ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {value.enabled && (
        <div
          className={`mt-3 pt-3 border-t space-y-3 ${
            isDarkSurface ? 'border-emerald-500/25' : 'border-emerald-200/80 dark:border-emerald-500/25'
          }`}
        >
          {!isConnected && (
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] font-bold text-amber-700 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  {isEn
                    ? 'Connect your Google account once to schedule this meeting on save.'
                    : 'اربط حساب Google مرة واحدة لإنشاء الاجتماع تلقائياً عند الحفظ.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleConnectGoogle()}
                disabled={isConnecting}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isConnecting && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{isEn ? 'Connect Google' : 'ربط حساب Google'}</span>
              </button>
            </div>
          )}

          {connectError && (
            <div className="text-[11px] font-bold text-rose-500 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{connectError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-12">
              <label className={labelCls}>
                {isEn ? 'Meeting Title (optional — auto-filled if blank)' : 'عنوان الاجتماع (اختياري — يُملأ تلقائياً إذا تُرك فارغاً)'}
              </label>
              <input
                type="text"
                value={value.title}
                onChange={(e) => onChange({ ...value, title: e.target.value })}
                placeholder={
                  defaultTitlePlaceholder ||
                  (isEn ? 'Follow-up meeting' : 'اجتماع متابعة...')
                }
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-4">
              <label className={labelCls}>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {isEn ? 'Date' : 'التاريخ'}
                </span>
              </label>
              <input
                type="date"
                value={value.date}
                onChange={(e) => onChange({ ...value, date: e.target.value })}
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-4">
              <label className={labelCls}>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {isEn ? 'Start Time' : 'من الساعة'}
                </span>
              </label>
              <input
                type="time"
                value={value.startTime}
                onChange={(e) => onChange({ ...value, startTime: e.target.value })}
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-4">
              <label className={labelCls}>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {isEn ? 'End Time' : 'إلى الساعة'}
                </span>
              </label>
              <input
                type="time"
                value={value.endTime}
                onChange={(e) => onChange({ ...value, endTime: e.target.value })}
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-12">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className={labelCls + ' mb-0'}>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    {isEn ? 'Invite Attendees (comma-separated emails)' : 'دعوة مشاركين (إيميلات مفصولة بفاصلة)'}
                  </span>
                </label>
                {suggestedAttendeeEmail && suggestedAttendeeEmail.includes('@') && (
                  <button
                    type="button"
                    onClick={addSuggestedAttendee}
                    className="text-[10px] font-bold text-emerald-600 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    + {suggestedAttendeeEmail}
                  </button>
                )}
              </div>
              <input
                type="text"
                dir="ltr"
                value={value.attendees}
                onChange={(e) => onChange({ ...value, attendees: e.target.value })}
                placeholder="team1@aman.eg, team2@aman.eg"
                className={inputCls}
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-[11px] font-bold cursor-pointer text-emerald-700 dark:text-emerald-300">
            <input
              type="checkbox"
              checked={value.addGoogleMeet}
              onChange={(e) => onChange({ ...value, addGoogleMeet: e.target.checked })}
              className="w-3.5 h-3.5 accent-emerald-600 rounded"
            />
            <Video className="w-3.5 h-3.5" />
            <span>
              {isEn ? 'Attach a Google Meet link automatically' : 'إنشاء وإرفاق رابط Google Meet تلقائياً'}
            </span>
          </label>
        </div>
      )}
    </div>
  );
};
