import { authFetch } from './firebase';
import type {
  AdminMarketplaceBusinessRow,
  BusinessAvailabilityRule,
  BusinessBookingItem,
  BusinessCategoryItem,
  BusinessChatConversationItem,
  BusinessChatMessageItem,
  BusinessCustomerItem,
  BusinessDashboardOverviewResponse,
  BusinessOperatingHoursEntry,
  BusinessPortalProfile,
  BusinessReviewItem,
  BusinessServiceItem,
  BusinessStaffItem,
  BusinessStaffRole,
  BusinessVerificationDocItem,
  MarketplaceBusinessListing,
  MarketplaceBusinessProfileDetail,
  VerificationStatus,
} from '../types/petoo';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

// ============================================================================
// PUBLIC MARKETPLACE DISCOVERY API
// ============================================================================

export async function fetchMarketplaceCategories(): Promise<{ categories: BusinessCategoryItem[] }> {
  const res = await fetch('/api/marketplace/categories');
  return parseJson(res);
}

export async function fetchMarketplaceBusinesses(params?: {
  q?: string;
  category?: string;
  species?: string;
  city?: string;
  sort?: string;
}): Promise<{ businesses: MarketplaceBusinessListing[] }> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.species && params.species !== 'all') qs.set('species', params.species);
  if (params?.city) qs.set('city', params.city);
  if (params?.sort) qs.set('sort', params.sort);
  const res = await fetch(`/api/marketplace/businesses${qs.toString() ? `?${qs}` : ''}`);
  return parseJson(res);
}

export async function fetchMarketplaceServices(params?: {
  q?: string;
  category?: string;
  species?: string;
  city?: string;
  minPriceInr?: string;
  maxPriceInr?: string;
  sort?: string;
}): Promise<{ services: BusinessServiceItem[] }> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.species && params.species !== 'all') qs.set('species', params.species);
  if (params?.city) qs.set('city', params.city);
  if (params?.minPriceInr) qs.set('minPriceInr', params.minPriceInr);
  if (params?.maxPriceInr) qs.set('maxPriceInr', params.maxPriceInr);
  if (params?.sort) qs.set('sort', params.sort);
  const res = await fetch(`/api/marketplace/services${qs.toString() ? `?${qs}` : ''}`);
  return parseJson(res);
}

export async function fetchPublicBusinessProfile(
  businessId: string,
): Promise<MarketplaceBusinessProfileDetail> {
  const res = await fetch(`/api/marketplace/businesses/${businessId}`);
  return parseJson(res);
}

export async function fetchBusinessAvailableSlots(params: {
  businessId: string;
  serviceId: string;
  date: string;
  staffId?: string | null;
}): Promise<{
  date: string;
  timezone: string;
  blockedReason: string | null;
  slots: Array<{
    startTime: string;
    endTime: string;
    available: boolean;
    remainingSpots: number;
    timezone: string;
  }>;
}> {
  const qs = new URLSearchParams({
    serviceId: params.serviceId,
    date: params.date,
  });
  if (params.staffId) qs.set('staffId', params.staffId);
  const res = await fetch(`/api/marketplace/businesses/${params.businessId}/slots?${qs}`);
  return parseJson(res);
}

// ============================================================================
// OWNER MARKETPLACE BOOKINGS, REVIEWS & REPORTING API
// ============================================================================

export async function fetchOwnerMarketplaceBookings(): Promise<{
  bookings: BusinessBookingItem[];
}> {
  const res = await authFetch('/api/owner/marketplace-bookings');
  return parseJson(res);
}

export async function createOwnerMarketplaceBooking(payload: {
  businessId: string;
  serviceId: string;
  petId: string;
  bookingDate: string;
  startTime: string;
  staffId?: string | null;
  timezone?: string;
  serviceLocation?: string | null;
  ownerNotes?: string | null;
}): Promise<{ booking: BusinessBookingItem }> {
  const res = await authFetch('/api/owner/marketplace-bookings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateOwnerMarketplaceBooking(
  bookingId: string,
  payload: {
    action: 'cancel' | 'reschedule';
    reason?: string | null;
    bookingDate?: string;
    startTime?: string;
  },
): Promise<{ booking: BusinessBookingItem }> {
  const res = await authFetch(`/api/owner/marketplace-bookings/${bookingId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function uploadOwnerBookingAttachment(
  bookingId: string,
  file: File,
): Promise<{ booking: BusinessBookingItem & { signedUrl?: string | null } }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await authFetch(`/api/owner/marketplace-bookings/${bookingId}/attachments`, {
    method: 'POST',
    body: formData,
  });
  return parseJson(res);
}

export async function submitMarketplaceReview(payload: {
  bookingId: string;
  rating: number;
  comment?: string | null;
}): Promise<{ review: BusinessReviewItem }> {
  const res = await authFetch('/api/owner/marketplace-reviews', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function reportMarketplaceServiceApi(serviceId: string, reason: string) {
  const res = await authFetch(`/api/marketplace/services/${serviceId}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  return parseJson(res);
}

export async function reportMarketplaceReviewApi(reviewId: string, reason: string) {
  const res = await authFetch(`/api/marketplace/reviews/${reviewId}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  return parseJson(res);
}

// ============================================================================
// BUSINESS PORTAL WORKSPACE API
// ============================================================================

export async function fetchBusinessPortalMe(): Promise<{
  business: BusinessPortalProfile;
  memberRole: BusinessStaffRole;
  documents: BusinessVerificationDocItem[];
  categories: BusinessCategoryItem[];
  auditHistory: Array<{ id: string; action: string; summary: string; createdAt: string }>;
}> {
  const res = await authFetch('/api/business/me');
  return parseJson(res);
}

export async function saveBusinessOnboarding(payload: {
  name: string;
  businessType: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  location?: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googlePlaceId?: string | null;
  website?: string | null;
  registrationNumber?: string | null;
  timezone?: string | null;
  operatingHours?: Record<string, BusinessOperatingHoursEntry> | null;
  supportedSpecies?: string[] | null;
  resubmitForVerification?: boolean;
}): Promise<{ business: BusinessPortalProfile }> {
  const res = await authFetch('/api/business/onboarding', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function uploadBusinessMedia(
  kind: 'logo' | 'cover' | 'gallery',
  file: File,
): Promise<{ business: BusinessPortalProfile }> {
  const formData = new FormData();
  formData.append('image', file);
  const res = await authFetch(`/api/business/media/${kind}`, {
    method: 'POST',
    body: formData,
  });
  return parseJson(res);
}

export async function deleteBusinessGalleryPhotoApi(
  storagePath: string,
): Promise<{ business: BusinessPortalProfile }> {
  const res = await authFetch('/api/business/gallery', {
    method: 'DELETE',
    body: JSON.stringify({ storagePath }),
  });
  return parseJson(res);
}

export async function uploadBusinessVerificationDocument(
  file: File,
  documentCategory: string,
  documentName: string,
): Promise<{ document: BusinessVerificationDocItem }> {
  const formData = new FormData();
  formData.append('document', file);
  formData.append('documentCategory', documentCategory);
  formData.append('documentName', documentName);
  const res = await authFetch('/api/business/documents', {
    method: 'POST',
    body: formData,
  });
  return parseJson(res);
}

export async function deleteBusinessVerificationDocument(docId: string) {
  const res = await authFetch(`/api/business/documents/${docId}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function fetchBusinessDashboardOverview(): Promise<BusinessDashboardOverviewResponse> {
  const res = await authFetch('/api/business/dashboard');
  return parseJson(res);
}

export async function fetchBusinessOwnServices(): Promise<{ services: BusinessServiceItem[] }> {
  const res = await authFetch('/api/business/services');
  return parseJson(res);
}

export async function createBusinessServiceApi(payload: {
  name: string;
  category: string;
  categoryId?: string | null;
  description?: string | null;
  durationMinutes: number;
  priceInr: number;
  supportedSpeciesSlugs?: string[];
  serviceLocation?: string;
  bookingPolicy?: string | null;
  isActive?: boolean;
}): Promise<{ service: BusinessServiceItem }> {
  const res = await authFetch('/api/business/services', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateBusinessServiceApi(
  serviceId: string,
  payload: Partial<{
    name: string;
    category: string;
    description: string | null;
    durationMinutes: number;
    priceInr: number;
    supportedSpeciesSlugs: string[];
    serviceLocation: string;
    bookingPolicy: string | null;
    isActive: boolean;
    isArchived: boolean;
  }>,
): Promise<{ service: BusinessServiceItem }> {
  const res = await authFetch(`/api/business/services/${serviceId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function uploadBusinessServiceImage(
  serviceId: string,
  file: File,
): Promise<{ service: BusinessServiceItem }> {
  const formData = new FormData();
  formData.append('image', file);
  const res = await authFetch(`/api/business/services/${serviceId}/image`, {
    method: 'POST',
    body: formData,
  });
  return parseJson(res);
}

export async function deleteBusinessServiceImage(
  serviceId: string,
  storagePath: string,
): Promise<{ service: BusinessServiceItem }> {
  const res = await authFetch(`/api/business/services/${serviceId}/image`, {
    method: 'DELETE',
    body: JSON.stringify({ storagePath }),
  });
  return parseJson(res);
}

export async function fetchBusinessStaff(): Promise<{ staff: BusinessStaffItem[] }> {
  const res = await authFetch('/api/business/staff');
  return parseJson(res);
}

export async function createBusinessStaffApi(payload: {
  fullName: string;
  email: string;
  phone?: string | null;
  role: BusinessStaffRole;
  specialization?: string | null;
  availabilitySummary?: string | null;
}): Promise<{ member: BusinessStaffItem }> {
  const res = await authFetch('/api/business/staff', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateBusinessStaffApi(
  staffId: string,
  payload: Partial<{
    fullName: string;
    email: string;
    phone: string | null;
    role: BusinessStaffRole;
    specialization: string | null;
    availabilitySummary: string | null;
    isActive: boolean;
  }>,
): Promise<{ member: BusinessStaffItem }> {
  const res = await authFetch(`/api/business/staff/${staffId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchBusinessStaffBookings(
  staffId: string,
): Promise<{ bookings: BusinessBookingItem[] }> {
  const res = await authFetch(`/api/business/staff/${staffId}/bookings`);
  return parseJson(res);
}

export async function fetchBusinessAvailability(): Promise<{
  availability: BusinessAvailabilityRule[];
}> {
  const res = await authFetch('/api/business/availability');
  return parseJson(res);
}

export async function createBusinessAvailabilityApi(payload: {
  serviceId?: string | null;
  staffId?: string | null;
  dayOfWeek?: number | null;
  specificDate?: string | null;
  startTime: string;
  endTime: string;
  slotDurationMinutes?: number;
  maxConcurrentBookings?: number;
  timezone?: string;
  isAvailable?: boolean;
  blockReason?: string | null;
}): Promise<{ rule: BusinessAvailabilityRule }> {
  const res = await authFetch('/api/business/availability', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteBusinessAvailabilityApi(ruleId: string) {
  const res = await authFetch(`/api/business/availability/${ruleId}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function fetchBusinessBookings(
  status?: string,
): Promise<{ bookings: BusinessBookingItem[] }> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await authFetch(`/api/business/bookings${qs}`);
  return parseJson(res);
}

export async function updateBusinessBookingApi(
  bookingId: string,
  payload: {
    action: 'confirm' | 'reject' | 'reschedule' | 'complete' | 'cancel' | 'assign_staff';
    staffId?: string | null;
    rejectionReason?: string | null;
    cancellationReason?: string | null;
    rescheduleReason?: string | null;
    businessNotes?: string | null;
    bookingDate?: string;
    startTime?: string;
  },
): Promise<{ booking: BusinessBookingItem }> {
  const res = await authFetch(`/api/business/bookings/${bookingId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchBusinessCustomers(
  search?: string,
): Promise<{ customers: BusinessCustomerItem[] }> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  const res = await authFetch(`/api/business/customers${qs}`);
  return parseJson(res);
}

export async function saveBusinessCustomerNotes(
  customerFirebaseUid: string,
  payload: { notes?: string | null; tags?: string[] },
) {
  const res = await authFetch(
    `/api/business/customers/${encodeURIComponent(customerFirebaseUid)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function fetchBusinessOwnReviews(): Promise<{ reviews: BusinessReviewItem[] }> {
  const res = await authFetch('/api/business/reviews');
  return parseJson(res);
}

export async function replyBusinessReviewApi(
  reviewId: string,
  responseText: string,
): Promise<{ review: BusinessReviewItem }> {
  const res = await authFetch(`/api/business/reviews/${reviewId}/reply`, {
    method: 'POST',
    body: JSON.stringify({ responseText }),
  });
  return parseJson(res);
}

// ============================================================================
// BUSINESS <-> CUSTOMER MESSAGING API
// ============================================================================

export async function fetchBusinessChatConversations(
  role: 'owner' | 'business',
): Promise<{ conversations: BusinessChatConversationItem[] }> {
  const res = await authFetch(`/api/business-chat/conversations?role=${role}`);
  return parseJson(res);
}

export async function openBusinessChatConversation(payload: {
  businessId?: string;
  ownerFirebaseUid?: string;
  petId?: string | null;
  bookingId?: string | null;
}): Promise<{ conversation: BusinessChatConversationItem }> {
  const res = await authFetch('/api/business-chat/conversations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchBusinessChatMessages(
  conversationId: string,
): Promise<{ messages: BusinessChatMessageItem[] }> {
  const res = await authFetch(`/api/business-chat/conversations/${conversationId}/messages`);
  return parseJson(res);
}

export async function sendBusinessChatMessageApi(
  conversationId: string,
  messageText: string,
): Promise<{ message: BusinessChatMessageItem }> {
  const res = await authFetch(`/api/business-chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ messageText }),
  });
  return parseJson(res);
}

export async function markBusinessChatReadApi(conversationId: string) {
  const res = await authFetch(`/api/business-chat/conversations/${conversationId}/read`, {
    method: 'PATCH',
  });
  return parseJson(res);
}

// ============================================================================
// ADMIN MARKETPLACE MANAGEMENT API
// ============================================================================

export async function fetchAdminMarketplaceBusinesses(
  status?: string,
): Promise<{ businesses: AdminMarketplaceBusinessRow[] }> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await authFetch(`/api/admin/marketplace/businesses${qs}`);
  return parseJson(res);
}

export async function adminVerifyMarketplaceBusiness(
  businessId: string,
  payload: { status: VerificationStatus; reason?: string | null },
) {
  const res = await authFetch(`/api/admin/marketplace/businesses/${businessId}/verification`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function adminSuspendMarketplaceBusiness(
  businessId: string,
  payload: { suspended: boolean; reason?: string | null },
) {
  const res = await authFetch(`/api/admin/marketplace/businesses/${businessId}/suspend`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchAdminBusinessHistory(businessId: string): Promise<{
  history: Array<{ id: string; actorFirebaseUid: string; actorRole: string; action: string; summary: string; createdAt: string }>;
}> {
  const res = await authFetch(`/api/admin/marketplace/businesses/${businessId}/history`);
  return parseJson(res);
}

export async function fetchAdminMarketplaceCategories(): Promise<{
  categories: BusinessCategoryItem[];
}> {
  const res = await authFetch('/api/admin/marketplace/categories');
  return parseJson(res);
}

export async function saveAdminMarketplaceCategory(
  payload: {
    id?: string;
    name: string;
    slug?: string;
    description: string;
    imageKey?: string;
    displayOrder?: number;
    isActive?: boolean;
  },
): Promise<{ category: BusinessCategoryItem }> {
  const url = payload.id
    ? `/api/admin/marketplace/categories/${payload.id}`
    : '/api/admin/marketplace/categories';
  const res = await authFetch(url, {
    method: payload.id ? 'PATCH' : 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchAdminMarketplaceModeration(): Promise<{
  reportedServices: BusinessServiceItem[];
  reviews: BusinessReviewItem[];
}> {
  const res = await authFetch('/api/admin/marketplace/moderation');
  return parseJson(res);
}

export async function moderateAdminService(
  serviceId: string,
  action: 'clear_report' | 'unpublish' | 'archive',
) {
  const res = await authFetch(`/api/admin/marketplace/services/${serviceId}/moderate`, {
    method: 'PATCH',
    body: JSON.stringify({ action }),
  });
  return parseJson(res);
}

export async function moderateAdminReview(reviewId: string, action: 'approve' | 'hide') {
  const res = await authFetch(`/api/admin/marketplace/reviews/${reviewId}/moderate`, {
    method: 'PATCH',
    body: JSON.stringify({ action }),
  });
  return parseJson(res);
}

export async function fetchAdminMarketplaceBookings(
  status?: string,
): Promise<{ bookings: BusinessBookingItem[] }> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await authFetch(`/api/admin/marketplace/bookings${qs}`);
  return parseJson(res);
}
