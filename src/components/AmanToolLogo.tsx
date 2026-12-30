import React, { useState } from 'react';

interface AmanToolLogoProps {
  systemName?: string;
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  compact?: boolean;
  stacked?: boolean;
  className?: string;
}

/**
 * Official Aman | TOOL corporate lockup.
 * Uses the exact extracted original Arabic "أمان" logo asset with orange triangular accent,
 * paired with a vertical cyan separator and "TOOL" inside a turquoise rounded rectangle.
 */
export const AmanToolLogo: React.FC<AmanToolLogoProps> = ({
  systemName = 'TOOL',
  variant = 'light',
  size = 'md',
  compact = false,
  stacked = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const wordGradId = React.useId();
  const isDark = variant === 'dark';

  const dimensions =
    size === 'xl'
      ? {
          pill: 'px-4.5 py-2.5 sm:px-5 sm:py-2.5 rounded-[14px] text-[25px] sm:text-[31px]',
          imgClass: 'h-[58px] sm:h-[72px] w-auto',
          svgClass: 'w-[144px] sm:w-[178px] h-[58px] sm:h-[72px]',
          divider: 'h-12 sm:h-14',
          gap: 'gap-3.5 sm:gap-4',
        }
      : size === 'lg'
      ? {
          pill: 'px-3.5 py-2 sm:px-4 sm:py-2 rounded-[12px] text-[21px] sm:text-[25px]',
          imgClass: 'h-[48px] sm:h-[58px] w-auto',
          svgClass: 'w-[118px] sm:w-[142px] h-[48px] sm:h-[58px]',
          divider: 'h-9 sm:h-11',
          gap: 'gap-3 sm:gap-3.5',
        }
      : size === 'sm'
      ? {
          pill: 'px-2.5 py-1 rounded-[7px] text-[11px]',
          imgClass: 'h-[24px] w-auto',
          svgClass: 'w-[58px] h-[24px]',
          divider: 'h-5',
          gap: 'gap-2',
        }
      : {
          pill: 'px-3.5 py-1.5 rounded-[10px] text-[18px]',
          imgClass: 'h-[40px] w-auto',
          svgClass: 'w-[98px] h-[40px]',
          divider: 'h-8',
          gap: 'gap-2.5',
        };

  const rawLabel = (systemName || 'TOOL').trim();
  const strippedLabel = rawLabel.replace(/^(aman|أمان)\s*[-|•]?\s*/i, '').trim();
  const badgeLabel = (strippedLabel || 'TOOL').toUpperCase().slice(0, 10);

  if (compact) {
    return (
      <span
        dir="ltr"
        className={`inline-flex items-center justify-center rounded-xl text-white font-extrabold tracking-[0.06em] shadow-[0_6px_16px_-4px_rgba(0,181,197,0.48)] font-['Plus_Jakarta_Sans',sans-serif] select-none ${
          size === 'sm' ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-xs'
        } ${className}`}
        style={{ background: 'linear-gradient(90deg, #0082BA 0%, #00B5C5 62%, #00D5E5 100%)' }}
      >
        {badgeLabel.slice(0, 4)}
      </span>
    );
  }

  const logoSrc = isDark ? './assets/aman-logo-white.png' : './assets/aman-logo-blue.png';

  const fallbackSvg = (
    <svg
      viewBox="0 0 182 76"
      className={`${dimensions.svgClass} shrink-0`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={wordGradId} x1="0" y1="38" x2="182" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDark ? '#FFFFFF' : '#00518A'} />
          <stop offset="100%" stopColor={isDark ? '#EAF9FD' : '#0078BD'} />
        </linearGradient>
      </defs>
      <path
        d="M167.2 8.8 C166.8 6.4 164.6 5.4 162.1 5.6 C159.3 5.8 157.8 7.7 158.1 9.9 C158.4 11.7 160.1 12.6 162.6 12.6 L165.4 12.6 L156.6 17.5 L169.2 17.5"
        stroke={`url(#${wordGradId})`}
        strokeWidth="3.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="157" y="23" width="12" height="44" rx="0.8" fill={`url(#${wordGradId})`} />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M91 23 H103 V55 H114.5 C115.2 43.2 121.4 37.5 130.2 37.5 C139.2 37.5 145 43.8 145 54.5 V67 H91 V23 Z M130 47.4 C126.9 47.4 124.5 49.8 124.5 52.8 C124.5 55.8 126.9 58.2 130 58.2 C133.1 58.2 135.5 55.8 135.5 52.8 C135.5 49.8 133.1 47.4 130 47.4 Z"
        fill={`url(#${wordGradId})`}
      />
      <path
        d="M65 39 V41 C65 50.4 57.4 58 48 58 C38.6 58 31 50.4 31 41 V39 H19 V41 C19 57.0 32.0 70 48 70 C64.0 70 77 57.0 77 41 V39 H65 Z"
        fill={`url(#${wordGradId})`}
      />
      <polygon points="39.5,27.5 56.5,19.5 56.5,35.5" fill="#F36B32" />
    </svg>
  );

  const amanWordmark = imgFailed ? (
    fallbackSvg
  ) : (
    <img
      src={logoSrc}
      alt="أمان"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${dimensions.imgClass} shrink-0 object-contain`}
      draggable={false}
    />
  );

  const toolBadge = (
    <span
      className={`inline-flex items-center justify-center ${dimensions.pill} text-white font-extrabold tracking-[0.04em] leading-none font-['Plus_Jakarta_Sans',sans-serif] shrink-0 ${
        isDark
          ? 'shadow-[0_10px_28px_-6px_rgba(0,213,229,0.52),inset_0_1px_0_rgba(255,255,255,0.28)] border border-[#69E8F0]/35'
          : 'shadow-[0_8px_20px_-6px_rgba(0,181,197,0.45)]'
      }`}
      style={{
        background: isDark
          ? 'linear-gradient(135deg, #0082B8 0%, #00B5C5 56%, #00D5E5 100%)'
          : 'linear-gradient(135deg, #008CB8 0%, #00B5C5 62%, #00C9DA 100%)',
      }}
    >
      {badgeLabel}
    </span>
  );

  if (stacked) {
    return (
      <div
        dir="ltr"
        className={`inline-flex flex-col items-center gap-1 select-none ${className}`}
        aria-label={`أمان | ${badgeLabel}`}
      >
        {amanWordmark}
        <span
          className={`text-[9px] font-bold tracking-[0.16em] uppercase font-['Plus_Jakarta_Sans',sans-serif] ${
            isDark ? 'text-[#69E8F0]' : 'text-[#00B5C5]'
          }`}
        >
          {badgeLabel}
        </span>
      </div>
    );
  }

  return (
    <div
      dir="ltr"
      className={`inline-flex items-center ${dimensions.gap} select-none ${className}`}
      aria-label={`أمان | ${badgeLabel}`}
    >
      {amanWordmark}
      <span
        aria-hidden="true"
        className={`w-[1.5px] ${dimensions.divider} rounded-full shrink-0 ${
          isDark ? 'bg-[#69E8F0]/65' : 'bg-[#00B5C5]/75'
        }`}
      />
      {toolBadge}
    </div>
  );
};
