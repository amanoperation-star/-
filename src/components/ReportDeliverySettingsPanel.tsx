import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Mail,
  Send,
  Smartphone,
  BellRing,
  CheckCircle2,
  ShieldCheck,
  Save,
  Trash2,
  Loader2,
  Lock,
  AlertCircle,
  Eye,
  EyeOff,
  MessageCircle,
  Plus,
} from 'lucide-react';
import { authFetch, isRateLimitPaused } from '../utils/authSession';
import { showToast } from '../utils/toast';

export interface PublicDeliveryStatus {
  smtp: {
    host: string;
    port: number;
    user: string;
    from: string;
    hasPass: boolean;
    configured: boolean;
  };
  telegram: {
    chatId: string;
    hasBotToken: boolean;
    configured: boolean;
  };
  ntfy: {
    serverUrl: string;
    hasTopic: boolean;
    topicMasked: string;
    configured: boolean;
  };
  whatsapp: {
    phone: string;
    hasApiKey: boolean;
    configured: boolean;
    recipients: Array<{
      id: string;
      label: string;
      phone: string;
      hasApiKey: boolean;
      configured: boolean;
    }>;
  };
  anyConfigured: boolean;
}

export interface WhatsAppPublicRecipient {
  id: string;
  label: string;
  phone: string;
  configured: boolean;
}

interface WhatsAppRecipientDraft {
  id: string;
  label: string;
  phone: string;
  apiKey: string;
  hasApiKey: boolean;
  configured: boolean;
  showKey: boolean;
  isNew?: boolean;
}

interface ReportDeliverySettingsPanelProps {
  defaultRecipientEmail?: string;
  onStatusChange?: (status: {
    smtpConfigured: boolean;
    mobileConfigured: boolean;
    anyDeliveryConfigured: boolean;
    whatsappPhone?: string;
    whatsappRecipients?: WhatsAppPublicRecipient[];
  }) => void;
}

type ChannelTab = 'whatsapp' | 'ntfy' | 'telegram' | 'smtp';

export const ReportDeliverySettingsPanel: React.FC<ReportDeliverySettingsPanelProps> = ({
  defaultRecipientEmail = 'mohamedrabas520@gmail.com',
  onStatusChange,
}) => {
  const [activeTab, setActiveTab] = useState<ChannelTab>('whatsapp');
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [config, setConfig] = useState<PublicDeliveryStatus | null>(null);

  // SMTP form state (password is strictly write-only)
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState(defaultRecipientEmail);
  const [smtpFrom, setSmtpFrom] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [smtpTestRecipient, setSmtpTestRecipient] = useState(defaultRecipientEmail);

  // Telegram form state (bot token is strictly write-only)
  const [telegramChatId, setTelegramChatId] = useState('');
  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [showTelegramToken, setShowTelegramToken] = useState(false);

  // ntfy form state (topic is strictly write-only)
  const [ntfyServerUrl, setNtfyServerUrl] = useState('https://ntfy.sh');
  const [ntfyTopic, setNtfyTopic] = useState('');
  const [showNtfyTopic, setShowNtfyTopic] = useState(false);

  // Keep latest onStatusChange callback in a ref so fetching never loops when parent passes an inline function
  const onStatusChangeRef = useRef(onStatusChange);
  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  // WhatsApp multi-recipient form state (API keys are strictly write-only)
  const [waDrafts, setWaDrafts] = useState<WhatsAppRecipientDraft[]>([
    {
      id: 'wa-initial-1',
      label: 'رقمي الأساسي',
      phone: '',
      apiKey: '',
      hasApiKey: false,
      configured: false,
      showKey: false,
      isNew: true,
    },
  ]);
  const [testingWaId, setTestingWaId] = useState<string | null>(null);

  const [savingChannel, setSavingChannel] = useState<string | null>(null);
  const [testingChannel, setTestingChannel] = useState<ChannelTab | null>(null);

  const applyPublicConfig = useCallback(
    (next: PublicDeliveryStatus) => {
      setConfig(next);
      setSmtpHost(next.smtp.host || 'smtp.gmail.com');
      setSmtpPort(String(next.smtp.port || 587));
      setSmtpUser(next.smtp.user || defaultRecipientEmail);
      setSmtpFrom(next.smtp.from || '');
      setTelegramChatId(next.telegram.chatId || '');
      setNtfyServerUrl(next.ntfy.serverUrl || 'https://ntfy.sh');
      const serverWaList = Array.isArray(next.whatsapp?.recipients)
        ? next.whatsapp.recipients
        : next.whatsapp?.phone
        ? [
            {
              id: 'wa-default',
              label: '',
              phone: next.whatsapp.phone,
              hasApiKey: Boolean(next.whatsapp.hasApiKey),
              configured: Boolean(next.whatsapp.configured),
            },
          ]
        : [];
      setWaDrafts(
        serverWaList.length > 0
          ? serverWaList.map((r) => ({
              id: r.id,
              label: r.label || '',
              phone: r.phone || '',
              apiKey: '',
              hasApiKey: Boolean(r.hasApiKey),
              configured: Boolean(r.configured),
              showKey: false,
            }))
          : [
              {
                id: `wa-${Date.now()}`,
                label: 'رقمي الأساسي',
                phone: '',
                apiKey: '',
                hasApiKey: false,
                configured: false,
                showKey: false,
                isNew: true,
              },
            ]
      );
      if (onStatusChangeRef.current) {
        onStatusChangeRef.current({
          smtpConfigured: Boolean(next.smtp.configured),
          mobileConfigured: Boolean(
            next.telegram.configured || next.ntfy.configured || next.whatsapp?.configured
          ),
          anyDeliveryConfigured: Boolean(next.anyConfigured),
          whatsappPhone: serverWaList[0]?.phone || '',
          whatsappRecipients: serverWaList.map((r) => ({
            id: r.id,
            label: r.label || '',
            phone: r.phone,
            configured: Boolean(r.configured),
          })),
        });
      }
    },
    [defaultRecipientEmail]
  );

  const fetchConfig = useCallback(async () => {
    if (isRateLimitPaused()) {
      setLoadError('تم إيقاف الطلبات مؤقتاً بسبب كثرة المحاولات — انتظر لحظات ثم اضغط إعادة المحاولة.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    setUnauthenticated(false);
    setForbidden(false);
    try {
      const res = await authFetch('/api/report-delivery-config');
      if (res.status === 401) {
        setUnauthenticated(true);
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.config) {
        setLoadError(data?.error || 'تعذر تحميل إعدادات قنوات الإرسال.');
        return;
      }
      applyPublicConfig(data.config);
    } catch {
      setLoadError('تعذر الاتصال بالخادم لتحميل إعدادات الإرسال.');
    } finally {
      setLoading(false);
    }
  }, [applyPublicConfig]);

  useEffect(() => {
    void fetchConfig();
  }, [fetchConfig]);

  const submitConfigUpdate = async (
    channelKey: string,
    payload: Record<string, unknown>,
    successMsg: string,
    clearFields?: () => void
  ) => {
    setSavingChannel(channelKey);
    try {
      const res = await authFetch('/api/report-delivery-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 403) {
        setForbidden(true);
        showToast(data?.error || 'هذه الإعدادات متاحة للمدير (Admin) فقط.', 'warning');
        return;
      }
      if (!res.ok || !data?.config) {
        showToast(data?.error || 'تعذر حفظ الإعدادات.', 'error');
        return;
      }
      applyPublicConfig(data.config);
      if (clearFields) clearFields();
      showToast(successMsg, 'success');
    } catch {
      showToast('تعذر الاتصال بالخادم لحفظ الإعدادات.', 'error');
    } finally {
      setSavingChannel(null);
    }
  };

  const handleTestChannel = async (channel: ChannelTab, recipientId?: string) => {
    if (channel === 'whatsapp' && recipientId) {
      setTestingWaId(recipientId);
    } else {
      setTestingChannel(channel);
    }
    try {
      const body: Record<string, string> = { channel };
      if (channel === 'smtp' && smtpTestRecipient.trim()) {
        body.recipient = smtpTestRecipient.trim();
      }
      if (channel === 'whatsapp' && recipientId) {
        body.recipientId = recipientId;
      }
      const res = await authFetch('/api/report-delivery-config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status !== 'ok') {
        showToast(data?.error || 'فشل إرسال رسالة الاختبار.', 'error');
        return;
      }
      showToast(data.message || 'تم إرسال رسالة الاختبار بنجاح!', 'success');
    } catch {
      showToast('تعذر الاتصال بالخادم لاختبار الإرسال.', 'error');
    } finally {
      setTestingChannel(null);
      setTestingWaId(null);
    }
  };

  const handleSaveWhatsAppList = (overrideDrafts?: WhatsAppRecipientDraft[], customMsg?: string) => {
    const list = overrideDrafts ?? waDrafts;
    const payload = list
      .filter((r) => r.phone.trim().length > 0)
      .map((r) => ({
        id: r.id,
        label: r.label.trim(),
        phone: r.phone.trim(),
        ...(r.apiKey.trim() ? { apiKey: r.apiKey.trim() } : {}),
      }));
    return submitConfigUpdate(
      'whatsapp',
      { whatsappRecipients: payload },
      customMsg || `تم حفظ ${payload.length} رقم واتساب على الخادم بنجاح!`
    );
  };

  const handleClearSingleWaKey = (id: string) => {
    const payload = waDrafts
      .filter((r) => r.phone.trim().length > 0)
      .map((r) => ({
        id: r.id,
        label: r.label.trim(),
        phone: r.phone.trim(),
        ...(r.id === id ? { clearApiKey: true } : {}),
      }));
    return submitConfigUpdate(
      `whatsapp-clear-${id}`,
      { whatsappRecipients: payload },
      'تم مسح مفتاح CallMeBot لهذا الرقم.'
    );
  };

  const handleAddWaRow = () => {
    if (waDrafts.length >= 20) {
      showToast('الحد الأقصى 20 رقم واتساب.', 'warning');
      return;
    }
    setWaDrafts((prev) => [
      ...prev,
      {
        id: `wa-${Date.now()}-${prev.length + 1}`,
        label: '',
        phone: '',
        apiKey: '',
        hasApiKey: false,
        configured: false,
        showKey: false,
        isNew: true,
      },
    ]);
  };

  if (loading) {
    return (
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80 flex items-center gap-2.5 text-xs font-bold text-slate-600 dark:text-slate-300">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
        <span>جارٍ تحميل إعدادات البريد وإشعارات الموبايل...</span>
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 flex items-center gap-2.5 text-xs font-bold text-amber-800 dark:text-amber-200">
        <Lock className="w-4 h-4 shrink-0" />
        <span>يرجى تسجيل الدخول بحساب المدير (Admin) لإدارة إعدادات SMTP وإشعارات الموبايل.</span>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex items-center gap-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
        <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
        <span>إعدادات قنوات الإرسال الليلي (WhatsApp / ntfy / Telegram / SMTP) متاحة لحساب المدير (Admin) فقط لحماية بيانات الاتصال.</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/70 flex flex-wrap items-center justify-between gap-2.5 text-xs font-bold text-rose-700 dark:text-rose-200">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
        <button
          type="button"
          onClick={() => void fetchConfig()}
          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black cursor-pointer"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700/80 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/80 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Smartphone className="w-4.5 h-4.5" />
          </div>
          <div>
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
              إعدادات الإرسال الليلي والموبايل (WhatsApp • ntfy • Telegram • SMTP)
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              تُحفظ كلمات المرور والمفاتيح على الخادم فقط ولا تُعرض مجدداً ولا تُخزن في المتصفح.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
          <Lock className="w-3 h-3" />
          <span>Admin فقط • آمن على الخادم</span>
        </span>
      </div>

      {/* Channel Switcher Tabs */}
      <div className="px-4 sm:px-5 pt-3.5 pb-0 flex flex-wrap gap-2 border-b border-slate-100 dark:border-slate-700/70">
        <button
          type="button"
          onClick={() => setActiveTab('whatsapp')}
          className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition flex items-center gap-1.5 border-b-2 cursor-pointer ${
            activeTab === 'whatsapp'
              ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>واتساب للموبايل</span>
          {config?.whatsapp?.configured && (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ntfy')}
          className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition flex items-center gap-1.5 border-b-2 cursor-pointer ${
            activeTab === 'ntfy'
              ? 'border-teal-500 text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <BellRing className="w-3.5 h-3.5" />
          <span>ntfy</span>
          {config?.ntfy.configured && (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('telegram')}
          className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition flex items-center gap-1.5 border-b-2 cursor-pointer ${
            activeTab === 'telegram'
              ? 'border-sky-500 text-sky-700 dark:text-sky-300 bg-sky-50/70 dark:bg-sky-950/30'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>Telegram للموبايل</span>
          {config?.telegram.configured && (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('smtp')}
          className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition flex items-center gap-1.5 border-b-2 cursor-pointer ${
            activeTab === 'smtp'
              ? 'border-indigo-500 text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/30'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>البريد الإلكتروني (SMTP)</span>
          {config?.smtp.configured && (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          )}
        </button>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* 0. WhatsApp (Multi-recipient) */}
        {activeTab === 'whatsapp' && (
          <div className="space-y-4">
            <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed space-y-1">
              <div>
                <strong>يمكنك إضافة أكثر من رقم واتساب (حتى 20 رقماً):</strong>
              </div>
              <div>
                • <strong>مشاركة فورية:</strong> أضف الأرقام مع كود الدولة (مثال لمصر: <span className="font-mono">201012345678</span>) واضغط <strong>حفظ</strong>، وسيعرض لك زر <strong>واتساب الآن</strong> قائمة بكل الأرقام لتختار أي رقم وترسل له التقرير بضغطة واحدة.
              </div>
              <div>
                • <strong>إرسال ليلي تلقائي لجميع الأرقام:</strong> من كل موبايل يريد استلام التقرير تلقائياً، احفظ رقم <span className="font-mono">+34 644 51 95 23</span> وأرسل له <span className="font-mono">I allow callmebot to send me messages</span> وضع الـ <strong>API Key</strong> الخاص بكل رقم في صفه.
              </div>
            </div>

            <div className="space-y-2.5">
              {waDrafts.map((row, idx) => (
                <div
                  key={row.id}
                  className="p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px] font-black text-slate-700 dark:text-slate-200">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[10px] font-mono">
                        {idx + 1}
                      </span>
                      <span>{row.label || `رقم واتساب ${idx + 1}`}</span>
                      {row.configured && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>مفعّل تلقائياً</span>
                        </span>
                      )}
                      {!row.configured && row.phone.trim() && !row.isNew && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          مشاركة فورية فقط
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {row.configured && (
                        <button
                          type="button"
                          disabled={testingWaId !== null || testingChannel !== null}
                          onClick={() => handleTestChannel('whatsapp', row.id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 disabled:opacity-50 text-white dark:text-slate-900 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                        >
                          {testingWaId === row.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <MessageCircle className="w-3 h-3" />
                          )}
                          <span>اختبار هذا الرقم</span>
                        </button>
                      )}

                      {row.hasApiKey && (
                        <button
                          type="button"
                          disabled={savingChannel !== null}
                          onClick={() => handleClearSingleWaKey(row.id)}
                          className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70 text-[10px] font-bold cursor-pointer"
                          title="مسح مفتاح CallMeBot لهذا الرقم"
                        >
                          مسح المفتاح
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setWaDrafts((prev) =>
                            prev.length > 1
                              ? prev.filter((item) => item.id !== row.id)
                              : [
                                  {
                                    id: `wa-${Date.now()}`,
                                    label: '',
                                    phone: '',
                                    apiKey: '',
                                    hasApiKey: false,
                                    configured: false,
                                    showKey: false,
                                    isNew: true,
                                  },
                                ]
                          )
                        }
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        title="حذف هذا الرقم"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block">
                        الاسم / الوصف (اختياري)
                      </label>
                      <input
                        type="text"
                        value={row.label}
                        onChange={(e) =>
                          setWaDrafts((prev) =>
                            prev.map((item) =>
                              item.id === row.id ? { ...item, label: e.target.value } : item
                            )
                          )
                        }
                        placeholder="مثال: موبايلي / مدير الدعم"
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block">
                        رقم الواتساب مع كود الدولة
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={row.phone}
                        onChange={(e) =>
                          setWaDrafts((prev) =>
                            prev.map((item) =>
                              item.id === row.id ? { ...item, phone: e.target.value } : item
                            )
                          )
                        }
                        placeholder="201012345678"
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block">
                        CallMeBot API Key {row.hasApiKey ? '(محفوظ ✓)' : '(اختياري للتلقائي)'}
                      </label>
                      <div className="relative">
                        <input
                          type={row.showKey ? 'text' : 'password'}
                          dir="ltr"
                          autoComplete="off"
                          value={row.apiKey}
                          onChange={(e) =>
                            setWaDrafts((prev) =>
                              prev.map((item) =>
                                item.id === row.id ? { ...item, apiKey: e.target.value } : item
                              )
                            )
                          }
                          placeholder={row.hasApiKey ? 'اتركه فارغاً للإبقاء على المفتاح' : 'اختياري'}
                          className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setWaDrafts((prev) =>
                              prev.map((item) =>
                                item.id === row.id ? { ...item, showKey: !item.showKey } : item
                              )
                            )
                          }
                          className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          title={row.showKey ? 'إخفاء' : 'إظهار'}
                        >
                          {row.showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleAddWaRow}
                className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة رقم واتساب آخر</span>
              </button>

              <button
                type="button"
                disabled={savingChannel !== null}
                onClick={() => handleSaveWhatsAppList()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                {savingChannel === 'whatsapp' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>حفظ جميع الأرقام</span>
              </button>

              <button
                type="button"
                disabled={testingChannel !== null || testingWaId !== null || !config?.whatsapp?.configured}
                onClick={() => handleTestChannel('whatsapp')}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 disabled:opacity-50 text-white dark:text-slate-900 text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                {testingChannel === 'whatsapp' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <MessageCircle className="w-3.5 h-3.5" />
                )}
                <span>إرسال تجريبي لكل الأرقام المفعّلة</span>
              </button>
            </div>
          </div>
        )}

        {/* 1. ntfy */}
        {activeTab === 'ntfy' && (
          <div className="space-y-4">
            <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed">
              <strong>أسهل طريقة لوصول التقرير على موبايلك في دقيقة (مجاني وبدون حساب):</strong>
              <br />
              1) ثبّت تطبيق <strong>ntfy</strong> على iOS أو Android، واضغط <strong>+</strong> واشترك في اسم قناة سري خاص بك (مثال: <span className="font-mono">aman-ops-2026-x9</span>).
              <br />
              2) اكتب نفس اسم القناة هنا واضغط حفظ ثم <strong>إرسال إشعار تجريبي</strong>.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  رابط خادم ntfy (HTTPS)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={ntfyServerUrl}
                  onChange={(e) => setNtfyServerUrl(e.target.value)}
                  placeholder="https://ntfy.sh"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    اسم القناة السرية (Topic)
                  </label>
                  {config?.ntfy.hasTopic && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>محفوظ ({config.ntfy.topicMasked})</span>
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showNtfyTopic ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="off"
                    value={ntfyTopic}
                    onChange={(e) => setNtfyTopic(e.target.value)}
                    placeholder={
                      config?.ntfy.hasTopic
                        ? 'اتركه فارغاً للإبقاء على القناة المحفوظة'
                        : 'aman-nightly-9942'
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNtfyTopic((v) => !v)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    title={showNtfyTopic ? 'إخفاء' : 'إظهار'}
                  >
                    {showNtfyTopic ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={savingChannel !== null}
                onClick={() =>
                  submitConfigUpdate(
                    'ntfy',
                    {
                      ntfyServerUrl: ntfyServerUrl.trim(),
                      ...(ntfyTopic.trim() ? { ntfyTopic: ntfyTopic.trim() } : {}),
                    },
                    'تم حفظ إعدادات ntfy على الخادم بنجاح!',
                    () => setNtfyTopic('')
                  )
                }
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                {savingChannel === 'ntfy' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>حفظ إعدادات ntfy</span>
              </button>

              <button
                type="button"
                disabled={testingChannel !== null || !config?.ntfy.configured}
                onClick={() => handleTestChannel('ntfy')}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 disabled:opacity-50 text-white dark:text-slate-900 text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                {testingChannel === 'ntfy' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BellRing className="w-3.5 h-3.5" />}
                <span>إرسال إشعار تجريبي لموبايلي</span>
              </button>

              {config?.ntfy.hasTopic && (
                <button
                  type="button"
                  disabled={savingChannel !== null}
                  onClick={() =>
                    submitConfigUpdate(
                      'ntfy-clear',
                      { clearNtfyTopic: true },
                      'تم مسح قناة ntfy المحفوظة من الخادم.',
                      () => setNtfyTopic('')
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>مسح القناة</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* 2. Telegram */}
        {activeTab === 'telegram' && (
          <div className="space-y-4">
            <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/60 text-[11px] text-sky-900 dark:text-sky-200 leading-relaxed">
              <strong>إعداد بوت Telegram:</strong>
              <br />
              1) افتح <span className="font-mono">@BotFather</span> واكتب <span className="font-mono">/newbot</span> للحصول على <strong>Bot Token</strong>، ثم افتح البوت واضغط <strong>Start</strong>.
              <br />
              2) افتح <span className="font-mono">@userinfobot</span> لمعرفة <strong>Chat ID</strong> الخاص بك وأدخله بالأسفل.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  Chat ID
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="123456789"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Bot Token
                  </label>
                  {config?.telegram.hasBotToken && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>محفوظ ✓</span>
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showTelegramToken ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="off"
                    value={telegramBotToken}
                    onChange={(e) => setTelegramBotToken(e.target.value)}
                    placeholder={
                      config?.telegram.hasBotToken
                        ? 'اتركه فارغاً للإبقاء على التوكن المحفوظ'
                        : '123456:ABC-DEF...'
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTelegramToken((v) => !v)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    title={showTelegramToken ? 'إخفاء' : 'إظهار'}
                  >
                    {showTelegramToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={savingChannel !== null}
                onClick={() =>
                  submitConfigUpdate(
                    'telegram',
                    {
                      telegramChatId: telegramChatId.trim(),
                      ...(telegramBotToken.trim() ? { telegramBotToken: telegramBotToken.trim() } : {}),
                    },
                    'تم حفظ إعدادات Telegram على الخادم بنجاح!',
                    () => setTelegramBotToken('')
                  )
                }
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                {savingChannel === 'telegram' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>حفظ إعدادات Telegram</span>
              </button>

              <button
                type="button"
                disabled={testingChannel !== null || !config?.telegram.configured}
                onClick={() => handleTestChannel('telegram')}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 disabled:opacity-50 text-white dark:text-slate-900 text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                {testingChannel === 'telegram' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>إرسال تجريبي لموبايلي</span>
              </button>

              {config?.telegram.hasBotToken && (
                <button
                  type="button"
                  disabled={savingChannel !== null}
                  onClick={() =>
                    submitConfigUpdate(
                      'telegram-clear',
                      { clearTelegramToken: true },
                      'تم مسح توكن Telegram المحفوظ من الخادم.',
                      () => setTelegramBotToken('')
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>مسح التوكن</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* 3. SMTP */}
        {activeTab === 'smtp' && (
          <div className="space-y-4">
            <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/60 text-[11px] text-indigo-900 dark:text-indigo-200 leading-relaxed">
              <strong>تفعيل الإرسال الليلي بالبريد (SMTP):</strong> لحساب Gmail استخدم <span className="font-mono">smtp.gmail.com</span> ومنفذ <span className="font-mono">587</span>، وفعّل التحقق بخطوتين ثم أنشئ <strong>App Password</strong> واستخدمه هنا بدلاً من كلمة المرور العادية.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  SMTP Host
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="smtp.gmail.com"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  Port (587 أو 465)
                </label>
                <input
                  type="number"
                  dir="ltr"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  placeholder="587"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  SMTP User (البريد)
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder={defaultRecipientEmail}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  بريد المُرسل (From - اختياري)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={smtpFrom}
                  onChange={(e) => setSmtpFrom(e.target.value)}
                  placeholder={smtpUser || defaultRecipientEmail}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    كلمة المرور / App Password
                  </label>
                  {config?.smtp.hasPass && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>محفوظ ✓</span>
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showSmtpPass ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    value={smtpPass}
                    onChange={(e) => setSmtpPass(e.target.value)}
                    placeholder={
                      config?.smtp.hasPass
                        ? 'اتركه فارغاً للإبقاء على كلمة المرور المحفوظة'
                        : 'أدخل App Password المكون من 16 حرفاً'
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSmtpPass((v) => !v)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    title={showSmtpPass ? 'إخفاء' : 'إظهار'}
                  >
                    {showSmtpPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/70">
              <button
                type="button"
                disabled={savingChannel !== null}
                onClick={() =>
                  submitConfigUpdate(
                    'smtp',
                    {
                      smtpHost: smtpHost.trim(),
                      smtpPort: smtpPort.trim(),
                      smtpUser: smtpUser.trim(),
                      smtpFrom: smtpFrom.trim(),
                      ...(smtpPass.trim() ? { smtpPass: smtpPass.trim() } : {}),
                    },
                    'تم حفظ إعدادات SMTP على الخادم بنجاح!',
                    () => setSmtpPass('')
                  )
                }
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                {savingChannel === 'smtp' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>حفظ إعدادات SMTP</span>
              </button>

              <div className="flex items-center gap-2">
                <input
                  type="email"
                  dir="ltr"
                  value={smtpTestRecipient}
                  onChange={(e) => setSmtpTestRecipient(e.target.value)}
                  placeholder="بريد الاختبار"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white w-52 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="button"
                  disabled={testingChannel !== null || !config?.smtp.configured}
                  onClick={() => handleTestChannel('smtp')}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 disabled:opacity-50 text-white dark:text-slate-900 text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {testingChannel === 'smtp' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>إرسال تجريبي</span>
                </button>
              </div>

              {config?.smtp.hasPass && (
                <button
                  type="button"
                  disabled={savingChannel !== null}
                  onClick={() =>
                    submitConfigUpdate(
                      'smtp-clear',
                      { clearSmtpPass: true },
                      'تم مسح كلمة مرور SMTP المحفوظة من الخادم.',
                      () => setSmtpPass('')
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>مسح كلمة المرور</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
