import React, { useState } from 'react';
import {
  ShieldCheck,
  Users,
  LayoutDashboard,
  FileText,
  TrendingUp,
  Settings,
  Check,
  User,
} from 'lucide-react';
import { AmanToolLogo } from './AmanToolLogo';

interface SystemShowcase3DBoxProps {
  systemName: string;
  isEn: boolean;
}

export const SystemShowcase3DBox: React.FC<SystemShowcase3DBoxProps> = ({
  systemName,
  isEn,
}) => {
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 1.5, ry: 7 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.round((1.5 - ny * 4) * 10) / 10,
      ry: Math.round((7 + nx * 6) * 10) / 10,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 1.5, ry: 7 });
  };

  const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard', active: true },
    { icon: FileText, label: 'Reports', active: false },
    { icon: TrendingUp, label: 'Analytics', active: false },
    { icon: Settings, label: 'Settings', active: false },
  ];

  return (
    <div
      dir="ltr"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full max-w-[700px] h-[305px] sm:h-[360px] flex items-center justify-center select-none mx-auto"
    >
      {/* Back Arc of Glowing Cyan Orbital Ring */}
      <svg
        aria-hidden="true"
        viewBox="0 0 700 360"
        className="pointer-events-none absolute inset-0 w-full h-full z-0"
      >
        <defs>
          <filter id="amanOrbGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="amanOrbStroke" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.15" />
            <stop offset="22%" stopColor="#5CF4FF" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#B6FAFF" stopOpacity="1" />
            <stop offset="82%" stopColor="#00D5E5" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#00B5C5" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        {/* Top/back curve wrapping behind the screen */}
        <path
          d="M 55,205 C 95,120 595,115 645,200"
          fill="none"
          stroke="url(#amanOrbStroke)"
          strokeWidth="2.4"
          filter="url(#amanOrbGlow)"
          opacity="0.78"
        />
      </svg>

      {/* Glossy Glass Floor Ambient Reflection Below Laptop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-[78%] h-16 rounded-[100%] z-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0, 224, 245, 0.34) 0%, rgba(0, 120, 190, 0.16) 55%, transparent 80%)',
          filter: 'blur(14px)',
        }}
      />

      {/* Floating Glass Icon 1: Rising Bar Chart + Arrow (Left of Laptop) */}
      <div
        aria-hidden="true"
        className="tool-orb-float-a absolute top-[20%] left-1 sm:left-3 z-20 w-13 h-13 sm:w-16 sm:h-16 rounded-2xl bg-[#0B669C]/45 backdrop-blur-md border border-[#5DF2FF]/75 shadow-[0_12px_28px_rgba(0,22,48,0.45),0_0_24px_rgba(0,229,255,0.42),inset_0_1px_1px_rgba(255,255,255,0.42)] flex items-center justify-center"
      >
        <svg viewBox="0 0 36 36" className="w-7 h-7 sm:w-8 sm:h-8 text-white" fill="none">
          <path
            d="M7 17L15.5 11L20 14L27.5 7.5M27.5 7.5H22.5M27.5 7.5V12.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="7" y="22" width="4.5" height="7" rx="1" fill="currentColor" />
          <rect x="14.5" y="18" width="4.5" height="11" rx="1" fill="currentColor" />
          <rect x="22" y="13.5" width="4.5" height="15.5" rx="1" fill="currentColor" />
        </svg>
      </div>

      {/* Floating Glass Icon 2: Security Shield (Upper Right of Laptop) */}
      <div
        aria-hidden="true"
        className="tool-orb-float-b absolute top-[14%] right-2 sm:right-6 z-20 w-13 h-13 sm:w-16 sm:h-16 rounded-2xl bg-[#0B669C]/45 backdrop-blur-md border border-[#5DF2FF]/75 shadow-[0_12px_28px_rgba(0,22,48,0.45),0_0_24px_rgba(0,229,255,0.42),inset_0_1px_1px_rgba(255,255,255,0.42)] flex items-center justify-center text-white"
      >
        <ShieldCheck className="w-7 h-7 sm:w-8 sm:h-8 fill-white/15 stroke-[2.2]" />
      </div>

      {/* Floating Glass Icon 3: Users Group (Lower Right of Laptop) */}
      <div
        aria-hidden="true"
        className="tool-orb-float-a absolute top-[50%] right-0 sm:right-2 z-20 w-12 h-12 sm:w-15 sm:h-15 rounded-2xl bg-[#0B669C]/45 backdrop-blur-md border border-[#5DF2FF]/75 shadow-[0_12px_28px_rgba(0,22,48,0.45),0_0_24px_rgba(0,229,255,0.38),inset_0_1px_1px_rgba(255,255,255,0.38)] flex items-center justify-center text-white"
      >
        <Users className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.1]" />
      </div>

      {/* Central 3D Angled Silver MacBook-Style Laptop */}
      <div
        className="relative z-10 w-[85%] max-w-[490px] transition-transform duration-300 ease-out"
        style={{
          transform: `perspective(1350px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Top Lid / Glossy Black Glass Bezel */}
        <div
          className="relative rounded-t-[16px] sm:rounded-t-[18px] p-[7px] sm:p-[9px] border border-[#9FEFFF]/50 shadow-[0_20px_50px_-10px_rgba(0,15,34,0.85),0_0_32px_rgba(0,213,229,0.22)]"
          style={{
            background: 'linear-gradient(155deg, #1E2D3D 0%, #091420 55%, #122334 100%)',
          }}
        >
          {/* Webcam dot */}
          <div className="absolute top-[3px] left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#38BDF8]/55" />

          {/* Screen Display: Dark Navy Left Sidebar + Crisp Light/White Dashboard Main Panel */}
          <div className="rounded-[9px] sm:rounded-[10px] overflow-hidden bg-[#F3F8FC] flex min-h-[195px] sm:min-h-[234px] shadow-inner">
            {/* Dark Navy Sidebar */}
            <aside className="w-[96px] sm:w-[118px] shrink-0 bg-gradient-to-b from-[#062C4E] via-[#04233F] to-[#031B32] px-2 py-2.5 sm:px-2.5 sm:py-3 flex flex-col gap-2.5 text-white">
              <div className="pb-2 border-b border-white/10 flex justify-center">
                <AmanToolLogo systemName={systemName} variant="dark" size="sm" stacked />
              </div>

              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[9.5px] sm:text-[10.5px] font-semibold ${
                        item.active
                          ? 'bg-white/12 text-white shadow-xs'
                          : 'text-slate-300/80'
                      }`}
                    >
                      <Icon className="w-3 h-3 text-[#7BE8F5] shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </div>
                  );
                })}
              </nav>
            </aside>

            {/* Light Corporate Dashboard Canvas */}
            <div className="flex-1 bg-[#F2F7FC] p-2 sm:p-3 flex flex-col gap-2 sm:gap-2.5 text-[#07365A]">
              {/* 3 KPI White Cards */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {/* KPI 1: Total Operations */}
                <div className="bg-white rounded-lg border border-[#E1ECF6] shadow-[0_2px_8px_rgba(7,54,90,0.06)] p-1.5 sm:p-2 flex flex-col items-center text-center">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 flex items-end justify-center gap-[2px] mb-1">
                    <span className="w-1 h-2.5 rounded-t-[1px] bg-[#0EA5E9]" />
                    <span className="w-1 h-4 rounded-t-[1px] bg-[#0284C7]" />
                    <span className="w-1 h-5 rounded-t-[1px] bg-[#0369A1]" />
                    <span className="w-1 h-3.5 rounded-t-[1px] bg-[#00C4D4]" />
                  </div>
                  <div className="text-[7.5px] sm:text-[8.5px] text-slate-500 font-semibold leading-tight truncate w-full">
                    Total Operations
                  </div>
                  <div className="text-[11px] sm:text-[14px] font-black text-[#07365A] tabular-nums leading-tight mt-0.5 font-['Plus_Jakarta_Sans',sans-serif]">
                    12,540
                  </div>
                </div>

                {/* KPI 2: Success Rate */}
                <div className="bg-white rounded-lg border border-[#E1ECF6] shadow-[0_2px_8px_rgba(7,54,90,0.06)] p-1.5 sm:p-2 flex flex-col items-center text-center">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#16A34A] text-white flex items-center justify-center mb-1 shadow-xs">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                  <div className="text-[7.5px] sm:text-[8.5px] text-slate-500 font-semibold leading-tight truncate w-full">
                    Success Rate
                  </div>
                  <div className="text-[11px] sm:text-[14px] font-black text-[#07365A] tabular-nums leading-tight mt-0.5 font-['Plus_Jakarta_Sans',sans-serif]">
                    98%
                  </div>
                </div>

                {/* KPI 3: Active Users */}
                <div className="bg-white rounded-lg border border-[#E1ECF6] shadow-[0_2px_8px_rgba(7,54,90,0.06)] p-1.5 sm:p-2 flex flex-col items-center text-center">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#0284C7] text-white flex items-center justify-center mb-1 shadow-xs">
                    <User className="w-3.5 h-3.5 fill-white/25" />
                  </div>
                  <div className="text-[7.5px] sm:text-[8.5px] text-slate-500 font-semibold leading-tight truncate w-full">
                    Active Users
                  </div>
                  <div className="text-[11px] sm:text-[14px] font-black text-[#07365A] tabular-nums leading-tight mt-0.5 font-['Plus_Jakarta_Sans',sans-serif]">
                    2,850
                  </div>
                </div>
              </div>

              {/* Charts Row: Line Chart (Left) + Donut Chart (Right) */}
              <div className="grid grid-cols-12 gap-1.5 sm:gap-2 flex-1 min-h-[96px] sm:min-h-[115px]">
                {/* Crisp White Line Chart Card */}
                <div className="col-span-7 bg-white rounded-lg border border-[#E1ECF6] shadow-[0_2px_8px_rgba(7,54,90,0.05)] p-2 flex flex-col">
                  <svg viewBox="0 0 210 92" className="w-full h-full flex-1">
                    {/* Faint Y-Axis labels */}
                    <text x="16" y="14" fontSize="7" fill="#94A3B8" textAnchor="end">600</text>
                    <text x="16" y="37" fontSize="7" fill="#94A3B8" textAnchor="end">400</text>
                    <text x="16" y="60" fontSize="7" fill="#94A3B8" textAnchor="end">200</text>
                    <text x="16" y="83" fontSize="7" fill="#94A3B8" textAnchor="end">0</text>

                    {/* Grid Lines */}
                    <line x1="22" y1="12" x2="204" y2="12" stroke="#E2E8F0" strokeWidth="1" />
                    <line x1="22" y1="35" x2="204" y2="35" stroke="#E2E8F0" strokeWidth="1" />
                    <line x1="22" y1="58" x2="204" y2="58" stroke="#E2E8F0" strokeWidth="1" />
                    <line x1="22" y1="81" x2="204" y2="81" stroke="#CBD5E1" strokeWidth="1" />

                    <defs>
                      <linearGradient id="amanLightLineArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {/* Area under line */}
                    <path
                      d="M26,76 L56,66 L86,52 L116,58 L146,38 L174,44 L200,18 L200,81 L26,81 Z"
                      fill="url(#amanLightLineArea)"
                    />

                    {/* Crisp Blue Polyline */}
                    <polyline
                      points="26,76 56,66 86,52 116,58 146,38 174,44 200,18"
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Node dots */}
                    {[
                      [26, 76],
                      [56, 66],
                      [86, 52],
                      [116, 58],
                      [146, 38],
                      [174, 44],
                      [200, 18],
                    ].map(([cx, cy], idx) => (
                      <circle key={idx} cx={cx} cy={cy} r="3" fill="#0284C7" stroke="#FFFFFF" strokeWidth="1" />
                    ))}
                  </svg>
                </div>

                {/* Crisp White Multi-Color Donut Chart Card */}
                <div className="col-span-5 bg-white rounded-lg border border-[#E1ECF6] shadow-[0_2px_8px_rgba(7,54,90,0.05)] p-2 flex items-center justify-center">
                  <svg viewBox="0 0 88 88" className="w-16 h-16 sm:w-[78px] sm:h-[78px]">
                    <circle cx="44" cy="44" r="28" fill="none" stroke="#F1F5F9" strokeWidth="15" />
                    {/* Orange Top-Right */}
                    <circle
                      cx="44"
                      cy="44"
                      r="28"
                      fill="none"
                      stroke="#F37B21"
                      strokeWidth="15"
                      strokeDasharray="44 176"
                      strokeDashoffset="0"
                      transform="rotate(-90 44 44)"
                    />
                    {/* Green Bottom-Right */}
                    <circle
                      cx="44"
                      cy="44"
                      r="28"
                      fill="none"
                      stroke="#16A34A"
                      strokeWidth="15"
                      strokeDasharray="42 176"
                      strokeDashoffset="-44"
                      transform="rotate(-90 44 44)"
                    />
                    {/* Royal Blue Bottom-Left */}
                    <circle
                      cx="44"
                      cy="44"
                      r="28"
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth="15"
                      strokeDasharray="50 176"
                      strokeDashoffset="-86"
                      transform="rotate(-90 44 44)"
                    />
                    {/* Bright Cyan Top-Left */}
                    <circle
                      cx="44"
                      cy="44"
                      r="28"
                      fill="none"
                      stroke="#00C4D4"
                      strokeWidth="15"
                      strokeDasharray="40 176"
                      strokeDashoffset="-136"
                      transform="rotate(-90 44 44)"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Realistic Silver Unibody Aluminum Base / Keyboard Deck & Side Ports */}
        <div className="relative -mx-[5.5%]">
          {/* Angled silver keyboard deck strip */}
          <div
            className="h-2.5 sm:h-3 mx-[3%] border-t border-white/60"
            style={{
              background: 'linear-gradient(180deg, #D5E2EC 0%, #9BB4C7 100%)',
              transform: 'perspective(300px) rotateX(48deg)',
              transformOrigin: 'bottom center',
            }}
          >
            {/* Dark keyboard keybed silhouette */}
            <div className="mx-auto w-[72%] h-full bg-[#1C2D3D]/85 rounded-t-xs" />
          </div>

          {/* Front Silver Aluminum Edge with Port Cutouts */}
          <div
            className="relative h-3 sm:h-3.5 rounded-b-[12px] border-t border-white/80 shadow-[0_14px_26px_rgba(0,12,28,0.8)] flex items-center justify-between px-4"
            style={{
              background: 'linear-gradient(90deg, #8EA8BC 0%, #EAF2F8 22%, #DCE8F1 75%, #7393AB 100%)',
            }}
          >
            {/* Left side ports (resembling MacBook Pro edge in image) */}
            <div className="flex items-center gap-1.5 opacity-80">
              <span className="w-2.5 h-1 rounded-full bg-[#102638]" />
              <span className="w-2 h-1 rounded-full bg-[#102638]" />
              <span className="w-1.5 h-1 rounded-full bg-[#102638]" />
            </div>

            {/* Center thumb notch */}
            <div className="w-14 sm:w-20 h-1 sm:h-1.5 rounded-b-md bg-[#4A687F]/70 self-start" />

            <div className="w-6" />
          </div>
        </div>

        {/* Mirror Glass Reflection Beneath Laptop Base */}
        <div
          aria-hidden="true"
          className="pointer-events-none mx-auto w-[92%] h-7 -mt-0.5 rounded-b-2xl opacity-35"
          style={{
            background:
              'linear-gradient(180deg, rgba(160, 224, 245, 0.52) 0%, rgba(0, 180, 210, 0.14) 55%, transparent 100%)',
            filter: 'blur(4px)',
          }}
        />
      </div>

      {/* Front Arc of Glowing Cyan Orbital Ring Sweeping Beneath Laptop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 700 360"
        className="pointer-events-none absolute inset-0 w-full h-full z-20"
      >
        <defs>
          <filter id="amanOrbFrontGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="amanOrbFrontGrad" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#00D5E5" stopOpacity="0" />
            <stop offset="18%" stopColor="#00EAFF" stopOpacity="0.85" />
            <stop offset="48%" stopColor="#C8FCFF" stopOpacity="0.98" />
            <stop offset="82%" stopColor="#00D5E5" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#00B5C5" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M 55,205 C 125,295 570,295 645,200"
          fill="none"
          stroke="url(#amanOrbFrontGrad)"
          strokeWidth="2.6"
          filter="url(#amanOrbFrontGlow)"
          opacity="0.85"
        />
      </svg>

      {/* Accessible Screen Reader Summary */}
      <span className="sr-only">
        {isEn
          ? 'Interactive 3D showcase of the AMAN TOOL executive operations dashboard showing 12,540 operations, 98% success rate, and 2,850 active users.'
          : 'عرض ثلاثي الأبعاد للوحة تحكم منظومة أمان TOOL يعرض مؤشرات العمليات ومعدل النجاح والمستخدمين النشطين.'}
      </span>
    </div>
  );
};
