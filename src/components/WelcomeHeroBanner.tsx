import React from 'react';
import { 
  BarChart3, 
  Sparkles, 
  ArrowLeft, 
  ListTodo
} from 'lucide-react';
import { AppUser, GeneralSettings } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface WelcomeHeroBannerProps {
  currentUser: AppUser;
  onOpenIssues: () => void;
  onOpenDashboard?: () => void;
  onOpenCustomerPortal?: () => void;
  onOpenAnalytics?: () => void;
  onOpenIssueMgmt?: () => void;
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
  // Customizable settings with elegant fallbacks matching user's screenshot
  const isEn = language === 'en';
  const badgeText = isEn 
    ? (generalSettings?.welcomeBannerBadge ? generalSettings.welcomeBannerBadge : 'TOOL • T.O.O.L')
    : (generalSettings?.welcomeBannerBadge || 'TOOL • T.O.O.L');

  const greetingPrefix = isEn ? 'Welcome back,' : (generalSettings?.welcomeBannerTitlePrefix || 'مرحباً بك مجدداً، أ.');
  const descText = isEn
    ? 'A unified TOOL platform to manage issues, monitor operational performance, and drive SLA & CSAT excellence in real-time.'
    : (generalSettings?.welcomeBannerDesc || 
       'منظومة TOOL الموحدة لإدارة العمليات والمشكلات، مراقبة الأداء التشغيلي، وتتبع اتفاقيات مستوى الخدمة (SLA) ورضا العملاء في الوقت الفعلي.');
  const primaryBtnText = isEn ? 'Tickets & Metrics' : (generalSettings?.welcomeBannerPrimaryBtnText || 'تقارير وسجل المشاكل');
  const secondaryBtnText = isEn ? 'Open Tickets Log' : (generalSettings?.welcomeBannerSecondaryBtnText || 'فتح سجل البلاغات فوراً');
  const showSecondary = generalSettings?.welcomeBannerShowSecondaryBtn !== false;

  const userName = currentUser?.name || (isEn ? 'Ahmed Al-Otaibi' : 'أحمد العتيبي');
  const hasAnyAction = canOpenIssues || (canOpenAnalytics && !!onOpenAnalytics) || (canOpenIssueMgmt && !!onOpenIssueMgmt);

  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-700 via-sky-800 to-cyan-900 dark:from-[#00243A]/85 dark:via-[#00243A]/85 dark:to-[#00243A]/85 border border-sky-600/80 dark:border-[#00B4C7]/30 p-6 sm:p-8 shadow-[0_18px_42px_-12px_rgba(3,105,161,0.45)] dark:shadow-[0_20px_50px_rgba(0,16,30,0.65)] text-white backdrop-blur-xl mb-6 select-none" dir={direction}>
      {/* Ambient background glows */}
      <div className="absolute -top-12 right-1/4 w-96 h-96 bg-sky-400/25 dark:bg-[#00B4C7]/14 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-12 left-10 w-72 h-72 bg-cyan-400/20 dark:bg-[#0866FF]/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-sky-300/70 dark:via-[#00B4C7]/60 to-transparent" />

      <div className="relative z-10 space-y-4 max-w-5xl">
        {/* Top Capsule Badge */}
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/15 dark:bg-[#002B43]/90 border border-white/30 dark:border-[#00B4C7]/45 text-sky-50 dark:text-[#38DFF2] shadow-xs dark:shadow-[0_0_14px_rgba(0,180,199,0.25)]">
            <Sparkles className="w-3.5 h-3.5 text-sky-200 dark:text-[#38DFF2]" />
            <span>{badgeText}</span>
          </span>
        </div>

        {/* Headline with Greeting and Waving Hand Emoji */}
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white flex items-center gap-2.5 tracking-tight drop-shadow-xs">
          <span>{greetingPrefix} {userName}</span>
          <span className="inline-block animate-wave origin-bottom-right">👋</span>
        </h2>

        {/* Description Paragraph */}
        <p className="text-xs sm:text-sm text-sky-100/95 dark:text-slate-200/90 leading-relaxed font-normal max-w-4xl text-justify">
          {descText}
        </p>

        {/* Quick Action CTA Buttons (Permission-gated) */}
        {hasAnyAction && (
          <div className="pt-2 flex flex-wrap items-center gap-3">
            {canOpenIssues && (
              <button
                type="button"
                onClick={onOpenIssues}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-sky-400 via-sky-500 to-cyan-500 dark:from-[#00B4C7] dark:via-[#0866FF] dark:to-[#8B24FF] hover:brightness-105 text-white font-black text-xs sm:text-sm flex items-center gap-2.5 border border-sky-300/60 dark:border-[#00B4C7]/45 shadow-[0_8px_22px_rgba(0,0,0,0.22)] dark:shadow-[0_6px_22px_rgba(8,102,255,0.42)] transition-all duration-200 active:scale-95 cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-white stroke-[2.5]" />
                <span className="tracking-wide">{primaryBtnText}</span>
                <span className="bg-white/25 text-white text-[10px] font-mono tabular-nums font-bold px-2 py-0.5 rounded-full border border-white/30 mr-1">
                  {activeTicketsCount} {isEn ? 'Active' : 'نشطة'}
                </span>
              </button>
            )}

            {canOpenIssues && showSecondary && (
              <button
                type="button"
                onClick={onOpenIssues}
                className="px-5 py-2.5 rounded-2xl bg-white hover:bg-sky-50 text-sky-900 hover:text-sky-950 border border-white/80 dark:bg-[#002B43]/80 dark:hover:bg-[#003452] dark:text-slate-100 dark:hover:text-white dark:border-[#00B4C7]/35 dark:hover:border-[#00B4C7]/70 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all duration-200 active:scale-95 cursor-pointer shadow-sm"
              >
                <ListTodo className="w-4 h-4 text-sky-700 dark:text-[#38DFF2]" />
                <span>{secondaryBtnText}</span>
                <ArrowLeft className={`w-3.5 h-3.5 text-sky-700 dark:text-[#38DFF2] ${isEn ? 'rotate-180' : ''}`} />
              </button>
            )}

            {!canOpenIssues && canOpenIssueMgmt && onOpenIssueMgmt && (
              <button
                type="button"
                onClick={onOpenIssueMgmt}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-sky-400 via-sky-500 to-cyan-500 dark:from-[#00B4C7] dark:via-[#0866FF] dark:to-[#8B24FF] hover:brightness-105 text-white font-black text-xs sm:text-sm flex items-center gap-2.5 border border-sky-300/60 dark:border-[#00B4C7]/45 shadow-[0_8px_22px_rgba(0,0,0,0.22)] dark:shadow-[0_6px_22px_rgba(8,102,255,0.42)] transition-all duration-200 active:scale-95 cursor-pointer"
              >
                <ListTodo className="w-4 h-4 text-white stroke-[2.5]" />
                <span>{isEn ? 'Open Issue Management' : 'فتح إدارة المشاكل'}</span>
                <ArrowLeft className={`w-3.5 h-3.5 text-white ${isEn ? 'rotate-180' : ''}`} />
              </button>
            )}

            {!canOpenIssues && canOpenAnalytics && onOpenAnalytics && (
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="px-5 py-2.5 rounded-2xl bg-white hover:bg-sky-50 text-sky-900 hover:text-sky-950 border border-white/80 dark:bg-[#002B43]/80 dark:hover:bg-[#003452] dark:text-slate-100 dark:hover:text-white dark:border-[#00B4C7]/35 dark:hover:border-[#00B4C7]/70 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all duration-200 active:scale-95 cursor-pointer shadow-sm"
              >
                <BarChart3 className="w-4 h-4 text-sky-700 dark:text-[#38DFF2]" />
                <span>{isEn ? 'Performance Reports' : 'تقارير الأداء'}</span>
                <ArrowLeft className={`w-3.5 h-3.5 text-sky-700 dark:text-[#38DFF2] ${isEn ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
