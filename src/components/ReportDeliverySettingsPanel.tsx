import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  MessageCircle,
  QrCode,
  CheckCircle2,
  Loader2,
  Lock,
  AlertCircle,
  Plus,
  Trash2,
  Save,
  Send,
  Clock,
  Power,
  RefreshCw,
  FileSpreadsheet,
} from 'lucide-react';
import { authFetch, isRateLimitPaused } from '../utils/authSession';
import { showToast } from '../utils/toast';

export interface WhatsAppPublicRecipient {
  id: string;
  label: string;
  phone: string;
  configured: boolean;
}

interface WhatsAppBridgeState {
  status: 'disconnected' | 'connecting' | 'qr' | 'connected' | 'error';
  qrDataUrl: string | null;
  phone: string;
  name: string;
  lastError: string;
  lastConnectedAt: string | null;
  hasSavedSession: boolean;
}

interface RecipientRow {
  id: string;
  label: string;
  phone: string;
}

interface NightlyScheduleState {
  enabled: boolean;
  time: string;
  lastRun: string | null;
  nextRun: string | null;
}

interface WeeklyScheduleState {
  enabled: boolean;
  dayOfWeek: number;
  time: string;
  lastRun: string | null;
  nextRun: string | null;
}

interface MonthlyScheduleState {
  enabled: boolean;
  dayOfMonth: number;
  time: string;
  lastRun: string | null;
  nextRun: string | null;
}

const ARABIC_WEEKDAYS = [
  { value: 0, label: 'الأحد' },
  { value: 1, label: 'الاثنين' },
  { value: 2, label: 'الثلاثاء' },
  { value: 3, label: 'الأربعاء' },
  { value: 4, label: 'الخميس' },
  { value: 5, label: 'الجمعة' },
  { value: 6, label: 'السبت' },
];

const MONTH_DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

interface ReportDeliverySettingsPanelProps {
  defaultRecipientEmail?: string;
  onRequestRelogin?: () => void;
  onStatusChange?: (status: {
    smtpConfigured: boolean;
    mobileConfigured: boolean;
    anyDeliveryConfigured: boolean;
    whatsappPhone?: string;
    whatsappRecipients?: WhatsAppPublicRecipient[];
  }) => void;
}

export const ReportDeliverySettingsPanel: React.FC<ReportDeliverySettingsPanelProps> = ({
  onRequestRelogin,
  onStatusChange,
}) => {
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [bridge, setBridge] = useState<WhatsAppBridgeState>({
    status: 'disconnected',
    qrDataUrl: null,
    phone: '',
    name: '',
    lastError: '',
    lastConnectedAt: null,
    hasSavedSession: false,
  });

  const [rows, setRows] = useState<RecipientRow[]>([
    { id: 'wa-1', label: 'رقمي', phone: '' },
  ]);
  const [scheduleEnabled, setScheduleEnabled] = useState(true);
  const [scheduleTime, setScheduleTime] = useState('21:00');
  const [scheduleMeta, setScheduleMeta] = useState<NightlyScheduleState | null>(null);

  const [weeklyEnabled, setWeeklyEnabled] = useState(true);
  const [weeklyDay, setWeeklyDay] = useState(0);
  const [weeklyTime, setWeeklyTime] = useState('09:00');
  const [weeklyMeta, setWeeklyMeta] = useState<WeeklyScheduleState | null>(null);

  const [monthlyEnabled, setMonthlyEnabled] = useState(true);
  const [monthlyDay, setMonthlyDay] = useState(1);
  const [monthlyTime, setMonthlyTime] = useState('10:00');
  const [monthlyMeta, setMonthlyMeta] = useState<MonthlyScheduleState | null>(null);

  const [startingQr, setStartingQr] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendingNow, setSendingNow] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);

  const onStatusChangeRef = useRef(onStatusChange);
  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  const notifyParent = useCallback(
    (publicDelivery: any, currentBridge?: WhatsAppBridgeState, list?: RecipientRow[]) => {
      if (!onStatusChangeRef.current) return;
      const connected = currentBridge?.status === 'connected';
      const recipientsOut: WhatsAppPublicRecipient[] = (list || []).map((r) => ({
        id: r.id,
        label: r.label || '',
        phone: r.phone,
        configured: Boolean(connected),
      }));
      onStatusChangeRef.current({
        smtpConfigured: Boolean(publicDelivery?.smtp?.configured),
        mobileConfigured: Boolean(
          connected ||
            publicDelivery?.telegram?.configured ||
            publicDelivery?.ntfy?.configured ||
            publicDelivery?.whatsapp?.configured
        ),
        anyDeliveryConfigured: Boolean(connected || publicDelivery?.anyConfigured),
        whatsappPhone: currentBridge?.phone || publicDelivery?.whatsapp?.phone || recipientsOut[0]?.phone || '',
        whatsappRecipients: recipientsOut,
      });
    },
    []
  );

  const applyStatusResponse = useCallback(
    (data: any, overwriteForm = false) => {
      const nextBridge: WhatsAppBridgeState = data?.bridge || {
        status: 'disconnected',
        qrDataUrl: null,
        phone: '',
        name: '',
        lastError: '',
        lastConnectedAt: null,
        hasSavedSession: false,
      };
      setBridge(nextBridge);

      const serverRecipients: RecipientRow[] = Array.isArray(data?.recipients)
        ? data.recipients.map((r: any, idx: number) => ({
            id: String(r?.id || `wa-${idx + 1}`),
            label: String(r?.label || ''),
            phone: String(r?.phone || ''),
          }))
        : [];

      if (overwriteForm) {
        setRows(
          serverRecipients.length > 0
            ? serverRecipients
            : [{ id: `wa-${Date.now()}`, label: 'رقمي', phone: '' }]
        );
        if (data?.nightlySchedule) {
          setScheduleEnabled(Boolean(data.nightlySchedule.enabled));
          setScheduleTime(String(data.nightlySchedule.time || '21:00'));
          setScheduleMeta(data.nightlySchedule);
        }
        if (data?.weeklySchedule) {
          setWeeklyEnabled(Boolean(data.weeklySchedule.enabled));
          setWeeklyDay(Number(data.weeklySchedule.dayOfWeek ?? 0));
          setWeeklyTime(String(data.weeklySchedule.time || '09:00'));
          setWeeklyMeta(data.weeklySchedule);
        }
        if (data?.monthlySchedule) {
          setMonthlyEnabled(Boolean(data.monthlySchedule.enabled));
          setMonthlyDay(Number(data.monthlySchedule.dayOfMonth ?? 1));
          setMonthlyTime(String(data.monthlySchedule.time || '10:00'));
          setMonthlyMeta(data.monthlySchedule);
        }
      }

      notifyParent(data?.publicDelivery, nextBridge, overwriteForm ? serverRecipients : undefined);
    },
    [notifyParent]
  );

  const fetchStatus = useCallback(
    async (overwriteForm = true) => {
      if (isRateLimitPaused()) {
        setLoadError('تم إيقاف الطلبات مؤقتاً — انتظر ثوانٍ ثم اضغط إعادة المحاولة.');
        setLoading(false);
        return;
      }
      if (overwriteForm) {
        setLoading(true);
        setLoadError(null);
        setUnauthenticated(false);
        setForbidden(false);
      }
      try {
        const res = await authFetch('/api/whatsapp-link/status');
        if (res.status === 401) {
          setUnauthenticated(true);
          return;
        }
        if (res.status === 403) {
          setForbidden(true);
          return;
        }
        const data = await res.json().catch(() => null);
        if (!res.ok || data?.status !== 'ok') {
          if (overwriteForm) {
            setLoadError(data?.error || 'تعذر تحميل حالة ربط الواتساب.');
          }
          return;
        }
        applyStatusResponse(data, overwriteForm);
      } catch {
        if (overwriteForm) {
          setLoadError('تعذر الاتصال بالخادم.');
        }
      } finally {
        if (overwriteForm) setLoading(false);
      }
    },
    [applyStatusResponse]
  );

  useEffect(() => {
    void fetchStatus(true);
  }, [fetchStatus]);

  // Poll automatically ONLY while waiting for QR scan / connecting
  useEffect(() => {
    if (unauthenticated || forbidden) return;
    if (bridge.status !== 'connecting' && bridge.status !== 'qr') return;
    const timer = setInterval(() => {
      void fetchStatus(false);
    }, 2500);
    return () => clearInterval(timer);
  }, [bridge.status, unauthenticated, forbidden, fetchStatus]);

  const handleStartQr = async () => {
    setStartingQr(true);
    try {
      const res = await authFetch('/api/whatsapp-link/start', { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.bridge) {
        showToast(data?.error || 'تعذر توليد كود QR للربط.', 'error');
        return;
      }
      setBridge(data.bridge);
      notifyParent(data.publicDelivery, data.bridge, rows);
      if (data.bridge.status === 'connected') {
        showToast('تم ربط الواتساب بنجاح!', 'success');
      } else if (data.bridge.qrDataUrl) {
        showToast('امسح كود QR من واتساب على موبايلك الآن.', 'info');
      }
    } catch {
      showToast('تعذر الاتصال بالخادم لبدء الربط.', 'error');
    } finally {
      setStartingQr(false);
    }
  };

  const handleLogoutWhatsApp = async () => {
    setLoggingOut(true);
    try {
      const res = await authFetch('/api/whatsapp-link/logout', { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.bridge) {
        showToast(data?.error || 'تعذر فصل الربط.', 'error');
        return;
      }
      setBridge(data.bridge);
      notifyParent(data.publicDelivery, data.bridge, rows);
      showToast('تم فصل الواتساب. يمكنك ربطه مجدداً في أي وقت.', 'info');
    } catch {
      showToast('تعذر الاتصال بالخادم.', 'error');
    } finally {
      setLoggingOut(false);
    }
  };

  const handleSaveSchedule = async () => {
    setSaving(true);
    try {
      const cleanRows = rows
        .filter((r) => r.phone.trim().length > 0)
        .map((r) => ({ id: r.id, label: r.label.trim(), phone: r.phone.trim() }));
      const res = await authFetch('/api/whatsapp-link/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: scheduleEnabled,
          time: scheduleTime,
          weekly: {
            enabled: weeklyEnabled,
            dayOfWeek: weeklyDay,
            time: weeklyTime,
          },
          monthly: {
            enabled: monthlyEnabled,
            dayOfMonth: monthlyDay,
            time: monthlyTime,
          },
          recipients: cleanRows,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status !== 'ok') {
        showToast(data?.error || 'تعذر حفظ الإعدادات.', 'error');
        return;
      }
      const savedRows: RecipientRow[] = Array.isArray(data.recipients)
        ? data.recipients.map((r: any) => ({ id: r.id, label: r.label || '', phone: r.phone }))
        : [];
      setRows(savedRows.length > 0 ? savedRows : [{ id: `wa-${Date.now()}`, label: 'رقمي', phone: '' }]);
      if (data.nightlySchedule) setScheduleMeta(data.nightlySchedule);
      if (data.weeklySchedule) setWeeklyMeta(data.weeklySchedule);
      if (data.monthlySchedule) setMonthlyMeta(data.monthlySchedule);
      notifyParent(data.publicDelivery, bridge, savedRows);
      showToast(data.message || 'تم حفظ المواعيد والأرقام بنجاح!', 'success');
    } catch {
      showToast('تعذر الاتصال بالخادم لحفظ الإعدادات.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSendNow = async () => {
    setSendingNow(true);
    try {
      const res = await authFetch('/api/whatsapp-link/send-now', { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status !== 'ok') {
        showToast(data?.error || 'تعذر إرسال التقرير على الواتساب.', 'error');
        return;
      }
      showToast(data.message || 'تم إرسال التقرير على الواتساب بنجاح!', 'success');
    } catch {
      showToast('تعذر الاتصال بالخادم لإرسال التقرير.', 'error');
    } finally {
      setSendingNow(false);
    }
  };

  const handleDownloadExcel = async () => {
    setDownloadingExcel(true);
    try {
      const res = await authFetch('/api/whatsapp-link/export-excel');
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        showToast(data?.error || 'تعذر تجهيز ملف Excel حالياً.', 'error');
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const match = cd.match(/filename="([^"]+)"/i);
      const fileName = match?.[1] || `daily-tickets-report-${new Date().toISOString().slice(0, 10)}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('تم تحميل شيت Excel للتقرير اليومي بنجاح!', 'success');
    } catch {
      showToast('تعذر الاتصال بالخادم لتحميل الشيت.', 'error');
    } finally {
      setDownloadingExcel(false);
    }
  };

  if (loading) {
    return (
      <div
        id="report-delivery-settings"
        className="p-6 rounded-3xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 flex items-center justify-center gap-2.5 text-sm font-bold text-slate-600 dark:text-slate-300"
      >
        <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
        <span>جارٍ تحميل حالة ربط الواتساب...</span>
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div
        id="report-delivery-settings"
        className="p-5 rounded-3xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/80 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 text-sm font-bold text-amber-900 dark:text-amber-100">
          <Lock className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>سجّل دخولك بحساب المدير (Admin) لعرض كود QR وربط الواتساب.</span>
        </div>
        <div className="flex items-center gap-2">
          {onRequestRelogin && (
            <button
              type="button"
              onClick={onRequestRelogin}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black cursor-pointer"
            >
              تسجيل الدخول
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchStatus(true)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-xs font-bold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div
        id="report-delivery-settings"
        className="p-5 rounded-3xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/70 flex items-center gap-2.5 text-sm font-bold text-rose-700 dark:text-rose-200"
      >
        <Lock className="w-5 h-5 shrink-0" />
        <span>ربط الواتساب التلقائي متاح لحساب المدير (Admin) فقط.</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        id="report-delivery-settings"
        className="p-5 rounded-3xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/70 flex flex-wrap items-center justify-between gap-3 text-sm font-bold text-rose-700 dark:text-rose-200"
      >
        <div className="flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{loadError}</span>
        </div>
        <button
          type="button"
          onClick={() => void fetchStatus(true)}
          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  const isConnected = bridge.status === 'connected';
  const isWaitingQr = bridge.status === 'qr' && Boolean(bridge.qrDataUrl);
  const isConnecting = bridge.status === 'connecting';

  return (
    <div
      id="report-delivery-settings"
      className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700/80 shadow-sm overflow-hidden"
    >
      {/* Clean Header */}
      <div className="p-5 border-b border-slate-100 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              isConnected
                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70'
            }`}
          >
            <MessageCircle className="w-6 h-6" />
          </div>
          <div>
            <h4 className="font-black text-base text-slate-900 dark:text-white">
              ربط الواتساب بكود QR والإرسال اليومي التلقائي
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              امسح الكود مرة واحدة من موبايلك، حدّد الوقت، والنظام هيبعت التقرير كل يوم لوحده.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black border ${
            isConnected
              ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
              : isWaitingQr || isConnecting
              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
              : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isConnected
                ? 'bg-emerald-500'
                : isWaitingQr || isConnecting
                ? 'bg-amber-500 animate-pulse'
                : 'bg-slate-400'
            }`}
          />
          <span>
            {isConnected
              ? 'متصل وجاهز'
              : isWaitingQr
              ? 'في انتظار مسح الكود'
              : isConnecting
              ? 'جارٍ التحضير...'
              : 'غير مربوط'}
          </span>
        </span>
      </div>

      <div className="p-5 sm:p-6 space-y-6">
        {/* STEP 1: QR Code Linking */}
        <div className="p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                1
              </span>
              <h5 className="font-black text-sm text-slate-900 dark:text-white">
                اربط واتسابك بكود QR (مرة واحدة فقط)
              </h5>
            </div>

            {isConnected && (
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void handleLogoutWhatsApp()}
                className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {loggingOut ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" />}
                <span>فصل الربط</span>
              </button>
            )}
          </div>

          {bridge.lastError && !isConnected && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{bridge.lastError}</span>
            </div>
          )}

          {isConnected ? (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <div className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                    تم ربط الواتساب بنجاح!
                  </div>
                  <div className="text-xs text-emerald-800/90 dark:text-emerald-300/90 font-mono mt-0.5" dir="ltr">
                    {bridge.phone ? `+${bridge.phone}` : 'متصل'}{bridge.name ? ` — ${bridge.name}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={sendingNow}
                onClick={() => void handleSendNow()}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-sm"
              >
                {sendingNow ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>إرسال التقرير الآن للتجربة</span>
              </button>
            </div>
          ) : isWaitingQr && bridge.qrDataUrl ? (
            <div className="flex flex-col md:flex-row items-center gap-6">
              <div className="p-3 bg-white rounded-2xl border-2 border-emerald-400 shadow-lg shrink-0">
                <img
                  src={bridge.qrDataUrl}
                  alt="WhatsApp QR Code"
                  className="w-56 h-56 sm:w-64 sm:h-64 block"
                />
              </div>
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                <div className="font-black text-base text-slate-900 dark:text-white">
                  امسح الكود ده من موبايلك زي واتساب ويب:
                </div>
                <ol className="space-y-2 text-xs sm:text-sm list-decimal list-inside font-semibold">
                  <li>افتح تطبيق <strong>واتساب</strong> على موبايلك</li>
                  <li>ادخل على <strong>الأجهزة المرتبطة (Linked Devices)</strong></li>
                  <li>اضغط <strong>ربط جهاز (Link a Device)</strong></li>
                  <li>وجّه الكاميرا على الكود الموجود هنا</li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>يتحدث تلقائياً بمجرد المسح...</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleStartQr()}
                    className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>تحديث الكود</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold">
                اضغط الزرار عشان يظهر لك كود QR، امسحه بكاميرا واتساب من موبايلك ومش هتحتاج أي كلمات مرور أو مفاتيح.
              </p>
              <button
                type="button"
                disabled={startingQr || isConnecting}
                onClick={() => void handleStartQr()}
                className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-black flex items-center gap-2 cursor-pointer shadow-md shadow-emerald-600/25 shrink-0"
              >
                {startingQr || isConnecting ? (
                  <Loader2 className="w-4.5 h-4.5 animate-spin" />
                ) : (
                  <QrCode className="w-4.5 h-4.5" />
                )}
                <span>{isConnecting ? 'جارٍ تحضير كود QR...' : 'إظهار كود QR للربط'}</span>
              </button>
            </div>
          )}
        </div>

        {/* STEP 2: Recipient Mobile Numbers (Zero API keys!) */}
        <div className="p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                2
              </span>
              <h5 className="font-black text-sm text-slate-900 dark:text-white">
                الأرقام اللي هيوصلها التقرير كل يوم
              </h5>
            </div>
            <button
              type="button"
              onClick={() => {
                if (rows.length >= 20) {
                  showToast('الحد الأقصى 20 رقماً.', 'warning');
                  return;
                }
                setRows((prev) => [...prev, { id: `wa-${Date.now()}-${prev.length + 1}`, label: '', phone: '' }]);
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 text-xs font-black flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة رقم آخر</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            اكتب الرقم عادي (مثال: <span className="font-mono">01012345678</span> أو <span className="font-mono">201012345678</span>). لو سبته فاضي التقرير هيوصل تلقائياً على نفس رقم الواتساب اللي ربطته.
          </p>

          <div className="space-y-2">
            {rows.map((row, idx) => (
              <div
                key={row.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <div className="sm:col-span-5">
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((item) => (item.id === row.id ? { ...item, label: e.target.value } : item))
                      )
                    }
                    placeholder={`الاسم (مثال: رقمي / المدير)`}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
                <div className="sm:col-span-6">
                  <input
                    type="tel"
                    dir="ltr"
                    value={row.phone}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((item) => (item.id === row.id ? { ...item, phone: e.target.value } : item))
                      )
                    }
                    placeholder="01012345678"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) =>
                        prev.length > 1
                          ? prev.filter((item) => item.id !== row.id)
                          : [{ id: `wa-${Date.now()}`, label: 'رقمي', phone: '' }]
                      )
                    }
                    className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                    title="حذف الرقم"
                    aria-label={`حذف رقم ${idx + 1}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* STEP 3: Daily, Weekly & Monthly Automatic Schedules */}
        <div className="p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 space-y-4">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
              3
            </span>
            <h5 className="font-black text-sm text-slate-900 dark:text-white">
              حدّد مواعيد الإرسال التلقائي (اليومي / الأسبوعي / الشهري)
            </h5>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Daily Schedule */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/90 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  التقرير اليومي
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={scheduleEnabled}
                    onChange={(e) => setScheduleEnabled(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {scheduleEnabled ? 'مفعّل' : 'متوقف'}
                  </span>
                </label>
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">الساعة:</span>
                <input
                  type="time"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                  className="bg-transparent font-mono text-sm font-black text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  dir="ltr"
                />
              </div>
              {scheduleMeta?.nextRun && scheduleEnabled && (
                <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  القادم: {new Date(scheduleMeta.nextRun).toLocaleString('ar-EG')}
                </div>
              )}
            </div>

            {/* Weekly Schedule */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/90 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  التقرير الأسبوعي
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={weeklyEnabled}
                    onChange={(e) => setWeeklyEnabled(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 cursor-pointer"
                  />
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {weeklyEnabled ? 'مفعّل' : 'متوقف'}
                  </span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={weeklyDay}
                  onChange={(e) => setWeeklyDay(Number(e.target.value))}
                  aria-label="يوم التقرير الأسبوعي"
                  className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40 cursor-pointer"
                >
                  {ARABIC_WEEKDAYS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={weeklyTime}
                  onChange={(e) => setWeeklyTime(e.target.value)}
                  aria-label="وقت التقرير الأسبوعي"
                  className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs font-black text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40 cursor-pointer"
                  dir="ltr"
                />
              </div>
              {weeklyMeta?.nextRun && weeklyEnabled && (
                <div className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                  القادم: {new Date(weeklyMeta.nextRun).toLocaleString('ar-EG')}
                </div>
              )}
            </div>

            {/* Monthly Schedule */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/90 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  التقرير الشهري
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={monthlyEnabled}
                    onChange={(e) => setMonthlyEnabled(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600 cursor-pointer"
                  />
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {monthlyEnabled ? 'مفعّل' : 'متوقف'}
                  </span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={monthlyDay}
                  onChange={(e) => setMonthlyDay(Number(e.target.value))}
                  aria-label="يوم الشهر للتقرير الشهري"
                  className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer"
                >
                  {MONTH_DAYS.map((day) => (
                    <option key={day} value={day}>
                      يوم {day}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={monthlyTime}
                  onChange={(e) => setMonthlyTime(e.target.value)}
                  aria-label="وقت التقرير الشهري"
                  className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs font-black text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer"
                  dir="ltr"
                />
              </div>
              {monthlyMeta?.nextRun && monthlyEnabled && (
                <div className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                  القادم: {new Date(monthlyMeta.nextRun).toLocaleString('ar-EG')}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveSchedule()}
              className="px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer shadow-sm"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>حفظ وتفعيل كل المواعيد</span>
            </button>

            <button
              type="button"
              disabled={sendingNow || !isConnected}
              onClick={() => void handleSendNow()}
              className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer"
              title={!isConnected ? 'اربط الواتساب بمسح كود QR أولاً' : 'إرسال التقرير المنظم وشيت Excel الآن على الواتساب'}
            >
              {sendingNow ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>إرسال الآن للتجربة</span>
            </button>

            <button
              type="button"
              disabled={downloadingExcel}
              onClick={() => void handleDownloadExcel()}
              className="px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 disabled:opacity-50 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer"
              title="تحميل نسخة Excel من التقرير اليومي الآن للمعاينة"
            >
              {downloadingExcel ? (
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>تحميل الشيت (Excel)</span>
            </button>
          </div>

          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            يصل التقرير في مواعيده على الواتساب كرسالة تنفيذية منظمة + ملف Excel مرفق يحتوي على 5 أوراق:{' '}
            <span className="font-black text-slate-800 dark:text-slate-100">
              الملخص التنفيذي • المتبقية المفتوحة • المغلقة اليوم • المفتوحة اليوم • كل السجل
            </span>
          </p>
        </div>
      </div>
    </div>
  );
};
