import catGroomingImg from '../assets/images/cat_pet_grooming_1797254461633.jpg';
import catBoardingImg from '../assets/images/cat_pet_boarding_1797254462589.jpg';
import catDaycareImg from '../assets/images/cat_pet_daycare_1797254460943.jpg';
import catTrainingImg from '../assets/images/cat_pet_training_1797254462515.jpg';
import catSittingImg from '../assets/images/cat_pet_sitting_1797254462573.jpg';
import catVetImg from '../assets/images/cat_veterinary_services_1797331225945.jpg';
import catTransportImg from '../assets/images/cat_pet_transport_care_1797254464680.jpg';
import catWalkingImg from '../assets/images/cat_pet_walking_1797331226838.jpg';
import catSuppliesImg from '../assets/images/cat_pet_supplies_1797331227258.jpg';
import catOtherImg from '../assets/images/cat_other_pet_care_1797331228063.jpg';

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
  if (key.includes('veterin') || key.includes('vet')) return catVetImg;
  if (key.includes('transport')) return catTransportImg;
  if (key.includes('walk')) return catWalkingImg;
  if (key.includes('suppl')) return catSuppliesImg;
  if (key.includes('other')) return catOtherImg;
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
    return (
      <img
        src={imageUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        className={className}
        loading="lazy"
      />
    );
  }

  const photo = getCategoryImageSrc(category);
  if (photo) {
    return (
      <img
        src={photo}
        alt={alt}
        referrerPolicy="no-referrer"
        className={className}
        loading="lazy"
      />
    );
  }

  return (
    <img
      src={catOtherImg}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      loading="lazy"
    />
  );
}
