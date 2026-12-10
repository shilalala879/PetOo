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
        return 'bg-emerald-50 text-emerald-800 border-emerald-100';
      case 'Cats':
        return 'bg-teal-50 text-teal-800 border-teal-100';
      case 'Birds':
        return 'bg-sky-50 text-sky-800 border-sky-100';
      case 'Fish & Aquatic':
        return 'bg-cyan-50 text-cyan-800 border-cyan-100';
      case 'Rabbits':
      case 'Hamsters':
      case 'Other Small Mammals':
        return 'bg-stone-100 text-stone-700 border-stone-200';
      case 'Reptiles':
        return 'bg-lime-50 text-lime-800 border-lime-100';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  })();

  return (
    <div
      className={`flex flex-col items-center justify-center border ${palette} ${className}`}
      aria-hidden="true"
    >
      <Icon className="w-10 h-10 stroke-[1.6]" />
      <span className="mt-2 text-[11px] font-medium opacity-80">{category}</span>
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
