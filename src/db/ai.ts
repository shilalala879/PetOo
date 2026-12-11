import { and, asc, desc, eq } from 'drizzle-orm';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { db } from './index.ts';
import {
  aiConversations,
  aiMessages,
  aiPetContextLogs,
  aiUsageLogs,
  careReminders,
  careSchedules,
  careTaskCompletions,
  careTasks,
  petDocuments,
  petHealthRecords,
  pets,
  vaccinations,
  type AiMessageContextSummary,
} from './schema.ts';
import { computeTaskOverdue, getTodayAndNowInTimezone, validateTimezone } from './care.ts';
import { getUserByFirebaseUid, syncAuthenticatedUser } from './users.ts';
import {
  GeminiConfigError,
  GeminiTimeoutError,
  GeminiUpstreamError,
  PETOO_GEMINI_MODEL,
  generateGeminiPetResponse,
} from '../lib/gemini.ts';

export class AiAuthorizationError extends Error {
  readonly statusCode = 403;
  constructor(message = 'You do not have permission to access this resource.') {
    super(message);
    this.name = 'AiAuthorizationError';
  }
}

export class AiNotFoundError extends Error {
  readonly statusCode = 404;
  constructor(message = 'Requested conversation or pet was not found.') {
    super(message);
    this.name = 'AiNotFoundError';
  }
}

export class AiValidationError extends Error {
  readonly statusCode = 400;
  constructor(message = 'Invalid request parameters.') {
    super(message);
    this.name = 'AiValidationError';
  }
}

const HISTORY_CONTEXT_LIMIT = 16;

function sanitizeContextText(value: string | null | undefined, maxLen = 400): string | null {
  if (!value) return null;
  const cleaned = value
    .replace(/<\/?(pet_context|user_question|system)[^>]*>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function buildConversationTitle(message: string, petName?: string | null): string {
  const cleaned = message.replace(/\s+/g, ' ').trim();
  const snippet = cleaned.length > 48 ? `${cleaned.slice(0, 45).trimEnd()}…` : cleaned;
  if (!snippet) {
    return petName ? `${petName} Care Chat` : 'General Pet Care Chat';
  }
  if (petName) {
    const combined = `${petName}: ${snippet}`;
    return combined.length > 80 ? `${combined.slice(0, 77).trimEnd()}…` : combined;
  }
  return snippet;
}

export async function ensureOwnerUserForAi(decodedToken: DecodedIdToken) {
  const existing = await getUserByFirebaseUid(decodedToken.uid);
  if (existing) {
    if (existing.accountStatus === 'suspended') {
      throw new AiAuthorizationError('Your account has been suspended. Please contact support.');
    }
    if (existing.role !== 'pet_owner' && existing.role !== 'admin') {
      throw new AiAuthorizationError(
        'PetOo AI Assistant is available inside Pet Owner accounts.',
      );
    }
    return existing;
  }

  const synced = await syncAuthenticatedUser({
    firebaseUid: decodedToken.uid,
    email: decodedToken.email ?? `${decodedToken.uid}@petoo.local`,
    emailVerified: Boolean(decodedToken.email_verified),
    fullName: (decodedToken.name as string | undefined) || undefined,
    avatarUrl: decodedToken.picture,
    requestedRole: 'pet_owner',
  });

  if (!synced?.user) {
    throw new Error('Unable to register owner user profile.');
  }
  return synced.user;
}

export interface WorkspacePetSyncInput {
  id: string;
  name: string;
  category: string;
  species: string;
  breed?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  approximateAge?: string | null;
  color?: string | null;
  weight?: string | null;
  foodPreferences?: string | null;
  dietaryRestrictions?: string | null;
  allergies?: string | null;
  specialCareRequirements?: string | null;
  activityLevel?: string | null;
  description?: string | null;
  sterilizationStatus?: string | null;
  petStatus?: string;
}

export interface WorkspaceCareTaskSyncInput {
  id: string;
  petId: string;
  title: string;
  description?: string | null;
  taskType: string;
  scheduledDate: string;
  scheduledTime?: string | null;
  timezone?: string;
  priority?: string;
  status?: 'pending' | 'completed';
}

export interface WorkspaceCareScheduleSyncInput {
  id: string;
  petId: string;
  title: string;
  description?: string | null;
  taskType: string;
  scheduledTime?: string | null;
  priority?: string;
  repeatFrequency: string;
  startDate: string;
  endDate?: string | null;
  timezone?: string;
  isActive: boolean;
}

export interface WorkspaceCareCompletionSyncInput {
  id: string;
  taskId: string;
  petId: string;
  completedAt: string;
  notes?: string | null;
}

/**
 * Mirrors the authenticated owner's Phase 2 pet profiles and Phase 3 care items
 * into the PostgreSQL database so server-side AI context retrieval always sees
 * verified owner records, while strictly blocking any cross-user petId collision.
 */
export async function syncOwnerWorkspaceSnapshot(
  decodedToken: DecodedIdToken,
  input: {
    pets: WorkspacePetSyncInput[];
    careTasks?: WorkspaceCareTaskSyncInput[];
    careSchedules?: WorkspaceCareScheduleSyncInput[];
    careCompletions?: WorkspaceCareCompletionSyncInput[];
  },
) {
  const ownerUser = await ensureOwnerUserForAi(decodedToken);
  const firebaseUid = decodedToken.uid;
  const ownedPetIds = new Set<string>();

  for (const p of input.pets) {
    const existingRows = await db
      .select()
      .from(pets)
      .where(eq(pets.id, p.id))
      .limit(1);

    const existing = existingRows[0];
    if (existing) {
      if (existing.ownerFirebaseUid !== firebaseUid) {
        throw new AiAuthorizationError('You do not have permission to access or update this pet.');
      }
      await db
        .update(pets)
        .set({
          name: p.name.trim(),
          category: p.category.trim(),
          species: p.species.trim(),
          breed: p.breed?.trim() || null,
          gender: p.gender?.trim() || null,
          sex: p.gender?.trim() || null,
          dateOfBirth: p.dateOfBirth?.trim() || null,
          birthDate: p.dateOfBirth?.trim() || null,
          approximateAge: p.approximateAge?.trim() || null,
          color: p.color?.trim() || null,
          weight: p.weight?.trim() || null,
          foodPreferences: p.foodPreferences?.trim() || null,
          dietaryRestrictions: p.dietaryRestrictions?.trim() || null,
          allergies: p.allergies?.trim() || null,
          specialCareRequirements: p.specialCareRequirements?.trim() || null,
          activityLevel: p.activityLevel?.trim() || null,
          description: p.description?.trim() || null,
          sterilizationStatus: p.sterilizationStatus?.trim() || null,
          petStatus: p.petStatus?.trim() || 'Active',
          updatedAt: new Date(),
        })
        .where(and(eq(pets.id, p.id), eq(pets.ownerFirebaseUid, firebaseUid)));
    } else {
      await db.insert(pets).values({
        id: p.id,
        ownerId: ownerUser.id,
        ownerFirebaseUid: firebaseUid,
        name: p.name.trim(),
        category: p.category.trim(),
        species: p.species.trim(),
        breed: p.breed?.trim() || null,
        gender: p.gender?.trim() || null,
        sex: p.gender?.trim() || null,
        dateOfBirth: p.dateOfBirth?.trim() || null,
        birthDate: p.dateOfBirth?.trim() || null,
        approximateAge: p.approximateAge?.trim() || null,
        color: p.color?.trim() || null,
        weight: p.weight?.trim() || null,
        foodPreferences: p.foodPreferences?.trim() || null,
        dietaryRestrictions: p.dietaryRestrictions?.trim() || null,
        allergies: p.allergies?.trim() || null,
        specialCareRequirements: p.specialCareRequirements?.trim() || null,
        activityLevel: p.activityLevel?.trim() || null,
        description: p.description?.trim() || null,
        sterilizationStatus: p.sterilizationStatus?.trim() || null,
        petStatus: p.petStatus?.trim() || 'Active',
      });
    }
    ownedPetIds.add(p.id);
  }

  for (const s of input.careSchedules ?? []) {
    if (!ownedPetIds.has(s.petId)) {
      const petCheck = await db
        .select({ ownerFirebaseUid: pets.ownerFirebaseUid })
        .from(pets)
        .where(eq(pets.id, s.petId))
        .limit(1);
      if (!petCheck[0] || petCheck[0].ownerFirebaseUid !== firebaseUid) {
        continue;
      }
    }

    const existing = await db
      .select({ id: careSchedules.id, ownerFirebaseUid: careSchedules.ownerFirebaseUid })
      .from(careSchedules)
      .where(eq(careSchedules.id, s.id))
      .limit(1);

    if (existing[0]) {
      if (existing[0].ownerFirebaseUid !== firebaseUid) {
        throw new AiAuthorizationError('Unauthorized care schedule reference.');
      }
      await db
        .update(careSchedules)
        .set({
          title: s.title.trim(),
          description: s.description?.trim() || null,
          taskType: s.taskType.trim(),
          scheduledTime: s.scheduledTime?.trim() || null,
          priority: s.priority?.trim() || 'Medium',
          repeatFrequency: s.repeatFrequency,
          startDate: s.startDate,
          endDate: s.endDate || null,
          timezone: validateTimezone(s.timezone),
          isActive: s.isActive,
          updatedAt: new Date(),
        })
        .where(and(eq(careSchedules.id, s.id), eq(careSchedules.ownerFirebaseUid, firebaseUid)));
    } else {
      await db.insert(careSchedules).values({
        id: s.id,
        petId: s.petId,
        ownerId: ownerUser.id,
        ownerFirebaseUid: firebaseUid,
        title: s.title.trim(),
        description: s.description?.trim() || null,
        taskType: s.taskType.trim(),
        scheduledTime: s.scheduledTime?.trim() || null,
        priority: s.priority?.trim() || 'Medium',
        repeatFrequency: s.repeatFrequency,
        repeatRule: {},
        startDate: s.startDate,
        endDate: s.endDate || null,
        timezone: validateTimezone(s.timezone),
        isActive: s.isActive,
      });
    }
  }

  const syncedTaskIds = new Set<string>();
  for (const t of input.careTasks ?? []) {
    if (!ownedPetIds.has(t.petId)) {
      const petCheck = await db
        .select({ ownerFirebaseUid: pets.ownerFirebaseUid })
        .from(pets)
        .where(eq(pets.id, t.petId))
        .limit(1);
      if (!petCheck[0] || petCheck[0].ownerFirebaseUid !== firebaseUid) {
        continue;
      }
    }

    const existing = await db
      .select({ id: careTasks.id, ownerFirebaseUid: careTasks.ownerFirebaseUid })
      .from(careTasks)
      .where(eq(careTasks.id, t.id))
      .limit(1);

    if (existing[0]) {
      if (existing[0].ownerFirebaseUid !== firebaseUid) {
        throw new AiAuthorizationError('Unauthorized care task reference.');
      }
      await db
        .update(careTasks)
        .set({
          title: t.title.trim(),
          description: t.description?.trim() || null,
          taskType: t.taskType.trim(),
          scheduledDate: t.scheduledDate,
          scheduledTime: t.scheduledTime?.trim() || null,
          timezone: validateTimezone(t.timezone),
          priority: t.priority?.trim() || 'Medium',
          status: t.status === 'completed' ? 'completed' : 'pending',
          updatedAt: new Date(),
        })
        .where(and(eq(careTasks.id, t.id), eq(careTasks.ownerFirebaseUid, firebaseUid)));
    } else {
      await db.insert(careTasks).values({
        id: t.id,
        petId: t.petId,
        ownerFirebaseUid: firebaseUid,
        title: t.title.trim(),
        description: t.description?.trim() || null,
        taskType: t.taskType.trim(),
        scheduledDate: t.scheduledDate,
        scheduledTime: t.scheduledTime?.trim() || null,
        timezone: validateTimezone(t.timezone),
        priority: t.priority?.trim() || 'Medium',
        status: t.status === 'completed' ? 'completed' : 'pending',
      });
    }
    syncedTaskIds.add(t.id);
  }

  for (const c of input.careCompletions ?? []) {
    if (!syncedTaskIds.has(c.taskId)) continue;
    const existing = await db
      .select({ id: careTaskCompletions.id, ownerFirebaseUid: careTaskCompletions.ownerFirebaseUid })
      .from(careTaskCompletions)
      .where(eq(careTaskCompletions.id, c.id))
      .limit(1);

    if (existing[0]) {
      if (existing[0].ownerFirebaseUid !== firebaseUid) {
        throw new AiAuthorizationError('Unauthorized completion entry reference.');
      }
      await db
        .update(careTaskCompletions)
        .set({ notes: c.notes?.trim() || null })
        .where(
          and(
            eq(careTaskCompletions.id, c.id),
            eq(careTaskCompletions.ownerFirebaseUid, firebaseUid),
          ),
        );
    } else {
      const parsedDate = new Date(c.completedAt);
      await db.insert(careTaskCompletions).values({
        id: c.id,
        taskId: c.taskId,
        petId: c.petId,
        ownerFirebaseUid: firebaseUid,
        completedAt: Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
        notes: c.notes?.trim() || null,
      });
    }
  }

  return { syncedPetsCount: ownedPetIds.size };
}

export async function verifyOwnerPetForAi(firebaseUid: string, petId: string) {
  const rows = await db.select().from(pets).where(eq(pets.id, petId)).limit(1);
  const pet = rows[0];
  if (!pet) {
    throw new AiNotFoundError('Selected pet profile could not be found.');
  }
  if (pet.ownerFirebaseUid !== firebaseUid) {
    throw new AiAuthorizationError('You do not have permission to access this pet profile.');
  }
  return pet;
}

function detectQuestionFocus(question: string) {
  const q = question.toLowerCase();
  const nutrition =
    /\b(food|eat|eating|diet|feed|feeding|treat|nutrition|toxic|poison|safe to eat|hungry|appetite|hay|pellet|seed|insect|kibble)\b/.test(
      q,
    );
  const carePlanner =
    /\b(task|schedule|routine|planner|reminder|overdue|upcoming|completed|groom|walk|clean|habitat|tank|aquarium|water|cage|enrichment|exercise|due|today|this week)\b/.test(
      q,
    );
  const health =
    /\b(health|vet|veterinarian|doctor|clinic|vaccine|vaccination|shot|med|medication|pill|dose|symptom|sick|ill|allergy|allergies|weight|weigh|checkup|appointment|history|record|observation|letharg|vomit|diarrhea|cough|sneeze|feather|scale|shell|gill|fin|shed)\b/.test(
      q,
    );
  const generalOverview =
    /\b(summary|overview|everything|care plan|insight|recommend|check|help me prepare|anything i should know|how is)\b/.test(
      q,
    );

  // If no narrow topic matched (or user asked for general insights), include concise highlights from all relevant areas
  const broad = !nutrition && !carePlanner && !health;
  return {
    includeNutrition: nutrition || broad || generalOverview,
    includeCarePlanner: carePlanner || broad || generalOverview,
    includeHealth: health || broad || generalOverview,
  };
}

export interface BuiltPetContext {
  promptBlock: string;
  contextSummary: AiMessageContextSummary;
  audit: {
    contextCategories: string[];
    includedPetProfile: boolean;
    includedCarePlanner: boolean;
    includedHealthRecords: boolean;
  };
}

export async function buildAuthorizedPetContext(
  firebaseUid: string,
  petId: string,
  userQuestion: string,
  timezone?: string,
): Promise<BuiltPetContext> {
  const pet = await verifyOwnerPetForAi(firebaseUid, petId);
  const tz = validateTimezone(timezone);
  const { todayDate } = getTodayAndNowInTimezone(tz);
  const focus = detectQuestionFocus(userQuestion);

  const [scheduleRows, taskRows, completionRows, reminderRows, healthRows, vaccinationRows, docRows] =
    await Promise.all([
      db
        .select()
        .from(careSchedules)
        .where(and(eq(careSchedules.petId, pet.id), eq(careSchedules.ownerFirebaseUid, firebaseUid)))
        .orderBy(desc(careSchedules.isActive), desc(careSchedules.createdAt))
        .limit(20),
      db
        .select()
        .from(careTasks)
        .where(and(eq(careTasks.petId, pet.id), eq(careTasks.ownerFirebaseUid, firebaseUid)))
        .orderBy(careTasks.scheduledDate, careTasks.scheduledTime)
        .limit(40),
      db
        .select()
        .from(careTaskCompletions)
        .where(
          and(
            eq(careTaskCompletions.petId, pet.id),
            eq(careTaskCompletions.ownerFirebaseUid, firebaseUid),
          ),
        )
        .orderBy(desc(careTaskCompletions.completedAt))
        .limit(15),
      db
        .select()
        .from(careReminders)
        .where(eq(careReminders.ownerFirebaseUid, firebaseUid))
        .limit(60),
      db
        .select()
        .from(petHealthRecords)
        .where(eq(petHealthRecords.petId, pet.id))
        .orderBy(desc(petHealthRecords.recordedAt))
        .limit(25),
      db
        .select()
        .from(vaccinations)
        .where(eq(vaccinations.petId, pet.id))
        .orderBy(desc(vaccinations.administeredDate))
        .limit(25),
      db
        .select({
          id: petDocuments.id,
          documentName: petDocuments.documentName,
          documentType: petDocuments.documentType,
          createdAt: petDocuments.createdAt,
        })
        .from(petDocuments)
        .where(and(eq(petDocuments.petId, pet.id), eq(petDocuments.ownerFirebaseUid, firebaseUid)))
        .orderBy(desc(petDocuments.createdAt))
        .limit(12),
    ]);

  const lines: string[] = [];
  const contextCategories: string[] = ['pet_profile'];
  const sourcesUsed: string[] = ['Owner-entered Pet Profile'];

  lines.push(`<pet_context mode="personalized" today="${todayDate}" timezone="${tz}">`);
  lines.push('SECTION 1 — OWNER-ENTERED PET PROFILE (from PetOo database):');
  lines.push(`- Pet Name: ${sanitizeContextText(pet.name, 80)}`);
  lines.push(`- Animal Category: ${sanitizeContextText(pet.category, 60)}`);
  lines.push(`- Species: ${sanitizeContextText(pet.species, 80)}`);
  if (pet.breed) lines.push(`- Breed/Morph: ${sanitizeContextText(pet.breed, 80)}`);
  if (pet.gender || pet.sex) {
    lines.push(`- Gender/Sex: ${sanitizeContextText(pet.gender || pet.sex, 40)}`);
  }
  if (pet.approximateAge || pet.dateOfBirth || pet.birthDate) {
    const ageParts = [
      pet.approximateAge ? `Approx age: ${sanitizeContextText(pet.approximateAge, 50)}` : null,
      pet.dateOfBirth || pet.birthDate
        ? `DOB: ${sanitizeContextText(pet.dateOfBirth || pet.birthDate, 30)}`
        : null,
    ].filter(Boolean);
    lines.push(`- Age: ${ageParts.join(' | ')}`);
  }
  if (pet.weight || pet.weightKg) {
    lines.push(
      `- Recorded Weight (Owner-entered): ${sanitizeContextText(
        pet.weight || (pet.weightKg ? `${pet.weightKg} kg` : ''),
        40,
      )}`,
    );
  }
  if (pet.petStatus) lines.push(`- Current Status: ${sanitizeContextText(pet.petStatus, 40)}`);
  if (pet.sterilizationStatus) {
    lines.push(`- Sterilization Status: ${sanitizeContextText(pet.sterilizationStatus, 50)}`);
  }
  if (pet.activityLevel) {
    lines.push(`- Activity Level: ${sanitizeContextText(pet.activityLevel, 50)}`);
  }

  // Always surface safety-critical fields if present
  if (pet.allergies) {
    lines.push(`- Known Allergies (Owner-entered): ${sanitizeContextText(pet.allergies, 300)}`);
  }
  if (pet.specialCareRequirements) {
    lines.push(
      `- Special Care Requirements (Owner-entered): ${sanitizeContextText(pet.specialCareRequirements, 400)}`,
    );
  }
  if (focus.includeNutrition || pet.dietaryRestrictions) {
    if (pet.foodPreferences) {
      lines.push(
        `- Food Preferences (Owner-entered): ${sanitizeContextText(pet.foodPreferences, 300)}`,
      );
    }
    if (pet.dietaryRestrictions) {
      lines.push(
        `- Dietary Restrictions (Owner-entered): ${sanitizeContextText(pet.dietaryRestrictions, 300)}`,
      );
    }
  }
  if (pet.careNotes) {
    lines.push(`- Owner Care Notes: ${sanitizeContextText(pet.careNotes, 350)}`);
  }
  if (pet.description) {
    lines.push(`- Profile Notes (Owner-entered): ${sanitizeContextText(pet.description, 350)}`);
  }

  // Care Planner slice
  const taskIds = new Set(taskRows.map((t) => t.id));
  const petReminders = reminderRows.filter((r) => taskIds.has(r.taskId));
  const overdueTasks = taskRows.filter((t) => computeTaskOverdue(t, tz));
  const upcomingTasks = taskRows
    .filter((t) => t.status === 'pending' && t.scheduledDate >= todayDate)
    .slice(0, 8);
  const activeSchedules = scheduleRows.filter((s) => s.isActive).slice(0, 8);
  const recentCompletions = completionRows.slice(0, 6);
  const taskTitleById = new Map(taskRows.map((t) => [t.id, t]));

  const hasAnyCareData =
    activeSchedules.length > 0 ||
    overdueTasks.length > 0 ||
    upcomingTasks.length > 0 ||
    recentCompletions.length > 0;

  let includedCarePlanner = false;
  if (hasAnyCareData && (focus.includeCarePlanner || overdueTasks.length > 0)) {
    includedCarePlanner = true;
    contextCategories.push('care_planner');
    sourcesUsed.push('Owner Care Planner');
    lines.push('');
    lines.push('SECTION 2 — SMART CARE PLANNER (Owner-managed routines & logs):');

    if (activeSchedules.length > 0) {
      lines.push('- Active Recurring Routines:');
      for (const s of activeSchedules) {
        lines.push(
          `  * ${sanitizeContextText(s.title, 100)} [${sanitizeContextText(s.taskType, 40)}] (${s.repeatFrequency}${s.scheduledTime ? ` at ${s.scheduledTime}` : ''}, Priority: ${s.priority})`,
        );
      }
    }

    if (overdueTasks.length > 0) {
      lines.push(`- Overdue Tasks (${overdueTasks.length}):`);
      for (const t of overdueTasks.slice(0, 6)) {
        lines.push(
          `  * OVERDUE (${t.scheduledDate}): ${sanitizeContextText(t.title, 100)} [${sanitizeContextText(t.taskType, 40)}, Priority: ${t.priority}]`,
        );
      }
    }

    if (focus.includeCarePlanner && upcomingTasks.length > 0) {
      lines.push('- Upcoming Tasks:');
      for (const t of upcomingTasks) {
        const rem = petReminders.find((r) => r.taskId === t.id && r.notificationEnabled);
        lines.push(
          `  * ${t.scheduledDate}${t.scheduledTime ? ` ${t.scheduledTime}` : ''}: ${sanitizeContextText(t.title, 100)} [${sanitizeContextText(t.taskType, 40)}, Priority: ${t.priority}]${rem ? ' (Reminder active)' : ''}`,
        );
      }
    }

    if (focus.includeCarePlanner && recentCompletions.length > 0) {
      lines.push('- Recently Completed Tasks:');
      for (const c of recentCompletions) {
        const linked = taskTitleById.get(c.taskId);
        const dateStr = new Date(c.completedAt).toISOString().slice(0, 10);
        const noteStr = c.notes ? ` — Owner note: "${sanitizeContextText(c.notes, 160)}"` : '';
        lines.push(
          `  * ${dateStr}: ${sanitizeContextText(linked?.title ?? 'Care task', 90)}${noteStr}`,
        );
      }
    }
  }

  // Health Records & Vaccinations slice (strictly distinguishing Vet-verified vs Owner-entered)
  const medOrVetCareTasks = taskRows.filter((t) =>
    ['Medication', 'Vaccination', 'Veterinary Follow-up'].includes(t.taskType),
  );
  const hasHealthData =
    healthRows.length > 0 ||
    vaccinationRows.length > 0 ||
    medOrVetCareTasks.length > 0 ||
    docRows.length > 0;

  let includedHealthRecords = false;
  let hasVetRecords = false;
  let hasOwnerNotes = Boolean(
    pet.allergies ||
      pet.specialCareRequirements ||
      pet.careNotes ||
      recentCompletions.some((c) => Boolean(c.notes)),
  );

  if (hasHealthData && focus.includeHealth) {
    includedHealthRecords = true;
    contextCategories.push('health_records');
    lines.push('');
    lines.push('SECTION 3 — HEALTH RECORDS, VACCINATIONS & OBSERVATIONS:');

    const vetVerifiedRecords = healthRows.filter((r) => Boolean(r.veterinarianId));
    const ownerHealthObservations = healthRows.filter((r) => !r.veterinarianId);

    if (vetVerifiedRecords.length > 0) {
      hasVetRecords = true;
      sourcesUsed.push('Veterinarian-Verified Health Records');
      lines.push('- VETERINARIAN-PROVIDED / VERIFIED RECORDS:');
      for (const r of vetVerifiedRecords.slice(0, 8)) {
        const dt = new Date(r.recordedAt).toISOString().slice(0, 10);
        lines.push(
          `  * [${dt}] (${sanitizeContextText(r.recordType, 40)}) ${sanitizeContextText(r.title, 100)}${r.diagnosis ? ` | Diagnosis/Finding: ${sanitizeContextText(r.diagnosis, 160)}` : ''}${r.treatmentNotes ? ` | Vet Notes: ${sanitizeContextText(r.treatmentNotes, 200)}` : ''}`,
        );
      }
    }

    if (ownerHealthObservations.length > 0) {
      hasOwnerNotes = true;
      if (!sourcesUsed.includes('Owner-Entered Health Observations')) {
        sourcesUsed.push('Owner-Entered Health Observations');
      }
      lines.push('- OWNER-ENTERED HEALTH OBSERVATIONS / HISTORY:');
      for (const r of ownerHealthObservations.slice(0, 8)) {
        const dt = new Date(r.recordedAt).toISOString().slice(0, 10);
        lines.push(
          `  * [${dt}] (${sanitizeContextText(r.recordType, 40)}) ${sanitizeContextText(r.title, 100)}${r.diagnosis ? ` | Summary: ${sanitizeContextText(r.diagnosis, 160)}` : ''}${r.treatmentNotes ? ` | Notes: ${sanitizeContextText(r.treatmentNotes, 200)}` : ''}`,
        );
      }
    }

    if (vaccinationRows.length > 0) {
      const anyVetVac = vaccinationRows.some((v) => Boolean(v.administeredByVetId));
      if (anyVetVac) {
        hasVetRecords = true;
        if (!sourcesUsed.includes('Veterinarian-Verified Health Records')) {
          sourcesUsed.push('Veterinarian-Verified Health Records');
        }
      } else if (!sourcesUsed.includes('Owner-Entered Health Observations')) {
        sourcesUsed.push('Owner-Entered Health Observations');
      }

      lines.push('- VACCINATION RECORDS:');
      for (const v of vaccinationRows.slice(0, 8)) {
        const provenance = v.administeredByVetId
          ? 'Veterinarian-verified'
          : 'Owner-entered';
        lines.push(
          `  * [${provenance}] ${sanitizeContextText(v.vaccineName, 80)} — Administered: ${sanitizeContextText(v.administeredDate, 30)}${v.nextDueDate ? `, Next due: ${sanitizeContextText(v.nextDueDate, 30)}` : ''}${v.notes ? ` (${sanitizeContextText(v.notes, 140)})` : ''}`,
        );
      }
    }

    if (medOrVetCareTasks.length > 0) {
      lines.push('- OWNER CARE PLANNER MEDICATION / VET FOLLOW-UP TASKS:');
      for (const t of medOrVetCareTasks.slice(0, 6)) {
        lines.push(
          `  * [${t.status.toUpperCase()}] ${t.scheduledDate}: ${sanitizeContextText(t.title, 100)} (${t.taskType})${t.description ? ` — ${sanitizeContextText(t.description, 150)}` : ''}`,
        );
      }
    }

    if (docRows.length > 0) {
      lines.push('- UPLOADED PET DOCUMENTS (File Titles Only):');
      for (const d of docRows.slice(0, 6)) {
        lines.push(
          `  * ${sanitizeContextText(d.documentName, 80)} [${sanitizeContextText(d.documentType, 40)}]`,
        );
      }
    }
  } else if (focus.includeHealth) {
    lines.push('');
    lines.push(
      'SECTION 3 — HEALTH RECORDS & VACCINATIONS: No formal medical records, vaccinations, or weight history entries are recorded yet for this pet.',
    );
  }

  lines.push('</pet_context>');

  return {
    promptBlock: lines.join('\n'),
    contextSummary: {
      mode: 'pet',
      petId: pet.id,
      petName: pet.name,
      petCategory: pet.category,
      petSpecies: pet.species,
      sourcesUsed,
      hasVetRecords,
      hasOwnerNotes,
    },
    audit: {
      contextCategories,
      includedPetProfile: true,
      includedCarePlanner,
      includedHealthRecords,
    },
  };
}

export async function listAiConversations(firebaseUid: string, petIdFilter?: string) {
  const convRows = await db
    .select()
    .from(aiConversations)
    .where(
      and(
        eq(aiConversations.ownerFirebaseUid, firebaseUid),
        ...(petIdFilter && petIdFilter !== 'all'
          ? [eq(aiConversations.petId, petIdFilter)]
          : []),
      ),
    )
    .orderBy(desc(aiConversations.updatedAt))
    .limit(60);

  if (convRows.length === 0) return [];

  const [ownerPets, ownerMessages] = await Promise.all([
    db.select().from(pets).where(eq(pets.ownerFirebaseUid, firebaseUid)),
    db
      .select()
      .from(aiMessages)
      .where(eq(aiMessages.ownerFirebaseUid, firebaseUid))
      .orderBy(desc(aiMessages.createdAt))
      .limit(400),
  ]);

  const petMap = new Map(ownerPets.map((p) => [p.id, p]));
  const countByConv = new Map<string, number>();
  const latestByConv = new Map<string, (typeof ownerMessages)[number]>();

  for (const m of ownerMessages) {
    countByConv.set(m.conversationId, (countByConv.get(m.conversationId) ?? 0) + 1);
    if (!latestByConv.has(m.conversationId)) {
      latestByConv.set(m.conversationId, m);
    }
  }

  return convRows.map((c) => {
    const pet = c.petId ? petMap.get(c.petId) : null;
    const latest = latestByConv.get(c.id);
    const preview = latest?.messageContent
      ? latest.messageContent.replace(/\s+/g, ' ').trim().slice(0, 95)
      : null;

    return {
      ...c,
      petName: pet?.name ?? null,
      petCategory: pet?.category ?? null,
      petSpecies: pet?.species ?? null,
      messageCount: countByConv.get(c.id) ?? 0,
      lastMessagePreview: preview,
    };
  });
}

export async function createAiConversation(
  firebaseUid: string,
  input: { petId?: string | null; title?: string },
) {
  let linkedPet: typeof pets.$inferSelect | null = null;
  if (input.petId) {
    linkedPet = await verifyOwnerPetForAi(firebaseUid, input.petId);
  }

  const cleanTitle =
    input.title?.trim() ||
    (linkedPet ? `${linkedPet.name} Care Chat` : 'General Pet Care Chat');

  const inserted = await db
    .insert(aiConversations)
    .values({
      ownerFirebaseUid: firebaseUid,
      petId: linkedPet ? linkedPet.id : null,
      conversationTitle: cleanTitle.slice(0, 120),
    })
    .returning();

  const conv = inserted[0];
  return {
    ...conv,
    petName: linkedPet?.name ?? null,
    petCategory: linkedPet?.category ?? null,
    petSpecies: linkedPet?.species ?? null,
    messageCount: 0,
    lastMessagePreview: null,
  };
}

export async function getAiConversationDetail(firebaseUid: string, conversationId: string) {
  const rows = await db
    .select()
    .from(aiConversations)
    .where(eq(aiConversations.id, conversationId))
    .limit(1);

  const conv = rows[0];
  if (!conv) {
    throw new AiNotFoundError('Conversation not found.');
  }
  if (conv.ownerFirebaseUid !== firebaseUid) {
    throw new AiAuthorizationError('You do not have permission to access this conversation.');
  }

  let linkedPet: typeof pets.$inferSelect | null = null;
  if (conv.petId) {
    const petRows = await db
      .select()
      .from(pets)
      .where(and(eq(pets.id, conv.petId), eq(pets.ownerFirebaseUid, firebaseUid)))
      .limit(1);
    linkedPet = petRows[0] ?? null;
  }

  const messages = await db
    .select()
    .from(aiMessages)
    .where(
      and(
        eq(aiMessages.conversationId, conv.id),
        eq(aiMessages.ownerFirebaseUid, firebaseUid),
      ),
    )
    .orderBy(asc(aiMessages.createdAt));

  return {
    conversation: {
      ...conv,
      petName: linkedPet?.name ?? null,
      petCategory: linkedPet?.category ?? null,
      petSpecies: linkedPet?.species ?? null,
      messageCount: messages.length,
      lastMessagePreview:
        messages[messages.length - 1]?.messageContent.replace(/\s+/g, ' ').trim().slice(0, 95) ??
        null,
    },
    messages,
  };
}

export async function renameAiConversation(
  firebaseUid: string,
  conversationId: string,
  newTitle: string,
) {
  const rows = await db
    .select()
    .from(aiConversations)
    .where(eq(aiConversations.id, conversationId))
    .limit(1);

  const conv = rows[0];
  if (!conv) throw new AiNotFoundError('Conversation not found.');
  if (conv.ownerFirebaseUid !== firebaseUid) {
    throw new AiAuthorizationError('You do not have permission to rename this conversation.');
  }

  const updated = await db
    .update(aiConversations)
    .set({
      conversationTitle: newTitle.trim().slice(0, 120),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(aiConversations.id, conversationId),
        eq(aiConversations.ownerFirebaseUid, firebaseUid),
      ),
    )
    .returning();

  return updated[0];
}

export async function clearAiConversation(firebaseUid: string, conversationId: string) {
  const rows = await db
    .select()
    .from(aiConversations)
    .where(eq(aiConversations.id, conversationId))
    .limit(1);

  const conv = rows[0];
  if (!conv) throw new AiNotFoundError('Conversation not found.');
  if (conv.ownerFirebaseUid !== firebaseUid) {
    throw new AiAuthorizationError('You do not have permission to clear this conversation.');
  }

  await db
    .delete(aiMessages)
    .where(
      and(
        eq(aiMessages.conversationId, conversationId),
        eq(aiMessages.ownerFirebaseUid, firebaseUid),
      ),
    );

  const updated = await db
    .update(aiConversations)
    .set({ updatedAt: new Date() })
    .where(
      and(
        eq(aiConversations.id, conversationId),
        eq(aiConversations.ownerFirebaseUid, firebaseUid),
      ),
    )
    .returning();

  return updated[0];
}

export async function deleteAiConversation(firebaseUid: string, conversationId: string) {
  const rows = await db
    .select()
    .from(aiConversations)
    .where(eq(aiConversations.id, conversationId))
    .limit(1);

  const conv = rows[0];
  if (!conv) throw new AiNotFoundError('Conversation not found.');
  if (conv.ownerFirebaseUid !== firebaseUid) {
    throw new AiAuthorizationError('You do not have permission to delete this conversation.');
  }

  await db
    .delete(aiConversations)
    .where(
      and(
        eq(aiConversations.id, conversationId),
        eq(aiConversations.ownerFirebaseUid, firebaseUid),
      ),
    );

  return { deleted: true };
}

export async function logRateLimitedAttempt(
  firebaseUid: string,
  conversationId?: string | null,
) {
  try {
    await db.insert(aiUsageLogs).values({
      ownerFirebaseUid: firebaseUid,
      conversationId: conversationId ?? null,
      modelName: PETOO_GEMINI_MODEL,
      requestStatus: 'rate_limited',
      errorCode: 'USER_RATE_LIMITED',
    });
  } catch (err) {
    console.error('Failed to write rate-limit usage log:', err);
  }
}

export async function sendAiChatMessage(params: {
  decodedToken: DecodedIdToken;
  conversationId?: string | null;
  petId?: string | null;
  message: string;
  timezone?: string;
}) {
  await ensureOwnerUserForAi(params.decodedToken);
  const firebaseUid = params.decodedToken.uid;
  const cleanMessage = params.message.trim();
  if (!cleanMessage) {
    throw new AiValidationError('Please enter a question before sending.');
  }

  let existingConversation: typeof aiConversations.$inferSelect | null = null;
  if (params.conversationId) {
    const convRows = await db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.id, params.conversationId))
      .limit(1);

    const found = convRows[0];
    if (!found) {
      throw new AiNotFoundError('Conversation not found.');
    }
    if (found.ownerFirebaseUid !== firebaseUid) {
      throw new AiAuthorizationError('You do not have permission to access this conversation.');
    }
    existingConversation = found;
  }

  // Determine effective petId (explicit parameter overrides only if owned; null switches to general chat if explicitly passed)
  const effectivePetId =
    params.petId !== undefined ? params.petId : existingConversation?.petId ?? null;

  let builtContext: BuiltPetContext | null = null;
  if (effectivePetId) {
    builtContext = await buildAuthorizedPetContext(
      firebaseUid,
      effectivePetId,
      cleanMessage,
      params.timezone,
    );
  }

  // Load bounded recent conversation history if conversation already exists
  const priorMessages = existingConversation
    ? await db
        .select()
        .from(aiMessages)
        .where(
          and(
            eq(aiMessages.conversationId, existingConversation.id),
            eq(aiMessages.ownerFirebaseUid, firebaseUid),
          ),
        )
        .orderBy(desc(aiMessages.createdAt))
        .limit(HISTORY_CONTEXT_LIMIT)
    : [];

  const historyTurns = priorMessages
    .reverse()
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.messageContent,
    }));

  const startedAt = Date.now();
  let geminiResult;
  try {
    geminiResult = await generateGeminiPetResponse({
      userMessage: cleanMessage,
      history: historyTurns,
      petContextPromptBlock: builtContext?.promptBlock ?? null,
    });
  } catch (err) {
    const status = err instanceof GeminiTimeoutError ? 'timeout' : 'error';
    const errorCode =
      err instanceof GeminiConfigError ||
      err instanceof GeminiTimeoutError ||
      err instanceof GeminiUpstreamError
        ? err.code
        : 'AI_GENERATION_FAILED';

    try {
      await db.insert(aiUsageLogs).values({
        ownerFirebaseUid: firebaseUid,
        conversationId: existingConversation?.id ?? null,
        modelName: PETOO_GEMINI_MODEL,
        requestStatus: status,
        latencyMs: Date.now() - startedAt,
        errorCode,
      });
    } catch (logErr) {
      console.error('Failed to record AI error usage log:', logErr);
    }

    throw err;
  }

  // Persist conversation + user/assistant messages atomically in order
  let conversationRow = existingConversation;
  if (!conversationRow) {
    const insertedConv = await db
      .insert(aiConversations)
      .values({
        ownerFirebaseUid: firebaseUid,
        petId: effectivePetId,
        conversationTitle: buildConversationTitle(
          cleanMessage,
          builtContext?.contextSummary.petName,
        ),
      })
      .returning();
    conversationRow = insertedConv[0];
  } else {
    const isGenericDefaultTitle =
      conversationRow.conversationTitle === 'New Pet Care Chat' ||
      conversationRow.conversationTitle === 'General Pet Care Chat' ||
      conversationRow.conversationTitle.endsWith(' Care Chat');

    const updatedConv = await db
      .update(aiConversations)
      .set({
        petId: effectivePetId,
        ...(isGenericDefaultTitle && priorMessages.length === 0
          ? {
              conversationTitle: buildConversationTitle(
                cleanMessage,
                builtContext?.contextSummary.petName,
              ),
            }
          : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(aiConversations.id, conversationRow.id),
          eq(aiConversations.ownerFirebaseUid, firebaseUid),
        ),
      )
      .returning();
    conversationRow = updatedConv[0] ?? conversationRow;
  }

  const contextSummary: AiMessageContextSummary = builtContext?.contextSummary ?? {
    mode: 'general',
    petId: null,
    petName: null,
    petCategory: null,
    petSpecies: null,
    sourcesUsed: ['General Multi-Species Educational Guidance'],
    hasVetRecords: false,
    hasOwnerNotes: false,
  };

  const userMsgRows = await db
    .insert(aiMessages)
    .values({
      conversationId: conversationRow.id,
      ownerFirebaseUid: firebaseUid,
      role: 'user',
      messageContent: cleanMessage,
      contextSummary: {
        mode: contextSummary.mode,
        petId: contextSummary.petId ?? null,
        petName: contextSummary.petName ?? null,
      },
    })
    .returning();

  const assistantMsgRows = await db
    .insert(aiMessages)
    .values({
      conversationId: conversationRow.id,
      ownerFirebaseUid: firebaseUid,
      role: 'assistant',
      messageContent: geminiResult.text,
      contextSummary,
    })
    .returning();

  await db.insert(aiUsageLogs).values({
    ownerFirebaseUid: firebaseUid,
    conversationId: conversationRow.id,
    modelName: geminiResult.modelName,
    requestStatus: 'success',
    inputTokenCount: geminiResult.inputTokenCount,
    outputTokenCount: geminiResult.outputTokenCount,
    latencyMs: geminiResult.latencyMs,
  });

  if (builtContext && effectivePetId) {
    await db.insert(aiPetContextLogs).values({
      ownerFirebaseUid: firebaseUid,
      conversationId: conversationRow.id,
      petId: effectivePetId,
      contextCategories: builtContext.audit.contextCategories,
      includedPetProfile: builtContext.audit.includedPetProfile,
      includedCarePlanner: builtContext.audit.includedCarePlanner,
      includedHealthRecords: builtContext.audit.includedHealthRecords,
    });
  }

  return {
    conversation: {
      ...conversationRow,
      petName: contextSummary.petName ?? null,
      petCategory: contextSummary.petCategory ?? null,
      petSpecies: contextSummary.petSpecies ?? null,
      messageCount: priorMessages.length + 2,
      lastMessagePreview: geminiResult.text.replace(/\s+/g, ' ').trim().slice(0, 95),
    },
    userMessage: userMsgRows[0],
    assistantMessage: assistantMsgRows[0],
    contextSummary,
  };
}
