import { useState } from 'react';
import {
  Bird,
  Cat,
  Dog,
  Fish,
  PawPrint,
  Rabbit,
  Turtle,
} from 'lucide-react';

export function getCategoryIcon(category: string) {
  switch (category) {
    case 'Dogs':
      return Dog;
    case 'Cats':
      return Cat;
    case 'Birds':
      return Bird;
    case 'Fish & Aquatic':
      return Fish;
    case 'Rabbits':
    case 'Hamsters':
    case 'Other Small Mammals':
      return Rabbit;
    case 'Reptiles':
      return Turtle;
    default:
      return PawPrint;
  }
}

export function SpeciesIllustration({
  category,
  className = '',
}: {
  category: string;
  className?: string;
}) {
  const Icon = getCategoryIcon(category);

  const palette = (() => {
    switch (category) {
      case 'Dogs':
        return 'bg-[#E7DEFF] text-[#7151D9] border-[#7151D9]/20 dark:bg-[#30294B] dark:text-[#C4B5FD] dark:border-[#A78BFA]/25';
      case 'Cats':
        return 'bg-[#FFF2E8] text-[#9A4E1C] border-[#F2C6A0]/50 dark:bg-[#332539] dark:text-[#F8C4A0] dark:border-[#A78BFA]/20';
      case 'Birds':
        return 'bg-[#B9E9EC]/45 text-[#0F6E78] border-[#66D9E8]/35 dark:bg-[#192D3E] dark:text-[#66D9E8] dark:border-[#66D9E8]/25';
      case 'Fish & Aquatic':
        return 'bg-[#B9E9EC]/60 text-[#0B5E68] border-[#66D9E8]/40 dark:bg-[#162B3A] dark:text-[#8BE8F2] dark:border-[#66D9E8]/30';
      case 'Rabbits':
      case 'Hamsters':
      case 'Other Small Mammals':
        return 'bg-[#F5F2FF] text-[#5B41B3] border-[#A78BFA]/30 dark:bg-[#272141] dark:text-[#DDD6FE] dark:border-[#A78BFA]/25';
      case 'Reptiles':
        return 'bg-[#E4F6EC] text-[#1A6B4A] border-[#1A6B4A]/20 dark:bg-[#19302C] dark:text-[#7CE0BA] dark:border-[#66D9E8]/25';
      default:
        return 'bg-[#F5F2FF] text-[#7151D9] border-[#7151D9]/15 dark:bg-[#201C35] dark:text-[#A78BFA] dark:border-[#A78BFA]/20';
    }
  })();

  return (
    <div
      className={`flex flex-col items-center justify-center border ${palette} ${className}`}
      aria-hidden="true"
    >
      <Icon className="w-10 h-10 stroke-[1.6]" />
      <span className="mt-2 text-[11px] font-medium opacity-85">{category}</span>
    </div>
  );
}

export function PetAvatar({
  photoUrl,
  name,
  category,
  className = '',
}: {
  photoUrl: string | null | undefined;
  name: string;
  category: string;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  if (!photoUrl || imgError) {
    return <SpeciesIllustration category={category} className={className} />;
  }

  return (
    <img
      src={photoUrl}
      alt={`${name} (${category})`}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`object-cover ${className}`}
    />
  );
}
