import { and, desc, eq, gte, lte, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  careReminders,
  careSchedules,
  careTaskCompletions,
  careTasks,
  careTemplates,
  pets,
  type CareScheduleRepeatRule,
} from './schema.ts';
import { listOwnerPets } from './pets.ts';

export const CARE_TASK_CATEGORIES = [
  'Feeding',
  'Fresh Water',
  'Grooming',
  'Exercise and Activity',
  'Habitat Cleaning',
  'Medication',
  'Vaccination',
  'Veterinary Follow-up',
  'Aquarium Maintenance',
  'Training and Enrichment',
  'General Care',
  'Custom Task',
] as const;

export const CARE_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;
export const REPEAT_FREQUENCIES = [
  'daily',
  'weekly',
  'monthly',
  'custom_interval',
  'weekdays',
] as const;

// ============================================================================
// TIMEZONE & CALENDAR DATE UTILITIES (DST-safe pure date math)
// ============================================================================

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
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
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

/**
 * Converts a local wall-clock date + time in an IANA timezone to a UTC Date.
 */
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
    repeatFrequency: string;
    repeatRule: CareScheduleRepeatRule;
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

// ============================================================================
// SPECIES-SPECIFIC CARE TEMPLATES (CONFIGURABLE SUGGESTIONS)
// ============================================================================

const DEFAULT_CARE_TEMPLATES: Array<{
  speciesCategory: string;
  speciesName: string;
  taskType: string;
  title: string;
  description: string;
  defaultPriority: 'Low' | 'Medium' | 'High' | 'Urgent';
  suggestedFrequency: 'daily' | 'weekly' | 'monthly' | null;
}> = [
  // Dogs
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

  // Cats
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

  // Birds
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

  // Fish & Aquatic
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

  // Rabbits & Small Mammals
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

  // Reptiles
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

let careTemplatesSeeded = false;

export async function ensureDefaultCareTemplates(): Promise<void> {
  if (careTemplatesSeeded) return;
  try {
    const existing = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(careTemplates)
      .where(eq(careTemplates.isCustom, false));

    if ((existing[0]?.count ?? 0) === 0) {
      await db.insert(careTemplates).values(
        DEFAULT_CARE_TEMPLATES.map((t) => ({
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
        })),
      );
    }
    careTemplatesSeeded = true;
  } catch (error) {
    console.error('Failed to seed care_templates:', error);
    throw new Error('Unable to load care templates.', { cause: error });
  }
}

export async function listCareTemplates(firebaseUid: string, speciesCategory?: string) {
  try {
    await ensureDefaultCareTemplates();
    const rows = await db
      .select()
      .from(careTemplates)
      .where(
        and(
          eq(careTemplates.isActive, true),
          or(
            eq(careTemplates.isCustom, false),
            eq(careTemplates.ownerFirebaseUid, firebaseUid),
          ),
        ),
      )
      .orderBy(desc(careTemplates.isCustom), careTemplates.speciesCategory, careTemplates.title);

    if (speciesCategory && speciesCategory !== 'All') {
      return rows.filter((r) => r.speciesCategory === speciesCategory || r.isCustom);
    }
    return rows;
  } catch (error) {
    console.error('Database query failed in listCareTemplates:', error);
    throw new Error('Unable to load care templates.', { cause: error });
  }
}

export async function createCustomCareTemplate(
  firebaseUid: string,
  input: {
    speciesCategory: string;
    speciesName: string;
    taskType: string;
    title: string;
    description?: string | null;
    defaultPriority?: string;
    suggestedFrequency?: string | null;
  },
) {
  try {
    const rows = await db
      .insert(careTemplates)
      .values({
        speciesCategory: input.speciesCategory.trim(),
        speciesName: input.speciesName.trim(),
        taskType: input.taskType.trim(),
        title: input.title.trim(),
        description: input.description?.trim() || null,
        defaultPriority: input.defaultPriority || 'Medium',
        suggestedFrequency: input.suggestedFrequency || null,
        isCustom: true,
        ownerFirebaseUid: firebaseUid,
        isActive: true,
      })
      .returning();

    return rows[0];
  } catch (error) {
    console.error('Database insert failed in createCustomCareTemplate:', error);
    throw new Error('Unable to save custom care template.', { cause: error });
  }
}

export async function deleteCustomCareTemplate(firebaseUid: string, templateId: string) {
  try {
    const deleted = await db
      .delete(careTemplates)
      .where(
        and(
          eq(careTemplates.id, templateId),
          eq(careTemplates.isCustom, true),
          eq(careTemplates.ownerFirebaseUid, firebaseUid),
        ),
      )
      .returning({ id: careTemplates.id });

    return deleted.length > 0;
  } catch (error) {
    console.error('Database delete failed in deleteCustomCareTemplate:', error);
    throw new Error('Unable to delete custom care template.', { cause: error });
  }
}

// ============================================================================
// RECURRING SCHEDULE ENGINE (IDEMPOTENT WINDOW MATERIALIZATION)
// ============================================================================

async function verifyOwnerPet(firebaseUid: string, petId: string) {
  const rows = await db
    .select()
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.ownerFirebaseUid, firebaseUid)))
    .limit(1);
  return rows[0] ?? null;
}

export async function materializeScheduleWindow(
  schedule: typeof careSchedules.$inferSelect,
  windowStart: string,
  windowEnd: string,
): Promise<number> {
  if (!schedule.isActive) return 0;

  const effectiveStart = schedule.startDate > windowStart ? schedule.startDate : windowStart;
  const effectiveEnd =
    schedule.endDate && schedule.endDate < windowEnd ? schedule.endDate : windowEnd;

  if (effectiveStart > effectiveEnd) return 0;

  const totalSpan = diffDays(effectiveStart, effectiveEnd);
  // Safety cap at 120 days per sync window
  const cappedSpan = Math.min(totalSpan, 120);

  const datesToInsert: string[] = [];
  for (let i = 0; i <= cappedSpan; i += 1) {
    const candidate = addDaysToDateStr(effectiveStart, i);
    if (doesScheduleMatchDate(schedule, candidate)) {
      datesToInsert.push(candidate);
    }
  }

  if (datesToInsert.length === 0) return 0;

  const inserted = await db
    .insert(careTasks)
    .values(
      datesToInsert.map((scheduledDate) => ({
        petId: schedule.petId,
        ownerFirebaseUid: schedule.ownerFirebaseUid,
        title: schedule.title,
        description: schedule.description,
        taskType: schedule.taskType,
        scheduledDate,
        scheduledTime: schedule.scheduledTime,
        timezone: schedule.timezone,
        priority: schedule.priority,
        status: 'pending',
        scheduleId: schedule.id,
      })),
    )
    .onConflictDoNothing({
      target: [careTasks.scheduleId, careTasks.scheduledDate],
    })
    .returning();

  if (inserted.length > 0 && schedule.reminderEnabled) {
    const offsetMs = Math.max(0, schedule.reminderMinutesBefore ?? 30) * 60_000;
    await db.insert(careReminders).values(
      inserted.map((task) => {
        const dueUtc = zonedDateTimeToUtc(
          task.scheduledDate,
          task.scheduledTime,
          task.timezone,
        );
        const reminderAt = new Date(dueUtc.getTime() - offsetMs);
        return {
          taskId: task.id,
          ownerFirebaseUid: task.ownerFirebaseUid,
          reminderTime: reminderAt,
          notificationEnabled: true,
          reminderStatus: 'pending',
          channel: 'in_app',
        };
      }),
    );
  }

  return inserted.length;
}

export async function ensureOwnerRecurringTasksInWindow(
  firebaseUid: string,
  windowStart: string,
  windowEnd: string,
) {
  const activeSchedules = await db
    .select()
    .from(careSchedules)
    .where(
      and(
        eq(careSchedules.ownerFirebaseUid, firebaseUid),
        eq(careSchedules.isActive, true),
        lte(careSchedules.startDate, windowEnd),
      ),
    );

  for (const schedule of activeSchedules) {
    if (schedule.endDate && schedule.endDate < windowStart) continue;
    await materializeScheduleWindow(schedule, windowStart, windowEnd);
  }
}

// ============================================================================
// PLANNER DASHBOARD AGGREGATION
// ============================================================================

export async function getCarePlannerDashboard(
  firebaseUid: string,
  options: {
    timezone?: string;
    petId?: string;
    windowStart?: string;
    windowEnd?: string;
  } = {},
) {
  try {
    const tz = validateTimezone(options.timezone);
    const { todayDate } = getTodayAndNowInTimezone(tz);

    const windowStart = options.windowStart || addDaysToDateStr(todayDate, -30);
    const windowEnd = options.windowEnd || addDaysToDateStr(todayDate, 45);

    // 1. Idempotently materialize recurring tasks for the active window (never duplicates)
    await ensureOwnerRecurringTasksInWindow(firebaseUid, windowStart, windowEnd);

    // 2. Load owner's pets (hydrated with signed primaryPhotoUrl), tasks, schedules, reminders, completions
    const [petsResult, taskRows, scheduleRows, reminderRows, completionRows] = await Promise.all([
      listOwnerPets(firebaseUid),
      db
        .select()
        .from(careTasks)
        .where(
          and(
            eq(careTasks.ownerFirebaseUid, firebaseUid),
            ...(options.petId && options.petId !== 'all'
              ? [eq(careTasks.petId, options.petId)]
              : []),
          ),
        )
        .orderBy(careTasks.scheduledDate, careTasks.scheduledTime, desc(careTasks.createdAt)),
      db
        .select()
        .from(careSchedules)
        .where(
          and(
            eq(careSchedules.ownerFirebaseUid, firebaseUid),
            ...(options.petId && options.petId !== 'all'
              ? [eq(careSchedules.petId, options.petId)]
              : []),
          ),
        )
        .orderBy(desc(careSchedules.isActive), desc(careSchedules.createdAt)),
      db
        .select()
        .from(careReminders)
        .where(eq(careReminders.ownerFirebaseUid, firebaseUid))
        .orderBy(careReminders.reminderTime),
      db
        .select()
        .from(careTaskCompletions)
        .where(
          and(
            eq(careTaskCompletions.ownerFirebaseUid, firebaseUid),
            ...(options.petId && options.petId !== 'all'
              ? [eq(careTaskCompletions.petId, options.petId)]
              : []),
          ),
        )
        .orderBy(desc(careTaskCompletions.completedAt))
        .limit(100),
    ]);

    const petMap = new Map(petsResult.pets.map((p) => [p.id, p]));
    const reminderByTask = new Map<string, (typeof reminderRows)[number]>();
    for (const r of reminderRows) {
      if (!reminderByTask.has(r.taskId)) {
        reminderByTask.set(r.taskId, r);
      }
    }

    const latestCompletionByTask = new Map<string, (typeof completionRows)[number]>();
    for (const c of completionRows) {
      if (!latestCompletionByTask.has(c.taskId)) {
        latestCompletionByTask.set(c.taskId, c);
      }
    }

    const taskMap = new Map<string, (typeof taskRows)[number]>();
    for (const t of taskRows) {
      taskMap.set(t.id, t);
    }

    const tasks = taskRows.map((t) => {
      const pet = petMap.get(t.petId);
      const rem = reminderByTask.get(t.id) ?? null;
      const comp = latestCompletionByTask.get(t.id) ?? null;
      const isOverdue = computeTaskOverdue(t, tz);
      return {
        ...t,
        petName: pet?.name ?? 'Companion',
        petCategory: pet?.category ?? 'Other Companion Animals',
        petSpecies: pet?.species ?? 'Companion',
        petPhotoUrl: pet?.primaryPhotoUrl ?? null,
        isOverdue,
        reminder: rem,
        latestCompletion: comp,
      };
    });

    const schedules = scheduleRows.map((s) => {
      const pet = petMap.get(s.petId);
      return {
        ...s,
        petName: pet?.name ?? 'Companion',
        petCategory: pet?.category ?? 'Other Companion Animals',
        petSpecies: pet?.species ?? 'Companion',
      };
    });

    const nowMs = Date.now();
    const reminders = reminderRows
      .filter((r) => {
        const task = taskMap.get(r.taskId);
        if (!task) return false;
        if (options.petId && options.petId !== 'all' && task.petId !== options.petId) return false;
        return true;
      })
      .map((r) => {
        const task = taskMap.get(r.taskId)!;
        const pet = petMap.get(task.petId);
        const remMs = new Date(r.reminderTime).getTime();
        return {
          ...r,
          taskTitle: task.title,
          taskType: task.taskType,
          scheduledDate: task.scheduledDate,
          scheduledTime: task.scheduledTime,
          timezone: task.timezone,
          taskStatus: task.status,
          petId: task.petId,
          petName: pet?.name ?? 'Companion',
          petCategory: pet?.category ?? 'Other Companion Animals',
          isOverdue:
            r.notificationEnabled &&
            r.reminderStatus === 'pending' &&
            task.status === 'pending' &&
            remMs <= nowMs,
        };
      });

    const completions = completionRows.map((c) => {
      const task = taskMap.get(c.taskId);
      const pet = petMap.get(c.petId);
      return {
        ...c,
        taskTitle: task?.title ?? 'Care Task',
        taskType: task?.taskType ?? 'General Care',
        petName: pet?.name ?? 'Companion',
        petCategory: pet?.category ?? 'Other Companion Animals',
      };
    });

    const todayTasks = tasks.filter((t) => t.scheduledDate === todayDate);
    const todayCompletedCount = todayTasks.filter((t) => t.status === 'completed').length;
    const upcomingCount = tasks.filter(
      (t) => t.status === 'pending' && t.scheduledDate > todayDate,
    ).length;
    const pendingCount = tasks.filter((t) => t.status === 'pending').length;
    const completedCount = tasks.filter((t) => t.status === 'completed').length;
    const overdueCount = tasks.filter((t) => t.isOverdue).length;
    const activeSchedulesCount = schedules.filter((s) => s.isActive).length;
    const dueRemindersCount = reminders.filter(
      (r) =>
        r.notificationEnabled &&
        r.reminderStatus === 'pending' &&
        r.taskStatus === 'pending' &&
        new Date(r.reminderTime).getTime() <= nowMs,
    ).length;

    return {
      todayDate,
      timezone: tz,
      tasks,
      schedules,
      reminders,
      completions,
      summary: {
        todayCount: todayTasks.length,
        todayCompletedCount,
        upcomingCount,
        pendingCount,
        completedCount,
        overdueCount,
        activeSchedulesCount,
        dueRemindersCount,
      },
    };
  } catch (error) {
    console.error('Database query failed in getCarePlannerDashboard:', error);
    throw new Error('Unable to load Smart Care Planner.', { cause: error });
  }
}

// ============================================================================
// CARE TASK CRUD + COMPLETION + REMINDERS
// ============================================================================

export interface CreateCareTaskInput {
  petId: string;
  title: string;
  description?: string | null;
  taskType: string;
  scheduledDate: string;
  scheduledTime?: string | null;
  timezone?: string;
  priority?: string;
  reminderEnabled?: boolean;
  reminderDate?: string | null;
  reminderTimeOfDay?: string | null;
  reminderMinutesBefore?: number | null;
  reminderChannel?: 'in_app' | 'push' | 'email';
}

function resolveReminderTimestamp(input: {
  scheduledDate: string;
  scheduledTime?: string | null;
  timezone: string;
  reminderDate?: string | null;
  reminderTimeOfDay?: string | null;
  reminderMinutesBefore?: number | null;
}): Date {
  if (input.reminderDate && input.reminderTimeOfDay) {
    return zonedDateTimeToUtc(input.reminderDate, input.reminderTimeOfDay, input.timezone);
  }
  const due = zonedDateTimeToUtc(
    input.scheduledDate,
    input.scheduledTime ?? '09:00:00',
    input.timezone,
  );
  const mins = Math.max(0, Number(input.reminderMinutesBefore ?? 30));
  return new Date(due.getTime() - mins * 60_000);
}

export async function createCareTask(firebaseUid: string, input: CreateCareTaskInput) {
  const ownedPet = await verifyOwnerPet(firebaseUid, input.petId);
  if (!ownedPet) {
    return { error: 'Pet not found or you do not have permission to assign tasks to this pet.' };
  }

  const tz = validateTimezone(input.timezone);
  const normalizedTime = normalizeTimeString(input.scheduledTime);

  const inserted = await db
    .insert(careTasks)
    .values({
      petId: ownedPet.id,
      ownerFirebaseUid: firebaseUid,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      taskType: input.taskType.trim(),
      scheduledDate: input.scheduledDate,
      scheduledTime: normalizedTime,
      timezone: tz,
      priority: input.priority || 'Medium',
      status: 'pending',
    })
    .returning();

  const task = inserted[0];

  if (input.reminderEnabled) {
    const reminderTime = resolveReminderTimestamp({
      scheduledDate: task.scheduledDate,
      scheduledTime: task.scheduledTime,
      timezone: tz,
      reminderDate: input.reminderDate,
      reminderTimeOfDay: input.reminderTimeOfDay,
      reminderMinutesBefore: input.reminderMinutesBefore,
    });

    await db.insert(careReminders).values({
      taskId: task.id,
      ownerFirebaseUid: firebaseUid,
      reminderTime,
      notificationEnabled: true,
      reminderStatus: 'pending',
      channel: input.reminderChannel ?? 'in_app',
    });
  }

  return { task };
}

export async function updateCareTask(
  firebaseUid: string,
  taskId: string,
  input: Partial<CreateCareTaskInput>,
) {
  const existingRows = await db
    .select()
    .from(careTasks)
    .where(and(eq(careTasks.id, taskId), eq(careTasks.ownerFirebaseUid, firebaseUid)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    return { notFound: true as const };
  }

  if (input.petId && input.petId !== existing.petId) {
    const ownedPet = await verifyOwnerPet(firebaseUid, input.petId);
    if (!ownedPet) {
      return { unauthorizedPet: true as const };
    }
  }

  const tz = input.timezone ? validateTimezone(input.timezone) : existing.timezone;
  const scheduledTime =
    input.scheduledTime !== undefined
      ? normalizeTimeString(input.scheduledTime)
      : existing.scheduledTime;

  const updatedRows = await db
    .update(careTasks)
    .set({
      ...(input.petId ? { petId: input.petId } : {}),
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.taskType !== undefined ? { taskType: input.taskType.trim() } : {}),
      ...(input.scheduledDate !== undefined ? { scheduledDate: input.scheduledDate } : {}),
      ...(input.scheduledTime !== undefined ? { scheduledTime } : {}),
      timezone: tz,
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(careTasks.id, taskId), eq(careTasks.ownerFirebaseUid, firebaseUid)))
    .returning();

  const updated = updatedRows[0];

  if (input.reminderEnabled !== undefined) {
    const existingReminder = await db
      .select()
      .from(careReminders)
      .where(
        and(eq(careReminders.taskId, taskId), eq(careReminders.ownerFirebaseUid, firebaseUid)),
      )
      .limit(1);

    if (input.reminderEnabled) {
      const reminderTime = resolveReminderTimestamp({
        scheduledDate: updated.scheduledDate,
        scheduledTime: updated.scheduledTime,
        timezone: tz,
        reminderDate: input.reminderDate,
        reminderTimeOfDay: input.reminderTimeOfDay,
        reminderMinutesBefore: input.reminderMinutesBefore,
      });

      if (existingReminder[0]) {
        await db
          .update(careReminders)
          .set({
            reminderTime,
            notificationEnabled: true,
            reminderStatus: updated.status === 'completed' ? 'completed' : 'pending',
            channel: input.reminderChannel ?? existingReminder[0].channel,
            updatedAt: new Date(),
          })
          .where(eq(careReminders.id, existingReminder[0].id));
      } else {
        await db.insert(careReminders).values({
          taskId: updated.id,
          ownerFirebaseUid: firebaseUid,
          reminderTime,
          notificationEnabled: true,
          reminderStatus: updated.status === 'completed' ? 'completed' : 'pending',
          channel: input.reminderChannel ?? 'in_app',
        });
      }
    } else if (existingReminder[0]) {
      await db
        .update(careReminders)
        .set({
          notificationEnabled: false,
          reminderStatus: 'disabled',
          updatedAt: new Date(),
        })
        .where(eq(careReminders.id, existingReminder[0].id));
    }
  }

  return { task: updated };
}

export async function deleteCareTask(firebaseUid: string, taskId: string): Promise<boolean> {
  const deleted = await db
    .delete(careTasks)
    .where(and(eq(careTasks.id, taskId), eq(careTasks.ownerFirebaseUid, firebaseUid)))
    .returning({ id: careTasks.id });
  return deleted.length > 0;
}

export async function completeCareTask(
  firebaseUid: string,
  taskId: string,
  notes?: string | null,
) {
  const existingRows = await db
    .select()
    .from(careTasks)
    .where(and(eq(careTasks.id, taskId), eq(careTasks.ownerFirebaseUid, firebaseUid)))
    .limit(1);

  const task = existingRows[0];
  if (!task) return null;

  await db
    .update(careTasks)
    .set({ status: 'completed', updatedAt: new Date() })
    .where(and(eq(careTasks.id, taskId), eq(careTasks.ownerFirebaseUid, firebaseUid)));

  const completionRows = await db
    .insert(careTaskCompletions)
    .values({
      taskId: task.id,
      petId: task.petId,
      ownerFirebaseUid: firebaseUid,
      notes: notes?.trim() || null,
    })
    .returning();

  await db
    .update(careReminders)
    .set({ reminderStatus: 'completed', updatedAt: new Date() })
    .where(and(eq(careReminders.taskId, task.id), eq(careReminders.ownerFirebaseUid, firebaseUid)));

  return completionRows[0];
}

export async function reopenCareTaskAsPending(firebaseUid: string, taskId: string) {
  const existingRows = await db
    .select()
    .from(careTasks)
    .where(and(eq(careTasks.id, taskId), eq(careTasks.ownerFirebaseUid, firebaseUid)))
    .limit(1);

  const task = existingRows[0];
  if (!task) return null;

  const updated = await db
    .update(careTasks)
    .set({ status: 'pending', updatedAt: new Date() })
    .where(and(eq(careTasks.id, taskId), eq(careTasks.ownerFirebaseUid, firebaseUid)))
    .returning();

  await db
    .update(careReminders)
    .set({ reminderStatus: 'pending', updatedAt: new Date() })
    .where(
      and(
        eq(careReminders.taskId, task.id),
        eq(careReminders.ownerFirebaseUid, firebaseUid),
        eq(careReminders.notificationEnabled, true),
      ),
    );

  return updated[0];
}

export async function updateCompletionNotes(
  firebaseUid: string,
  completionId: string,
  notes: string | null,
) {
  const updated = await db
    .update(careTaskCompletions)
    .set({ notes: notes?.trim() || null })
    .where(
      and(
        eq(careTaskCompletions.id, completionId),
        eq(careTaskCompletions.ownerFirebaseUid, firebaseUid),
      ),
    )
    .returning();
  return updated[0] ?? null;
}

// ============================================================================
// RECURRING CARE SCHEDULES CRUD + PAUSE / RESUME
// ============================================================================

export interface CreateCareScheduleInput {
  petId: string;
  title: string;
  description?: string | null;
  taskType: string;
  scheduledTime?: string | null;
  priority?: string;
  repeatFrequency: 'daily' | 'weekly' | 'monthly' | 'custom_interval' | 'weekdays';
  repeatRule?: CareScheduleRepeatRule;
  startDate: string;
  endDate?: string | null;
  timezone?: string;
  reminderEnabled?: boolean;
  reminderMinutesBefore?: number;
}

export async function createCareSchedule(firebaseUid: string, input: CreateCareScheduleInput) {
  const ownedPet = await verifyOwnerPet(firebaseUid, input.petId);
  if (!ownedPet) {
    return { error: 'Pet not found or unauthorized.' };
  }

  const tz = validateTimezone(input.timezone);
  const { todayDate } = getTodayAndNowInTimezone(tz);
  const normalizedTime = normalizeTimeString(input.scheduledTime);

  const inserted = await db
    .insert(careSchedules)
    .values({
      petId: ownedPet.id,
      ownerFirebaseUid: firebaseUid,
      taskType: input.taskType.trim(),
      title: input.title.trim(),
      description: input.description?.trim() || null,
      scheduledTime: normalizedTime,
      priority: input.priority || 'Medium',
      repeatFrequency: input.repeatFrequency,
      repeatRule: input.repeatRule ?? {},
      startDate: input.startDate,
      endDate: input.endDate || null,
      timezone: tz,
      isActive: true,
      reminderEnabled: Boolean(input.reminderEnabled),
      reminderMinutesBefore: Math.max(0, Number(input.reminderMinutesBefore ?? 30)),
    })
    .returning();

  const schedule = inserted[0];
  const windowEnd = addDaysToDateStr(todayDate, 45);
  await materializeScheduleWindow(schedule, schedule.startDate, windowEnd);

  return { schedule };
}

export async function updateCareSchedule(
  firebaseUid: string,
  scheduleId: string,
  input: Partial<CreateCareScheduleInput> & { isActive?: boolean },
) {
  const existingRows = await db
    .select()
    .from(careSchedules)
    .where(and(eq(careSchedules.id, scheduleId), eq(careSchedules.ownerFirebaseUid, firebaseUid)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) return { notFound: true as const };

  if (input.petId && input.petId !== existing.petId) {
    const ownedPet = await verifyOwnerPet(firebaseUid, input.petId);
    if (!ownedPet) return { unauthorizedPet: true as const };
  }

  const tz = input.timezone ? validateTimezone(input.timezone) : existing.timezone;
  const scheduledTime =
    input.scheduledTime !== undefined
      ? normalizeTimeString(input.scheduledTime)
      : existing.scheduledTime;

  const updatedRows = await db
    .update(careSchedules)
    .set({
      ...(input.petId ? { petId: input.petId } : {}),
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.taskType !== undefined ? { taskType: input.taskType.trim() } : {}),
      ...(input.scheduledTime !== undefined ? { scheduledTime } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.repeatFrequency !== undefined
        ? { repeatFrequency: input.repeatFrequency }
        : {}),
      ...(input.repeatRule !== undefined ? { repeatRule: input.repeatRule } : {}),
      ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
      ...(input.endDate !== undefined ? { endDate: input.endDate || null } : {}),
      timezone: tz,
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.reminderEnabled !== undefined
        ? { reminderEnabled: input.reminderEnabled }
        : {}),
      ...(input.reminderMinutesBefore !== undefined
        ? { reminderMinutesBefore: Math.max(0, Number(input.reminderMinutesBefore)) }
        : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(careSchedules.id, scheduleId), eq(careSchedules.ownerFirebaseUid, firebaseUid)))
    .returning();

  const updated = updatedRows[0];

  // Clean up uncompleted future pending instances if paused or schedule parameters changed,
  // then re-materialize cleanly if active so schedule edits stay accurate without touching completed history.
  const { todayDate } = getTodayAndNowInTimezone(tz);
  if (!updated.isActive) {
    await db
      .delete(careTasks)
      .where(
        and(
          eq(careTasks.scheduleId, updated.id),
          eq(careTasks.ownerFirebaseUid, firebaseUid),
          eq(careTasks.status, 'pending'),
          gte(careTasks.scheduledDate, addDaysToDateStr(todayDate, 1)),
        ),
      );
  } else {
    const isRuleEdited =
      input.repeatFrequency !== undefined ||
      input.repeatRule !== undefined ||
      input.startDate !== undefined ||
      input.endDate !== undefined ||
      input.title !== undefined ||
      input.scheduledTime !== undefined ||
      input.priority !== undefined ||
      input.taskType !== undefined ||
      input.reminderEnabled !== undefined ||
      input.reminderMinutesBefore !== undefined;

    if (isRuleEdited) {
      await db
        .delete(careTasks)
        .where(
          and(
            eq(careTasks.scheduleId, updated.id),
            eq(careTasks.ownerFirebaseUid, firebaseUid),
            eq(careTasks.status, 'pending'),
            gte(careTasks.scheduledDate, addDaysToDateStr(todayDate, 1)),
          ),
        );
    }

    await materializeScheduleWindow(updated, todayDate, addDaysToDateStr(todayDate, 45));
  }

  return { schedule: updated };
}

export async function deleteCareSchedule(firebaseUid: string, scheduleId: string): Promise<boolean> {
  const existing = await db
    .select({ id: careSchedules.id })
    .from(careSchedules)
    .where(and(eq(careSchedules.id, scheduleId), eq(careSchedules.ownerFirebaseUid, firebaseUid)))
    .limit(1);

  if (!existing[0]) return false;

  // Remove uncompleted future tasks linked to this schedule while keeping past completed history
  await db
    .delete(careTasks)
    .where(
      and(
        eq(careTasks.scheduleId, scheduleId),
        eq(careTasks.ownerFirebaseUid, firebaseUid),
        eq(careTasks.status, 'pending'),
      ),
    );

  await db
    .delete(careSchedules)
    .where(and(eq(careSchedules.id, scheduleId), eq(careSchedules.ownerFirebaseUid, firebaseUid)));

  return true;
}

// ============================================================================
// REMINDER MANAGEMENT (IN-APP REMINDERS)
// ============================================================================

export async function updateCareReminder(
  firebaseUid: string,
  reminderId: string,
  updates: {
    notificationEnabled?: boolean;
    reminderStatus?: 'pending' | 'dismissed' | 'disabled';
    reminderDate?: string;
    reminderTimeOfDay?: string;
    timezone?: string;
  },
) {
  const existingRows = await db
    .select()
    .from(careReminders)
    .where(and(eq(careReminders.id, reminderId), eq(careReminders.ownerFirebaseUid, firebaseUid)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) return null;

  let nextReminderTime = existing.reminderTime;
  if (updates.reminderDate && updates.reminderTimeOfDay) {
    nextReminderTime = zonedDateTimeToUtc(
      updates.reminderDate,
      updates.reminderTimeOfDay,
      validateTimezone(updates.timezone),
    );
  }

  const updated = await db
    .update(careReminders)
    .set({
      reminderTime: nextReminderTime,
      ...(updates.notificationEnabled !== undefined
        ? { notificationEnabled: updates.notificationEnabled }
        : {}),
      ...(updates.reminderStatus !== undefined
        ? { reminderStatus: updates.reminderStatus }
        : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(careReminders.id, reminderId), eq(careReminders.ownerFirebaseUid, firebaseUid)))
    .returning();

  return updated[0] ?? null;
}
