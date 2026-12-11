import type {
  CarePriority,
  CareRepeatRule,
  CareTemplateItem,
  PetSpeciesCatalogItem,
  RepeatFrequency,
  SpeciesItem,
} from '../types/petoo';

export type CareSpeciesHints = {
  supportsMicrochip: boolean;
  supportsSterilization: boolean;
  weightUnit: string;
  activityLabel: string;
  habitatHint?: string;
};

export const DEFAULT_PLATFORM_SPECIES: SpeciesItem[] = [
  {
    id: 1,
    slug: 'dogs',
    name: 'Dogs',
    category: 'Canine',
    careDomain: 'Exercise, dental hygiene, preventative vaccinations, nutrition',
    description:
      'Comprehensive wellness tracking, breed-tailored activity plans, and clinic vaccination sync for dogs.',
    isActive: true,
    metadataSchema: { supportsMicrochip: true, tracksWalks: true, dietUnit: 'grams' },
  },
  {
    id: 2,
    slug: 'cats',
    name: 'Cats',
    category: 'Feline',
    careDomain: 'Indoor enrichment, hydration, renal & dental monitoring',
    description:
      'Calm home care tracking, litter and hydration logs, and feline specialist checkup coordination.',
    isActive: true,
    metadataSchema: { supportsMicrochip: true, indoorOutdoor: true, dietUnit: 'grams' },
  },
  {
    id: 3,
    slug: 'birds',
    name: 'Birds',
    category: 'Avian',
    careDomain: 'Feather health, cage microclimate, avian nutrition, flight enrichment',
    description:
      'Specialized avian dietary schedules, ambient humidity tracking, and exotic-certified vet access.',
    isActive: true,
    metadataSchema: { tracksHumidity: true, wingClipRecord: true },
  },
  {
    id: 4,
    slug: 'fish-aquatic',
    name: 'Fish & Aquatic',
    category: 'Aquatic',
    careDomain: 'Water pH, ammonia/nitrate cycles, filtration, tank temperature',
    description:
      'Tank water chemistry logs, filter maintenance reminders, and aquatic habitat diagnostics.',
    isActive: true,
    metadataSchema: { tracksWaterParams: true, tankVolumeLiters: true },
  },
  {
    id: 5,
    slug: 'rabbits',
    name: 'Rabbits',
    category: 'Lagomorph',
    careDomain: 'Hay-first gut motility, dental wear, grooming, social bonding',
    description:
      'Daily fiber intake tracking, GI stasis warning cues, and rabbit-savvy veterinary records.',
    isActive: true,
    metadataSchema: { tracksHayIntake: true, dentalCheckIntervalDays: 90 },
  },
  {
    id: 6,
    slug: 'small-mammals',
    name: 'Hamsters & Small Mammals',
    category: 'Small Mammal',
    careDomain: 'Bedding hygiene, wheel enrichment, weight curves, nocturnal habits',
    description:
      'Gentle weight monitoring, habitat cleaning schedules, and tailored care for hamsters, guinea pigs, and ferrets.',
    isActive: true,
    metadataSchema: { tracksWeightGrams: true, habitatCleanDays: 7 },
  },
  {
    id: 7,
    slug: 'reptiles',
    name: 'Reptiles',
    category: 'Herpetological',
    careDomain: 'UVB lighting cycles, basking thermal gradients, shedding & humidity',
    description:
      'Enclosure thermal gradient logs, UVB bulb replacement alerts, and reptile specialist records.',
    isActive: true,
    metadataSchema: { tracksUVB: true, tracksThermalGradient: true },
  },
  {
    id: 8,
    slug: 'other-companions',
    name: 'Other Companion Animals',
    category: 'Extensible',
    careDomain: 'Custom species profiles, habitat & nutrition rules',
    description:
      'Flexible schema ready for amphibians, invertebrates, backyard poultry, and emerging companion species.',
    isActive: true,
    metadataSchema: { customCareAttributes: true },
  },
];

export const DEFAULT_PET_SPECIES_CATALOG: PetSpeciesCatalogItem[] = [
  {
    id: 'default-dog',
    category: 'Dogs',
    speciesName: 'Dog',
    defaultBreeds: [
      'Golden Retriever',
      'Labrador Retriever',
      'German Shepherd',
      'French Bulldog',
      'Poodle',
      'Beagle',
      'Australian Shepherd',
      'Pembroke Welsh Corgi',
      'Dachshund',
      'Mixed Breed',
    ],
    careHints: {
      supportsMicrochip: true,
      supportsSterilization: true,
      weightUnit: 'kg',
      activityLabel: 'Exercise & Walk Level',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-cat',
    category: 'Cats',
    speciesName: 'Cat',
    defaultBreeds: [
      'Domestic Shorthair',
      'Domestic Longhair',
      'Maine Coon',
      'Siamese',
      'British Shorthair',
      'Ragdoll',
      'Bengal',
      'Persian',
      'Sphynx',
      'Mixed Breed',
    ],
    careHints: {
      supportsMicrochip: true,
      supportsSterilization: true,
      weightUnit: 'kg',
      activityLabel: 'Indoor / Play Activity',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-budgie',
    category: 'Birds',
    speciesName: 'Parakeet / Budgie',
    defaultBreeds: ['English Budgerigar', 'Australian Budgerigar', 'Albino / Lutino'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: false,
      weightUnit: 'g',
      activityLabel: 'Flight & Vocal Activity',
      habitatHint: 'Draft-free room, 10-12h sleep cover, natural wood perches',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-cockatiel',
    category: 'Birds',
    speciesName: 'Cockatiel',
    defaultBreeds: ['Normal Grey', 'Lutino', 'Pied', 'Pearl'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: false,
      weightUnit: 'g',
      activityLabel: 'Flight & Social Activity',
      habitatHint: 'Daily out-of-cage time and pellet + fresh greens diet',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-parrot',
    category: 'Birds',
    speciesName: 'Parrot / Conure / Macaw',
    defaultBreeds: ['African Grey', 'Green-Cheek Conure', 'Sun Conure', 'Blue-and-Gold Macaw', 'Lovebird'],
    careHints: {
      supportsMicrochip: true,
      supportsSterilization: false,
      weightUnit: 'g',
      activityLabel: 'Foraging & Enrichment Level',
      habitatHint: 'UVB exposure, foraging toys, avian-safe cookware air safety',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-freshwater-fish',
    category: 'Fish & Aquatic',
    speciesName: 'Freshwater Fish',
    defaultBreeds: ['Betta Splendens', 'Goldfish', 'Guppy', 'Neon Tetra', 'Koi', 'Angelfish', 'Cichlid'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: false,
      weightUnit: 'cm',
      activityLabel: 'Swimming & Schooling Behavior',
      habitatHint: 'Track tank volume, pH, ammonia/nitrite, and weekly water changes',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-aquatic-amphibian',
    category: 'Fish & Aquatic',
    speciesName: 'Aquatic Amphibian / Invertebrate',
    defaultBreeds: ['Axolotl', 'Cherry Shrimp', 'Mystery Snail', 'African Dwarf Frog'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: false,
      weightUnit: 'g',
      activityLabel: 'Tank Activity Level',
      habitatHint: 'Cool water chiller needs, dechlorinated water, gentle filtration',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-marine-fish',
    category: 'Fish & Aquatic',
    speciesName: 'Marine / Reef Fish',
    defaultBreeds: ['Clownfish', 'Blue Tang', 'Gobies', 'Coral Reef Community'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: false,
      weightUnit: 'cm',
      activityLabel: 'Reef Swimming Activity',
      habitatHint: 'Salinity (SG 1.025), alkalinity, calcium, and reef lighting',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-rabbit',
    category: 'Rabbits',
    speciesName: 'Rabbit',
    defaultBreeds: ['Holland Lop', 'Mini Rex', 'Netherland Dwarf', 'Lionhead', 'Flemish Giant', 'Mixed / Rescue'],
    careHints: {
      supportsMicrochip: true,
      supportsSterilization: true,
      weightUnit: 'kg',
      activityLabel: 'Binky & Free-Roam Level',
      habitatHint: 'Unlimited Timothy hay, litter box monitoring, bunny-proofed space',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-hamster',
    category: 'Hamsters',
    speciesName: 'Hamster',
    defaultBreeds: ['Syrian (Golden)', 'Dwarf Campbell', 'Roborovski', 'Winter White', 'Chinese Hamster'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: false,
      weightUnit: 'g',
      activityLabel: 'Nocturnal Wheel Activity',
      habitatHint: 'Deep paper bedding (15cm+), solid 28cm wheel, sand bath',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-guinea-pig',
    category: 'Other Small Mammals',
    speciesName: 'Guinea Pig',
    defaultBreeds: ['American', 'Abyssinian', 'Peruvian', 'Skinny Pig', 'Teddy'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: true,
      weightUnit: 'g',
      activityLabel: 'Floor Time & Social Activity',
      habitatHint: 'Daily Vitamin C intake, hay-rich diet, paired companionship',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-small-mammal',
    category: 'Other Small Mammals',
    speciesName: 'Ferret / Chinchilla / Small Mammal',
    defaultBreeds: ['Domestic Ferret', 'Chinchilla', 'Fancy Rat', 'Mongolian Gerbil', 'African Pygmy Hedgehog'],
    careHints: {
      supportsMicrochip: true,
      supportsSterilization: true,
      weightUnit: 'g',
      activityLabel: 'Play & Enrichment Level',
      habitatHint: 'Species-specific temperature control and multi-level enclosure safety',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-lizard',
    category: 'Reptiles',
    speciesName: 'Lizard / Gecko',
    defaultBreeds: ['Bearded Dragon', 'Leopard Gecko', 'Crested Gecko', 'Blue-Tongue Skink', 'Veiled Chameleon'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: false,
      weightUnit: 'g',
      activityLabel: 'Basking & Hunting Activity',
      habitatHint: 'Warm/cool thermal gradient, UVB bulb schedule, calcium dusting',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-snake',
    category: 'Reptiles',
    speciesName: 'Snake',
    defaultBreeds: ['Ball Python', 'Corn Snake', 'Kingsnake', 'Hognose Snake'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: false,
      weightUnit: 'g',
      activityLabel: 'Shedding & Feeding Cycle',
      habitatHint: 'Secure escape-proof enclosure, humidity hide, frozen-thawed schedule',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-turtle',
    category: 'Reptiles',
    speciesName: 'Turtle / Tortoise',
    defaultBreeds: ['Red-Eared Slider', 'Russian Tortoise', 'Hermanns Tortoise', 'Box Turtle'],
    careHints: {
      supportsMicrochip: true,
      supportsSterilization: false,
      weightUnit: 'g',
      activityLabel: 'Basking & Foraging Activity',
      habitatHint: 'UVB exposure, aquatic filtration or dry tortoise substrate',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-other-companion',
    category: 'Other Companion Animals',
    speciesName: 'Other Companion',
    defaultBreeds: ['Backyard Chicken', 'Miniature Pig', 'Hermit Crab', 'Tree Frog', 'Custom Companion'],
    careHints: {
      supportsMicrochip: false,
      supportsSterilization: false,
      weightUnit: 'kg',
      activityLabel: 'Daily Activity Level',
      habitatHint: 'Custom enclosure, social, and nutritional requirements',
    },
    isCustom: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const RAW_DEFAULT_CARE_TEMPLATES: Array<{
  speciesCategory: string;
  speciesName: string;
  taskType: string;
  title: string;
  description: string;
  defaultPriority: CarePriority;
  suggestedFrequency: 'daily' | 'weekly' | 'monthly' | null;
}> = [
  {
    speciesCategory: 'Dogs',
    speciesName: 'Dog',
    taskType: 'Feeding',
    title: 'Scheduled Meal & Portion Check',
    description: 'Serve measured meal portions aligned with your veterinarian’s dietary guidance.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Dogs',
    speciesName: 'Dog',
    taskType: 'Exercise and Activity',
    title: 'Daily Walk & Outdoor Exercise',
    description: 'Leash walk or supervised activity matched to age, breed energy, and weather.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Dogs',
    speciesName: 'Dog',
    taskType: 'Grooming',
    title: 'Coat Brushing & Ear/Paw Check',
    description: 'Brush coat, inspect ears, and check paw pads for debris or irritation.',
    defaultPriority: 'Low',
    suggestedFrequency: 'weekly',
  },
  {
    speciesCategory: 'Dogs',
    speciesName: 'Dog',
    taskType: 'Exercise and Activity',
    title: 'Interactive Play Session',
    description: 'Structured fetch, tug, or scent play adjusted to stamina and joint health.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Dogs',
    speciesName: 'Dog',
    taskType: 'Training and Enrichment',
    title: 'Training & Puzzle Enrichment',
    description: 'Short positive-reinforcement cues or puzzle feeder mental enrichment.',
    defaultPriority: 'Low',
    suggestedFrequency: 'weekly',
  },
  {
    speciesCategory: 'Cats',
    speciesName: 'Cat',
    taskType: 'Feeding',
    title: 'Portioned Meal Routine',
    description: 'Serve wet or dry food portions per your veterinarian’s nutrition plan.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Cats',
    speciesName: 'Cat',
    taskType: 'Fresh Water',
    title: 'Refresh Water Bowl or Fountain',
    description: 'Rinse water bowl or fountain filter tray and replenish with fresh water.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Cats',
    speciesName: 'Cat',
    taskType: 'Habitat Cleaning',
    title: 'Litter Box Scoop & Output Check',
    description: 'Scoop litter box cleanly and note any sudden changes in litter habits.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Cats',
    speciesName: 'Cat',
    taskType: 'Grooming',
    title: 'Coat Brushing & Nail Check',
    description: 'Gentle brushing to minimize hairballs and visual check of claw tips.',
    defaultPriority: 'Low',
    suggestedFrequency: 'weekly',
  },
  {
    speciesCategory: 'Cats',
    speciesName: 'Cat',
    taskType: 'Exercise and Activity',
    title: 'Interactive Wand Playtime',
    description: '10–15 minute chase-and-pounce play session to support healthy weight and sleep.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Birds',
    speciesName: 'Bird',
    taskType: 'Feeding',
    title: 'Fresh Pellets & Safe Produce Check',
    description: 'Offer species-appropriate diet and remove uneaten perishable greens promptly.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Birds',
    speciesName: 'Bird',
    taskType: 'Fresh Water',
    title: 'Water Dish Scrub & Refill',
    description: 'Wash water cup thoroughly and refill with clean, room-temperature water.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Birds',
    speciesName: 'Bird',
    taskType: 'Habitat Cleaning',
    title: 'Cage Liner & Perch Cleaning',
    description: 'Replace cage tray liner and wipe down perches and feeding stations.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Birds',
    speciesName: 'Bird',
    taskType: 'Training and Enrichment',
    title: 'Foraging Toy & Out-of-Cage Time',
    description: 'Rotate foraging enrichment toys and provide supervised out-of-cage flight/perch time.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Fish & Aquatic',
    speciesName: 'Aquatic Animal',
    taskType: 'Feeding',
    title: 'Portioned Aquatic Feeding',
    description: 'Offer small portion consumed quickly without leaving excess food to foul water.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Fish & Aquatic',
    speciesName: 'Aquatic Animal',
    taskType: 'Aquarium Maintenance',
    title: 'Partial Water Change & Siphon',
    description: 'Replace conditioned water percentage appropriate for tank bioload and species.',
    defaultPriority: 'High',
    suggestedFrequency: 'weekly',
  },
  {
    speciesCategory: 'Fish & Aquatic',
    speciesName: 'Aquatic Animal',
    taskType: 'Aquarium Maintenance',
    title: 'Water Quality Parameter Test',
    description: 'Test ammonia, nitrite, nitrate, pH, and salinity/hardness if applicable.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'weekly',
  },
  {
    speciesCategory: 'Fish & Aquatic',
    speciesName: 'Aquatic Animal',
    taskType: 'Aquarium Maintenance',
    title: 'Filter, Heater & Lighting Check',
    description: 'Verify stable thermometer reading, steady filter flow, and clean intake strainer.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Rabbits',
    speciesName: 'Rabbit',
    taskType: 'Feeding',
    title: 'Fresh Hay & Leafy Greens Refresh',
    description: 'Replenish fresh hay rack and provide portioned species-appropriate greens.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Rabbits',
    speciesName: 'Rabbit',
    taskType: 'Habitat Cleaning',
    title: 'Litter Tray & Enclosure Spot-Clean',
    description: 'Clear soiled litter/bedding and ensure dry, comfortable footing.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Rabbits',
    speciesName: 'Rabbit',
    taskType: 'Grooming',
    title: 'Gentle Brushing & Dental/Nail Check',
    description: 'Brush loose fur (especially during molts) and check nail length.',
    defaultPriority: 'Low',
    suggestedFrequency: 'weekly',
  },
  {
    speciesCategory: 'Rabbits',
    speciesName: 'Rabbit',
    taskType: 'Training and Enrichment',
    title: 'Supervised Free-Roam & Chew Toys',
    description: 'Safe bunny-proofed exercise time with untreated wood chews or hay tunnels.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Hamsters',
    speciesName: 'Hamster',
    taskType: 'Feeding',
    title: 'Seed Mix & Fresh Water Check',
    description: 'Replenish measured forage mix, remove spoiled fresh bits, and test bottle sipper.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Hamsters',
    speciesName: 'Hamster',
    taskType: 'Habitat Cleaning',
    title: 'Spot-Clean Wheel & Sand Bath',
    description: 'Sift sand bath, wipe exercise wheel, and spot-clean soiled bedding corners.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'weekly',
  },
  {
    speciesCategory: 'Other Small Mammals',
    speciesName: 'Small Mammal',
    taskType: 'Feeding',
    title: 'Species-Specific Nutrition & Water Check',
    description: 'Provide species-appropriate hay, pellets, or Vitamin C greens and fresh water.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Other Small Mammals',
    speciesName: 'Small Mammal',
    taskType: 'Habitat Cleaning',
    title: 'Enclosure Spot-Clean & Fleece/Bedding Check',
    description: 'Remove soiled bedding, inspect ramps/hammocks, and maintain dry habitat.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Other Small Mammals',
    speciesName: 'Small Mammal',
    taskType: 'Training and Enrichment',
    title: 'Floor Time & Social Enrichment',
    description: 'Supervised playpen exploration and species-safe foraging enrichment.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Reptiles',
    speciesName: 'Reptile',
    taskType: 'Feeding',
    title: 'Scheduled Feeding & Supplement Check',
    description: 'Serve species-appropriate meal/prey with veterinarian-guided calcium/vitamin schedule.',
    defaultPriority: 'High',
    suggestedFrequency: 'weekly',
  },
  {
    speciesCategory: 'Reptiles',
    speciesName: 'Reptile',
    taskType: 'General Care',
    title: 'Temperature Gradient & Humidity Check',
    description: 'Verify warm basking zone, cool side temperatures, and enclosure humidity gauge.',
    defaultPriority: 'High',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Reptiles',
    speciesName: 'Reptile',
    taskType: 'General Care',
    title: 'Habitat, UVB & Hydration Check',
    description: 'Check water dish/misting level, UVB light timer, and shedding progress.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'daily',
  },
  {
    speciesCategory: 'Reptiles',
    speciesName: 'Reptile',
    taskType: 'Habitat Cleaning',
    title: 'Terrarium Spot-Clean & Dish Sanitize',
    description: 'Remove waste, clean water dish, and inspect substrate hygiene.',
    defaultPriority: 'Medium',
    suggestedFrequency: 'weekly',
  },
];

export const DEFAULT_CARE_TEMPLATES: CareTemplateItem[] = RAW_DEFAULT_CARE_TEMPLATES.map((t, i) => ({
  id: `builtin-template-${i + 1}`,
  speciesCategory: t.speciesCategory,
  speciesName: t.speciesName,
  taskType: t.taskType,
  title: t.title,
  description: t.description,
  defaultPriority: t.defaultPriority,
  suggestedFrequency: t.suggestedFrequency,
  isCustom: false,
  ownerFirebaseUid: null,
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
}));

export function validateTimezone(tz?: string | null): string {
  if (!tz || typeof tz !== 'string' || !tz.trim()) return 'UTC';
  const candidate = tz.trim();
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return 'UTC';
  }
}

export function getTodayAndNowInTimezone(tz: string): {
  todayDate: string;
  nowTime: string;
} {
  const safeTz = validateTimezone(tz);
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const todayDate = `${get('year')}-${get('month')}-${get('day')}`;
  const nowTime = `${get('hour')}:${get('minute')}:${get('second')}`;
  return { todayDate, nowTime };
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map(Number);
  return { year: y || 2026, month: m || 1, day: d || 1 };
}

export function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatUtcDate(dt);
}

export function diffDays(startDateStr: string, endDateStr: string): number {
  const a = parseDateParts(startDateStr);
  const b = parseDateParts(endDateStr);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / 86_400_000);
}

export function getWeekdayOfDateStr(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function daysInUtcMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function normalizeTimeString(timeStr?: string | null): string | null {
  if (!timeStr || !timeStr.trim()) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  const ss = Number(match[3] ?? '0');
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function zonedDateTimeToUtc(
  dateStr: string,
  timeStr: string | null | undefined,
  tz: string,
): Date {
  const safeTz = validateTimezone(tz);
  const { year, month, day } = parseDateParts(dateStr);
  const normalized = normalizeTimeString(timeStr) ?? '09:00:00';
  const [hh, mm, ss] = normalized.split(':').map(Number);

  const utcGuess = new Date(Date.UTC(year, month - 1, day, hh, mm, ss));
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(utcGuess);

  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
  const tzAsUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  const offsetMs = tzAsUtc - utcGuess.getTime();
  return new Date(utcGuess.getTime() - offsetMs);
}

export function doesScheduleMatchDate(
  schedule: {
    startDate: string;
    endDate: string | null;
    repeatFrequency: RepeatFrequency;
    repeatRule: CareRepeatRule;
  },
  candidateDate: string,
): boolean {
  if (candidateDate < schedule.startDate) return false;
  if (schedule.endDate && candidateDate > schedule.endDate) return false;

  const daysSinceStart = diffDays(schedule.startDate, candidateDate);
  if (daysSinceStart < 0) return false;

  switch (schedule.repeatFrequency) {
    case 'daily':
      return true;
    case 'custom_interval': {
      const interval = Math.max(1, Number(schedule.repeatRule?.intervalDays ?? 1));
      return daysSinceStart % interval === 0;
    }
    case 'weekly': {
      const ruleDays = schedule.repeatRule?.weekdays;
      if (Array.isArray(ruleDays) && ruleDays.length > 0) {
        return ruleDays.includes(getWeekdayOfDateStr(candidateDate));
      }
      return daysSinceStart % 7 === 0;
    }
    case 'weekdays': {
      const ruleDays = schedule.repeatRule?.weekdays;
      const targetDays =
        Array.isArray(ruleDays) && ruleDays.length > 0 ? ruleDays : [1, 2, 3, 4, 5];
      return targetDays.includes(getWeekdayOfDateStr(candidateDate));
    }
    case 'monthly': {
      const startParts = parseDateParts(schedule.startDate);
      const targetDay = Number(schedule.repeatRule?.dayOfMonth ?? startParts.day);
      const candParts = parseDateParts(candidateDate);
      const effectiveDay = Math.min(targetDay, daysInUtcMonth(candParts.year, candParts.month));
      return candParts.day === effectiveDay;
    }
    default:
      return false;
  }
}

export function computeTaskOverdue(
  task: { status: string; scheduledDate: string; scheduledTime: string | null; timezone: string },
  referenceTz?: string,
): boolean {
  if (task.status === 'completed') return false;
  const tz = validateTimezone(referenceTz || task.timezone);
  const { todayDate, nowTime } = getTodayAndNowInTimezone(tz);
  if (task.scheduledDate < todayDate) return true;
  if (task.scheduledDate > todayDate) return false;
  if (task.scheduledTime) {
    return task.scheduledTime < nowTime;
  }
  return false;
}
