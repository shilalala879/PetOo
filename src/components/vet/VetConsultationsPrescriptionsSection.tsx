import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, FileText, Pill, Plus, ShieldCheck, Stethoscope } from 'lucide-react';
import {
  appendVetConsultationNote,
  createVetConsultation,
  createVetPrescription,
  fetchVetConsultations,
  fetchVetPatients,
  fetchVetPrescriptions,
  uploadClinicalDocument,
} from '../../lib/vetPortalApi';
import { extractErrorMessage } from '../../lib/firebase';
import type {
  ConsultationRecordItem,
  PrescriptionRecordItem,
  VetAuthorizedPatientSummary,
} from '../../types/petoo';

const INPUT_CLASS =
  'w-full px-3.5 py-2 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42] transition-colors';

export function VetConsultationsPrescriptionsSection({
  mode,
  preselectedPetId,
  preselectedAppointmentId,
  onOpenPatientChart,
}: {
  mode: 'consultations' | 'prescriptions';
  preselectedPetId?: string | null;
  preselectedAppointmentId?: string | null;
  onOpenPatientChart: (petId: string) => void;
}) {
  const [patients, setPatients] = useState<VetAuthorizedPatientSummary[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecordItem[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(Boolean(preselectedPetId));

  const [petId, setPetId] = useState(preselectedPetId ?? '');
  const [saving, setSaving] = useState(false);

  const [consultationDate, setConsultationDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [symptomsReported, setSymptomsReported] = useState('');
  const [clinicalObservations, setClinicalObservations] = useState('');
  const [examinationNotes, setExaminationNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [followUpRecommendations, setFollowUpRecommendations] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [consultFile, setConsultFile] = useState<File | null>(null);

  const [addendumConsultId, setAddendumConsultId] = useState<string | null>(null);
  const [addendumText, setAddendumText] = useState('');

  const [consultationId, setConsultationId] = useState('');
  const [medicationName, setMedicationName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('');
  const [duration, setDuration] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [rxFile, setRxFile] = useState<File | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'consultations') {
        const [ptsRes, consultRes] = await Promise.all([
          fetchVetPatients(),
          fetchVetConsultations(),
        ]);
        setPatients(ptsRes.patients);
        if (!petId && ptsRes.patients.length > 0) {
          setPetId(preselectedPetId || ptsRes.patients[0].petId);
        }
        setConsultations(consultRes.consultations);
      } else {
        const [ptsRes, rxRes, consultRes] = await Promise.all([
          fetchVetPatients(),
          fetchVetPrescriptions(),
          fetchVetConsultations(),
        ]);
        setPatients(ptsRes.patients);
        if (!petId && ptsRes.patients.length > 0) {
          setPetId(preselectedPetId || ptsRes.patients[0].petId);
        }
        setPrescriptions(rxRes.prescriptions);
        setConsultations(consultRes.consultations);
      }
    } catch (err) {
      setError(extractErrorMessage(err, `Unable to load ${mode}.`));
    } finally {
      setLoading(false);
    }
  }, [mode, petId, preselectedPetId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (preselectedPetId) {
      setPetId(preselectedPetId);
      setConsultationId('');
      setShowCreateForm(true);
    }
  }, [preselectedPetId]);

  const handleSubmitConsultation = async (e: FormEvent) => {
    e.preventDefault();
    if (!petId) return;
    setSaving(true);
    setError(null);
    try {
      const attachedDocuments = [];
      if (consultFile) {
        const up = await uploadClinicalDocument(consultFile, 'consultations', petId);
        attachedDocuments.push({
          documentName: up.documentName,
          storagePath: up.storagePath,
          mimeType: up.mimeType,
          byteSize: up.byteSize,
        });
      }
      await createVetConsultation({
        petId,
        appointmentId: preselectedAppointmentId ?? null,
        consultationDate,
        symptomsReported: symptomsReported.trim() || null,
        clinicalObservations: clinicalObservations.trim(),
        examinationNotes: examinationNotes.trim() || null,
        diagnosis: diagnosis.trim(),
        treatmentPlan: treatmentPlan.trim(),
        followUpRecommendations: followUpRecommendations.trim() || null,
        followUpDate: followUpDate || null,
        attachedDocuments,
        sharedWithOwner: true,
      });
      setSymptomsReported('');
      setClinicalObservations('');
      setExaminationNotes('');
      setDiagnosis('');
      setTreatmentPlan('');
      setFollowUpRecommendations('');
      setFollowUpDate('');
      setConsultFile(null);
      setShowCreateForm(false);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to record consultation.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAppendNote = async (targetConsultationId: string) => {
    if (!addendumText.trim()) return;
    setSaving(true);
    try {
      await appendVetConsultationNote(targetConsultationId, {
        noteText: addendumText.trim(),
        noteType: 'clinical_addendum',
      });
      setAddendumConsultId(null);
      setAddendumText('');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not append clinical addendum.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitPrescription = async (e: FormEvent) => {
    e.preventDefault();
    if (!petId) return;
    setSaving(true);
    setError(null);
    try {
      let docFields: {
        documentStoragePath?: string;
        documentName?: string;
        documentMimeType?: string;
      } = {};
      if (rxFile) {
        const up = await uploadClinicalDocument(rxFile, 'prescriptions', petId);
        docFields = {
          documentStoragePath: up.storagePath,
          documentName: up.documentName,
          documentMimeType: up.mimeType,
        };
      }
      await createVetPrescription({
        petId,
        appointmentId: preselectedAppointmentId ?? null,
        consultationId: consultationId || null,
        medicationName: medicationName.trim(),
        dosage: dosage.trim(),
        frequency: frequency.trim(),
        duration: duration.trim(),
        specialInstructions: specialInstructions.trim() || null,
        ...docFields,
        sharedWithOwner: true,
      });
      setConsultationId('');
      setMedicationName('');
      setDosage('');
      setFrequency('');
      setDuration('');
      setSpecialInstructions('');
      setRxFile(null);
      setShowCreateForm(false);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to issue prescription.'));
    } finally {
      setSaving(false);
    }
  };

  const petConsultations = consultations.filter((c) => c.petId === petId);

  return (
    <div className="space-y-6">
      <div className="earthy-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
            Clinical Records
          </p>
          <h2 className="mt-0.5 font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
            {mode === 'consultations' ? 'Clinical Consultations' : 'Veterinary Prescriptions'}
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            {mode === 'consultations'
              ? 'Create structured, immutable clinical consultation records and append follow-up addenda.'
              : 'Issue verified prescriptions with exact medication, dosage, frequency, and duration entered by you.'}
          </p>
        </div>

        <button
          type="button"
          disabled={patients.length === 0}
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-50 whitespace-nowrap cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          {mode === 'consultations' ? 'New Consultation' : 'New Prescription'}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}

      {showCreateForm && patients.length > 0 && (
        <form
          onSubmit={
            mode === 'consultations' ? handleSubmitConsultation : handleSubmitPrescription
          }
          className="earthy-card rounded-3xl p-6 space-y-4 border-[#A95025]/45 dark:border-[#D77A42]/45"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Authorized Patient *
              </label>
              <select
                required
                value={petId}
                onChange={(e) => {
                  setPetId(e.target.value);
                  setConsultationId('');
                }}
                className={INPUT_CLASS}
              >
                {patients.map((pt) => (
                  <option key={pt.petId} value={pt.petId}>
                    {pt.name} ({pt.species}) — Owner: {pt.ownerName}
                  </option>
                ))}
              </select>
            </div>
            {mode === 'consultations' ? (
              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Consultation Date *
                </label>
                <input
                  type="date"
                  required
                  value={consultationDate}
                  onChange={(e) => setConsultationDate(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Link to Consultation (optional)
                </label>
                <select
                  value={consultationId}
                  onChange={(e) => setConsultationId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Standalone prescription (no consultation linked)</option>
                  {petConsultations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.consultationDate} — {c.diagnosis}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {mode === 'consultations' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Reported Symptoms
                  </label>
                  <textarea
                    rows={2}
                    value={symptomsReported}
                    onChange={(e) => setSymptomsReported(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Clinical Observations *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={clinicalObservations}
                    onChange={(e) => setClinicalObservations(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Diagnosis *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Treatment Plan *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={treatmentPlan}
                    onChange={(e) => setTreatmentPlan(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Examination Notes
                  </label>
                  <input
                    type="text"
                    value={examinationNotes}
                    onChange={(e) => setExaminationNotes(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Follow-Up Guidance
                  </label>
                  <input
                    type="text"
                    value={followUpRecommendations}
                    onChange={(e) => setFollowUpRecommendations(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Follow-Up Date
                  </label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Diagnostic Attachment (PDF or image)
                </label>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setConsultFile(e.target.files?.[0] ?? null)}
                  className="text-xs text-[#876A55] dark:text-[#C5A58C]"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Medication Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={medicationName}
                    onChange={(e) => setMedicationName(e.target.value)}
                    placeholder="Exact medication name"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Dosage *
                  </label>
                  <input
                    type="text"
                    required
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    placeholder="e.g. 25 mg"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Frequency *
                  </label>
                  <input
                    type="text"
                    required
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value)}
                    placeholder="e.g. Twice daily"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Duration *
                  </label>
                  <input
                    type="text"
                    required
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="e.g. 10 days"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Special Instructions
                </label>
                <textarea
                  rows={2}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Signed Prescription Attachment (PDF or image, optional)
                </label>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setRxFile(e.target.files?.[0] ?? null)}
                  className="text-xs text-[#876A55] dark:text-[#C5A58C]"
                />
              </div>
            </>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-50 cursor-pointer transition-colors"
            >
              {saving
                ? 'Saving...'
                : mode === 'consultations'
                  ? 'Save Consultation'
                  : 'Issue Prescription'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-3 py-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* List Section */}
      <div className="earthy-card rounded-3xl p-6">
        {loading ? (
          <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">Loading {mode}...</p>
        ) : mode === 'consultations' ? (
          consultations.length === 0 ? (
            <div className="p-8 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl text-center">
              <Stethoscope className="w-8 h-8 text-[#A95025]/45 dark:text-[#E9B78F]/45 mx-auto" />
              <p className="mt-2 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3]">
                No consultations recorded yet
              </p>
              <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C]">
                Record structured findings from any authorized patient chart or appointment.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
              {consultations.map((c) => (
                <div key={c.id} className="py-5 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                        {c.consultationDate}
                      </span>
                      <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-sm font-semibold text-[#A95025] dark:text-[#E9B78F]">
                        {c.petName} ({c.petSpecies})
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#788653] dark:text-[#A1AD75]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Immutable Record
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenPatientChart(c.petId)}
                        className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                      >
                        Open Chart
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                    Diagnosis: {c.diagnosis}
                  </p>
                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                    <strong className="text-[#60351F] dark:text-[#FFF1E3]">Observations:</strong>{' '}
                    {c.clinicalObservations}
                  </p>
                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                    <strong className="text-[#60351F] dark:text-[#FFF1E3]">Treatment Plan:</strong>{' '}
                    {c.treatmentPlan}
                  </p>
                  {c.attachedDocuments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {c.attachedDocuments.map((doc, idx) => (
                        <a
                          key={idx}
                          href={doc.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025]"
                        >
                          <FileText className="w-3 h-3" />
                          {doc.documentName}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                  {c.notes.length > 0 && (
                    <div className="p-3.5 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl space-y-1">
                      <p className="text-[11px] font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                        Clinical Addenda
                      </p>
                      {c.notes.map((n) => (
                        <p key={n.id} className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                          <span className="font-mono text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                            {new Date(n.createdAt).toLocaleDateString()}:
                          </span>{' '}
                          {n.noteText}
                        </p>
                      ))}
                    </div>
                  )}
                  {addendumConsultId === c.id ? (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={addendumText}
                        onChange={(e) => setAddendumText(e.target.value)}
                        placeholder="Append follow-up observation..."
                        className="flex-1 px-3.5 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3]"
                      />
                      <button
                        type="button"
                        disabled={saving || !addendumText.trim()}
                        onClick={() => handleAppendNote(c.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
                      >
                        Append
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddendumConsultId(null);
                          setAddendumText('');
                        }}
                        className="px-2.5 py-2 text-xs text-[#876A55] dark:text-[#C5A58C] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddendumConsultId(c.id)}
                      className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                    >
                      + Append Clinical Addendum
                    </button>
                  )}
                </div>
              ))}
            </div>
          )
        ) : prescriptions.length === 0 ? (
          <div className="p-8 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl text-center">
            <Pill className="w-8 h-8 text-[#A95025]/45 dark:text-[#E9B78F]/45 mx-auto" />
            <p className="mt-2 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3]">
              No prescriptions issued yet
            </p>
            <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C]">
              Create a prescription for any authorized patient above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
            {prescriptions.map((rx) => (
              <div
                key={rx.id}
                className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {rx.medicationName}
                    </p>
                    <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
                      {rx.petName} ({rx.petSpecies})
                    </span>
                    {rx.consultationId && (
                      <span className="text-xs font-medium text-[#788653] dark:text-[#A1AD75]">
                        · Consultation Linked
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C]">
                    {rx.dosage} · {rx.frequency} · {rx.duration}
                  </p>
                  {rx.specialInstructions && (
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                      {rx.specialInstructions}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                    {new Date(rx.prescribedAt).toLocaleDateString()}
                  </span>
                  {rx.documentSignedUrl && (
                    <a
                      href={rx.documentSignedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
                    >
                      <span>{rx.documentName || 'Attachment'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenPatientChart(rx.petId)}
                    className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                  >
                    Patient Chart
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
