import React from 'react';
import { LaptopDashboard } from './Login/LaptopDashboard';
import { FloatingFeatureIcons } from './Login/FloatingFeatureIcons';

interface SystemShowcase3DBoxProps {
  systemName: string;
  isEn?: boolean;
}

export const SystemShowcase3DBox: React.FC<SystemShowcase3DBoxProps> = ({
  systemName,
}) => {
  return (
    <div className="relative w-full max-w-[700px] pt-2 pb-1 px-2 sm:px-8 flex items-center justify-center mx-auto">
      <FloatingFeatureIcons />
      <LaptopDashboard systemName={systemName} />
    </div>
  );
};
