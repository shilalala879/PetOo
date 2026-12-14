import { db } from './index.ts';
import { businessCategories, species } from './schema.ts';

export const DEFAULT_SPECIES_SEED = [
  {
    slug: 'dogs',
    name: 'Dogs',
    category: 'Canine',
    careDomain: 'Exercise, dental hygiene, preventative vaccinations, nutrition',
    description: 'Comprehensive wellness tracking, breed-tailored activity plans, and clinic vaccination sync for dogs.',
    metadataSchema: { supportsMicrochip: true, tracksWalks: true, dietUnit: 'grams' },
  },
  {
    slug: 'cats',
    name: 'Cats',
    category: 'Feline',
    careDomain: 'Indoor enrichment, hydration, renal & dental monitoring',
    description: 'Calm home care tracking, litter and hydration logs, and feline specialist checkup coordination.',
    metadataSchema: { supportsMicrochip: true, indoorOutdoor: true, dietUnit: 'grams' },
  },
  {
    slug: 'birds',
    name: 'Birds',
    category: 'Avian',
    careDomain: 'Feather health, cage microclimate, avian nutrition, flight enrichment',
    description: 'Specialized avian dietary schedules, ambient humidity tracking, and exotic-certified vet access.',
    metadataSchema: { tracksHumidity: true, wingClipRecord: true },
  },
  {
    slug: 'fish-aquatic',
    name: 'Fish & Aquatic',
    category: 'Aquatic',
    careDomain: 'Water pH, ammonia/nitrate cycles, filtration, tank temperature',
    description: 'Tank water chemistry logs, filter maintenance reminders, and aquatic habitat diagnostics.',
    metadataSchema: { tracksWaterParams: true, tankVolumeLiters: true },
  },
  {
    slug: 'rabbits',
    name: 'Rabbits',
    category: 'Lagomorph',
    careDomain: 'Hay-first gut motility, dental wear, grooming, social bonding',
    description: 'Daily fiber intake tracking, GI stasis warning cues, and rabbit-savvy veterinary records.',
    metadataSchema: { tracksHayIntake: true, dentalCheckIntervalDays: 90 },
  },
  {
    slug: 'small-mammals',
    name: 'Hamsters & Small Mammals',
    category: 'Small Mammal',
    careDomain: 'Bedding hygiene, wheel enrichment, weight curves, nocturnal habits',
    description: 'Gentle weight monitoring, habitat cleaning schedules, and tailored care for hamsters, guinea pigs, and ferrets.',
    metadataSchema: { tracksWeightGrams: true, habitatCleanDays: 7 },
  },
  {
    slug: 'reptiles',
    name: 'Reptiles',
    category: 'Herpetological',
    careDomain: 'UVB lighting cycles, basking thermal gradients, shedding & humidity',
    description: 'Enclosure thermal gradient logs, UVB bulb replacement alerts, and reptile specialist records.',
    metadataSchema: { tracksUVB: true, tracksThermalGradient: true },
  },
  {
    slug: 'other-companions',
    name: 'Other Companion Animals',
    category: 'Extensible',
    careDomain: 'Custom species profiles, habitat & nutrition rules',
    description: 'Flexible schema ready for amphibians, invertebrates, backyard poultry, and emerging companion species.',
    metadataSchema: { customCareAttributes: true },
  },
];

export const DEFAULT_BUSINESS_CATEGORIES_SEED = [
  {
    slug: 'pet-grooming',
    name: 'Pet grooming',
    description: 'Full-coat baths, breed styling, nail trims, deshedding, and gentle spa grooming.',
    imageKey: 'pet_grooming',
    displayOrder: 1,
  },
  {
    slug: 'pet-boarding',
    name: 'Pet boarding',
    description: 'Overnight luxury suites, climate-controlled stays, and attentive multi-species care.',
    imageKey: 'pet_boarding',
    displayOrder: 2,
  },
  {
    slug: 'pet-daycare',
    name: 'Pet daycare',
    description: 'Supervised daytime playrooms, enrichment lounges, and structured rest cycles.',
    imageKey: 'pet_daycare',
    displayOrder: 3,
  },
  {
    slug: 'pet-training',
    name: 'Pet training',
    description: 'Positive-reinforcement obedience, puppy socialization, and behavioral coaching.',
    imageKey: 'pet_training',
    displayOrder: 4,
  },
  {
    slug: 'pet-sitting',
    name: 'Pet sitting',
    description: 'In-home feeding, habitat maintenance, companion visits, and comforting care.',
    imageKey: 'pet_sitting',
    displayOrder: 5,
  },
  {
    slug: 'veterinary-services',
    name: 'Veterinary services',
    description: 'Preventative wellness checks, diagnostics, and clinical support services.',
    imageKey: 'veterinary_services',
    displayOrder: 6,
  },
  {
    slug: 'pet-transportation',
    name: 'Pet transportation',
    description: 'Safe climate-controlled pet taxi, vet transfers, and verified relocation rides.',
    imageKey: 'pet_transportation',
    displayOrder: 7,
  },
  {
    slug: 'pet-walking',
    name: 'Pet walking',
    description: 'Solo or small-group neighborhood walks, exercise outings, and fresh-air routines.',
    imageKey: 'pet_walking',
    displayOrder: 8,
  },
  {
    slug: 'pet-supplies',
    name: 'Pet supplies',
    description: 'Curated nutrition, enrichment toys, aquatic gear, and species-safe essentials.',
    imageKey: 'pet_supplies',
    displayOrder: 9,
  },
  {
    slug: 'other-pet-care-services',
    name: 'Other pet-care services',
    description: 'Aquarium maintenance, exotic habitat setup, photography, and specialty care.',
    imageKey: 'other_pet_care',
    displayOrder: 10,
  },
];

let speciesSeeded = false;
let categoriesSeeded = false;

export async function ensureDefaultSpecies(): Promise<void> {
  if (speciesSeeded) return;
  try {
    await db
      .insert(species)
      .values(
        DEFAULT_SPECIES_SEED.map((item) => ({
          slug: item.slug,
          name: item.name,
          category: item.category,
          careDomain: item.careDomain,
          description: item.description,
          isActive: true,
          metadataSchema: item.metadataSchema,
        })),
      )
      .onConflictDoNothing({ target: species.slug });
    speciesSeeded = true;
  } catch (error) {
    console.error('Failed to seed default species:', error);
    throw new Error('Unable to initialize supported animal species.', { cause: error });
  }
}

export async function ensureDefaultBusinessCategories(): Promise<void> {
  if (categoriesSeeded) return;
  try {
    await db
      .insert(businessCategories)
      .values(
        DEFAULT_BUSINESS_CATEGORIES_SEED.map((item) => ({
          slug: item.slug,
          name: item.name,
          description: item.description,
          imageKey: item.imageKey,
          displayOrder: item.displayOrder,
          isActive: true,
        })),
      )
      .onConflictDoNothing({ target: businessCategories.slug });
    categoriesSeeded = true;
  } catch (error) {
    console.error('Failed to seed default business categories:', error);
    throw new Error('Unable to initialize marketplace service categories.', { cause: error });
  }
}
