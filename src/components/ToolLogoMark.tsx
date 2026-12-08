import React from 'react';

/**
 * TOOL Brand Vector Emblem (Cyan -> Electric Blue -> Purple)
 * Shared across LoginScreen, Sidebar, Header, Settings, and Portals.
 */
export const ToolLogoMark: React.FC<{ className?: string }> = ({ className = 'w-14 h-12' }) => {
  const gradientId = React.useId();
  const accentGradientId = React.useId();

  return (
    <svg
      viewBox="0 0 96 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="8" y1="6" x2="82" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00B4C7" />
          <stop offset="52%" stopColor="#0866FF" />
          <stop offset="100%" stopColor="#8B24FF" />
        </linearGradient>
        <linearGradient id={accentGradientId} x1="4" y1="8" x2="88" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2EE6F5" />
          <stop offset="55%" stopColor="#00B4C7" />
          <stop offset="100%" stopColor="#0866FF" />
        </linearGradient>
      </defs>
      {/* Top Sweeping Crossbar */}
      <path
        d="M11.5 9.5C8.2 9.5 6.8 13.7 9.3 15.8L25.8 29.2C27.5 30.6 29.7 31.3 31.9 31.3H71.2C77.2 31.3 82.6 27.6 84.8 22L87.8 14.5C89.1 11.4 86.8 8 83.4 8H11.5V9.5Z"
        fill={`url(#${accentGradientId})`}
      />
      {/* Main Diagonal Stem + Lower Fold */}
      <path
        d="M36.8 26.8L21.9 67.2C20.5 70.9 23.2 74.8 27.1 74.8C30.4 74.8 33.4 72.7 34.6 69.6L40.9 52.8C42.1 49.7 45.1 47.6 48.5 47.6H62.8C67.5 47.6 71.7 44.6 73.3 40.1L74.9 35.6C76 32.6 73.7 29.4 70.5 29.4H42.2C39.8 29.4 37.6 28.4 36.8 26.8Z"
        fill={`url(#${gradientId})`}
      />
      {/* Inner Dynamic Ribbon Accent */}
      <path
        d="M44.5 32.5H68.8C70.6 32.5 71.8 34.3 71.1 36L69.9 39.2C68.9 41.9 66.3 43.7 63.4 43.7H47.6C44.2 43.7 41.3 45.9 40.1 49.1L34.7 63.7L44.5 32.5Z"
        fill="#FFFFFF"
        fillOpacity="0.16"
      />
    </svg>
  );
};
