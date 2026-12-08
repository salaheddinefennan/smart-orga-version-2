import React from 'react';
import { isSafeHttpOrRelativeUrl } from '../lib/validation';

interface BrandLogoProps {
  logoUrl?: string;
  companyName?: string;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoUrl,
  companyName = 'Smart Orga',
  className = 'h-9',
}) => {
  const src = logoUrl && isSafeHttpOrRelativeUrl(logoUrl) ? logoUrl : '/smart-orga-logo.png';

  return (
    <img
      src={src}
      alt={companyName}
      referrerPolicy="no-referrer"
      className={`${className} w-auto object-contain select-none shrink-0`}
    />
  );
};

