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
import dogPhoto from '../assets/images/species_dog_golden_1797430208581.jpg';
import catPhoto from '../assets/images/species_cat_tabby_1797430208448.jpg';
import birdPhoto from '../assets/images/species_bird_cockatiel_1797430208691.jpg';
import aquaticPhoto from '../assets/images/species_fish_aquatic_1797529136722.jpg';
import rabbitPhoto from '../assets/images/species_rabbit_lop_1797430208786.jpg';
import smallMammalPhoto from '../assets/images/species_small_mammal_1797529136670.jpg';
import reptilePhoto from '../assets/images/species_reptile_aquatic_1797430209263.jpg';
import otherCompanionPhoto from '../assets/images/species_other_companion_1797529136302.jpg';

export function getCategoryIcon(category: string) {
  const key = category.toLowerCase();
  if (key.includes('dog') || key === 'dogs') return Dog;
  if (key.includes('cat') || key === 'cats') return Cat;
  if (key.includes('bird') || key === 'birds') return Bird;
  if (key.includes('fish') || key.includes('aquatic')) return Fish;
  if (key.includes('rabbit') || key.includes('hamster') || key.includes('mammal')) return Rabbit;
  if (key.includes('reptile') || key.includes('turtle')) return Turtle;
  return PawPrint;
}

export function getSpeciesPhotoUrl(categoryOrSlug: string): string {
  const key = categoryOrSlug.trim().toLowerCase();
  if (key.includes('dog')) return dogPhoto;
  if (key.includes('cat')) return catPhoto;
  if (key.includes('bird') || key.includes('avian')) return birdPhoto;
  if (key.includes('fish') || key.includes('aquatic')) return aquaticPhoto;
  if (key.includes('rabbit') || key.includes('lagomorph')) return rabbitPhoto;
  if (
    key.includes('hamster') ||
    key.includes('mammal') ||
    key === 'small_mammals' ||
    key === 'small-mammals'
  ) {
    return smallMammalPhoto;
  }
  if (key.includes('reptile') || key.includes('turtle') || key.includes('herp')) {
    return reptilePhoto;
  }
  return otherCompanionPhoto;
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
    const key = category.toLowerCase();
    if (key.includes('dog')) {
      return 'bg-[#F0DCC8] text-[#A95025] border-[#E8D3BF] dark:bg-[#402B1E] dark:text-[#E9B78F] dark:border-[#57402F]';
    }
    if (key.includes('cat')) {
      return 'bg-[#FFF9F2] text-[#A95025] border-[#E8D3BF] dark:bg-[#302016] dark:text-[#D77A42] dark:border-[#57402F]';
    }
    if (key.includes('bird')) {
      return 'bg-[#F0DCC8] text-[#788653] border-[#E8D3BF] dark:bg-[#302016] dark:text-[#A1AD75] dark:border-[#57402F]';
    }
    if (key.includes('fish') || key.includes('aquatic')) {
      return 'bg-[#EBF0E6] text-[#5B683E] border-[#D4DEC9] dark:bg-[#2A2C22] dark:text-[#A1AD75] dark:border-[#494E3B]';
    }
    if (key.includes('rabbit') || key.includes('hamster') || key.includes('mammal')) {
      return 'bg-[#F5E6D5] text-[#60351F] border-[#E8D3BF] dark:bg-[#402B1E] dark:text-[#FFF1E3] dark:border-[#57402F]';
    }
    if (key.includes('reptile')) {
      return 'bg-[#EEF1E7] text-[#788653] border-[#D6DEC8] dark:bg-[#282B20] dark:text-[#A1AD75] dark:border-[#494E3B]';
    }
    return 'bg-[#F0DCC8] text-[#876A55] border-[#E8D3BF] dark:bg-[#302016] dark:text-[#C5A58C] dark:border-[#57402F]';
  })();

  return (
    <div
      className={`flex flex-col items-center justify-center border ${palette} ${className}`}
      aria-hidden="true"
    >
      <Icon className="w-10 h-10 stroke-[1.6]" />
      <span className="mt-2 text-[11px] font-medium opacity-90">{category}</span>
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
