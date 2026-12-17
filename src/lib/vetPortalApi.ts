import { authFetch } from './firebase';
import type {
  AccountStatus,
  AuthMeResponse,
  ChatConversationItem,
  ChatMessageItem,
  ConsultationRecordItem,
  DashboardOverviewData,
  NotificationItem,
  OwnerHealthOverviewResponse,
  PatientAccessGrantItem,
  PetRecord,
  PortalAppointmentItem,
  PrescriptionRecordItem,
  SpeciesItem,
  UserProfile,
  UserRole,
  VetAvailabilitySlot,
  VetAuthorizedPatientChart,
  VetAuthorizedPatientSummary,
  VetCredentialDocumentItem,
  VetDashboardData,
  VetPortalProfile,
  VetReviewItem,
  VetVerificationHistoryItem,
  VeterinarianRoleRequestItem,
} from '../types/petoo';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

// ============================================================================
// VETERINARIAN PORTAL API
// ============================================================================

export async function fetchVetPortalMe(): Promise<{ profile: VetPortalProfile }> {
  const res = await authFetch('/api/vet/me');
  return parseJson<{ profile: VetPortalProfile }>(res);
}

export async function fetchVetDashboard(): Promise<VetDashboardData> {
  const res = await authFetch('/api/vet/dashboard');
  return parseJson<VetDashboardData>(res);
}

export async function saveVetOnboarding(payload: {
  fullName: string;
  email?: string;
  phone?: string | null;
  qualification?: string | null;
  specialization: string;
  yearsExperience: number;
  licenseNumber: string;
  clinicName: string;
  clinicAddress?: string | null;
  city?: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googlePlaceId?: string | null;
  bio?: string | null;
  consultationFeeCents?: number | null;
  currency?: string;
  supportedCategories?: string[];
}): Promise<{ profile: VetPortalProfile }> {
  const res = await authFetch('/api/vet/onboarding', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return parseJson<{ profile: VetPortalProfile }>(res);
}

export async function uploadVetProfilePhoto(file: File): Promise<{ profile: VetPortalProfile }> {
  const fd = new FormData();
  fd.append('photo', file);
  const res = await authFetch('/api/vet/profile-photo', {
    method: 'POST',
    body: fd,
  });
  return parseJson<{ profile: VetPortalProfile }>(res);
}

export async function uploadVetCredentialDoc(
  file: File,
  documentCategory: 'qualification' | 'license' | 'other',
  documentName: string,
): Promise<{ document: VetCredentialDocumentItem & { reverificationTriggered?: boolean } }> {
  const fd = new FormData();
  fd.append('document', file);
  fd.append('documentCategory', documentCategory);
  fd.append('documentName', documentName);
  const res = await authFetch('/api/vet/documents', {
    method: 'POST',
    body: fd,
  });
  return parseJson<{ document: VetCredentialDocumentItem & { reverificationTriggered?: boolean } }>(
    res,
  );
}

export async function deleteVetCredentialDoc(
  docId: string,
): Promise<{ deleted: boolean; reverificationTriggered?: boolean }> {
  const res = await authFetch(`/api/vet/documents/${docId}`, { method: 'DELETE' });
  return parseJson<{ deleted: boolean; reverificationTriggered?: boolean }>(res);
}

export async function fetchVetAvailability(): Promise<{ availability: VetAvailabilitySlot[] }> {
  const res = await authFetch('/api/vet/availability');
  return parseJson<{ availability: VetAvailabilitySlot[] }>(res);
}

export async function createVetAvailability(payload: {
  dayOfWeek?: number | null;
  specificDate?: string | null;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  timezone: string;
  isAvailable?: boolean;
  blockReason?: string | null;
}): Promise<{ slot: VetAvailabilitySlot }> {
  const res = await authFetch('/api/vet/availability', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<{ slot: VetAvailabilitySlot }>(res);
}

export async function updateVetAvailability(
  slotId: string,
  payload: {
    dayOfWeek?: number | null;
    specificDate?: string | null;
    startTime?: string;
    endTime?: string;
    slotDurationMinutes?: number;
    timezone?: string;
    isAvailable?: boolean;
    blockReason?: string | null;
  },
): Promise<{ slot: VetAvailabilitySlot }> {
  const res = await authFetch(`/api/vet/availability/${slotId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson<{ slot: VetAvailabilitySlot }>(res);
}

export async function deleteVetAvailability(slotId: string): Promise<void> {
  const res = await authFetch(`/api/vet/availability/${slotId}`, { method: 'DELETE' });
  await parseJson<{ deleted: boolean }>(res);
}

export async function fetchVetPatients(filters?: {
  search?: string;
  category?: string;
}): Promise<{ patients: VetAuthorizedPatientSummary[] }> {
  const params = new URLSearchParams();
  if (filters?.search) params.set('search', filters.search);
  if (filters?.category && filters.category !== 'All') params.set('category', filters.category);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await authFetch(`/api/vet/patients${qs}`);
  return parseJson<{ patients: VetAuthorizedPatientSummary[] }>(res);
}

export async function fetchVetPatientChart(petId: string): Promise<VetAuthorizedPatientChart> {
  const res = await authFetch(`/api/vet/patients/${petId}`);
  return parseJson<VetAuthorizedPatientChart>(res);
}

export async function recordVetWeight(
  petId: string,
  payload: { weightLabel: string; weightKg?: string | null; notes?: string | null },
) {
  const res = await authFetch(`/api/vet/patients/${petId}/weight`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function recordVetVaccinationApi(
  petId: string,
  payload: {
    vaccineName: string;
    batchNumber?: string | null;
    administeredDate: string;
    nextDueDate?: string | null;
    consultationId?: string | null;
    notes?: string | null;
  },
) {
  const res = await authFetch(`/api/vet/patients/${petId}/vaccinations`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchVetAppointments(
  status?: string,
): Promise<{ appointments: PortalAppointmentItem[] }> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await authFetch(`/api/vet/appointments${qs}`);
  return parseJson<{ appointments: PortalAppointmentItem[] }>(res);
}

export async function vetRespondAppointment(
  appointmentId: string,
  payload: {
    action: 'confirm' | 'reject' | 'reschedule' | 'complete' | 'cancel';
    rejectionReason?: string | null;
    cancellationReason?: string | null;
    rescheduleReason?: string | null;
    vetNotes?: string | null;
    appointmentDate?: string;
    startTime?: string;
    endTime?: string;
    followUpRecommendedDate?: string | null;
  },
): Promise<{ appointment: PortalAppointmentItem }> {
  const res = await authFetch(`/api/vet/appointments/${appointmentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson<{ appointment: PortalAppointmentItem }>(res);
}

export async function uploadClinicalDocument(
  file: File,
  scope: 'consultations' | 'prescriptions',
  petId: string,
): Promise<{
  storagePath: string;
  documentName: string;
  mimeType: string;
  byteSize: number;
  signedUrl: string;
}> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('scope', scope);
  fd.append('petId', petId);
  const res = await authFetch('/api/vet/clinical-upload', {
    method: 'POST',
    body: fd,
  });
  return parseJson(res);
}

export async function fetchVetConsultations(): Promise<{ consultations: ConsultationRecordItem[] }> {
  const res = await authFetch('/api/vet/consultations');
  return parseJson<{ consultations: ConsultationRecordItem[] }>(res);
}

export async function createVetConsultation(payload: {
  petId: string;
  appointmentId?: string | null;
  consultationDate: string;
  symptomsReported?: string | null;
  clinicalObservations: string;
  examinationNotes?: string | null;
  diagnosis: string;
  treatmentPlan: string;
  followUpRecommendations?: string | null;
  followUpDate?: string | null;
  attachedDocuments?: Array<{
    documentName: string;
    storagePath: string;
    mimeType: string;
    byteSize: number;
  }>;
  sharedWithOwner?: boolean;
}) {
  const res = await authFetch('/api/vet/consultations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function appendVetConsultationNote(
  consultationId: string,
  payload: { noteText: string; noteType?: 'clinical_addendum' | 'follow_up_note' },
) {
  const res = await authFetch(`/api/vet/consultations/${consultationId}/notes`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchVetPrescriptions(): Promise<{ prescriptions: PrescriptionRecordItem[] }> {
  const res = await authFetch('/api/vet/prescriptions');
  return parseJson<{ prescriptions: PrescriptionRecordItem[] }>(res);
}

export async function createVetPrescription(payload: {
  petId: string;
  consultationId?: string | null;
  appointmentId?: string | null;
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string;
  specialInstructions?: string | null;
  documentStoragePath?: string | null;
  documentName?: string | null;
  documentMimeType?: string | null;
  sharedWithOwner?: boolean;
}): Promise<{ prescription: PrescriptionRecordItem }> {
  const res = await authFetch('/api/vet/prescriptions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<{ prescription: PrescriptionRecordItem }>(res);
}

export async function fetchVetReviews(): Promise<{
  averageRating: number | null;
  reviewCount: number;
  reviews: VetReviewItem[];
}> {
  const res = await authFetch('/api/vet/reviews');
  return parseJson(res);
}

export async function respondToVetReviewApi(reviewId: string, vetResponse: string) {
  const res = await authFetch(`/api/vet/reviews/${reviewId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ vetResponse }),
  });
  return parseJson(res);
}

// ============================================================================
// ADMIN GOVERNANCE & VERIFICATION API (PostgreSQL Authoritative)
// ============================================================================

export async function fetchAdminDashboardOverview(): Promise<{
  overview: DashboardOverviewData;
}> {
  const res = await authFetch('/api/dashboard/overview');
  return parseJson<{ overview: DashboardOverviewData }>(res);
}

export async function fetchAdminUsersList(): Promise<{ users: UserProfile[] }> {
  const res = await authFetch('/api/admin/users');
  return parseJson<{ users: UserProfile[] }>(res);
}

export async function updateAdminUserRoleStatus(
  userId: string,
  payload: { role?: UserRole; accountStatus?: AccountStatus },
): Promise<{ user: UserProfile }> {
  const res = await authFetch(`/api/admin/users/${userId}/role`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson<{ user: UserProfile }>(res);
}

export async function fetchAdminVerificationQueues(): Promise<{
  businesses: Array<{
    id: string;
    ownerId: string;
    ownerName: string;
    ownerEmail: string;
    name: string;
    businessType: string;
    city: string | null;
    verificationStatus: 'pending' | 'verified' | 'rejected';
  }>;
  inquiries: Array<{
    id: string;
    fullName: string;
    email: string;
    roleInterest: string;
    message: string;
    createdAt: string;
  }>;
}> {
  const res = await authFetch('/api/admin/verifications');
  return parseJson(res);
}

export async function verifyAdminBusiness(
  businessId: string,
  status: 'verified' | 'rejected' | 'pending',
) {
  const res = await authFetch(`/api/admin/verifications/business/${businessId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return parseJson(res);
}

export async function fetchPlatformSpecies(): Promise<{ species: SpeciesItem[] }> {
  const res = await authFetch('/api/species');
  return parseJson<{ species: SpeciesItem[] }>(res);
}

export async function createAdminSpecies(payload: {
  slug: string;
  name: string;
  category: string;
  careDomain: string;
  description: string;
}): Promise<{ species: SpeciesItem }> {
  const res = await authFetch('/api/admin/species', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<{ species: SpeciesItem }>(res);
}

export async function fetchAdminVetVerifications(): Promise<{
  veterinarians: VetPortalProfile[];
}> {
  const res = await authFetch('/api/admin/vet-verifications');
  return parseJson<{ veterinarians: VetPortalProfile[] }>(res);
}

export async function updateAdminVetVerification(
  profileId: string,
  status: 'verified' | 'rejected' | 'pending' | 'requires_info',
  rejectionReason?: string | null,
): Promise<{ veterinarian: VetPortalProfile }> {
  const res = await authFetch(`/api/admin/vet-verifications/${profileId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, rejectionReason: rejectionReason ?? null }),
  });
  return parseJson<{ veterinarian: VetPortalProfile }>(res);
}

export async function suspendAdminVetAccount(
  profileId: string,
  suspended: boolean,
  reason?: string | null,
): Promise<{ veterinarian: VetPortalProfile }> {
  const res = await authFetch(`/api/admin/vet-verifications/${profileId}/suspend`, {
    method: 'PATCH',
    body: JSON.stringify({ suspended, reason: reason ?? null }),
  });
  return parseJson<{ veterinarian: VetPortalProfile }>(res);
}

export async function fetchAdminVetVerificationHistory(
  profileId: string,
): Promise<{ history: VetVerificationHistoryItem[] }> {
  const res = await authFetch(`/api/admin/vet-verifications/${profileId}/history`);
  return parseJson<{ history: VetVerificationHistoryItem[] }>(res);
}

// ============================================================================
// PET OWNER DIRECTORY, APPOINTMENTS, CONSENT, HEALTH RECORDS & REVIEWS API
// ============================================================================

export async function syncOwnerPetsToPostgres(pets: PetRecord[]): Promise<void> {
  if (pets.length === 0) return;
  const res = await authFetch('/api/owner/sync-pets', {
    method: 'POST',
    body: JSON.stringify({
      pets: pets.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        species: p.species,
        breed: p.breed,
        gender: p.gender,
        dateOfBirth: p.dateOfBirth,
        approximateAge: p.approximateAge,
        color: p.color,
        weight: p.weight,
        microchipId: p.microchipId,
        foodPreferences: p.foodPreferences,
        dietaryRestrictions: p.dietaryRestrictions,
        allergies: p.allergies,
        specialCareRequirements: p.specialCareRequirements,
        activityLevel: p.activityLevel,
        description: p.description,
        sterilizationStatus: p.sterilizationStatus,
        emergencyContact: p.emergencyContact,
        petStatus: p.petStatus,
        primaryPhotoUrl: p.primaryPhotoUrl,
      })),
    }),
  });
  await parseJson(res);
}

export async function fetchVerifiedVetDirectory(filters?: {
  search?: string;
  city?: string;
  specialization?: string;
  category?: string;
}): Promise<{ veterinarians: VetPortalProfile[] }> {
  const params = new URLSearchParams();
  if (filters?.search) params.set('search', filters.search);
  if (filters?.city) params.set('city', filters.city);
  if (filters?.specialization) params.set('specialization', filters.specialization);
  if (filters?.category && filters.category !== 'All') params.set('category', filters.category);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await authFetch(`/api/vets/directory${qs}`);
  return parseJson<{ veterinarians: VetPortalProfile[] }>(res);
}

export async function fetchVerifiedVetDetail(profileId: string): Promise<{
  veterinarian: VetPortalProfile;
  availability: VetAvailabilitySlot[];
  reviews: VetReviewItem[];
}> {
  const res = await authFetch(`/api/vets/${profileId}`);
  return parseJson(res);
}

export async function fetchVetAvailableSlots(
  profileId: string,
  dateIso: string,
): Promise<{
  date: string;
  slots: Array<{ startTime: string; endTime: string; timezone: string }>;
  hasConfiguredAvailability: boolean;
  isBlockedDate?: boolean;
  blockReason?: string | null;
}> {
  const res = await authFetch(`/api/vets/${profileId}/slots?date=${encodeURIComponent(dateIso)}`);
  return parseJson(res);
}

export async function fetchOwnerAppointments(): Promise<{
  appointments: PortalAppointmentItem[];
}> {
  const res = await authFetch('/api/owner/appointments');
  return parseJson<{ appointments: PortalAppointmentItem[] }>(res);
}

export async function requestVetAppointment(payload: {
  petId: string;
  veterinarianProfileId: string;
  appointmentDate: string;
  startTime: string;
  endTime?: string;
  timezone: string;
  reason: string;
  ownerNotes?: string | null;
  shareFullHistory?: boolean;
}): Promise<{ appointment: PortalAppointmentItem }> {
  const res = await authFetch('/api/owner/appointments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<{ appointment: PortalAppointmentItem }>(res);
}

export async function cancelOwnerAppointment(
  appointmentId: string,
  reason?: string,
): Promise<{ appointment: PortalAppointmentItem }> {
  const res = await authFetch(`/api/owner/appointments/${appointmentId}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({ reason }),
  });
  return parseJson<{ appointment: PortalAppointmentItem }>(res);
}

export async function fetchOwnerPatientAccessGrants(): Promise<{
  grants: PatientAccessGrantItem[];
}> {
  const res = await authFetch('/api/owner/patient-access');
  return parseJson<{ grants: PatientAccessGrantItem[] }>(res);
}

export async function grantOwnerPatientAccess(payload: {
  petId: string;
  veterinarianProfileId: string;
  accessScope: 'full_history' | 'appointment_limited';
}) {
  const res = await authFetch('/api/owner/patient-access', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function revokeOwnerPatientAccess(
  petId: string,
  veterinarianProfileId: string,
) {
  const res = await authFetch('/api/owner/patient-access', {
    method: 'DELETE',
    body: JSON.stringify({ petId, veterinarianProfileId }),
  });
  return parseJson(res);
}

export async function fetchOwnerHealthOverview(
  petId?: string,
): Promise<OwnerHealthOverviewResponse> {
  const qs = petId && petId !== 'all' ? `?petId=${encodeURIComponent(petId)}` : '';
  const res = await authFetch(`/api/owner/health-overview${qs}`);
  return parseJson<OwnerHealthOverviewResponse>(res);
}

export async function createOwnerHealthObservation(payload: {
  petId: string;
  recordType: string;
  title: string;
  diagnosis?: string | null;
  treatmentNotes?: string | null;
}) {
  const res = await authFetch('/api/owner/health-observations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function createOwnerWeightLog(payload: {
  petId: string;
  weightLabel: string;
  weightKg?: string | null;
  notes?: string | null;
}) {
  const res = await authFetch('/api/owner/weight', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function submitVetAppointmentReview(payload: {
  appointmentId: string;
  rating: number;
  reviewText?: string | null;
}) {
  const res = await authFetch('/api/owner/reviews', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

// ============================================================================
// CHAT & NOTIFICATIONS
// ============================================================================

export async function fetchChatConversations(
  role: 'pet_owner' | 'veterinarian',
): Promise<{ conversations: ChatConversationItem[] }> {
  const res = await authFetch(`/api/chat/conversations?role=${role}`);
  return parseJson<{ conversations: ChatConversationItem[] }>(res);
}

export async function openChatConversation(payload: {
  veterinarianProfileId?: string;
  ownerFirebaseUid?: string;
  petId?: string | null;
  appointmentId?: string | null;
}): Promise<{ conversation: { id: string } }> {
  const res = await authFetch('/api/chat/conversations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<{ conversation: { id: string } }>(res);
}

export async function fetchChatMessages(
  conversationId: string,
): Promise<{ messages: ChatMessageItem[] }> {
  const res = await authFetch(`/api/chat/conversations/${conversationId}/messages`);
  return parseJson<{ messages: ChatMessageItem[] }>(res);
}

export async function sendChatMessageApi(
  conversationId: string,
  messageText: string,
): Promise<{ message: ChatMessageItem }> {
  const res = await authFetch(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ messageText }),
  });
  return parseJson<{ message: ChatMessageItem }>(res);
}

export async function markChatConversationReadApi(
  conversationId: string,
): Promise<{ updated: number }> {
  const res = await authFetch(`/api/chat/conversations/${conversationId}/read`, {
    method: 'PATCH',
  });
  return parseJson<{ updated: number }>(res);
}

export async function fetchPortalNotifications(): Promise<{
  notifications: NotificationItem[];
}> {
  const res = await authFetch('/api/notifications');
  return parseJson<{ notifications: NotificationItem[] }>(res);
}

export async function markAllPortalNotificationsReadApi(): Promise<void> {
  const res = await authFetch('/api/notifications/read-all', { method: 'POST' });
  await parseJson(res);
}

// ============================================================================
// ACCOUNT PROFILE & ROLE-CHANGE REQUEST API (PostgreSQL Authoritative)
// ============================================================================

export async function completeProfileSettingsUpdate(payload: {
  fullName?: string;
  phone?: string;
  preferredLocale?: string;
}): Promise<AuthMeResponse> {
  const res = await authFetch('/api/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson<AuthMeResponse>(res);
}

export async function submitVetRoleRequest(payload: {
  fullName: string;
  phone?: string | null;
  qualification?: string | null;
  specialization: string;
  yearsExperience: number;
  licenseNumber: string;
  clinicName: string;
  clinicAddress?: string | null;
  city?: string | null;
  bio?: string | null;
}): Promise<{ request: VeterinarianRoleRequestItem }> {
  const res = await authFetch('/api/profile/veterinarian-request', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<{ request: VeterinarianRoleRequestItem }>(res);
}

export async function fetchAdminVetRoleRequests(): Promise<{
  requests: VeterinarianRoleRequestItem[];
}> {
  const res = await authFetch('/api/admin/vet-role-requests');
  return parseJson<{ requests: VeterinarianRoleRequestItem[] }>(res);
}

export async function reviewAdminVetRoleRequest(
  requestId: string,
  payload: {
    decision: 'approve_pending_docs' | 'approve_verified' | 'reject';
    reviewNotes?: string | null;
  },
): Promise<{
  request: VeterinarianRoleRequestItem;
  user: UserProfile;
  vetProfile: VetPortalProfile | null;
}> {
  const res = await authFetch(`/api/admin/vet-role-requests/${requestId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson<{
    request: VeterinarianRoleRequestItem;
    user: UserProfile;
    vetProfile: VetPortalProfile | null;
  }>(res);
}

