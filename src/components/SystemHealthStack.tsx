import React, { useCallback, useEffect, useState } from 'react';
import {
  CloudUpload,
  Database,
  Mail,
  MessageCircle,
  RefreshCw,
  Server,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { authFetch } from '../utils/authSession';
import { CloudAutoSyncState } from './CloudAutoSyncBar';
import { SyncConnectionStatus } from '../utils/realtimeSync';

interface SystemHealthStackProps {
  realtimeStatus: SyncConnectionStatus;
  latencyMs: number;
  totalConnections: number;
  supabaseConnected: boolean;
  cloudAutoSyncState?: CloudAutoSyncState;
  onSyncSupabaseNow?: () => void;
}

interface IntegrationItem {
  key: string;
  label: string;
  configured: boolean;
  status: 'ready' | 'partial' | 'missing';
  note: string;
  missingVars?: string[];
}

type RowStatus = 'ok' | 'working' | 'warn' | 'error' | 'off';

interface HealthRowData {
  id: string;
  title: string;
  detail: string;
  icon: React.ReactNode;
  status: RowStatus;
  statusText: string;
  meta: string;
  percent: number;
}

const TOTAL_SEGMENTS = 30;

const SegmentedLedBar: React.FC<{ percent: number; status: RowStatus }> = ({
  percent,
  status,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const filledCount = Math.round((clamped / 100) * TOTAL_SEGMENTS);

  return (
    <div
      dir="ltr"
      className="inline-flex items-center gap-[3px] px-2 py-1.5 rounded-lg bg-slate-950/60 border border-sky-500/25 shadow-inner shrink-0"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: TOTAL_SEGMENTS }).map((_, idx) => {
        const isFilled = idx < filledCount;
        const ratio = idx / (TOTAL_SEGMENTS - 1);
        let segmentClass = 'bg-slate-600/35';

        if (isFilled) {
          if (status === 'error') {
            segmentClass =
              'bg-gradient-to-b from-rose-300 via-rose-500 to-red-600 shadow-[0_0_5px_rgba(244,63,94,0.5)]';
          } else if (ratio < 0.56) {
            segmentClass =
              'bg-gradient-to-b from-sky-300 via-sky-500 to-blue-600 shadow-[0_0_5px_rgba(56,189,248,0.5)]';
          } else if (ratio < 0.78) {
            segmentClass =
              'bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-400 shadow-[0_0_5px_rgba(250,204,21,0.45)]';
          } else if (ratio < 0.9) {
            segmentClass =
              'bg-gradient-to-b from-amber-400 via-orange-500 to-orange-600 shadow-[0_0_5px_rgba(249,115,22,0.5)]';
          } else {
            segmentClass =
              'bg-gradient-to-b from-emerald-300 via-emerald-500 to-green-600 shadow-[0_0_5px_rgba(16,185,129,0.5)]';
          }
        }

        return (
          <span
            key={idx}
            className={`w-[5px] sm:w-[6px] h-[14px] rounded-[2px] transition-all duration-300 ${
              status === 'working' && isFilled ? 'animate-pulse' : ''
            } ${segmentClass}`}
          />
        );
      })}
    </div>
  );
};

const StatusRow: React.FC<{ row: HealthRowData }> = ({ row }) => {
  const badgeClass =
    row.status === 'ok'
      ? 'bg-sky-500/15 text-sky-200 border-sky-400/35'
      : row.status === 'working'
      ? 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35'
      : row.status === 'warn'
      ? 'bg-amber-500/15 text-amber-200 border-amber-400/35'
      : row.status === 'error'
      ? 'bg-rose-500/15 text-rose-200 border-rose-400/35'
      : 'bg-slate-600/25 text-slate-300 border-slate-500/35';

  const rowBorderClass =
    row.status === 'error'
      ? 'border-rose-500/30 bg-rose-950/20'
      : row.status === 'warn'
      ? 'border-amber-500/25 bg-slate-950/30'
      : 'border-sky-400/20 bg-slate-950/30';

  const pct = Math.max(0, Math.min(100, Math.round(row.percent)));

  return (
    <div
      className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 rounded-xl border hover:bg-slate-950/45 transition ${rowBorderClass}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="mt-0.5 shrink-0">{row.icon}</div>
        <div className="min-w-0">
          <div className="text-xs sm:text-[13px] font-black text-white leading-snug">
            {row.title}
          </div>
          <p className="text-[11px] text-slate-300/80 leading-snug mt-0.5">
            {row.detail}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0 lg:justify-end">
        <SegmentedLedBar percent={pct} status={row.status} />
        <span className="font-mono text-xs sm:text-[13px] font-black text-white min-w-[38px] text-end tabular-nums">
          {pct}%
        </span>
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap min-w-[74px] text-center ${badgeClass}`}
        >
          {row.statusText}
        </span>
        <span className="font-mono text-[11px] text-slate-300/75 whitespace-nowrap min-w-[72px] text-end">
          ({row.meta})
        </span>
      </div>
    </div>
  );
};

export const SystemHealthStack: React.FC<SystemHealthStackProps> = ({
  realtimeStatus,
  latencyMs,
  totalConnections,
  supabaseConnected,
  cloudAutoSyncState,
  onSyncSupabaseNow,
}) => {
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  const [serverHealth, setServerHealth] = useState<{ ok: boolean; latency?: number; error?: string } | null>(null);
  const [sbProxy, setSbProxy] = useState<{
    ok: boolean;
    hasServiceKey: boolean;
    okTables: number;
    totalTables: number;
    rlsLocked: number;
    error?: string;
  } | null>(null);
  const [waStatus, setWaStatus] = useState<{
    status: string;
    phone?: string;
    lastError?: string;
  } | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);

  const probeAll = useCallback(async () => {
    setChecking(true);
    const t0 = performance.now();
    try {
      const [healthRes, sbRes, waRes, intRes] = await Promise.all([
        fetch('/api/health')
          .then(async (r) => ({ ok: r.ok, latency: Math.round(performance.now() - t0) }))
          .catch(() => ({ ok: false, error: 'السيرفر لا يستجيب حالياً' })),
        authFetch('/api/supabase/proxy/status')
          .then(async (r) => {
            const d = await r.json().catch(() => null);
            if (!r.ok || d?.status !== 'ok') {
              return {
                ok: false,
                hasServiceKey: false,
                okTables: 0,
                totalTables: 11,
                rlsLocked: 0,
                error: d?.error || `HTTP ${r.status}`,
              };
            }
            const tables: any[] = Array.isArray(d.tables) ? d.tables : [];
            return {
              ok: true,
              hasServiceKey: Boolean(d.hasServiceRoleKey),
              okTables: tables.filter((t) => t.ok).length,
              totalTables: tables.length || 11,
              rlsLocked: tables.filter((t) => t.blockedByRls).length,
            };
          })
          .catch(() => ({
            ok: false,
            hasServiceKey: false,
            okTables: 0,
            totalTables: 11,
            rlsLocked: 0,
            error: 'تعذر فحص حالة الجداول',
          })),
        authFetch('/api/whatsapp-link/status')
          .then(async (r) => {
            const d = await r.json().catch(() => null);
            if (!r.ok || d?.status !== 'ok') {
              return { status: 'error', lastError: d?.error || `HTTP ${r.status}` };
            }
            return {
              status: String(d?.bridge?.status || 'disconnected'),
              phone: d?.bridge?.phone || '',
              lastError: d?.bridge?.lastError || '',
            };
          })
          .catch(() => ({ status: 'error', lastError: 'تعذر فحص واتساب' })),
        authFetch('/api/system/integrations-status')
          .then(async (r) => {
            const d = await r.json().catch(() => null);
            return r.ok && Array.isArray(d?.items) ? (d.items as IntegrationItem[]) : [];
          })
          .catch(() => [] as IntegrationItem[]),
      ]);

      setServerHealth(healthRes);
      setSbProxy(sbRes);
      setWaStatus(waRes);
      setIntegrations(intRes);
      setCheckedAt(new Date().toLocaleTimeString('ar-EG'));
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    probeAll();
  }, [probeAll]);

  const effectiveLatency = latencyMs > 0 ? latencyMs : serverHealth?.latency || 0;
  const serverDown = serverHealth?.ok === false || realtimeStatus === 'disconnected';
  const serverPct = serverDown
    ? 0
    : realtimeStatus === 'connecting'
    ? 50
    : effectiveLatency <= 0
    ? 96
    : effectiveLatency <= 100
    ? 96
    : effectiveLatency <= 250
    ? 88
    : effectiveLatency <= 500
    ? 75
    : 60;
  const serverRow: HealthRowData = {
    id: 'server',
    title: 'الخادم الرئيسي والاتصال اللحظي (API & WebSocket)',
    detail: serverDown
      ? serverHealth?.error || 'انقطع الاتصال المباشر بالسيرفر'
      : realtimeStatus === 'connecting'
      ? 'جارٍ إعادة الاتصال اللحظي بالخادم...'
      : `يعمل بثبات عبر البث اللحظي (${totalConnections} اتصال نشط)`,
    icon: <Server className={`w-4 h-4 ${serverDown ? 'text-rose-400' : 'text-sky-400'}`} />,
    status: serverDown ? 'error' : realtimeStatus === 'connecting' ? 'working' : 'ok',
    statusText: serverDown ? 'منقطع' : realtimeStatus === 'connecting' ? 'يتصل...' : serverPct >= 85 ? 'ممتاز' : 'جيد',
    meta: effectiveLatency > 0 ? `${effectiveLatency}ms` : '—',
    percent: serverPct,
  };

  const proxyActive = Boolean(cloudAutoSyncState?.serverProxyActive || sbProxy?.hasServiceKey);
  const autoRow: HealthRowData = (() => {
    if (cloudAutoSyncState && !cloudAutoSyncState.autoSyncEnabled) {
      return {
        id: 'auto-sync',
        title: 'الحفظ والرفع التلقائي في السحابة',
        detail: 'متوقف مؤقتاً من الإعدادات',
        icon: <CloudUpload className="w-4 h-4 text-slate-400" />,
        status: 'off',
        statusText: 'متوقف',
        meta: '—',
        percent: 0,
      };
    }
    if (cloudAutoSyncState?.phase === 'saving' || cloudAutoSyncState?.phase === 'pushing') {
      return {
        id: 'auto-sync',
        title: 'الحفظ والرفع التلقائي في السحابة',
        detail:
          cloudAutoSyncState.phase === 'saving'
            ? 'جارٍ حفظ التعديلات على السيرفر...'
            : 'جارٍ رفع البيانات تلقائياً إلى Supabase...',
        icon: <CloudUpload className="w-4 h-4 text-cyan-400" />,
        status: 'working',
        statusText: 'جارٍ الرفع',
        meta: 'الآن',
        percent: 75,
      };
    }
    if (!proxyActive) {
      return {
        id: 'auto-sync',
        title: 'الحفظ والرفع التلقائي في السحابة',
        detail: 'الحفظ على السيرفر شغّال — أضف SUPABASE_SERVICE_ROLE_KEY في Settings > Secrets لتفعيل الرفع السحابي التلقائي',
        icon: <CloudUpload className="w-4 h-4 text-amber-400" />,
        status: 'warn',
        statusText: 'ناقص مفتاح',
        meta: 'محلي فقط',
        percent: 45,
      };
    }
    if (cloudAutoSyncState?.phase === 'error') {
      return {
        id: 'auto-sync',
        title: 'الحفظ والرفع التلقائي في السحابة',
        detail: cloudAutoSyncState.error || 'تعثر آخر رفع تلقائي — سيتم المحاولة تلقائياً عند التعديل القادم',
        icon: <CloudUpload className="w-4 h-4 text-rose-400" />,
        status: 'error',
        statusText: 'تعثر الرفع',
        meta: cloudAutoSyncState.lastSyncLabel || '—',
        percent: 20,
      };
    }
    const okC = cloudAutoSyncState?.okCount;
    const totC = cloudAutoSyncState?.totalCount;
    return {
      id: 'auto-sync',
      title: 'الحفظ والرفع التلقائي في السحابة',
      detail:
        typeof okC === 'number' && typeof totC === 'number'
          ? `شغال تلقائياً بعد كل إجراء (${okC}/${totC} جدول محدّث)`
          : 'شغال تلقائياً بعد كل إجراء — يرفع كل الجداول إلى السحابة',
      icon: <CloudUpload className="w-4 h-4 text-emerald-400" />,
      status: cloudAutoSyncState?.phase === 'partial' ? 'warn' : 'ok',
      statusText: cloudAutoSyncState?.phase === 'partial' ? 'رفع جزئي' : 'يعمل ومحدّث',
      meta: cloudAutoSyncState?.lastSyncLabel || 'تلقائي',
      percent:
        typeof okC === 'number' && typeof totC === 'number' && totC > 0
          ? Math.round((okC / totC) * 100)
          : 100,
    };
  })();

  const sbPct = sbProxy?.ok
    ? sbProxy.totalTables > 0
      ? Math.round((sbProxy.okTables / sbProxy.totalTables) * 100)
      : 0
    : supabaseConnected
    ? 50
    : 0;
  const supabaseRow: HealthRowData = {
    id: 'supabase',
    title: 'قاعدة البيانات السحابية وجداولها (Supabase & RLS)',
    detail: !sbProxy
      ? 'جارٍ فحص حالة الجداول...'
      : !sbProxy.ok
      ? `تعذر الفحص: ${sbProxy.error || 'خطأ في الاتصال'}`
      : sbProxy.okTables === sbProxy.totalTables
      ? `جميع الجداول متصلة ومحمية عبر الخادم (${sbProxy.okTables}/${sbProxy.totalTables})`
      : sbProxy.rlsLocked > 0 && !sbProxy.hasServiceKey
      ? `${sbProxy.rlsLocked} جدول مقفل بـ RLS — أضف SUPABASE_SERVICE_ROLE_KEY لتفتح المزامنة`
      : `متصل ${sbProxy.okTables} من ${sbProxy.totalTables} جدول فقط`,
    icon: (
      <Database
        className={`w-4 h-4 ${
          sbProxy?.ok && sbProxy.okTables === sbProxy.totalTables
            ? 'text-emerald-400'
            : sbProxy?.ok === false || sbProxy?.okTables === 0
            ? 'text-rose-400'
            : 'text-amber-400'
        }`}
      />
    ),
    status: !sbProxy
      ? 'working'
      : !sbProxy.ok || sbProxy.okTables === 0
      ? 'error'
      : sbProxy.okTables < sbProxy.totalTables
      ? 'warn'
      : 'ok',
    statusText: !sbProxy
      ? 'يفحص...'
      : !sbProxy.ok || sbProxy.okTables === 0
      ? 'مشكلة'
      : sbProxy.okTables < sbProxy.totalTables
      ? 'جزئي'
      : 'محمي 100%',
    meta: sbProxy ? `${sbProxy.okTables}/${sbProxy.totalTables}` : '—',
    percent: sbPct,
  };

  const waConnected = waStatus?.status === 'connected';
  const waRow: HealthRowData = {
    id: 'whatsapp',
    title: 'بوابة واتساب (WhatsApp QR Bridge)',
    detail: !waStatus
      ? 'جارٍ الفحص...'
      : waConnected
      ? `مربوط وجاهز${waStatus.phone ? ` (${waStatus.phone})` : ''}`
      : waStatus.status === 'qr'
      ? 'بانتظار مسح رمز QR من تبويب التقارير'
      : waStatus.lastError || 'غير مرتبط حالياً — اربط الجهاز عبر QR لتفعيل الإرسال التلقائي',
    icon: (
      <MessageCircle
        className={`w-4 h-4 ${
          waConnected ? 'text-emerald-400' : waStatus?.status === 'error' ? 'text-rose-400' : 'text-amber-400'
        }`}
      />
    ),
    status: waConnected
      ? 'ok'
      : waStatus?.status === 'connecting'
      ? 'working'
      : waStatus?.status === 'error'
      ? 'error'
      : 'off',
    statusText: waConnected
      ? 'متصل'
      : waStatus?.status === 'qr'
      ? 'ينتظر QR'
      : waStatus?.status === 'connecting'
      ? 'يتصل...'
      : 'غير متصل',
    meta: waConnected ? 'QR OK' : 'QR',
    percent: waConnected ? 100 : waStatus?.status === 'qr' ? 30 : 0,
  };

  const findInt = (k: string) => integrations.find((i) => i.key === k);
  const makeIntRow = (
    key: string,
    title: string,
    readyDetail: string,
    icon: React.ReactNode
  ): HealthRowData => {
    const item = findInt(key);
    if (!item) {
      return {
        id: key,
        title,
        detail: 'اضغط «فحص الكل» لتحديث الحالة',
        icon,
        status: 'off',
        statusText: 'غير مفحوص',
        meta: '—',
        percent: 0,
      };
    }
    return {
      id: key,
      title,
      detail:
        item.status === 'ready'
          ? readyDetail
          : item.missingVars && item.missingVars.length > 0
          ? `ينقصه: ${item.missingVars.join('، ')}`
          : item.note,
      icon,
      status: item.status === 'ready' ? 'ok' : item.status === 'partial' ? 'warn' : 'off',
      statusText: item.status === 'ready' ? 'جاهز' : item.status === 'partial' ? 'ناقص' : 'غير مضبوط',
      meta: item.status === 'ready' ? 'Secrets OK' : `${item.missingVars?.length || 0} ناقص`,
      percent: item.status === 'ready' ? 100 : item.status === 'partial' ? 50 : 0,
    };
  };

  const rows: HealthRowData[] = [
    serverRow,
    autoRow,
    supabaseRow,
    waRow,
    makeIntRow(
      'jira',
      'تكامل Jira (تذاكر E-Payment)',
      'الاتصال بـ Jira مضبوط وجاهز.',
      <Wrench className="w-4 h-4 text-sky-400" />
    ),
    makeIntRow(
      'gemini',
      'محرك الذكاء الاصطناعي (AI SLA & Analytics)',
      'مفتاح Gemini AI مفعّل على الخادم.',
      <Sparkles className="w-4 h-4 text-cyan-300" />
    ),
    makeIntRow(
      'smtp',
      'البريد الإلكتروني (SMTP)',
      'إعدادات إرسال البريد مضبوطة وجاهزة.',
      <Mail className="w-4 h-4 text-teal-400" />
    ),
  ];

  const okCount = rows.filter((r) => r.status === 'ok').length;
  const issueCount = rows.filter((r) => r.status === 'error' || r.status === 'warn').length;

  return (
    <div className="bg-gradient-to-br from-[#062d47] via-[#073352] to-[#062a42] border border-sky-400/25 rounded-2xl p-4 sm:p-5 shadow-lg space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-sky-400/15">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs sm:text-sm font-black text-white">
              حالة خدمات المنظومة
            </h4>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
              {okCount}/{rows.length} شغّال
            </span>
            {issueCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-400/30">
                {issueCount} يحتاج مراجعة
              </span>
            )}
          </div>
          <p className="text-[11px] text-sky-100/70 mt-0.5">
            قائمة موحدة توضح فوراً أي خدمة شغالة أو متوقفة أو ينقصها إعداد
            {checkedAt ? ` • آخر فحص: ${checkedAt}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onSyncSupabaseNow && (
            <button
              type="button"
              onClick={onSyncSupabaseNow}
              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>مزامنة الآن</span>
            </button>
          )}
          <button
            type="button"
            onClick={probeAll}
            disabled={checking}
            className="px-3 py-1.5 rounded-xl bg-slate-950/50 border border-sky-400/30 text-sky-100 hover:bg-slate-950/75 text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'جارٍ الفحص...' : 'فحص الكل'}</span>
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {rows.map((row) => (
          <StatusRow key={row.id} row={row} />
        ))}
      </div>
    </div>
  );
};
