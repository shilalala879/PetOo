import { and, asc, desc, eq, or } from 'drizzle-orm';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { db } from './index.ts';
import {
  appointments,
  chatConversations,
  chatMessages,
  consultationNotes,
  consultations,
  medicalRecordAuditLogs,
  notifications,
  petDocuments,
  petHealthRecords,
  petPhotos,
  pets,
  petWeightHistory,
  prescriptions,
  users,
  vaccinations,
  veterinarianPatientAccess,
  veterinarianProfiles,
  veterinarianReviews,
  type AttachedClinicalDocRef,
} from './schema.ts';
import {
  appendMedicalAuditLog,
  createPortalNotification,
  ensureOwnerUserForPortal,
  ensureVetUserForPortal,
  PortalAuthorizationError,
  PortalConflictError,
  PortalNotFoundError,
  PortalValidationError,
  requireVerifiedVetProfile,
  verifyVetCanAccessPet,
} from './vetPortal.ts';
import { createSignedMediaUrl } from '../lib/storage.ts';
import { getUserByFirebaseUid } from './users.ts';

// ============================================================================
// AUTHORIZED PATIENT MANAGEMENT & CHART ACCESS
// ============================================================================

export async function listVetAuthorizedPatients(
  decodedToken: DecodedIdToken,
  filters?: { search?: string; category?: string },
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);

  const [accessRows, apptRows, allPets, allUsers, primaryPhotos, allConsultations] =
    await Promise.all([
      db
        .select()
        .from(veterinarianPatientAccess)
        .where(eq(veterinarianPatientAccess.veterinarianProfileId, vetProfile.id)),
      db
        .select()
        .from(appointments)
        .where(eq(appointments.veterinarianProfileId, vetProfile.id)),
      db.select().from(pets),
      db.select().from(users),
      db.select().from(petPhotos).where(eq(petPhotos.isPrimary, true)),
      db
        .select()
        .from(consultations)
        .where(eq(consultations.veterinarianProfileId, vetProfile.id))
        .orderBy(desc(consultations.consultationDate)),
    ]);

  const accessByPet = new Map(accessRows.map((a) => [a.petId, a]));
  const authorizedPetIds = new Set<string>();

  for (const a of accessRows) {
    if (a.isActive) {
      authorizedPetIds.add(a.petId);
    }
  }

  for (const ap of apptRows) {
    const explicit = accessByPet.get(ap.petId);
    if (explicit && !explicit.isActive) {
      continue; // Explicitly revoked by owner
    }
    if (ap.status === 'confirmed' || ap.status === 'rescheduled' || ap.status === 'completed') {
      authorizedPetIds.add(ap.petId);
    }
  }

  const petMap = new Map(allPets.map((p) => [p.id, p]));
  const userByUid = new Map(allUsers.map((u) => [u.firebaseUid, u]));
  const photoMap = new Map<string, string>();
  await Promise.all(
    primaryPhotos.map(async (ph) => {
      if (authorizedPetIds.has(ph.petId) && !photoMap.has(ph.petId)) {
        photoMap.set(ph.petId, await createSignedMediaUrl(ph.storagePath));
      }
    }),
  );

  const lastConsultationByPet = new Map<string, string>();
  for (const c of allConsultations) {
    if (!lastConsultationByPet.has(c.petId)) {
      lastConsultationByPet.set(c.petId, c.consultationDate);
    }
  }

  const searchLower = filters?.search?.trim().toLowerCase() ?? '';
  const categoryFilter = filters?.category?.trim() ?? '';

  const patients = [];
  for (const petId of authorizedPetIds) {
    const pet = petMap.get(petId);
    if (!pet) continue;

    const owner = userByUid.get(pet.ownerFirebaseUid);
    if (categoryFilter && categoryFilter !== 'All' && pet.category !== categoryFilter) {
      continue;
    }
    if (searchLower) {
      const hay = `${pet.name} ${pet.species} ${pet.breed ?? ''} ${pet.category} ${
        owner?.fullName ?? ''
      } ${owner?.email ?? ''}`.toLowerCase();
      if (!hay.includes(searchLower)) continue;
    }

    const access = accessByPet.get(pet.id);
    patients.push({
      petId: pet.id,
      name: pet.name,
      category: pet.category,
      species: pet.species,
      breed: pet.breed,
      gender: pet.gender,
      approximateAge: pet.approximateAge,
      dateOfBirth: pet.dateOfBirth,
      weight: pet.weight,
      allergies: pet.allergies,
      dietaryRestrictions: pet.dietaryRestrictions,
      petStatus: pet.petStatus,
      photoUrl: photoMap.get(pet.id) ?? pet.photoUrl ?? null,
      ownerName: owner?.fullName ?? 'Pet Owner',
      ownerEmail: owner?.email ?? '',
      ownerPhone: owner?.phone ?? null,
      ownerFirebaseUid: pet.ownerFirebaseUid,
      accessScope: access?.accessScope ?? 'appointment_limited',
      grantedAt: access?.grantedAt ? access.grantedAt.toISOString() : pet.createdAt.toISOString(),
      lastConsultationDate: lastConsultationByPet.get(pet.id) ?? null,
    });
  }

  patients.sort((a, b) => a.name.localeCompare(b.name));
  return patients;
}

export async function getVetAuthorizedPatientChart(
  decodedToken: DecodedIdToken,
  petId: string,
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const { pet, ownerUser, accessScope } = await verifyVetCanAccessPet(vetProfile.id, petId);

  const [
    photosRows,
    docRows,
    healthRows,
    vaccRows,
    consultationRows,
    prescriptionRows,
    weightRows,
    apptRows,
    allVetProfiles,
  ] = await Promise.all([
    db.select().from(petPhotos).where(eq(petPhotos.petId, pet.id)),
    db.select().from(petDocuments).where(eq(petDocuments.petId, pet.id)),
    db
      .select()
      .from(petHealthRecords)
      .where(eq(petHealthRecords.petId, pet.id))
      .orderBy(desc(petHealthRecords.recordedAt)),
    db
      .select()
      .from(vaccinations)
      .where(eq(vaccinations.petId, pet.id))
      .orderBy(desc(vaccinations.administeredDate)),
    db
      .select()
      .from(consultations)
      .where(eq(consultations.petId, pet.id))
      .orderBy(desc(consultations.consultationDate)),
    db
      .select()
      .from(prescriptions)
      .where(eq(prescriptions.petId, pet.id))
      .orderBy(desc(prescriptions.prescribedAt)),
    db
      .select()
      .from(petWeightHistory)
      .where(eq(petWeightHistory.petId, pet.id))
      .orderBy(desc(petWeightHistory.recordedAt)),
    db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.petId, pet.id),
          eq(appointments.veterinarianProfileId, vetProfile.id),
        ),
      )
      .orderBy(desc(appointments.scheduledAt)),
    db.select().from(veterinarianProfiles),
  ]);

  const vetMap = new Map(allVetProfiles.map((v) => [v.id, v]));

  const primaryPhoto = photosRows.find((p) => p.isPrimary) ?? photosRows[0];
  const primaryPhotoUrl = primaryPhoto
    ? await createSignedMediaUrl(primaryPhoto.storagePath)
    : pet.photoUrl ?? null;

  const documents = await Promise.all(
    docRows.map(async (d) => ({
      id: d.id,
      documentName: d.documentName,
      documentType: d.documentType,
      mimeType: d.mimeType,
      byteSize: d.byteSize,
      signedUrl: await createSignedMediaUrl(d.storagePath),
      createdAt: d.createdAt.toISOString(),
    })),
  );

  const isFullHistory = accessScope === 'full_history';

  const scopedHealthRows = isFullHistory
    ? healthRows
    : healthRows.filter(
        (h) => !h.veterinarianId || (vetProfile.veterinarianId && h.veterinarianId === vetProfile.veterinarianId),
      );
  const scopedVaccRows = isFullHistory
    ? vaccRows
    : vaccRows.filter(
        (v) =>
          v.veterinarianProfileId === vetProfile.id ||
          (vetProfile.veterinarianId && v.administeredByVetId === vetProfile.veterinarianId),
      );
  const scopedConsultationRows = isFullHistory
    ? consultationRows
    : consultationRows.filter((c) => c.veterinarianProfileId === vetProfile.id);
  const scopedPrescriptionRows = isFullHistory
    ? prescriptionRows
    : prescriptionRows.filter((rx) => rx.veterinarianProfileId === vetProfile.id);

  const noteRows = await db
    .select()
    .from(consultationNotes)
    .where(eq(consultationNotes.petId, pet.id))
    .orderBy(asc(consultationNotes.createdAt));

  const notesByConsultation = new Map<string, typeof noteRows>();
  for (const n of noteRows) {
    const list = notesByConsultation.get(n.consultationId) ?? [];
    list.push(n);
    notesByConsultation.set(n.consultationId, list);
  }

  const serializedConsultations = await Promise.all(
    scopedConsultationRows.map(async (c) => {
      const cVet = vetMap.get(c.veterinarianProfileId);
      const attached = await Promise.all(
        (c.attachedDocuments ?? []).map(async (docRef) => ({
          ...docRef,
          signedUrl: await createSignedMediaUrl(docRef.storagePath),
        })),
      );
      return {
        id: c.id,
        appointmentId: c.appointmentId,
        petId: c.petId,
        veterinarianProfileId: c.veterinarianProfileId,
        vetName: cVet?.fullName ?? 'Veterinarian',
        clinicName: cVet?.clinicName ?? null,
        consultationDate: c.consultationDate,
        symptomsReported: c.symptomsReported,
        clinicalObservations: c.clinicalObservations,
        examinationNotes: c.examinationNotes,
        diagnosis: c.diagnosis,
        treatmentPlan: c.treatmentPlan,
        followUpRecommendations: c.followUpRecommendations,
        followUpDate: c.followUpDate,
        attachedDocuments: attached,
        sharedWithOwner: c.sharedWithOwner,
        notes: (notesByConsultation.get(c.id) ?? []).map((n) => ({
          id: n.id,
          noteType: n.noteType,
          noteText: n.noteText,
          authorFirebaseUid: n.authorFirebaseUid,
          createdAt: n.createdAt.toISOString(),
        })),
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      };
    }),
  );

  const serializedPrescriptions = await Promise.all(
    scopedPrescriptionRows.map(async (rx) => {
      const rVet = vetMap.get(rx.veterinarianProfileId);
      return {
        id: rx.id,
        consultationId: rx.consultationId,
        appointmentId: rx.appointmentId,
        petId: rx.petId,
        veterinarianProfileId: rx.veterinarianProfileId,
        vetName: rVet?.fullName ?? 'Veterinarian',
        clinicName: rVet?.clinicName ?? null,
        medicationName: rx.medicationName,
        dosage: rx.dosage,
        frequency: rx.frequency,
        duration: rx.duration,
        specialInstructions: rx.specialInstructions,
        documentName: rx.documentName,
        documentMimeType: rx.documentMimeType,
        documentSignedUrl: rx.documentStoragePath
          ? await createSignedMediaUrl(rx.documentStoragePath)
          : null,
        sharedWithOwner: rx.sharedWithOwner,
        prescribedAt: rx.prescribedAt.toISOString(),
        createdAt: rx.createdAt.toISOString(),
      };
    }),
  );

  return {
    accessScope,
    pet: {
      id: pet.id,
      name: pet.name,
      category: pet.category,
      species: pet.species,
      breed: pet.breed,
      gender: pet.gender,
      dateOfBirth: pet.dateOfBirth,
      approximateAge: pet.approximateAge,
      color: pet.color,
      weight: pet.weight,
      microchipId: pet.microchipId,
      foodPreferences: pet.foodPreferences,
      dietaryRestrictions: pet.dietaryRestrictions,
      allergies: pet.allergies,
      specialCareRequirements: pet.specialCareRequirements,
      activityLevel: pet.activityLevel,
      description: pet.description,
      sterilizationStatus: pet.sterilizationStatus,
      emergencyContact: pet.emergencyContact,
      petStatus: pet.petStatus,
      primaryPhotoUrl,
    },
    ownerContact: ownerUser
      ? {
          fullName: ownerUser.fullName,
          email: ownerUser.email,
          phone: ownerUser.phone,
          firebaseUid: ownerUser.firebaseUid,
        }
      : null,
    documents: isFullHistory ? documents : [],
    weightHistory: weightRows.map((w) => ({
      id: w.id,
      weightLabel: w.weightLabel,
      weightKg: w.weightKg,
      notes: w.notes,
      recordedByRole: w.recordedByRole as 'pet_owner' | 'veterinarian',
      recordedAt: w.recordedAt.toISOString(),
    })),
    healthRecords: scopedHealthRows.map((h) => ({
      id: h.id,
      recordType: h.recordType,
      title: h.title,
      diagnosis: h.diagnosis,
      treatmentNotes: h.treatmentNotes,
      source: h.veterinarianId ? ('veterinarian' as const) : ('pet_owner' as const),
      recordedAt: h.recordedAt.toISOString(),
    })),
    vaccinations: scopedVaccRows.map((v) => ({
      id: v.id,
      consultationId: v.consultationId ?? null,
      vaccineName: v.vaccineName,
      batchNumber: v.batchNumber,
      administeredDate: v.administeredDate,
      nextDueDate: v.nextDueDate,
      notes: v.notes,
      vetName: v.veterinarianProfileId
        ? vetMap.get(v.veterinarianProfileId)?.fullName ?? 'Verified Veterinarian'
        : null,
      source:
        v.veterinarianProfileId || v.administeredByVetId
          ? ('veterinarian' as const)
          : ('pet_owner' as const),
      createdAt: v.createdAt.toISOString(),
    })),
    consultations: serializedConsultations,
    prescriptions: serializedPrescriptions,
    previousVisits: apptRows.map((a) => ({
      id: a.id,
      appointmentDate: a.appointmentDate ?? a.scheduledAt.toISOString().slice(0, 10),
      startTime: a.startTime ? a.startTime.slice(0, 5) : '09:00',
      reason: a.reason,
      status: a.status,
      vetNotes: a.vetNotes,
    })),
  };
}

// ============================================================================
// CONSULTATIONS, APPEND-ONLY CLINICAL NOTES, VACCINATIONS & WEIGHT
// ============================================================================

export async function createConsultation(
  decodedToken: DecodedIdToken,
  input: {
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
    attachedDocuments?: AttachedClinicalDocRef[];
    sharedWithOwner?: boolean;
  },
) {
  const { user, vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const { pet, ownerUser } = await verifyVetCanAccessPet(vetProfile.id, input.petId);

  if (input.appointmentId) {
    const apptRows = await db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.id, input.appointmentId),
          eq(appointments.veterinarianProfileId, vetProfile.id),
          eq(appointments.petId, pet.id),
        ),
      )
      .limit(1);
    if (!apptRows[0]) {
      throw new PortalNotFoundError('Linked appointment was not found for this patient.');
    }
  }

  const shared = input.sharedWithOwner ?? true;

  const inserted = await db
    .insert(consultations)
    .values({
      appointmentId: input.appointmentId ?? null,
      petId: pet.id,
      ownerFirebaseUid: pet.ownerFirebaseUid,
      veterinarianProfileId: vetProfile.id,
      vetFirebaseUid: vetProfile.firebaseUid,
      consultationDate: input.consultationDate,
      symptomsReported: input.symptomsReported?.trim() || null,
      clinicalObservations: input.clinicalObservations.trim(),
      examinationNotes: input.examinationNotes?.trim() || null,
      diagnosis: input.diagnosis.trim(),
      treatmentPlan: input.treatmentPlan.trim(),
      followUpRecommendations: input.followUpRecommendations?.trim() || null,
      followUpDate: input.followUpDate || null,
      attachedDocuments: input.attachedDocuments ?? [],
      sharedWithOwner: shared,
    })
    .returning();

  const consultation = inserted[0];

  // Mirror verified clinical consultation into pet_health_records for Phase 5 AI Assistant & longitudinal timeline
  await db.insert(petHealthRecords).values({
    petId: pet.id,
    recordedByUserId: user.id,
    veterinarianId: vetProfile.veterinarianId ?? null,
    recordType: 'Veterinary Consultation',
    title: `Consultation (${input.consultationDate}) — Dr. ${vetProfile.fullName}`,
    diagnosis: input.diagnosis.trim(),
    treatmentNotes: `${input.clinicalObservations.trim()} | Treatment Plan: ${input.treatmentPlan.trim()}`,
    recordedAt: new Date(`${input.consultationDate}T12:00:00Z`),
  });

  if (input.appointmentId) {
    await db
      .update(appointments)
      .set({
        status: 'completed',
        ...(input.followUpDate ? { followUpRecommendedDate: input.followUpDate } : {}),
        updatedAt: new Date(),
      })
      .where(eq(appointments.id, input.appointmentId));
  }

  await appendMedicalAuditLog({
    actorFirebaseUid: vetProfile.firebaseUid,
    actorRole: 'veterinarian',
    entityType: 'consultation',
    entityId: consultation.id,
    petId: pet.id,
    action: 'created',
    summary: `Dr. ${vetProfile.fullName} recorded consultation on ${input.consultationDate}: ${input.diagnosis.trim().slice(0, 120)}`,
  });

  if (shared && ownerUser) {
    await createPortalNotification({
      userId: ownerUser.id,
      title: `New Clinical Consultation for ${pet.name}`,
      message: `Dr. ${vetProfile.fullName} logged consultation findings and treatment notes for ${pet.name}.`,
      category: 'consultation_added',
      actionUrl: '/dashboard/owner/records',
    });
  }

  return consultation;
}

export async function addConsultationNote(
  decodedToken: DecodedIdToken,
  consultationId: string,
  input: {
    noteText: string;
    noteType?: 'clinical_addendum' | 'follow_up_note';
  },
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const rows = await db
    .select()
    .from(consultations)
    .where(eq(consultations.id, consultationId))
    .limit(1);

  const consultation = rows[0];
  if (!consultation) {
    throw new PortalNotFoundError('Consultation record not found.');
  }

  await verifyVetCanAccessPet(vetProfile.id, consultation.petId);

  const inserted = await db
    .insert(consultationNotes)
    .values({
      consultationId: consultation.id,
      petId: consultation.petId,
      veterinarianProfileId: vetProfile.id,
      authorFirebaseUid: vetProfile.firebaseUid,
      noteType: input.noteType ?? 'clinical_addendum',
      noteText: input.noteText.trim(),
    })
    .returning();

  await appendMedicalAuditLog({
    actorFirebaseUid: vetProfile.firebaseUid,
    actorRole: 'veterinarian',
    entityType: 'consultation_note',
    entityId: inserted[0].id,
    petId: consultation.petId,
    action: 'appended',
    summary: `Appended clinical addendum to consultation ${consultation.id}`,
  });

  return inserted[0];
}

export async function listVetConsultations(decodedToken: DecodedIdToken) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const [rows, allPets, allNotes] = await Promise.all([
    db
      .select()
      .from(consultations)
      .where(eq(consultations.veterinarianProfileId, vetProfile.id))
      .orderBy(desc(consultations.consultationDate)),
    db.select().from(pets),
    db
      .select()
      .from(consultationNotes)
      .where(eq(consultationNotes.veterinarianProfileId, vetProfile.id))
      .orderBy(asc(consultationNotes.createdAt)),
  ]);

  const petMap = new Map(allPets.map((p) => [p.id, p]));
  const notesMap = new Map<string, typeof allNotes>();
  for (const n of allNotes) {
    const arr = notesMap.get(n.consultationId) ?? [];
    arr.push(n);
    notesMap.set(n.consultationId, arr);
  }

  return Promise.all(
    rows.map(async (c) => {
      const pet = petMap.get(c.petId);
      const attached = await Promise.all(
        (c.attachedDocuments ?? []).map(async (d) => ({
          ...d,
          signedUrl: await createSignedMediaUrl(d.storagePath),
        })),
      );
      return {
        id: c.id,
        appointmentId: c.appointmentId,
        petId: c.petId,
        petName: pet?.name ?? 'Patient',
        petCategory: pet?.category ?? '',
        petSpecies: pet?.species ?? '',
        consultationDate: c.consultationDate,
        symptomsReported: c.symptomsReported,
        clinicalObservations: c.clinicalObservations,
        examinationNotes: c.examinationNotes,
        diagnosis: c.diagnosis,
        treatmentPlan: c.treatmentPlan,
        followUpRecommendations: c.followUpRecommendations,
        followUpDate: c.followUpDate,
        attachedDocuments: attached,
        sharedWithOwner: c.sharedWithOwner,
        notes: (notesMap.get(c.id) ?? []).map((n) => ({
          id: n.id,
          noteType: n.noteType,
          noteText: n.noteText,
          createdAt: n.createdAt.toISOString(),
        })),
        createdAt: c.createdAt.toISOString(),
      };
    }),
  );
}

export async function recordVetVaccination(
  decodedToken: DecodedIdToken,
  input: {
    petId: string;
    consultationId?: string | null;
    vaccineName: string;
    batchNumber?: string | null;
    administeredDate: string;
    nextDueDate?: string | null;
    notes?: string | null;
  },
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const { pet, ownerUser } = await verifyVetCanAccessPet(vetProfile.id, input.petId);

  if (input.consultationId) {
    const consRows = await db
      .select()
      .from(consultations)
      .where(
        and(
          eq(consultations.id, input.consultationId),
          eq(consultations.petId, pet.id),
          eq(consultations.veterinarianProfileId, vetProfile.id),
        ),
      )
      .limit(1);
    if (!consRows[0]) {
      throw new PortalNotFoundError('Linked consultation was not found for this patient.');
    }
  }

  const inserted = await db
    .insert(vaccinations)
    .values({
      petId: pet.id,
      administeredByVetId: vetProfile.veterinarianId ?? null,
      veterinarianProfileId: vetProfile.id,
      consultationId: input.consultationId ?? null,
      vaccineName: input.vaccineName.trim(),
      batchNumber: input.batchNumber?.trim() || null,
      administeredDate: input.administeredDate,
      nextDueDate: input.nextDueDate || null,
      notes: input.notes?.trim() || null,
    })
    .returning();

  await appendMedicalAuditLog({
    actorFirebaseUid: vetProfile.firebaseUid,
    actorRole: 'veterinarian',
    entityType: 'vaccination',
    entityId: inserted[0].id,
    petId: pet.id,
    action: 'created',
    summary: `Dr. ${vetProfile.fullName} administered vaccination: ${input.vaccineName.trim()}`,
  });

  if (ownerUser) {
    await createPortalNotification({
      userId: ownerUser.id,
      title: `Vaccination Recorded for ${pet.name}`,
      message: `Dr. ${vetProfile.fullName} logged ${input.vaccineName.trim()} on ${input.administeredDate}.`,
      category: 'vaccination_added',
      actionUrl: '/dashboard/owner/records',
    });
  }

  return inserted[0];
}

export async function addWeightHistoryEntry(
  decodedToken: DecodedIdToken,
  role: 'pet_owner' | 'veterinarian',
  input: {
    petId: string;
    weightLabel: string;
    weightKg?: string | null;
    notes?: string | null;
  },
) {
  let pet: typeof pets.$inferSelect;
  if (role === 'veterinarian') {
    const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
    const verified = await verifyVetCanAccessPet(vetProfile.id, input.petId);
    pet = verified.pet;
  } else {
    const owner = await ensureOwnerUserForPortal(decodedToken);
    const rows = await db
      .select()
      .from(pets)
      .where(and(eq(pets.id, input.petId), eq(pets.ownerFirebaseUid, owner.firebaseUid)))
      .limit(1);
    if (!rows[0]) {
      throw new PortalNotFoundError('Pet not found in your account.');
    }
    pet = rows[0];
  }

  const inserted = await db
    .insert(petWeightHistory)
    .values({
      petId: pet.id,
      ownerFirebaseUid: pet.ownerFirebaseUid,
      recordedByFirebaseUid: decodedToken.uid,
      recordedByRole: role,
      weightLabel: input.weightLabel.trim(),
      weightKg: input.weightKg?.trim() || null,
      notes: input.notes?.trim() || null,
    })
    .returning();

  await appendMedicalAuditLog({
    actorFirebaseUid: decodedToken.uid,
    actorRole: role,
    entityType: 'pet_weight_history',
    entityId: inserted[0].id,
    petId: pet.id,
    action: 'created',
    summary: `Recorded weight: ${input.weightLabel.trim()}`,
  });

  return inserted[0];
}

export async function addOwnerHealthObservation(
  decodedToken: DecodedIdToken,
  input: {
    petId: string;
    recordType: string;
    title: string;
    diagnosis?: string | null;
    treatmentNotes?: string | null;
  },
) {
  const owner = await ensureOwnerUserForPortal(decodedToken);
  const petRows = await db
    .select()
    .from(pets)
    .where(and(eq(pets.id, input.petId), eq(pets.ownerFirebaseUid, owner.firebaseUid)))
    .limit(1);

  if (!petRows[0]) {
    throw new PortalNotFoundError('Pet not found in your account.');
  }

  const inserted = await db
    .insert(petHealthRecords)
    .values({
      petId: petRows[0].id,
      recordedByUserId: owner.id,
      veterinarianId: null,
      recordType: input.recordType.trim(),
      title: input.title.trim(),
      diagnosis: input.diagnosis?.trim() || null,
      treatmentNotes: input.treatmentNotes?.trim() || null,
    })
    .returning();

  return inserted[0];
}

// ============================================================================
// PRESCRIPTIONS
// ============================================================================

export async function createPrescription(
  decodedToken: DecodedIdToken,
  input: {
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
  },
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const { pet, ownerUser } = await verifyVetCanAccessPet(vetProfile.id, input.petId);

  if (input.consultationId) {
    const consRows = await db
      .select()
      .from(consultations)
      .where(
        and(
          eq(consultations.id, input.consultationId),
          eq(consultations.petId, pet.id),
          eq(consultations.veterinarianProfileId, vetProfile.id),
        ),
      )
      .limit(1);
    if (!consRows[0]) {
      throw new PortalNotFoundError('Linked consultation was not found for this patient.');
    }
  }

  if (input.appointmentId) {
    const apptRows = await db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.id, input.appointmentId),
          eq(appointments.petId, pet.id),
          eq(appointments.veterinarianProfileId, vetProfile.id),
        ),
      )
      .limit(1);
    if (!apptRows[0]) {
      throw new PortalNotFoundError('Linked appointment was not found for this patient.');
    }
  }

  const shared = input.sharedWithOwner ?? true;

  const inserted = await db
    .insert(prescriptions)
    .values({
      consultationId: input.consultationId ?? null,
      appointmentId: input.appointmentId ?? null,
      petId: pet.id,
      ownerFirebaseUid: pet.ownerFirebaseUid,
      veterinarianProfileId: vetProfile.id,
      vetFirebaseUid: vetProfile.firebaseUid,
      medicationName: input.medicationName.trim(),
      dosage: input.dosage.trim(),
      frequency: input.frequency.trim(),
      duration: input.duration.trim(),
      specialInstructions: input.specialInstructions?.trim() || null,
      documentStoragePath: input.documentStoragePath || null,
      documentName: input.documentName || null,
      documentMimeType: input.documentMimeType || null,
      sharedWithOwner: shared,
    })
    .returning();

  const rx = inserted[0];

  await appendMedicalAuditLog({
    actorFirebaseUid: vetProfile.firebaseUid,
    actorRole: 'veterinarian',
    entityType: 'prescription',
    entityId: rx.id,
    petId: pet.id,
    action: 'created',
    summary: `Dr. ${vetProfile.fullName} prescribed ${input.medicationName.trim()} (${input.dosage.trim()}, ${input.frequency.trim()}, ${input.duration.trim()})`,
  });

  if (shared && ownerUser) {
    await createPortalNotification({
      userId: ownerUser.id,
      title: `New Prescription for ${pet.name}`,
      message: `Dr. ${vetProfile.fullName} prescribed ${input.medicationName.trim()} (${input.dosage.trim()}).`,
      category: 'prescription_shared',
      actionUrl: '/dashboard/owner/records',
    });
  }

  return {
    ...rx,
    vetName: vetProfile.fullName,
    clinicName: vetProfile.clinicName,
    documentSignedUrl: rx.documentStoragePath
      ? await createSignedMediaUrl(rx.documentStoragePath)
      : null,
    prescribedAt: rx.prescribedAt.toISOString(),
    createdAt: rx.createdAt.toISOString(),
  };
}

export async function listVetPrescriptions(decodedToken: DecodedIdToken) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const [rows, allPets] = await Promise.all([
    db
      .select()
      .from(prescriptions)
      .where(eq(prescriptions.veterinarianProfileId, vetProfile.id))
      .orderBy(desc(prescriptions.prescribedAt)),
    db.select().from(pets),
  ]);

  const petMap = new Map(allPets.map((p) => [p.id, p]));
  return Promise.all(
    rows.map(async (rx) => {
      const pet = petMap.get(rx.petId);
      return {
        id: rx.id,
        consultationId: rx.consultationId,
        appointmentId: rx.appointmentId,
        petId: rx.petId,
        petName: pet?.name ?? 'Patient',
        petSpecies: pet?.species ?? '',
        petCategory: pet?.category ?? '',
        vetName: vetProfile.fullName,
        clinicName: vetProfile.clinicName,
        medicationName: rx.medicationName,
        dosage: rx.dosage,
        frequency: rx.frequency,
        duration: rx.duration,
        specialInstructions: rx.specialInstructions,
        documentName: rx.documentName,
        documentMimeType: rx.documentMimeType,
        documentSignedUrl: rx.documentStoragePath
          ? await createSignedMediaUrl(rx.documentStoragePath)
          : null,
        sharedWithOwner: rx.sharedWithOwner,
        prescribedAt: rx.prescribedAt.toISOString(),
      };
    }),
  );
}

// ============================================================================
// OWNER HEALTH OVERVIEW (PROVENANCE-TAGGED OWNER VS VET RECORDS)
// ============================================================================

export async function listOwnerPetHealthOverview(
  decodedToken: DecodedIdToken,
  petIdFilter?: string,
) {
  const owner = await ensureOwnerUserForPortal(decodedToken);
  const ownerPets = await db
    .select()
    .from(pets)
    .where(eq(pets.ownerFirebaseUid, owner.firebaseUid));

  const targetPetIds = new Set(
    petIdFilter && petIdFilter !== 'all'
      ? ownerPets.filter((p) => p.id === petIdFilter).map((p) => p.id)
      : ownerPets.map((p) => p.id),
  );

  const [
    consultationRows,
    prescriptionRows,
    allVets,
    allNotes,
    allHealthRows,
    allVaccRows,
    allWeightRows,
  ] = await Promise.all([
    db
      .select()
      .from(consultations)
      .where(
        and(
          eq(consultations.ownerFirebaseUid, owner.firebaseUid),
          eq(consultations.sharedWithOwner, true),
        ),
      )
      .orderBy(desc(consultations.consultationDate)),
    db
      .select()
      .from(prescriptions)
      .where(
        and(
          eq(prescriptions.ownerFirebaseUid, owner.firebaseUid),
          eq(prescriptions.sharedWithOwner, true),
        ),
      )
      .orderBy(desc(prescriptions.prescribedAt)),
    db.select().from(veterinarianProfiles),
    db.select().from(consultationNotes).orderBy(asc(consultationNotes.createdAt)),
    db.select().from(petHealthRecords).orderBy(desc(petHealthRecords.recordedAt)),
    db.select().from(vaccinations).orderBy(desc(vaccinations.administeredDate)),
    db
      .select()
      .from(petWeightHistory)
      .where(eq(petWeightHistory.ownerFirebaseUid, owner.firebaseUid))
      .orderBy(desc(petWeightHistory.recordedAt)),
  ]);

  const petMap = new Map(ownerPets.map((p) => [p.id, p]));
  const vetMap = new Map(allVets.map((v) => [v.id, v]));
  const notesMap = new Map<string, typeof allNotes>();
  for (const n of allNotes) {
    const arr = notesMap.get(n.consultationId) ?? [];
    arr.push(n);
    notesMap.set(n.consultationId, arr);
  }

  const serializedConsultations = await Promise.all(
    consultationRows
      .filter((c) => targetPetIds.has(c.petId))
      .map(async (c) => {
        const pet = petMap.get(c.petId);
        const vet = vetMap.get(c.veterinarianProfileId);
        const attached = await Promise.all(
          (c.attachedDocuments ?? []).map(async (d) => ({
            ...d,
            signedUrl: await createSignedMediaUrl(d.storagePath),
          })),
        );
        return {
          id: c.id,
          petId: c.petId,
          petName: pet?.name ?? 'Pet',
          petSpecies: pet?.species ?? '',
          vetName: vet?.fullName ?? 'Verified Veterinarian',
          clinicName: vet?.clinicName ?? null,
          consultationDate: c.consultationDate,
          symptomsReported: c.symptomsReported,
          clinicalObservations: c.clinicalObservations,
          examinationNotes: c.examinationNotes,
          diagnosis: c.diagnosis,
          treatmentPlan: c.treatmentPlan,
          followUpRecommendations: c.followUpRecommendations,
          followUpDate: c.followUpDate,
          attachedDocuments: attached,
          notes: (notesMap.get(c.id) ?? []).map((n) => ({
            id: n.id,
            noteType: n.noteType,
            noteText: n.noteText,
            createdAt: n.createdAt.toISOString(),
          })),
          source: 'veterinarian' as const,
          createdAt: c.createdAt.toISOString(),
        };
      }),
  );

  const serializedPrescriptions = await Promise.all(
    prescriptionRows
      .filter((rx) => targetPetIds.has(rx.petId))
      .map(async (rx) => {
        const pet = petMap.get(rx.petId);
        const vet = vetMap.get(rx.veterinarianProfileId);
        return {
          id: rx.id,
          petId: rx.petId,
          petName: pet?.name ?? 'Pet',
          petSpecies: pet?.species ?? '',
          vetName: vet?.fullName ?? 'Verified Veterinarian',
          clinicName: vet?.clinicName ?? null,
          medicationName: rx.medicationName,
          dosage: rx.dosage,
          frequency: rx.frequency,
          duration: rx.duration,
          specialInstructions: rx.specialInstructions,
          documentName: rx.documentName,
          documentMimeType: rx.documentMimeType,
          documentSignedUrl: rx.documentStoragePath
            ? await createSignedMediaUrl(rx.documentStoragePath)
            : null,
          source: 'veterinarian' as const,
          prescribedAt: rx.prescribedAt.toISOString(),
        };
      }),
  );

  const ownerObservations = allHealthRows
    .filter((h) => targetPetIds.has(h.petId) && !h.veterinarianId)
    .map((h) => ({
      id: h.id,
      petId: h.petId,
      petName: petMap.get(h.petId)?.name ?? 'Pet',
      recordType: h.recordType,
      title: h.title,
      diagnosis: h.diagnosis,
      treatmentNotes: h.treatmentNotes,
      source: 'pet_owner' as const,
      recordedAt: h.recordedAt.toISOString(),
    }));

  const serializedVaccinations = allVaccRows
    .filter((v) => targetPetIds.has(v.petId))
    .map((v) => ({
      id: v.id,
      petId: v.petId,
      petName: petMap.get(v.petId)?.name ?? 'Pet',
      consultationId: v.consultationId ?? null,
      vaccineName: v.vaccineName,
      batchNumber: v.batchNumber,
      administeredDate: v.administeredDate,
      nextDueDate: v.nextDueDate,
      notes: v.notes,
      vetName: v.veterinarianProfileId ? vetMap.get(v.veterinarianProfileId)?.fullName ?? 'Verified Veterinarian' : null,
      source:
        v.veterinarianProfileId || v.administeredByVetId
          ? ('veterinarian' as const)
          : ('pet_owner' as const),
    }));

  const serializedWeight = allWeightRows
    .filter((w) => targetPetIds.has(w.petId))
    .map((w) => ({
      id: w.id,
      petId: w.petId,
      petName: petMap.get(w.petId)?.name ?? 'Pet',
      weightLabel: w.weightLabel,
      weightKg: w.weightKg,
      notes: w.notes,
      recordedByRole: w.recordedByRole as 'pet_owner' | 'veterinarian',
      recordedAt: w.recordedAt.toISOString(),
    }));

  return {
    consultations: serializedConsultations,
    prescriptions: serializedPrescriptions,
    ownerObservations,
    vaccinations: serializedVaccinations,
    weightHistory: serializedWeight,
  };
}

// ============================================================================
// REVIEWS & RATINGS
// ============================================================================

export async function submitAppointmentReview(
  decodedToken: DecodedIdToken,
  input: {
    appointmentId: string;
    rating: number;
    reviewText?: string | null;
  },
) {
  const owner = await ensureOwnerUserForPortal(decodedToken);

  const apptRows = await db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.id, input.appointmentId),
        eq(appointments.ownerFirebaseUid, owner.firebaseUid),
      ),
    )
    .limit(1);

  const appt = apptRows[0];
  if (!appt) {
    throw new PortalNotFoundError('Appointment not found in your account.');
  }
  if (appt.status !== 'completed') {
    throw new PortalValidationError(
      'Reviews can only be submitted after an appointment has been completed.',
    );
  }
  if (!appt.veterinarianProfileId) {
    throw new PortalValidationError('Appointment is not linked to a verified veterinarian.');
  }

  const existingRows = await db
    .select()
    .from(veterinarianReviews)
    .where(eq(veterinarianReviews.appointmentId, appt.id))
    .limit(1);

  if (existingRows[0]) {
    throw new PortalConflictError(
      'You have already submitted a review for this completed appointment.',
    );
  }

  const inserted = await db
    .insert(veterinarianReviews)
    .values({
      appointmentId: appt.id,
      veterinarianProfileId: appt.veterinarianProfileId,
      ownerFirebaseUid: owner.firebaseUid,
      petId: appt.petId,
      rating: Math.max(1, Math.min(5, Math.round(input.rating))),
      reviewText: input.reviewText?.trim() || null,
    })
    .returning();

  const vetRows = await db
    .select()
    .from(veterinarianProfiles)
    .where(eq(veterinarianProfiles.id, appt.veterinarianProfileId))
    .limit(1);
  if (vetRows[0]) {
    await createPortalNotification({
      userId: vetRows[0].userId,
      title: `New ${inserted[0].rating}-Star Review Received`,
      message: `${owner.fullName} left feedback following their recent appointment.`,
      category: 'review_received',
      actionUrl: '/dashboard/vet',
    });
  }

  return inserted[0];
}

export async function listVetOwnReviews(decodedToken: DecodedIdToken) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const [reviewRows, allUsers, allPets] = await Promise.all([
    db
      .select()
      .from(veterinarianReviews)
      .where(eq(veterinarianReviews.veterinarianProfileId, vetProfile.id))
      .orderBy(desc(veterinarianReviews.createdAt)),
    db.select().from(users),
    db.select().from(pets),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.firebaseUid, u]));
  const petMap = new Map(allPets.map((p) => [p.id, p]));
  const avg =
    reviewRows.length > 0
      ? Number((reviewRows.reduce((s, r) => s + r.rating, 0) / reviewRows.length).toFixed(1))
      : null;

  return {
    averageRating: avg,
    reviewCount: reviewRows.length,
    reviews: reviewRows.map((r) => ({
      id: r.id,
      appointmentId: r.appointmentId,
      ownerName: userMap.get(r.ownerFirebaseUid)?.fullName ?? 'Pet Owner',
      petName: r.petId ? petMap.get(r.petId)?.name ?? null : null,
      rating: r.rating,
      reviewText: r.reviewText,
      vetResponse: r.vetResponse,
      vetRespondedAt: r.vetRespondedAt ? r.vetRespondedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function respondToVetReview(
  decodedToken: DecodedIdToken,
  reviewId: string,
  vetResponse: string,
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const rows = await db
    .select()
    .from(veterinarianReviews)
    .where(
      and(
        eq(veterinarianReviews.id, reviewId),
        eq(veterinarianReviews.veterinarianProfileId, vetProfile.id),
      ),
    )
    .limit(1);

  if (!rows[0]) {
    throw new PortalNotFoundError('Review not found for your profile.');
  }

  const updated = await db
    .update(veterinarianReviews)
    .set({
      vetResponse: vetResponse.trim(),
      vetRespondedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(veterinarianReviews.id, reviewId))
    .returning();

  return updated[0];
}

// ============================================================================
// VETERINARIAN–OWNER SECURE MESSAGING
// ============================================================================

export async function listChatConversationsForUser(
  decodedToken: DecodedIdToken,
  role: 'pet_owner' | 'veterinarian',
) {
  let rows: Array<typeof chatConversations.$inferSelect> = [];
  if (role === 'veterinarian') {
    const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
    rows = await db
      .select()
      .from(chatConversations)
      .where(eq(chatConversations.veterinarianProfileId, vetProfile.id))
      .orderBy(desc(chatConversations.lastMessageAt));
  } else {
    const owner = await ensureOwnerUserForPortal(decodedToken);
    rows = await db
      .select()
      .from(chatConversations)
      .where(eq(chatConversations.ownerFirebaseUid, owner.firebaseUid))
      .orderBy(desc(chatConversations.lastMessageAt));
  }

  const convIds = rows.map((c) => c.id);
  const [allVets, allUsers, allPets, scopedMessages] = await Promise.all([
    db.select().from(veterinarianProfiles),
    db.select().from(users),
    db.select().from(pets),
    convIds.length === 0
      ? Promise.resolve([])
      : db
          .select()
          .from(chatMessages)
          .where(
            convIds.length === 1
              ? eq(chatMessages.conversationId, convIds[0])
              : or(...convIds.map((id) => eq(chatMessages.conversationId, id))),
          )
          .orderBy(desc(chatMessages.createdAt)),
  ]);

  const vetMap = new Map(allVets.map((v) => [v.id, v]));
  const userMap = new Map(allUsers.map((u) => [u.firebaseUid, u]));
  const petMap = new Map(allPets.map((p) => [p.id, p]));

  const lastMsgMap = new Map<string, typeof chatMessages.$inferSelect>();
  const unreadMap = new Map<string, number>();

  for (const m of scopedMessages) {
    if (!lastMsgMap.has(m.conversationId)) {
      lastMsgMap.set(m.conversationId, m);
    }
    if (!m.isRead && m.senderFirebaseUid !== decodedToken.uid) {
      unreadMap.set(m.conversationId, (unreadMap.get(m.conversationId) ?? 0) + 1);
    }
  }

  return Promise.all(
    rows.map(async (c) => {
      const vet = vetMap.get(c.veterinarianProfileId);
      const owner = userMap.get(c.ownerFirebaseUid);
      const pet = c.petId ? petMap.get(c.petId) : undefined;
      const last = lastMsgMap.get(c.id);
      return {
        id: c.id,
        ownerFirebaseUid: c.ownerFirebaseUid,
        ownerName: owner?.fullName ?? 'Pet Owner',
        veterinarianProfileId: c.veterinarianProfileId,
        vetName: vet?.fullName ?? 'Veterinarian',
        vetClinicName: vet?.clinicName ?? null,
        vetPhotoUrl: vet?.profilePhotoPath
          ? await createSignedMediaUrl(vet.profilePhotoPath)
          : null,
        petId: c.petId,
        petName: pet?.name ?? null,
        appointmentId: c.appointmentId,
        lastMessagePreview: last?.messageText ?? null,
        lastMessageAt: c.lastMessageAt.toISOString(),
        unreadCount: unreadMap.get(c.id) ?? 0,
      };
    }),
  );
}

export async function getOrCreateChatConversation(
  decodedToken: DecodedIdToken,
  input: {
    veterinarianProfileId?: string;
    ownerFirebaseUid?: string;
    petId?: string | null;
    appointmentId?: string | null;
  },
) {
  const caller = await getUserByFirebaseUid(decodedToken.uid);
  const callerRole = caller?.role === 'veterinarian' ? 'veterinarian' : 'pet_owner';

  let ownerUid = '';
  let vetProfile: typeof veterinarianProfiles.$inferSelect;

  if (callerRole === 'veterinarian') {
    const verified = await requireVerifiedVetProfile(decodedToken);
    vetProfile = verified.vetProfile;
    if (!input.ownerFirebaseUid) {
      throw new PortalValidationError('Please select a pet owner to message.');
    }
    ownerUid = input.ownerFirebaseUid;
  } else {
    const owner = await ensureOwnerUserForPortal(decodedToken);
    ownerUid = owner.firebaseUid;
    if (!input.veterinarianProfileId) {
      throw new PortalValidationError('Please select a verified veterinarian to message.');
    }
    const vetRows = await db
      .select()
      .from(veterinarianProfiles)
      .where(
        and(
          eq(veterinarianProfiles.id, input.veterinarianProfileId),
          eq(veterinarianProfiles.verificationStatus, 'verified'),
        ),
      )
      .limit(1);
    if (!vetRows[0]) {
      throw new PortalNotFoundError('Verified veterinarian not found.');
    }
    vetProfile = vetRows[0];
  }

  const existing = await db
    .select()
    .from(chatConversations)
    .where(
      and(
        eq(chatConversations.ownerFirebaseUid, ownerUid),
        eq(chatConversations.veterinarianProfileId, vetProfile.id),
      ),
    )
    .limit(1);

  if (existing[0]) {
    if (input.petId && !existing[0].petId) {
      await db
        .update(chatConversations)
        .set({ petId: input.petId, updatedAt: new Date() })
        .where(eq(chatConversations.id, existing[0].id));
    }
    return existing[0];
  }

  const inserted = await db
    .insert(chatConversations)
    .values({
      ownerFirebaseUid: ownerUid,
      veterinarianProfileId: vetProfile.id,
      vetFirebaseUid: vetProfile.firebaseUid,
      petId: input.petId ?? null,
      appointmentId: input.appointmentId ?? null,
    })
    .returning();

  return inserted[0];
}

export async function getConversationMessages(
  decodedToken: DecodedIdToken,
  conversationId: string,
) {
  const convRows = await db
    .select()
    .from(chatConversations)
    .where(eq(chatConversations.id, conversationId))
    .limit(1);

  const conv = convRows[0];
  if (!conv) {
    throw new PortalNotFoundError('Conversation not found.');
  }

  const isParticipant =
    conv.ownerFirebaseUid === decodedToken.uid || conv.vetFirebaseUid === decodedToken.uid;
  if (!isParticipant) {
    throw new PortalAuthorizationError('You do not have permission to view this conversation.');
  }

  if (conv.vetFirebaseUid === decodedToken.uid) {
    await requireVerifiedVetProfile(decodedToken);
  }

  const msgs = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.conversationId, conv.id))
    .orderBy(asc(chatMessages.createdAt));

  // Mark incoming messages from the other party as read
  const unreadIncoming = msgs.filter(
    (m) => !m.isRead && m.senderFirebaseUid !== decodedToken.uid,
  );
  let markedReadAt: Date | null = null;
  const newlyReadIds = new Set<string>();
  if (unreadIncoming.length > 0) {
    markedReadAt = new Date();
    for (const m of unreadIncoming) {
      newlyReadIds.add(m.id);
      await db
        .update(chatMessages)
        .set({ isRead: true, readAt: markedReadAt })
        .where(eq(chatMessages.id, m.id));
    }
  }

  return msgs.map((m) => ({
    id: m.id,
    conversationId: m.conversationId,
    senderFirebaseUid: m.senderFirebaseUid,
    senderRole: m.senderRole as 'pet_owner' | 'veterinarian',
    messageText: m.messageText,
    isRead: m.senderFirebaseUid !== decodedToken.uid ? true : m.isRead,
    readAt: m.readAt
      ? m.readAt.toISOString()
      : newlyReadIds.has(m.id) && markedReadAt
        ? markedReadAt.toISOString()
        : null,
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function sendChatMessage(
  decodedToken: DecodedIdToken,
  conversationId: string,
  messageText: string,
) {
  const convRows = await db
    .select()
    .from(chatConversations)
    .where(eq(chatConversations.id, conversationId))
    .limit(1);

  const conv = convRows[0];
  if (!conv) {
    throw new PortalNotFoundError('Conversation not found.');
  }

  let senderRole: 'pet_owner' | 'veterinarian';
  if (conv.vetFirebaseUid === decodedToken.uid) {
    await requireVerifiedVetProfile(decodedToken);
    senderRole = 'veterinarian';
  } else if (conv.ownerFirebaseUid === decodedToken.uid) {
    await ensureOwnerUserForPortal(decodedToken);
    senderRole = 'pet_owner';
  } else {
    throw new PortalAuthorizationError('You are not a participant in this conversation.');
  }

  const now = new Date();
  const inserted = await db
    .insert(chatMessages)
    .values({
      conversationId: conv.id,
      senderFirebaseUid: decodedToken.uid,
      senderRole,
      messageText: messageText.trim(),
      isRead: false,
    })
    .returning();

  await db
    .update(chatConversations)
    .set({ lastMessageAt: now, updatedAt: now })
    .where(eq(chatConversations.id, conv.id));

  const recipientUid =
    senderRole === 'veterinarian' ? conv.ownerFirebaseUid : conv.vetFirebaseUid;
  const [senderUser, recipientUser] = await Promise.all([
    getUserByFirebaseUid(decodedToken.uid),
    getUserByFirebaseUid(recipientUid),
  ]);

  if (recipientUser) {
    await createPortalNotification({
      userId: recipientUser.id,
      title: `New Message from ${
        senderRole === 'veterinarian'
          ? `Dr. ${senderUser?.fullName ?? 'Veterinarian'}`
          : senderUser?.fullName ?? 'Pet Owner'
      }`,
      message: messageText.trim().slice(0, 140),
      category: 'new_message',
      actionUrl:
        senderRole === 'veterinarian'
          ? '/dashboard/owner/appointments'
          : '/dashboard/vet',
    });
  }

  const m = inserted[0];
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderFirebaseUid: m.senderFirebaseUid,
    senderRole: m.senderRole as 'pet_owner' | 'veterinarian',
    messageText: m.messageText,
    isRead: m.isRead,
    readAt: m.readAt ? m.readAt.toISOString() : null,
    createdAt: m.createdAt.toISOString(),
  };
}

export async function markChatConversationRead(
  decodedToken: DecodedIdToken,
  conversationId: string,
) {
  const convRows = await db
    .select()
    .from(chatConversations)
    .where(eq(chatConversations.id, conversationId))
    .limit(1);

  const conv = convRows[0];
  if (!conv) {
    throw new PortalNotFoundError('Conversation not found.');
  }

  const isParticipant =
    conv.ownerFirebaseUid === decodedToken.uid || conv.vetFirebaseUid === decodedToken.uid;
  if (!isParticipant) {
    throw new PortalAuthorizationError('You do not have permission to update this conversation.');
  }

  if (conv.vetFirebaseUid === decodedToken.uid) {
    await requireVerifiedVetProfile(decodedToken);
  } else {
    await ensureOwnerUserForPortal(decodedToken);
  }

  const msgs = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.conversationId, conv.id));

  const now = new Date();
  let updatedCount = 0;
  for (const m of msgs) {
    if (!m.isRead && m.senderFirebaseUid !== decodedToken.uid) {
      await db
        .update(chatMessages)
        .set({ isRead: true, readAt: now })
        .where(eq(chatMessages.id, m.id));
      updatedCount += 1;
    }
  }

  return { conversationId: conv.id, markedReadCount: updatedCount };
}

// ============================================================================
// PORTAL NOTIFICATIONS
// ============================================================================

export async function listPortalNotifications(decodedToken: DecodedIdToken) {
  const user = await getUserByFirebaseUid(decodedToken.uid);
  if (!user) return [];
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(30);

  return rows.map((n) => ({
    id: n.id,
    title: n.title,
    message: n.message,
    category: n.category,
    isRead: n.isRead,
    actionUrl: n.actionUrl,
    createdAt: n.createdAt.toISOString(),
  }));
}

export async function markAllPortalNotificationsRead(decodedToken: DecodedIdToken) {
  const user = await getUserByFirebaseUid(decodedToken.uid);
  if (!user) return;
  await db
    .update(notifications)
    .set({ isRead: true, updatedAt: new Date() })
    .where(eq(notifications.userId, user.id));
}
