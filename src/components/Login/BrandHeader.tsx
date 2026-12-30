import React from 'react';
import { AmanToolLogo } from '../AmanToolLogo';

interface BrandHeaderProps {
  systemName: string;
}

export const BrandHeader: React.FC<BrandHeaderProps> = ({ systemName }) => {
  return (
    <div className="flex items-center justify-center">
      <AmanToolLogo
        systemName={systemName}
        variant="dark"
        size="xl"
        className="drop-shadow-[0_10px_28px_rgba(0,18,38,0.42)]"
      />
    </div>
  );
};
