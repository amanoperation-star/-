import React from 'react';
import { ShieldCheck, Users, TrendingUp } from 'lucide-react';

/**
 * Exactly three floating glassmorphic feature icons positioned strictly outside the laptop screen:
 * 1. Analytics (upper-left of laptop)
 * 2. Security (upper-right of laptop)
 * 3. Users (lower-right of laptop)
 * Uses gentle vertical floating animation only (no circular orbit rotation).
 */
export const FloatingFeatureIcons: React.FC = () => {
  return (
    <>
      {/* Icon 1 – Analytics (Upper-Left of Laptop) */}
      <div
        aria-hidden="true"
        className="tool-float-gentle-a hidden sm:flex absolute top-[10%] left-[1%] lg:left-[2%] z-20 w-12 h-12 lg:w-14 lg:h-14 rounded-2xl bg-[#043C68]/58 backdrop-blur-md border border-[#69E8F0]/75 shadow-[0_12px_28px_rgba(0,22,48,0.46),0_0_22px_rgba(0,213,229,0.42),inset_0_1px_1px_rgba(255,255,255,0.38)] items-center justify-center text-white"
      >
        <TrendingUp className="w-6 h-6 lg:w-7 lg:h-7 stroke-[2.2]" />
      </div>

      {/* Icon 2 – Security (Upper-Right of Laptop) */}
      <div
        aria-hidden="true"
        className="tool-float-gentle-b hidden sm:flex absolute top-[11%] right-[1%] lg:right-[2.5%] z-20 w-12 h-12 lg:w-14 lg:h-14 rounded-2xl bg-[#043C68]/66 backdrop-blur-md border border-[#69E8F0]/75 shadow-[0_12px_28px_rgba(0,22,48,0.46),0_0_22px_rgba(0,213,229,0.42),inset_0_1px_1px_rgba(255,255,255,0.38)] items-center justify-center text-white"
      >
        <ShieldCheck className="w-6 h-6 lg:w-7 lg:h-7 stroke-[2.2] fill-white/10" />
      </div>

      {/* Icon 3 – Users (Lower-Right of Laptop) */}
      <div
        aria-hidden="true"
        className="tool-float-gentle-a hidden sm:flex absolute bottom-[22%] right-[0%] lg:right-[1%] z-20 w-11 h-11 lg:w-13 lg:h-13 rounded-2xl bg-[#043C68]/56 backdrop-blur-md border border-[#69E8F0]/72 shadow-[0_12px_28px_rgba(0,22,48,0.46),0_0_24px_rgba(0,213,229,0.45),inset_0_1px_1px_rgba(255,255,255,0.35)] items-center justify-center text-white"
      >
        <Users className="w-5 h-5 lg:w-6 lg:h-6 stroke-[2.2]" />
      </div>
    </>
  );
};
