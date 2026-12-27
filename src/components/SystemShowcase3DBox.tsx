import React, { useState } from 'react';
import { TrendingUp, Globe } from 'lucide-react';
import { ToolLogoMark } from './ToolLogoMark';

interface SystemShowcase3DBoxProps {
  systemName: string;
  isEn: boolean;
  onPrimaryCardClick?: () => void;
  onSecondaryCardClick?: () => void;
}

export const SystemShowcase3DBox: React.FC<SystemShowcase3DBoxProps> = ({
  systemName,
  isEn,
  onPrimaryCardClick,
  onSecondaryCardClick,
}) => {
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.round(-normY * 14 * 10) / 10,
      ry: Math.round(normX * 18 * 10) / 10,
    });
  };

  const handleStagePointerLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      dir="ltr"
      onPointerMove={handleStagePointerMove}
      onPointerLeave={handleStagePointerLeave}
      className="relative w-full max-w-[620px] h-[300px] sm:h-[340px] flex items-center justify-center select-none mx-auto lg:mx-0"
    >
      {/* Subtle Concentric Orbital Rings */}
      <svg
        aria-hidden="true"
        viewBox="0 0 520 320"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-60"
      >
        <ellipse
          cx="260"
          cy="162"
          rx="154"
          ry="130"
          fill="none"
          stroke="rgba(139, 92, 246, 0.30)"
          strokeWidth="1"
        />
        <ellipse
          cx="268"
          cy="156"
          rx="205"
          ry="146"
          fill="none"
          stroke="rgba(56, 189, 248, 0.22)"
          strokeWidth="1"
          transform="rotate(-9 268 156)"
        />
      </svg>

      {/* Soft Glowing Shadow Under Box */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 w-60 h-12 rounded-full bg-indigo-500/35 blur-2xl"
      />

      {/* Floating Warm Gold Sphere (Top Right) */}
      <div
        aria-hidden="true"
        className="tool-orb-float-a pointer-events-none absolute top-7 right-[12%] sm:right-[15%] w-8 h-8 sm:w-9 sm:h-9 rounded-full shadow-[0_12px_26px_rgba(251,191,36,0.45)]"
        style={{
          background:
            'radial-gradient(circle at 32% 30%, #FEF08A 0%, #F59E0B 58%, #B45309 100%)',
        }}
      />

      {/* Floating Cyan Sphere (Bottom Left) */}
      <div
        aria-hidden="true"
        className="tool-orb-float-b pointer-events-none absolute bottom-8 left-[14%] sm:left-[17%] w-5 h-5 rounded-full shadow-[0_8px_18px_rgba(34,211,238,0.55)]"
        style={{
          background:
            'radial-gradient(circle at 32% 30%, #CFFAFE 0%, #22D3EE 58%, #0284C7 100%)',
        }}
      />

      {/* Left Orbiting Floating Card */}
      <button
        type="button"
        onClick={onPrimaryCardClick}
        className="tool-float-card-a absolute left-0 sm:left-2 top-[43%] z-20 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#0B1B32]/92 hover:bg-[#132948] border border-white/15 hover:border-cyan-300/55 shadow-[0_18px_36px_-8px_rgba(2,12,27,0.78)] backdrop-blur-md transition-colors cursor-pointer"
      >
        <span className="w-7 h-7 rounded-lg bg-indigo-500/25 border border-indigo-400/35 text-indigo-300 flex items-center justify-center shrink-0">
          <TrendingUp className="w-3.5 h-3.5" />
        </span>
        <span className="text-xs font-bold text-white whitespace-nowrap">
          {isEn ? 'Tickets. Connected.' : 'تذاكرك متصلة لحظياً'}
        </span>
      </button>

      {/* Right Orbiting Floating Card - Customer Portal & Ticket Tracking */}
      <button
        type="button"
        onClick={onSecondaryCardClick}
        className="tool-float-card-b absolute right-0 sm:right-2 bottom-7 z-20 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#0B1B32]/92 hover:bg-[#132948] border border-white/15 hover:border-cyan-300/55 shadow-[0_18px_36px_-8px_rgba(2,12,27,0.78)] backdrop-blur-md transition-colors cursor-pointer"
      >
        <span className="w-7 h-7 rounded-lg bg-cyan-500/25 border border-cyan-400/35 text-cyan-300 flex items-center justify-center shrink-0">
          <Globe className="w-3.5 h-3.5" />
        </span>
        <span className="text-xs font-bold text-white whitespace-nowrap">
          {isEn ? 'Customer Portal & Ticket Tracking' : 'بوابة العملاء ومتابعة البلاغات'}
        </span>
      </button>

      {/* Central Large 3D Interactive System Box */}
      <div
        className="relative z-10 transition-transform duration-300 ease-out"
        style={{
          perspective: '1150px',
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        <div className="tool-cube-float relative w-[186px] h-[198px] sm:w-[220px] sm:h-[234px]">
          {/* Top 3D Bevel Lid */}
          <div
            aria-hidden="true"
            className="absolute inset-x-2.5 -top-4.5 h-8 rounded-t-[22px] border border-white/25 pointer-events-none"
            style={{
              background: 'linear-gradient(135deg, #A78BFA 0%, #60A5FA 100%)',
              transform: 'rotateX(62deg) translateZ(10px) skewX(-18deg)',
              transformOrigin: 'bottom center',
            }}
          />

          {/* Right 3D Side Wall */}
          <div
            aria-hidden="true"
            className="absolute top-1.5 -right-5.5 bottom-1.5 w-8 rounded-r-[22px] border border-white/15 pointer-events-none"
            style={{
              background: 'linear-gradient(180deg, #7C3AED 0%, #4338CA 60%, #0E7490 100%)',
              transform: 'rotateY(62deg) translateZ(-2px) skewY(-16deg)',
              transformOrigin: 'left center',
            }}
          />

          {/* Front Main Face */}
          <div
            className="relative w-full h-full rounded-[28px] p-4 sm:p-4.5 flex flex-col items-center justify-between border border-white/30 shadow-[0_26px_54px_-10px_rgba(99,102,241,0.58),inset_0_1px_0_rgba(255,255,255,0.45)]"
            style={{
              background:
                'linear-gradient(145deg, #8B5CF6 0%, #6366F1 42%, #0EA5E9 88%, #22D3EE 100%)',
              transform: 'translateZ(14px)',
            }}
          >
            {/* White Center Emblem Plate */}
            <div className="w-full flex-1 rounded-[20px] bg-white shadow-[0_8px_22px_rgba(15,23,42,0.18)] flex flex-col items-center justify-center p-3.5 gap-2 overflow-hidden">
              <ToolLogoMark className="w-18 h-14 sm:w-22 sm:h-18" />
              <span className="text-xl sm:text-2xl font-black tracking-[0.06em] text-[#072642] leading-none truncate max-w-full">
                {systemName}
              </span>
            </div>

            {/* Bottom System Name Strip */}
            <div className="pt-3 pb-0.5 text-center w-full">
              <span className="block text-xs sm:text-[13px] font-extrabold tracking-[0.22em] text-white uppercase drop-shadow-xs truncate">
                {systemName}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
