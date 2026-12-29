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
 * Brand lockup matching the Aman | TOOL visual identity:
 *   أمان  |  [TOOL]
 * with the cyan -> ocean-blue rounded pill and signature orange triangle accent.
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
      ? { pill: 'px-4 py-1.5 rounded-2xl text-2xl sm:text-[26px]', wordmark: 'w-[108px] h-[54px]', divider: 'h-10', gap: 'gap-3.5' }
      : size === 'sm'
      ? { pill: 'px-2 py-0.5 rounded-md text-[10px]', wordmark: 'w-[50px] h-[24px]', divider: 'h-4', gap: 'gap-1.5' }
      : { pill: 'px-3.5 py-1.5 rounded-xl text-xl', wordmark: 'w-[86px] h-[42px]', divider: 'h-8', gap: 'gap-3' };

  const badgeLabel = (systemName || 'TOOL').trim().toUpperCase().slice(0, 10);

  if (compact) {
    return (
      <span
        dir="ltr"
        className={`inline-flex items-center justify-center rounded-xl text-white font-black tracking-[0.06em] shadow-[0_6px_16px_-4px_rgba(0,181,197,0.48)] font-['Plus_Jakarta_Sans',sans-serif] select-none ${
          size === 'sm' ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-xs'
        } ${className}`}
        style={{ background: 'linear-gradient(90deg, #009DC8 0%, #00D8EC 100%)' }}
      >
        {badgeLabel.slice(0, 4)}
      </span>
    );
  }

  const wordmarkSvg = (
    <svg
      viewBox="0 0 120 62"
      className={`${dimensions.wordmark} shrink-0`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={wordGradId} x1="0" y1="0" x2="120" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDark ? '#FFFFFF' : '#006BA8'} />
          <stop offset="100%" stopColor={isDark ? '#EAF9FD' : '#004B7A'} />
        </linearGradient>
      </defs>
      <text
        x="60"
        y="48"
        textAnchor="middle"
        fontFamily="Cairo, 'Segoe UI', Tahoma, Arial, sans-serif"
        fontWeight="900"
        fontSize="44"
        fill={`url(#${wordGradId})`}
      >
        أمان
      </text>
      {/* Signature Aman orange triangle */}
      <polygon points="15,15 26,9 26,22" fill="#F36B32" />
    </svg>
  );

  const pillBadge = (
    <span
      className={`inline-flex items-center justify-center ${dimensions.pill} text-white font-black tracking-[0.05em] leading-none font-['Plus_Jakarta_Sans',sans-serif] shadow-[0_8px_22px_-6px_rgba(0,181,197,0.52)] shrink-0`}
      style={{
        background: 'linear-gradient(90deg, #009CC7 0%, #00D8EB 100%)',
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
          isDark ? 'bg-[#00D5E5]/65' : 'bg-[#004B78]/45'
        }`}
      />
      {pillBadge}
    </div>
  );
};
