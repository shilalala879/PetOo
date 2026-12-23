import { useState } from 'react';
import { PawPrint } from 'lucide-react';

export function PetOoWordmark({
  className = '',
  showTagline = false,
  taglineText = 'One Platform. Every Pet. Smarter Care.',
  variant = 'default',
}: {
  className?: string;
  showTagline?: boolean;
  taglineText?: string;
  variant?: 'default' | 'cinemaLight' | 'cinemaDark';
}) {
  if (variant === 'cinemaLight' || variant === 'cinemaDark') {
    const isLight = variant === 'cinemaLight';
    const textColor = isLight ? 'text-[#F7EDE1]' : 'text-[#493020]';
    const taglineColor = isLight ? 'text-[#E5D2BB]/90' : 'text-[#806B59]';
    const padFill = isLight ? '#F7EDE1' : '#A9542C';
    const accentDot = isLight ? '#D77B42' : '#493020';
    const ringStroke = isLight ? 'rgba(215, 123, 66, 0.55)' : 'rgba(169, 84, 44, 0.35)';
    const bgFill = isLight ? 'rgba(40, 24, 15, 0.72)' : 'rgba(248, 235, 221, 0.85)';

    return (
      <span className={`inline-flex items-center gap-3 whitespace-nowrap shrink-0 ${className}`}>
        <svg
          width="36"
          height="36"
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle cx="18" cy="18" r="17" fill={bgFill} stroke={ringStroke} strokeWidth="1" />
          <circle cx="12.2" cy="13.8" r="2.15" fill={padFill} />
          <circle cx="23.8" cy="13.8" r="2.15" fill={padFill} />
          <circle cx="18" cy="10.7" r="2.0" fill={accentDot} />
          <path
            d="M18 16.4C14.4 16.4 11.9 19.1 11.9 22C11.9 24.4 13.8 25.8 16.1 25.8C17 25.8 17.5 25.6 18 25.6C18.5 25.6 19 25.8 19.9 25.8C22.2 25.8 24.1 24.4 24.1 22C24.1 19.1 21.6 16.4 18 16.4Z"
            fill={padFill}
          />
        </svg>
        <span className="flex flex-col leading-none">
          <span
            className={`text-[1.4rem] font-medium tracking-[0.02em] ${textColor}`}
            style={{ fontFamily: 'var(--font-editorial)' }}
          >
            PetOo
          </span>
          {showTagline && (
            <span
              className={`mt-1 text-[11px] font-medium tracking-[0.14em] ${taglineColor}`}
              style={{ fontFamily: 'var(--font-manrope)' }}
            >
              {taglineText}
            </span>
          )}
        </span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_6px_14px_rgba(169,80,37,0.28)]"
      >
        <defs>
          <linearGradient id="petooEarthyGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A95025" />
            <stop offset="68%" stopColor="#D77A42" />
            <stop offset="100%" stopColor="#E9B78F" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="11" fill="url(#petooEarthyGrad)" />
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="33"
          rx="9.5"
          stroke="#FFF9F2"
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        <circle cx="12.2" cy="13.5" r="2.25" fill="#FFF9F2" />
        <circle cx="23.8" cy="13.5" r="2.25" fill="#FFF9F2" />
        <circle cx="18" cy="10.4" r="2.1" fill="#F0DCC8" />
        <path
          d="M18 16.2C14.3 16.2 11.7 19 11.7 22C11.7 24.5 13.7 25.9 16.1 25.9C17 25.9 17.5 25.7 18 25.7C18.5 25.7 19 25.9 19.9 25.9C22.3 25.9 24.3 24.5 24.3 22C24.3 19 21.7 16.2 18 16.2Z"
          fill="#FFF9F2"
        />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="font-display text-xl font-bold tracking-tight text-[#60351F] dark:text-[#FFF1E3]">
          PetOo
        </span>
        {showTagline && (
          <span className="mt-1 text-[10px] font-medium tracking-wide text-[#876A55] dark:text-[#C5A58C]">
            {taglineText}
          </span>
        )}
      </span>
    </span>
  );
}

interface ImageWithFallbackProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function ImageWithFallback({
  src,
  alt,
  className = '',
  fallbackTitle = 'PetOo Care',
}: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F0DCC8] via-[#FFF9F2] to-[#E9B78F]/50 dark:from-[#402B1E] dark:via-[#302016] dark:to-[#21150F] text-[#A95025] dark:text-[#E9B78F] p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <PawPrint className="w-10 h-10 mb-3" />
        <span className="font-display text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
          {fallbackTitle}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
