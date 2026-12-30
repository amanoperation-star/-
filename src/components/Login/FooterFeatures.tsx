import React from 'react';
import { CalendarCheck, Clock, TrendingUp, ShieldCheck } from 'lucide-react';

interface FooterFeaturesProps {
  isEn: boolean;
  direction: 'rtl' | 'ltr';
  onOpenCustomerPortal?: () => void;
  onFocusLogin: () => void;
}

/**
 * Full-width dark navy curved footer featuring exactly four corporate capabilities
 * in a single horizontal row on desktop:
 * Visual order matching reference image (RTL):
 *   Rightmost -> مزامنة SLA | تقارير CSAT | موقف العميل | تابع الأنشطة <- Leftmost
 */
export const FooterFeatures: React.FC<FooterFeaturesProps> = ({
  isEn,
  direction,
  onOpenCustomerPortal,
  onFocusLogin,
}) => {
  const features = [
    {
      key: 'sla',
      icon: ShieldCheck,
      ar: 'مزامنة SLA',
      en: 'SLA Sync',
      onClick: onFocusLogin,
    },
    {
      key: 'csat',
      icon: TrendingUp,
      ar: 'تقارير CSAT',
      en: 'CSAT Reports',
      onClick: onFocusLogin,
    },
    {
      key: 'customer',
      icon: Clock,
      ar: 'موقف العميل',
      en: 'Customer Status',
      onClick: onOpenCustomerPortal || onFocusLogin,
    },
    {
      key: 'activities',
      icon: CalendarCheck,
      ar: 'تابع الأنشطة',
      en: 'Track Activities',
      onClick: onFocusLogin,
    },
  ];

  return (
    <footer
      dir={direction}
      className="relative shrink-0 w-full z-30 select-none"
    >
      {/* Flowing Curved Upper Edge blending seamlessly from the blue backdrop into the dark navy bar */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 24"
        preserveAspectRatio="none"
        className="block w-full h-3.5 sm:h-4 -mb-px pointer-events-none"
      >
        <defs>
          <linearGradient id="amanFooterEdgeGlow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00D5E5" stopOpacity="0.18" />
            <stop offset="32%" stopColor="#69E8F0" stopOpacity="0.55" />
            <stop offset="68%" stopColor="#00B5C5" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#003B64" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0,24 L0,14 C240,2 560,0 920,11 C1160,18 1320,17 1440,9 L1440,24 Z"
          fill="#002544"
          fillOpacity="0.96"
        />
        <path
          d="M0,14 C240,2 560,0 920,11 C1160,18 1320,17 1440,9"
          fill="none"
          stroke="url(#amanFooterEdgeGlow)"
          strokeWidth="1.4"
        />
      </svg>

      {/* Main Dark Navy Features Band */}
      <div className="w-full bg-[#002544]/98 backdrop-blur-md border-t border-white/10 px-3 sm:px-8 lg:px-14 py-1.5 sm:py-2 shadow-[0_-10px_28px_rgba(0,18,36,0.5)]">
        <div
          className={`w-full max-w-[1280px] mx-auto grid grid-cols-2 sm:grid-cols-4 gap-y-1.5 gap-x-2 sm:gap-0 sm:divide-x ${
            isEn ? '' : 'sm:divide-x-reverse'
          } divide-[#69E8F0]/22`}
        >
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <button
                key={feat.key}
                type="button"
                onClick={feat.onClick}
                className="group flex items-center justify-center gap-2 sm:gap-2.5 px-2 sm:px-3 py-1 text-white hover:text-[#69E8F0] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D5E5]/50 rounded-lg"
              >
                <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#00D5E5] group-hover:text-[#69E8F0] shrink-0 stroke-[2] transition-colors" />
                <span className="text-[11px] sm:text-sm font-bold whitespace-nowrap tracking-wide">
                  {isEn ? feat.en : feat.ar}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </footer>
  );
};
