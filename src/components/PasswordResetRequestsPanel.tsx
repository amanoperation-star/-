import React, { useEffect, useState, useCallback } from 'react';
import {
  KeyRound,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Trash2,
  Copy,
  Check,
  Wand2,
  Eye,
  EyeOff,
  Loader2,
  Phone,
  MessageCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
} from 'lucide-react';
import { authFetch } from '../utils/authSession';

export interface PasswordResetRequestItem {
  id: string;
  refCode: string;
  identifier: string;
  matchedUserId: string | null;
  matchedUserName: string | null;
  matchedUsername: string | null;
  contactInfo: string;
  reason: string;
  channel: 'admin_panel' | 'whatsapp' | 'both';
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  adminNote: string;
  whatsappNotified: boolean;
}

interface PasswordResetRequestsPanelProps {
  onPasswordUpdated?: (userId: string, hashedPassword: string) => void;
  showToast?: (message: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}

const generateStrongPassword = (length = 12): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[buf[i] % chars.length];
  }
  return out;
};

export const PasswordResetRequestsPanel: React.FC<PasswordResetRequestsPanelProps> = ({
  onPasswordUpdated,
  showToast,
}) => {
  const [requests, setRequests] = useState<PasswordResetRequestItem[]>([]);
  const [whatsappConnected, setWhatsappConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [activeResetId, setActiveResetId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [adminNote, setAdminNote] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/auth/password-reset-requests');
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data?.status === 'ok' && Array.isArray(data.requests)) {
        setRequests(data.requests);
        setWhatsappConnected(Boolean(data.whatsappConnected));
      }
    } catch {
      // Silently ignore when unauthenticated or offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  const openResetForm = (req: PasswordResetRequestItem) => {
    if (activeResetId === req.id) {
      setActiveResetId(null);
      return;
    }
    setActiveResetId(req.id);
    setNewPassword(generateStrongPassword(10));
    setShowPassword(true);
    setAdminNote('');
    setSendWhatsApp(false);
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  const handleResolve = async (reqItem: PasswordResetRequestItem, action: 'reset' | 'dismiss') => {
    if (action === 'reset' && newPassword.trim().length < 6) {
      showToast?.('يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.', 'warning');
      return;
    }

    setProcessingId(reqItem.id);
    try {
      const res = await authFetch(
        `/api/auth/password-reset-requests/${encodeURIComponent(reqItem.id)}/resolve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            action === 'reset'
              ? {
                  action: 'reset',
                  newPassword: newPassword.trim(),
                  adminNote: adminNote.trim(),
                  sendWhatsApp,
                }
              : { action: 'dismiss', adminNote: adminNote.trim() }
          ),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status !== 'ok') {
        showToast?.(data?.error || 'تعذر تنفيذ الإجراء.', 'error');
        return;
      }

      if (Array.isArray(data.requests)) {
        setRequests(data.requests);
      }
      if (action === 'reset' && data.updatedUserId && data.hashedPassword) {
        onPasswordUpdated?.(data.updatedUserId, data.hashedPassword);
        const waMsg = sendWhatsApp
          ? data.whatsappReplySent
            ? ' وتم إرسالها للموظف عبر واتساب.'
            : ' (تعذر الإرسال عبر واتساب).'
          : '';
        showToast?.(`تم تحديث كلمة مرور الحساب (${reqItem.matchedUsername || reqItem.identifier}) بنجاح${waMsg}`, 'success');
      } else if (action === 'dismiss') {
        showToast?.(`تم إغلاق الطلب ${reqItem.refCode}.`, 'info');
      }
      setActiveResetId(null);
      setNewPassword('');
      setAdminNote('');
      setSendWhatsApp(false);
    } catch {
      showToast?.('حدث خطأ أثناء الاتصال بالخادم.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setProcessingId(id);
    try {
      const res = await authFetch(
        `/api/auth/password-reset-requests/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.requests)) {
        setRequests(data.requests);
        showToast?.('تم حذف سجل الطلب.', 'info');
      }
    } catch {
      showToast?.('تعذر حذف الطلب.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  if (requests.length === 0 && !loading) {
    return (
      <div className="bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-semibold">
          <KeyRound className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <span>طلبات استعادة كلمة المرور</span>
          <span className="text-[11px] font-medium text-slate-400">— لا توجد طلبات حالياً</span>
        </div>
        <button
          type="button"
          onClick={loadRequests}
          className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 flex items-center gap-1 cursor-pointer transition"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-amber-200/90 dark:border-amber-500/35 shadow-sm overflow-hidden">
      <div className="px-4 py-3 bg-amber-50/80 dark:bg-amber-950/35 border-b border-amber-200/70 dark:border-amber-500/25 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2 text-right cursor-pointer"
        >
          <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
            طلبات استعادة كلمة المرور
          </span>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black">
              {pendingCount} بانتظار المراجعة
            </span>
          )}
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        <button
          type="button"
          onClick={loadRequests}
          disabled={loading}
          className="px-3 py-1 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer transition"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث الطلبات</span>
        </button>
      </div>

      {expanded && (
        <div className="divide-y divide-slate-200/80 dark:divide-slate-700/60 max-h-[420px] overflow-y-auto">
          {requests.map((reqItem) => {
            const isPending = reqItem.status === 'pending';
            const isResetOpen = activeResetId === reqItem.id;
            const hasPhone = Boolean(reqItem.contactInfo && /\d{7,}/.test(reqItem.contactInfo.replace(/\D/g, '')));

            return (
              <div key={reqItem.id} className="p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-cyan-300 border border-slate-200 dark:border-slate-700" dir="ltr">
                        {reqItem.refCode}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {reqItem.matchedUserName
                          ? `${reqItem.matchedUserName} (@${reqItem.matchedUsername})`
                          : reqItem.identifier}
                      </span>
                      {reqItem.matchedUserId ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                          حساب مطابق
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          غير مطابق تلقائياً
                        </span>
                      )}
                      {reqItem.status === 'resolved' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          تمت إعادة التعيين
                        </span>
                      )}
                      {reqItem.status === 'dismissed' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                          مغلق
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(reqItem.createdAt).toLocaleString('ar-EG')}
                      </span>
                      {reqItem.contactInfo && (
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-semibold" dir="ltr">
                          <Phone className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                          {reqItem.contactInfo}
                        </span>
                      )}
                      {reqItem.whatsappNotified && (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                          <MessageCircle className="w-3 h-3" />
                          تم إشعار واتساب
                        </span>
                      )}
                    </div>

                    {reqItem.reason && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60 rounded-lg px-2.5 py-1.5 inline-block">
                        السبب: {reqItem.reason}
                      </p>
                    )}
                    {reqItem.resolvedBy && (
                      <p className="text-[10px] text-slate-400">
                        تمت المعالجة بواسطة: {reqItem.resolvedBy}
                        {reqItem.adminNote ? ` — ${reqItem.adminNote}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {isPending && reqItem.matchedUserId && (
                      <button
                        type="button"
                        onClick={() => openResetForm(reqItem)}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 cursor-pointer transition shadow-xs"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>إعادة تعيين كلمة المرور</span>
                      </button>
                    )}
                    {isPending && (
                      <button
                        type="button"
                        disabled={processingId === reqItem.id}
                        onClick={() => handleResolve(reqItem, 'dismiss')}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>إغلاق</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={processingId === reqItem.id}
                      onClick={() => handleDelete(reqItem.id)}
                      title="حذف الطلب"
                      className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isResetOpen && (
                  <div className="mt-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-indigo-200 dark:border-indigo-500/40 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          كلمة المرور المؤقتة الجديدة
                        </label>
                        <div className="flex items-center gap-1.5">
                          <div className="relative flex-1">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              dir="ltr"
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 pr-9 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                              {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setNewPassword(generateStrongPassword(10))}
                            title="توليد كلمة مرور عشوائية قوية"
                            className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-indigo-600 dark:text-cyan-400 hover:bg-indigo-50 dark:hover:bg-slate-700 cursor-pointer transition"
                          >
                            <Wand2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyText(newPassword, reqItem.id)}
                            title="نسخ كلمة المرور"
                            className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition"
                          >
                            {copiedId === reqItem.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          ملاحظة داخلية (اختياري)
                        </label>
                        <input
                          type="text"
                          value={adminNote}
                          onChange={(e) => setAdminNote(e.target.value)}
                          placeholder="مثال: تم التحقق هاتفياً من هوية الموظف"
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {whatsappConnected && hasPhone ? (
                        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sendWhatsApp}
                            onChange={(e) => setSendWhatsApp(e.target.checked)}
                            className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer"
                          />
                          <span>إرسال كلمة المرور المؤقتة للرقم المسجل بالطلب عبر واتساب (تأكد من هوية الموظف أولاً)</span>
                        </label>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          انسخ كلمة المرور المؤقتة وسلمها للموظف بعد التحقق من هويته.
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveResetId(null)}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="button"
                          disabled={processingId === reqItem.id}
                          onClick={() => handleResolve(reqItem, 'reset')}
                          className="px-4 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
                        >
                          {processingId === reqItem.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>تأكيد وتحديث كلمة المرور</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
