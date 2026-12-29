import React, { useState } from 'react';
import {
  BarChart3,
  ShieldCheck,
  Users,
  FileBarChart2,
  Database,
  LayoutDashboard,
  PieChart,
  Settings,
} from 'lucide-react';
import { AmanToolLogo } from './AmanToolLogo';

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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.round(-ny * 8 * 10) / 10,
      ry: Math.round(nx * 10 * 10) / 10,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard', active: true },
    { icon: FileBarChart2, label: 'Reports', active: false },
    { icon: PieChart, label: 'Analytics', active: false },
    { icon: Settings, label: 'Settings', active: false },
  ];

  const kpis = [
    { label: 'Total Operations', value: '12,540', accent: '#00D5E5', bg: 'bg-[#00D5E5]/10' },
    { label: 'Success Rate', value: '98%', accent: '#10B981', bg: 'bg-emerald-500/10' },
    { label: 'Active Users', value: '2,850', accent: '#F36B32', bg: 'bg-[#F36B32]/10' },
  ];

  return (
    <div
      dir="ltr"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full max-w-[680px] h-[340px] sm:h-[395px] flex items-center justify-center select-none mx-auto"
    >
      {/* Subtle Concentric Orbital Rings */}
      <svg
        aria-hidden="true"
        viewBox="0 0 640 380"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-45"
      >
        <ellipse
          cx="320"
          cy="196"
          rx="250"
          ry="150"
          fill="none"
          stroke="rgba(0, 213, 229, 0.25)"
          strokeWidth="1"
        />
        <ellipse
          cx="320"
          cy="196"
          rx="298"
          ry="172"
          fill="none"
          stroke="rgba(0, 181, 197, 0.16)"
          strokeWidth="1"
          strokeDasharray="6 8"
        />
      </svg>

      {/* Glossy Glass Floor Reflection & Cyan Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 w-[82%] h-20 rounded-[100%]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0, 213, 229, 0.34) 0%, rgba(0, 75, 120, 0.18) 52%, transparent 78%)',
          filter: 'blur(16px)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-8 left-1/2 -translate-x-1/2 w-[74%] h-[2px] rounded-full"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(0, 213, 229, 0.65) 50%, transparent 100%)',
        }}
      />

      {/* Floating Glass Icon 1: Analytics (Top Left) */}
      <div
        aria-hidden="true"
        className="tool-orb-float-a absolute top-5 left-2 sm:left-6 z-20 w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#003B64]/65 backdrop-blur-md border border-[#00D5E5]/60 shadow-[0_0_26px_rgba(0,213,229,0.32),inset_0_1px_0_rgba(255,255,255,0.28)] flex items-center justify-center text-[#00D5E5]"
      >
        <BarChart3 className="w-6 h-6" />
      </div>

      {/* Floating Glass Icon 2: Security Shield (Top Right) */}
      <div
        aria-hidden="true"
        className="tool-orb-float-b absolute top-4 right-2 sm:right-8 z-20 w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#003B64]/65 backdrop-blur-md border border-[#00D5E5]/60 shadow-[0_0_26px_rgba(0,213,229,0.32),inset_0_1px_0_rgba(255,255,255,0.28)] flex items-center justify-center text-[#00D5E5]"
      >
        <ShieldCheck className="w-6 h-6" />
      </div>

      {/* Floating Glass Icon 3: Users (Mid Right) */}
      <div
        aria-hidden="true"
        className="tool-orb-float-a absolute top-[44%] -right-1 sm:right-2 z-20 w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-[#003B64]/65 backdrop-blur-md border border-[#00B5C5]/60 shadow-[0_0_22px_rgba(0,181,197,0.3),inset_0_1px_0_rgba(255,255,255,0.24)] flex items-center justify-center text-[#7DE8F5]"
      >
        <Users className="w-5 h-5 sm:w-6 sm:h-6" />
      </div>

      {/* Floating Navy Info Card 1 */}
      <button
        type="button"
        onClick={onPrimaryCardClick}
        dir="rtl"
        className="tool-float-card-a absolute left-0 sm:left-3 bottom-14 sm:bottom-16 z-30 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#003B64]/92 hover:bg-[#004B78] border border-[#00D5E5]/45 shadow-[0_18px_36px_-8px_rgba(0,24,48,0.78),0_0_20px_rgba(0,213,229,0.18)] backdrop-blur-md transition-colors cursor-pointer"
      >
        <span className="w-8 h-8 rounded-xl bg-[#00B5C5]/20 border border-[#00D5E5]/45 text-[#00D5E5] flex items-center justify-center shrink-0">
          <FileBarChart2 className="w-4 h-4" />
        </span>
        <span className="text-xs font-extrabold text-white whitespace-nowrap">
          {isEn ? 'Reports available live' : 'تقاريرك متاحة لحظيًا'}
        </span>
      </button>

      {/* Floating Navy Info Card 2 */}
      <button
        type="button"
        onClick={onSecondaryCardClick}
        dir="rtl"
        className="tool-float-card-b absolute right-0 sm:right-3 bottom-5 sm:bottom-7 z-30 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#003B64]/92 hover:bg-[#004B78] border border-[#00D5E5]/45 shadow-[0_18px_36px_-8px_rgba(0,24,48,0.78),0_0_20px_rgba(0,181,197,0.18)] backdrop-blur-md transition-colors cursor-pointer"
      >
        <span className="w-8 h-8 rounded-xl bg-[#00B5C5]/20 border border-[#00D5E5]/45 text-[#00D5E5] flex items-center justify-center shrink-0">
          <Database className="w-4 h-4" />
        </span>
        <span className="text-xs font-extrabold text-white whitespace-nowrap">
          {isEn ? 'Work Portal & Data Tracking' : 'بوابة العمل ومتابعة البيانات'}
        </span>
      </button>

      {/* Central 3D Laptop Mockup with Real AMAN TOOL Dashboard */}
      <div
        className="relative z-10 w-[86%] max-w-[495px] transition-transform duration-300 ease-out"
        style={{
          perspective: '1300px',
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        }}
      >
        {/* Screen Outer Shell */}
        <div
          className="relative rounded-t-[20px] p-[6px] sm:p-[8px] border border-[#00D5E5]/45 shadow-[0_24px_60px_-10px_rgba(0,18,38,0.85),0_0_40px_rgba(0,213,229,0.22)]"
          style={{
            background: 'linear-gradient(155deg, #0D2D49 0%, #071E33 65%, #0B2A44 100%)',
          }}
        >
          {/* Webcam Dot */}
          <div className="absolute top-[2.5px] sm:top-[3px] left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#00D5E5]/55" />

          {/* Screen Display Panel */}
          <div className="rounded-[12px] overflow-hidden bg-[#061D31] border border-white/10 flex min-h-[215px] sm:min-h-[255px]">
            {/* Dashboard Sidebar */}
            <aside className="w-[104px] sm:w-[122px] shrink-0 bg-[#002944] border-r border-white/10 p-2.5 flex flex-col gap-3">
              <div className="pt-0.5 pb-1 border-b border-white/10 flex justify-center">
                <AmanToolLogo systemName={systemName} variant="dark" size="sm" />
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] font-bold transition ${
                        item.active
                          ? 'bg-gradient-to-r from-[#00B5C5]/30 to-[#00D5E5]/10 text-[#00D5E5] border border-[#00D5E5]/35'
                          : 'text-slate-300/80'
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </div>
                  );
                })}
              </nav>
            </aside>

            {/* Dashboard Main Area */}
            <div className="flex-1 p-2.5 sm:p-3.5 flex flex-col gap-2.5 bg-gradient-to-br from-[#07233B] to-[#041828]">
              {/* Dashboard Top Strip */}
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-white tracking-wide">
                  AMAN TOOL Overview
                </span>
                <span className="flex items-center gap-1 text-[9px] font-bold text-[#00D5E5]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live
                </span>
              </div>

              {/* 3 KPI Cards */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {kpis.map((k) => (
                  <div
                    key={k.label}
                    className={`rounded-lg p-1.5 sm:p-2 border border-white/10 ${k.bg}`}
                  >
                    <div className="text-[8px] sm:text-[9px] text-slate-300 font-semibold truncate">
                      {k.label}
                    </div>
                    <div
                      className="text-xs sm:text-[15px] font-black leading-tight mt-0.5 font-['Plus_Jakarta_Sans',sans-serif]"
                      style={{ color: k.accent }}
                    >
                      {k.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Charts Row: Line Chart + Donut Chart */}
              <div className="grid grid-cols-12 gap-2 flex-1 min-h-[108px] sm:min-h-[126px]">
                {/* Line Chart */}
                <div className="col-span-7 rounded-lg bg-white/[0.04] border border-white/10 p-2 flex flex-col">
                  <div className="text-[8px] sm:text-[9px] font-bold text-slate-200 mb-1">
                    Operations Trend
                  </div>
                  <svg viewBox="0 0 200 84" className="w-full flex-1" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="amanLineGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#00D5E5" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#00D5E5" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    {/* Subtle horizontal grid */}
                    <line x1="0" y1="22" x2="200" y2="22" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 4" />
                    <line x1="0" y1="48" x2="200" y2="48" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 4" />
                    <line x1="0" y1="74" x2="200" y2="74" stroke="rgba(255,255,255,0.08)" />
                    {/* Area fill */}
                    <path
                      d="M0,66 C26,62 36,42 64,46 C92,50 108,24 136,28 C162,32 178,12 200,10 L200,84 L0,84 Z"
                      fill="url(#amanLineGrad)"
                    />
                    {/* Cyan Line */}
                    <path
                      d="M0,66 C26,62 36,42 64,46 C92,50 108,24 136,28 C162,32 178,12 200,10"
                      fill="none"
                      stroke="#00D5E5"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    {/* Blue secondary trend line */}
                    <path
                      d="M0,74 C30,68 54,58 84,60 C114,62 132,44 162,40 C180,38 190,32 200,28"
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="1.5"
                      strokeOpacity="0.65"
                      strokeLinecap="round"
                    />
                    <circle cx="64" cy="46" r="3" fill="#00D5E5" />
                    <circle cx="136" cy="28" r="3" fill="#10B981" />
                    <circle cx="198" cy="10" r="3.2" fill="#F36B32" />
                  </svg>
                </div>

                {/* Donut Chart */}
                <div className="col-span-5 rounded-lg bg-white/[0.04] border border-white/10 p-2 flex flex-col items-center justify-between">
                  <div className="w-full text-[8px] sm:text-[9px] font-bold text-slate-200">
                    Distribution
                  </div>
                  <svg viewBox="0 0 80 80" className="w-16 h-16 sm:w-[74px] sm:h-[74px]">
                    <circle cx="40" cy="40" r="28" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="11" />
                    {/* Cyan segment */}
                    <circle
                      cx="40"
                      cy="40"
                      r="28"
                      fill="none"
                      stroke="#00D5E5"
                      strokeWidth="11"
                      strokeDasharray="72 176"
                      strokeDashoffset="0"
                      transform="rotate(-90 40 40)"
                    />
                    {/* Blue segment */}
                    <circle
                      cx="40"
                      cy="40"
                      r="28"
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth="11"
                      strokeDasharray="48 176"
                      strokeDashoffset="-74"
                      transform="rotate(-90 40 40)"
                    />
                    {/* Green segment */}
                    <circle
                      cx="40"
                      cy="40"
                      r="28"
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="11"
                      strokeDasharray="34 176"
                      strokeDashoffset="-124"
                      transform="rotate(-90 40 40)"
                    />
                    {/* Orange segment */}
                    <circle
                      cx="40"
                      cy="40"
                      r="28"
                      fill="none"
                      stroke="#F36B32"
                      strokeWidth="11"
                      strokeDasharray="18 176"
                      strokeDashoffset="-160"
                      transform="rotate(-90 40 40)"
                    />
                    <text
                      x="40"
                      y="43"
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="800"
                      fill="#FFFFFF"
                    >
                      98%
                    </text>
                  </svg>
                  <div className="flex items-center gap-1.5 text-[7px] text-slate-300">
                    <span className="inline-flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-[#00D5E5]" />Ops</span>
                    <span className="inline-flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />SLA</span>
                    <span className="inline-flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-[#F36B32]" />Alert</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Metallic Laptop Base / Deck */}
        <div
          className="relative -mx-[4%] h-3 sm:h-3.5 rounded-b-[14px] border-t border-white/30 shadow-[0_14px_30px_rgba(0,12,28,0.75)]"
          style={{
            background: 'linear-gradient(180deg, #B8D4E3 0%, #5B89A6 55%, #163C56 100%)',
          }}
        >
          {/* Thumb notch */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-14 sm:w-20 h-1 sm:h-1.5 rounded-b-md bg-[#0A253A]/75" />
        </div>
      </div>
    </div>
  );
};
