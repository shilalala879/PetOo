import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  adminMutationRateLimiter,
  authRateLimiter,
  corsMiddleware,
  generalApiRateLimiter,
  maintenanceModeMiddleware,
  publicWriteRateLimiter,
  requestCorrelationMiddleware,
  sanitizePublicErrorMessage,
  securityHeadersMiddleware,
  type RequestWithContext,
} from './src/middleware/security.ts';
import {
  adminCreateSpecies,
  AdminGuardError,
  adminUpdateUserRoleAndStatus,
  adminVerifyBusiness,
  adminVerifyVeterinarian,
  createContactInquiry,
  ExistingAccountRoleConflictError,
  getActiveSpeciesList,
  getDashboardOverview,
  getUserWithRoleDetails,
  isConfiguredAdminEmail,
  listAllUsersForAdmin,
  listVerificationQueuesForAdmin,
  listVeterinarianRoleRequestsForAdmin,
  normalizePublicRegistrableRole,
  reviewVeterinarianRoleRequest,
  RoleChangeRequestError,
  RoleSelectionRequiredError,
  submitVeterinarianRoleRequest,
  switchUserActiveRole,
  syncAuthenticatedUser,
  updateOwnProfile,
  updatePartnerDetails,
} from './src/db/users.ts';
import {
  adminCreateOrUpdatePetSpecies,
  adminGetPlatformSettingsAndHealth,
  adminGetUserDetail,
  adminListNotificationBroadcasts,
  adminListNotificationTemplates,
  adminListPlatformAuditLogs,
  adminListSpeciesAndCatalog,
  adminSaveNotificationTemplate,
  adminSearchUsers,
  adminSendNotificationBroadcast,
  adminUpdatePlatformSettingKey,
  adminUpdatePlatformSpecies,
  claimBootstrapAdmin,
  getAdminFullOverview,
  getAdminPlatformAnalytics,
  getPublicPlatformConfig,
  recordPlatformAuditLog,
  type AnalyticsRange,
} from './src/db/adminPlatform.ts';
import {
  createCustomPetSpecies,
  createOwnerPet,
  deleteOwnerPet,
  getOwnerPetById,
  listOwnerPets,
  listPetSpeciesCatalog,
  recordPetDocument,
  recordPetPhoto,
  removePetDocument,
  removePetPhoto,
  setPrimaryPetPhoto,
  updateOwnerPet,
} from './src/db/pets.ts';
import {
  completeCareTask,
  createCareSchedule,
  createCareTask,
  createCustomCareTemplate,
  deleteCareSchedule,
  deleteCareTask,
  deleteCustomCareTemplate,
  getCarePlannerDashboard,
  listCareTemplates,
  reopenCareTaskAsPending,
  updateCareReminder,
  updateCareSchedule,
  updateCareTask,
  updateCompletionNotes,
} from './src/db/care.ts';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  checkStorageConnectivity,
  createSignedMediaUrl,
  deletePetMediaObject,
  detectValidatedMimeType,
  ensureSupabaseBucket,
  getStoredBinaryObject,
  MAX_DOCUMENT_BYTES,
  MAX_PHOTO_BYTES,
  MAX_UPLOAD_BYTES,
  MediaSigningConfigurationError,
  StorageConfigurationError,
  uploadPetMediaObject,
  verifySignedMediaRequest,
} from './src/lib/storage.ts';
import {
  DatabaseConfigurationError,
  DatabaseConnectionError,
  isMockDbActive,
  verifyDatabaseConnection,
} from './src/db/index.ts';
import { ensureDatabaseSchema, getSchemaBootstrapStatus } from './src/db/bootstrap.ts';
import {
  AiAuthorizationError,
  AiNotFoundError,
  AiValidationError,
  clearAiConversation,
  createAiConversation,
  deleteAiConversation,
  ensureOwnerUserForAi,
  getAiConversationDetail,
  listAiConversations,
  logRateLimitedAttempt,
  renameAiConversation,
  sendAiChatMessage,
  syncOwnerWorkspaceSnapshot,
} from './src/db/ai.ts';
import {
  GeminiConfigError,
  GeminiTimeoutError,
  GeminiUpstreamError,
} from './src/lib/gemini.ts';
import { uploadScopedMediaObject } from './src/lib/storage.ts';
import {
  addVetCredentialDocument,
  adminSetVetVerificationStatus,
  adminSuspendVetAccount,
  deleteVetAvailabilitySlot,
  deleteVetCredentialDocument,
  getAvailableTimeSlotsForDate,
  getPublicVerifiedVeterinarianDetail,
  getVetDashboardOverview,
  getVetPortalMe,
  grantOrUpdatePatientAccess,
  listOwnerAppointments,
  listOwnerPatientAccessGrants,
  listVerifiedVeterinarians,
  listVetAppointments,
  listVetAvailability,
  listVetVerificationHistory,
  listVetVerificationsForAdmin,
  ownerCancelAppointment,
  PortalAuthorizationError,
  PortalConflictError,
  PortalNotFoundError,
  PortalValidationError,
  requestAppointment,
  requireVerifiedVetProfile,
  revokePatientAccess,
  setVetProfilePhoto,
  syncOwnerPetsForPortal,
  updateVetAvailabilitySlot,
  upsertVetOnboardingProfile,
  vetUpdateAppointment,
  createVetAvailabilitySlot,
} from './src/db/vetPortal.ts';
import {
  addConsultationNote,
  addOwnerHealthObservation,
  addWeightHistoryEntry,
  createConsultation,
  createPrescription,
  getConversationMessages,
  getOrCreateChatConversation,
  getVetAuthorizedPatientChart,
  listChatConversationsForUser,
  listOwnerPetHealthOverview,
  listPortalNotifications,
  listVetAuthorizedPatients,
  listVetConsultations,
  listVetOwnReviews,
  listVetPrescriptions,
  markAllPortalNotificationsRead,
  markChatConversationRead,
  recordVetVaccination,
  respondToVetReview,
  sendChatMessage,
  submitAppointmentReview,
} from './src/db/vetClinical.ts';
import {
  addBusinessBookingAttachment,
  businessUpdateBooking,
  createBusinessAvailabilityRule,
  createBusinessBooking,
  deleteBusinessAvailabilityRule,
  getAvailableBusinessSlotsForDate,
  getBusinessChatMessages,
  getOrCreateBusinessChatConversation,
  listBusinessAvailability,
  listBusinessBookings,
  listBusinessChatConversations,
  listBusinessOwnReviews,
  listOwnerBusinessBookings,
  markBusinessChatRead,
  ownerUpdateBusinessBooking,
  reportBusinessReview,
  respondToBusinessReview,
  sendBusinessChatMessage,
  submitBusinessBookingReview,
} from './src/db/businessBookings.ts';
import {
  addBusinessServiceImage,
  addBusinessVerificationDoc,
  adminGetBusinessAuditHistory,
  adminListMarketplaceBookings,
  adminListMarketplaceBusinesses,
  adminListMarketplaceModerationItems,
  adminManageBusinessCategory,
  adminModerateBusinessReview,
  adminModerateService,
  adminSetBusinessVerificationStatus,
  adminSuspendBusiness,
  createBusinessService,
  createBusinessStaffMember,
  deleteBusinessVerificationDoc,
  getBusinessDashboardOverview,
  getBusinessPortalMe,
  getBusinessStaffBookings,
  getPublicBusinessProfile,
  listBusinessCustomers,
  listBusinessOwnServices,
  listBusinessStaffMembers,
  listMarketplaceCategories,
  listPublicMarketplaceBusinesses,
  listPublicMarketplaceServices,
  removeBusinessGalleryPhoto,
  removeBusinessServiceImage,
  reportMarketplaceService,
  setBusinessMediaAsset,
  updateBusinessCustomerNotes,
  updateBusinessService,
  updateBusinessStaffMember,
  upsertBusinessOnboardingProfile,
} from './src/db/businessMarketplace.ts';
import { searchNearbyProviders } from './src/db/discovery.ts';
import {
  fetchGooglePlacePhotoBinary,
  geocodeAddressServer,
  getGooglePlaceDetailServer,
  GoogleMapsQuotaError,
  GoogleMapsValidationError,
  isMapsIntegrationConfigured,
  isValidCoordinatePair,
  reverseGeocodeServer,
} from './src/lib/googleMapsServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.set('trust proxy', 1);
app.use(requestCorrelationMiddleware);
app.use(securityHeadersMiddleware);
app.use(corsMiddleware);
app.use(express.json({ limit: '1mb' }));
app.use('/api', generalApiRateLimiter);
app.use(maintenanceModeMiddleware);

// Real PostgreSQL & Supabase Storage connectivity health check (never exposes secrets)
app.get('/api/health', async (_req, res) => {
  const [database, storage] = await Promise.all([
    verifyDatabaseConnection(),
    checkStorageConnectivity(),
  ]);

  const schemaStatus = getSchemaBootstrapStatus();
  const healthy = database.connected && storage.connected;
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'PetOo API',
    phase: 8,
    environment: process.env['NODE_ENV'] || 'development',
    database: {
      mode: database.mode,
      configured: database.configured,
      connected: database.connected,
      sslEnabled: database.sslEnabled,
      schemaVerified: schemaStatus.verified,
      ...(schemaStatus.error ? { schemaError: schemaStatus.error } : {}),
      ...(database.error ? { error: database.error } : {}),
    },
    storage: {
      mode: storage.mode,
      configured: storage.configured,
      connected: storage.connected,
      bucket: storage.bucket,
      bucketExists: storage.bucketExists,
      privateBucket: storage.privateBucket,
      maxUploadBytes: storage.maxUploadBytes,
      ...(storage.error ? { error: storage.error } : {}),
    },
  });
});

// Public platform branding & maintenance notice configuration
app.get('/api/platform/public-config', async (_req, res) => {
  try {
    const config = await getPublicPlatformConfig();
    res.json(config);
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load platform configuration.') });
  }
});

// Public species directory from PostgreSQL
app.get('/api/species', async (_req, res) => {
  try {
    const list = await getActiveSpeciesList();
    res.json({ species: list });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load species') });
  }
});

// Public landing page contact form stored in PostgreSQL
const contactSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(180),
  roleInterest: z.enum(['pet_owner', 'veterinarian', 'business_owner', 'partner']),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(2000),
});

app.post('/api/contact', publicWriteRateLimiter, async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid inquiry input' });
    return;
  }

  try {
    const inquiry = await createContactInquiry(parsed.data);
    res.status(201).json({ inquiry, message: 'Inquiry received successfully.' });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Failed to submit inquiry') });
  }
});

// Auth Sync: verifies Firebase ID token, enforces role allowlist (never trusts admin from frontend)
const syncSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  requestedRole: z.string().trim().optional(),
  mode: z.enum(['register', 'login']).optional(),
  phone: z.string().trim().max(40).optional(),
  clinicName: z.string().trim().max(150).optional(),
  clinicAddress: z.string().trim().max(300).optional(),
  licenseNumber: z.string().trim().max(80).optional(),
  qualification: z.string().trim().max(180).optional(),
  yearsExperience: z.coerce
    .number()
    .finite()
    .min(0)
    .max(80)
    .transform((n) => Math.round(n))
    .optional(),
  specialization: z.string().trim().max(120).optional(),
  businessName: z.string().trim().max(150).optional(),
  businessType: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
});

app.post('/api/auth/sync', authRateLimiter, requireAuth, async (req: AuthRequest, res) => {
  const parsed = syncSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration payload' });
    return;
  }

  const normalizedRole = normalizePublicRegistrableRole(parsed.data.requestedRole);
  if (normalizedRole === 'admin') {
    res.status(403).json({
      error: 'Administrator privileges cannot be granted through public registration.',
      code: 'FORBIDDEN_ADMIN_REGISTRATION',
    });
    return;
  }

  if (normalizedRole === 'invalid') {
    res.status(400).json({
      error: 'Selected account role is invalid.',
      code: 'INVALID_ROLE',
    });
    return;
  }

  try {
    const decoded = req.user!;
    const profile = await syncAuthenticatedUser({
      firebaseUid: decoded.uid,
      email: decoded.email ?? '',
      emailVerified: Boolean(decoded.email_verified),
      fullName: parsed.data.fullName ?? (decoded.name as string | undefined),
      avatarUrl: decoded.picture,
      requestedRole: normalizedRole,
      mode: parsed.data.mode,
      requireExplicitRole: true,
      phone: parsed.data.phone,
      clinicName: parsed.data.clinicName,
      clinicAddress: parsed.data.clinicAddress,
      licenseNumber: parsed.data.licenseNumber,
      qualification: parsed.data.qualification,
      yearsExperience: parsed.data.yearsExperience,
      specialization: parsed.data.specialization,
      businessName: parsed.data.businessName,
      businessType: parsed.data.businessType,
      city: parsed.data.city,
    });

    res.json(profile);
  } catch (error) {
    if (error instanceof RoleSelectionRequiredError) {
      res.status(400).json({ error: error.message, code: error.code });
      return;
    }
    if (error instanceof ExistingAccountRoleConflictError) {
      res.status(409).json({
        error: error.message,
        code: error.code,
        existingRole: error.existingRole,
        requestedRole: error.requestedRole,
      });
      return;
    }
    const status =
      error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError
        ? 503
        : 500;
    const message = error instanceof Error ? error.message : 'Unable to sync user profile';
    res.status(status).json({ error: message });
  }
});

// Get current authenticated user's PostgreSQL profile & role metadata
app.get('/api/auth/me', authRateLimiter, requireAuth, async (req: AuthRequest, res) => {
  try {
    const decoded = req.user!;
    let profile = await getUserWithRoleDetails(decoded.uid);
    const isEnvAdmin = Boolean(decoded.email_verified) && isConfiguredAdminEmail(decoded.email);

    if (!profile) {
      if (isEnvAdmin) {
        profile = await syncAuthenticatedUser({
          firebaseUid: decoded.uid,
          email: decoded.email ?? '',
          emailVerified: Boolean(decoded.email_verified),
          fullName: decoded.name as string | undefined,
          avatarUrl: decoded.picture,
        });
      } else {
        // Never silently create a default pet_owner account when profile is missing.
        res.status(404).json({
          error: 'Account setup is incomplete. Select your account role to continue.',
          code: 'PROFILE_NOT_FOUND',
          needsRegistration: true,
        });
        return;
      }
    } else if (
      profile.user.emailVerified !== Boolean(decoded.email_verified) ||
      (isEnvAdmin &&
        profile.user.role !== 'admin' &&
        !(profile.user.approvedRoles ?? []).includes('admin'))
    ) {
      profile = await syncAuthenticatedUser({
        firebaseUid: decoded.uid,
        email: decoded.email ?? '',
        emailVerified: Boolean(decoded.email_verified),
      });
    }
    res.json(profile);
  } catch (error) {
    const status =
      error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError
        ? 503
        : 500;
    res.status(status).json({ error: sanitizePublicErrorMessage(error, 'Unable to load profile') });
  }
});

// Switch active workspace role among user's server-approved roles (cannot self-assign unapproved or admin roles)
const switchRoleSchema = z.object({
  role: z.enum(['pet_owner', 'veterinarian', 'business_owner', 'admin']),
});

app.post('/api/auth/switch-role', authRateLimiter, requireAuth, async (req: RequestWithContext, res) => {
  const parsed = switchRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid workspace role requested.' });
    return;
  }

  try {
    if (!req.dbUser) {
      res.status(403).json({ error: 'User profile is not registered in the database.' });
      return;
    }
    const updatedProfile = await switchUserActiveRole(
      req.dbUser,
      parsed.data.role,
      req.requestId ?? null,
    );
    res.json(updatedProfile);
  } catch (error) {
    if (error instanceof RoleChangeRequestError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    const status =
      error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError
        ? 503
        : 500;
    res.status(status).json({ error: sanitizePublicErrorMessage(error, 'Unable to switch workspace role.') });
  }
});

// Safe bootstrap admin claim (permitted only when ADMIN_EMAIL matches OR zero active admins exist)
app.post('/api/auth/bootstrap-admin', authRateLimiter, requireAuth, async (req: RequestWithContext, res) => {
  try {
    if (!req.dbUser) {
      res.status(403).json({ error: 'User profile must be synced before bootstrap.' });
      return;
    }
    const result = await claimBootstrapAdmin(req.dbUser, req.requestId);
    res.json(result);
  } catch (error) {
    res.status(403).json({
      error: error instanceof Error ? error.message : 'Unable to claim administrator role.',
    });
  }
});

// Update own safe profile settings
const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  preferredLocale: z.string().trim().min(2).max(12).optional(),
  clinicName: z.string().trim().max(150).optional(),
  licenseNumber: z.string().trim().max(80).optional(),
  specialization: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(1000).optional(),
  businessName: z.string().trim().max(150).optional(),
  businessType: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  description: z.string().trim().max(1000).optional(),
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update' });
    return;
  }

  try {
    const uid = req.user!.uid;
    const updatedUser = await updateOwnProfile(uid, {
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      preferredLocale: parsed.data.preferredLocale,
    });

    if (!updatedUser) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const fullProfile = await updatePartnerDetails(updatedUser, parsed.data);
    res.json(fullProfile);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update profile';
    res.status(500).json({ error: message });
  }
});

// Existing non-veterinarian user requests Veterinarian onboarding / role transition (admin approval required)
const vetRoleRequestSchema = z.object({
  fullName: z.string().trim().min(2, 'Please provide your full professional name.').max(120),
  phone: z.string().trim().max(40).nullable().optional(),
  qualification: z.string().trim().max(180).nullable().optional(),
  specialization: z.string().trim().min(2, 'Please specify your specialization.').max(120),
  yearsExperience: z.coerce
    .number()
    .finite()
    .min(0)
    .max(80)
    .transform((n) => Math.round(n)),
  licenseNumber: z.string().trim().min(2, 'Please enter your veterinary license number.').max(80),
  clinicName: z.string().trim().min(2, 'Please enter your clinic or workplace name.').max(150),
  clinicAddress: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  bio: z.string().trim().max(1500).nullable().optional(),
});

app.post('/api/profile/veterinarian-request', requireAuth, async (req: AuthRequest, res) => {
  if (!req.dbUser) {
    res.status(403).json({ error: 'Please complete account registration before requesting a role change.' });
    return;
  }
  const parsed = vetRoleRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid veterinarian onboarding request.' });
    return;
  }
  try {
    const requestRecord = await submitVeterinarianRoleRequest(req.dbUser, parsed.data);
    res.status(201).json({ request: requestRecord });
  } catch (error) {
    if (error instanceof RoleChangeRequestError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    res.status(500).json({
      error: sanitizePublicErrorMessage(error, 'Unable to submit veterinarian onboarding request.'),
    });
  }
});

// Role-scoped dashboard overview metrics from PostgreSQL
app.get(
  '/api/dashboard/overview',
  requireAuth,
  requireRole(['pet_owner', 'veterinarian', 'business_owner', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const overview = await getDashboardOverview(req.dbUser!);
      res.json({ overview });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load overview';
      res.status(500).json({ error: message });
    }
  },
);

// Admin-only endpoints (strictly guarded by PostgreSQL role === 'admin')
app.use('/api/admin', adminMutationRateLimiter);

app.get('/api/admin/users', requireAuth, requireRole(['admin']), async (req, res) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const role = typeof req.query['role'] === 'string' ? req.query['role'] : undefined;
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
    const allUsers =
      search || role || status
        ? await adminSearchUsers({ search, role, status })
        : await listAllUsersForAdmin();
    res.json({ users: allUsers });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to list users') });
  }
});

const adminUserUpdateSchema = z.object({
  role: z.enum(['pet_owner', 'veterinarian', 'business_owner', 'admin']).optional(),
  accountStatus: z.enum(['active', 'pending_verification', 'suspended']).optional(),
  reason: z.string().trim().max(400).nullable().optional(),
});

app.patch(
  '/api/admin/users/:id/role',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid user identifier.' });
      return;
    }
    const parsed = adminUserUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid role or status update.' });
      return;
    }

    try {
      const targetId = idCheck.data;
      const updated = await adminUpdateUserRoleAndStatus(
        targetId,
        parsed.data,
        req.dbUser
          ? {
              id: req.dbUser.id,
              firebaseUid: req.dbUser.firebaseUid,
              role: req.dbUser.role,
              requestId: req.requestId ?? null,
            }
          : undefined,
      );
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ user: updated });
    } catch (error) {
      if (error instanceof AdminGuardError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to update user') });
    }
  },
);

app.get(
  '/api/admin/platform/users',
  requireAuth,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
      const role = typeof req.query['role'] === 'string' ? req.query['role'] : undefined;
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const list = await adminSearchUsers({ search, role, status });
      res.json({ users: list });
    } catch (error) {
      res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load users.') });
    }
  },
);

app.get(
  '/api/admin/platform/users/:id',
  requireAuth,
  requireRole(['admin']),
  async (req, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid user identifier.' });
      return;
    }
    try {
      const detail = await adminGetUserDetail(idCheck.data);
      if (!detail) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json(detail);
    } catch (error) {
      res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load user profile.') });
    }
  },
);

app.get('/api/admin/verifications', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const data = await listVerificationQueuesForAdmin();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load verifications') });
  }
});

const verificationUpdateSchema = z.object({
  status: z.enum(['verified', 'rejected', 'pending']),
});

app.patch(
  '/api/admin/verifications/vet/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    const parsed = verificationUpdateSchema.safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }

    try {
      const updated = await adminVerifyVeterinarian(idCheck.data, parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'Veterinarian record not found.' });
        return;
      }
      await recordPlatformAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorFirebaseUid: req.user!.uid,
        actorRole: 'admin',
        action: `vet_legacy_verification_${parsed.data.status}`,
        affectedEntity: 'veterinarian',
        entityId: updated.id,
        summary: `Updated veterinarian verification to ${parsed.data.status}.`,
        requestId: req.requestId,
      });
      res.json({ veterinarian: updated });
    } catch (error) {
      res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to update veterinarian') });
    }
  },
);

app.patch(
  '/api/admin/verifications/business/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    const parsed = verificationUpdateSchema.safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }

    try {
      const updated = await adminVerifyBusiness(idCheck.data, parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'Business record not found.' });
        return;
      }
      await recordPlatformAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorFirebaseUid: req.user!.uid,
        actorRole: 'admin',
        action: `business_legacy_verification_${parsed.data.status}`,
        affectedEntity: 'business',
        entityId: updated.id,
        summary: `Updated business "${updated.name}" verification to ${parsed.data.status}.`,
        requestId: req.requestId,
      });
      res.json({ business: updated });
    } catch (error) {
      res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to update business') });
    }
  },
);

const createSpeciesSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  name: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(60),
  careDomain: z.string().trim().min(4).max(200),
  description: z.string().trim().min(10).max(500),
});

app.post('/api/admin/species', requireAuth, requireRole(['admin']), async (req: RequestWithContext, res) => {
  const parsed = createSpeciesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid species data' });
    return;
  }

  try {
    const created = await adminCreateSpecies(parsed.data);
    await recordPlatformAuditLog({
      actorUserId: req.dbUser?.id ?? null,
      actorFirebaseUid: req.user!.uid,
      actorRole: 'admin',
      action: 'species_created',
      affectedEntity: 'species',
      entityId: String(created.id),
      summary: `Added platform species "${created.name}" (${created.slug}).`,
      requestId: req.requestId,
    });
    res.status(201).json({ species: created });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to add species') });
  }
});

// Phase 8 Admin Platform Governance Endpoints
app.get('/api/admin/platform/overview', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const overview = await getAdminFullOverview();
    res.json(overview);
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load admin overview.') });
  }
});

app.get('/api/admin/platform/analytics', requireAuth, requireRole(['admin']), async (req, res) => {
  const rawRange = typeof req.query['range'] === 'string' ? req.query['range'] : '30d';
  const validRange: AnalyticsRange =
    rawRange === '7d' || rawRange === '30d' || rawRange === '90d' || rawRange === 'all'
      ? rawRange
      : '30d';
  try {
    const analytics = await getAdminPlatformAnalytics(validRange);
    res.json(analytics);
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to compute platform analytics.') });
  }
});

app.get('/api/admin/platform/species', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const data = await adminListSpeciesAndCatalog();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load species catalog.') });
  }
});

const updatePlatformSpeciesSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  careDomain: z.string().trim().min(4).max(200).optional(),
  description: z.string().trim().min(8).max(600).optional(),
  isActive: z.boolean().optional(),
});

app.patch('/api/admin/platform/species/:id', requireAuth, requireRole(['admin']), async (req: RequestWithContext, res) => {
  const speciesId = Number(req.params['id']);
  if (!Number.isInteger(speciesId) || speciesId <= 0) {
    res.status(400).json({ error: 'Invalid species identifier.' });
    return;
  }
  const parsed = updatePlatformSpeciesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid species update.' });
    return;
  }
  try {
    const updated = await adminUpdatePlatformSpecies(speciesId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Species record not found.' });
      return;
    }
    await recordPlatformAuditLog({
      actorUserId: req.dbUser?.id ?? null,
      actorFirebaseUid: req.user!.uid,
      actorRole: 'admin',
      action:
        parsed.data.isActive !== undefined && Object.keys(parsed.data).length === 1
          ? parsed.data.isActive
            ? 'species_activated'
            : 'species_deactivated'
          : 'species_updated',
      affectedEntity: 'species',
      entityId: String(updated.id),
      summary: `Updated species "${updated.name}" (active=${updated.isActive}).`,
      requestId: req.requestId,
    });
    res.json({ species: updated });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to update species.') });
  }
});

app.post(
  '/api/admin/platform/species/:id/image',
  requireAuth,
  requireRole(['admin']),
  (req: AuthRequest, res, next) => {
    photoUploadMiddleware.single('image')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'Species image must be 8 MB or smaller.'
              : 'Invalid image upload.',
        });
        return;
      }
      next();
    });
  },
  async (req: RequestWithContext, res) => {
    const speciesId = Number(req.params['id']);
    if (!Number.isInteger(speciesId) || speciesId <= 0 || !req.file) {
      res.status(400).json({ error: 'Valid speciesId and image file are required.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Allowed formats: JPEG, PNG, WebP, GIF.' });
      return;
    }
    try {
      const uploaded = await uploadScopedMediaObject({
        ownerFirebaseUid: req.user!.uid,
        scope: 'species-media',
        entityId: String(speciesId),
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const updated = await adminUpdatePlatformSpecies(speciesId, {
        imageStoragePath: uploaded.storagePath,
      });
      if (!updated) {
        res.status(404).json({ error: 'Species not found.' });
        return;
      }
      await recordPlatformAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorFirebaseUid: req.user!.uid,
        actorRole: 'admin',
        action: 'species_image_updated',
        affectedEntity: 'species',
        entityId: String(speciesId),
        summary: `Uploaded category image for species "${updated.name}".`,
        requestId: req.requestId,
      });
      res.status(201).json({ species: updated });
    } catch (error) {
      res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to upload species image.') });
    }
  },
);

const petSpeciesAdminSchema = z.object({
  category: z.string().trim().min(2).max(80),
  speciesName: z.string().trim().min(2).max(100),
  defaultBreeds: z.array(z.string().trim().min(1).max(80)).max(30),
  careHints: z
    .object({
      supportsMicrochip: z.boolean(),
      supportsSterilization: z.boolean(),
      weightUnit: z.string().trim().min(1).max(20),
      activityLabel: z.string().trim().min(2).max(80),
      habitatHint: z.string().trim().max(300).optional(),
    })
    .optional(),
  isActive: z.boolean().optional(),
});

app.post('/api/admin/platform/pet-species', requireAuth, requireRole(['admin']), async (req: RequestWithContext, res) => {
  const parsed = petSpeciesAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid breed catalog payload.' });
    return;
  }
  try {
    const created = await adminCreateOrUpdatePetSpecies(parsed.data);
    await recordPlatformAuditLog({
      actorUserId: req.dbUser?.id ?? null,
      actorFirebaseUid: req.user!.uid,
      actorRole: 'admin',
      action: 'pet_species_created',
      affectedEntity: 'pet_species',
      entityId: created!.id,
      summary: `Created breed catalog "${created!.speciesName}" under ${created!.category}.`,
      requestId: req.requestId,
    });
    res.status(201).json({ petSpecies: created });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to save breed catalog.') });
  }
});

app.patch('/api/admin/platform/pet-species/:id', requireAuth, requireRole(['admin']), async (req: RequestWithContext, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  const parsed = petSpeciesAdminSchema.safeParse(req.body);
  if (!idCheck.success || !parsed.success) {
    res.status(400).json({ error: 'Invalid pet species update payload.' });
    return;
  }
  try {
    const updated = await adminCreateOrUpdatePetSpecies({ id: idCheck.data, ...parsed.data });
    if (!updated) {
      res.status(404).json({ error: 'Pet species catalog entry not found.' });
      return;
    }
    await recordPlatformAuditLog({
      actorUserId: req.dbUser?.id ?? null,
      actorFirebaseUid: req.user!.uid,
      actorRole: 'admin',
      action: 'pet_species_updated',
      affectedEntity: 'pet_species',
      entityId: updated.id,
      summary: `Updated breed catalog "${updated.speciesName}" (active=${updated.isActive}).`,
      requestId: req.requestId,
    });
    res.json({ petSpecies: updated });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to update breed catalog.') });
  }
});

app.get('/api/admin/platform/notifications/templates', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const templates = await adminListNotificationTemplates();
    res.json({ templates });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load templates.') });
  }
});

const notificationTemplateSchema = z.object({
  slug: z.string().trim().max(80).optional(),
  name: z.string().trim().min(2).max(120),
  titleTemplate: z.string().trim().min(2).max(140),
  messageTemplate: z.string().trim().min(5).max(1000),
  category: z.string().trim().min(2).max(60).default('announcement'),
  defaultTargetScope: z.enum(['all', 'role', 'users']).default('all'),
  defaultTargetRole: z.enum(['pet_owner', 'veterinarian', 'business_owner', 'admin']).nullable().optional(),
  isActive: z.boolean().optional(),
});

app.post('/api/admin/platform/notifications/templates', requireAuth, requireRole(['admin']), async (req: RequestWithContext, res) => {
  const parsed = notificationTemplateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid notification template.' });
    return;
  }
  try {
    const template = await adminSaveNotificationTemplate(
      {
        userId: req.dbUser!.id,
        firebaseUid: req.user!.uid,
        role: req.dbUser!.role,
        requestId: req.requestId ?? null,
      },
      parsed.data,
    );
    res.status(201).json({ template });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to save template.') });
  }
});

app.patch('/api/admin/platform/notifications/templates/:id', requireAuth, requireRole(['admin']), async (req: RequestWithContext, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  const parsed = notificationTemplateSchema.safeParse(req.body);
  if (!idCheck.success || !parsed.success) {
    res.status(400).json({ error: 'Invalid notification template payload.' });
    return;
  }
  try {
    const template = await adminSaveNotificationTemplate(
      {
        userId: req.dbUser!.id,
        firebaseUid: req.user!.uid,
        role: req.dbUser!.role,
        requestId: req.requestId ?? null,
      },
      { id: idCheck.data, ...parsed.data },
    );
    if (!template) {
      res.status(404).json({ error: 'Notification template not found.' });
      return;
    }
    res.json({ template });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to update template.') });
  }
});

app.get('/api/admin/platform/notifications/broadcasts', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const broadcasts = await adminListNotificationBroadcasts();
    res.json({ broadcasts });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load broadcast history.') });
  }
});

const broadcastSendSchema = z.object({
  templateId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(140),
  message: z.string().trim().min(4).max(1000),
  category: z.string().trim().min(2).max(60).default('announcement'),
  actionUrl: z.string().trim().max(240).nullable().optional(),
  targetScope: z.enum(['all', 'role', 'users']),
  targetRole: z.enum(['pet_owner', 'veterinarian', 'business_owner', 'admin']).nullable().optional(),
  targetUserIds: z.array(z.string().uuid()).max(200).optional(),
});

app.post('/api/admin/platform/notifications/broadcast', requireAuth, requireRole(['admin']), async (req: RequestWithContext, res) => {
  const parsed = broadcastSendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid broadcast payload.' });
    return;
  }
  if (parsed.data.targetScope === 'role' && !parsed.data.targetRole) {
    res.status(400).json({ error: 'Please specify a target user role.' });
    return;
  }
  if (
    parsed.data.targetScope === 'users' &&
    (!parsed.data.targetUserIds || parsed.data.targetUserIds.length === 0)
  ) {
    res.status(400).json({ error: 'Please select at least one recipient user.' });
    return;
  }
  try {
    const broadcast = await adminSendNotificationBroadcast(
      {
        userId: req.dbUser!.id,
        firebaseUid: req.user!.uid,
        role: req.dbUser!.role,
        requestId: req.requestId ?? null,
      },
      parsed.data,
    );
    res.status(201).json({ broadcast });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to send notification broadcast.') });
  }
});

app.get('/api/admin/platform/audit-logs', requireAuth, requireRole(['admin']), async (req, res) => {
  try {
    const action = typeof req.query['action'] === 'string' ? req.query['action'] : undefined;
    const entity = typeof req.query['entity'] === 'string' ? req.query['entity'] : undefined;
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const limitVal =
      typeof req.query['limit'] === 'string' && Number.isFinite(Number(req.query['limit']))
        ? Number(req.query['limit'])
        : undefined;
    const logs = await adminListPlatformAuditLogs({
      action,
      entity,
      search,
      limit: limitVal,
    });
    res.json({ logs });
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load platform audit logs.') });
  }
});

app.get('/api/admin/platform/settings', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const data = await adminGetPlatformSettingsAndHealth();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to load platform settings.') });
  }
});

const settingKeySchema = z.enum([
  'app_branding',
  'maintenance_mode',
  'notification_config',
  'platform_config',
]);

app.patch('/api/admin/platform/settings/:key', requireAuth, requireRole(['admin']), async (req: RequestWithContext, res) => {
  const keyCheck = settingKeySchema.safeParse(req.params['key']);
  if (!keyCheck.success) {
    res.status(400).json({ error: 'Invalid platform setting key.' });
    return;
  }

  let validatedValue: Record<string, unknown> | null = null;
  if (keyCheck.data === 'app_branding') {
    const parsed = z
      .object({
        appName: z.string().trim().min(2).max(60),
        tagline: z.string().trim().min(4).max(160),
        supportEmail: z.string().trim().email().max(180),
        logoStoragePath: z.string().trim().max(300).nullable().optional(),
      })
      .safeParse(req.body);
    if (parsed.success) validatedValue = parsed.data;
  } else if (keyCheck.data === 'maintenance_mode') {
    const parsed = z
      .object({
        enabled: z.boolean(),
        message: z.string().trim().min(5).max(500),
      })
      .safeParse(req.body);
    if (parsed.success) validatedValue = parsed.data;
  } else if (keyCheck.data === 'notification_config') {
    const parsed = z
      .object({
        announcementsEnabled: z.boolean(),
        careRemindersEnabled: z.boolean(),
        vetVerificationAlertsEnabled: z.boolean(),
        businessVerificationAlertsEnabled: z.boolean(),
        defaultCategory: z.string().trim().min(2).max(60),
      })
      .safeParse(req.body);
    if (parsed.success) validatedValue = parsed.data;
  } else if (keyCheck.data === 'platform_config') {
    const parsed = z
      .object({
        allowCustomPetSpecies: z.boolean(),
        allowPublicRegistration: z.boolean(),
        requireVetVerificationBeforePractice: z.boolean(),
        requireBusinessVerificationBeforeListing: z.boolean(),
        defaultCurrency: z.string().trim().min(3).max(6),
      })
      .safeParse(req.body);
    if (parsed.success) validatedValue = parsed.data;
  }

  if (!validatedValue) {
    res.status(400).json({ error: 'Invalid setting payload.' });
    return;
  }

  try {
    const updated = await adminUpdatePlatformSettingKey(
      {
        userId: req.dbUser!.id,
        firebaseUid: req.user!.uid,
        role: req.dbUser!.role,
        requestId: req.requestId ?? null,
      },
      keyCheck.data,
      validatedValue,
    );
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to update platform settings.') });
  }
});

app.post(
  '/api/admin/platform/branding/logo',
  requireAuth,
  requireRole(['admin']),
  (req: AuthRequest, res, next) => {
    photoUploadMiddleware.single('logo')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'Logo must be 8 MB or smaller.'
              : 'Invalid logo upload.',
        });
        return;
      }
      next();
    });
  },
  async (req: RequestWithContext, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a logo image file.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Allowed formats: JPEG, PNG, WebP, GIF.' });
      return;
    }
    try {
      const uploaded = await uploadScopedMediaObject({
        ownerFirebaseUid: req.user!.uid,
        scope: 'platform-branding',
        entityId: 'petoo-logo',
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const updated = await adminUpdatePlatformSettingKey(
        {
          userId: req.dbUser!.id,
          firebaseUid: req.user!.uid,
          role: req.dbUser!.role,
          requestId: req.requestId ?? null,
        },
        'app_branding',
        { logoStoragePath: uploaded.storagePath },
      );
      res.status(201).json(updated);
    } catch (error) {
      res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to upload branding logo.') });
    }
  },
);

// ============================================================================
// PHASE 2: PET MANAGEMENT SYSTEM ROUTES
// ============================================================================

const uuidParamSchema = z.string().uuid('Invalid record identifier.');

const petPayloadSchema = z.object({
  name: z.string().trim().min(1, 'Pet name is required.').max(100),
  category: z.string().trim().min(1, 'Animal category is required.').max(80),
  species: z.string().trim().min(1, 'Species is required.').max(100),
  breed: z.string().trim().max(120).optional().nullable(),
  gender: z.string().trim().max(40).optional().nullable(),
  dateOfBirth: z.string().trim().max(30).optional().nullable(),
  approximateAge: z.string().trim().max(60).optional().nullable(),
  color: z.string().trim().max(80).optional().nullable(),
  weight: z.string().trim().max(40).optional().nullable(),
  microchipId: z.string().trim().max(80).optional().nullable(),
  acquisitionType: z.string().trim().max(60).optional().nullable(),
  acquisitionDate: z.string().trim().max(30).optional().nullable(),
  previousOwnerInfo: z.string().trim().max(500).optional().nullable(),
  foodPreferences: z.string().trim().max(500).optional().nullable(),
  dietaryRestrictions: z.string().trim().max(500).optional().nullable(),
  allergies: z.string().trim().max(500).optional().nullable(),
  specialCareRequirements: z.string().trim().max(1000).optional().nullable(),
  activityLevel: z.string().trim().max(60).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  sterilizationStatus: z.string().trim().max(60).optional().nullable(),
  emergencyContact: z.string().trim().max(200).optional().nullable(),
  petStatus: z
    .enum(['Active', 'In Treatment', 'Recovering', 'Rehomed', 'Deceased'])
    .optional(),
});

const petUpdateSchema = petPayloadSchema.partial();

const customSpeciesSchema = z.object({
  category: z.string().trim().min(2).max(80),
  speciesName: z.string().trim().min(2, 'Species name is required.').max(100),
  defaultBreeds: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
});

const photoUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
});

const documentUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 },
});

// Dynamic category & species catalog (includes user's own custom species)
app.get(
  '/api/pet-species',
  requireAuth,
  requireRole(['pet_owner', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const catalog = await listPetSpeciesCatalog(req.user!.uid);
      res.json({ species: catalog });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load species catalog';
      res.status(500).json({ error: message });
    }
  },
);

app.post(
  '/api/pet-species',
  requireAuth,
  requireRole(['pet_owner', 'admin']),
  async (req: AuthRequest, res) => {
    const parsed = customSpeciesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid custom species input' });
      return;
    }

    try {
      const created = await createCustomPetSpecies(req.user!.uid, parsed.data);
      res.status(201).json({ species: created });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create custom species';
      res.status(500).json({ error: message });
    }
  },
);

// Owner-only pet list with search & filters
app.get(
  '/api/pets',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    try {
      const search = typeof req.query['search'] === 'string' ? req.query['search'] : '';
      const category = typeof req.query['category'] === 'string' ? req.query['category'] : '';
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : '';

      const result = await listOwnerPets(req.user!.uid, { search, category, status });
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load pets';
      res.status(500).json({ error: message });
    }
  },
);

// Create pet
app.post(
  '/api/pets',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const parsed = petPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid pet profile data' });
      return;
    }

    try {
      const created = await createOwnerPet(req.dbUser!, parsed.data);
      res.status(201).json({ pet: created });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create pet profile';
      res.status(500).json({ error: message });
    }
  },
);

// Get single pet profile (strict ownership enforcement)
app.get(
  '/api/pets/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid pet identifier.' });
      return;
    }

    try {
      const result = await getOwnerPetById(req.user!.uid, idCheck.data);
      if (!result) {
        res.status(404).json({ error: 'Pet not found or you do not have permission to view it.' });
        return;
      }
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load pet profile';
      res.status(500).json({ error: message });
    }
  },
);

// Update pet profile (strict ownership enforcement)
app.patch(
  '/api/pets/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid pet identifier.' });
      return;
    }

    const parsed = petUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid pet update data' });
      return;
    }

    try {
      const updated = await updateOwnerPet(req.user!.uid, idCheck.data, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Pet not found or you do not have permission to edit it.' });
        return;
      }
      const full = await getOwnerPetById(req.user!.uid, updated.id);
      res.json(full);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update pet profile';
      res.status(500).json({ error: message });
    }
  },
);

// Delete pet profile and clean up media objects (strict ownership enforcement)
app.delete(
  '/api/pets/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid pet identifier.' });
      return;
    }

    try {
      const deleted = await deleteOwnerPet(req.user!.uid, idCheck.data);
      if (!deleted) {
        res.status(404).json({ error: 'Pet not found or you do not have permission to delete it.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to delete pet';
      res.status(500).json({ error: message });
    }
  },
);

// Upload or replace pet photo
app.post(
  '/api/pets/:id/photos',
  requireAuth,
  requireRole(['pet_owner']),
  (req: AuthRequest, res, next) => {
    photoUploadMiddleware.single('photo')(req, res, (err: unknown) => {
      if (err) {
        const msg =
          err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
            ? 'Photo must be 8 MB or smaller.'
            : 'Invalid file upload request.';
        res.status(400).json({ error: msg });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid pet identifier.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please select an image file to upload.' });
      return;
    }

    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({
        error: 'Unsupported image format. Please upload a valid JPEG, PNG, WebP, or GIF image.',
      });
      return;
    }

    try {
      const owned = await getOwnerPetById(req.user!.uid, idCheck.data);
      if (!owned) {
        res.status(404).json({ error: 'Pet not found or you do not have permission to upload photos.' });
        return;
      }

      const replacePrimary = req.body?.['replacePrimary'] === 'true' || req.query['replace'] === 'true';
      const uploaded = await uploadPetMediaObject({
        ownerFirebaseUid: req.user!.uid,
        petId: idCheck.data,
        folder: 'photos',
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });

      const photo = await recordPetPhoto({
        firebaseUid: req.user!.uid,
        petId: idCheck.data,
        storagePath: uploaded.storagePath,
        mimeType: detectedMime,
        byteSize: req.file.size,
        replacePrimary,
      });

      res.status(201).json({ photo });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to upload pet photo';
      res.status(500).json({ error: message });
    }
  },
);

// Set primary pet photo
app.patch(
  '/api/pets/:id/photos/:photoId/primary',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const petIdCheck = uuidParamSchema.safeParse(req.params['id']);
    const photoIdCheck = uuidParamSchema.safeParse(req.params['photoId']);
    if (!petIdCheck.success || !photoIdCheck.success) {
      res.status(400).json({ error: 'Invalid pet or photo identifier.' });
      return;
    }

    try {
      const updated = await setPrimaryPetPhoto(req.user!.uid, petIdCheck.data, photoIdCheck.data);
      if (!updated) {
        res.status(404).json({ error: 'Photo not found or unauthorized.' });
        return;
      }
      res.json({ updated: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to set primary photo';
      res.status(500).json({ error: message });
    }
  },
);

// Delete pet photo
app.delete(
  '/api/pets/:id/photos/:photoId',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const petIdCheck = uuidParamSchema.safeParse(req.params['id']);
    const photoIdCheck = uuidParamSchema.safeParse(req.params['photoId']);
    if (!petIdCheck.success || !photoIdCheck.success) {
      res.status(400).json({ error: 'Invalid pet or photo identifier.' });
      return;
    }

    try {
      const removed = await removePetPhoto(req.user!.uid, petIdCheck.data, photoIdCheck.data);
      if (!removed) {
        res.status(404).json({ error: 'Photo not found or unauthorized.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to delete photo';
      res.status(500).json({ error: message });
    }
  },
);

// Upload pet document (PDF or image)
app.post(
  '/api/pets/:id/documents',
  requireAuth,
  requireRole(['pet_owner']),
  (req: AuthRequest, res, next) => {
    documentUploadMiddleware.single('document')(req, res, (err: unknown) => {
      if (err) {
        const msg =
          err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
            ? 'Document must be 8 MB or smaller.'
            : 'Invalid document upload request.';
        res.status(400).json({ error: msg });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid pet identifier.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please select a file to upload.' });
      return;
    }

    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_DOCUMENT_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({
        error: 'Unsupported document format. Allowed formats: PDF, JPEG, PNG, or WebP.',
      });
      return;
    }

    const docName =
      typeof req.body?.['documentName'] === 'string' && req.body['documentName'].trim()
        ? req.body['documentName'].trim().slice(0, 120)
        : req.file.originalname.slice(0, 120);
    const docType =
      typeof req.body?.['documentType'] === 'string' && req.body['documentType'].trim()
        ? req.body['documentType'].trim().slice(0, 60)
        : 'Care Record';

    try {
      const owned = await getOwnerPetById(req.user!.uid, idCheck.data);
      if (!owned) {
        res.status(404).json({ error: 'Pet not found or unauthorized.' });
        return;
      }

      const uploaded = await uploadPetMediaObject({
        ownerFirebaseUid: req.user!.uid,
        petId: idCheck.data,
        folder: 'documents',
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });

      const doc = await recordPetDocument({
        firebaseUid: req.user!.uid,
        petId: idCheck.data,
        documentName: docName,
        documentType: docType,
        storagePath: uploaded.storagePath,
        mimeType: detectedMime,
        byteSize: req.file.size,
      });

      res.status(201).json({ document: doc });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to upload document';
      res.status(500).json({ error: message });
    }
  },
);

// Delete pet document
app.delete(
  '/api/pets/:id/documents/:docId',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const petIdCheck = uuidParamSchema.safeParse(req.params['id']);
    const docIdCheck = uuidParamSchema.safeParse(req.params['docId']);
    if (!petIdCheck.success || !docIdCheck.success) {
      res.status(400).json({ error: 'Invalid pet or document identifier.' });
      return;
    }

    try {
      const removed = await removePetDocument(req.user!.uid, petIdCheck.data, docIdCheck.data);
      if (!removed) {
        res.status(404).json({ error: 'Document not found or unauthorized.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to delete document';
      res.status(500).json({ error: message });
    }
  },
);

// Short-lived HMAC signed media endpoint (isolated test mode or explicit local signing only)
app.get('/api/storage/signed', async (req, res) => {
  const storagePath = typeof req.query['path'] === 'string' ? req.query['path'] : '';
  const exp = typeof req.query['exp'] === 'string' ? req.query['exp'] : '';
  const sig = typeof req.query['sig'] === 'string' ? req.query['sig'] : '';

  let verified = false;
  try {
    verified = Boolean(storagePath && exp && sig && verifySignedMediaRequest(storagePath, exp, sig));
  } catch (error) {
    if (error instanceof MediaSigningConfigurationError) {
      res.status(503).json({ error: error.message });
      return;
    }
    throw error;
  }

  if (!verified) {
    res.status(403).json({ error: 'Invalid or expired media signature.' });
    return;
  }

  try {
    const obj = await getStoredBinaryObject(storagePath);
    if (!obj) {
      res.status(404).json({ error: 'Media object not found.' });
      return;
    }

    const buffer = Buffer.from(obj.dataBase64, 'base64');
    res.setHeader('Content-Type', obj.mimeType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (obj.mimeType === 'application/pdf') {
      res.setHeader('Content-Disposition', 'inline');
    }
    res.send(buffer);
  } catch (error) {
    if (error instanceof StorageConfigurationError) {
      res.status(503).json({ error: error.message });
      return;
    }
    console.error('Failed to stream signed media object:', error);
    res.status(500).json({ error: 'Unable to retrieve media file.' });
  }
});

// Standalone authenticated binary media upload & management routes (for Firestore-backed metadata)
app.post(
  '/api/storage/upload-photo',
  requireAuth,
  (req: AuthRequest, res, next) => {
    photoUploadMiddleware.single('photo')(req, res, (err: unknown) => {
      if (err) {
        const msg =
          err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
            ? 'Photo must be 8 MB or smaller.'
            : 'Invalid file upload request.';
        res.status(400).json({ error: msg });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    const petId = typeof req.body?.['petId'] === 'string' ? req.body['petId'].trim() : '';
    if (!petId || !/^[a-zA-Z0-9_-]{1,128}$/.test(petId)) {
      res.status(400).json({ error: 'Invalid pet identifier.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please select an image file to upload.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({
        error: 'Unsupported image format. Please upload a valid JPEG, PNG, WebP, or GIF image.',
      });
      return;
    }
    try {
      const uploaded = await uploadPetMediaObject({
        ownerFirebaseUid: req.user!.uid,
        petId,
        folder: 'photos',
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const signedUrl = await createSignedMediaUrl(uploaded.storagePath);
      res.status(201).json({
        storagePath: uploaded.storagePath,
        mimeType: detectedMime,
        byteSize: req.file.size,
        signedUrl,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to upload photo';
      res.status(500).json({ error: message });
    }
  },
);

app.post(
  '/api/storage/upload-document',
  requireAuth,
  (req: AuthRequest, res, next) => {
    documentUploadMiddleware.single('document')(req, res, (err: unknown) => {
      if (err) {
        const msg =
          err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
            ? 'Document must be 8 MB or smaller.'
            : 'Invalid document upload request.';
        res.status(400).json({ error: msg });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    const petId = typeof req.body?.['petId'] === 'string' ? req.body['petId'].trim() : '';
    if (!petId || !/^[a-zA-Z0-9_-]{1,128}$/.test(petId)) {
      res.status(400).json({ error: 'Invalid pet identifier.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please select a file to upload.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_DOCUMENT_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({
        error: 'Unsupported document format. Allowed formats: PDF, JPEG, PNG, or WebP.',
      });
      return;
    }
    try {
      const uploaded = await uploadPetMediaObject({
        ownerFirebaseUid: req.user!.uid,
        petId,
        folder: 'documents',
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const signedUrl = await createSignedMediaUrl(uploaded.storagePath);
      res.status(201).json({
        storagePath: uploaded.storagePath,
        mimeType: detectedMime,
        byteSize: req.file.size,
        signedUrl,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to upload document';
      res.status(500).json({ error: message });
    }
  },
);

app.post('/api/storage/refresh-urls', requireAuth, async (req: AuthRequest, res) => {
  const paths = Array.isArray(req.body?.paths) ? req.body.paths : [];
  const safeUid = req.user!.uid.replace(/[^a-zA-Z0-9_-]/g, '');
  const urls: Record<string, string> = {};
  for (const p of paths.slice(0, 100)) {
    if (typeof p === 'string' && p.startsWith(`${safeUid}/`)) {
      urls[p] = await createSignedMediaUrl(p);
    }
  }
  res.json({ urls });
});

app.delete('/api/storage/object', requireAuth, async (req: AuthRequest, res) => {
  const storagePath = typeof req.body?.storagePath === 'string' ? req.body.storagePath : '';
  const safeUid = req.user!.uid.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!storagePath || !storagePath.startsWith(`${safeUid}/`)) {
    res.status(403).json({ error: 'Unauthorized storage path.' });
    return;
  }
  try {
    await deletePetMediaObject(storagePath);
    res.json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to delete storage object';
    res.status(500).json({ error: message });
  }
});

// ============================================================================
// PHASE 3: SMART CARE PLANNER ROUTES
// ============================================================================

const dateIsoSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD.');

const timeOptSchema = z
  .string()
  .regex(/^\d{1,2}:\d{2}(:\d{2})?$/, 'Time must be formatted as HH:MM.')
  .optional()
  .nullable()
  .or(z.literal(''));

const carePrioritySchema = z.enum(['Low', 'Medium', 'High', 'Urgent']);

const careTaskSchema = z.object({
  petId: z.string().uuid('Please select a valid pet.'),
  title: z.string().trim().min(1, 'Task title is required.').max(140),
  description: z.string().trim().max(1500).optional().nullable(),
  taskType: z.string().trim().min(1, 'Care category is required.').max(80),
  scheduledDate: dateIsoSchema,
  scheduledTime: timeOptSchema,
  timezone: z.string().trim().max(80).optional(),
  priority: carePrioritySchema.optional(),
  reminderEnabled: z.boolean().optional(),
  reminderDate: dateIsoSchema.optional().nullable().or(z.literal('')),
  reminderTimeOfDay: timeOptSchema,
  reminderMinutesBefore: z.number().int().min(0).max(10080).optional().nullable(),
  reminderChannel: z.enum(['in_app', 'push', 'email']).optional(),
});

const careTaskUpdateSchema = careTaskSchema.partial();

const repeatRuleSchema = z.object({
  intervalDays: z.number().int().min(1).max(365).optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
});

const careScheduleSchema = z.object({
  petId: z.string().uuid('Please select a valid pet.'),
  title: z.string().trim().min(1, 'Schedule title is required.').max(140),
  description: z.string().trim().max(1500).optional().nullable(),
  taskType: z.string().trim().min(1, 'Care category is required.').max(80),
  scheduledTime: timeOptSchema,
  priority: carePrioritySchema.optional(),
  repeatFrequency: z.enum(['daily', 'weekly', 'monthly', 'custom_interval', 'weekdays']),
  repeatRule: repeatRuleSchema.optional(),
  startDate: dateIsoSchema,
  endDate: dateIsoSchema.optional().nullable().or(z.literal('')),
  timezone: z.string().trim().max(80).optional(),
  reminderEnabled: z.boolean().optional(),
  reminderMinutesBefore: z.number().int().min(0).max(10080).optional(),
});

const careScheduleUpdateSchema = careScheduleSchema.partial().extend({
  isActive: z.boolean().optional(),
});

const customTemplateSchema = z.object({
  speciesCategory: z.string().trim().min(1).max(80),
  speciesName: z.string().trim().min(1).max(100),
  taskType: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1, 'Template title is required.').max(140),
  description: z.string().trim().max(1000).optional().nullable(),
  defaultPriority: carePrioritySchema.optional(),
  suggestedFrequency: z.enum(['daily', 'weekly', 'monthly']).optional().nullable(),
});

// Aggregated planner dashboard (auto-materializes active recurring schedules idempotently)
app.get(
  '/api/care/planner',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    try {
      const timezone = typeof req.query['timezone'] === 'string' ? req.query['timezone'] : 'UTC';
      const petId = typeof req.query['petId'] === 'string' ? req.query['petId'] : 'all';
      const windowStart =
        typeof req.query['windowStart'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query['windowStart'])
          ? req.query['windowStart']
          : undefined;
      const windowEnd =
        typeof req.query['windowEnd'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query['windowEnd'])
          ? req.query['windowEnd']
          : undefined;

      if (petId !== 'all' && !uuidParamSchema.safeParse(petId).success) {
        res.status(400).json({ error: 'Invalid pet filter identifier.' });
        return;
      }

      const data = await getCarePlannerDashboard(req.user!.uid, {
        timezone,
        petId,
        windowStart,
        windowEnd,
      });
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load Smart Care Planner';
      res.status(500).json({ error: message });
    }
  },
);

// Species-specific care templates + user custom templates
app.get(
  '/api/care/templates',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    try {
      const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
      const templates = await listCareTemplates(req.user!.uid, category);
      res.json({ templates });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load care templates';
      res.status(500).json({ error: message });
    }
  },
);

app.post(
  '/api/care/templates',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const parsed = customTemplateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid template input.' });
      return;
    }

    try {
      const created = await createCustomCareTemplate(req.user!.uid, parsed.data);
      res.status(201).json({ template: created });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save template';
      res.status(500).json({ error: message });
    }
  },
);

app.delete(
  '/api/care/templates/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid template identifier.' });
      return;
    }

    try {
      const removed = await deleteCustomCareTemplate(req.user!.uid, idCheck.data);
      if (!removed) {
        res.status(404).json({ error: 'Custom template not found or cannot be deleted.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to delete template';
      res.status(500).json({ error: message });
    }
  },
);

// One-off Care Tasks CRUD
app.post(
  '/api/care/tasks',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const parsed = careTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid care task input.' });
      return;
    }

    try {
      const result = await createCareTask(req.user!.uid, {
        ...parsed.data,
        scheduledTime: parsed.data.scheduledTime || null,
        reminderDate: parsed.data.reminderDate || null,
        reminderTimeOfDay: parsed.data.reminderTimeOfDay || null,
      });
      if ('error' in result) {
        res.status(404).json({ error: result.error });
        return;
      }
      res.status(201).json({ task: result.task });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create care task';
      res.status(500).json({ error: message });
    }
  },
);

app.patch(
  '/api/care/tasks/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid task identifier.' });
      return;
    }

    const parsed = careTaskUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task update.' });
      return;
    }

    try {
      const result = await updateCareTask(req.user!.uid, idCheck.data, {
        ...parsed.data,
        ...(parsed.data.scheduledTime !== undefined
          ? { scheduledTime: parsed.data.scheduledTime || null }
          : {}),
        ...(parsed.data.reminderDate !== undefined
          ? { reminderDate: parsed.data.reminderDate || null }
          : {}),
        ...(parsed.data.reminderTimeOfDay !== undefined
          ? { reminderTimeOfDay: parsed.data.reminderTimeOfDay || null }
          : {}),
      });

      if ('notFound' in result || 'unauthorizedPet' in result) {
        res.status(404).json({ error: 'Task or pet not found or unauthorized.' });
        return;
      }
      res.json({ task: result.task });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update care task';
      res.status(500).json({ error: message });
    }
  },
);

app.delete(
  '/api/care/tasks/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid task identifier.' });
      return;
    }

    try {
      const deleted = await deleteCareTask(req.user!.uid, idCheck.data);
      if (!deleted) {
        res.status(404).json({ error: 'Care task not found or unauthorized.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to delete care task';
      res.status(500).json({ error: message });
    }
  },
);

app.post(
  '/api/care/tasks/:id/complete',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid task identifier.' });
      return;
    }

    const notesSchema = z.object({ notes: z.string().trim().max(1500).optional().nullable() });
    const parsed = notesSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Notes must be 1500 characters or fewer.' });
      return;
    }

    try {
      const completion = await completeCareTask(req.user!.uid, idCheck.data, parsed.data.notes);
      if (!completion) {
        res.status(404).json({ error: 'Care task not found or unauthorized.' });
        return;
      }
      res.json({ completion });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to complete care task';
      res.status(500).json({ error: message });
    }
  },
);

app.post(
  '/api/care/tasks/:id/reopen',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid task identifier.' });
      return;
    }

    try {
      const task = await reopenCareTaskAsPending(req.user!.uid, idCheck.data);
      if (!task) {
        res.status(404).json({ error: 'Care task not found or unauthorized.' });
        return;
      }
      res.json({ task });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to reopen care task';
      res.status(500).json({ error: message });
    }
  },
);

app.patch(
  '/api/care/completions/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid completion identifier.' });
      return;
    }

    const bodySchema = z.object({ notes: z.string().trim().max(1500).nullable() });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid completion notes.' });
      return;
    }

    try {
      const updated = await updateCompletionNotes(req.user!.uid, idCheck.data, parsed.data.notes);
      if (!updated) {
        res.status(404).json({ error: 'Completion entry not found or unauthorized.' });
        return;
      }
      res.json({ completion: updated });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update notes';
      res.status(500).json({ error: message });
    }
  },
);

// Recurring Schedules CRUD + Pause / Resume
app.post(
  '/api/care/schedules',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const parsed = careScheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid schedule input.' });
      return;
    }

    if (parsed.data.endDate && parsed.data.endDate < parsed.data.startDate) {
      res.status(400).json({ error: 'End date must be on or after the start date.' });
      return;
    }

    try {
      const result = await createCareSchedule(req.user!.uid, {
        ...parsed.data,
        scheduledTime: parsed.data.scheduledTime || null,
        endDate: parsed.data.endDate || null,
      });
      if ('error' in result) {
        res.status(404).json({ error: result.error });
        return;
      }
      res.status(201).json({ schedule: result.schedule });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create recurring schedule';
      res.status(500).json({ error: message });
    }
  },
);

app.patch(
  '/api/care/schedules/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid schedule identifier.' });
      return;
    }

    const parsed = careScheduleUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid schedule update.' });
      return;
    }

    try {
      const result = await updateCareSchedule(req.user!.uid, idCheck.data, {
        ...parsed.data,
        ...(parsed.data.scheduledTime !== undefined
          ? { scheduledTime: parsed.data.scheduledTime || null }
          : {}),
        ...(parsed.data.endDate !== undefined ? { endDate: parsed.data.endDate || null } : {}),
      });
      if ('notFound' in result || 'unauthorizedPet' in result) {
        res.status(404).json({ error: 'Recurring schedule or pet not found or unauthorized.' });
        return;
      }
      res.json({ schedule: result.schedule });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update schedule';
      res.status(500).json({ error: message });
    }
  },
);

app.delete(
  '/api/care/schedules/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid schedule identifier.' });
      return;
    }

    try {
      const deleted = await deleteCareSchedule(req.user!.uid, idCheck.data);
      if (!deleted) {
        res.status(404).json({ error: 'Schedule not found or unauthorized.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to delete schedule';
      res.status(500).json({ error: message });
    }
  },
);

// Reminder management (enable/disable, update date/time, dismiss)
app.patch(
  '/api/care/reminders/:id',
  requireAuth,
  requireRole(['pet_owner']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid reminder identifier.' });
      return;
    }

    const reminderUpdateSchema = z.object({
      notificationEnabled: z.boolean().optional(),
      reminderStatus: z.enum(['pending', 'dismissed', 'disabled']).optional(),
      reminderDate: dateIsoSchema.optional(),
      reminderTimeOfDay: timeOptSchema,
      timezone: z.string().trim().max(80).optional(),
    });

    const parsed = reminderUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reminder update.' });
      return;
    }

    try {
      const updated = await updateCareReminder(req.user!.uid, idCheck.data, {
        ...parsed.data,
        reminderTimeOfDay: parsed.data.reminderTimeOfDay || undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Reminder not found or unauthorized.' });
        return;
      }
      res.json({ reminder: updated });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update reminder';
      res.status(500).json({ error: message });
    }
  },
);

// ============================================================================
// PHASE 5: PETOO AI ASSISTANT (SERVER-SIDE GEMINI + PERSONALIZED CONTEXT)
// ============================================================================

const AI_RATE_WINDOW_MS = 60_000;
const AI_RATE_MAX_REQUESTS = 15;
const aiRateBuckets = new Map<string, number[]>();

function checkAiRateLimit(firebaseUid: string): boolean {
  const now = Date.now();
  const cutoff = now - AI_RATE_WINDOW_MS;
  const timestamps = (aiRateBuckets.get(firebaseUid) ?? []).filter((t) => t > cutoff);
  if (timestamps.length >= AI_RATE_MAX_REQUESTS) {
    aiRateBuckets.set(firebaseUid, timestamps);
    return false;
  }
  timestamps.push(now);
  aiRateBuckets.set(firebaseUid, timestamps);
  // Periodic pruning if map grows
  if (aiRateBuckets.size > 500) {
    for (const [k, list] of aiRateBuckets.entries()) {
      if (list.every((t) => t <= cutoff)) aiRateBuckets.delete(k);
    }
  }
  return true;
}

function handleAiErrorResponse(res: express.Response, error: unknown) {
  if (
    error instanceof AiAuthorizationError ||
    error instanceof AiNotFoundError ||
    error instanceof AiValidationError
  ) {
    res.status(error.statusCode).json({
      error: error.message,
      retryable: false,
    });
    return;
  }
  if (error instanceof GeminiConfigError) {
    res.status(503).json({
      error: error.message,
      code: error.code,
      retryable: false,
    });
    return;
  }
  if (error instanceof GeminiTimeoutError) {
    res.status(504).json({
      error: error.message,
      code: error.code,
      retryable: true,
    });
    return;
  }
  if (error instanceof GeminiUpstreamError) {
    res.status(error.statusCode).json({
      error: error.message,
      code: error.code,
      retryable: error.retryable,
    });
    return;
  }

  const message =
    error instanceof Error ? error.message : 'Unable to process AI assistant request.';
  res.status(500).json({
    error: message,
    retryable: true,
  });
}

const aiSyncWorkspaceSchema = z.object({
  pets: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().trim().min(1).max(100),
        category: z.string().trim().min(1).max(80),
        species: z.string().trim().min(1).max(100),
        breed: z.string().trim().max(120).nullable().optional(),
        gender: z.string().trim().max(40).nullable().optional(),
        dateOfBirth: z.string().trim().max(30).nullable().optional(),
        approximateAge: z.string().trim().max(60).nullable().optional(),
        color: z.string().trim().max(80).nullable().optional(),
        weight: z.string().trim().max(40).nullable().optional(),
        foodPreferences: z.string().trim().max(500).nullable().optional(),
        dietaryRestrictions: z.string().trim().max(500).nullable().optional(),
        allergies: z.string().trim().max(500).nullable().optional(),
        specialCareRequirements: z.string().trim().max(1000).nullable().optional(),
        activityLevel: z.string().trim().max(60).nullable().optional(),
        description: z.string().trim().max(2000).nullable().optional(),
        sterilizationStatus: z.string().trim().max(60).nullable().optional(),
        petStatus: z.string().trim().max(40).optional(),
      }),
    )
    .max(50),
  careSchedules: z
    .array(
      z.object({
        id: z.string().uuid(),
        petId: z.string().uuid(),
        title: z.string().trim().min(1).max(140),
        description: z.string().trim().max(1500).nullable().optional(),
        taskType: z.string().trim().min(1).max(80),
        scheduledTime: z.string().trim().max(20).nullable().optional(),
        priority: z.string().trim().max(20).optional(),
        repeatFrequency: z.string().trim().min(1).max(40),
        startDate: z.string().trim().min(8).max(20),
        endDate: z.string().trim().max(20).nullable().optional(),
        timezone: z.string().trim().max(80).optional(),
        isActive: z.boolean(),
      }),
    )
    .max(60)
    .optional(),
  careTasks: z
    .array(
      z.object({
        id: z.string().uuid(),
        petId: z.string().uuid(),
        title: z.string().trim().min(1).max(140),
        description: z.string().trim().max(1500).nullable().optional(),
        taskType: z.string().trim().min(1).max(80),
        scheduledDate: z.string().trim().min(8).max(20),
        scheduledTime: z.string().trim().max(20).nullable().optional(),
        timezone: z.string().trim().max(80).optional(),
        priority: z.string().trim().max(20).optional(),
        status: z.enum(['pending', 'completed']).optional(),
      }),
    )
    .max(150)
    .optional(),
  careCompletions: z
    .array(
      z.object({
        id: z.string().uuid(),
        taskId: z.string().uuid(),
        petId: z.string().uuid(),
        completedAt: z.string().trim().min(4).max(60),
        notes: z.string().trim().max(1500).nullable().optional(),
      }),
    )
    .max(100)
    .optional(),
});

const aiConversationCreateSchema = z.object({
  petId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(120).optional(),
});

const aiConversationRenameSchema = z.object({
  title: z.string().trim().min(1, 'Conversation title cannot be empty.').max(120),
});

const aiChatSchema = z.object({
  conversationId: z.string().uuid().nullable().optional(),
  petId: z.string().uuid().nullable().optional(),
  message: z
    .string()
    .trim()
    .min(1, 'Please enter a question before sending.')
    .max(2000, 'Questions must be 2,000 characters or fewer.'),
  timezone: z.string().trim().max(80).optional(),
});

app.post('/api/ai/sync-workspace', requireAuth, async (req: AuthRequest, res) => {
  const parsed = aiSyncWorkspaceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid sync payload.' });
    return;
  }

  try {
    const result = await syncOwnerWorkspaceSnapshot(req.user!, parsed.data);
    res.json(result);
  } catch (error) {
    handleAiErrorResponse(res, error);
  }
});

app.get('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
  const petIdQuery = typeof req.query['petId'] === 'string' ? req.query['petId'].trim() : '';
  if (petIdQuery && petIdQuery !== 'all') {
    const idCheck = uuidParamSchema.safeParse(petIdQuery);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid pet filter identifier.' });
      return;
    }
  }

  try {
    await ensureOwnerUserForAi(req.user!);
    const conversations = await listAiConversations(
      req.user!.uid,
      petIdQuery && petIdQuery !== 'all' ? petIdQuery : undefined,
    );
    res.json({ conversations });
  } catch (error) {
    handleAiErrorResponse(res, error);
  }
});

app.post('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
  const parsed = aiConversationCreateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid conversation data.' });
    return;
  }

  try {
    await ensureOwnerUserForAi(req.user!);
    const conversation = await createAiConversation(req.user!.uid, parsed.data);
    res.status(201).json({ conversation });
  } catch (error) {
    handleAiErrorResponse(res, error);
  }
});

app.get('/api/ai/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid conversation identifier.' });
    return;
  }

  try {
    await ensureOwnerUserForAi(req.user!);
    const detail = await getAiConversationDetail(req.user!.uid, idCheck.data);
    res.json(detail);
  } catch (error) {
    handleAiErrorResponse(res, error);
  }
});

app.patch('/api/ai/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid conversation identifier.' });
    return;
  }

  const parsed = aiConversationRenameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid title.' });
    return;
  }

  try {
    await ensureOwnerUserForAi(req.user!);
    const conversation = await renameAiConversation(req.user!.uid, idCheck.data, parsed.data.title);
    res.json({ conversation });
  } catch (error) {
    handleAiErrorResponse(res, error);
  }
});

app.post('/api/ai/conversations/:id/clear', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid conversation identifier.' });
    return;
  }

  try {
    await ensureOwnerUserForAi(req.user!);
    const conversation = await clearAiConversation(req.user!.uid, idCheck.data);
    res.json({ conversation, cleared: true });
  } catch (error) {
    handleAiErrorResponse(res, error);
  }
});

app.delete('/api/ai/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid conversation identifier.' });
    return;
  }

  try {
    await ensureOwnerUserForAi(req.user!);
    const result = await deleteAiConversation(req.user!.uid, idCheck.data);
    res.json(result);
  } catch (error) {
    handleAiErrorResponse(res, error);
  }
});

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  const parsed = aiChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid chat message.' });
    return;
  }

  if (!checkAiRateLimit(req.user!.uid)) {
    await logRateLimitedAttempt(req.user!.uid, parsed.data.conversationId);
    res.status(429).json({
      error: 'You are sending questions too quickly. Please wait a few seconds and try again.',
      code: 'RATE_LIMITED',
      retryable: true,
    });
    return;
  }

  try {
    const result = await sendAiChatMessage({
      decodedToken: req.user!,
      conversationId: parsed.data.conversationId,
      petId: parsed.data.petId,
      message: parsed.data.message,
      timezone: parsed.data.timezone,
    });
    res.json(result);
  } catch (error) {
    handleAiErrorResponse(res, error);
  }
});

// ============================================================================
// PHASE 6: VETERINARIAN PORTAL, APPOINTMENTS, CONSULTATIONS, PRESCRIPTIONS & CHAT
// ============================================================================

function handlePortalError(res: express.Response, error: unknown) {
  if (
    error instanceof PortalAuthorizationError ||
    error instanceof PortalNotFoundError ||
    error instanceof PortalValidationError ||
    error instanceof PortalConflictError ||
    error instanceof AdminGuardError
  ) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  res.status(500).json({ error: sanitizePublicErrorMessage(error, 'Unable to process request.') });
}

const vetOnboardingSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  email: z.string().trim().email().max(180).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  qualification: z.string().trim().max(180).nullable().optional(),
  specialization: z.string().trim().min(2, 'Specialization is required.').max(140),
  yearsExperience: z.number().int().min(0).max(80),
  licenseNumber: z.string().trim().min(2, 'License number is required.').max(100),
  clinicName: z.string().trim().min(2, 'Clinic or hospital name is required.').max(160),
  clinicAddress: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  postalCode: z.string().trim().max(30).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  googlePlaceId: z.string().trim().max(200).nullable().optional(),
  bio: z.string().trim().max(2500).nullable().optional(),
  consultationFeeCents: z.number().int().min(0).max(1000000).nullable().optional(),
  currency: z.string().trim().min(3).max(6).optional(),
  supportedCategories: z.array(z.string().trim().min(1).max(60)).max(15).optional(),
});

app.get('/api/vet/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await getVetPortalMe(req.user!);
    res.json(data);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.put('/api/vet/onboarding', requireAuth, async (req: AuthRequest, res) => {
  const parsed = vetOnboardingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid onboarding details.' });
    return;
  }
  try {
    const profile = await upsertVetOnboardingProfile(req.user!, parsed.data);
    res.json({ profile });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post(
  '/api/vet/profile-photo',
  requireAuth,
  (req: AuthRequest, res, next) => {
    photoUploadMiddleware.single('photo')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'Photo must be 8 MB or smaller.'
              : 'Invalid photo upload request.',
        });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Please select an image file.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Unsupported image format. Allowed: JPEG, PNG, WebP, GIF.' });
      return;
    }
    try {
      const uploaded = await uploadScopedMediaObject({
        ownerFirebaseUid: req.user!.uid,
        scope: 'vet-photos',
        entityId: req.user!.uid,
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const profile = await setVetProfilePhoto(req.user!, uploaded.storagePath);
      res.status(201).json({ profile });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.post(
  '/api/vet/documents',
  requireAuth,
  (req: AuthRequest, res, next) => {
    documentUploadMiddleware.single('document')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'Document must be 8 MB or smaller.'
              : 'Invalid document upload request.',
        });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a document to upload.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_DOCUMENT_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Allowed formats: PDF, JPEG, PNG, WebP.' });
      return;
    }
    const rawCat = typeof req.body?.['documentCategory'] === 'string' ? req.body['documentCategory'] : 'license';
    const documentCategory = (
      ['qualification', 'license', 'profile_photo', 'other'].includes(rawCat) ? rawCat : 'license'
    ) as 'qualification' | 'license' | 'profile_photo' | 'other';
    const documentName =
      typeof req.body?.['documentName'] === 'string' && req.body['documentName'].trim()
        ? req.body['documentName'].trim().slice(0, 120)
        : req.file.originalname.slice(0, 120);

    try {
      const uploaded = await uploadScopedMediaObject({
        ownerFirebaseUid: req.user!.uid,
        scope: 'vet-credentials',
        entityId: documentCategory,
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const document = await addVetCredentialDocument(req.user!, {
        documentCategory,
        documentName,
        storagePath: uploaded.storagePath,
        mimeType: detectedMime,
        byteSize: req.file.size,
      });
      res.status(201).json({ document });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.delete('/api/vet/documents/:docId', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['docId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid document identifier.' });
    return;
  }
  try {
    const result = await deleteVetCredentialDocument(req.user!, idCheck.data);
    if (!result) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json(result);
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Admin Veterinarian Verification Queue (PostgreSQL Authoritative)
app.get('/api/admin/vet-verifications', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const profiles = await listVetVerificationsForAdmin();
    res.json({ veterinarians: profiles });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const adminVetVerifySchema = z.object({
  status: z.enum(['verified', 'rejected', 'pending', 'requires_info']),
  rejectionReason: z.string().trim().max(500).nullable().optional(),
});

app.patch(
  '/api/admin/vet-verifications/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid veterinarian profile identifier.' });
      return;
    }
    const parsed = adminVetVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification status payload.' });
      return;
    }
    try {
      const updated = await adminSetVetVerificationStatus({
        profileId: idCheck.data,
        adminFirebaseUid: req.user!.uid,
        status: parsed.data.status,
        rejectionReason: parsed.data.rejectionReason,
      });
      if (!updated) {
        res.status(404).json({ error: 'Veterinarian profile not found.' });
        return;
      }
      await recordPlatformAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorFirebaseUid: req.user!.uid,
        actorRole: 'admin',
        action: `vet_verification_${parsed.data.status}`,
        affectedEntity: 'veterinarian_profile',
        entityId: updated.id,
        summary: `Set Dr. ${updated.fullName} verification status to ${parsed.data.status}${
          parsed.data.rejectionReason ? `: ${parsed.data.rejectionReason}` : ''
        }`,
        requestId: req.requestId,
      });
      res.json({ veterinarian: updated });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

const adminVetSuspendSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().max(500).nullable().optional(),
});

app.patch(
  '/api/admin/vet-verifications/:id/suspend',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid veterinarian profile identifier.' });
      return;
    }
    const parsed = adminVetSuspendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid suspension payload.' });
      return;
    }
    try {
      const updated = await adminSuspendVetAccount({
        profileId: idCheck.data,
        adminFirebaseUid: req.user!.uid,
        suspended: parsed.data.suspended,
        reason: parsed.data.reason,
      });
      if (!updated) {
        res.status(404).json({ error: 'Veterinarian profile not found.' });
        return;
      }
      await recordPlatformAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorFirebaseUid: req.user!.uid,
        actorRole: 'admin',
        action: parsed.data.suspended ? 'vet_suspended' : 'vet_reactivated',
        affectedEntity: 'veterinarian_profile',
        entityId: updated.id,
        summary: `${parsed.data.suspended ? 'Suspended' : 'Reactivated'} Dr. ${updated.fullName}`,
        requestId: req.requestId,
      });
      res.json({ veterinarian: updated });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.get(
  '/api/admin/vet-verifications/:id/history',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid veterinarian profile identifier.' });
      return;
    }
    try {
      const history = await listVetVerificationHistory(idCheck.data);
      res.json({ history });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

// Admin review queue for existing users requesting Veterinarian onboarding / role transition
app.get('/api/admin/vet-role-requests', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const requests = await listVeterinarianRoleRequestsForAdmin();
    res.json({ requests });
  } catch (error) {
    res.status(500).json({
      error: sanitizePublicErrorMessage(error, 'Unable to load veterinarian role-change requests.'),
    });
  }
});

const vetRoleRequestDecisionSchema = z.object({
  decision: z.enum(['approve_pending_docs', 'approve_verified', 'reject']),
  reviewNotes: z.string().trim().max(500).nullable().optional(),
});

app.patch(
  '/api/admin/vet-role-requests/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid role-change request identifier.' });
      return;
    }
    const parsed = vetRoleRequestDecisionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid decision payload.' });
      return;
    }
    try {
      const result = await reviewVeterinarianRoleRequest({
        requestId: idCheck.data,
        adminUser: req.dbUser!,
        decision: parsed.data.decision,
        reviewNotes: parsed.data.reviewNotes ?? null,
        traceRequestId: req.requestId ?? null,
      });
      if (!result) {
        res.status(404).json({ error: 'Veterinarian role-change request not found.' });
        return;
      }
      res.json(result);
    } catch (error) {
      if (error instanceof RoleChangeRequestError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Unable to review veterinarian role-change request.'),
      });
    }
  },
);

// Veterinarian Dashboard & Verified Clinical Routes
app.get('/api/vet/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dashboard = await getVetDashboardOverview(req.user!);
    res.json(dashboard);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/vet/availability', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { vetProfile } = await requireVerifiedVetProfile(req.user!);
    const slots = await listVetAvailability(vetProfile.id);
    res.json({ availability: slots });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const vetAvailabilitySchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
  specificDate: dateIsoSchema.nullable().optional(),
  startTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/),
  slotDurationMinutes: z.number().int().min(10).max(180).default(30),
  timezone: z.string().trim().max(80).default('UTC'),
  isAvailable: z.boolean().optional(),
  blockReason: z.string().trim().max(240).nullable().optional(),
});

app.post('/api/vet/availability', requireAuth, async (req: AuthRequest, res) => {
  const parsed = vetAvailabilitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid availability rule.' });
    return;
  }
  try {
    const slot = await createVetAvailabilitySlot(req.user!, parsed.data);
    res.status(201).json({ slot });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.patch('/api/vet/availability/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid availability slot identifier.' });
    return;
  }
  const parsed = vetAvailabilitySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid availability update.' });
    return;
  }
  try {
    const slot = await updateVetAvailabilitySlot(req.user!, idCheck.data, parsed.data);
    res.json({ slot });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.delete('/api/vet/availability/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid availability slot identifier.' });
    return;
  }
  try {
    const deleted = await deleteVetAvailabilitySlot(req.user!, idCheck.data);
    if (!deleted) {
      res.status(404).json({ error: 'Availability slot not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/vet/patients', requireAuth, async (req: AuthRequest, res) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : '';
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : '';
    const patients = await listVetAuthorizedPatients(req.user!, { search, category });
    res.json({ patients });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/vet/patients/:petId', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['petId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid pet identifier.' });
    return;
  }
  try {
    const chart = await getVetAuthorizedPatientChart(req.user!, idCheck.data);
    res.json(chart);
  } catch (error) {
    handlePortalError(res, error);
  }
});

const weightEntrySchema = z.object({
  weightLabel: z.string().trim().min(1, 'Weight measurement is required.').max(60),
  weightKg: z.string().trim().max(20).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

app.post('/api/vet/patients/:petId/weight', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['petId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid pet identifier.' });
    return;
  }
  const parsed = weightEntrySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid weight entry.' });
    return;
  }
  try {
    const entry = await addWeightHistoryEntry(req.user!, 'veterinarian', {
      petId: idCheck.data,
      ...parsed.data,
    });
    res.status(201).json({ entry });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const vetVaccinationSchema = z.object({
  consultationId: z.string().uuid().nullable().optional(),
  vaccineName: z.string().trim().min(1, 'Vaccine name is required.').max(140),
  batchNumber: z.string().trim().max(80).nullable().optional(),
  administeredDate: dateIsoSchema,
  nextDueDate: dateIsoSchema.nullable().optional().or(z.literal('')),
  notes: z.string().trim().max(1000).nullable().optional(),
});

app.post('/api/vet/patients/:petId/vaccinations', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['petId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid pet identifier.' });
    return;
  }
  const parsed = vetVaccinationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid vaccination payload.' });
    return;
  }
  try {
    const vaccination = await recordVetVaccination(req.user!, {
      petId: idCheck.data,
      ...parsed.data,
      nextDueDate: parsed.data.nextDueDate || null,
    });
    res.status(201).json({ vaccination });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/vet/appointments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
    const appointmentsList = await listVetAppointments(req.user!, status);
    res.json({ appointments: appointmentsList });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const vetAppointmentActionSchema = z.object({
  action: z.enum(['confirm', 'reject', 'reschedule', 'complete', 'cancel']),
  rejectionReason: z.string().trim().max(500).nullable().optional(),
  cancellationReason: z.string().trim().max(500).nullable().optional(),
  rescheduleReason: z.string().trim().max(500).nullable().optional(),
  vetNotes: z.string().trim().max(1500).nullable().optional(),
  appointmentDate: dateIsoSchema.optional(),
  startTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/).optional(),
  endTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/).optional(),
  followUpRecommendedDate: dateIsoSchema.nullable().optional().or(z.literal('')),
});

app.patch('/api/vet/appointments/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid appointment identifier.' });
    return;
  }
  const parsed = vetAppointmentActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid appointment update.' });
    return;
  }
  try {
    const appointment = await vetUpdateAppointment(req.user!, idCheck.data, {
      ...parsed.data,
      followUpRecommendedDate: parsed.data.followUpRecommendedDate || null,
    });
    res.json({ appointment });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post(
  '/api/vet/clinical-upload',
  requireAuth,
  (req: AuthRequest, res, next) => {
    documentUploadMiddleware.single('file')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'File must be 8 MB or smaller.'
              : 'Invalid upload request.',
        });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a file to upload.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_DOCUMENT_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Allowed formats: PDF, JPEG, PNG, WebP.' });
      return;
    }
    const rawScope = req.body?.['scope'] === 'prescriptions' ? 'prescriptions' : 'consultations';
    const petId = typeof req.body?.['petId'] === 'string' ? req.body['petId'].trim() : 'general';
    try {
      await requireVerifiedVetProfile(req.user!);
      const uploaded = await uploadScopedMediaObject({
        ownerFirebaseUid: req.user!.uid,
        scope: rawScope,
        entityId: petId,
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const signedUrl = await createSignedMediaUrl(uploaded.storagePath);
      res.status(201).json({
        storagePath: uploaded.storagePath,
        documentName: req.file.originalname.slice(0, 120),
        mimeType: detectedMime,
        byteSize: req.file.size,
        signedUrl,
      });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.get('/api/vet/consultations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await listVetConsultations(req.user!);
    res.json({ consultations: list });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const consultationCreateSchema = z.object({
  petId: z.string().uuid(),
  appointmentId: z.string().uuid().nullable().optional(),
  consultationDate: dateIsoSchema,
  symptomsReported: z.string().trim().max(2000).nullable().optional(),
  clinicalObservations: z.string().trim().min(2, 'Clinical observations are required.').max(3000),
  examinationNotes: z.string().trim().max(3000).nullable().optional(),
  diagnosis: z.string().trim().min(2, 'Diagnosis is required.').max(1500),
  treatmentPlan: z.string().trim().min(2, 'Treatment plan is required.').max(3000),
  followUpRecommendations: z.string().trim().max(1500).nullable().optional(),
  followUpDate: dateIsoSchema.nullable().optional().or(z.literal('')),
  attachedDocuments: z
    .array(
      z.object({
        documentName: z.string().trim().min(1).max(160),
        storagePath: z.string().trim().min(1).max(400),
        mimeType: z.string().trim().min(1).max(100),
        byteSize: z.number().int().min(0),
      }),
    )
    .max(10)
    .optional(),
  sharedWithOwner: z.boolean().optional(),
});

app.post('/api/vet/consultations', requireAuth, async (req: AuthRequest, res) => {
  const parsed = consultationCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid consultation payload.' });
    return;
  }
  try {
    const consultation = await createConsultation(req.user!, {
      ...parsed.data,
      followUpDate: parsed.data.followUpDate || null,
    });
    res.status(201).json({ consultation });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const consultationNoteSchema = z.object({
  noteText: z.string().trim().min(2, 'Note text cannot be empty.').max(2000),
  noteType: z.enum(['clinical_addendum', 'follow_up_note']).optional(),
});

app.post('/api/vet/consultations/:id/notes', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid consultation identifier.' });
    return;
  }
  const parsed = consultationNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid addendum note.' });
    return;
  }
  try {
    const note = await addConsultationNote(req.user!, idCheck.data, parsed.data);
    res.status(201).json({ note });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/vet/prescriptions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await listVetPrescriptions(req.user!);
    res.json({ prescriptions: list });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const prescriptionCreateSchema = z.object({
  petId: z.string().uuid(),
  consultationId: z.string().uuid().nullable().optional(),
  appointmentId: z.string().uuid().nullable().optional(),
  medicationName: z.string().trim().min(1, 'Medication name is required.').max(200),
  dosage: z.string().trim().min(1, 'Dosage is required.').max(140),
  frequency: z.string().trim().min(1, 'Frequency is required.').max(140),
  duration: z.string().trim().min(1, 'Duration is required.').max(140),
  specialInstructions: z.string().trim().max(1500).nullable().optional(),
  documentStoragePath: z.string().trim().max(400).nullable().optional(),
  documentName: z.string().trim().max(160).nullable().optional(),
  documentMimeType: z.string().trim().max(100).nullable().optional(),
  sharedWithOwner: z.boolean().optional(),
});

app.post('/api/vet/prescriptions', requireAuth, async (req: AuthRequest, res) => {
  const parsed = prescriptionCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid prescription data.' });
    return;
  }
  try {
    const prescription = await createPrescription(req.user!, parsed.data);
    res.status(201).json({ prescription });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/vet/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await listVetOwnReviews(req.user!);
    res.json(data);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post('/api/vet/reviews/:id/respond', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid review identifier.' });
    return;
  }
  const respSchema = z.object({
    vetResponse: z.string().trim().min(2, 'Please write a response.').max(1500),
  });
  const parsed = respSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid response.' });
    return;
  }
  try {
    const review = await respondToVetReview(req.user!, idCheck.data, parsed.data.vetResponse);
    res.json({ review });
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Pet Owner Portal Routes: Directory, Appointments, Consent, Health Records & Reviews
const ownerSyncPetsSchema = z.object({
  pets: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string().trim().min(1).max(100),
      category: z.string().trim().min(1).max(80),
      species: z.string().trim().min(1).max(100),
      breed: z.string().trim().max(120).nullable().optional(),
      gender: z.string().trim().max(40).nullable().optional(),
      dateOfBirth: z.string().trim().max(30).nullable().optional(),
      approximateAge: z.string().trim().max(60).nullable().optional(),
      color: z.string().trim().max(80).nullable().optional(),
      weight: z.string().trim().max(40).nullable().optional(),
      microchipId: z.string().trim().max(80).nullable().optional(),
      foodPreferences: z.string().trim().max(500).nullable().optional(),
      dietaryRestrictions: z.string().trim().max(500).nullable().optional(),
      allergies: z.string().trim().max(500).nullable().optional(),
      specialCareRequirements: z.string().trim().max(1000).nullable().optional(),
      activityLevel: z.string().trim().max(60).nullable().optional(),
      description: z.string().trim().max(2000).nullable().optional(),
      sterilizationStatus: z.string().trim().max(60).nullable().optional(),
      emergencyContact: z.string().trim().max(200).nullable().optional(),
      petStatus: z.string().trim().max(40).optional(),
      primaryPhotoUrl: z.string().trim().max(2000).nullable().optional(),
    }),
  ).max(60),
});

app.post('/api/owner/sync-pets', requireAuth, async (req: AuthRequest, res) => {
  const parsed = ownerSyncPetsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid pet sync data.' });
    return;
  }
  try {
    const result = await syncOwnerPetsForPortal(req.user!, parsed.data.pets);
    res.json(result);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/vets/directory', requireAuth, async (req: AuthRequest, res) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const city = typeof req.query['city'] === 'string' ? req.query['city'] : undefined;
    const specialization =
      typeof req.query['specialization'] === 'string' ? req.query['specialization'] : undefined;
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const vets = await listVerifiedVeterinarians({ search, city, specialization, category });
    res.json({ veterinarians: vets });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/vets/:profileId', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['profileId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid veterinarian profile identifier.' });
    return;
  }
  try {
    const detail = await getPublicVerifiedVeterinarianDetail(idCheck.data);
    if (!detail) {
      res.status(404).json({ error: 'Verified veterinarian profile not found.' });
      return;
    }
    res.json(detail);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/vets/:profileId/slots', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['profileId']);
  const dateParam = typeof req.query['date'] === 'string' ? req.query['date'] : '';
  if (!idCheck.success || !dateIsoSchema.safeParse(dateParam).success) {
    res.status(400).json({ error: 'Please provide a valid veterinarian ID and YYYY-MM-DD date.' });
    return;
  }
  try {
    const data = await getAvailableTimeSlotsForDate(idCheck.data, dateParam);
    res.json(data);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/owner/appointments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await listOwnerAppointments(req.user!);
    res.json({ appointments: list });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const appointmentRequestSchema = z.object({
  petId: z.string().uuid(),
  veterinarianProfileId: z.string().uuid(),
  appointmentDate: dateIsoSchema,
  startTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/).optional(),
  timezone: z.string().trim().max(80).default('UTC'),
  reason: z.string().trim().min(2, 'Please provide a visit reason.').max(500),
  ownerNotes: z.string().trim().max(1500).nullable().optional(),
  shareFullHistory: z.boolean().optional(),
});

app.post('/api/owner/appointments', requireAuth, async (req: AuthRequest, res) => {
  const parsed = appointmentRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid appointment request.' });
    return;
  }
  try {
    const created = await requestAppointment(req.user!, parsed.data);
    res.status(201).json({ appointment: created[0] });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.patch('/api/owner/appointments/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid appointment identifier.' });
    return;
  }
  const reason = typeof req.body?.['reason'] === 'string' ? req.body['reason'] : null;
  try {
    const appointment = await ownerCancelAppointment(req.user!, idCheck.data, reason);
    res.json({ appointment });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/owner/patient-access', requireAuth, async (req: AuthRequest, res) => {
  try {
    const grants = await listOwnerPatientAccessGrants(req.user!.uid);
    res.json({ grants });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const patientAccessSchema = z.object({
  petId: z.string().uuid(),
  veterinarianProfileId: z.string().uuid(),
  accessScope: z.enum(['full_history', 'appointment_limited']).default('full_history'),
});

app.post('/api/owner/patient-access', requireAuth, async (req: AuthRequest, res) => {
  const parsed = patientAccessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid access payload.' });
    return;
  }
  try {
    const access = await grantOrUpdatePatientAccess({
      ownerFirebaseUid: req.user!.uid,
      petId: parsed.data.petId,
      veterinarianProfileId: parsed.data.veterinarianProfileId,
      accessScope: parsed.data.accessScope,
      grantedVia: 'owner_explicit',
    });
    res.status(201).json({ access });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.delete('/api/owner/patient-access', requireAuth, async (req: AuthRequest, res) => {
  const revokeSchema = z.object({
    petId: z.string().uuid(),
    veterinarianProfileId: z.string().uuid(),
  });
  const parsed = revokeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid petId and veterinarianProfileId are required.' });
    return;
  }
  try {
    const revoked = await revokePatientAccess(
      req.user!.uid,
      parsed.data.petId,
      parsed.data.veterinarianProfileId,
    );
    if (!revoked) {
      res.status(404).json({ error: 'Access grant not found.' });
      return;
    }
    res.json({ revoked: true, access: revoked });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/owner/health-overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const petId = typeof req.query['petId'] === 'string' ? req.query['petId'] : undefined;
    const overview = await listOwnerPetHealthOverview(req.user!, petId);
    res.json(overview);
  } catch (error) {
    handlePortalError(res, error);
  }
});

const ownerObservationSchema = z.object({
  petId: z.string().uuid(),
  recordType: z.string().trim().min(2).max(80),
  title: z.string().trim().min(2).max(160),
  diagnosis: z.string().trim().max(500).nullable().optional(),
  treatmentNotes: z.string().trim().max(1500).nullable().optional(),
});

app.post('/api/owner/health-observations', requireAuth, async (req: AuthRequest, res) => {
  const parsed = ownerObservationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid observation data.' });
    return;
  }
  try {
    const observation = await addOwnerHealthObservation(req.user!, parsed.data);
    res.status(201).json({ observation });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post('/api/owner/weight', requireAuth, async (req: AuthRequest, res) => {
  const parsed = weightEntrySchema
    .extend({ petId: z.string().uuid() })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid weight log.' });
    return;
  }
  try {
    const entry = await addWeightHistoryEntry(req.user!, 'pet_owner', parsed.data);
    res.status(201).json({ entry });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const reviewCreateSchema = z.object({
  appointmentId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  reviewText: z.string().trim().max(1500).nullable().optional(),
});

app.post('/api/owner/reviews', requireAuth, async (req: AuthRequest, res) => {
  const parsed = reviewCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review submission.' });
    return;
  }
  try {
    const review = await submitAppointmentReview(req.user!, parsed.data);
    res.status(201).json({ review });
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Veterinarian–Owner Secure Messaging
app.get('/api/chat/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const role = req.query['role'] === 'veterinarian' ? 'veterinarian' : 'pet_owner';
    const conversations = await listChatConversationsForUser(req.user!, role);
    res.json({ conversations });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const chatCreateSchema = z.object({
  veterinarianProfileId: z.string().uuid().optional(),
  ownerFirebaseUid: z.string().trim().min(1).optional(),
  petId: z.string().uuid().nullable().optional(),
  appointmentId: z.string().uuid().nullable().optional(),
});

app.post('/api/chat/conversations', requireAuth, async (req: AuthRequest, res) => {
  const parsed = chatCreateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid conversation request.' });
    return;
  }
  try {
    const conversation = await getOrCreateChatConversation(req.user!, parsed.data);
    res.status(201).json({ conversation });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/chat/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid conversation identifier.' });
    return;
  }
  try {
    const messages = await getConversationMessages(req.user!, idCheck.data);
    res.json({ messages });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post('/api/chat/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid conversation identifier.' });
    return;
  }
  const msgSchema = z.object({
    messageText: z.string().trim().min(1, 'Message cannot be empty.').max(2000),
  });
  const parsed = msgSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid message.' });
    return;
  }
  try {
    const message = await sendChatMessage(req.user!, idCheck.data, parsed.data.messageText);
    res.status(201).json({ message });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.patch('/api/chat/conversations/:id/read', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid conversation identifier.' });
    return;
  }
  try {
    const result = await markChatConversationRead(req.user!, idCheck.data);
    res.json(result);
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Unified Notifications
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const items = await listPortalNotifications(req.user!);
    res.json({ notifications: items });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await markAllPortalNotificationsRead(req.user!);
    res.json({ updated: true });
  } catch (error) {
    handlePortalError(res, error);
  }
});

// ============================================================================
// PHASE 7: PET BUSINESS MARKETPLACE ROUTES
// ============================================================================

app.get('/api/marketplace/categories', async (_req, res) => {
  try {
    const categories = await listMarketplaceCategories(false);
    res.json({ categories });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/marketplace/businesses', async (req, res) => {
  try {
    const businessesList = await listPublicMarketplaceBusinesses({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      category: typeof req.query['category'] === 'string' ? req.query['category'] : undefined,
      species: typeof req.query['species'] === 'string' ? req.query['species'] : undefined,
      city: typeof req.query['city'] === 'string' ? req.query['city'] : undefined,
      sort: typeof req.query['sort'] === 'string' ? req.query['sort'] : undefined,
    });
    res.json({ businesses: businessesList });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/marketplace/businesses/:businessId', async (req, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['businessId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid business identifier.' });
    return;
  }
  try {
    const profile = await getPublicBusinessProfile(idCheck.data);
    res.json(profile);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/marketplace/businesses/:businessId/slots', async (req, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['businessId']);
  const serviceId = typeof req.query['serviceId'] === 'string' ? req.query['serviceId'] : '';
  const date = typeof req.query['date'] === 'string' ? req.query['date'] : '';
  const staffId = typeof req.query['staffId'] === 'string' && req.query['staffId'] ? req.query['staffId'] : null;

  if (!idCheck.success || !uuidParamSchema.safeParse(serviceId).success) {
    res.status(400).json({ error: 'Valid businessId and serviceId are required.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Date must be formatted as YYYY-MM-DD.' });
    return;
  }
  if (staffId && !uuidParamSchema.safeParse(staffId).success) {
    res.status(400).json({ error: 'Invalid staffId.' });
    return;
  }

  try {
    const result = await getAvailableBusinessSlotsForDate({
      businessId: idCheck.data,
      serviceId,
      date,
      staffId,
    });
    res.json(result);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/marketplace/services', async (req, res) => {
  try {
    const minPriceInr =
      typeof req.query['minPriceInr'] === 'string' && req.query['minPriceInr'] !== ''
        ? Number(req.query['minPriceInr'])
        : undefined;
    const maxPriceInr =
      typeof req.query['maxPriceInr'] === 'string' && req.query['maxPriceInr'] !== ''
        ? Number(req.query['maxPriceInr'])
        : undefined;

    const servicesList = await listPublicMarketplaceServices({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      category: typeof req.query['category'] === 'string' ? req.query['category'] : undefined,
      species: typeof req.query['species'] === 'string' ? req.query['species'] : undefined,
      city: typeof req.query['city'] === 'string' ? req.query['city'] : undefined,
      minPriceInr: Number.isFinite(minPriceInr) ? minPriceInr : undefined,
      maxPriceInr: Number.isFinite(maxPriceInr) ? maxPriceInr : undefined,
      sort: typeof req.query['sort'] === 'string' ? req.query['sort'] : undefined,
    });
    res.json({ services: servicesList });
  } catch (error) {
    handlePortalError(res, error);
  }
});

// ============================================================================
// SMART NEARBY VETERINARIAN & PET SERVICE DISCOVERY ROUTES
// ============================================================================

const discoveryNearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  locationLabel: z.string().trim().max(180).optional(),
  approximate: z.enum(['true', 'false']).optional(),
  radiusKm: z.coerce.number().min(1).max(100).optional(),
  q: z.string().trim().max(160).optional(),
  category: z
    .enum([
      'all',
      'veterinary_clinic',
      'pet_hospital',
      'grooming',
      'boarding',
      'daycare',
      'training',
      'sitting',
      'transport',
      'walking',
      'pet_shop',
      'other',
    ])
    .optional(),
  species: z.string().trim().max(80).optional(),
  city: z.string().trim().max(100).optional(),
  sort: z.enum(['nearest', 'rating', 'relevant']).optional(),
  verifiedOnly: z.enum(['true', 'false']).optional(),
  openNow: z.enum(['true', 'false']).optional(),
  includeExternal: z.enum(['true', 'false']).optional(),
});

function handleDiscoveryError(res: express.Response, error: unknown): void {
  if (error instanceof GoogleMapsQuotaError) {
    res.status(429).json({
      error: error.message,
      code: error.code,
    });
    return;
  }
  if (error instanceof GoogleMapsValidationError) {
    res.status(400).json({ error: error.message });
    return;
  }
  handlePortalError(res, error);
}

app.get('/api/discovery/config', (_req, res) => {
  res.json({
    mapsEnabled: isMapsIntegrationConfigured(),
  });
});

app.get('/api/discovery/geocode', async (req, res) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
  if (q.length < 2 || q.length > 200) {
    res.status(400).json({ error: 'Please enter at least 2 characters for a city, locality, or PIN code.' });
    return;
  }
  try {
    const locations = await geocodeAddressServer(q);
    res.json({ locations });
  } catch (error) {
    handleDiscoveryError(res, error);
  }
});

app.get('/api/discovery/reverse-geocode', async (req, res) => {
  const lat = Number(req.query['lat']);
  const lng = Number(req.query['lng']);
  if (!isValidCoordinatePair(lat, lng)) {
    res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
    return;
  }
  try {
    const location = await reverseGeocodeServer(lat, lng);
    res.json({ location });
  } catch (error) {
    handleDiscoveryError(res, error);
  }
});

app.get('/api/discovery/nearby', async (req, res) => {
  const parsed = discoveryNearbyQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid discovery parameters.' });
    return;
  }
  const hasLat = parsed.data.lat !== undefined;
  const hasLng = parsed.data.lng !== undefined;
  if (hasLat !== hasLng) {
    res.status(400).json({ error: 'Both lat and lng must be provided together.' });
    return;
  }
  if (hasLat && !isValidCoordinatePair(parsed.data.lat, parsed.data.lng)) {
    res.status(400).json({ error: 'Provided coordinates are invalid.' });
    return;
  }

  try {
    const data = await searchNearbyProviders({
      lat: parsed.data.lat ?? null,
      lng: parsed.data.lng ?? null,
      locationLabel: parsed.data.locationLabel ?? null,
      approximate: parsed.data.approximate === 'true',
      radiusKm: parsed.data.radiusKm ?? 10,
      q: parsed.data.q,
      category: parsed.data.category ?? 'all',
      species: parsed.data.species,
      city: parsed.data.city,
      sort: parsed.data.sort,
      verifiedOnly: parsed.data.verifiedOnly === 'true',
      openNow: parsed.data.openNow === 'true',
      includeExternal: parsed.data.includeExternal !== 'false',
    });
    res.json(data);
  } catch (error) {
    handleDiscoveryError(res, error);
  }
});

app.get('/api/discovery/veterinarians/:profileId', async (req, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['profileId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid veterinarian identifier.' });
    return;
  }
  try {
    const detail = await getPublicVerifiedVeterinarianDetail(idCheck.data);
    if (!detail) {
      res.status(404).json({ error: 'Verified veterinarian profile not found.' });
      return;
    }
    res.json(detail);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/discovery/places/:placeId', async (req, res) => {
  try {
    const detail = await getGooglePlaceDetailServer(String(req.params['placeId'] || ''));
    if (!detail) {
      res.status(404).json({ error: 'Place listing not found.' });
      return;
    }
    res.json({ place: detail });
  } catch (error) {
    handleDiscoveryError(res, error);
  }
});

app.get('/api/discovery/place-photo', async (req, res) => {
  const name = typeof req.query['name'] === 'string' ? req.query['name'] : '';
  const maxWidthPx = Number(req.query['maxWidthPx'] ?? 800);
  try {
    const { buffer, contentType } = await fetchGooglePlacePhotoBinary(
      name,
      Number.isFinite(maxWidthPx) ? maxWidthPx : 800,
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=1800');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  } catch (error) {
    if (error instanceof GoogleMapsValidationError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error instanceof GoogleMapsQuotaError) {
      res.status(429).json({ error: error.message, code: error.code });
      return;
    }
    res.status(404).json({ error: 'Place photo unavailable.' });
  }
});

// Owner Marketplace Bookings, Attachments, Reviews & Reports
app.get('/api/owner/marketplace-bookings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bookingsList = await listOwnerBusinessBookings(req.user!);
    res.json({ bookings: bookingsList });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const ownerBookingCreateSchema = z.object({
  businessId: z.string().uuid(),
  serviceId: z.string().uuid(),
  petId: z.string().uuid(),
  bookingDate: dateIsoSchema,
  startTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/),
  staffId: z.string().uuid().nullable().optional(),
  timezone: z.string().trim().max(80).optional(),
  serviceLocation: z.string().trim().max(120).nullable().optional(),
  ownerNotes: z.string().trim().max(1500).nullable().optional(),
});

app.post('/api/owner/marketplace-bookings', requireAuth, async (req: AuthRequest, res) => {
  const parsed = ownerBookingCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid booking request.' });
    return;
  }
  try {
    const booking = await createBusinessBooking(req.user!, parsed.data);
    res.status(201).json({ booking });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const ownerBookingActionSchema = z.object({
  action: z.enum(['cancel', 'reschedule']),
  reason: z.string().trim().max(500).nullable().optional(),
  bookingDate: dateIsoSchema.optional(),
  startTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/).optional(),
});

app.patch('/api/owner/marketplace-bookings/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid booking identifier.' });
    return;
  }
  const parsed = ownerBookingActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid booking update.' });
    return;
  }
  try {
    const booking = await ownerUpdateBusinessBooking(req.user!, idCheck.data, parsed.data);
    res.json({ booking });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post(
  '/api/owner/marketplace-bookings/:id/attachments',
  requireAuth,
  (req: AuthRequest, res, next) => {
    documentUploadMiddleware.single('file')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'Attachment must be 8 MB or smaller.'
              : 'Invalid attachment upload.',
        });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success || !req.file) {
      res.status(400).json({ error: 'Valid booking ID and file are required.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_DOCUMENT_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Allowed formats: PDF, JPEG, PNG, WebP.' });
      return;
    }
    try {
      const uploaded = await uploadScopedMediaObject({
        ownerFirebaseUid: req.user!.uid,
        scope: 'business-booking-attachments',
        entityId: idCheck.data,
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const booking = await addBusinessBookingAttachment(req.user!, idCheck.data, {
        name: req.file.originalname.slice(0, 120),
        storagePath: uploaded.storagePath,
        mimeType: detectedMime,
        byteSize: req.file.size,
      });
      res.status(201).json({ booking });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

const marketplaceReviewSchema = z.object({
  bookingId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1500).nullable().optional(),
});

app.post('/api/owner/marketplace-reviews', requireAuth, async (req: AuthRequest, res) => {
  const parsed = marketplaceReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review payload.' });
    return;
  }
  try {
    const review = await submitBusinessBookingReview(req.user!, parsed.data);
    res.status(201).json({ review });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post('/api/marketplace/services/:serviceId/report', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['serviceId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid service identifier.' });
    return;
  }
  const parsed = z.object({ reason: z.string().trim().min(5).max(500) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a reason (at least 5 characters).' });
    return;
  }
  try {
    const service = await reportMarketplaceService(req.user!, idCheck.data, parsed.data.reason);
    res.json({ service });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post('/api/marketplace/reviews/:reviewId/report', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['reviewId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid review identifier.' });
    return;
  }
  const parsed = z.object({ reason: z.string().trim().min(5).max(500) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a reason (at least 5 characters).' });
    return;
  }
  try {
    const review = await reportBusinessReview(req.user!, idCheck.data, parsed.data.reason);
    res.json({ review });
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Business Workspace Routes
app.get('/api/business/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await getBusinessPortalMe(req.user!);
    res.json(data);
  } catch (error) {
    handlePortalError(res, error);
  }
});

const businessOnboardingSchema = z.object({
  name: z.string().trim().min(2, 'Business name is required.').max(160),
  businessType: z.string().trim().min(2, 'Business category is required.').max(120),
  description: z.string().trim().max(3000).nullable().optional(),
  email: z.string().trim().email().max(180).nullable().optional().or(z.literal('')),
  phone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  location: z.string().trim().max(200).nullable().optional(),
  postalCode: z.string().trim().max(30).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  googlePlaceId: z.string().trim().max(200).nullable().optional(),
  website: z.string().trim().max(240).nullable().optional(),
  registrationNumber: z.string().trim().max(120).nullable().optional(),
  timezone: z.string().trim().max(80).nullable().optional(),
  operatingHours: z
    .record(
      z.string(),
      z.object({
        open: z.string(),
        close: z.string(),
        closed: z.boolean().optional(),
      }),
    )
    .nullable()
    .optional(),
  supportedSpecies: z.array(z.string().trim().min(1).max(80)).max(20).nullable().optional(),
  resubmitForVerification: z.boolean().optional(),
});

app.put('/api/business/onboarding', requireAuth, async (req: AuthRequest, res) => {
  const parsed = businessOnboardingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid business profile.' });
    return;
  }
  try {
    const business = await upsertBusinessOnboardingProfile(req.user!, {
      ...parsed.data,
      email: parsed.data.email || null,
    });
    res.json({ business });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post(
  '/api/business/media/:kind',
  requireAuth,
  (req: AuthRequest, res, next) => {
    photoUploadMiddleware.single('image')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'Image must be 8 MB or smaller.'
              : 'Invalid image upload request.',
        });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    const kind = req.params['kind'];
    if (kind !== 'logo' && kind !== 'cover' && kind !== 'gallery') {
      res.status(400).json({ error: 'Invalid media kind. Use logo, cover, or gallery.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please select an image file.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Allowed formats: JPEG, PNG, WebP, GIF.' });
      return;
    }
    const scopeMap = {
      logo: 'business-logos',
      cover: 'business-covers',
      gallery: 'business-photos',
    } as const;

    try {
      const uploaded = await uploadScopedMediaObject({
        ownerFirebaseUid: req.user!.uid,
        scope: scopeMap[kind],
        entityId: req.user!.uid,
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const business = await setBusinessMediaAsset(req.user!, kind, uploaded.storagePath);
      res.status(201).json({ business });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.delete('/api/business/gallery', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({ storagePath: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'storagePath is required.' });
    return;
  }
  try {
    const business = await removeBusinessGalleryPhoto(req.user!, parsed.data.storagePath);
    res.json({ business });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post(
  '/api/business/documents',
  requireAuth,
  (req: AuthRequest, res, next) => {
    documentUploadMiddleware.single('document')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'Document must be 8 MB or smaller.'
              : 'Invalid document upload.',
        });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a document.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_DOCUMENT_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Allowed formats: PDF, JPEG, PNG, WebP.' });
      return;
    }
    const documentCategory =
      typeof req.body?.['documentCategory'] === 'string' && req.body['documentCategory'].trim()
        ? req.body['documentCategory'].trim().slice(0, 60)
        : 'registration';
    const documentName =
      typeof req.body?.['documentName'] === 'string' && req.body['documentName'].trim()
        ? req.body['documentName'].trim().slice(0, 120)
        : req.file.originalname.slice(0, 120);

    try {
      const uploaded = await uploadScopedMediaObject({
        ownerFirebaseUid: req.user!.uid,
        scope: 'business-verification-docs',
        entityId: documentCategory,
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const document = await addBusinessVerificationDoc(req.user!, {
        documentCategory,
        documentName,
        storagePath: uploaded.storagePath,
        mimeType: detectedMime,
        byteSize: req.file.size,
      });
      res.status(201).json({ document });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.delete('/api/business/documents/:docId', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['docId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid document identifier.' });
    return;
  }
  try {
    const result = await deleteBusinessVerificationDoc(req.user!, idCheck.data);
    if (!result) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json(result);
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/business/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dashboard = await getBusinessDashboardOverview(req.user!);
    res.json(dashboard);
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Services CRUD
app.get('/api/business/services', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await listBusinessOwnServices(req.user!);
    res.json({ services: list });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const businessServiceSchema = z.object({
  name: z.string().trim().min(2, 'Service title is required.').max(160),
  category: z.string().trim().min(2, 'Category is required.').max(100),
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().trim().max(2500).nullable().optional(),
  durationMinutes: z.number().int().min(15).max(720),
  priceInr: z.number().min(0).max(500000),
  currency: z.string().trim().min(3).max(6).optional(),
  supportedSpeciesSlugs: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  serviceLocation: z.string().trim().max(120).optional(),
  bookingPolicy: z.string().trim().max(1000).nullable().optional(),
  isActive: z.boolean().optional(),
});

app.post('/api/business/services', requireAuth, async (req: AuthRequest, res) => {
  const parsed = businessServiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid service payload.' });
    return;
  }
  try {
    const service = await createBusinessService(req.user!, parsed.data);
    res.status(201).json({ service });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.patch('/api/business/services/:serviceId', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['serviceId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid service identifier.' });
    return;
  }
  const parsed = businessServiceSchema
    .partial()
    .extend({ isArchived: z.boolean().optional() })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid service update.' });
    return;
  }
  try {
    const service = await updateBusinessService(req.user!, idCheck.data, parsed.data);
    res.json({ service });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post(
  '/api/business/services/:serviceId/image',
  requireAuth,
  (req: AuthRequest, res, next) => {
    photoUploadMiddleware.single('image')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'Service image must be 8 MB or smaller.'
              : 'Invalid image upload.',
        });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['serviceId']);
    if (!idCheck.success || !req.file) {
      res.status(400).json({ error: 'Valid serviceId and image are required.' });
      return;
    }
    const detectedMime = detectValidatedMimeType(req.file.buffer, req.file.mimetype);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Allowed formats: JPEG, PNG, WebP, GIF.' });
      return;
    }
    try {
      const uploaded = await uploadScopedMediaObject({
        ownerFirebaseUid: req.user!.uid,
        scope: 'business-services',
        entityId: idCheck.data,
        buffer: req.file.buffer,
        mimeType: detectedMime,
      });
      const service = await addBusinessServiceImage(req.user!, idCheck.data, uploaded.storagePath);
      res.status(201).json({ service });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.delete('/api/business/services/:serviceId/image', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['serviceId']);
  const parsed = z.object({ storagePath: z.string().min(1) }).safeParse(req.body);
  if (!idCheck.success || !parsed.success) {
    res.status(400).json({ error: 'Valid serviceId and storagePath are required.' });
    return;
  }
  try {
    const service = await removeBusinessServiceImage(
      req.user!,
      idCheck.data,
      parsed.data.storagePath,
    );
    res.json({ service });
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Staff Management
app.get('/api/business/staff', requireAuth, async (req: AuthRequest, res) => {
  try {
    const staff = await listBusinessStaffMembers(req.user!);
    res.json({ staff });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const businessStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().max(40).nullable().optional(),
  role: z.enum(['business_owner', 'business_manager', 'service_staff']).default('service_staff'),
  specialization: z.string().trim().max(140).nullable().optional(),
  availabilitySummary: z.string().trim().max(300).nullable().optional(),
  staffFirebaseUid: z.string().trim().max(140).nullable().optional(),
});

app.post('/api/business/staff', requireAuth, async (req: AuthRequest, res) => {
  const parsed = businessStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid staff details.' });
    return;
  }
  try {
    const member = await createBusinessStaffMember(req.user!, parsed.data);
    res.status(201).json({ member });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.patch('/api/business/staff/:staffId', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['staffId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid staff identifier.' });
    return;
  }
  const parsed = businessStaffSchema
    .partial()
    .extend({ isActive: z.boolean().optional() })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid staff update.' });
    return;
  }
  try {
    const member = await updateBusinessStaffMember(req.user!, idCheck.data, parsed.data);
    res.json({ member });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/business/staff/:staffId/bookings', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['staffId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid staff identifier.' });
    return;
  }
  try {
    const history = await getBusinessStaffBookings(req.user!, idCheck.data);
    res.json({ bookings: history });
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Availability & Holiday Blocks
app.get('/api/business/availability', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rules = await listBusinessAvailability(req.user!);
    res.json({ availability: rules });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const businessAvailabilitySchema = z.object({
  serviceId: z.string().uuid().nullable().optional(),
  staffId: z.string().uuid().nullable().optional(),
  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
  specificDate: dateIsoSchema.nullable().optional(),
  startTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/),
  slotDurationMinutes: z.number().int().min(15).max(240).optional(),
  maxConcurrentBookings: z.number().int().min(1).max(20).optional(),
  timezone: z.string().trim().max(80).optional(),
  isAvailable: z.boolean().optional(),
  blockReason: z.string().trim().max(240).nullable().optional(),
});

app.post('/api/business/availability', requireAuth, async (req: AuthRequest, res) => {
  const parsed = businessAvailabilitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid availability rule.' });
    return;
  }
  try {
    const rule = await createBusinessAvailabilityRule(req.user!, parsed.data);
    res.status(201).json({ rule });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.delete('/api/business/availability/:ruleId', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['ruleId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid availability rule identifier.' });
    return;
  }
  try {
    const deleted = await deleteBusinessAvailabilityRule(req.user!, idCheck.data);
    if (!deleted) {
      res.status(404).json({ error: 'Availability rule not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Business Bookings, Customers & Reviews
app.get('/api/business/bookings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
    const list = await listBusinessBookings(req.user!, status);
    res.json({ bookings: list });
  } catch (error) {
    handlePortalError(res, error);
  }
});

const businessBookingActionSchema = z.object({
  action: z.enum(['confirm', 'reject', 'reschedule', 'complete', 'cancel', 'assign_staff']),
  staffId: z.string().uuid().nullable().optional(),
  rejectionReason: z.string().trim().max(500).nullable().optional(),
  cancellationReason: z.string().trim().max(500).nullable().optional(),
  rescheduleReason: z.string().trim().max(500).nullable().optional(),
  businessNotes: z.string().trim().max(1500).nullable().optional(),
  bookingDate: dateIsoSchema.optional(),
  startTime: z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/).optional(),
});

app.patch('/api/business/bookings/:bookingId', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['bookingId']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid booking identifier.' });
    return;
  }
  const parsed = businessBookingActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid booking action.' });
    return;
  }
  try {
    const booking = await businessUpdateBooking(req.user!, idCheck.data, parsed.data);
    res.json({ booking });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/business/customers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const customers = await listBusinessCustomers(req.user!, search);
    res.json({ customers });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.put('/api/business/customers/:customerFirebaseUid', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      notes: z.string().trim().max(2000).nullable().optional(),
      tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid customer CRM notes.' });
    return;
  }
  try {
    const customer = await updateBusinessCustomerNotes(
      req.user!,
      req.params['customerFirebaseUid'],
      parsed.data,
    );
    res.json({ customer });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get('/api/business/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reviewsList = await listBusinessOwnReviews(req.user!);
    res.json({ reviews: reviewsList });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post('/api/business/reviews/:reviewId/reply', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidParamSchema.safeParse(req.params['reviewId']);
  const parsed = z.object({ responseText: z.string().trim().min(2).max(1500) }).safeParse(req.body);
  if (!idCheck.success || !parsed.success) {
    res.status(400).json({ error: 'Valid reviewId and reply text are required.' });
    return;
  }
  try {
    const review = await respondToBusinessReview(
      req.user!,
      idCheck.data,
      parsed.data.responseText,
    );
    res.json({ review });
  } catch (error) {
    handlePortalError(res, error);
  }
});

// Business <-> Customer Messaging
app.get('/api/business-chat/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const perspective = req.query['role'] === 'business' ? 'business' : 'owner';
    const conversations = await listBusinessChatConversations(req.user!, perspective);
    res.json({ conversations });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.post('/api/business-chat/conversations', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      businessId: z.string().uuid().optional(),
      ownerFirebaseUid: z.string().trim().min(1).optional(),
      petId: z.string().uuid().nullable().optional(),
      bookingId: z.string().uuid().nullable().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid conversation request.' });
    return;
  }
  try {
    const conversation = await getOrCreateBusinessChatConversation(req.user!, parsed.data);
    res.status(201).json({ conversation });
  } catch (error) {
    handlePortalError(res, error);
  }
});

app.get(
  '/api/business-chat/conversations/:id/messages',
  requireAuth,
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid conversation identifier.' });
      return;
    }
    try {
      const messages = await getBusinessChatMessages(req.user!, idCheck.data);
      res.json({ messages });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.post(
  '/api/business-chat/conversations/:id/messages',
  requireAuth,
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    const parsed = z.object({ messageText: z.string().trim().min(1).max(2000) }).safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Valid conversationId and message are required.' });
      return;
    }
    try {
      const message = await sendBusinessChatMessage(
        req.user!,
        idCheck.data,
        parsed.data.messageText,
      );
      res.status(201).json({ message });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.patch(
  '/api/business-chat/conversations/:id/read',
  requireAuth,
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid conversation identifier.' });
      return;
    }
    try {
      const result = await markBusinessChatRead(req.user!, idCheck.data);
      res.json(result);
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

// Admin Marketplace Management Routes
app.get(
  '/api/admin/marketplace/businesses',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    try {
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const list = await adminListMarketplaceBusinesses(status);
      res.json({ businesses: list });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.patch(
  '/api/admin/marketplace/businesses/:id/verification',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    const parsed = z
      .object({
        status: z.enum(['verified', 'rejected', 'pending', 'requires_info']),
        reason: z.string().trim().max(500).nullable().optional(),
      })
      .safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid verification payload.' });
      return;
    }
    try {
      const business = await adminSetBusinessVerificationStatus({
        businessId: idCheck.data,
        adminFirebaseUid: req.user!.uid,
        status: parsed.data.status,
        reason: parsed.data.reason,
      });
      if (!business) {
        res.status(404).json({ error: 'Business not found.' });
        return;
      }
      await recordPlatformAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorFirebaseUid: req.user!.uid,
        actorRole: 'admin',
        action: `business_verification_${parsed.data.status}`,
        affectedEntity: 'business',
        entityId: business.id,
        summary: `Set business "${business.name}" verification status to ${parsed.data.status}${
          parsed.data.reason ? `: ${parsed.data.reason}` : ''
        }`,
        requestId: req.requestId,
      });
      res.json({ business });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.patch(
  '/api/admin/marketplace/businesses/:id/suspend',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    const parsed = z
      .object({
        suspended: z.boolean(),
        reason: z.string().trim().max(500).nullable().optional(),
      })
      .safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid suspension payload.' });
      return;
    }
    try {
      const business = await adminSuspendBusiness({
        businessId: idCheck.data,
        adminFirebaseUid: req.user!.uid,
        suspended: parsed.data.suspended,
        reason: parsed.data.reason,
      });
      if (!business) {
        res.status(404).json({ error: 'Business not found.' });
        return;
      }
      await recordPlatformAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorFirebaseUid: req.user!.uid,
        actorRole: 'admin',
        action: parsed.data.suspended ? 'business_suspended' : 'business_reactivated',
        affectedEntity: 'business',
        entityId: business.id,
        summary: `${parsed.data.suspended ? 'Suspended' : 'Reactivated'} business "${business.name}".`,
        requestId: req.requestId,
      });
      res.json({ business });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.get(
  '/api/admin/marketplace/businesses/:id/history',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid business identifier.' });
      return;
    }
    try {
      const history = await adminGetBusinessAuditHistory(idCheck.data);
      res.json({ history });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.get(
  '/api/admin/marketplace/categories',
  requireAuth,
  requireRole(['admin']),
  async (_req, res) => {
    try {
      const categories = await listMarketplaceCategories(true);
      res.json({ categories });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

const adminCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().max(100).optional(),
  description: z.string().trim().min(4).max(500),
  imageKey: z.string().trim().max(60).optional(),
  displayOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

app.post(
  '/api/admin/marketplace/categories',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    const parsed = adminCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid category payload.' });
      return;
    }
    try {
      const category = await adminManageBusinessCategory(req.user!.uid, parsed.data);
      res.status(201).json({ category });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.patch(
  '/api/admin/marketplace/categories/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['id']);
    const parsed = adminCategorySchema.safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid category payload.' });
      return;
    }
    try {
      const category = await adminManageBusinessCategory(req.user!.uid, {
        ...parsed.data,
        id: idCheck.data,
      });
      res.json({ category });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.get(
  '/api/admin/marketplace/moderation',
  requireAuth,
  requireRole(['admin']),
  async (_req, res) => {
    try {
      const data = await adminListMarketplaceModerationItems();
      res.json(data);
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.patch(
  '/api/admin/marketplace/services/:serviceId/moderate',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['serviceId']);
    const parsed = z.object({ action: z.enum(['clear_report', 'unpublish', 'archive']) }).safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid service moderation payload.' });
      return;
    }
    try {
      const service = await adminModerateService(idCheck.data, req.user!.uid, parsed.data.action);
      if (!service) {
        res.status(404).json({ error: 'Service not found.' });
        return;
      }
      await recordPlatformAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorFirebaseUid: req.user!.uid,
        actorRole: 'admin',
        action: `service_moderated_${parsed.data.action}`,
        affectedEntity: 'service',
        entityId: idCheck.data,
        summary: `Moderated marketplace service (${parsed.data.action}).`,
        requestId: req.requestId,
      });
      res.json({ service });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.patch(
  '/api/admin/marketplace/reviews/:reviewId/moderate',
  requireAuth,
  requireRole(['admin']),
  async (req: RequestWithContext, res) => {
    const idCheck = uuidParamSchema.safeParse(req.params['reviewId']);
    const parsed = z.object({ action: z.enum(['approve', 'hide']) }).safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid review moderation payload.' });
      return;
    }
    try {
      const review = await adminModerateBusinessReview(
        idCheck.data,
        req.user!.uid,
        parsed.data.action,
      );
      if (!review) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }
      await recordPlatformAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorFirebaseUid: req.user!.uid,
        actorRole: 'admin',
        action: `review_moderated_${parsed.data.action}`,
        affectedEntity: 'review',
        entityId: idCheck.data,
        summary: `Moderated marketplace review (${parsed.data.action}).`,
        requestId: req.requestId,
      });
      res.json({ review });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

app.get(
  '/api/admin/marketplace/bookings',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    try {
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const list = await adminListMarketplaceBookings(status);
      res.json({ bookings: list });
    } catch (error) {
      handlePortalError(res, error);
    }
  },
);

async function verifyStartupInfrastructure(): Promise<void> {
  const isProduction = process.env['NODE_ENV'] === 'production';

  const [dbHealth, storageHealth] = await Promise.all([
    verifyDatabaseConnection(),
    checkStorageConnectivity(),
  ]);

  if (!dbHealth.configured || !dbHealth.connected) {
    const msg = `PostgreSQL check failed: ${dbHealth.error ?? 'Unknown PostgreSQL error.'}`;
    if (isProduction && !isMockDbActive()) {
      throw new Error(msg);
    }
    console.error(`[PetOo Startup] ${msg}`);
  } else {
    if (dbHealth.mode === 'postgres') {
      try {
        await ensureDatabaseSchema();
        console.log('[PetOo Startup] PostgreSQL schema verified.');
      } catch (schemaErr) {
        const msg = `PostgreSQL schema bootstrap failed: ${schemaErr instanceof Error ? schemaErr.message : String(schemaErr)}`;
        if (isProduction) {
          throw new Error(msg);
        }
        console.error(`[PetOo Startup] ${msg}`);
      }
    }
    console.log(
      `[PetOo Startup] Database ready (mode=${dbHealth.mode}, ssl=${dbHealth.sslEnabled}).`,
    );
  }

  if (!storageHealth.configured || !storageHealth.connected) {
    const msg = `Supabase Storage check failed: ${storageHealth.error ?? 'Unknown storage error.'}`;
    if (isProduction) {
      throw new Error(msg);
    }
    console.error(`[PetOo Startup] ${msg}`);
  } else {
    if (
      storageHealth.mode === 'supabase' &&
      (!storageHealth.bucketExists ||
        storageHealth.privateBucket !== true ||
        storageHealth.maxUploadBytes !== MAX_UPLOAD_BYTES)
    ) {
      try {
        await ensureSupabaseBucket();
      } catch (bucketErr) {
        const msg = `Supabase Storage bucket setup failed: ${bucketErr instanceof Error ? bucketErr.message : String(bucketErr)}`;
        if (isProduction) {
          throw new Error(msg);
        }
        console.error(`[PetOo Startup] ${msg}`);
      }
    }
    console.log(
      `[PetOo Startup] Supabase Storage connected (bucket=${storageHealth.bucket}, maxUploadBytes=${MAX_UPLOAD_BYTES}).`,
    );
  }
}

// Sanitized fallback error handler (never leaks raw SQL or stack traces)
app.use(
  (
    err: unknown,
    req: RequestWithContext,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.', requestId: req.requestId });
      return;
    }
    console.error(`[PetOo Error requestId=${req.requestId ?? 'none'}]`, err);
    res.status(500).json({
      error: 'An unexpected server error occurred.',
      requestId: req.requestId,
    });
  },
);

async function startServer() {
  try {
    await verifyStartupInfrastructure();
  } catch (error) {
    console.error(
      `[PetOo Fatal Startup Error] ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    if (fs.existsSync(indexHtmlPath)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(indexHtmlPath);
      });
    } else {
      app.get('/', (_req, res) => {
        res.json({ status: 'ok', service: 'PetOo API', health: '/api/health' });
      });
      app.use((_req, res) => {
        res.status(404).json({ error: 'Not found. This service hosts the PetOo API backend.' });
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PetOo server listening on http://0.0.0.0:${PORT}`);
  });
}

let backendInitPromise: Promise<void> | null = null;

export async function ensureBackendReady(): Promise<void> {
  if (!backendInitPromise) {
    backendInitPromise = verifyStartupInfrastructure().catch((err) => {
      // Clear cached rejection so a subsequent invocation can retry after transient errors.
      backendInitPromise = null;
      throw err;
    });
  }
  return backendInitPromise;
}

if (
  process.env['PETOO_DISABLE_SERVER_LISTEN'] !== 'true' &&
  (process.env['NODE_ENV'] !== 'test' || process.env['PETOO_START_SERVER'] === 'true')
) {
  startServer();
}

export { app };
