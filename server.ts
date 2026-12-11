import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  adminCreateSpecies,
  adminUpdateUserRoleAndStatus,
  adminVerifyBusiness,
  adminVerifyVeterinarian,
  createContactInquiry,
  getActiveSpeciesList,
  getDashboardOverview,
  getUserWithRoleDetails,
  listAllUsersForAdmin,
  listVerificationQueuesForAdmin,
  syncAuthenticatedUser,
  updateOwnProfile,
  updatePartnerDetails,
} from './src/db/users.ts';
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
  createSignedMediaUrl,
  deletePetMediaObject,
  detectValidatedMimeType,
  getStoredBinaryObject,
  MAX_DOCUMENT_BYTES,
  MAX_PHOTO_BYTES,
  uploadPetMediaObject,
  verifySignedMediaRequest,
} from './src/lib/storage.ts';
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Public health check (no eager DB startup probes)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'PetOo API', phase: 5 });
});

// Public species directory from PostgreSQL
app.get('/api/species', async (_req, res) => {
  try {
    const list = await getActiveSpeciesList();
    res.json({ species: list });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load species';
    res.status(500).json({ error: message });
  }
});

// Public landing page contact form stored in PostgreSQL
const contactSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(180),
  roleInterest: z.enum(['pet_owner', 'veterinarian', 'business_owner', 'partner']),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(2000),
});

app.post('/api/contact', async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid inquiry input' });
    return;
  }

  try {
    const inquiry = await createContactInquiry(parsed.data);
    res.status(201).json({ inquiry, message: 'Inquiry received successfully.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to submit inquiry';
    res.status(500).json({ error: message });
  }
});

// Auth Sync: verifies Firebase ID token, enforces role allowlist (never trusts admin from frontend)
const syncSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  requestedRole: z.string().trim().optional(),
  phone: z.string().trim().max(40).optional(),
  clinicName: z.string().trim().max(150).optional(),
  licenseNumber: z.string().trim().max(80).optional(),
  specialization: z.string().trim().max(120).optional(),
  businessName: z.string().trim().max(150).optional(),
  businessType: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
});

app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
  const parsed = syncSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration payload' });
    return;
  }

  const requestedRole = parsed.data.requestedRole;
  if (requestedRole === 'admin') {
    res.status(403).json({
      error: 'Administrator privileges cannot be granted through public registration.',
    });
    return;
  }

  const allowedPublicRoles = new Set(['pet_owner', 'veterinarian', 'business_owner']);
  if (requestedRole && !allowedPublicRoles.has(requestedRole)) {
    res.status(400).json({ error: 'Selected account role is invalid.' });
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
      requestedRole: requestedRole as 'pet_owner' | 'veterinarian' | 'business_owner' | undefined,
      phone: parsed.data.phone,
      clinicName: parsed.data.clinicName,
      licenseNumber: parsed.data.licenseNumber,
      specialization: parsed.data.specialization,
      businessName: parsed.data.businessName,
      businessType: parsed.data.businessType,
      city: parsed.data.city,
    });

    res.json(profile);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to sync user profile';
    res.status(500).json({ error: message });
  }
});

// Get current authenticated user's PostgreSQL profile & role metadata
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const decoded = req.user!;
    let profile = await getUserWithRoleDetails(decoded.uid);
    if (!profile) {
      profile = await syncAuthenticatedUser({
        firebaseUid: decoded.uid,
        email: decoded.email ?? '',
        emailVerified: Boolean(decoded.email_verified),
        fullName: decoded.name as string | undefined,
        avatarUrl: decoded.picture,
      });
    } else if (profile.user.emailVerified !== Boolean(decoded.email_verified)) {
      profile = await syncAuthenticatedUser({
        firebaseUid: decoded.uid,
        email: decoded.email ?? '',
        emailVerified: Boolean(decoded.email_verified),
      });
    }
    res.json(profile);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load profile';
    res.status(500).json({ error: message });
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
app.get('/api/admin/users', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const allUsers = await listAllUsersForAdmin();
    res.json({ users: allUsers });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to list users';
    res.status(500).json({ error: message });
  }
});

const adminUserUpdateSchema = z.object({
  role: z.enum(['pet_owner', 'veterinarian', 'business_owner', 'admin']).optional(),
  accountStatus: z.enum(['active', 'pending_verification', 'suspended']).optional(),
});

app.patch(
  '/api/admin/users/:id/role',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    const parsed = adminUserUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid role or status update.' });
      return;
    }

    try {
      const targetId = String(req.params['id']);
      const updated = await adminUpdateUserRoleAndStatus(targetId, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ user: updated });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update user';
      res.status(500).json({ error: message });
    }
  },
);

app.get('/api/admin/verifications', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const data = await listVerificationQueuesForAdmin();
    res.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load verifications';
    res.status(500).json({ error: message });
  }
});

const verificationUpdateSchema = z.object({
  status: z.enum(['verified', 'rejected', 'pending']),
});

app.patch(
  '/api/admin/verifications/vet/:id',
  requireAuth,
  requireRole(['admin']),
  async (req, res) => {
    const parsed = verificationUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }

    try {
      const updated = await adminVerifyVeterinarian(String(req.params['id']), parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'Veterinarian record not found.' });
        return;
      }
      res.json({ veterinarian: updated });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update veterinarian';
      res.status(500).json({ error: message });
    }
  },
);

app.patch(
  '/api/admin/verifications/business/:id',
  requireAuth,
  requireRole(['admin']),
  async (req, res) => {
    const parsed = verificationUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }

    try {
      const updated = await adminVerifyBusiness(String(req.params['id']), parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'Business record not found.' });
        return;
      }
      res.json({ business: updated });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update business';
      res.status(500).json({ error: message });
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

app.post('/api/admin/species', requireAuth, requireRole(['admin']), async (req, res) => {
  const parsed = createSpeciesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid species data' });
    return;
  }

  try {
    const created = await adminCreateSpecies(parsed.data);
    res.status(201).json({ species: created });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to add species';
    res.status(500).json({ error: message });
  }
});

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
            ? 'Photo must be 5 MB or smaller.'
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

// Short-lived HMAC signed media endpoint (mirrors Supabase Storage createSignedUrl)
app.get('/api/storage/signed', async (req, res) => {
  const storagePath = typeof req.query['path'] === 'string' ? req.query['path'] : '';
  const exp = typeof req.query['exp'] === 'string' ? req.query['exp'] : '';
  const sig = typeof req.query['sig'] === 'string' ? req.query['sig'] : '';

  if (!storagePath || !exp || !sig || !verifySignedMediaRequest(storagePath, exp, sig)) {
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
            ? 'Photo must be 5 MB or smaller.'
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

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PetOo server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
