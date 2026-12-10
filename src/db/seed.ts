import { db } from './index.ts';
import { species } from './schema.ts';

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

let speciesSeeded = false;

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
