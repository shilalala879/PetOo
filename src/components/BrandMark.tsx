import { useState } from 'react';
import { PawPrint } from 'lucide-react';

export function PetOoWordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_6px_14px_rgba(113,81,217,0.35)]"
      >
        <defs>
          <linearGradient id="petooBrandGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7151D9" />
            <stop offset="62%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#66D9E8" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="11" fill="url(#petooBrandGrad)" />
        <circle cx="18" cy="18" r="14.5" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1" />
        <circle cx="12.2" cy="13.5" r="2.3" fill="#FFFFFF" />
        <circle cx="23.8" cy="13.5" r="2.3" fill="#FFFFFF" />
        <circle cx="18" cy="10.4" r="2.1" fill="#B9E9EC" />
        <path
          d="M18 16.2C14.3 16.2 11.7 19 11.7 22C11.7 24.5 13.7 25.9 16.1 25.9C17 25.9 17.5 25.7 18 25.7C18.5 25.7 19 25.9 19.9 25.9C22.3 25.9 24.3 24.5 24.3 22C24.3 19 21.7 16.2 18 16.2Z"
          fill="#FFFFFF"
        />
      </svg>
      <span className="font-display text-xl font-bold tracking-tight text-[#29243D] dark:text-[#F6F3FF]">
        PetOo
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
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#E7DEFF] via-[#F5F2FF] to-[#B9E9EC]/50 dark:from-[#30294B] dark:via-[#201C35] dark:to-[#11101D] text-[#7151D9] dark:text-[#A78BFA] p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <PawPrint className="w-10 h-10 mb-3" />
        <span className="font-display text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF]">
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
