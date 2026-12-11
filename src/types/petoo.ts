export type UserRole = 'pet_owner' | 'veterinarian' | 'business_owner' | 'admin';

export type AccountStatus = 'active' | 'pending_verification' | 'suspended';

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export interface UserProfile {
  id: string;
  firebaseUid: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: UserRole;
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

export interface AuthMeResponse {
  user: UserProfile;
  veterinarianProfile: VeterinarianProfile | null;
  businessProfile: BusinessProfile | null;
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


