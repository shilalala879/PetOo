export type UserRole = 'pet_owner' | 'veterinarian' | 'business_owner' | 'admin';

export type AccountStatus = 'active' | 'pending_verification' | 'suspended';

export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'requires_info';

export interface UserProfile {
  id: string;
  firebaseUid: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: UserRole;
  approvedRoles?: UserRole[];
  emailVerified: boolean;
  accountStatus: AccountStatus;
  preferredLocale: string;
  createdAt: string;
  updatedAt: string;
}

export interface VeterinarianProfile {
  id: string;
  licenseNumber: string | null;
  specialization: string | null;
  yearsExperience: number | null;
  bio: string | null;
  verificationStatus: VerificationStatus;
  clinicName: string | null;
  clinicCity: string | null;
}

export interface BusinessProfile {
  id: string;
  ownerId: string;
  name: string;
  businessType: string;
  description: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  registrationNumber: string | null;
  verificationStatus: VerificationStatus;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  actionUrl: string | null;
  createdAt: string;
}

export interface VeterinarianRoleRequestItem {
  id: string;
  userId: string;
  firebaseUid: string;
  currentRole: UserRole;
  requestedRole: UserRole;
  fullName: string;
  email: string;
  phone: string | null;
  qualification: string | null;
  specialization: string;
  yearsExperience: number;
  licenseNumber: string;
  clinicName: string;
  clinicAddress: string | null;
  city: string | null;
  bio: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes: string | null;
  reviewedByAdminUid: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthMeResponse {
  user: UserProfile;
  veterinarianProfile: VeterinarianProfile | null;
  businessProfile: BusinessProfile | null;
  businessStaffMembership?: {
    businessId: string;
    businessName: string;
    role: BusinessStaffRole;
  } | null;
  pendingVetRoleRequest?: VeterinarianRoleRequestItem | null;
  notifications: NotificationItem[];
}

export interface SpeciesItem {
  id: number;
  slug: string;
  name: string;
  category: string;
  careDomain: string;
  description: string;
  isActive: boolean;
  metadataSchema: Record<string, unknown>;
}

export interface DashboardOverviewData {
  speciesCount: number;
  petCount?: number;
  totalUsers?: number;
  pendingVetVerifications?: number;
  pendingBusinessVerifications?: number;
  totalInquiries?: number;
}

// ============================================================================
// PHASE 2: PET MANAGEMENT SYSTEM TYPES
// ============================================================================

export const ANIMAL_CATEGORIES = [
  'Dogs',
  'Cats',
  'Birds',
  'Fish & Aquatic',
  'Rabbits',
  'Hamsters',
  'Other Small Mammals',
  'Reptiles',
  'Other Companion Animals',
] as const;

export const PET_STATUS_OPTIONS = [
  'Active',
  'In Treatment',
  'Recovering',
  'Rehomed',
  'Deceased',
] as const;

export type PetStatus = (typeof PET_STATUS_OPTIONS)[number];

export interface PetSpeciesCareHints {
  supportsMicrochip: boolean;
  supportsSterilization: boolean;
  weightUnit: string;
  activityLabel: string;
  habitatHint?: string;
}

export interface PetSpeciesCatalogItem {
  id: string;
  category: string;
  speciesName: string;
  defaultBreeds: string[];
  careHints: PetSpeciesCareHints;
  isCustom: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface PetPhotoRecord {
  id: string;
  petId: string;
  ownerFirebaseUid: string;
  storagePath: string;
  mimeType: string;
  byteSize: number;
  isPrimary: boolean;
  signedUrl: string;
  createdAt: string;
}

export interface PetDocumentRecord {
  id: string;
  petId: string;
  ownerFirebaseUid: string;
  documentName: string;
  documentType: string;
  storagePath: string;
  mimeType: string;
  byteSize: number;
  signedUrl: string;
  createdAt: string;
}

export interface PetRecord {
  id: string;
  ownerId: string;
  ownerFirebaseUid: string;
  name: string;
  category: string;
  species: string;
  breed: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  approximateAge: string | null;
  color: string | null;
  weight: string | null;
  microchipId: string | null;
  acquisitionType: string | null;
  acquisitionDate: string | null;
  previousOwnerInfo: string | null;
  foodPreferences: string | null;
  dietaryRestrictions: string | null;
  allergies: string | null;
  specialCareRequirements: string | null;
  activityLevel: string | null;
  description: string | null;
  sterilizationStatus: string | null;
  emergencyContact: string | null;
  petStatus: PetStatus;
  primaryPhotoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PetsListResponse {
  pets: PetRecord[];
  summary: {
    totalPets: number;
    categoryCounts: Record<string, number>;
    recentPets: PetRecord[];
  };
}

export interface PetDetailResponse {
  pet: PetRecord;
  photos: PetPhotoRecord[];
  documents: PetDocumentRecord[];
}

// ============================================================================
// PHASE 3: SMART CARE PLANNER TYPES
// ============================================================================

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

export type CareTaskCategory = (typeof CARE_TASK_CATEGORIES)[number];

export const CARE_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;
export type CarePriority = (typeof CARE_PRIORITIES)[number];

export const REPEAT_FREQUENCIES = [
  'daily',
  'weekly',
  'monthly',
  'custom_interval',
  'weekdays',
] as const;
export type RepeatFrequency = (typeof REPEAT_FREQUENCIES)[number];

export interface CareRepeatRule {
  intervalDays?: number;
  weekdays?: number[];
  dayOfMonth?: number;
}

export interface CareReminderItem {
  id: string;
  taskId: string;
  ownerFirebaseUid: string;
  reminderTime: string;
  notificationEnabled: boolean;
  reminderStatus: 'pending' | 'dismissed' | 'completed' | 'disabled';
  channel: 'in_app' | 'push' | 'email';
  createdAt: string;
  updatedAt: string;
}

export interface CareCompletionItem {
  id: string;
  taskId: string;
  petId: string;
  ownerFirebaseUid: string;
  completedAt: string;
  notes: string | null;
  taskTitle?: string;
  taskType?: string;
  petName?: string;
  petCategory?: string;
}

export interface CareTaskItem {
  id: string;
  petId: string;
  petName: string;
  petCategory: string;
  petSpecies: string;
  petPhotoUrl: string | null;
  ownerFirebaseUid: string;
  title: string;
  description: string | null;
  taskType: string;
  scheduledDate: string;
  scheduledTime: string | null;
  timezone: string;
  priority: CarePriority;
  status: 'pending' | 'completed';
  isOverdue: boolean;
  scheduleId: string | null;
  reminder: CareReminderItem | null;
  latestCompletion: CareCompletionItem | null;
  createdAt: string;
  updatedAt: string;
}

export interface CareScheduleItem {
  id: string;
  petId: string;
  petName: string;
  petCategory: string;
  petSpecies: string;
  ownerFirebaseUid: string;
  taskType: string;
  title: string;
  description: string | null;
  scheduledTime: string | null;
  priority: CarePriority;
  repeatFrequency: RepeatFrequency;
  repeatRule: CareRepeatRule;
  startDate: string;
  endDate: string | null;
  timezone: string;
  isActive: boolean;
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  createdAt: string;
  updatedAt: string;
}

export interface CareTemplateItem {
  id: string;
  speciesCategory: string;
  speciesName: string;
  taskType: string;
  title: string;
  description: string | null;
  defaultPriority: CarePriority;
  suggestedFrequency: RepeatFrequency | null;
  isCustom: boolean;
  ownerFirebaseUid: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface CareReminderOverviewItem extends CareReminderItem {
  taskTitle: string;
  taskType: string;
  scheduledDate: string;
  scheduledTime: string | null;
  timezone: string;
  taskStatus: 'pending' | 'completed';
  petId: string;
  petName: string;
  petCategory: string;
  isOverdue: boolean;
}

export interface CarePlannerDashboardResponse {
  todayDate: string;
  timezone: string;
  tasks: CareTaskItem[];
  schedules: CareScheduleItem[];
  reminders: CareReminderOverviewItem[];
  completions: CareCompletionItem[];
  summary: {
    todayCount: number;
    todayCompletedCount: number;
    upcomingCount: number;
    pendingCount: number;
    completedCount: number;
    overdueCount: number;
    activeSchedulesCount: number;
    dueRemindersCount: number;
  };
}

// ============================================================================
// PHASE 5: PETOO AI ASSISTANT TYPES
// ============================================================================

export interface AiContextSummary {
  mode?: 'pet' | 'general';
  petId?: string | null;
  petName?: string | null;
  petCategory?: string | null;
  petSpecies?: string | null;
  sourcesUsed?: string[];
  hasVetRecords?: boolean;
  hasOwnerNotes?: boolean;
}

export interface AiConversationItem {
  id: string;
  ownerFirebaseUid: string;
  petId: string | null;
  conversationTitle: string;
  petName: string | null;
  petCategory: string | null;
  petSpecies: string | null;
  messageCount: number;
  lastMessagePreview: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessageItem {
  id: string;
  conversationId: string;
  ownerFirebaseUid: string;
  role: 'user' | 'assistant';
  messageContent: string;
  contextSummary: AiContextSummary;
  createdAt: string;
}

export interface AiConversationDetailResponse {
  conversation: AiConversationItem;
  messages: AiMessageItem[];
}

export interface AiChatResponse {
  conversation: AiConversationItem;
  userMessage: AiMessageItem;
  assistantMessage: AiMessageItem;
  contextSummary: AiContextSummary;
}

// ============================================================================
// PHASE 6: VETERINARIAN PORTAL TYPES
// ============================================================================

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'rescheduled'
  | 'completed'
  | 'cancelled'
  | 'rejected';

export interface VetCredentialDocumentItem {
  id: string;
  documentCategory: 'qualification' | 'license' | 'profile_photo' | 'other';
  documentName: string;
  mimeType: string;
  byteSize: number;
  signedUrl: string;
  createdAt: string;
}

export interface VetPortalProfile {
  id: string;
  userId: string;
  veterinarianId: string | null;
  firebaseUid: string;
  fullName: string;
  email: string;
  phone: string | null;
  qualification: string | null;
  specialization: string;
  yearsExperience: number;
  licenseNumber: string | null;
  clinicName: string | null;
  clinicAddress: string | null;
  city: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googlePlaceId?: string | null;
  geocodedAt?: string | null;
  geocodeSource?: string | null;
  profilePhotoUrl: string | null;
  bio: string | null;
  consultationFeeCents: number | null;
  currency: string;
  supportedCategories: string[];
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  infoRequestedReason?: string | null;
  reverificationRequired?: boolean;
  accountStatus?: AccountStatus;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  documents?: VetCredentialDocumentItem[];
  averageRating?: number | null;
  reviewCount?: number;
  availabilityRulesCount?: number;
}

export interface VetVerificationHistoryItem {
  id: string;
  actorFirebaseUid: string;
  actorRole: string;
  action: string;
  summary: string;
  createdAt: string;
}

export interface VetAvailabilitySlot {
  id: string;
  veterinarianProfileId: string;
  dayOfWeek: number | null;
  specificDate: string | null;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  timezone: string;
  isAvailable: boolean;
  blockReason?: string | null;
}

export interface PortalAppointmentItem {
  id: string;
  petId: string;
  petName: string;
  petCategory: string;
  petSpecies: string;
  petBreed: string | null;
  petPhotoUrl: string | null;
  ownerFirebaseUid: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string | null;
  veterinarianProfileId: string;
  vetName: string;
  vetClinicName: string | null;
  vetCity: string | null;
  vetSpecialization: string | null;
  vetPhotoUrl: string | null;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  reason: string;
  status: AppointmentStatus;
  ownerNotes: string | null;
  vetNotes: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  rescheduleReason?: string | null;
  followUpRecommendedDate: string | null;
  hasReview: boolean;
  reviewRating: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface VetDashboardData {
  profile: VetPortalProfile;
  stats: {
    totalAssignedPatients: number;
    todayAppointmentsCount?: number;
    upcomingAppointmentsCount: number;
    pendingRequestsCount: number;
    completedConsultationsCount: number;
    followUpAppointmentsCount: number;
    availabilitySlotsCount: number;
  };
  todaysSchedule?: PortalAppointmentItem[];
  upcomingAppointments: PortalAppointmentItem[];
  pendingRequests: PortalAppointmentItem[];
  recentConsultations: Array<{
    id: string;
    petId: string;
    petName: string;
    petSpecies: string;
    consultationDate: string;
    diagnosis: string;
    followUpDate: string | null;
  }>;
  recentActivity: Array<{
    id: string;
    type: 'appointment' | 'consultation';
    title: string;
    subtitle: string;
    timestamp: string;
  }>;
  analytics?: {
    statusBreakdown: {
      requested: number;
      confirmed: number;
      rescheduled: number;
      completed: number;
      cancelledOrRejected: number;
    };
    weeklyActivity: Array<{
      date: string;
      label: string;
      appointmentsCount: number;
      consultationsCount: number;
    }>;
    speciesBreakdown: Array<{
      category: string;
      count: number;
    }>;
  };
  notifications: NotificationItem[];
}

export interface VetAuthorizedPatientSummary {
  petId: string;
  name: string;
  category: string;
  species: string;
  breed: string | null;
  gender: string | null;
  approximateAge: string | null;
  dateOfBirth: string | null;
  weight: string | null;
  allergies: string | null;
  dietaryRestrictions: string | null;
  petStatus: string;
  photoUrl: string | null;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string | null;
  ownerFirebaseUid: string;
  accessScope: 'full_history' | 'appointment_limited';
  grantedAt: string;
  lastConsultationDate: string | null;
}

export interface ClinicalAttachmentItem {
  documentName: string;
  storagePath: string;
  mimeType: string;
  byteSize: number;
  signedUrl: string;
}

export interface ConsultationNoteItem {
  id: string;
  noteType: string;
  noteText: string;
  authorFirebaseUid?: string;
  createdAt: string;
}

export interface ConsultationRecordItem {
  id: string;
  appointmentId?: string | null;
  petId: string;
  petName?: string;
  petCategory?: string;
  petSpecies?: string;
  veterinarianProfileId?: string;
  vetName?: string;
  clinicName?: string | null;
  consultationDate: string;
  symptomsReported: string | null;
  clinicalObservations: string;
  examinationNotes: string | null;
  diagnosis: string;
  treatmentPlan: string;
  followUpRecommendations: string | null;
  followUpDate: string | null;
  attachedDocuments: ClinicalAttachmentItem[];
  sharedWithOwner?: boolean;
  notes: ConsultationNoteItem[];
  source?: 'veterinarian';
  createdAt: string;
}

export interface PrescriptionRecordItem {
  id: string;
  consultationId?: string | null;
  appointmentId?: string | null;
  petId: string;
  petName?: string;
  petSpecies?: string;
  petCategory?: string;
  veterinarianProfileId?: string;
  vetName?: string;
  clinicName?: string | null;
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string;
  specialInstructions: string | null;
  documentName: string | null;
  documentMimeType: string | null;
  documentSignedUrl: string | null;
  sharedWithOwner?: boolean;
  source?: 'veterinarian';
  prescribedAt: string;
}

export interface WeightHistoryEntry {
  id: string;
  petId?: string;
  petName?: string;
  weightLabel: string;
  weightKg: string | null;
  notes: string | null;
  recordedByRole: 'pet_owner' | 'veterinarian';
  recordedAt: string;
}

export interface VetAuthorizedPatientChart {
  accessScope: 'full_history' | 'appointment_limited';
  pet: {
    id: string;
    name: string;
    category: string;
    species: string;
    breed: string | null;
    gender: string | null;
    dateOfBirth: string | null;
    approximateAge: string | null;
    color: string | null;
    weight: string | null;
    microchipId: string | null;
    foodPreferences: string | null;
    dietaryRestrictions: string | null;
    allergies: string | null;
    specialCareRequirements: string | null;
    activityLevel: string | null;
    description: string | null;
    sterilizationStatus: string | null;
    emergencyContact: string | null;
    petStatus: string;
    primaryPhotoUrl: string | null;
  };
  ownerContact: {
    fullName: string;
    email: string;
    phone: string | null;
    firebaseUid: string;
  } | null;
  documents: Array<{
    id: string;
    documentName: string;
    documentType: string;
    mimeType: string;
    byteSize: number;
    signedUrl: string;
    createdAt: string;
  }>;
  weightHistory: WeightHistoryEntry[];
  healthRecords: Array<{
    id: string;
    recordType: string;
    title: string;
    diagnosis: string | null;
    treatmentNotes: string | null;
    source: 'veterinarian' | 'pet_owner';
    recordedAt: string;
  }>;
  vaccinations: Array<{
    id: string;
    consultationId?: string | null;
    vaccineName: string;
    batchNumber: string | null;
    administeredDate: string;
    nextDueDate: string | null;
    notes: string | null;
    vetName?: string | null;
    source: 'veterinarian' | 'pet_owner';
    createdAt: string;
  }>;
  consultations: ConsultationRecordItem[];
  prescriptions: PrescriptionRecordItem[];
  previousVisits: Array<{
    id: string;
    appointmentDate: string;
    startTime: string;
    reason: string;
    status: string;
    vetNotes: string | null;
  }>;
}

export interface VetReviewItem {
  id: string;
  appointmentId: string;
  ownerName: string;
  petName?: string | null;
  rating: number;
  reviewText: string | null;
  vetResponse: string | null;
  vetRespondedAt: string | null;
  createdAt: string;
}

export interface ChatConversationItem {
  id: string;
  ownerFirebaseUid: string;
  ownerName: string;
  veterinarianProfileId: string;
  vetName: string;
  vetClinicName: string | null;
  vetPhotoUrl: string | null;
  petId: string | null;
  petName: string | null;
  appointmentId: string | null;
  lastMessagePreview: string | null;
  lastMessageAt: string;
  unreadCount: number;
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  senderFirebaseUid: string;
  senderRole: 'pet_owner' | 'veterinarian';
  messageText: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface PatientAccessGrantItem {
  id: string;
  petId: string;
  petName: string;
  petSpecies: string;
  veterinarianProfileId: string;
  vetName: string;
  clinicName: string | null;
  specialization: string | null;
  accessScope: 'full_history' | 'appointment_limited';
  grantedVia: 'owner_explicit' | 'appointment';
  isActive: boolean;
  grantedAt: string;
  revokedAt: string | null;
}

export interface OwnerHealthOverviewResponse {
  consultations: ConsultationRecordItem[];
  prescriptions: PrescriptionRecordItem[];
  ownerObservations: Array<{
    id: string;
    petId: string;
    petName: string;
    recordType: string;
    title: string;
    diagnosis: string | null;
    treatmentNotes: string | null;
    source: 'pet_owner';
    recordedAt: string;
  }>;
  vaccinations: Array<{
    id: string;
    petId: string;
    petName: string;
    consultationId?: string | null;
    vaccineName: string;
    batchNumber: string | null;
    administeredDate: string;
    nextDueDate: string | null;
    notes: string | null;
    vetName?: string | null;
    source: 'veterinarian' | 'pet_owner';
  }>;
  weightHistory: WeightHistoryEntry[];
}

// ============================================================================
// PHASE 7: PET BUSINESS MARKETPLACE TYPES
// ============================================================================

export type MarketplaceBookingStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'rescheduled'
  | 'completed';

export type BusinessStaffRole = 'business_owner' | 'business_manager' | 'service_staff';

export interface BusinessOperatingHoursEntry {
  open: string;
  close: string;
  closed?: boolean;
}

export interface BusinessCategoryItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageKey: string;
  displayOrder: number;
  isActive: boolean;
}

export interface BusinessVerificationDocItem {
  id: string;
  businessId: string;
  documentCategory: string;
  documentName: string;
  mimeType: string;
  byteSize: number;
  signedUrl: string | null;
  createdAt: string;
}

export interface BusinessPortalProfile {
  id: string;
  ownerId: string;
  firebaseUid: string | null;
  name: string;
  businessType: string;
  description: string | null;
  address: string | null;
  city: string | null;
  location: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googlePlaceId?: string | null;
  geocodedAt?: string | null;
  geocodeSource?: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  registrationNumber: string | null;
  logoPath: string | null;
  logoUrl: string | null;
  coverPhotoPath: string | null;
  coverPhotoUrl: string | null;
  galleryPaths: string[];
  galleryUrls: string[];
  operatingHours: Record<string, BusinessOperatingHoursEntry>;
  supportedSpecies: string[];
  timezone: string;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  infoRequestedReason: string | null;
  reverificationRequired: boolean;
  isSuspended: boolean;
  suspendedReason: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessServiceItem {
  id: string;
  businessId: string;
  categoryId: string | null;
  name: string;
  category: string;
  description: string | null;
  durationMinutes: number;
  priceCents: number;
  currency: string;
  supportedSpeciesSlugs: string[];
  primaryImagePath: string | null;
  primaryImageUrl: string | null;
  imagePaths: string[];
  imageUrls: string[];
  serviceLocation: string;
  bookingPolicy: string | null;
  isActive: boolean;
  isArchived: boolean;
  isReported: boolean;
  reportedReason: string | null;
  createdAt: string;
  updatedAt: string;
  bookingCount?: number;
  business?: {
    id: string;
    name: string;
    businessType: string;
    city: string | null;
    location: string | null;
    logoUrl: string | null;
    verificationStatus: VerificationStatus;
    averageRating: number | null;
    reviewCount: number;
  };
}

export interface BusinessStaffItem {
  id: string;
  businessId: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: BusinessStaffRole;
  specialization: string | null;
  availabilitySummary: string | null;
  isActive: boolean;
  totalAssignedBookings?: number;
  completedAssignedBookings?: number;
  upcomingAssignedBookings?: number;
  createdAt: string;
}

export interface BusinessAvailabilityRule {
  id: string;
  businessId: string;
  serviceId: string | null;
  serviceName?: string | null;
  staffId: string | null;
  staffName?: string | null;
  dayOfWeek: number | null;
  specificDate: string | null;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  maxConcurrentBookings: number;
  timezone: string;
  isAvailable: boolean;
  blockReason: string | null;
}

export interface BusinessBookingItem {
  id: string;
  serviceId: string;
  serviceName: string;
  serviceCategory?: string | null;
  durationMinutes?: number;
  businessId: string;
  businessName?: string;
  businessCity?: string | null;
  customerId: string;
  customerFirebaseUid?: string | null;
  customerName?: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  petId: string | null;
  petName?: string | null;
  petSpecies?: string | null;
  pet?: {
    id: string;
    name: string;
    category: string;
    species: string;
    breed: string | null;
    allergies: string | null;
    specialCareRequirements: string | null;
  } | null;
  staffId: string | null;
  staffName?: string | null;
  bookingDate: string | null;
  startTime: string | null;
  endTime: string | null;
  timezone: string;
  scheduledAt: string;
  status: MarketplaceBookingStatus;
  totalPriceCents: number;
  currency: string;
  paymentStatus: string;
  serviceLocation: string | null;
  ownerNotes: string | null;
  businessNotes: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  rescheduleReason: string | null;
  bookingPolicy?: string | null;
  hasReview?: boolean;
  attachmentPaths?: Array<{
    name: string;
    storagePath: string;
    mimeType: string;
    byteSize: number;
  }>;
  attachments?: Array<{
    name: string;
    storagePath: string;
    mimeType: string;
    byteSize: number;
    signedUrl: string | null;
  }>;
  createdAt: string;
}

export interface BusinessCustomerItem {
  customerUserId: string;
  customerFirebaseUid: string;
  fullName: string;
  email: string;
  phone: string | null;
  notes: string;
  tags: string[];
  totalBookings: number;
  completedBookings: number;
  lastBookingAt: string | null;
  pets: Array<{
    id: string;
    name: string;
    category: string;
    species: string;
    breed: string | null;
    allergies: string | null;
    specialCareRequirements: string | null;
  }>;
  bookingHistory: Array<{
    id: string;
    serviceName: string;
    petName: string | null;
    status: MarketplaceBookingStatus;
    bookingDate: string | null;
    startTime: string | null;
    totalPriceCents: number;
    currency: string;
    scheduledAt: string;
  }>;
}

export interface BusinessReviewItem {
  id: string;
  bookingId: string | null;
  businessId: string | null;
  businessName?: string;
  serviceId: string | null;
  serviceName: string | null;
  authorId: string;
  authorName: string;
  rating: number;
  comment: string | null;
  businessResponse: string | null;
  businessRespondedAt: string | null;
  moderationStatus: 'published' | 'reported' | 'hidden';
  reportReason: string | null;
  createdAt: string;
}

export interface BusinessDashboardOverviewResponse {
  business: BusinessPortalProfile;
  memberRole: BusinessStaffRole;
  metrics: {
    totalBookings: number;
    pendingBookings: number;
    confirmedBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    totalCustomers: number;
    activeServicesCount: number;
    publishedServicesCount: number;
    activeStaffCount: number;
    averageRating: number | null;
    reviewCount: number;
  };
  paymentSummary: {
    onlinePaymentsEnabled: boolean;
    paidBookingsCount: number;
    recordedRevenueCents: number;
    currency: string;
    notice: string | null;
  };
  popularServices: Array<{
    id: string;
    name: string;
    category: string;
    priceCents: number;
    currency: string;
    isActive: boolean;
    bookingCount: number;
  }>;
  upcomingAppointments: BusinessBookingItem[];
  recentReviews: BusinessReviewItem[];
  recentActivity: Array<{
    id: string;
    action: string;
    summary: string;
    createdAt: string;
  }>;
}

export interface MarketplaceBusinessListing extends BusinessPortalProfile {
  publishedServiceCount: number;
  serviceCategories: string[];
  minPriceCents: number | null;
  maxPriceCents: number | null;
  currency: string;
  averageRating: number | null;
  reviewCount: number;
}

export interface MarketplaceBusinessProfileDetail {
  business: BusinessPortalProfile;
  services: BusinessServiceItem[];
  reviews: BusinessReviewItem[];
  ratingSummary: {
    averageRating: number | null;
    reviewCount: number;
  };
  staff: Array<{
    id: string;
    fullName: string;
    role: BusinessStaffRole;
    specialization: string | null;
    availabilitySummary: string | null;
  }>;
  availabilitySummary: BusinessAvailabilityRule[];
}

export interface BusinessChatConversationItem {
  id: string;
  ownerFirebaseUid: string;
  businessId: string;
  counterpartName: string;
  unreadCount: number;
  lastMessageText: string | null;
  lastMessageAt: string;
}

export interface BusinessChatMessageItem {
  id: string;
  conversationId: string;
  senderFirebaseUid: string;
  senderRole: 'pet_owner' | 'business';
  messageText: string;
  isRead: boolean;
  createdAt: string;
}

export interface AdminMarketplaceBusinessRow extends BusinessPortalProfile {
  ownerName: string;
  ownerEmail: string;
  ownerAccountStatus: AccountStatus;
  documents: BusinessVerificationDocItem[];
  serviceCount: number;
  bookingCount: number;
}

// ============================================================================
// PHASE 8: ADMIN, PLATFORM GOVERNANCE, ANALYTICS & SETTINGS TYPES
// ============================================================================

export type AdminAnalyticsRange = '7d' | '30d' | '90d' | 'all';

export interface AdminOverviewMetrics {
  totalUsers: number;
  activeUsersCount: number;
  suspendedUsersCount: number;
  petOwnersCount: number;
  veterinariansCount: number;
  businessesCount: number;
  adminsCount: number;
  registeredPetsCount: number;
  vetAppointmentsCount: number;
  marketplaceBookingsCount: number;
  totalAppointments: number;
  pendingVetVerifications: number;
  verifiedVetsCount: number;
  pendingBusinessVerifications: number;
  verifiedBusinessesCount: number;
  marketplaceServicesCount: number;
  publishedServicesCount: number;
  reportedServicesCount: number;
  activeSpeciesCount: number;
  totalSpeciesCatalogCount: number;
  totalInquiries: number;
  totalBroadcastsSent: number;
}

export interface AdminRoleDistributionItem {
  role: UserRole;
  count: number;
  percentage: number;
}

export interface AdminSpeciesBreakdownItem {
  category: string;
  count: number;
}

export interface AdminPlatformAuditLogItem {
  id: string;
  actorUserId?: string | null;
  actorFirebaseUid: string;
  actorRole: string;
  action: string;
  affectedEntity: string;
  entityId: string;
  summary: string;
  requestId: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AdminFullOverviewResponse {
  metrics: AdminOverviewMetrics;
  roleDistribution: AdminRoleDistributionItem[];
  speciesBreakdown: AdminSpeciesBreakdownItem[];
  recentActivity: AdminPlatformAuditLogItem[];
}

export interface AdminUserAccountHistoryItem {
  id: string;
  actorFirebaseUid: string;
  actorRole: string;
  previousRole: string;
  newRole: string;
  previousStatus: string;
  newStatus: string;
  reason: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface AdminUserDetailResponse {
  user: UserProfile;
  activitySummary: {
    petsCount: number;
    pets: Array<{
      id: string;
      name: string;
      category: string;
      species: string;
      petStatus: string;
    }>;
    appointmentsCount: number;
    marketplaceBookingsCount: number;
    unreadNotificationsCount: number;
    veterinarianProfile: {
      id: string;
      clinicName: string | null;
      specialization: string | null;
      verificationStatus: VerificationStatus;
    } | null;
    businessProfile: {
      id: string;
      name: string;
      businessType: string;
      verificationStatus: VerificationStatus;
      isSuspended: boolean;
    } | null;
  };
  statusHistory: AdminUserAccountHistoryItem[];
}

export interface AdminPlatformSpeciesItem extends SpeciesItem {
  imageStoragePath: string | null;
  imageUrl: string | null;
  registeredPetsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPetSpeciesCatalogItem extends PetSpeciesCatalogItem {
  registeredPetsCount: number;
}

export interface AdminSpeciesCatalogResponse {
  species: AdminPlatformSpeciesItem[];
  petSpeciesCatalog: AdminPetSpeciesCatalogItem[];
}

export interface AdminAnalyticsTimeSeriesPoint {
  period: string;
  userRegistrations: number;
  petRegistrations: number;
  vetAppointments: number;
  marketplaceBookings: number;
}

export interface AdminPlatformAnalyticsResponse {
  range: AdminAnalyticsRange;
  generatedAt: string;
  summary: {
    newUsersInRange: number;
    newPetsInRange: number;
    vetAppointmentsInRange: number;
    marketplaceBookingsInRange: number;
    consultationsInRange: number;
    totalUsersAllTime: number;
    totalPetsAllTime: number;
  };
  timeSeries: AdminAnalyticsTimeSeriesPoint[];
  roleDistribution: AdminRoleDistributionItem[];
  speciesDistribution: AdminSpeciesBreakdownItem[];
  vetActivity: {
    totalProfiles: number;
    verifiedCount: number;
    pendingCount: number;
    appointmentsInRange: number;
    completedAppointmentsInRange: number;
    consultationsInRange: number;
  };
  businessActivity: {
    totalBusinesses: number;
    verifiedActiveCount: number;
    pendingCount: number;
    activeServicesCount: number;
    bookingsInRange: number;
    completedBookingsInRange: number;
    confirmedOrCompletedGrossCents: number | null;
    paidSettlementCount: number;
  };
  servicePopularity: Array<{
    serviceId: string;
    title: string;
    category: string;
    bookingsCount: number;
    completedCount: number;
  }>;
  dataNotes: string[];
}

export interface AdminNotificationTemplateItem {
  id: string;
  slug: string;
  name: string;
  titleTemplate: string;
  messageTemplate: string;
  category: string;
  defaultTargetScope: 'all' | 'role' | 'users';
  defaultTargetRole: UserRole | null;
  isActive: boolean;
  createdByUid?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminNotificationBroadcastItem {
  id: string;
  templateId: string | null;
  title: string;
  message: string;
  category: string;
  actionUrl: string | null;
  targetScope: 'all' | 'role' | 'users';
  targetRole: UserRole | null;
  targetUserIds: string[];
  recipientCount: number;
  deliveredCount: number;
  deliveryStatus: string;
  createdByUserId?: string | null;
  createdByUid: string;
  createdAt: string;
}

export interface PlatformAppBrandingSetting {
  appName: string;
  tagline: string;
  supportEmail: string;
  logoStoragePath: string | null;
  logoUrl: string | null;
}

export interface PlatformMaintenanceModeSetting {
  enabled: boolean;
  message: string;
  updatedAt: string | null;
}

export interface PlatformNotificationConfigSetting {
  announcementsEnabled: boolean;
  careRemindersEnabled: boolean;
  vetVerificationAlertsEnabled: boolean;
  businessVerificationAlertsEnabled: boolean;
  defaultCategory: string;
}

export interface PlatformOperationalConfigSetting {
  allowCustomPetSpecies: boolean;
  allowPublicRegistration: boolean;
  requireVetVerificationBeforePractice: boolean;
  requireBusinessVerificationBeforeListing: boolean;
  defaultCurrency: string;
}

export interface AdminSystemHealthStatus {
  environment: string;
  database: {
    mode: string;
    configured: boolean;
    connected: boolean;
    sslEnabled: boolean;
  };
  storage: {
    mode: string;
    configured: boolean;
    connected: boolean;
    bucket: string;
    privateBucket: boolean | null;
  };
  integrations: {
    firebaseAuthConfigured: boolean;
    geminiApiConfigured: boolean;
    mediaSigningConfigured: boolean;
    adminBootstrapConfigured: boolean;
  };
  activeAdminsCount: number;
  checkedAt: string;
}

export interface AdminPlatformSettingsResponse {
  settings: {
    appBranding: PlatformAppBrandingSetting;
    maintenanceMode: PlatformMaintenanceModeSetting;
    notificationConfig: PlatformNotificationConfigSetting;
    platformConfig: PlatformOperationalConfigSetting;
  };
  systemHealth: AdminSystemHealthStatus;
}

export interface PublicPlatformConfig {
  appName: string;
  tagline: string;
  supportEmail: string;
  logoUrl: string | null;
  maintenanceMode: {
    enabled: boolean;
    message: string;
  };
  allowPublicRegistration: boolean;
  defaultCurrency: string;
}

// ============================================================================
// SMART NEARBY VETERINARIAN & PET SERVICE DISCOVERY TYPES
// ============================================================================

export type DiscoveryVerificationTier =
  | 'petoo_verified'
  | 'petoo_registered'
  | 'external_maps';

export type DiscoveryEntityKind = 'veterinarian' | 'business' | 'external_place';

export type DiscoveryCategoryKey =
  | 'all'
  | 'veterinary_clinic'
  | 'pet_hospital'
  | 'grooming'
  | 'boarding'
  | 'daycare'
  | 'training'
  | 'sitting'
  | 'transport'
  | 'walking'
  | 'pet_shop'
  | 'other';

export interface DiscoveryPhotoAttribution {
  displayName: string;
  uri: string | null;
}

export interface DiscoveryProviderServiceSummary {
  id: string;
  name: string;
  category: string;
  priceCents: number;
  currency: string;
  durationMinutes: number;
}

export interface DiscoveryProviderItem {
  id: string;
  entityKind: DiscoveryEntityKind;
  source: 'petoo_db' | 'google_places';
  verificationTier: DiscoveryVerificationTier;
  petooVerificationStatus: VerificationStatus | 'external_unverified';
  isPetooVerified: boolean;
  isPetooRegistered: boolean;
  isBookableOnPetoo: boolean;
  internalRecordId: string | null;
  googlePlaceId: string | null;
  name: string;
  clinicName?: string | null;
  specialization?: string | null;
  qualification?: string | null;
  yearsExperience?: number | null;
  categoryKey: Exclude<DiscoveryCategoryKey, 'all'>;
  categoryLabel: string;
  address: string | null;
  city: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  hasValidCoordinates: boolean;
  averageRating: number | null;
  reviewCount: number | null;
  openNow: boolean | null;
  openingHoursSummary: string | null;
  weekdayDescriptions: string[] | null;
  operatingHours?: Record<string, BusinessOperatingHoursEntry> | null;
  phone: string | null;
  website: string | null;
  googleMapsUri: string | null;
  directionsUrl: string | null;
  photoUrl: string | null;
  photoAttributions: DiscoveryPhotoAttribution[];
  supportedSpecies: string[];
  consultationFeeCents?: number | null;
  minPriceCents?: number | null;
  currency?: string;
  servicesPreview?: DiscoveryProviderServiceSummary[];
  description: string | null;
  dataSourceLabel: string;
  lastUpdatedAt: string | null;
}

export interface DiscoveryLocationResult {
  formattedAddress: string;
  city: string | null;
  postalCode: string | null;
  latitude: number;
  longitude: number;
  placeId: string | null;
  granularity: string | null;
}

export interface DiscoveryNearbyResponse {
  center: {
    lat: number;
    lng: number;
    label: string | null;
    approximate: boolean;
  } | null;
  radiusKm: number;
  results: DiscoveryProviderItem[];
  unlocatedPetooResults: DiscoveryProviderItem[];
  mapsEnabled: boolean;
  externalIncluded: boolean;
  externalWarning: string | null;
  quotaExceeded?: boolean;
  generatedAt: string;
}

export interface DiscoveryExternalPlaceDetail {
  placeId: string;
  name: string;
  primaryTypeDisplayName: string | null;
  categoryKey: Exclude<DiscoveryCategoryKey, 'all'>;
  categoryLabel: string;
  formattedAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  userRatingCount: number | null;
  openNow: boolean | null;
  weekdayDescriptions: string[];
  nationalPhoneNumber: string | null;
  internationalPhoneNumber: string | null;
  websiteUri: string | null;
  googleMapsUri: string | null;
  directionsUrl: string | null;
  businessStatus: string | null;
  editorialSummary: string | null;
  photos: Array<{
    url: string;
    attributions: DiscoveryPhotoAttribution[];
  }>;
  reviews: Array<{
    authorName: string;
    rating: number | null;
    text: string | null;
    relativePublishTimeDescription: string | null;
    publishTime: string | null;
  }>;
  fetchedAt: string;
}

