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
  if (logoUrl && isSafeHttpOrRelativeUrl(logoUrl)) {
    return (
      <img
        src={logoUrl}
        alt={companyName}
        referrerPolicy="no-referrer"
        className={`${className} w-auto object-contain`}
      />
    );
  }

  return (
    <span className="inline-flex items-baseline gap-0.5 select-none whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 148 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${className} w-auto`}
        aria-label={companyName}
        role="img"
      >
        <text
          x="2"
          y="33"
          fill="#0F172A"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontStyle="italic"
          fontWeight="700"
          fontSize="26"
          letterSpacing="-0.5"
        >
          Smart
        </text>
        <text
          x="64"
          y="19"
          fill="#2D73A5"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontStyle="italic"
          fontWeight="700"
          fontSize="18"
        >
          orga
        </text>
        <text
          x="96"
          y="29"
          fill="#119C63"
          fontFamily="'Plus Jakarta Sans', sans-serif"
          fontWeight="600"
          fontSize="9"
          letterSpacing="0.08em"
        >
          TRAVEL
        </text>
        <line x1="65" y1="33" x2="142" y2="33" stroke="#94A3B8" strokeWidth="1" />
      </svg>
    </span>
  );
};
