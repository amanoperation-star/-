import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  KeyRound,
  Info,
} from 'lucide-react';
import { authFetch } from '../utils/authSession';

interface IntegrationStatusItem {
  key: string;
  label: string;
  configured: boolean;
  status: 'ready' | 'partial' | 'missing';
  note: string;
  redirectUri?: string;
  requiredVars: string[];
  missingVars: string[];
}

export const ServerSecretsStatusCard: React.FC = () => {
  const [items, setItems] = useState<IntegrationStatusItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/system/integrations-status');
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status !== 'ok' || !Array.isArray(data.items)) {
        setError('تعذر جلب حالة إعدادات الخادم حالياً.');
        return;
      }
      setItems(data.items);
    } catch {
      setError('تعذر الاتصال بالخادم للتحقق من حالة الأسرار.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setCopiedKey(null);
    }
  };

  const readyCount = items.filter((i) => i.status === 'ready').length;

  return (
    <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm overflow-hidden">
      <div className="px-4 py-3.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <KeyRound className="w-4.5 h-4.5" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>جاهزية أسرار الخادم والتكاملات</span>
              {items.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-cyan-300 border border-indigo-200 dark:border-indigo-800/70">
                  {readyCount} / {items.length} مكتمل
                </span>
              )}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              تتم إضافة القيم السرية فقط من لوحة الاستضافة (Settings &gt; Secrets) ولا تظهر قيمتها داخل التطبيق.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadStatus}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>إعادة الفحص</span>
        </button>
      </div>

      <div className="p-4 space-y-3">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            {error}
          </div>
        )}

        <div className="p-2.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/50 text-[11px] text-sky-900 dark:text-sky-200 flex items-start gap-2">
          <Info className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0 mt-0.5" />
          <span>
            انقر على اسم أي متغير لنسخه مباشرة ثم أضفه في <strong>Settings &gt; Secrets</strong>. (تم استبعاد تيليجرام حسب اختيارك.)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((item) => {
            const badge =
              item.status === 'ready'
                ? {
                    text: 'مفعّل',
                    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
                    Icon: CheckCircle2,
                  }
                : item.status === 'partial'
                ? {
                    text: 'جزئي / بديل',
                    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
                    Icon: AlertTriangle,
                  }
                : {
                    text: 'بانتظار الإضافة',
                    cls: 'bg-slate-100 text-slate-600 dark:bg-slate-700/70 dark:text-slate-300 border-slate-200 dark:border-slate-600',
                    Icon: XCircle,
                  };
            const StatusIcon = badge.Icon;

            return (
              <div
                key={item.key}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <h5 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {item.label}
                    </h5>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badge.cls}`}
                  >
                    <StatusIcon className="w-3 h-3" />
                    <span>{badge.text}</span>
                  </span>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.note}
                </p>

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {item.requiredVars.map((varName) => {
                    const isMissing = item.missingVars.includes(varName);
                    const copyId = `${item.key}-${varName}`;
                    return (
                      <button
                        key={varName}
                        type="button"
                        onClick={() => handleCopy(varName, copyId)}
                        dir="ltr"
                        title="نسخ اسم المتغير"
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-mono font-bold border transition cursor-pointer ${
                          isMissing
                            ? 'bg-white dark:bg-slate-800 border-amber-300 dark:border-amber-600/60 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        <span>{varName}</span>
                        {copiedKey === copyId ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-2.5 h-2.5 opacity-60" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {item.redirectUri && (
                  <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Redirect URI (Microsoft Entra ID):
                      </span>
                      <span
                        dir="ltr"
                        className="block text-[10px] font-mono text-indigo-700 dark:text-cyan-300 truncate"
                      >
                        {item.redirectUri}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.redirectUri!, 'ms-redirect')}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1 shrink-0 cursor-pointer transition"
                    >
                      {copiedKey === 'ms-redirect' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          <span>تم</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>نسخ</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
