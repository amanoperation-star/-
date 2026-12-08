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
  generalSettings?: GeneralSettings;
  activeTicketsCount?: number;
  breachedCount?: number;
}

export const WelcomeHeroBanner: React.FC<WelcomeHeroBannerProps> = ({
  currentUser,
  onOpenIssues,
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

  return (
    <div className="relative overflow-hidden rounded-3xl bg-[#00243A]/85 border border-[#00B4C7]/30 p-6 sm:p-8 shadow-[0_20px_50px_rgba(0,16,30,0.65)] text-white backdrop-blur-xl mb-6 select-none" dir={direction}>
      {/* Ambient background glows matching TOOL Deep Navy & Cyan identity */}
      <div className="absolute -top-12 right-1/4 w-96 h-96 bg-[#00B4C7]/14 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-12 left-10 w-72 h-72 bg-[#0866FF]/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#00B4C7]/60 to-transparent" />

      <div className="relative z-10 space-y-4 max-w-5xl">
        {/* Top Capsule Badge */}
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#002B43]/90 border border-[#00B4C7]/45 text-[#38DFF2] shadow-[0_0_14px_rgba(0,180,199,0.25)]">
            <Sparkles className="w-3.5 h-3.5 text-[#38DFF2]" />
            <span>{badgeText}</span>
          </span>
        </div>

        {/* Headline with Greeting and Waving Hand Emoji */}
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white flex items-center gap-2.5 tracking-tight">
          <span>{greetingPrefix} {userName}</span>
          <span className="inline-block animate-wave origin-bottom-right">👋</span>
        </h2>

        {/* Description Paragraph */}
        <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed font-normal max-w-4xl text-justify">
          {descText}
        </p>

        {/* Quick Action CTA Buttons */}
        <div className="pt-2 flex flex-wrap items-center gap-3">
          {/* Primary TOOL Gradient Button (Cyan -> Electric Blue -> Purple) */}
          <button
            type="button"
            onClick={onOpenIssues}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#00B4C7] via-[#0866FF] to-[#8B24FF] hover:brightness-110 text-white font-black text-xs sm:text-sm flex items-center gap-2.5 border border-[#00B4C7]/45 shadow-[0_6px_22px_rgba(8,102,255,0.42)] hover:shadow-[0_10px_28px_rgba(0,180,199,0.5)] transition-all duration-200 active:scale-95 cursor-pointer"
          >
            <BarChart3 className="w-4 h-4 text-white stroke-[2.5]" />
            <span className="tracking-wide">{primaryBtnText}</span>
            <span className="bg-white/20 text-white text-[10px] font-mono tabular-nums font-bold px-2 py-0.5 rounded-full border border-white/25 mr-1">
              {activeTicketsCount} {isEn ? 'Active' : 'نشطة'}
            </span>
          </button>

          {/* Secondary Translucent Navy Glass Button */}
          {showSecondary && (
            <button
              type="button"
              onClick={onOpenIssues}
              className="px-5 py-2.5 rounded-2xl bg-[#002B43]/80 hover:bg-[#003452] text-slate-100 hover:text-white border border-[#00B4C7]/35 hover:border-[#00B4C7]/70 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all duration-200 active:scale-95 cursor-pointer shadow-sm"
            >
              <ListTodo className="w-4 h-4 text-[#38DFF2]" />
              <span>{secondaryBtnText}</span>
              <ArrowLeft className={`w-3.5 h-3.5 text-[#38DFF2] ${isEn ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
