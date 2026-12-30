import React from 'react';
import {
  LayoutDashboard,
  FileText,
  TrendingUp,
  Settings,
  Check,
  User,
} from 'lucide-react';
import { AmanToolLogo } from '../AmanToolLogo';

interface LaptopDashboardProps {
  systemName: string;
}

/**
 * Realistic metallic silver 3D laptop displaying the AMAN TOOL enterprise BI dashboard:
 * - Dark navy vertical sidebar (AMAN TOOL logo + Dashboard, Reports, Analytics, Settings)
 * - 3 crisp KPI cards (Total Operations 12,540 | Success Rate 98% | Active Users 2,850)
 * - Smooth blue line chart with cyan data points & light blue area
 * - Multi-color donut chart (Blue, Turquoise, Green, Orange)
 * Kept intentionally stationary and legible.
 */
export const LaptopDashboard: React.FC<LaptopDashboardProps> = ({ systemName }) => {
  const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard', active: true },
    { icon: FileText, label: 'Reports', active: false },
    { icon: TrendingUp, label: 'Analytics', active: false },
    { icon: Settings, label: 'Settings', active: false },
  ];

  const linePoints = [
    [28, 74],
    [57, 62],
    [86, 51],
    [115, 57],
    [144, 38],
    [173, 44],
    [200, 18],
  ];

  const polylineStr = linePoints.map(([x, y]) => `${x},${y}`).join(' ');
  const areaPath = `M${linePoints[0][0]},${linePoints[0][1]} ${linePoints
    .slice(1)
    .map(([x, y]) => `L${x},${y}`)
    .join(' ')} L${linePoints[linePoints.length - 1][0]},82 L${linePoints[0][0]},82 Z`;

  return (
    <div
      dir="ltr"
      className="relative z-10 w-[90%] sm:w-[84%] max-w-[490px] xl:max-w-[515px] mx-auto select-none"
      style={{
        transform: 'perspective(1400px) rotateX(1.2deg) rotateY(7.5deg)',
        transformStyle: 'preserve-3d',
      }}
    >
      {/* Top Lid Outer Metallic Aluminum Rim */}
      <div
        className="relative rounded-t-[16px] sm:rounded-t-[20px] p-[2px] shadow-[0_26px_60px_-14px_rgba(0,12,28,0.88),0_0_40px_rgba(0,213,229,0.22)]"
        style={{
          background:
            'linear-gradient(145deg, #E2EEF8 0%, #8CB5D1 32%, #487394 64%, #C2DFEE 100%)',
        }}
      >
        {/* Glossy Dark Bezel */}
        <div
          className="relative rounded-t-[14px] sm:rounded-t-[18px] p-[7px] sm:p-[9px]"
          style={{
            background:
              'linear-gradient(160deg, #1E2E3E 0%, #09131E 50%, #112232 100%)',
          }}
        >
          {/* Thin webcam aperture */}
          <div className="absolute top-[3px] left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#38BDF8]/60 ring-1 ring-white/10" />

          {/* Screen Display */}
          <div className="relative rounded-[8px] sm:rounded-[10px] overflow-hidden bg-[#F5F8FC] flex min-h-[190px] sm:min-h-[214px] xl:min-h-[228px] shadow-inner">
            {/* Subtle anti-glare diagonal glass reflection */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 opacity-18"
              style={{
                background:
                  'linear-gradient(118deg, rgba(255,255,255,0.45) 0%, transparent 28%, transparent 72%, rgba(0,213,229,0.12) 100%)',
              }}
            />

            {/* Dark Navy Vertical Sidebar */}
            <aside className="w-[96px] sm:w-[126px] shrink-0 bg-gradient-to-b from-[#07365A] via-[#042847] to-[#021C33] px-2 py-3 sm:px-3 sm:py-3.5 flex flex-col gap-3 text-white relative z-0 border-r border-white/10">
              {/* AMAN TOOL Logo */}
              <div className="pb-2.5 border-b border-white/12 flex justify-center">
                <AmanToolLogo
                  systemName={systemName}
                  variant="dark"
                  size="sm"
                  stacked
                />
              </div>

              {/* Navigation Items */}
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[9.5px] sm:text-[11px] font-semibold transition-colors ${
                        item.active
                          ? 'bg-gradient-to-r from-[#00B5C5]/28 to-white/8 text-white border border-[#69E8F0]/28 shadow-xs'
                          : 'text-slate-300/82'
                      }`}
                    >
                      <Icon
                        className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${
                          item.active ? 'text-[#69E8F0]' : 'text-[#69E8F0]/75'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                  );
                })}
              </nav>
            </aside>

            {/* Main BI Dashboard Area */}
            <div className="flex-1 bg-[#F5F8FC] p-2.5 sm:p-3.5 flex flex-col gap-2 sm:gap-2.5 text-[#07365A]">
              {/* Top Row: Three KPI Cards */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                {/* KPI 1 – Total Operations */}
                <div className="bg-white rounded-xl border border-[#E2ECF6] shadow-[0_3px_10px_rgba(0,59,100,0.06)] px-1.5 py-2 sm:px-2 sm:py-2.5 flex flex-col items-center text-center">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 flex items-end justify-center gap-[2px] mb-1">
                    <span className="w-1 h-2.5 rounded-t-[1px] bg-[#69E8F0]" />
                    <span className="w-1 h-4 rounded-t-[1px] bg-[#00B5C5]" />
                    <span className="w-1 h-5.5 rounded-t-[1px] bg-[#00518A]" />
                    <span className="w-1 h-3.5 rounded-t-[1px] bg-[#0082C0]" />
                  </div>
                  <div className="text-[7px] sm:text-[8.5px] text-slate-500 font-semibold leading-tight truncate w-full">
                    Total Operations
                  </div>
                  <div className="text-[11px] sm:text-[15px] font-extrabold text-[#003B64] tabular-nums leading-tight mt-0.5 font-['Plus_Jakarta_Sans',sans-serif]">
                    12,540
                  </div>
                </div>

                {/* KPI 2 – Success Rate */}
                <div className="bg-white rounded-xl border border-[#E2ECF6] shadow-[0_3px_10px_rgba(0,59,100,0.06)] px-1.5 py-2 sm:px-2 sm:py-2.5 flex flex-col items-center text-center">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#16A34A] text-white flex items-center justify-center mb-1 shadow-[0_2px_8px_rgba(22,163,74,0.3)]">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                  <div className="text-[7px] sm:text-[8.5px] text-slate-500 font-semibold leading-tight truncate w-full">
                    Success Rate
                  </div>
                  <div className="text-[11px] sm:text-[15px] font-extrabold text-[#003B64] tabular-nums leading-tight mt-0.5 font-['Plus_Jakarta_Sans',sans-serif]">
                    98%
                  </div>
                </div>

                {/* KPI 3 – Active Users */}
                <div className="bg-white rounded-xl border border-[#E2ECF6] shadow-[0_3px_10px_rgba(0,59,100,0.06)] px-1.5 py-2 sm:px-2 sm:py-2.5 flex flex-col items-center text-center">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gradient-to-br from-[#00B5C5] to-[#00518A] text-white flex items-center justify-center mb-1 shadow-[0_2px_8px_rgba(0,81,138,0.28)]">
                    <User className="w-3.5 h-3.5 fill-white/25" />
                  </div>
                  <div className="text-[7px] sm:text-[8.5px] text-slate-500 font-semibold leading-tight truncate w-full">
                    Active Users
                  </div>
                  <div className="text-[11px] sm:text-[15px] font-extrabold text-[#003B64] tabular-nums leading-tight mt-0.5 font-['Plus_Jakarta_Sans',sans-serif]">
                    2,850
                  </div>
                </div>
              </div>

              {/* Bottom Row: Line Chart + Donut Chart */}
              <div className="grid grid-cols-12 gap-1.5 sm:gap-2 flex-1 min-h-[92px] sm:min-h-[108px]">
                {/* Line Chart Card */}
                <div className="col-span-7 bg-[#EDF6FC] rounded-xl border border-[#D7E8F5] shadow-[0_3px_10px_rgba(0,59,100,0.05)] p-2 flex flex-col">
                  <svg viewBox="0 0 212 94" className="w-full h-full flex-1">
                    {/* Y-Axis Labels */}
                    <text x="19" y="14" fontSize="7" fill="#64748B" textAnchor="end" fontFamily="Plus Jakarta Sans, sans-serif">600</text>
                    <text x="19" y="38" fontSize="7" fill="#64748B" textAnchor="end" fontFamily="Plus Jakarta Sans, sans-serif">400</text>
                    <text x="19" y="61" fontSize="7" fill="#64748B" textAnchor="end" fontFamily="Plus Jakarta Sans, sans-serif">200</text>
                    <text x="19" y="84" fontSize="7" fill="#64748B" textAnchor="end" fontFamily="Plus Jakarta Sans, sans-serif">0</text>

                    {/* Subtle Grid Lines */}
                    <line x1="24" y1="12" x2="205" y2="12" stroke="#D5E4F0" strokeWidth="1" />
                    <line x1="24" y1="35" x2="205" y2="35" stroke="#D5E4F0" strokeWidth="1" />
                    <line x1="24" y1="59" x2="205" y2="59" stroke="#D5E4F0" strokeWidth="1" />
                    <line x1="24" y1="82" x2="205" y2="82" stroke="#BFD3E4" strokeWidth="1" />

                    <defs>
                      <linearGradient id="amanLaptopLineFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#00B5C5" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#00518A" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>

                    <path d={areaPath} fill="url(#amanLaptopLineFill)" />

                    <polyline
                      points={polylineStr}
                      fill="none"
                      stroke="#0068B5"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Cyan data points */}
                    {linePoints.map(([cx, cy], idx) => (
                      <circle
                        key={idx}
                        cx={cx}
                        cy={cy}
                        r="3.2"
                        fill="#00D5E5"
                        stroke="#00518A"
                        strokeWidth="1.2"
                      />
                    ))}
                  </svg>
                </div>

                {/* Donut Chart Card */}
                <div className="col-span-5 bg-white rounded-xl border border-[#E2ECF6] shadow-[0_3px_10px_rgba(0,59,100,0.05)] p-2 flex items-center justify-center">
                  <svg viewBox="0 0 92 92" className="w-[68px] h-[68px] sm:w-[86px] sm:h-[86px]">
                    <circle cx="46" cy="46" r="29" fill="none" stroke="#EFF4F8" strokeWidth="16" />
                    {/* Orange accent */}
                    <circle
                      cx="46"
                      cy="46"
                      r="29"
                      fill="none"
                      stroke="#F36B32"
                      strokeWidth="16"
                      strokeDasharray="46 182"
                      strokeDashoffset="0"
                      transform="rotate(-90 46 46)"
                    />
                    {/* Corporate Green */}
                    <circle
                      cx="46"
                      cy="46"
                      r="29"
                      fill="none"
                      stroke="#16A34A"
                      strokeWidth="16"
                      strokeDasharray="42 182"
                      strokeDashoffset="-46"
                      transform="rotate(-90 46 46)"
                    />
                    {/* Corporate Blue */}
                    <circle
                      cx="46"
                      cy="46"
                      r="29"
                      fill="none"
                      stroke="#00518A"
                      strokeWidth="16"
                      strokeDasharray="52 182"
                      strokeDashoffset="-88"
                      transform="rotate(-90 46 46)"
                    />
                    {/* Turquoise / Bright Cyan */}
                    <circle
                      cx="46"
                      cy="46"
                      r="29"
                      fill="none"
                      stroke="#00B5C5"
                      strokeWidth="16"
                      strokeDasharray="42 182"
                      strokeDashoffset="-140"
                      transform="rotate(-90 46 46)"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Realistic Metallic Silver Aluminum Base / Keyboard Deck & Edge Ports */}
      <div className="relative -mx-[5.2%]">
        {/* Slight hinge shadow */}
        <div
          aria-hidden="true"
          className="h-[3px] mx-[4.5%]"
          style={{
            background: 'linear-gradient(90deg, #071929 0%, #1B3B55 50%, #071929 100%)',
          }}
        />
        {/* Angled brushed silver keyboard deck */}
        <div
          className="h-3 sm:h-3.5 mx-[2.2%] border-t border-white/65 flex items-center justify-center"
          style={{
            background: 'linear-gradient(180deg, #DCE7F0 0%, #9EB8CB 100%)',
            transform: 'perspective(300px) rotateX(50deg)',
            transformOrigin: 'bottom center',
          }}
        >
          {/* Recessed dark keyboard key rows */}
          <div className="w-[74%] h-[78%] bg-[#172838]/90 rounded-[2px] flex flex-col justify-center gap-[1.5px] px-2">
            <div className="h-[2px] w-full bg-white/15 rounded-xs" />
            <div className="h-[2px] w-[96%] mx-auto bg-white/15 rounded-xs" />
            <div className="h-[2px] w-[92%] mx-auto bg-white/15 rounded-xs" />
          </div>
        </div>

        {/* Chamfered Silver Front Chassis Lip with Left-Side Ports */}
        <div
          className="relative h-3.5 sm:h-4 rounded-b-[14px] border-t border-white/85 shadow-[0_18px_32px_rgba(0,12,28,0.85),0_0_24px_rgba(0,213,229,0.20)] flex items-center justify-between px-4 sm:px-6"
          style={{
            background:
              'linear-gradient(90deg, #7C9EB5 0%, #EAF3F9 20%, #D9E6F0 72%, #6E91A9 100%)',
          }}
        >
          {/* Realistic left-side ports */}
          <div className="flex items-center gap-1.5 opacity-85">
            <span className="w-3 h-1 rounded-full bg-[#0C1F2F]" />
            <span className="w-2.5 h-1 rounded-full bg-[#0C1F2F]" />
            <span className="w-1.5 h-1 rounded-full bg-[#0C1F2F]" />
          </div>

          {/* Center thumb notch */}
          <div className="w-16 sm:w-24 h-1.5 rounded-b-md bg-[#48687F]/68 self-start" />

          <div className="w-7" />
        </div>
      </div>

      {/* Realistic Ground Contact Shadow + Soft Specular Blue Floor Reflection */}
      <div
        aria-hidden="true"
        className="pointer-events-none mx-auto w-[96%] h-4 -mt-1 rounded-[100%]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,12,28,0.82) 0%, rgba(0,25,52,0.35) 58%, transparent 80%)',
          filter: 'blur(4px)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none mx-auto w-[92%] h-5 -mt-1 rounded-b-3xl opacity-38"
        style={{
          background:
            'linear-gradient(180deg, rgba(105,232,240,0.48) 0%, rgba(0,181,197,0.16) 52%, transparent 100%)',
          filter: 'blur(6px)',
        }}
      />
    </div>
  );
};
