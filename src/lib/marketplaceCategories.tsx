import catGroomingImg from '../assets/images/cat_pet_grooming_1797254461633.jpg';
import catBoardingImg from '../assets/images/cat_pet_boarding_1797254462589.jpg';
import catDaycareImg from '../assets/images/cat_pet_daycare_1797254460943.jpg';
import catTrainingImg from '../assets/images/cat_pet_training_1797254462515.jpg';
import catSittingImg from '../assets/images/cat_pet_sitting_1797254462573.jpg';
import catTransportImg from '../assets/images/cat_pet_transport_care_1797254464680.jpg';

export const MARKETPLACE_CATEGORIES = [
  'Pet grooming',
  'Pet boarding',
  'Pet daycare',
  'Pet training',
  'Pet sitting',
  'Veterinary services',
  'Pet transportation',
  'Pet walking',
  'Pet supplies',
  'Other pet-care services',
] as const;

export const ALL_PET_SPECIES_OPTIONS = [
  'Dogs',
  'Cats',
  'Birds',
  'Fish & Aquatic',
  'Rabbits',
  'Hamsters & Small Mammals',
  'Reptiles',
  'Other Companion Animals',
] as const;

export function formatMoneyFromCents(cents: number, currency = 'INR'): string {
  const amount = (cents ?? 0) / 100;
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `₹${amount.toFixed(0)}`;
  }
}

export function getCategoryImageSrc(categoryNameOrKey: string): string | null {
  const key = categoryNameOrKey.trim().toLowerCase();
  if (key.includes('groom')) return catGroomingImg;
  if (key.includes('board')) return catBoardingImg;
  if (key.includes('daycare')) return catDaycareImg;
  if (key.includes('train')) return catTrainingImg;
  if (key.includes('sit')) return catSittingImg;
  if (key.includes('transport')) return catTransportImg;
  return null;
}

export function ServiceCategoryVisual({
  category,
  imageUrl,
  alt,
  className = 'w-full h-full object-cover',
}: {
  category: string;
  imageUrl?: string | null;
  alt: string;
  className?: string;
}) {
  if (imageUrl) {
    return <img src={imageUrl} alt={alt} className={className} loading="lazy" />;
  }

  const photo = getCategoryImageSrc(category);
  if (photo) {
    return <img src={photo} alt={alt} className={className} loading="lazy" />;
  }

  const lower = category.trim().toLowerCase();

  // Distinct bespoke SVG editorial cards for remaining categories (never identical across categories)
  if (lower.includes('veterin')) {
    return (
      <div className={`relative flex items-center justify-center bg-gradient-to-br from-[#F3EEFF] via-[#FAF6FF] to-[#E9E2FF] dark:from-[#1E1935] dark:via-[#17132A] dark:to-[#241B40] ${className}`}>
        <svg viewBox="0 0 280 180" className="w-4/5 h-4/5" fill="none" aria-label={alt}>
          <rect x="44" y="26" width="192" height="128" rx="22" className="fill-white/90 dark:fill-slate-900/80" />
          <path d="M140 58v64M108 90h64" stroke="#7C3AED" strokeWidth="14" strokeLinecap="round" />
          <circle cx="84" cy="54" r="10" fill="#DDD6FE" />
          <circle cx="196" cy="126" r="14" fill="#FDE68A" />
        </svg>
      </div>
    );
  }

  if (lower.includes('walk')) {
    return (
      <div className={`relative flex items-center justify-center bg-gradient-to-br from-[#FFF6EC] via-[#FDF8F6] to-[#EDE9FE] dark:from-[#1A202C] dark:via-[#171E2E] dark:to-[#231D38] ${className}`}>
        <svg viewBox="0 0 280 180" className="w-4/5 h-4/5" fill="none" aria-label={alt}>
          <path d="M30 132c48-28 96-14 140-40 34-20 56-16 80 4" stroke="#8B5CF6" strokeWidth="6" strokeLinecap="round" strokeDasharray="10 10" />
          <circle cx="90" cy="74" r="14" fill="#DDD6FE" />
          <circle cx="122" cy="60" r="10" fill="#C4B5FD" />
          <circle cx="152" cy="70" r="10" fill="#C4B5FD" />
          <ellipse cx="122" cy="96" rx="22" ry="18" fill="#7C3AED" />
          <circle cx="204" cy="54" r="20" fill="#FDE68A" />
        </svg>
      </div>
    );
  }

  if (lower.includes('suppl')) {
    return (
      <div className={`relative flex items-center justify-center bg-gradient-to-br from-[#F5F3FF] via-[#FFF9F2] to-[#FCE7F3] dark:from-[#1D1B31] dark:via-[#16192B] dark:to-[#2B1B30] ${className}`}>
        <svg viewBox="0 0 280 180" className="w-4/5 h-4/5" fill="none" aria-label={alt}>
          <rect x="64" y="54" width="76" height="86" rx="16" fill="#7C3AED" />
          <rect x="78" y="38" width="48" height="20" rx="8" fill="#C4B5FD" />
          <ellipse cx="182" cy="116" rx="44" ry="22" fill="#F59E0B" />
          <ellipse cx="182" cy="108" rx="34" ry="12" fill="#FDE68A" />
          <circle cx="102" cy="96" r="14" fill="#FAF5FF" />
        </svg>
      </div>
    );
  }

  return (
    <div className={`relative flex items-center justify-center bg-gradient-to-br from-[#EFEAFF] via-[#FAF7F2] to-[#E0E7FF] dark:from-[#1B1830] dark:via-[#141A29] dark:to-[#1D2542] ${className}`}>
      <svg viewBox="0 0 280 180" className="w-4/5 h-4/5" fill="none" aria-label={alt}>
        <circle cx="140" cy="90" r="52" className="fill-white/85 dark:fill-slate-900/75" />
        <path d="M140 52l10 24 26 2-20 17 6 25-22-14-22 14 6-25-20-17 26-2 10-24Z" fill="#7C3AED" />
        <circle cx="72" cy="56" r="12" fill="#DDD6FE" />
        <circle cx="208" cy="126" r="16" fill="#FDE68A" />
      </svg>
    </div>
  );
}
