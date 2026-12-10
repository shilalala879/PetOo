import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  petDocuments,
  petPhotos,
  pets,
  petSpecies,
  species,
  type UserRecord,
} from './schema.ts';
import { createSignedMediaUrl, deletePetMediaObject } from '../lib/storage.ts';

export interface CareHints {
  supportsMicrochip: boolean;
  supportsSterilization: boolean;
  weightUnit: string;
  activityLabel: string;
  habitatHint?: string;
}

const DEFAULT_PET_SPECIES_SEED: Array<{
  category: string;
  speciesName: string;
  defaultBreeds: string[];
  careHints: CareHints;
}> = [
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
];

let petSpeciesSeeded = false;

export async function ensureDefaultPetSpecies(): Promise<void> {
  if (petSpeciesSeeded) return;
  try {
    const existing = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(petSpecies)
      .where(eq(petSpecies.isCustom, false));

    if ((existing[0]?.count ?? 0) === 0) {
      await db.insert(petSpecies).values(
        DEFAULT_PET_SPECIES_SEED.map((item) => ({
          category: item.category,
          speciesName: item.speciesName,
          defaultBreeds: item.defaultBreeds,
          careHints: item.careHints,
          isCustom: false,
          isActive: true,
        })),
      );
    }
    petSpeciesSeeded = true;
  } catch (error) {
    console.error('Failed to seed pet_species catalog:', error);
    throw new Error('Unable to load pet species catalog.', { cause: error });
  }
}

export async function listPetSpeciesCatalog(firebaseUid?: string) {
  try {
    await ensureDefaultPetSpecies();
    const rows = await db
      .select()
      .from(petSpecies)
      .where(
        firebaseUid
          ? or(
              eq(petSpecies.isCustom, false),
              eq(petSpecies.createdByFirebaseUid, firebaseUid),
            )
          : eq(petSpecies.isCustom, false),
      )
      .orderBy(petSpecies.isCustom, petSpecies.category, petSpecies.speciesName);

    return rows.filter((r) => r.isActive);
  } catch (error) {
    console.error('Database query failed in listPetSpeciesCatalog:', error);
    throw new Error('Unable to load animal categories and species.', { cause: error });
  }
}

export async function createCustomPetSpecies(
  firebaseUid: string,
  input: { category: string; speciesName: string; defaultBreeds?: string[] },
) {
  try {
    await ensureDefaultPetSpecies();
    const cleanCategory = input.category.trim();
    const cleanSpecies = input.speciesName.trim();

    const existing = await db
      .select()
      .from(petSpecies)
      .where(
        and(
          ilike(petSpecies.category, cleanCategory),
          ilike(petSpecies.speciesName, cleanSpecies),
          or(
            eq(petSpecies.isCustom, false),
            eq(petSpecies.createdByFirebaseUid, firebaseUid),
          ),
        ),
      )
      .limit(1);

    if (existing[0]) {
      return existing[0];
    }

    const rows = await db
      .insert(petSpecies)
      .values({
        category: cleanCategory,
        speciesName: cleanSpecies,
        defaultBreeds: input.defaultBreeds?.filter(Boolean) ?? [],
        careHints: {
          supportsMicrochip: true,
          supportsSterilization: true,
          weightUnit: 'kg',
          activityLabel: 'Activity Level',
          habitatHint: 'Custom species care profile',
        },
        isCustom: true,
        createdByFirebaseUid: firebaseUid,
        isActive: true,
      })
      .returning();

    return rows[0];
  } catch (error) {
    console.error('Database insert failed in createCustomPetSpecies:', error);
    throw new Error('Unable to save custom species.', { cause: error });
  }
}

export interface PetInput {
  name: string;
  category: string;
  species: string;
  breed?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  approximateAge?: string | null;
  color?: string | null;
  weight?: string | null;
  microchipId?: string | null;
  acquisitionType?: string | null;
  acquisitionDate?: string | null;
  previousOwnerInfo?: string | null;
  foodPreferences?: string | null;
  dietaryRestrictions?: string | null;
  allergies?: string | null;
  specialCareRequirements?: string | null;
  activityLevel?: string | null;
  description?: string | null;
  sterilizationStatus?: string | null;
  emergencyContact?: string | null;
  petStatus?: string;
}

function mapCategoryToLegacySpeciesSlug(category: string): string {
  switch (category) {
    case 'Dogs':
      return 'dogs';
    case 'Cats':
      return 'cats';
    case 'Birds':
      return 'birds';
    case 'Fish & Aquatic':
      return 'fish-aquatic';
    case 'Rabbits':
      return 'rabbits';
    case 'Hamsters':
    case 'Other Small Mammals':
      return 'small-mammals';
    case 'Reptiles':
      return 'reptiles';
    default:
      return 'other-companions';
  }
}

function cleanOptional(val: string | null | undefined): string | null {
  if (val === undefined || val === null) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function listOwnerPets(
  firebaseUid: string,
  filters?: { search?: string; category?: string; status?: string },
) {
  try {
    const allOwnerPets = await db
      .select()
      .from(pets)
      .where(eq(pets.ownerFirebaseUid, firebaseUid))
      .orderBy(desc(pets.createdAt));

    const allPhotos = await db
      .select()
      .from(petPhotos)
      .where(eq(petPhotos.ownerFirebaseUid, firebaseUid))
      .orderBy(desc(petPhotos.isPrimary), desc(petPhotos.createdAt));

    const primaryPhotoByPet = new Map<string, (typeof allPhotos)[number]>();
    for (const photo of allPhotos) {
      if (!primaryPhotoByPet.has(photo.petId)) {
        primaryPhotoByPet.set(photo.petId, photo);
      }
    }

    const hydrated = await Promise.all(
      allOwnerPets.map(async (pet) => {
        const primaryPhoto = primaryPhotoByPet.get(pet.id);
        const primaryPhotoUrl = primaryPhoto
          ? await createSignedMediaUrl(primaryPhoto.storagePath)
          : null;
        return {
          ...pet,
          primaryPhotoUrl,
        };
      }),
    );

    const categoryCounts: Record<string, number> = {};
    for (const pet of hydrated) {
      categoryCounts[pet.category] = (categoryCounts[pet.category] ?? 0) + 1;
    }

    const search = filters?.search?.trim().toLowerCase() ?? '';
    const category = filters?.category?.trim() ?? '';
    const status = filters?.status?.trim() ?? '';

    const filtered = hydrated.filter((pet) => {
      if (category && category !== 'All' && pet.category !== category) {
        return false;
      }
      if (status && status !== 'All' && pet.petStatus !== status) {
        return false;
      }
      if (search) {
        const haystack = [pet.name, pet.category, pet.species, pet.breed ?? '', pet.color ?? '']
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) {
          return false;
        }
      }
      return true;
    });

    return {
      pets: filtered,
      summary: {
        totalPets: hydrated.length,
        categoryCounts,
        recentPets: hydrated.slice(0, 4),
      },
    };
  } catch (error) {
    console.error('Database query failed in listOwnerPets:', error);
    throw new Error('Unable to load your pets.', { cause: error });
  }
}

export async function getOwnerPetById(firebaseUid: string, petId: string) {
  try {
    const rows = await db
      .select()
      .from(pets)
      .where(and(eq(pets.id, petId), eq(pets.ownerFirebaseUid, firebaseUid)))
      .limit(1);

    const pet = rows[0];
    if (!pet) return null;

    const [photoRows, docRows] = await Promise.all([
      db
        .select()
        .from(petPhotos)
        .where(and(eq(petPhotos.petId, pet.id), eq(petPhotos.ownerFirebaseUid, firebaseUid)))
        .orderBy(desc(petPhotos.isPrimary), desc(petPhotos.createdAt)),
      db
        .select()
        .from(petDocuments)
        .where(and(eq(petDocuments.petId, pet.id), eq(petDocuments.ownerFirebaseUid, firebaseUid)))
        .orderBy(desc(petDocuments.createdAt)),
    ]);

    const photos = await Promise.all(
      photoRows.map(async (p) => ({
        ...p,
        signedUrl: await createSignedMediaUrl(p.storagePath),
      })),
    );

    const documents = await Promise.all(
      docRows.map(async (d) => ({
        ...d,
        signedUrl: await createSignedMediaUrl(d.storagePath),
      })),
    );

    const primaryPhotoUrl = photos[0]?.signedUrl ?? null;

    return {
      pet: {
        ...pet,
        primaryPhotoUrl,
      },
      photos,
      documents,
    };
  } catch (error) {
    console.error('Database query failed in getOwnerPetById:', error);
    throw new Error('Unable to load pet profile.', { cause: error });
  }
}

export async function createOwnerPet(user: UserRecord, input: PetInput) {
  try {
    const legacySlug = mapCategoryToLegacySpeciesSlug(input.category);
    const legacyRows = await db
      .select({ id: species.id })
      .from(species)
      .where(eq(species.slug, legacySlug))
      .limit(1);

    const inserted = await db
      .insert(pets)
      .values({
        ownerId: user.id,
        ownerFirebaseUid: user.firebaseUid,
        speciesId: legacyRows[0]?.id ?? null,
        name: input.name.trim(),
        category: input.category.trim(),
        species: input.species.trim(),
        breed: cleanOptional(input.breed),
        gender: cleanOptional(input.gender),
        sex: cleanOptional(input.gender),
        dateOfBirth: cleanOptional(input.dateOfBirth),
        birthDate: cleanOptional(input.dateOfBirth),
        approximateAge: cleanOptional(input.approximateAge),
        color: cleanOptional(input.color),
        weight: cleanOptional(input.weight),
        microchipId: cleanOptional(input.microchipId),
        acquisitionType: cleanOptional(input.acquisitionType),
        acquisitionDate: cleanOptional(input.acquisitionDate),
        previousOwnerInfo: cleanOptional(input.previousOwnerInfo),
        foodPreferences: cleanOptional(input.foodPreferences),
        dietaryRestrictions: cleanOptional(input.dietaryRestrictions),
        allergies: cleanOptional(input.allergies),
        specialCareRequirements: cleanOptional(input.specialCareRequirements),
        activityLevel: cleanOptional(input.activityLevel),
        description: cleanOptional(input.description),
        sterilizationStatus: cleanOptional(input.sterilizationStatus),
        emergencyContact: cleanOptional(input.emergencyContact),
        petStatus: cleanOptional(input.petStatus) ?? 'Active',
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database insert failed in createOwnerPet:', error);
    throw new Error('Unable to save new pet profile.', { cause: error });
  }
}

export async function updateOwnerPet(
  firebaseUid: string,
  petId: string,
  input: Partial<PetInput>,
) {
  try {
    const existingRows = await db
      .select()
      .from(pets)
      .where(and(eq(pets.id, petId), eq(pets.ownerFirebaseUid, firebaseUid)))
      .limit(1);

    if (!existingRows[0]) return null;

    let legacySpeciesId = existingRows[0].speciesId;
    if (input.category) {
      const legacySlug = mapCategoryToLegacySpeciesSlug(input.category);
      const legacyRows = await db
        .select({ id: species.id })
        .from(species)
        .where(eq(species.slug, legacySlug))
        .limit(1);
      legacySpeciesId = legacyRows[0]?.id ?? legacySpeciesId;
    }

    const updated = await db
      .update(pets)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.category !== undefined ? { category: input.category.trim(), speciesId: legacySpeciesId } : {}),
        ...(input.species !== undefined ? { species: input.species.trim() } : {}),
        ...(input.breed !== undefined ? { breed: cleanOptional(input.breed) } : {}),
        ...(input.gender !== undefined ? { gender: cleanOptional(input.gender), sex: cleanOptional(input.gender) } : {}),
        ...(input.dateOfBirth !== undefined
          ? { dateOfBirth: cleanOptional(input.dateOfBirth), birthDate: cleanOptional(input.dateOfBirth) }
          : {}),
        ...(input.approximateAge !== undefined ? { approximateAge: cleanOptional(input.approximateAge) } : {}),
        ...(input.color !== undefined ? { color: cleanOptional(input.color) } : {}),
        ...(input.weight !== undefined ? { weight: cleanOptional(input.weight) } : {}),
        ...(input.microchipId !== undefined ? { microchipId: cleanOptional(input.microchipId) } : {}),
        ...(input.acquisitionType !== undefined ? { acquisitionType: cleanOptional(input.acquisitionType) } : {}),
        ...(input.acquisitionDate !== undefined ? { acquisitionDate: cleanOptional(input.acquisitionDate) } : {}),
        ...(input.previousOwnerInfo !== undefined ? { previousOwnerInfo: cleanOptional(input.previousOwnerInfo) } : {}),
        ...(input.foodPreferences !== undefined ? { foodPreferences: cleanOptional(input.foodPreferences) } : {}),
        ...(input.dietaryRestrictions !== undefined ? { dietaryRestrictions: cleanOptional(input.dietaryRestrictions) } : {}),
        ...(input.allergies !== undefined ? { allergies: cleanOptional(input.allergies) } : {}),
        ...(input.specialCareRequirements !== undefined
          ? { specialCareRequirements: cleanOptional(input.specialCareRequirements) }
          : {}),
        ...(input.activityLevel !== undefined ? { activityLevel: cleanOptional(input.activityLevel) } : {}),
        ...(input.description !== undefined ? { description: cleanOptional(input.description) } : {}),
        ...(input.sterilizationStatus !== undefined
          ? { sterilizationStatus: cleanOptional(input.sterilizationStatus) }
          : {}),
        ...(input.emergencyContact !== undefined ? { emergencyContact: cleanOptional(input.emergencyContact) } : {}),
        ...(input.petStatus !== undefined ? { petStatus: cleanOptional(input.petStatus) ?? 'Active' } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(pets.id, petId), eq(pets.ownerFirebaseUid, firebaseUid)))
      .returning();

    return updated[0] ?? null;
  } catch (error) {
    console.error('Database update failed in updateOwnerPet:', error);
    throw new Error('Unable to update pet profile.', { cause: error });
  }
}

export async function deleteOwnerPet(firebaseUid: string, petId: string): Promise<boolean> {
  try {
    const existing = await db
      .select({ id: pets.id })
      .from(pets)
      .where(and(eq(pets.id, petId), eq(pets.ownerFirebaseUid, firebaseUid)))
      .limit(1);

    if (!existing[0]) return false;

    const [photosToDelete, docsToDelete] = await Promise.all([
      db
        .select({ storagePath: petPhotos.storagePath })
        .from(petPhotos)
        .where(and(eq(petPhotos.petId, petId), eq(petPhotos.ownerFirebaseUid, firebaseUid))),
      db
        .select({ storagePath: petDocuments.storagePath })
        .from(petDocuments)
        .where(and(eq(petDocuments.petId, petId), eq(petDocuments.ownerFirebaseUid, firebaseUid))),
    ]);

    await Promise.all([
      ...photosToDelete.map((p) => deletePetMediaObject(p.storagePath)),
      ...docsToDelete.map((d) => deletePetMediaObject(d.storagePath)),
    ]);

    await db
      .delete(pets)
      .where(and(eq(pets.id, petId), eq(pets.ownerFirebaseUid, firebaseUid)));

    return true;
  } catch (error) {
    console.error('Database delete failed in deleteOwnerPet:', error);
    throw new Error('Unable to delete pet profile.', { cause: error });
  }
}

export async function recordPetPhoto(params: {
  firebaseUid: string;
  petId: string;
  storagePath: string;
  mimeType: string;
  byteSize: number;
  replacePrimary?: boolean;
}) {
  try {
    if (params.replacePrimary) {
      const existingPrimary = await db
        .select()
        .from(petPhotos)
        .where(
          and(
            eq(petPhotos.petId, params.petId),
            eq(petPhotos.ownerFirebaseUid, params.firebaseUid),
            eq(petPhotos.isPrimary, true),
          ),
        );

      for (const old of existingPrimary) {
        await deletePetMediaObject(old.storagePath);
        await db.delete(petPhotos).where(eq(petPhotos.id, old.id));
      }
    } else {
      await db
        .update(petPhotos)
        .set({ isPrimary: false })
        .where(
          and(
            eq(petPhotos.petId, params.petId),
            eq(petPhotos.ownerFirebaseUid, params.firebaseUid),
          ),
        );
    }

    const inserted = await db
      .insert(petPhotos)
      .values({
        petId: params.petId,
        ownerFirebaseUid: params.firebaseUid,
        storagePath: params.storagePath,
        mimeType: params.mimeType,
        byteSize: params.byteSize,
        isPrimary: true,
      })
      .returning();

    const signedUrl = await createSignedMediaUrl(inserted[0].storagePath);
    await db
      .update(pets)
      .set({ updatedAt: new Date() })
      .where(and(eq(pets.id, params.petId), eq(pets.ownerFirebaseUid, params.firebaseUid)));

    return {
      ...inserted[0],
      signedUrl,
    };
  } catch (error) {
    console.error('Database insert failed in recordPetPhoto:', error);
    throw new Error('Unable to save uploaded photo metadata.', { cause: error });
  }
}

export async function setPrimaryPetPhoto(
  firebaseUid: string,
  petId: string,
  photoId: string,
): Promise<boolean> {
  try {
    const target = await db
      .select()
      .from(petPhotos)
      .where(
        and(
          eq(petPhotos.id, photoId),
          eq(petPhotos.petId, petId),
          eq(petPhotos.ownerFirebaseUid, firebaseUid),
        ),
      )
      .limit(1);

    if (!target[0]) return false;

    await db
      .update(petPhotos)
      .set({ isPrimary: false })
      .where(and(eq(petPhotos.petId, petId), eq(petPhotos.ownerFirebaseUid, firebaseUid)));

    await db
      .update(petPhotos)
      .set({ isPrimary: true })
      .where(and(eq(petPhotos.id, photoId), eq(petPhotos.ownerFirebaseUid, firebaseUid)));

    return true;
  } catch (error) {
    console.error('Database update failed in setPrimaryPetPhoto:', error);
    throw new Error('Unable to set primary pet photo.', { cause: error });
  }
}

export async function removePetPhoto(
  firebaseUid: string,
  petId: string,
  photoId: string,
): Promise<boolean> {
  try {
    const target = await db
      .select()
      .from(petPhotos)
      .where(
        and(
          eq(petPhotos.id, photoId),
          eq(petPhotos.petId, petId),
          eq(petPhotos.ownerFirebaseUid, firebaseUid),
        ),
      )
      .limit(1);

    if (!target[0]) return false;

    await deletePetMediaObject(target[0].storagePath);
    await db
      .delete(petPhotos)
      .where(and(eq(petPhotos.id, photoId), eq(petPhotos.ownerFirebaseUid, firebaseUid)));

    if (target[0].isPrimary) {
      const next = await db
        .select()
        .from(petPhotos)
        .where(and(eq(petPhotos.petId, petId), eq(petPhotos.ownerFirebaseUid, firebaseUid)))
        .orderBy(desc(petPhotos.createdAt))
        .limit(1);
      if (next[0]) {
        await db.update(petPhotos).set({ isPrimary: true }).where(eq(petPhotos.id, next[0].id));
      }
    }

    return true;
  } catch (error) {
    console.error('Database delete failed in removePetPhoto:', error);
    throw new Error('Unable to delete pet photo.', { cause: error });
  }
}

export async function recordPetDocument(params: {
  firebaseUid: string;
  petId: string;
  documentName: string;
  documentType: string;
  storagePath: string;
  mimeType: string;
  byteSize: number;
}) {
  try {
    const inserted = await db
      .insert(petDocuments)
      .values({
        petId: params.petId,
        ownerFirebaseUid: params.firebaseUid,
        documentName: params.documentName.trim(),
        documentType: params.documentType.trim(),
        storagePath: params.storagePath,
        mimeType: params.mimeType,
        byteSize: params.byteSize,
      })
      .returning();

    const signedUrl = await createSignedMediaUrl(inserted[0].storagePath);
    return {
      ...inserted[0],
      signedUrl,
    };
  } catch (error) {
    console.error('Database insert failed in recordPetDocument:', error);
    throw new Error('Unable to save pet document.', { cause: error });
  }
}

export async function removePetDocument(
  firebaseUid: string,
  petId: string,
  documentId: string,
): Promise<boolean> {
  try {
    const target = await db
      .select()
      .from(petDocuments)
      .where(
        and(
          eq(petDocuments.id, documentId),
          eq(petDocuments.petId, petId),
          eq(petDocuments.ownerFirebaseUid, firebaseUid),
        ),
      )
      .limit(1);

    if (!target[0]) return false;

    await deletePetMediaObject(target[0].storagePath);
    await db
      .delete(petDocuments)
      .where(and(eq(petDocuments.id, documentId), eq(petDocuments.ownerFirebaseUid, firebaseUid)));

    return true;
  } catch (error) {
    console.error('Database delete failed in removePetDocument:', error);
    throw new Error('Unable to delete pet document.', { cause: error });
  }
}
