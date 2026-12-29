import React from 'react';

interface AmanToolLogoProps {
  systemName?: string;
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  compact?: boolean;
  stacked?: boolean;
  className?: string;
}

/**
 * Exact Aman | TOOL geometric brand lockup:
 *   أمان  |  [TOOL]
 * Custom SVG vector paths for the signature geometric "أمان" wordmark & orange left-pointing triangle.
 */
export const AmanToolLogo: React.FC<AmanToolLogoProps> = ({
  systemName = 'TOOL',
  variant = 'light',
  size = 'md',
  compact = false,
  stacked = false,
  className = '',
}) => {
  const wordGradId = React.useId();
  const isDark = variant === 'dark';

  const dimensions =
    size === 'lg'
      ? {
          pill: 'px-4 py-2 rounded-[14px] text-[24px] sm:text-[27px]',
          wordmark: 'w-[144px] sm:w-[158px] h-[60px] sm:h-[66px]',
          divider: 'h-11',
          gap: 'gap-3.5',
        }
      : size === 'sm'
      ? {
          pill: 'px-2 py-0.5 rounded-md text-[10px]',
          wordmark: 'w-[58px] h-[25px]',
          divider: 'h-4',
          gap: 'gap-1.5',
        }
      : {
          pill: 'px-3.5 py-1.5 rounded-xl text-[19px]',
          wordmark: 'w-[116px] h-[48px]',
          divider: 'h-9',
          gap: 'gap-3',
        };

  const badgeLabel = (systemName || 'TOOL').trim().toUpperCase().slice(0, 10);

  if (compact) {
    return (
      <span
        dir="ltr"
        className={`inline-flex items-center justify-center rounded-xl text-white font-black tracking-[0.06em] shadow-[0_6px_16px_-4px_rgba(0,181,197,0.48)] font-['Plus_Jakarta_Sans',sans-serif] select-none ${
          size === 'sm' ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-xs'
        } ${className}`}
        style={{ background: 'linear-gradient(90deg, #0074B7 0%, #00D8EE 100%)' }}
      >
        {badgeLabel.slice(0, 4)}
      </span>
    );
  }

  // Exact vector path matching Aman's geometric corporate wordmark
  const wordmarkSvg = (
    <svg
      viewBox="0 0 182 76"
      className={`${dimensions.wordmark} shrink-0`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={wordGradId} x1="0" y1="38" x2="182" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDark ? '#FFFFFF' : '#0088CA'} />
          <stop offset="100%" stopColor={isDark ? '#EAF9FD' : '#0073B3'} />
        </linearGradient>
      </defs>

      {/* Hamza above Alif */}
      <path
        d="M167.2 8.8 C166.8 6.4 164.6 5.4 162.1 5.6 C159.3 5.8 157.8 7.7 158.1 9.9 C158.4 11.7 160.1 12.6 162.6 12.6 L165.4 12.6 L156.6 17.5 L169.2 17.5"
        stroke={`url(#${wordGradId})`}
        strokeWidth="3.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Alif stem (أ) */}
      <rect x="157" y="23" width="12" height="44" rx="0.8" fill={`url(#${wordGradId})`} />

      {/* Meem + Alif ligature (ما) with circular inner counter */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M91 23 H103 V55 H114.5 C115.2 43.2 121.4 37.5 130.2 37.5 C139.2 37.5 145 43.8 145 54.5 V67 H91 V23 Z M130 47.4 C126.9 47.4 124.5 49.8 124.5 52.8 C124.5 55.8 126.9 58.2 130 58.2 C133.1 58.2 135.5 55.8 135.5 52.8 C135.5 49.8 133.1 47.4 130 47.4 Z"
        fill={`url(#${wordGradId})`}
      />

      {/* Noon semicircular U-bowl (ن) */}
      <path
        d="M65 39 V41 C65 50.4 57.4 58 48 58 C38.6 58 31 50.4 31 41 V39 H19 V41 C19 57.0 32.0 70 48 70 C64.0 70 77 57.0 77 41 V39 H65 Z"
        fill={`url(#${wordGradId})`}
      />

      {/* Signature Aman orange left-pointing triangle nestled at top of Noon */}
      <polygon points="39.5,27.5 56.5,19.5 56.5,35.5" fill="#F36523" />
    </svg>
  );

  const pillBadge = (
    <span
      className={`inline-flex items-center justify-center ${dimensions.pill} text-white font-black tracking-[0.04em] leading-none font-['Plus_Jakarta_Sans',sans-serif] shadow-[0_8px_22px_-6px_rgba(0,181,197,0.48)] shrink-0`}
      style={{
        background: 'linear-gradient(90deg, #0074B7 0%, #00A5D4 48%, #00D9EE 100%)',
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
        {wordmarkSvg}
        {pillBadge}
      </div>
    );
  }

  return (
    <div
      dir="ltr"
      className={`inline-flex items-center ${dimensions.gap} select-none ${className}`}
      aria-label={`أمان | ${badgeLabel}`}
    >
      {wordmarkSvg}
      <span
        aria-hidden="true"
        className={`w-[1.5px] ${dimensions.divider} rounded-full shrink-0 ${
          isDark ? 'bg-[#00D5E5]/70' : 'bg-[#007BBF]/65'
        }`}
      />
      {pillBadge}
    </div>
  );
};
