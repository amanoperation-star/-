import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Upload,
  Copy,
  Check,
  Lock,
  Database,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import {
  authFetch,
  getRateLimitRemainingMs,
  isRateLimitPaused,
  isRateLimitResponse,
  recordRateLimitHit,
} from '../utils/authSession';
import { showToast } from '../utils/toast';
import enableRlsSql from '../data/supabase_enable_rls.sql?raw';

interface TableProbe {
  table: string;
  ok: boolean;
  count: number | null;
  status: number;
  blockedByRls?: boolean;
  error?: string;
}

interface ProxyStatusResponse {
  status: string;
  url: string;
  hasServiceRoleKey: boolean;
  usingServerProxy: boolean;
  autoSyncEnabled?: boolean;
  lastAutoPush?: {
    pushedAt: string;
    status: 'ok' | 'partial' | 'error';
    okCount: number;
    totalCount: number;
    error?: string;
    trigger: 'auto' | 'manual';
  } | null;
  staticHostFallback?: boolean;
  tables: TableProbe[];
  message?: string;
  checkedAt?: string;
}

interface SupabaseSecurityPanelProps {
  onProxyModeChange?: (active: boolean) => void;
  supabaseUrl?: string;
  supabaseKey?: string;
  lastSyncLabel?: string;
  autoSyncEnabledProp?: boolean;
}

const TABLE_PK_MAP: Record<string, string> = {
  issues: 'id',
  app_users: 'id',
  cab_activities: 'id',
  crisis_incidents: 'id',
  personal_tasks: 'id',
  system_cloud_store: 'key',
  system_store: 'key',
  audit_logs: 'id',
  epayment_jira_tickets: 'id',
  managed_issues: 'id',
  saved_presentations: 'id',
};

const parseContentRangeCount = (header: string | null): number | null => {
  if (!header) return null;
  const slashIdx = header.lastIndexOf('/');
  if (slashIdx === -1) return null;
  const totalPart = header.slice(slashIdx + 1).trim();
  if (!totalPart || totalPart === '*') return null;
  const num = Number(totalPart);
  return Number.isFinite(num) && num >= 0 ? num : null;
};

const TABLE_LABELS: Record<string, string> = {
  issues: 'التذاكر (issues)',
  app_users: 'المستخدمين (app_users)',
  cab_activities: 'اعتماد التغيير (cab_activities)',
  crisis_incidents: 'الأزمات (crisis_incidents)',
  personal_tasks: 'المهام الشخصية (personal_tasks)',
  system_cloud_store: 'الإعدادات السحابية',
  system_store: 'سجل المحذوفات (system_store)',
  audit_logs: 'سجل التدقيق (audit_logs)',
  epayment_jira_tickets: 'تذاكر Jira',
  managed_issues: 'المشاكل المُدارة',
  saved_presentations: 'العروض المحفوظة',
};

export const SupabaseSecurityPanel: React.FC<SupabaseSecurityPanelProps> = ({
  onProxyModeChange,
  supabaseUrl,
  supabaseKey,
  lastSyncLabel,
  autoSyncEnabledProp,
}) => {
  const [proxyStatus, setProxyStatus] = useState<ProxyStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [togglingAutoSync, setTogglingAutoSync] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(autoSyncEnabledProp !== false);
  const [error, setError] = useState<string | null>(null);
  const [pushNotice, setPushNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showRlsSql, setShowRlsSql] = useState(false);
  const retryTimerRef = useRef<number | null>(null);
  const autoRetriedRef = useRef(false);

  useEffect(() => {
    if (typeof autoSyncEnabledProp === 'boolean') {
      setAutoSyncEnabled(autoSyncEnabledProp);
    }
  }, [autoSyncEnabledProp]);

  const handleToggleAutoSync = async () => {
    const nextVal = !autoSyncEnabled;
    setTogglingAutoSync(true);
    try {
      const res = await authFetch('/api/supabase-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoSyncEnabled: nextVal }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status !== 'ok') {
        showToast(data?.error || 'تعذر حفظ إعداد المزامنة التلقائية.', 'error', 4000);
        return;
      }
      setAutoSyncEnabled(nextVal);
      showToast(
        nextVal
          ? 'تم تفعيل المزامنة والرفع الشامل التلقائي بعد كل إجراء.'
          : 'تم إيقاف الرفع الشامل التلقائي مؤقتاً.',
        nextVal ? 'success' : 'warning',
        3500
      );
      if (nextVal) {
        await loadStatus(false);
      }
    } catch {
      showToast('تعذر الاتصال بالخادم لتحديث الإعداد.', 'error', 4000);
    } finally {
      setTogglingAutoSync(false);
    }
  };

  const clearScheduledRetry = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const probeDirectSupabase = useCallback(async (): Promise<ProxyStatusResponse | null> => {
    let url = String(supabaseUrl || '').trim().replace(/\/+$/, '');
    let key = String(supabaseKey || '').trim();
    if (!url || !key) {
      try {
        const rawStored = localStorage.getItem('itsm_v3_SUPABASE');
        if (rawStored) {
          const parsed = JSON.parse(rawStored);
          if (!url && parsed?.url) url = String(parsed.url).trim().replace(/\/+$/, '');
          if (!key && parsed?.key) key = String(parsed.key).trim();
        }
      } catch {}
    }
    if (!url || !key) return null;

    const tables = await Promise.all(
      Object.entries(TABLE_PK_MAP).map(async ([table, pk]) => {
        try {
          const probeRes = await fetch(`${url}/rest/v1/${table}?select=${pk}&limit=1`, {
            method: 'GET',
            headers: {
              apikey: key,
              Authorization: `Bearer ${key}`,
              Prefer: 'count=exact',
            },
          });
          if (probeRes.ok) {
            return {
              table,
              ok: true,
              count: parseContentRangeCount(probeRes.headers.get('content-range')),
              status: probeRes.status,
            };
          }
          const errText = await probeRes.text().catch(() => '');
          let msg = `HTTP ${probeRes.status}`;
          try {
            const parsed = JSON.parse(errText);
            msg = parsed?.message || parsed?.error || msg;
          } catch {
            if (errText) msg = errText.slice(0, 140);
          }
          const blockedByRls =
            probeRes.status === 401 ||
            probeRes.status === 403 ||
            msg.toLowerCase().includes('permission denied') ||
            msg.toLowerCase().includes('row-level security');
          return { table, ok: false, count: null, status: probeRes.status, blockedByRls, error: msg };
        } catch (err: any) {
          return {
            table,
            ok: false,
            count: null,
            status: 0,
            error: err?.message || 'تعذر الوصول المباشر إلى Supabase من المتصفح.',
          };
        }
      })
    );

    return {
      status: 'ok',
      url,
      hasServiceRoleKey: false,
      usingServerProxy: false,
      staticHostFallback: true,
      tables,
      checkedAt: new Date().toISOString(),
    };
  }, [supabaseUrl, supabaseKey]);

  const loadStatus = useCallback(async (manual = false) => {
    clearScheduledRetry();
    if (manual) {
      autoRetriedRef.current = false;
    }

    if (!manual && isRateLimitPaused()) {
      const waitMs = Math.max(2000, getRateLimitRemainingMs() + 500);
      const waitSec = Math.ceil(waitMs / 1000);
      setError(`بوابة الخادم في فترة تهدئة مؤقتة بسبب كثرة الطلبات — سيتم فحص حالة Supabase تلقائياً خلال ${waitSec} ثانية.`);
      if (!autoRetriedRef.current) {
        autoRetriedRef.current = true;
        retryTimerRef.current = window.setTimeout(() => {
          loadStatus(false);
        }, waitMs);
      }
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/supabase/proxy/status');
      const rawText = await res.text().catch(() => '');
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (isRateLimitResponse(res, rawText)) {
        const waitMs = recordRateLimitHit(res.headers.get('Retry-After'));
        const waitSec = Math.max(5, Math.ceil(waitMs / 1000));
        const errMsg = `تجاوز حد الطلبات المؤقت على البوابة (HTTP 429). سيتم إعادة فحص حالة Supabase تلقائياً بعد ${waitSec} ثانية.`;
        setError(errMsg);
        if (manual) showToast(errMsg, 'warning', 5000);
        if (!autoRetriedRef.current) {
          autoRetriedRef.current = true;
          retryTimerRef.current = window.setTimeout(() => {
            loadStatus(false);
          }, waitMs + 400);
        }
        return;
      }

      if (res.status === 404) {
        const directFallback = await probeDirectSupabase();
        if (directFallback) {
          autoRetriedRef.current = false;
          setProxyStatus(directFallback);
          onProxyModeChange?.(false);
          setError(
            'ملاحظة: التطبيق مفتوح حالياً عبر استضافة ثابتة بدون خادم خلفي (HTTP 404 على /api)، لذلك تم فحص الجداول مباشرة من المتصفح. لتفعيل وضع الحماية عبر الخادم ومفتاح Service Role، افتح التطبيق من رابط الخادم الكامل.'
          );
          if (manual) {
            const okCnt = directFallback.tables.filter((t) => t.ok).length;
            showToast(`تم الفحص المباشر من المتصفح: ${okCnt}/${directFallback.tables.length} جدول متصل (الخادم الخلفي غير متاح على هذه الاستضافة).`, 'warning', 5500);
          }
          return;
        }
      }

      if (!res.ok || data?.status !== 'ok') {
        const isTransientGateway = res.status === 502 || res.status === 503 || res.status === 504;
        const errMsg =
          res.status === 401
            ? 'جلسة الخادم غير نشطة حالياً. يُرجى تسجيل الخروج ثم إعادة الدخول بحساب مدير النظام (Admin).'
            : res.status === 403
            ? 'هذه اللوحة متاحة لحساب مدير النظام (Admin) فقط.'
            : isTransientGateway
            ? `الخادم قيد إعادة التشغيل أو مشغول مؤقتاً (HTTP ${res.status}) — جارٍ إعادة المحاولة تلقائياً...`
            : data?.error ||
              data?.message ||
              `تعذر فحص حالة حماية Supabase حالياً (HTTP ${res.status || 'غير معروف'}).`;
        setError(errMsg);
        if (manual) showToast(errMsg, 'error', 5000);
        if (isTransientGateway && !autoRetriedRef.current) {
          autoRetriedRef.current = true;
          retryTimerRef.current = window.setTimeout(() => {
            loadStatus(false);
          }, 4000);
        }
        return;
      }

      autoRetriedRef.current = false;
      setProxyStatus(data);
      if (typeof data.autoSyncEnabled === 'boolean') {
        setAutoSyncEnabled(data.autoSyncEnabled);
      }
      onProxyModeChange?.(Boolean(data.usingServerProxy));
      if (manual) {
        const list: TableProbe[] = Array.isArray(data.tables) ? data.tables : [];
        const okCnt = list.filter((t) => t.ok).length;
        const rlsCnt = list.filter((t) => t.blockedByRls).length;
        if (list.length === 0) {
          showToast(data.message || 'لم يتم العثور على إعدادات اتصال Supabase على الخادم.', 'warning', 4500);
        } else if (okCnt === list.length) {
          showToast(`تم الفحص بنجاح: جميع الجداول (${okCnt}/${list.length}) متصلة وتعمل.`, 'success', 4000);
        } else if (!data.hasServiceRoleKey && rlsCnt > 0) {
          showToast(`الجداول محمية بـ RLS (${rlsCnt}/${list.length}) — أضف SUPABASE_SERVICE_ROLE_KEY في Settings > Secrets.`, 'warning', 5500);
        } else {
          showToast(`نتيجة الفحص: ${okCnt}/${list.length} جدول متصل.`, 'warning', 4500);
        }
      }
    } catch {
      const errMsg = 'تعذر الاتصال بالخادم لفحص حالة الجداول.';
      setError(errMsg);
      if (manual) showToast(errMsg, 'error', 4500);
    } finally {
      setLoading(false);
    }
  }, [clearScheduledRetry, onProxyModeChange, probeDirectSupabase]);

  useEffect(() => {
    loadStatus(false);
    return () => {
      clearScheduledRetry();
    };
  }, [loadStatus, clearScheduledRetry]);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleProxyPush = async () => {
    setPushing(true);
    setPushNotice(null);
    setError(null);
    try {
      const res = await authFetch('/api/supabase/proxy/push', { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setPushNotice({
          ok: false,
          text: data?.error || 'تعذر تنفيذ الرفع الشامل عبر الخادم.',
        });
        return;
      }
      const entries = Object.entries(data.results || {}) as Array<
        [string, { ok: boolean; count: number; error?: string }]
      >;
      const okCount = entries.filter(([, r]) => r.ok).length;
      const failEntries = entries.filter(([, r]) => !r.ok);
      if (failEntries.length === 0) {
        setPushNotice({
          ok: true,
          text: `تم الرفع الآمن عبر الخادم بنجاح لجميع الجداول (${okCount}/${entries.length}).`,
        });
      } else {
        setPushNotice({
          ok: false,
          text: `اكتمل ${okCount}/${entries.length} جدول. تعثر: ${failEntries
            .map(([t, r]) => `${t} (${r.error || 'خطأ'})`)
            .join('، ')}`,
        });
      }
      await loadStatus();
    } catch {
      setPushNotice({
        ok: false,
        text: 'حدث خطأ في الاتصال أثناء الرفع عبر الخادم.',
      });
    } finally {
      setPushing(false);
    }
  };

  const isProtectedMode = Boolean(proxyStatus?.hasServiceRoleKey);
  const okTablesCount = proxyStatus?.tables?.filter((t) => t.ok).length || 0;
  const rlsLockedCount = proxyStatus?.tables?.filter((t) => t.blockedByRls).length || 0;
  const totalTablesCount = proxyStatus?.tables?.length || 11;

  return (
    <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm overflow-hidden">
      {/* Header */}
      <div
        className={`px-4 py-3.5 border-b border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3 ${
          isProtectedMode
            ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
            : 'bg-amber-50/70 dark:bg-amber-950/25'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs ${
              isProtectedMode
                ? 'bg-gradient-to-br from-emerald-500 to-teal-600'
                : 'bg-gradient-to-br from-amber-500 to-orange-600'
            }`}
          >
            {isProtectedMode ? (
              <ShieldCheck className="w-5 h-5" />
            ) : (
              <ShieldAlert className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                إدارة حماية Supabase وتفعيل RLS من داخل المنظومة
              </h4>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  isProtectedMode
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30'
                    : 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30'
                }`}
              >
                {isProtectedMode ? 'وضع الحماية عبر الخادم نشط' : 'وضع الربط المباشر المؤقت'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              {isProtectedMode
                ? 'الخادم يتولى القراءة والكتابة الآن بمفتاح سري محمي. يمكنك فحص الجداول والرفع الشامل ثم تفعيل RLS بأمان.'
                : 'لتفعيل RLS وإزالة علامة UNRESTRICTED دون توقف المزامنة، اتبع الخطوات الـ3 أدناه بالترتيب.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(() => {
            const allOkProtected = isProtectedMode && okTablesCount === totalTablesCount && totalTablesCount > 0;
            const hasLockedAwaitingKey = !isProtectedMode && rlsLockedCount > 0;
            const hasAnyError = Boolean(error);
            const activeBars = loading
              ? 2
              : hasAnyError
              ? 0
              : allOkProtected
              ? 3
              : isProtectedMode || hasLockedAwaitingKey
              ? 2
              : okTablesCount > 0
              ? 2
              : 1;
            const dotColor = loading
              ? 'bg-sky-400'
              : hasAnyError
              ? 'bg-rose-500'
              : allOkProtected
              ? 'bg-emerald-500'
              : hasLockedAwaitingKey
              ? 'bg-sky-500'
              : 'bg-amber-500';
            const barColor = hasAnyError
              ? 'bg-rose-500'
              : allOkProtected
              ? 'bg-emerald-500'
              : hasLockedAwaitingKey
              ? 'bg-sky-500'
              : 'bg-amber-500';

            return (
              <button
                type="button"
                onClick={() => loadStatus(true)}
                disabled={loading}
                className={`select-none px-3.5 py-2 rounded-xl text-[11px] font-bold border flex items-center gap-2 cursor-pointer transition shadow-xs disabled:opacity-70 ${
                  allOkProtected
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700/70 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                    : hasAnyError
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700/70 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/60'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {/* Live pulsing status dot */}
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-70 ${dotColor}`}
                  />
                  <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${dotColor}`} />
                </span>

                {/* Mini 3-bar signal strength indicator */}
                <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                  {[1, 2, 3].map((lvl) => (
                    <span
                      key={lvl}
                      className={`w-[3px] rounded-sm transition-all duration-300 ${
                        lvl === 1 ? 'h-1.5' : lvl === 2 ? 'h-2.5' : 'h-3'
                      } ${lvl <= activeBars ? barColor : 'bg-slate-300 dark:bg-slate-600'}`}
                    />
                  ))}
                </span>

                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? 'جاري الفحص...' : 'إعادة فحص الجداول'}</span>
              </button>
            );
          })()}

          {isProtectedMode && (
            <button
              type="button"
              onClick={handleProxyPush}
              disabled={pushing}
              className="px-3.5 py-1.5 rounded-xl text-[11px] font-black bg-gradient-to-r from-[#00406F] to-[#00A8B5] hover:opacity-95 text-white flex items-center gap-1.5 cursor-pointer transition shadow-sm disabled:opacity-60"
            >
              <Upload className={`w-3.5 h-3.5 ${pushing ? 'animate-pulse' : ''}`} />
              <span>{pushing ? 'جاري الرفع...' : 'رفع شامل عبر الخادم'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Segmented LED Supabase Protection & Table Health Indicator */}
        {(() => {
          const tableRatio = totalTablesCount > 0 ? okTablesCount / totalTablesCount : 0;
          const rlsLockedRatio = totalTablesCount > 0 ? rlsLockedCount / totalTablesCount : 0;
          // Real score: 50% for server-side proxy key + 50% for all tables connected (or 35% when RLS locked awaiting key)
          const protectionPercent = isProtectedMode
            ? Math.round(50 + tableRatio * 50)
            : rlsLockedCount > 0
            ? Math.round(35 * rlsLockedRatio)
            : Math.round(tableRatio * 45);
          const totalSegments = 30;
          const filledSegments = Math.round((protectionPercent / 100) * totalSegments);
          const statusLabel =
            isProtectedMode && okTablesCount === totalTablesCount && totalTablesCount > 0
              ? 'محمي بالكامل'
              : isProtectedMode
              ? 'الحماية نشطة'
              : rlsLockedCount > 0
              ? 'RLS مقفل — أضف المفتاح'
              : 'وضع مؤقت';

          return (
            <div className="p-3.5 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-black text-xs">
                  <ShieldCheck
                    className={`w-4 h-4 ${
                      isProtectedMode
                        ? 'text-emerald-500'
                        : rlsLockedCount > 0
                        ? 'text-sky-500'
                        : 'text-amber-500'
                    }`}
                  />
                  <span>مؤشر جاهزية حماية Supabase والجداول اللحظي</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  يتحدث تلقائياً وفق تفعيل مفتاح الخادم السري وحالة اتصال الجداول ({okTablesCount}/{totalTablesCount} متصل
                  {rlsLockedCount > 0 && !isProtectedMode ? ` • ${rlsLockedCount} مقفل بـ RLS` : ''})
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div
                  dir="ltr"
                  className="inline-flex items-center gap-[3px] px-1.5 py-1 rounded-lg border shadow-inner bg-white dark:bg-slate-950/90 border-slate-300 dark:border-slate-700"
                  role="progressbar"
                  aria-valuenow={protectionPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`جاهزية الحماية ${protectionPercent}%`}
                >
                  {Array.from({ length: totalSegments }).map((_, idx) => {
                    const isFilled = idx < filledSegments;
                    const ratio = idx / (totalSegments - 1);
                    let segmentColor = '';
                    if (isFilled) {
                      if (isProtectedMode && ratio >= 0.5) {
                        segmentColor =
                          'bg-gradient-to-b from-emerald-300 via-emerald-500 to-teal-600 shadow-[0_0_5px_rgba(16,185,129,0.55)]';
                      } else if (ratio < 0.54) {
                        segmentColor =
                          'bg-gradient-to-b from-sky-300 via-sky-500 to-blue-600 shadow-[0_0_4px_rgba(56,189,248,0.45)]';
                      } else if (ratio < 0.8) {
                        segmentColor =
                          'bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-400 shadow-[0_0_4px_rgba(250,204,21,0.4)]';
                      } else {
                        segmentColor =
                          'bg-gradient-to-b from-amber-400 via-orange-500 to-orange-600 shadow-[0_0_4px_rgba(249,115,22,0.45)]';
                      }
                    } else {
                      segmentColor = 'bg-slate-200/80 dark:bg-slate-700/60';
                    }
                    return (
                      <span
                        key={idx}
                        className={`w-[5px] sm:w-[6px] h-[16px] rounded-[2px] transition-all duration-300 ${segmentColor}`}
                      />
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <strong className="font-mono text-sm font-black text-slate-900 dark:text-white">
                    {protectionPercent}%
                  </strong>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      protectionPercent >= 95
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/40'
                        : protectionPercent >= 50
                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/30'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/30'
                    }`}
                  >
                    {statusLabel}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    ({okTablesCount}/{totalTablesCount})
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Automatic Cloud Sync & Full Push Toggle */}
        <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-black text-slate-900 dark:text-white">
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  autoSyncEnabled && isProtectedMode ? 'text-emerald-500' : 'text-slate-400'
                }`}
              />
              <span>المزامنة السحابية والرفع الشامل التلقائي</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  autoSyncEnabled
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/40'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                }`}
              >
                {autoSyncEnabled ? 'مفعّل تلقائياً' : 'متوقف'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              يرفع تلقائياً كل الجداول والإعدادات إلى Supabase خلال ~2.5 ثانية بعد أي إجراء أو تعديل من أي مستخدم
              {proxyStatus?.lastAutoPush?.pushedAt
                ? ` • آخر رفع: ${new Date(proxyStatus.lastAutoPush.pushedAt).toLocaleTimeString('ar-EG')} (${proxyStatus.lastAutoPush.okCount}/${proxyStatus.lastAutoPush.totalCount})`
                : lastSyncLabel
                ? ` • آخر مزامنة: ${lastSyncLabel}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleAutoSync}
            disabled={togglingAutoSync}
            aria-pressed={autoSyncEnabled}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 disabled:opacity-60 ${
              autoSyncEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
            }`}
            title={autoSyncEnabled ? 'إيقاف الرفع الشامل التلقائي' : 'تفعيل الرفع الشامل التلقائي'}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                autoSyncEnabled ? '-translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {!isProtectedMode && rlsLockedCount > 0 && (
          <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 text-sky-900 dark:text-sky-100 text-xs font-semibold flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0 mt-0.5" />
            <span>
              تم قفل الوصول المباشر للجداول ({rlsLockedCount}/{totalTablesCount}) بحماية RLS بنجاح —
              يتبقى فقط إضافة{' '}
              <code className="font-mono font-bold px-1 py-0.5 rounded bg-white/80 dark:bg-slate-900/80">
                SUPABASE_SERVICE_ROLE_KEY
              </code>{' '}
              في <strong>Settings &gt; Secrets</strong> حتى يعمل الرفع والسحب عبر الخادم.
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            {error}
          </div>
        )}

        {pushNotice && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              pushNotice.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
            }`}
          >
            {pushNotice.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{pushNotice.text}</span>
          </div>
        )}

        {/* 3-Step In-App Checklist */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Step 1 */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black text-slate-900 dark:text-white">
                1. إضافة المفتاح السري على الخادم
              </span>
              {isProtectedMode ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              انسخ المفتاح السري من <strong>Supabase → Settings → API</strong> وأضفه داخل{' '}
              <strong>Settings &gt; Secrets</strong> فقط (لا يُحفظ أبداً في المتصفح لحماية بياناتك).
            </p>
            <button
              type="button"
              onClick={() => handleCopy('SUPABASE_SERVICE_ROLE_KEY', 'srv-key-name')}
              dir="ltr"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-[10px] font-mono font-bold text-slate-800 dark:text-cyan-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-between gap-1.5 cursor-pointer transition"
            >
              <span className="truncate">SUPABASE_SERVICE_ROLE_KEY</span>
              {copiedId === 'srv-key-name' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 opacity-60 shrink-0" />
              )}
            </button>
          </div>

          {/* Step 2 */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black text-slate-900 dark:text-white">
                2. التحقق من الجداول والرفع
              </span>
              {isProtectedMode && okTablesCount === totalTablesCount && totalTablesCount > 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <Database className="w-4 h-4 text-sky-500 shrink-0" />
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              تأكد أن حالة الفحص تعرض اتصال جميع الجداول ({okTablesCount}/{totalTablesCount}) ثم
              اضغط <strong>«رفع شامل عبر الخادم»</strong> بعد تفعيل المفتاح السري.
            </p>
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
              المصدر النشط:{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">
                {isProtectedMode ? 'الخادم (Service Role)' : 'ربط مباشر مؤقت (Anon)'}
              </span>
            </div>
          </div>

          {/* Step 3 */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black text-slate-900 dark:text-white">
                3. تفعيل RLS وإخفاء UNRESTRICTED
              </span>
              <Lock className="w-4 h-4 text-indigo-500 dark:text-cyan-400 shrink-0" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              بعد إتمام الخطوتين السابقتين فقط، انسخ كود الحماية أدناه وشغّله في{' '}
              <strong>Supabase SQL Editor</strong> لقفل الوصول المباشر نهائياً.
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopy(enableRlsSql, 'rls-sql')}
                className={`flex-1 px-2.5 py-1.5 rounded-lg text-[10px] font-black flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  isProtectedMode
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600'
                }`}
              >
                {copiedId === 'rls-sql' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>تم نسخ كود RLS</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ كود تفعيل RLS</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowRlsSql((v) => !v)}
                className="px-2 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer flex items-center"
                title="عرض أو إخفاء كود SQL"
              >
                {showRlsSql ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Warning if user tries to copy RLS before secret is added */}
        {!isProtectedMode && (
          <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>تنبيه مهم:</strong> لا تشغّل كود تفعيل RLS قبل إضافة{' '}
              <code className="font-mono font-bold">SUPABASE_SERVICE_ROLE_KEY</code> في{' '}
              <strong>Settings &gt; Secrets</strong> وظهور الشارة الخضراء أعلاه، حتى لا تتوقف المزامنة.
            </span>
          </div>
        )}

        {/* Expandable RLS SQL Code */}
        {showRlsSql && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-950">
            <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[10px] text-slate-300 font-bold">
              <span>supabase_enable_rls.sql (قفل الوصول المباشر مع إبقاء وصول الخادم)</span>
              <button
                type="button"
                onClick={() => handleCopy(enableRlsSql, 'rls-sql-inner')}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 cursor-pointer"
              >
                {copiedId === 'rls-sql-inner' ? 'تم النسخ' : 'نسخ'}
              </button>
            </div>
            <pre
              dir="ltr"
              className="p-3 text-[10px] leading-relaxed font-mono text-emerald-300 max-h-56 overflow-auto"
            >
              {enableRlsSql}
            </pre>
          </div>
        )}

        {/* Live Table Status Grid */}
        {proxyStatus && proxyStatus.tables.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-black text-slate-800 dark:text-slate-100">
                حالة الجداول الحية في Supabase ({okTablesCount}/{proxyStatus.tables.length})
              </span>
              {proxyStatus.checkedAt && (
                <span className="text-[10px] text-slate-400">
                  آخر فحص: {new Date(proxyStatus.checkedAt).toLocaleTimeString('ar-EG')}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {proxyStatus.tables.map((t) => (
                <div
                  key={t.table}
                  className={`px-3 py-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
                    t.ok
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/50'
                      : 'bg-rose-50/60 dark:bg-rose-950/25 border-rose-200/80 dark:border-rose-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800 dark:text-slate-100 block truncate">
                      {TABLE_LABELS[t.table] || t.table}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                      {t.ok
                        ? `${t.count ?? 0} سجل`
                        : t.blockedByRls
                        ? 'مقفل بـ RLS'
                        : t.error || `خطأ ${t.status}`}
                    </span>
                  </div>
                  {t.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
