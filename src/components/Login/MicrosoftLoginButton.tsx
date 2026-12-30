import React from 'react';
import { Loader2 } from 'lucide-react';

interface MicrosoftLoginButtonProps {
  onClick: () => void;
  disabled?: boolean;
  isLoading?: boolean;
  isEn: boolean;
}

const MicrosoftEmblem: React.FC<{ className?: string }> = ({ className = 'w-4.5 h-4.5' }) => (
  <svg viewBox="0 0 21 21" className={className} aria-hidden="true">
    <rect x="1" y="1" width="9" height="9" fill="#F25022" />
    <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
    <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
    <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
  </svg>
);

export const MicrosoftLoginButton: React.FC<MicrosoftLoginButtonProps> = ({
  onClick,
  disabled = false,
  isLoading = false,
  isEn,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isLoading}
      className="relative z-10 w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-white hover:bg-[#F5F8FC] border border-[#D4E1EE] hover:border-[#00B5C5]/60 text-[#07365A] font-bold text-xs sm:text-sm transition-all duration-150 flex items-center justify-center gap-2.5 shadow-[0_2px_8px_rgba(7,54,90,0.04)] hover:shadow-[0_6px_16px_rgba(0,81,138,0.10)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00B5C5]/50 whitespace-nowrap"
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#00518A]" />
      ) : (
        <MicrosoftEmblem className="w-4.5 h-4.5 shrink-0" />
      )}
      <span>
        {isEn ? 'Sign in with Microsoft' : 'تسجيل الدخول باستخدام Microsoft'}
      </span>
    </button>
  );
};
