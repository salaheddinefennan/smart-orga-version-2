import React, { useEffect, useState } from 'react';
import { Compass } from 'lucide-react';

const BUNDLED_ASSETS = import.meta.glob<string>('/src/assets/images/*', {
  eager: true,
  import: 'default',
});

function resolveBundledSrc(src?: string): string | undefined {
  if (!src) return src;
  return BUNDLED_ASSETS[src] || src;
}

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  priority?: boolean;
  sizes?: string;
  fallbackTitle?: string;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  style,
  priority = false,
  sizes = '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw',
  fallbackTitle,
}) => {
  const resolvedSrc = resolveBundledSrc(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-sky-50 text-slate-500 p-4 text-center ${className}`}
      >
        <Compass className="w-7 h-7 text-[#2D73A5] mb-1.5" aria-hidden="true" />
        <span className="text-xs font-medium text-slate-600 line-clamp-2">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      sizes={sizes}
      draggable={false}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={style}
      className={className}
    />
  );
};
