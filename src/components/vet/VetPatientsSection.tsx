import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  FilePlus2,
  MessageSquare,
  Pill,
  Scale,
  Search,
  ShieldCheck,
  Stethoscope,
  Syringe,
  Users,
} from 'lucide-react';
import {
  appendVetConsultationNote,
  createVetConsultation,
  createVetPrescription,
  fetchVetPatientChart,
  fetchVetPatients,
  openChatConversation,
  recordVetVaccinationApi,
  recordVetWeight,
  uploadClinicalDocument,
} from '../../lib/vetPortalApi';
import { extractErrorMessage } from '../../lib/firebase';
import { PetAvatar } from '../SpeciesIllustration';
import {
  ANIMAL_CATEGORIES,
  type VetAuthorizedPatientChart,
  type VetAuthorizedPatientSummary,
} from '../../types/petoo';

export function VetPatientsSection({
  initialPetId,
  onClearInitialPet,
  onOpenConversation,
}: {
  initialPetId?: string | null;
  onClearInitialPet?: () => void;
  onOpenConversation: (conversationId: string) => void;
}) {
  const [patients, setPatients] = useState<VetAuthorizedPatientSummary[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPetId, setSelectedPetId] = useState<string | null>(initialPetId ?? null);
  const [chart, setChart] = useState<VetAuthorizedPatientChart | null>(null);
  const [loadingChart, setLoadingChart] = useState(false);

  // Inline clinical action drawer
  const [activeAction, setActiveAction] = useState<
    'consultation' | 'prescription' | 'vaccination' | 'weight' | null
  >(null);
  const [savingAction, setSavingAction] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Consultation form state
  const [consultDate, setConsultDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [symptoms, setSymptoms] = useState('');
  const [observations, setObservations] = useState('');
  const [examNotes, setExamNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [followUpRecs, setFollowUpRecs] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [consultFile, setConsultFile] = useState<File | null>(null);

  // Append-only addendum note state
  const [addendumConsultId, setAddendumConsultId] = useState<string | null>(null);
  const [addendumText, setAddendumText] = useState('');

  // Prescription form state
  const [rxConsultationId, setRxConsultationId] = useState('');
  const [medName, setMedName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('');
  const [duration, setDuration] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [rxFile, setRxFile] = useState<File | null>(null);

  // Vaccination form state
  const [vaxConsultationId, setVaxConsultationId] = useState('');
  const [vaccineName, setVaccineName] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [administeredDate, setAdministeredDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [nextDueDate, setNextDueDate] = useState('');
  const [vaxNotes, setVaxNotes] = useState('');

  // Weight form state
  const [weightLabel, setWeightLabel] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [weightNotes, setWeightNotes] = useState('');

  const loadPatients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchVetPatients({ search, category });
      setPatients(res.patients);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load authorized patients.'));
    } finally {
      setLoading(false);
    }
  }, [search, category]);

  const loadChart = useCallback(async (petId: string) => {
    setLoadingChart(true);
    setError(null);
    try {
      const data = await fetchVetPatientChart(petId);
      setChart(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Access denied or chart unavailable.'));
      setChart(null);
    } finally {
      setLoadingChart(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  useEffect(() => {
    if (initialPetId) {
      setSelectedPetId(initialPetId);
    }
  }, [initialPetId]);

  useEffect(() => {
    if (selectedPetId) {
      loadChart(selectedPetId);
    } else {
      setChart(null);
    }
  }, [selectedPetId, loadChart]);

  const handleCreateConsultation = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPetId) return;
    setSavingAction(true);
    setError(null);
    setActionNotice(null);
    try {
      const attachedDocuments = [];
      if (consultFile) {
        const up = await uploadClinicalDocument(consultFile, 'consultations', selectedPetId);
        attachedDocuments.push({
          documentName: up.documentName,
          storagePath: up.storagePath,
          mimeType: up.mimeType,
          byteSize: up.byteSize,
        });
      }
      await createVetConsultation({
        petId: selectedPetId,
        consultationDate: consultDate,
        symptomsReported: symptoms.trim() || null,
        clinicalObservations: observations.trim(),
        examinationNotes: examNotes.trim() || null,
        diagnosis: diagnosis.trim(),
        treatmentPlan: treatmentPlan.trim(),
        followUpRecommendations: followUpRecs.trim() || null,
        followUpDate: followUpDate || null,
        attachedDocuments,
        sharedWithOwner: true,
      });
      setSymptoms('');
      setObservations('');
      setExamNotes('');
      setDiagnosis('');
      setTreatmentPlan('');
      setFollowUpRecs('');
      setFollowUpDate('');
      setConsultFile(null);
      setActiveAction(null);
      setActionNotice('Consultation record saved and shared with pet owner.');
      await loadChart(selectedPetId);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save consultation.'));
    } finally {
      setSavingAction(false);
    }
  };

  const handleAppendAddendum = async (consultationId: string) => {
    if (!addendumText.trim() || !selectedPetId) return;
    setSavingAction(true);
    setError(null);
    try {
      await appendVetConsultationNote(consultationId, {
        noteText: addendumText.trim(),
        noteType: 'clinical_addendum',
      });
      setAddendumConsultId(null);
      setAddendumText('');
      await loadChart(selectedPetId);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to append clinical note.'));
    } finally {
      setSavingAction(false);
    }
  };

  const handleCreatePrescription = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPetId) return;
    setSavingAction(true);
    setError(null);
    setActionNotice(null);
    try {
      let docFields: {
        documentStoragePath?: string;
        documentName?: string;
        documentMimeType?: string;
      } = {};
      if (rxFile) {
        const up = await uploadClinicalDocument(rxFile, 'prescriptions', selectedPetId);
        docFields = {
          documentStoragePath: up.storagePath,
          documentName: up.documentName,
          documentMimeType: up.mimeType,
        };
      }
      await createVetPrescription({
        petId: selectedPetId,
        consultationId: rxConsultationId || null,
        medicationName: medName.trim(),
        dosage: dosage.trim(),
        frequency: frequency.trim(),
        duration: duration.trim(),
        specialInstructions: specialInstructions.trim() || null,
        ...docFields,
        sharedWithOwner: true,
      });
      setRxConsultationId('');
      setMedName('');
      setDosage('');
      setFrequency('');
      setDuration('');
      setSpecialInstructions('');
      setRxFile(null);
      setActiveAction(null);
      setActionNotice('Prescription issued and recorded.');
      await loadChart(selectedPetId);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save prescription.'));
    } finally {
      setSavingAction(false);
    }
  };

  const handleCreateVaccination = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPetId) return;
    setSavingAction(true);
    setError(null);
    setActionNotice(null);
    try {
      await recordVetVaccinationApi(selectedPetId, {
        consultationId: vaxConsultationId || null,
        vaccineName: vaccineName.trim(),
        batchNumber: batchNumber.trim() || null,
        administeredDate,
        nextDueDate: nextDueDate || null,
        notes: vaxNotes.trim() || null,
      });
      setVaxConsultationId('');
      setVaccineName('');
      setBatchNumber('');
      setNextDueDate('');
      setVaxNotes('');
      setActiveAction(null);
      setActionNotice('Veterinarian-verified vaccination logged.');
      await loadChart(selectedPetId);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to record vaccination.'));
    } finally {
      setSavingAction(false);
    }
  };

  const handleCreateWeight = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPetId) return;
    setSavingAction(true);
    setError(null);
    setActionNotice(null);
    try {
      await recordVetWeight(selectedPetId, {
        weightLabel: weightLabel.trim(),
        weightKg: weightKg.trim() || null,
        notes: weightNotes.trim() || null,
      });
      setWeightLabel('');
      setWeightKg('');
      setWeightNotes('');
      setActiveAction(null);
      setActionNotice('Clinical weight recorded.');
      await loadChart(selectedPetId);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to record weight.'));
    } finally {
      setSavingAction(false);
    }
  };

  const handleMessageOwner = async (ownerFirebaseUid: string, petId: string) => {
    try {
      const res = await openChatConversation({ ownerFirebaseUid, petId });
      onOpenConversation(res.conversation.id);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to open chat.'));
    }
  };

  if (selectedPetId) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedPetId(null);
              setChart(null);
              onClearInitialPet?.();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Authorized Patients
          </button>

          {chart && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveAction(activeAction === 'consultation' ? null : 'consultation')
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                New Consultation
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveAction(activeAction === 'prescription' ? null : 'prescription')
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 dark:text-teal-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <Pill className="w-3.5 h-3.5" />
                Prescribe
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveAction(activeAction === 'vaccination' ? null : 'vaccination')
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <Syringe className="w-3.5 h-3.5" />
                Log Vaccine
              </button>
              <button
                type="button"
                onClick={() => setActiveAction(activeAction === 'weight' ? null : 'weight')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5" />
                Log Weight
              </button>
              {chart.ownerContact && (
                <button
                  type="button"
                  onClick={() => handleMessageOwner(chart.ownerContact!.firebaseUid, chart.pet.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Message Owner
                </button>
              )}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3">
            {error}
          </p>
        )}
        {actionNotice && (
          <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3">
            {actionNotice}
          </p>
        )}

        {loadingChart ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400">
            Loading patient clinical chart...
          </div>
        ) : !chart ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-sm text-slate-600 dark:text-slate-400">
            Patient record is not currently authorized. Access requires explicit owner consent or an active appointment.
          </div>
        ) : (
          <>
            {/* Pet & Owner Overview Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
                <div className="flex items-start gap-4">
                  <PetAvatar
                    photoUrl={chart.pet.primaryPhotoUrl}
                    name={chart.pet.name}
                    category={chart.pet.category}
                    className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                        {chart.pet.name}
                      </h2>
                      <span className="px-2 py-0.5 text-xs font-medium bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-300">
                        {chart.pet.petStatus}
                      </span>
                      <span className="px-2 py-0.5 text-xs font-medium bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 rounded-md text-teal-800 dark:text-teal-300">
                        {chart.accessScope === 'full_history'
                          ? 'Full History Authorized'
                          : 'Appointment-Scoped Access'}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {chart.pet.category} · {chart.pet.species}
                      {chart.pet.breed ? ` · ${chart.pet.breed}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Gender: {chart.pet.gender || 'Unspecified'} · Age:{' '}
                      {chart.pet.approximateAge || chart.pet.dateOfBirth || 'Unspecified'} · Weight:{' '}
                      {chart.pet.weight || 'Not recorded'}
                      {chart.pet.microchipId ? ` · Microchip: ${chart.pet.microchipId}` : ''}
                    </p>
                  </div>
                </div>

                {chart.ownerContact && (
                  <div className="p-4 bg-[#FAFBF9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs space-y-1 min-w-[220px]">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">Owner Contact</p>
                    <p className="text-slate-700 dark:text-slate-300">{chart.ownerContact.fullName}</p>
                    <p className="text-slate-500 dark:text-slate-400">{chart.ownerContact.email}</p>
                    {chart.ownerContact.phone && (
                      <p className="font-mono text-slate-600 dark:text-slate-300">{chart.ownerContact.phone}</p>
                    )}
                  </div>
                )}
              </div>

              {(chart.pet.allergies ||
                chart.pet.dietaryRestrictions ||
                chart.pet.specialCareRequirements) && (
                <div className="mt-5 p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Known Allergies
                    </p>
                    <p className="mt-1 text-slate-800 dark:text-slate-200">{chart.pet.allergies || 'None reported'}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-amber-900 dark:text-amber-300">Dietary Restrictions</p>
                    <p className="mt-1 text-slate-800 dark:text-slate-200">
                      {chart.pet.dietaryRestrictions || 'None reported'}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-amber-900 dark:text-amber-300">Special Care Requirements</p>
                    <p className="mt-1 text-slate-800 dark:text-slate-200">
                      {chart.pet.specialCareRequirements || 'Standard care'}
                    </p>
                  </div>
                </div>
              )}

              {chart.accessScope === 'appointment_limited' && (
                <div className="mt-4 p-3.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300">
                  <strong>Consent Scope — Appointment-Limited:</strong> Prior consultations, prescriptions, vaccinations, health records from other clinics, and owner-uploaded attachments are hidden unless the owner authorizes Full Medical History sharing.
                </div>
              )}
            </div>

            {/* Inline Clinical Action Forms */}
            {activeAction === 'consultation' && (
              <form
                onSubmit={handleCreateConsultation}
                className="bg-white dark:bg-slate-900 border border-teal-700/40 rounded-2xl p-6 space-y-4"
              >
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  New Clinical Consultation (Immutable Once Saved)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Consultation Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={consultDate}
                      onChange={(e) => setConsultDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Follow-Up Date (optional)
                    </label>
                    <input
                      type="date"
                      value={followUpDate}
                      onChange={(e) => setFollowUpDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Reported Symptoms
                    </label>
                    <textarea
                      rows={2}
                      value={symptoms}
                      onChange={(e) => setSymptoms(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Clinical Observations *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={observations}
                      onChange={(e) => setObservations(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Diagnosis *</label>
                    <textarea
                      rows={2}
                      required
                      value={diagnosis}
                      onChange={(e) => setDiagnosis(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Treatment Plan *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={treatmentPlan}
                      onChange={(e) => setTreatmentPlan(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Examination Notes
                    </label>
                    <input
                      type="text"
                      value={examNotes}
                      onChange={(e) => setExamNotes(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Follow-Up Recommendations
                    </label>
                    <input
                      type="text"
                      value={followUpRecs}
                      onChange={(e) => setFollowUpRecs(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Attach Diagnostic Lab Report / Image (optional)
                  </label>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) => setConsultFile(e.target.files?.[0] ?? null)}
                    className="text-xs text-slate-600 dark:text-slate-400"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingAction}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                  >
                    {savingAction ? 'Saving Consultation...' : 'Save Consultation'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(null)}
                    className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {activeAction === 'prescription' && (
              <form
                onSubmit={handleCreatePrescription}
                className="bg-white dark:bg-slate-900 border border-teal-700/40 rounded-2xl p-6 space-y-4"
              >
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Issue Veterinarian Prescription
                </h3>
                {chart.consultations.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Link to Consultation (optional)
                    </label>
                    <select
                      value={rxConsultationId}
                      onChange={(e) => setRxConsultationId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      <option value="">Standalone prescription (no consultation linked)</option>
                      {chart.consultations.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.consultationDate} — {c.diagnosis}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Medication Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={medName}
                      onChange={(e) => setMedName(e.target.value)}
                      placeholder="e.g. Meloxicam Oral"
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Dosage *</label>
                    <input
                      type="text"
                      required
                      value={dosage}
                      onChange={(e) => setDosage(e.target.value)}
                      placeholder="e.g. 0.1 mg/kg"
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Frequency *
                    </label>
                    <input
                      type="text"
                      required
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value)}
                      placeholder="e.g. Once daily with food"
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Duration *
                    </label>
                    <input
                      type="text"
                      required
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      placeholder="e.g. 7 days"
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Special Administration Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={specialInstructions}
                    onChange={(e) => setSpecialInstructions(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Signed Prescription PDF / Image (optional)
                  </label>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) => setRxFile(e.target.files?.[0] ?? null)}
                    className="text-xs text-slate-600 dark:text-slate-400"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingAction}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                  >
                    {savingAction ? 'Issuing...' : 'Issue Prescription'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(null)}
                    className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {activeAction === 'vaccination' && (
              <form
                onSubmit={handleCreateVaccination}
                className="bg-white dark:bg-slate-900 border border-teal-700/40 rounded-2xl p-6 space-y-4"
              >
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Record Veterinarian-Verified Vaccination
                </h3>
                {chart.consultations.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Link to Consultation (optional)
                    </label>
                    <select
                      value={vaxConsultationId}
                      onChange={(e) => setVaxConsultationId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      <option value="">Standalone vaccination entry</option>
                      {chart.consultations.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.consultationDate} — {c.diagnosis}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Vaccine Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={vaccineName}
                      onChange={(e) => setVaccineName(e.target.value)}
                      placeholder="e.g. Rabies / DHPP"
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Batch / Lot Number
                    </label>
                    <input
                      type="text"
                      value={batchNumber}
                      onChange={(e) => setBatchNumber(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Administered Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={administeredDate}
                      onChange={(e) => setAdministeredDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Next Booster Due
                    </label>
                    <input
                      type="date"
                      value={nextDueDate}
                      onChange={(e) => setNextDueDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={vaxNotes}
                  onChange={(e) => setVaxNotes(e.target.value)}
                  placeholder="Administration notes (site, reaction check)..."
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingAction}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                  >
                    {savingAction ? 'Recording...' : 'Record Vaccination'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(null)}
                    className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {activeAction === 'weight' && (
              <form
                onSubmit={handleCreateWeight}
                className="bg-white dark:bg-slate-900 border border-teal-700/40 rounded-2xl p-6 space-y-4"
              >
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Log Clinical Weight Measurement
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Weight Measurement *
                    </label>
                    <input
                      type="text"
                      required
                      value={weightLabel}
                      onChange={(e) => setWeightLabel(e.target.value)}
                      placeholder="e.g. 14.2 kg (or 340 g)"
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Numeric Weight (kg)
                    </label>
                    <input
                      type="text"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      placeholder="14.2"
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Notes</label>
                    <input
                      type="text"
                      value={weightNotes}
                      onChange={(e) => setWeightNotes(e.target.value)}
                      placeholder="Body condition score 5/9"
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingAction}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                  >
                    {savingAction ? 'Saving...' : 'Save Weight Entry'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(null)}
                    className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {/* Chart Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Consultations */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Stethoscope className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    Veterinary Consultations
                  </h3>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {chart.consultations.length}
                  </span>
                </div>
                {chart.consultations.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No consultations recorded yet.</p>
                ) : (
                  <div className="space-y-4">
                    {chart.consultations.map((c) => (
                      <div key={c.id} className="p-4 bg-[#FAFBF9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {c.consultationDate}
                          </span>
                          <span className="inline-flex items-center gap-1 text-emerald-800 dark:text-emerald-300 font-medium">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Vet Verified
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{c.diagnosis}</p>
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          <strong>Observations:</strong> {c.clinicalObservations}
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          <strong>Treatment Plan:</strong> {c.treatmentPlan}
                        </p>
                        {c.followUpRecommendations && (
                          <p className="text-xs text-teal-800 dark:text-teal-300">
                            <strong>Follow-Up:</strong> {c.followUpRecommendations}{' '}
                            {c.followUpDate ? `(${c.followUpDate})` : ''}
                          </p>
                        )}
                        {c.attachedDocuments.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {c.attachedDocuments.map((doc, idx) => (
                              <a
                                key={idx}
                                href={doc.signedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <span>{doc.documentName}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ))}
                          </div>
                        )}
                        {c.notes.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 space-y-1">
                            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              Clinical Addenda (Append-Only):
                            </p>
                            {c.notes.map((n) => (
                              <p key={n.id} className="text-xs text-slate-700 dark:text-slate-300">
                                <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                                  {new Date(n.createdAt).toLocaleDateString()}:
                                </span>{' '}
                                {n.noteText}
                              </p>
                            ))}
                          </div>
                        )}
                        {addendumConsultId === c.id ? (
                          <div className="pt-2 space-y-2">
                            <textarea
                              rows={2}
                              value={addendumText}
                              onChange={(e) => setAddendumText(e.target.value)}
                              placeholder="Add clinical addendum note..."
                              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={savingAction || !addendumText.trim()}
                                onClick={() => handleAppendAddendum(c.id)}
                                className="px-3 py-1 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
                              >
                                Append Note
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAddendumConsultId(null);
                                  setAddendumText('');
                                }}
                                className="px-2 py-1 text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setAddendumConsultId(c.id)}
                            className="text-xs font-semibold text-teal-800 dark:text-teal-300 hover:underline cursor-pointer"
                          >
                            + Add Clinical Addendum
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Prescriptions */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Pill className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    Prescriptions
                  </h3>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {chart.prescriptions.length}
                  </span>
                </div>
                {chart.prescriptions.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No prescriptions recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {chart.prescriptions.map((rx) => (
                      <div key={rx.id} className="p-4 bg-[#FAFBF9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{rx.medicationName}</p>
                            {rx.consultationId && (
                              <span className="px-2 py-0.5 text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-600 dark:text-slate-300">
                                Consultation Linked
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {new Date(rx.prescribedAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 font-mono">
                          {rx.dosage} · {rx.frequency} · {rx.duration}
                        </p>
                        {rx.specialInstructions && (
                          <p className="text-xs text-slate-600 dark:text-slate-400">{rx.specialInstructions}</p>
                        )}
                        {rx.documentSignedUrl && (
                          <a
                            href={rx.documentSignedUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 dark:text-teal-300 hover:underline pt-1"
                          >
                            <span>{rx.documentName || 'View Signed Prescription'}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Vaccinations & Weight History */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
                    <Syringe className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    Vaccination History
                  </h3>
                  {chart.vaccinations.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No vaccination records yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {chart.vaccinations.map((v) => (
                        <div key={v.id} className="p-3 bg-[#FAFBF9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">{v.vaccineName}</span>
                              {v.consultationId && (
                                <span className="px-1.5 py-0.5 text-[10px] font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300">
                                  Consultation Linked
                                </span>
                              )}
                            </div>
                            <span
                              className={
                                v.source === 'veterinarian'
                                  ? 'text-emerald-800 dark:text-emerald-300 font-medium'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {v.source === 'veterinarian'
                                ? v.vetName
                                  ? `Vet Verified · Dr. ${v.vetName}`
                                  : 'Vet Verified'
                                : 'Owner Entered'}
                            </span>
                          </div>
                          <p className="font-mono text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
                            Given: {v.administeredDate}
                            {v.nextDueDate ? ` · Next due: ${v.nextDueDate}` : ''}
                            {v.batchNumber ? ` · Batch: ${v.batchNumber}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
                    <Scale className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    Weight History
                  </h3>
                  {chart.weightHistory.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No historical weight logs yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {chart.weightHistory.map((w) => (
                        <div
                          key={w.id}
                          className="flex items-center justify-between gap-3 text-xs p-2.5 bg-[#FAFBF9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          <div>
                            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                              {w.weightLabel}
                            </span>
                            {w.notes && <span className="text-slate-500 dark:text-slate-400"> · {w.notes}</span>}
                          </div>
                          <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {w.recordedByRole === 'veterinarian' ? 'Vet' : 'Owner'} ·{' '}
                            {new Date(w.recordedAt).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Owner Observations, Documents & Previous Visits */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                    Medical History &amp; Owner Observations
                  </h3>
                  {chart.healthRecords.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No medical history entries recorded outside consultations.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {chart.healthRecords.map((rec) => (
                        <div key={rec.id} className="p-3 bg-[#FAFBF9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">{rec.title}</span>
                            <span
                              className={
                                rec.source === 'veterinarian'
                                  ? 'text-emerald-800 dark:text-emerald-300 font-medium'
                                  : 'text-amber-800 dark:text-amber-300 font-medium'
                              }
                            >
                              {rec.source === 'veterinarian' ? 'Vet Verified' : 'Owner Observation'}
                            </span>
                          </div>
                          {rec.diagnosis && (
                            <p className="text-slate-700 dark:text-slate-300 mt-1">{rec.diagnosis}</p>
                          )}
                          {rec.treatmentNotes && (
                            <p className="text-slate-500 dark:text-slate-400 mt-0.5">{rec.treatmentNotes}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {chart.documents.length > 0 && (
                  <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
                    <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                      Owner-Uploaded Documents
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {chart.documents.map((doc) => (
                        <a
                          key={doc.id}
                          href={doc.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                          <span>{doc.documentName}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">Previous Visits</h4>
                  {chart.previousVisits.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No appointment history recorded.</p>
                  ) : (
                    <div className="space-y-2">
                      {chart.previousVisits.map((v) => (
                        <div key={v.id} className="text-xs flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                          <span>
                            <strong className="font-mono tabular-nums">{v.appointmentDate}</strong> · {v.reason}
                          </span>
                          <span className="capitalize text-slate-500 dark:text-slate-400">
                            {v.status === 'pending' ? 'Requested' : v.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Authorized Patients
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Access is strictly scoped to companion animals whose owners granted consent or scheduled an active consultation with your clinic.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search pet, breed, owner..."
                className="pl-9 pr-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-700"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="All">All Species Categories</option>
              {ANIMAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400">
          Loading authorized patient directory...
        </div>
      ) : patients.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">No authorized patients yet</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Patients appear here as soon as a pet owner shares their pet record with you or confirms an appointment.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {patients.map((pt) => (
            <div
              key={pt.petId}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-teal-700/50 transition-colors"
            >
              <div className="flex items-start gap-3.5">
                <PetAvatar
                  photoUrl={pt.photoUrl}
                  name={pt.name}
                  category={pt.category}
                  className="w-14 h-14 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {pt.name}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    {pt.category} · {pt.species}
                    {pt.breed ? ` · ${pt.breed}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Owner: {pt.ownerName}</p>
                </div>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 pt-3 border-t border-slate-100 dark:border-slate-800">
                <p>
                  Weight: <span className="font-mono tabular-nums">{pt.weight || '—'}</span> · Access:{' '}
                  <span className="text-teal-800 dark:text-teal-300 font-medium">
                    {pt.accessScope === 'full_history' ? 'Full History' : 'Appointment'}
                  </span>
                </p>
                {pt.allergies && (
                  <p className="text-amber-800 dark:text-amber-300 truncate">Allergies: {pt.allergies}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPetId(pt.petId)}
                  className="flex-1 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                >
                  Open Patient Chart
                </button>
                <button
                  type="button"
                  onClick={() => handleMessageOwner(pt.ownerFirebaseUid, pt.petId)}
                  className="p-2 text-slate-600 dark:text-slate-300 bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  aria-label={`Message ${pt.ownerName}`}
                >
                  <MessageSquare className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
