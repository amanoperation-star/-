import React from 'react';
import { Cloud, CloudUpload, CloudOff, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';

export type CloudAutoSyncPhase =
  | 'idle'
  | 'saving'
  | 'pushing'
  | 'synced'
  | 'partial'
  | 'error'
  | 'paused'
  | 'local_only';

export interface CloudAutoSyncState {
  phase: CloudAutoSyncPhase;
  autoSyncEnabled: boolean;
  serverProxyActive: boolean;
  lastSavedAt?: string;
  lastPushedAt?: string;
  lastSyncLabel?: string;
  okCount?: number;
  totalCount?: number;
  error?: string;
  trigger?: 'auto' | 'manual';
}

interface CloudAutoSyncBarProps {
  state: CloudAutoSyncState;
  variant?: 'card' | 'strip' | 'dark-strip';
  onOpenSettings?: () => void;
  onSyncNow?: () => void;
  className?: string;
}

const getMetrics = (state: CloudAutoSyncState) => {
  const hasCounts =
    typeof state.totalCount === 'number' &&
    state.totalCount > 0 &&
    typeof state.okCount === 'number';
  const ratioPct = hasCounts
    ? Math.round(((state.okCount || 0) / (state.totalCount || 1)) * 100)
    : 0;

  if (!state.autoSyncEnabled) {
    return {
      percent: 0,
      label: 'متوقف',
      subtitle: 'الرفع التلقائي للسحابة متوقف مؤقتاً — الحفظ المحلي على الخادم مستمر',
      badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/30',
      iconTone: 'text-slate-400',
      pulse: false,
      mode: 'paused' as const,
      timeText: state.lastSyncLabel || '—',
    };
  }

  if (state.phase === 'saving' || state.phase === 'pushing') {
    return {
      percent: state.phase === 'saving' ? 58 : 84,
      label: state.phase === 'saving' ? 'جارٍ الحفظ...' : 'جارٍ الرفع...',
      subtitle:
        state.phase === 'saving'
          ? 'جارٍ حفظ التعديلات تلقائياً على الخادم تمهيداً لرفعها للسحابة'
          : 'جارٍ الرفع الشامل التلقائي لكل الجداول إلى السحابة الآن...',
      badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/40',
      iconTone: 'text-sky-400',
      pulse: true,
      mode: 'working' as const,
      timeText: state.lastSyncLabel || 'الآن',
    };
  }

  if (!state.serverProxyActive) {
    const saved = Boolean(state.lastSavedAt);
    return {
      percent: saved ? 45 : 22,
      label: saved ? 'حفظ محلي نشط' : 'انتظار المفتاح',
      subtitle: saved
        ? 'الحفظ التلقائي على الخادم يعمل — أضف SUPABASE_SERVICE_ROLE_KEY لتفعيل الرفع السحابي التلقائي'
        : 'بانتظار إضافة SUPABASE_SERVICE_ROLE_KEY في Settings > Secrets لتفعيل الرفع التلقائي',
      badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/40',
      iconTone: 'text-amber-400',
      pulse: false,
      mode: 'local' as const,
      timeText: state.lastSavedAt
        ? new Date(state.lastSavedAt).toLocaleTimeString('ar-EG')
        : 'غير مفعّل',
    };
  }

  if (state.phase === 'error') {
    return {
      percent: hasCounts ? Math.max(12, ratioPct) : 15,
      label: 'تعثر الرفع',
      subtitle: state.error || 'تعذر الرفع التلقائي للسحابة — سيُعاد المحاولة تلقائياً عند الإجراء التالي',
      badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-400/40',
      iconTone: 'text-rose-400',
      pulse: false,
      mode: 'error' as const,
      timeText: state.lastSyncLabel || '—',
    };
  }

  if (state.phase === 'partial') {
    return {
      percent: hasCounts ? ratioPct : 72,
      label: 'رفع جزئي',
      subtitle: `تم الرفع التلقائي لـ ${state.okCount ?? 0}/${state.totalCount ?? 11} جدول إلى السحابة`,
      badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/40',
      iconTone: 'text-amber-400',
      pulse: false,
      mode: 'partial' as const,
      timeText: state.lastSyncLabel || '—',
    };
  }

  if (state.phase === 'synced' || (hasCounts && state.okCount === state.totalCount)) {
    return {
      percent: 100,
      label: 'نشط ومحدّث',
      subtitle: `الحفظ والرفع التلقائي شغال في السحابة${
        hasCounts ? ` (${state.okCount}/${state.totalCount} جدول)` : ''
      }`,
      badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/35',
      iconTone: 'text-sky-400',
      pulse: false,
      mode: 'synced' as const,
      timeText: state.lastSyncLabel || 'محدّث الآن',
    };
  }

  return {
    percent: 78,
    label: 'تلقائي جاهز',
    subtitle: 'المزامنة السحابية والرفع التلقائي يعمل بعد أي إجراء أو تعديل',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/35',
    iconTone: 'text-sky-400',
    pulse: false,
    mode: 'synced' as const,
    timeText: state.lastSyncLabel || 'مراقبة نشطة',
  };
};

export const CloudAutoSyncBar: React.FC<CloudAutoSyncBarProps> = ({
  state,
  variant = 'strip',
  onOpenSettings,
  onSyncNow,
  className = '',
}) => {
  const m = getMetrics(state);
  const isDarkSurface = variant === 'dark-strip';
  const totalSegments = variant === 'strip' ? 28 : 36;
  const filledSegments = Math.round((m.percent / 100) * totalSegments);

  const renderIcon = () => {
    if (!state.autoSyncEnabled) {
      return <CloudOff className={`w-4 h-4 shrink-0 ${m.iconTone}`} />;
    }
    if (m.mode === 'working') {
      return <CloudUpload className={`w-4 h-4 shrink-0 animate-pulse ${m.iconTone}`} />;
    }
    if (m.mode === 'error') {
      return <AlertTriangle className={`w-4 h-4 shrink-0 ${m.iconTone}`} />;
    }
    if (m.mode === 'synced') {
      return <CheckCircle2 className={`w-4 h-4 shrink-0 ${m.iconTone}`} />;
    }
    return <Cloud className={`w-4 h-4 shrink-0 ${m.iconTone}`} />;
  };

  const renderLedTrack = () => (
    <div
      dir="ltr"
      className={`inline-flex items-center gap-[3px] px-1.5 py-1 rounded-lg border shadow-inner shrink-0 ${
        isDarkSurface
          ? 'bg-slate-950/90 border-slate-700/80'
          : 'bg-slate-100/90 dark:bg-slate-950/90 border-slate-300 dark:border-slate-700/80'
      }`}
      role="progressbar"
      aria-valuenow={m.percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`حالة الحفظ والرفع التلقائي ${m.percent}%`}
    >
      {Array.from({ length: totalSegments }).map((_, idx) => {
        const isFilled = idx < filledSegments;
        const ratio = idx / (totalSegments - 1);
        let segmentColor = '';
        if (isFilled) {
          if (m.mode === 'error') {
            segmentColor =
              ratio < 0.5
                ? 'bg-gradient-to-b from-amber-300 via-orange-500 to-orange-600 shadow-[0_0_4px_rgba(249,115,22,0.45)]'
                : 'bg-gradient-to-b from-rose-400 to-rose-600 shadow-[0_0_4px_rgba(244,63,94,0.45)]';
          } else if (m.mode === 'local') {
            segmentColor =
              ratio < 0.65
                ? 'bg-gradient-to-b from-sky-300 via-sky-500 to-blue-600 shadow-[0_0_4px_rgba(56,189,248,0.4)]'
                : 'bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-500 shadow-[0_0_4px_rgba(250,204,21,0.4)]';
          } else if (ratio < 0.56) {
            segmentColor =
              'bg-gradient-to-b from-sky-300 via-sky-500 to-blue-600 shadow-[0_0_4px_rgba(56,189,248,0.45)]';
          } else if (ratio < 0.80) {
            segmentColor =
              'bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-400 shadow-[0_0_4px_rgba(250,204,21,0.4)]';
          } else if (ratio < 0.93) {
            segmentColor =
              'bg-gradient-to-b from-amber-400 via-orange-500 to-orange-600 shadow-[0_0_4px_rgba(249,115,22,0.45)]';
          } else {
            segmentColor =
              'bg-gradient-to-b from-emerald-300 via-emerald-500 to-teal-600 shadow-[0_0_5px_rgba(16,185,129,0.55)]';
          }
        } else {
          segmentColor = isDarkSurface
            ? 'bg-sky-200/15'
            : 'bg-slate-300/70 dark:bg-sky-200/15';
        }
        return (
          <span
            key={idx}
            className={`${
              variant === 'strip' ? 'w-[4px] sm:w-[5px] h-[13px]' : 'w-[5px] sm:w-[6px] h-[16px]'
            } rounded-[2px] transition-all duration-300 ${
              m.pulse && isFilled ? 'animate-pulse' : ''
            } ${segmentColor}`}
            style={
              m.pulse && isFilled
                ? { animationDelay: `${(idx % 6) * 80}ms` }
                : undefined
            }
          />
        );
      })}
    </div>
  );

  if (variant === 'strip') {
    return (
      <div
        className={`w-full rounded-2xl border px-3.5 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-white/95 dark:bg-[#062d49]/95 border-slate-200/90 dark:border-sky-500/20 shadow-xs backdrop-blur-md transition ${className}`}
      >
        <div
          onClick={onOpenSettings}
          role={onOpenSettings ? 'button' : undefined}
          tabIndex={onOpenSettings ? 0 : undefined}
          onKeyDown={
            onOpenSettings
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenSettings();
                  }
                }
              : undefined
          }
          className={`flex items-center gap-2.5 min-w-0 ${onOpenSettings ? 'cursor-pointer hover:opacity-90' : ''}`}
          title={onOpenSettings ? 'اضغط لفتح إعدادات السحابة والحماية' : undefined}
        >
          {renderIcon()}
          <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-xs font-black text-slate-900 dark:text-white whitespace-nowrap">
              مؤشر الحفظ والرفع التلقائي في السحابة
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-300/85 truncate">
              {m.subtitle}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {renderLedTrack()}
          <div className="flex items-center gap-2 text-xs">
            <strong className="font-mono text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              {m.percent}%
            </strong>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${m.badgeClass}`}>
              {m.label}
            </span>
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              ({m.timeText})
            </span>
            {onSyncNow && (
              <button
                type="button"
                onClick={onSyncNow}
                disabled={m.mode === 'working'}
                title="تنفيذ رفع شامل فوري الآن"
                className="p-1 rounded-lg border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${m.mode === 'working' ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
        isDarkSurface
          ? 'bg-[#042b49]/95 border-sky-400/20 text-white'
          : 'bg-slate-50 dark:bg-[#062d49]/95 border-slate-200 dark:border-sky-500/20'
      } ${className}`}
    >
      <div className="space-y-0.5 min-w-0">
        <div
          className={`flex items-center gap-2 font-black text-xs ${
            isDarkSurface ? 'text-white' : 'text-slate-800 dark:text-white'
          }`}
        >
          {renderIcon()}
          <span>مؤشر الحفظ والرفع التلقائي اللحظي في السحابة</span>
        </div>
        <p
          className={`text-[11px] leading-relaxed ${
            isDarkSurface ? 'text-slate-300/90' : 'text-slate-500 dark:text-slate-300/85'
          }`}
        >
          {m.subtitle}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 shrink-0">
        {renderLedTrack()}
        <div className="flex items-center gap-2 text-xs">
          <strong
            className={`font-mono text-sm font-black ${
              isDarkSurface ? 'text-white' : 'text-slate-900 dark:text-white'
            }`}
          >
            {m.percent}%
          </strong>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${m.badgeClass}`}>
            {m.label}
          </span>
          <span
            className={`font-mono text-[11px] whitespace-nowrap ${
              isDarkSurface ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            ({m.timeText})
          </span>
        </div>
      </div>
    </div>
  );
};
