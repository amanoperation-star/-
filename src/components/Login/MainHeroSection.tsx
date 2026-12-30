import React from 'react';
import { BrandHeader } from './BrandHeader';
import { LaptopDashboard } from './LaptopDashboard';
import { FloatingFeatureIcons } from './FloatingFeatureIcons';

interface MainHeroSectionProps {
  systemName: string;
  isEn: boolean;
  direction: 'rtl' | 'ltr';
}

export const MainHeroSection: React.FC<MainHeroSectionProps> = ({
  systemName,
  isEn,
  direction,
}) => {
  return (
    <section
      dir={direction}
      aria-label={isEn ? 'AMAN TOOL Brand Overview' : 'نبذة عن منظومة AMAN TOOL'}
      className="order-2 lg:order-1 lg:col-span-7 flex flex-col items-center text-center justify-center gap-3 sm:gap-4 tool-fade-up"
    >
      {/* Top-Left Branding Area Logo */}
      <BrandHeader systemName={systemName} />

      {/* Main Headline & Supporting Two-Line Description */}
      <div className="space-y-2.5 max-w-2xl px-2 tool-fade-up tool-fade-delay-1">
        <h1 className="text-[28px] sm:text-4xl lg:text-[42px] xl:text-[46px] font-black leading-[1.2] tracking-tight text-balance drop-shadow-[0_4px_16px_rgba(0,18,38,0.35)]">
          <span className="text-white">
            {isEn ? 'Smarter Operations..' : 'عمليات أكثر ذكاءً..'}
          </span>{' '}
          <span className="text-[#00D5E5]">
            {isEn ? 'Greater Impact' : 'وتأثير أكبر'}
          </span>
        </h1>
        <p className="text-xs sm:text-sm lg:text-[15.5px] text-white/92 leading-[1.7] max-w-[540px] mx-auto font-medium text-balance">
          {isEn
            ? 'A new dimension to manage your business through Aman. Track your company operations, connect your services, and monitor performance, reports and service in one place.'
            : 'تعدد جديد لإدارة أعمالك عبر أمان، تابع أعمال شركتك، اربط خدماتك وراقب الأداء والتقارير والخدمة في مكان واحد.'}
        </p>
      </div>

      {/* 3D Silver Laptop Stage with Glowing Cyan Light Trail Behind/Around + 3 Floating Feature Icons */}
      <div className="relative w-full max-w-[700px] pt-2 pb-1 px-2 sm:px-8 flex items-center justify-center tool-fade-up tool-fade-delay-2">
        {/* Subtle Glowing Cyan Light Trail curving behind the laptop from left to right */}
        <svg
          aria-hidden="true"
          viewBox="0 0 740 340"
          className="pointer-events-none absolute inset-0 w-full h-full z-0 overflow-visible"
        >
          <defs>
            <filter id="amanTrailGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="amanTrailGrad" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#00D5E5" stopOpacity="0" />
              <stop offset="16%" stopColor="#69E8F0" stopOpacity="0.92" />
              <stop offset="50%" stopColor="#00D5E5" stopOpacity="0.65" />
              <stop offset="84%" stopColor="#69E8F0" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#00B5C5" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="amanTrailSecondary" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#00B5C5" stopOpacity="0" />
              <stop offset="28%" stopColor="#00D5E5" stopOpacity="0.52" />
              <stop offset="72%" stopColor="#69E8F0" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#00518A" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Back sweeping futuristic light trail */}
          <path
            d="M 10,235 C 95,120 620,105 730,225"
            fill="none"
            stroke="url(#amanTrailGrad)"
            strokeWidth="2.6"
            filter="url(#amanTrailGlow)"
            opacity="0.82"
          />
          {/* Lower ambient cyan ribbon curve */}
          <path
            d="M 30,220 C 125,290 610,290 715,212"
            fill="none"
            stroke="url(#amanTrailSecondary)"
            strokeWidth="2"
            filter="url(#amanTrailGlow)"
            opacity="0.72"
          />
        </svg>

        {/* Soft ambient cyan glow behind the laptop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[78%] h-[68%] rounded-full z-0 opacity-42"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(0,213,229,0.42) 0%, rgba(0,115,180,0.18) 52%, transparent 78%)',
            filter: 'blur(26px)',
          }}
        />

        {/* Exactly 3 Floating Feature Icons Outside the Laptop */}
        <FloatingFeatureIcons />

        {/* Central 3D Laptop with Enterprise BI Dashboard */}
        <LaptopDashboard systemName={systemName} />
      </div>

      {/* Screen reader summary */}
      <span className="sr-only">
        {isEn
          ? 'Enterprise operations dashboard preview displaying 12,540 total operations, 98% success rate, and 2,850 active users.'
          : 'معاينة لوحة تحكم منظومة أمان TOOL وتعرض 12,540 عملية ونسبة نجاح 98% و2,850 مستخدماً نشطاً.'}
      </span>
    </section>
  );
};
