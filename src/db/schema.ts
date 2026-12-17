import { relations } from 'drizzle-orm';
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', [
  'pet_owner',
  'veterinarian',
  'business_owner',
  'admin',
]);

export const accountStatusEnum = pgEnum('account_status', [
  'active',
  'pending_verification',
  'suspended',
]);

export const verificationStatusEnum = pgEnum('verification_status', [
  'pending',
  'verified',
  'rejected',
]);

export const appointmentStatusEnum = pgEnum('appointment_status', [
  'scheduled',
  'confirmed',
  'completed',
  'cancelled',
]);

export const bookingStatusEnum = pgEnum('booking_status', [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    firebaseUid: text('firebase_uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default('PetOo Member'),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    role: userRoleEnum('role').notNull().default('pet_owner'),
    approvedRoles: jsonb('approved_roles').$type<UserRole[]>().default(['pet_owner']).notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    accountStatus: accountStatusEnum('account_status').notNull().default('active'),
    preferredLocale: text('preferred_locale').notNull().default('en'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('users_email_idx').on(table.email),
    index('users_role_idx').on(table.role),
  ],
);

export const species = pgTable(
  'species',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    careDomain: text('care_domain').notNull(),
    description: text('description').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    metadataSchema: jsonb('metadata_schema').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('species_active_idx').on(table.isActive)],
);

export const pets = pgTable(
  'pets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    speciesId: integer('species_id').references(() => species.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    category: text('category').notNull().default('Dogs'),
    species: text('species').notNull().default('Dog'),
    breed: text('breed'),
    gender: text('gender'),
    sex: text('sex'),
    dateOfBirth: text('date_of_birth'),
    birthDate: text('birth_date'),
    approximateAge: text('approximate_age'),
    color: text('color'),
    weight: text('weight'),
    weightKg: numeric('weight_kg', { precision: 6, scale: 2 }),
    microchipId: text('microchip_id'),
    acquisitionType: text('acquisition_type'),
    acquisitionDate: text('acquisition_date'),
    previousOwnerInfo: text('previous_owner_info'),
    foodPreferences: text('food_preferences'),
    dietaryRestrictions: text('dietary_restrictions'),
    allergies: text('allergies'),
    specialCareRequirements: text('special_care_requirements'),
    activityLevel: text('activity_level'),
    description: text('description'),
    sterilizationStatus: text('sterilization_status'),
    emergencyContact: text('emergency_contact'),
    petStatus: text('pet_status').notNull().default('Active'),
    photoUrl: text('photo_url'),
    careNotes: text('care_notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('pets_owner_idx').on(table.ownerId),
    index('pets_owner_uid_idx').on(table.ownerFirebaseUid),
    index('pets_category_idx').on(table.category),
    index('pets_species_idx').on(table.speciesId),
  ],
);

export const petSpecies = pgTable(
  'pet_species',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    category: text('category').notNull(),
    speciesName: text('species_name').notNull(),
    defaultBreeds: jsonb('default_breeds').$type<string[]>().default([]).notNull(),
    careHints: jsonb('care_hints')
      .$type<{
        supportsMicrochip: boolean;
        supportsSterilization: boolean;
        weightUnit: string;
        activityLabel: string;
        habitatHint?: string;
      }>()
      .default({
        supportsMicrochip: true,
        supportsSterilization: true,
        weightUnit: 'kg',
        activityLabel: 'Activity Level',
      })
      .notNull(),
    isCustom: boolean('is_custom').notNull().default(false),
    createdByFirebaseUid: text('created_by_firebase_uid'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('pet_species_category_idx').on(table.category),
    index('pet_species_active_idx').on(table.isActive),
  ],
);

export const petPhotos = pgTable(
  'pet_photos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    storagePath: text('storage_path').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull().default(0),
    isPrimary: boolean('is_primary').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('pet_photos_pet_idx').on(table.petId),
    index('pet_photos_owner_uid_idx').on(table.ownerFirebaseUid),
  ],
);

export const petDocuments = pgTable(
  'pet_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    documentName: text('document_name').notNull(),
    documentType: text('document_type').notNull(),
    storagePath: text('storage_path').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('pet_documents_pet_idx').on(table.petId),
    index('pet_documents_owner_uid_idx').on(table.ownerFirebaseUid),
  ],
);

export const storageObjects = pgTable('storage_objects', {
  storagePath: text('storage_path').primaryKey(),
  ownerFirebaseUid: text('owner_firebase_uid').notNull(),
  mimeType: text('mime_type').notNull(),
  byteSize: integer('byte_size').notNull(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const clinics = pgTable('clinics', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  address: text('address'),
  city: text('city'),
  postalCode: text('postal_code'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  googlePlaceId: text('google_place_id'),
  geocodedAt: timestamp('geocoded_at', { withTimezone: true }),
  geocodeSource: text('geocode_source'),
  phone: text('phone'),
  email: text('email'),
  website: text('website'),
  licenseNumber: text('license_number'),
  verificationStatus: verificationStatusEnum('verification_status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const veterinarians = pgTable(
  'veterinarians',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    clinicId: uuid('clinic_id').references(() => clinics.id, { onDelete: 'set null' }),
    licenseNumber: text('license_number'),
    specialization: text('specialization').default('General Companion Medicine'),
    yearsExperience: integer('years_experience').default(0),
    bio: text('bio'),
    verificationStatus: verificationStatusEnum('verification_status').notNull().default('pending'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('vets_verification_idx').on(table.verificationStatus)],
);

export const businesses = pgTable(
  'businesses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    firebaseUid: text('firebase_uid'),
    name: text('name').notNull(),
    businessType: text('business_type').notNull().default('Pet grooming'),
    description: text('description'),
    address: text('address'),
    city: text('city'),
    location: text('location'),
    postalCode: text('postal_code'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    googlePlaceId: text('google_place_id'),
    geocodedAt: timestamp('geocoded_at', { withTimezone: true }),
    geocodeSource: text('geocode_source'),
    phone: text('phone'),
    email: text('email'),
    website: text('website'),
    registrationNumber: text('registration_number'),
    logoPath: text('logo_path'),
    coverPhotoPath: text('cover_photo_path'),
    galleryPaths: jsonb('gallery_paths').$type<string[]>().default([]).notNull(),
    operatingHours: jsonb('operating_hours')
      .$type<Record<string, { open: string; close: string; closed?: boolean }>>()
      .default({})
      .notNull(),
    supportedSpecies: jsonb('supported_species')
      .$type<string[]>()
      .default([
        'Dogs',
        'Cats',
        'Birds',
        'Fish & Aquatic',
        'Rabbits',
        'Hamsters & Small Mammals',
        'Reptiles',
        'Other Companion Animals',
      ])
      .notNull(),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    verificationStatus: text('verification_status').notNull().default('pending'),
    rejectionReason: text('rejection_reason'),
    infoRequestedReason: text('info_requested_reason'),
    reverificationRequired: boolean('reverification_required').notNull().default(false),
    isSuspended: boolean('is_suspended').notNull().default(false),
    suspendedReason: text('suspended_reason'),
    verifiedByAdminUid: text('verified_by_admin_uid'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('businesses_owner_idx').on(table.ownerId),
    index('businesses_firebase_uid_idx').on(table.firebaseUid),
    index('businesses_verification_idx').on(table.verificationStatus),
    index('businesses_city_idx').on(table.city),
  ],
);

export const businessCategories = pgTable(
  'business_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    imageKey: text('image_key').notNull().default('other_pet_care'),
    displayOrder: integer('display_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('business_categories_active_idx').on(table.isActive, table.displayOrder)],
);

export const services = pgTable(
  'services',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: uuid('category_id').references(() => businessCategories.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    category: text('category').notNull(),
    description: text('description'),
    durationMinutes: integer('duration_minutes').notNull().default(60),
    priceCents: integer('price_cents').notNull().default(0),
    currency: text('currency').notNull().default('INR'),
    supportedSpeciesSlugs: jsonb('supported_species_slugs').$type<string[]>().default([]).notNull(),
    primaryImagePath: text('primary_image_path'),
    imagePaths: jsonb('image_paths').$type<string[]>().default([]).notNull(),
    serviceLocation: text('service_location').notNull().default('In-Store / Studio'),
    bookingPolicy: text('booking_policy'),
    isActive: boolean('is_active').notNull().default(true),
    isArchived: boolean('is_archived').notNull().default(false),
    isReported: boolean('is_reported').notNull().default(false),
    reportedReason: text('reported_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('services_business_idx').on(table.businessId),
    index('services_category_idx').on(table.category),
    index('services_active_idx').on(table.isActive, table.isArchived),
  ],
);

export const petHealthRecords = pgTable(
  'pet_health_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    recordedByUserId: uuid('recorded_by_user_id')
      .references(() => users.id, { onDelete: 'set null' }),
    veterinarianId: uuid('veterinarian_id')
      .references(() => veterinarians.id, { onDelete: 'set null' }),
    recordType: text('record_type').notNull(),
    title: text('title').notNull(),
    diagnosis: text('diagnosis'),
    treatmentNotes: text('treatment_notes'),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('health_records_pet_idx').on(table.petId)],
);

export const vaccinations = pgTable(
  'vaccinations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    administeredByVetId: uuid('administered_by_vet_id')
      .references(() => veterinarians.id, { onDelete: 'set null' }),
    veterinarianProfileId: uuid('veterinarian_profile_id')
      .references(() => veterinarianProfiles.id, { onDelete: 'set null' }),
    consultationId: uuid('consultation_id')
      .references(() => consultations.id, { onDelete: 'set null' }),
    vaccineName: text('vaccine_name').notNull(),
    batchNumber: text('batch_number'),
    administeredDate: text('administered_date').notNull(),
    nextDueDate: text('next_due_date'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('vaccinations_pet_idx').on(table.petId),
    index('vaccinations_vet_profile_idx').on(table.veterinarianProfileId),
    index('vaccinations_consultation_idx').on(table.consultationId),
  ],
);

export interface CareScheduleRepeatRule {
  intervalDays?: number;
  weekdays?: number[]; // 0 (Sunday) through 6 (Saturday)
  dayOfMonth?: number; // 1 through 31
}

export const careSchedules = pgTable(
  'care_schedules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    taskTitle: text('task_title'),
    taskType: text('task_type').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    scheduledTime: time('scheduled_time'),
    priority: text('priority').notNull().default('Medium'),
    frequency: text('frequency'),
    repeatFrequency: text('repeat_frequency').notNull(),
    repeatRule: jsonb('repeat_rule').$type<CareScheduleRepeatRule>().default({}).notNull(),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    endDate: date('end_date', { mode: 'string' }),
    nextDueAt: timestamp('next_due_at', { withTimezone: true }),
    timezone: text('timezone').notNull().default('UTC'),
    isActive: boolean('is_active').notNull().default(true),
    isCompleted: boolean('is_completed').notNull().default(false),
    reminderEnabled: boolean('reminder_enabled').notNull().default(false),
    reminderMinutesBefore: integer('reminder_minutes_before').notNull().default(30),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('care_schedules_owner_idx').on(table.ownerId),
    index('care_schedules_owner_uid_idx').on(table.ownerFirebaseUid),
    index('care_schedules_pet_idx').on(table.petId),
    index('care_schedules_active_idx').on(table.isActive),
  ],
);

export const careTasks = pgTable(
  'care_tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    taskType: text('task_type').notNull(),
    scheduledDate: date('scheduled_date', { mode: 'string' }).notNull(),
    scheduledTime: time('scheduled_time'),
    timezone: text('timezone').notNull().default('UTC'),
    priority: text('priority').notNull().default('Medium'),
    status: text('status').notNull().default('pending'),
    scheduleId: uuid('schedule_id').references(() => careSchedules.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('care_tasks_owner_uid_idx').on(table.ownerFirebaseUid),
    index('care_tasks_pet_idx').on(table.petId),
    index('care_tasks_date_idx').on(table.scheduledDate),
    index('care_tasks_status_idx').on(table.status),
    uniqueIndex('care_tasks_schedule_date_uidx').on(table.scheduleId, table.scheduledDate),
  ],
);

export const careTaskCompletions = pgTable(
  'care_task_completions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    taskId: uuid('task_id')
      .references(() => careTasks.id, { onDelete: 'cascade' })
      .notNull(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }).defaultNow().notNull(),
    notes: text('notes'),
  },
  (table) => [
    index('care_task_completions_owner_uid_idx').on(table.ownerFirebaseUid),
    index('care_task_completions_pet_idx').on(table.petId),
    index('care_task_completions_task_idx').on(table.taskId),
    index('care_task_completions_completed_at_idx').on(table.completedAt),
  ],
);

export const careReminders = pgTable(
  'care_reminders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    taskId: uuid('task_id')
      .references(() => careTasks.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    reminderTime: timestamp('reminder_time', { withTimezone: true }).notNull(),
    notificationEnabled: boolean('notification_enabled').notNull().default(true),
    reminderStatus: text('reminder_status').notNull().default('pending'),
    channel: text('channel').notNull().default('in_app'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('care_reminders_owner_uid_idx').on(table.ownerFirebaseUid),
    index('care_reminders_task_idx').on(table.taskId),
    index('care_reminders_time_idx').on(table.reminderTime),
  ],
);

export const careTemplates = pgTable(
  'care_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    speciesCategory: text('species_category').notNull(),
    speciesName: text('species_name').notNull(),
    taskType: text('task_type').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    defaultPriority: text('default_priority').notNull().default('Medium'),
    suggestedFrequency: text('suggested_frequency'),
    isCustom: boolean('is_custom').notNull().default(false),
    ownerFirebaseUid: text('owner_firebase_uid'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('care_templates_category_idx').on(table.speciesCategory),
    index('care_templates_owner_uid_idx').on(table.ownerFirebaseUid),
  ],
);

export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerId: uuid('owner_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    veterinarianId: uuid('veterinarian_id').references(() => veterinarians.id, {
      onDelete: 'set null',
    }),
    veterinarianProfileId: uuid('veterinarian_profile_id').references(
      () => veterinarianProfiles.id,
      { onDelete: 'cascade' },
    ),
    clinicId: uuid('clinic_id').references(() => clinics.id, { onDelete: 'set null' }),
    ownerFirebaseUid: text('owner_firebase_uid'),
    vetFirebaseUid: text('vet_firebase_uid'),
    appointmentDate: date('appointment_date', { mode: 'string' }),
    startTime: time('start_time'),
    endTime: time('end_time'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    timezone: text('timezone').notNull().default('UTC'),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('pending'),
    notes: text('notes'),
    ownerNotes: text('owner_notes'),
    vetNotes: text('vet_notes'),
    rejectionReason: text('rejection_reason'),
    cancellationReason: text('cancellation_reason'),
    rescheduleReason: text('reschedule_reason'),
    followUpRecommendedDate: date('follow_up_recommended_date', { mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('appointments_owner_idx').on(table.ownerId),
    index('appointments_vet_idx').on(table.veterinarianId),
    index('appointments_vet_profile_idx').on(table.veterinarianProfileId, table.appointmentDate),
    index('appointments_owner_uid_idx').on(table.ownerFirebaseUid),
    index('appointments_vet_uid_idx').on(table.vetFirebaseUid),
  ],
);

export interface BookingAttachmentRef {
  name: string;
  storagePath: string;
  mimeType: string;
  byteSize: number;
}

export const businessStaff = pgTable(
  'business_staff',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    staffFirebaseUid: text('staff_firebase_uid'),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    role: text('role').notNull().default('service_staff'),
    specialization: text('specialization'),
    availabilitySummary: text('availability_summary'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('business_staff_business_idx').on(table.businessId),
    index('business_staff_firebase_idx').on(table.staffFirebaseUid),
  ],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serviceId: uuid('service_id')
      .references(() => services.id, { onDelete: 'cascade' })
      .notNull(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: uuid('customer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    petId: uuid('pet_id').references(() => pets.id, { onDelete: 'set null' }),
    staffId: uuid('staff_id').references(() => businessStaff.id, { onDelete: 'set null' }),
    customerFirebaseUid: text('customer_firebase_uid'),
    businessFirebaseUid: text('business_firebase_uid'),
    bookingDate: date('booking_date', { mode: 'string' }),
    startTime: time('start_time'),
    endTime: time('end_time'),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    status: text('status').notNull().default('pending'),
    totalPriceCents: integer('total_price_cents').notNull().default(0),
    currency: text('currency').notNull().default('INR'),
    paymentStatus: text('payment_status').notNull().default('unpaid'),
    serviceLocation: text('service_location'),
    notes: text('notes'),
    ownerNotes: text('owner_notes'),
    businessNotes: text('business_notes'),
    rejectionReason: text('rejection_reason'),
    cancellationReason: text('cancellation_reason'),
    rescheduleReason: text('reschedule_reason'),
    cancelledBy: text('cancelled_by'),
    attachmentPaths: jsonb('attachment_paths')
      .$type<BookingAttachmentRef[]>()
      .default([])
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('bookings_business_idx').on(table.businessId),
    index('bookings_customer_idx').on(table.customerId),
    index('bookings_date_idx').on(table.businessId, table.bookingDate),
    index('bookings_staff_idx').on(table.staffId),
  ],
);

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    authorId: uuid('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    businessId: uuid('business_id').references(() => businesses.id, { onDelete: 'cascade' }),
    veterinarianId: uuid('veterinarian_id').references(() => veterinarians.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .unique(),
    serviceId: uuid('service_id').references(() => services.id, { onDelete: 'set null' }),
    petId: uuid('pet_id').references(() => pets.id, { onDelete: 'set null' }),
    authorFirebaseUid: text('author_firebase_uid'),
    rating: integer('rating').notNull(),
    comment: text('comment'),
    businessResponse: text('business_response'),
    businessRespondedAt: timestamp('business_responded_at', { withTimezone: true }),
    moderationStatus: text('moderation_status').notNull().default('published'),
    reportReason: text('report_reason'),
    reportedByUid: text('reported_by_uid'),
    moderatedByAdminUid: text('moderated_by_admin_uid'),
    moderatedAt: timestamp('moderated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('reviews_business_idx').on(table.businessId),
    index('reviews_moderation_idx').on(table.moderationStatus),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    category: text('category').notNull().default('system'),
    isRead: boolean('is_read').notNull().default(false),
    actionUrl: text('action_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)],
);

export interface AiMessageContextSummary {
  mode?: 'pet' | 'general';
  petId?: string | null;
  petName?: string | null;
  petCategory?: string | null;
  petSpecies?: string | null;
  sourcesUsed?: string[];
  hasVetRecords?: boolean;
  hasOwnerNotes?: boolean;
}

export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    petId: uuid('pet_id').references(() => pets.id, { onDelete: 'set null' }),
    conversationTitle: text('conversation_title').notNull().default('New Pet Care Chat'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('ai_conversations_owner_uid_idx').on(table.ownerFirebaseUid),
    index('ai_conversations_pet_idx').on(table.petId),
    index('ai_conversations_updated_at_idx').on(table.updatedAt),
  ],
);

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .references(() => aiConversations.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    role: text('role').notNull(),
    messageContent: text('message_content').notNull(),
    contextSummary: jsonb('context_summary')
      .$type<AiMessageContextSummary>()
      .default({})
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('ai_messages_conversation_idx').on(table.conversationId),
    index('ai_messages_owner_uid_idx').on(table.ownerFirebaseUid),
    index('ai_messages_created_at_idx').on(table.createdAt),
  ],
);

export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    conversationId: uuid('conversation_id').references(() => aiConversations.id, {
      onDelete: 'set null',
    }),
    modelName: text('model_name').notNull(),
    requestStatus: text('request_status').notNull(),
    inputTokenCount: integer('input_token_count'),
    outputTokenCount: integer('output_token_count'),
    latencyMs: integer('latency_ms'),
    errorCode: text('error_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('ai_usage_logs_owner_uid_idx').on(table.ownerFirebaseUid),
    index('ai_usage_logs_conversation_idx').on(table.conversationId),
  ],
);

export const aiPetContextLogs = pgTable(
  'ai_pet_context_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    conversationId: uuid('conversation_id').references(() => aiConversations.id, {
      onDelete: 'set null',
    }),
    petId: uuid('pet_id').references(() => pets.id, { onDelete: 'set null' }),
    contextCategories: jsonb('context_categories').$type<string[]>().default([]).notNull(),
    includedPetProfile: boolean('included_pet_profile').notNull().default(false),
    includedCarePlanner: boolean('included_care_planner').notNull().default(false),
    includedHealthRecords: boolean('included_health_records').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('ai_pet_context_logs_owner_uid_idx').on(table.ownerFirebaseUid),
    index('ai_pet_context_logs_pet_idx').on(table.petId),
    index('ai_pet_context_logs_conversation_idx').on(table.conversationId),
  ],
);

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  settingValue: jsonb('setting_value').$type<Record<string, unknown>>().default({}).notNull(),
  description: text('description'),
  updatedByUserId: uuid('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const contactInquiries = pgTable('contact_inquiries', {
  id: uuid('id').defaultRandom().primaryKey(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  roleInterest: text('role_interest').notNull().default('pet_owner'),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// ============================================================================
// PHASE 6: VETERINARIAN PORTAL TABLES
// ============================================================================

export interface AttachedClinicalDocRef {
  documentName: string;
  storagePath: string;
  mimeType: string;
  byteSize: number;
}

export const veterinarianProfiles = pgTable(
  'veterinarian_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    veterinarianId: uuid('veterinarian_id')
      .references(() => veterinarians.id, { onDelete: 'set null' })
      .unique(),
    firebaseUid: text('firebase_uid').notNull().unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    qualification: text('qualification'),
    specialization: text('specialization').notNull().default('General Companion Medicine'),
    yearsExperience: integer('years_experience').notNull().default(0),
    licenseNumber: text('license_number'),
    clinicName: text('clinic_name'),
    clinicAddress: text('clinic_address'),
    city: text('city'),
    postalCode: text('postal_code'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    googlePlaceId: text('google_place_id'),
    geocodedAt: timestamp('geocoded_at', { withTimezone: true }),
    geocodeSource: text('geocode_source'),
    profilePhotoPath: text('profile_photo_path'),
    bio: text('bio'),
    consultationFeeCents: integer('consultation_fee_cents'),
    currency: text('currency').notNull().default('USD'),
    supportedCategories: jsonb('supported_categories')
      .$type<string[]>()
      .default([
        'Dogs',
        'Cats',
        'Birds',
        'Fish & Aquatic',
        'Rabbits',
        'Hamsters',
        'Other Small Mammals',
        'Reptiles',
        'Other Companion Animals',
      ])
      .notNull(),
    verificationStatus: text('verification_status').notNull().default('pending'),
    rejectionReason: text('rejection_reason'),
    infoRequestedReason: text('info_requested_reason'),
    reverificationRequired: boolean('reverification_required').notNull().default(false),
    verifiedByAdminUid: text('verified_by_admin_uid'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('vet_profiles_status_idx').on(table.verificationStatus),
    index('vet_profiles_city_idx').on(table.city),
    index('vet_profiles_spec_idx').on(table.specialization),
  ],
);

export const veterinarianDocuments = pgTable(
  'veterinarian_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    veterinarianProfileId: uuid('veterinarian_profile_id')
      .references(() => veterinarianProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    documentCategory: text('document_category').notNull(),
    documentName: text('document_name').notNull(),
    storagePath: text('storage_path').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('vet_documents_profile_idx').on(table.veterinarianProfileId),
    index('vet_documents_uid_idx').on(table.ownerFirebaseUid),
  ],
);

export const veterinarianAvailability = pgTable(
  'veterinarian_availability',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    veterinarianProfileId: uuid('veterinarian_profile_id')
      .references(() => veterinarianProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    vetFirebaseUid: text('vet_firebase_uid').notNull(),
    dayOfWeek: integer('day_of_week'),
    specificDate: date('specific_date', { mode: 'string' }),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    slotDurationMinutes: integer('slot_duration_minutes').notNull().default(30),
    timezone: text('timezone').notNull().default('UTC'),
    isAvailable: boolean('is_available').notNull().default(true),
    blockReason: text('block_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('vet_availability_profile_idx').on(table.veterinarianProfileId),
    index('vet_availability_day_idx').on(table.dayOfWeek, table.specificDate),
  ],
);

export const veterinarianPatientAccess = pgTable(
  'veterinarian_patient_access',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    veterinarianProfileId: uuid('veterinarian_profile_id')
      .references(() => veterinarianProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    vetFirebaseUid: text('vet_firebase_uid').notNull(),
    accessScope: text('access_scope').notNull().default('full_history'),
    grantedVia: text('granted_via').notNull().default('owner_explicit'),
    appointmentId: uuid('appointment_id'),
    isActive: boolean('is_active').notNull().default(true),
    grantedAt: timestamp('granted_at', { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('vet_patient_access_pet_vet_uidx').on(table.petId, table.veterinarianProfileId),
    index('vet_patient_access_pet_idx').on(table.petId, table.isActive),
    index('vet_patient_access_vet_idx').on(table.veterinarianProfileId, table.isActive),
    index('vet_patient_access_owner_idx').on(table.ownerFirebaseUid),
  ],
);

export const consultations = pgTable(
  'consultations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appointmentId: uuid('appointment_id').references(() => appointments.id, {
      onDelete: 'set null',
    }),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    veterinarianProfileId: uuid('veterinarian_profile_id')
      .references(() => veterinarianProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    vetFirebaseUid: text('vet_firebase_uid').notNull(),
    consultationDate: date('consultation_date', { mode: 'string' }).notNull(),
    symptomsReported: text('symptoms_reported'),
    clinicalObservations: text('clinical_observations').notNull(),
    examinationNotes: text('examination_notes'),
    diagnosis: text('diagnosis').notNull(),
    treatmentPlan: text('treatment_plan').notNull(),
    followUpRecommendations: text('follow_up_recommendations'),
    followUpDate: date('follow_up_date', { mode: 'string' }),
    attachedDocuments: jsonb('attached_documents')
      .$type<AttachedClinicalDocRef[]>()
      .default([])
      .notNull(),
    sharedWithOwner: boolean('shared_with_owner').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('consultations_pet_idx').on(table.petId),
    index('consultations_vet_idx').on(table.veterinarianProfileId),
    index('consultations_owner_idx').on(table.ownerFirebaseUid),
    index('consultations_followup_idx').on(table.followUpDate),
  ],
);

export const consultationNotes = pgTable(
  'consultation_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    consultationId: uuid('consultation_id')
      .references(() => consultations.id, { onDelete: 'cascade' })
      .notNull(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    veterinarianProfileId: uuid('veterinarian_profile_id')
      .references(() => veterinarianProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    authorFirebaseUid: text('author_firebase_uid').notNull(),
    noteType: text('note_type').notNull().default('clinical_addendum'),
    noteText: text('note_text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('consultation_notes_consultation_idx').on(table.consultationId)],
);

export const prescriptions = pgTable(
  'prescriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    consultationId: uuid('consultation_id').references(() => consultations.id, {
      onDelete: 'set null',
    }),
    appointmentId: uuid('appointment_id').references(() => appointments.id, {
      onDelete: 'set null',
    }),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    veterinarianProfileId: uuid('veterinarian_profile_id')
      .references(() => veterinarianProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    vetFirebaseUid: text('vet_firebase_uid').notNull(),
    medicationName: text('medication_name').notNull(),
    dosage: text('dosage').notNull(),
    frequency: text('frequency').notNull(),
    duration: text('duration').notNull(),
    specialInstructions: text('special_instructions'),
    documentStoragePath: text('document_storage_path'),
    documentName: text('document_name'),
    documentMimeType: text('document_mime_type'),
    sharedWithOwner: boolean('shared_with_owner').notNull().default(true),
    prescribedAt: timestamp('prescribed_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('prescriptions_pet_idx').on(table.petId),
    index('prescriptions_vet_idx').on(table.veterinarianProfileId),
    index('prescriptions_owner_idx').on(table.ownerFirebaseUid),
  ],
);

export const petWeightHistory = pgTable(
  'pet_weight_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    petId: uuid('pet_id')
      .references(() => pets.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    recordedByFirebaseUid: text('recorded_by_firebase_uid').notNull(),
    recordedByRole: text('recorded_by_role').notNull(),
    weightLabel: text('weight_label').notNull(),
    weightKg: numeric('weight_kg', { precision: 8, scale: 3 }),
    notes: text('notes'),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('pet_weight_history_pet_idx').on(table.petId)],
);

export const veterinarianReviews = pgTable(
  'veterinarian_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appointmentId: uuid('appointment_id')
      .references(() => appointments.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    veterinarianProfileId: uuid('veterinarian_profile_id')
      .references(() => veterinarianProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    petId: uuid('pet_id').references(() => pets.id, { onDelete: 'set null' }),
    rating: integer('rating').notNull(),
    reviewText: text('review_text'),
    vetResponse: text('vet_response'),
    vetRespondedAt: timestamp('vet_responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('vet_reviews_profile_idx').on(table.veterinarianProfileId)],
);

export const chatConversations = pgTable(
  'chat_conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    veterinarianProfileId: uuid('veterinarian_profile_id')
      .references(() => veterinarianProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    vetFirebaseUid: text('vet_firebase_uid').notNull(),
    petId: uuid('pet_id').references(() => pets.id, { onDelete: 'set null' }),
    appointmentId: uuid('appointment_id').references(() => appointments.id, {
      onDelete: 'set null',
    }),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('chat_conv_owner_vet_uidx').on(
      table.ownerFirebaseUid,
      table.veterinarianProfileId,
    ),
    index('chat_conv_owner_idx').on(table.ownerFirebaseUid),
    index('chat_conv_vet_idx').on(table.vetFirebaseUid),
  ],
);

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .references(() => chatConversations.id, { onDelete: 'cascade' })
      .notNull(),
    senderFirebaseUid: text('sender_firebase_uid').notNull(),
    senderRole: text('sender_role').notNull(),
    messageText: text('message_text').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('chat_messages_conv_idx').on(table.conversationId)],
);

export const medicalRecordAuditLogs = pgTable(
  'medical_record_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorFirebaseUid: text('actor_firebase_uid').notNull(),
    actorRole: text('actor_role').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    petId: uuid('pet_id').references(() => pets.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    summary: text('summary').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('medical_audit_pet_idx').on(table.petId),
    index('medical_audit_actor_idx').on(table.actorFirebaseUid),
    index('medical_audit_entity_idx').on(table.entityType, table.entityId),
  ],
);

// ============================================================================
// PHASE 7: PET BUSINESS MARKETPLACE TABLES
// ============================================================================

export const businessVerificationDocuments = pgTable(
  'business_verification_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    documentCategory: text('document_category').notNull(),
    documentName: text('document_name').notNull(),
    storagePath: text('storage_path').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('business_docs_business_idx').on(table.businessId),
    index('business_docs_uid_idx').on(table.ownerFirebaseUid),
  ],
);

export const businessAvailability = pgTable(
  'business_availability',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    serviceId: uuid('service_id').references(() => services.id, { onDelete: 'cascade' }),
    staffId: uuid('staff_id').references(() => businessStaff.id, { onDelete: 'cascade' }),
    dayOfWeek: integer('day_of_week'),
    specificDate: date('specific_date', { mode: 'string' }),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    slotDurationMinutes: integer('slot_duration_minutes').notNull().default(60),
    maxConcurrentBookings: integer('max_concurrent_bookings').notNull().default(1),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    isAvailable: boolean('is_available').notNull().default(true),
    blockReason: text('block_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('business_availability_biz_idx').on(table.businessId),
    index('business_availability_service_idx').on(table.serviceId),
    index('business_availability_staff_idx').on(table.staffId),
    index('business_availability_day_idx').on(table.dayOfWeek, table.specificDate),
  ],
);

export const businessCustomers = pgTable(
  'business_customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    customerUserId: uuid('customer_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    customerFirebaseUid: text('customer_firebase_uid').notNull(),
    notes: text('notes'),
    tags: jsonb('tags').$type<string[]>().default([]).notNull(),
    lastBookingAt: timestamp('last_booking_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('business_customers_biz_uid_uidx').on(
      table.businessId,
      table.customerFirebaseUid,
    ),
    index('business_customers_biz_idx').on(table.businessId),
  ],
);

export const businessChatConversations = pgTable(
  'business_chat_conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerFirebaseUid: text('owner_firebase_uid').notNull(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    businessFirebaseUid: text('business_firebase_uid').notNull(),
    petId: uuid('pet_id').references(() => pets.id, { onDelete: 'set null' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('biz_chat_conv_owner_biz_uidx').on(table.ownerFirebaseUid, table.businessId),
    index('biz_chat_conv_owner_idx').on(table.ownerFirebaseUid),
    index('biz_chat_conv_biz_idx').on(table.businessId),
  ],
);

export const businessChatMessages = pgTable(
  'business_chat_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .references(() => businessChatConversations.id, { onDelete: 'cascade' })
      .notNull(),
    senderFirebaseUid: text('sender_firebase_uid').notNull(),
    senderRole: text('sender_role').notNull(),
    messageText: text('message_text').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('biz_chat_messages_conv_idx').on(table.conversationId)],
);

export const businessAuditLogs = pgTable(
  'business_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorFirebaseUid: text('actor_firebase_uid').notNull(),
    actorRole: text('actor_role').notNull(),
    businessId: uuid('business_id').references(() => businesses.id, { onDelete: 'set null' }),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    summary: text('summary').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('business_audit_biz_idx').on(table.businessId),
    index('business_audit_entity_idx').on(table.entityType, table.entityId),
  ],
);

// ============================================================================
// PHASE 8: PLATFORM GOVERNANCE, AUDIT LOGS & ADMIN NOTIFICATIONS
// ============================================================================

export const platformAuditLogs = pgTable(
  'platform_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorFirebaseUid: text('actor_firebase_uid').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    affectedEntity: text('affected_entity').notNull(),
    entityId: text('entity_id').notNull(),
    summary: text('summary').notNull(),
    requestId: text('request_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('platform_audit_actor_idx').on(table.actorFirebaseUid),
    index('platform_audit_entity_idx').on(table.affectedEntity, table.entityId),
    index('platform_audit_action_idx').on(table.action),
    index('platform_audit_created_idx').on(table.createdAt),
  ],
);

export const userAccountHistory = pgTable(
  'user_account_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    targetUserId: uuid('target_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorFirebaseUid: text('actor_firebase_uid').notNull(),
    actorRole: text('actor_role').notNull(),
    previousRole: text('previous_role'),
    newRole: text('new_role'),
    previousStatus: text('previous_status'),
    newStatus: text('new_status'),
    reason: text('reason'),
    requestId: text('request_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('user_account_history_target_idx').on(table.targetUserId, table.createdAt),
  ],
);

export const notificationTemplates = pgTable(
  'notification_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    titleTemplate: text('title_template').notNull(),
    messageTemplate: text('message_template').notNull(),
    category: text('category').notNull().default('announcement'),
    defaultTargetScope: text('default_target_scope').notNull().default('all'),
    defaultTargetRole: text('default_target_role'),
    isActive: boolean('is_active').notNull().default(true),
    createdByUid: text('created_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('notification_templates_active_idx').on(table.isActive)],
);

export const notificationBroadcasts = pgTable(
  'notification_broadcasts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    templateId: uuid('template_id').references(() => notificationTemplates.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    category: text('category').notNull().default('announcement'),
    actionUrl: text('action_url'),
    targetScope: text('target_scope').notNull().default('all'),
    targetRole: text('target_role'),
    targetUserIds: jsonb('target_user_ids').$type<string[]>().default([]).notNull(),
    recipientCount: integer('recipient_count').notNull().default(0),
    deliveredCount: integer('delivered_count').notNull().default(0),
    deliveryStatus: text('delivery_status').notNull().default('sent'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdByUid: text('created_by_uid').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('notification_broadcasts_created_idx').on(table.createdAt)],
);

export const roleChangeRequests = pgTable(
  'role_change_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    firebaseUid: text('firebase_uid').notNull(),
    currentRole: userRoleEnum('current_role').notNull(),
    requestedRole: userRoleEnum('requested_role').notNull().default('veterinarian'),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    qualification: text('qualification'),
    specialization: text('specialization').notNull(),
    yearsExperience: integer('years_experience').notNull().default(0),
    licenseNumber: text('license_number').notNull(),
    clinicName: text('clinic_name').notNull(),
    clinicAddress: text('clinic_address'),
    city: text('city'),
    bio: text('bio'),
    status: text('status').notNull().default('pending'),
    reviewNotes: text('review_notes'),
    reviewedByAdminUid: text('reviewed_by_admin_uid'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('role_change_requests_user_idx').on(table.userId),
    index('role_change_requests_status_idx').on(table.status),
  ],
);

export const usersRelations = relations(users, ({ one, many }) => ({
  pets: many(pets),
  veterinarianProfile: one(veterinarians, {
    fields: [users.id],
    references: [veterinarians.userId],
  }),
  businesses: many(businesses),
  notifications: many(notifications),
}));

export const veterinariansRelations = relations(veterinarians, ({ one }) => ({
  user: one(users, {
    fields: [veterinarians.userId],
    references: [users.id],
  }),
  clinic: one(clinics, {
    fields: [veterinarians.clinicId],
    references: [clinics.id],
  }),
}));

export const businessesRelations = relations(businesses, ({ one, many }) => ({
  owner: one(users, {
    fields: [businesses.ownerId],
    references: [users.id],
  }),
  services: many(services),
}));

export type UserRecord = typeof users.$inferSelect;
export type UserRole = 'pet_owner' | 'veterinarian' | 'business_owner' | 'admin';
export type SpeciesRecord = typeof species.$inferSelect;
export type RoleChangeRequestRecord = typeof roleChangeRequests.$inferSelect;
