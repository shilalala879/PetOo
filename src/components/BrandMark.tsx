import { useState } from 'react';
import { PawPrint } from 'lucide-react';

export function PetOoWordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="9" fill="#0F766E" />
        <circle cx="11" cy="12" r="2.2" fill="#ECFDF5" />
        <circle cx="21" cy="12" r="2.2" fill="#ECFDF5" />
        <circle cx="16" cy="9.5" r="2" fill="#A7F3D0" />
        <path
          d="M16 14.5C12.8 14.5 10.5 16.9 10.5 19.6C10.5 21.8 12.2 23 14.3 23C15.1 23 15.6 22.8 16 22.8C16.4 22.8 16.9 23 17.7 23C19.8 23 21.5 21.8 21.5 19.6C21.5 16.9 19.2 14.5 16 14.5Z"
          fill="#ECFDF5"
        />
      </svg>
      <span className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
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

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50 via-teal-50 to-stone-100 text-teal-900 p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <PawPrint className="w-10 h-10 text-teal-700 mb-3" />
        <span className="font-display text-sm font-semibold">{fallbackTitle}</span>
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
