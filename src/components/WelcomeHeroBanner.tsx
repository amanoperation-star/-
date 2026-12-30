import React from 'react';
import {
  BarChart3,
  ArrowLeft,
  Headset,
  Wrench,
} from 'lucide-react';
import { AppUser, GeneralSettings } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { AmanToolLogo } from './AmanToolLogo';

interface WelcomeHeroBannerProps {
  currentUser: AppUser;
  onOpenIssues: () => void;
  onOpenDashboard?: () => void;
  onOpenCustomerPortal?: () => void;
  onOpenAnalytics?: () => void;
  onOpenIssueMgmt?: () => void;
  onOpenModules?: () => void;
  canOpenIssues?: boolean;
  canOpenAnalytics?: boolean;
  canOpenIssueMgmt?: boolean;
  generalSettings?: GeneralSettings;
  activeTicketsCount?: number;
  breachedCount?: number;
}

export const WelcomeHeroBanner: React.FC<WelcomeHeroBannerProps> = ({
  currentUser,
  onOpenIssues,
  onOpenAnalytics,
  onOpenIssueMgmt,
  canOpenIssues = true,
  canOpenAnalytics = false,
  canOpenIssueMgmt = false,
  generalSettings,
  activeTicketsCount = 0,
}) => {
  const { language, direction } = useLanguage();
  const isEn = language === 'en';

  const systemName = (generalSettings?.appName || 'AMAN TOOL').trim() || 'AMAN TOOL';
  const greetingPrefix = isEn
    ? 'Welcome back,'
    : generalSettings?.welcomeBannerTitlePrefix || 'مرحباً بك مجدداً، أ.';
  const descText = isEn
    ? `Unified ${systemName} workspace to track tickets, coordinate departments, and monitor operational SLA performance in real time.`
    : generalSettings?.welcomeBannerDesc ||
      `منظومة ${systemName} الموحدة لإدارة العمليات والمشكلات، ربط مسارات العمل، ومراقبة الأداء التشغيلي واتفاقيات الخدمة في مكان واحد.`;
  const primaryBtnText = isEn
    ? 'Tickets & Metrics'
    : generalSettings?.welcomeBannerPrimaryBtnText || 'تقارير وسجل المشاكل';
  const secondaryBtnText = isEn
    ? 'Open Tickets Log'
    : generalSettings?.welcomeBannerSecondaryBtnText || 'فتح سجل البلاغات فوراً';
  const showSecondary = generalSettings?.welcomeBannerShowSecondaryBtn !== false;

  const userName = currentUser?.name || (isEn ? 'Ahmed Al-Otaibi' : 'أحمد العتيبي');
  const hasAnyAction =
    canOpenIssues ||
    (canOpenAnalytics && !!onOpenAnalytics) ||
    (canOpenIssueMgmt && !!onOpenIssueMgmt);

  return (
    <div
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0284C7] via-[#0369A1] to-[#075985] dark:from-[#06324E] dark:via-[#08456A] dark:to-[#04243A] border border-sky-300/45 dark:border-[#38BDF8]/35 px-6 py-6 sm:px-8 sm:py-7 shadow-[0_18px_40px_-14px_rgba(2,132,199,0.42)] dark:shadow-[0_20px_48px_-14px_rgba(4,24,42,0.65)] text-white mb-6"
      dir={direction}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-12 w-72 h-72 rounded-full bg-cyan-300/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-10 w-80 h-80 rounded-full bg-sky-400/18 blur-3xl"
      />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-3">
            <AmanToolLogo
              systemName={systemName}
              variant="dark"
              size="sm"
            />
            <span aria-hidden="true" className="text-sky-200/50 hidden sm:inline">
              ·
            </span>
            <span className="text-xs font-bold text-cyan-100/95 tracking-wide">
              {isEn ? 'Smarter Operations.. Greater Impact' : 'عمليات أكثر ذكاءً.. وتأثير أكبر'}
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight text-balance">
            {greetingPrefix} {userName}
          </h2>

          <p className="text-xs sm:text-sm text-sky-50/90 leading-relaxed">
            {descText}
          </p>
        </div>

        {hasAnyAction && (
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {canOpenIssues && (
              <button
                type="button"
                onClick={onOpenIssues}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#00B4C7] via-[#0866FF] to-[#7C3AED] hover:brightness-110 text-white font-bold text-xs sm:text-sm flex items-center gap-2.5 border border-cyan-300/40 shadow-[0_10px_26px_-6px_rgba(8,102,255,0.5)] transition-all duration-200 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <BarChart3 className="w-4 h-4 text-white stroke-[2.3]" />
                <span>{primaryBtnText}</span>
                <span className="text-[11px] font-mono tabular-nums font-bold text-cyan-100 bg-white/15 px-2 py-0.5 rounded-lg">
                  {activeTicketsCount} {isEn ? 'Active' : 'نشطة'}
                </span>
              </button>
            )}

            {canOpenIssues && showSecondary && (
              <button
                type="button"
                onClick={onOpenIssues}
                className="px-5 py-2.5 rounded-2xl bg-white/95 hover:bg-white text-[#072642] border border-white/80 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all duration-200 active:scale-95 cursor-pointer shadow-sm whitespace-nowrap"
              >
                <Headset className="w-4 h-4 text-[#0866FF]" />
                <span>{secondaryBtnText}</span>
                <ArrowLeft
                  className={`w-3.5 h-3.5 text-[#0866FF] ${isEn ? 'rotate-180' : ''}`}
                />
              </button>
            )}

            {!canOpenIssues && canOpenIssueMgmt && onOpenIssueMgmt && (
              <button
                type="button"
                onClick={onOpenIssueMgmt}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105 text-white font-bold text-xs sm:text-sm flex items-center gap-2.5 border border-emerald-300/40 shadow-lg transition-all duration-200 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-4 h-4 text-white" />
                <span>{isEn ? 'Open Service Ops' : 'فتح الأعطال التشغيلية'}</span>
                <ArrowLeft className={`w-3.5 h-3.5 text-white ${isEn ? 'rotate-180' : ''}`} />
              </button>
            )}

            {!canOpenIssues && canOpenAnalytics && onOpenAnalytics && (
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="px-5 py-2.5 rounded-2xl bg-white/95 hover:bg-white text-[#072642] border border-white/80 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all duration-200 active:scale-95 cursor-pointer shadow-sm whitespace-nowrap"
              >
                <BarChart3 className="w-4 h-4 text-[#0866FF]" />
                <span>{isEn ? 'Performance Reports' : 'تقارير الأداء'}</span>
                <ArrowLeft
                  className={`w-3.5 h-3.5 text-[#0866FF] ${isEn ? 'rotate-180' : ''}`}
                />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
