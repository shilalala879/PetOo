import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ExternalLink,
  FileHeart,
  Pill,
  Plus,
  Scale,
  ShieldCheck,
  ShieldOff,
  Stethoscope,
  Syringe,
  UserCheck,
} from 'lucide-react';
import {
  createOwnerHealthObservation,
  createOwnerWeightLog,
  fetchOwnerHealthOverview,
  fetchOwnerPatientAccessGrants,
  fetchVerifiedVetDirectory,
  grantOwnerPatientAccess,
  revokeOwnerPatientAccess,
  syncOwnerPetsToPostgres,
} from '../../lib/vetPortalApi';
import { extractErrorMessage } from '../../lib/firebase';
import type {
  OwnerHealthOverviewResponse,
  PatientAccessGrantItem,
  PetRecord,
  VetPortalProfile,
} from '../../types/petoo';

const INPUT_CLASS =
  'px-3 py-2 text-sm bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg text-[#29243D] dark:text-[#F6F3FF] placeholder-[#77718B] dark:placeholder-[#AAA5C1] focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8]';

const MODAL_INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-white dark:bg-[#201C35] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg text-[#29243D] dark:text-[#F6F3FF] focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8]';

export function OwnerHealthRecordsSection({
  pets,
  onAddPetFirst,
}: {
  pets: PetRecord[];
  onAddPetFirst: () => void;
}) {
  const [selectedPetId, setSelectedPetId] = useState<string>('all');
  const [overview, setOverview] = useState<OwnerHealthOverviewResponse | null>(null);
  const [grants, setGrants] = useState<PatientAccessGrantItem[]>([]);
  const [verifiedVets, setVerifiedVets] = useState<VetPortalProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showObsForm, setShowObsForm] = useState(false);
  const [obsPetId, setObsPetId] = useState('');
  const [obsType, setObsType] = useState('Symptom Observation');
  const [obsTitle, setObsTitle] = useState('');
  const [obsDetails, setObsDetails] = useState('');

  const [showWeightForm, setShowWeightForm] = useState(false);
  const [weightPetId, setWeightPetId] = useState('');
  const [weightLabel, setWeightLabel] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [weightNotes, setWeightNotes] = useState('');

  const [consentPetId, setConsentPetId] = useState('');
  const [consentVetId, setConsentVetId] = useState('');
  const [consentScope, setConsentScope] = useState<'full_history' | 'appointment_limited'>(
    'full_history',
  );
  const [saving, setSaving] = useState(false);

  const loadHealthData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (pets.length > 0) {
        await syncOwnerPetsToPostgres(pets);
      }
      const [ovRes, grantRes, vetsRes] = await Promise.all([
        fetchOwnerHealthOverview(selectedPetId),
        fetchOwnerPatientAccessGrants(),
        fetchVerifiedVetDirectory(),
      ]);
      setOverview(ovRes);
      setGrants(grantRes.grants);
      setVerifiedVets(vetsRes.veterinarians);
      if (pets.length > 0) {
        setObsPetId((prev) => prev || pets[0].id);
        setWeightPetId((prev) => prev || pets[0].id);
        setConsentPetId((prev) => prev || pets[0].id);
      }
      if (vetsRes.veterinarians.length > 0) {
        setConsentVetId((prev) => prev || vetsRes.veterinarians[0].id);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load pet health records.'));
    } finally {
      setLoading(false);
    }
  }, [pets, selectedPetId]);

  useEffect(() => {
    loadHealthData();
  }, [loadHealthData]);

  const handleSaveObservation = async (e: FormEvent) => {
    e.preventDefault();
    if (!obsPetId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await createOwnerHealthObservation({
        petId: obsPetId,
        recordType: obsType,
        title: obsTitle.trim(),
        treatmentNotes: obsDetails.trim() || null,
      });
      setObsTitle('');
      setObsDetails('');
      setShowObsForm(false);
      setNotice('Owner health observation recorded.');
      await loadHealthData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save health observation.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWeight = async (e: FormEvent) => {
    e.preventDefault();
    if (!weightPetId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await createOwnerWeightLog({
        petId: weightPetId,
        weightLabel: weightLabel.trim(),
        weightKg: weightKg.trim() || null,
        notes: weightNotes.trim() || null,
      });
      setWeightLabel('');
      setWeightKg('');
      setWeightNotes('');
      setShowWeightForm(false);
      setNotice('Weight entry added to pet history.');
      await loadHealthData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save weight entry.'));
    } finally {
      setSaving(false);
    }
  };

  const handleGrantConsent = async (e: FormEvent) => {
    e.preventDefault();
    if (!consentPetId || !consentVetId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await grantOwnerPatientAccess({
        petId: consentPetId,
        veterinarianProfileId: consentVetId,
        accessScope: consentScope,
      });
      setNotice('Veterinarian record access authorized.');
      await loadHealthData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to authorize veterinarian access.'));
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeConsent = async (petId: string, vetProfileId: string) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await revokeOwnerPatientAccess(petId, vetProfileId);
      setNotice('Veterinarian access revoked immediately.');
      await loadHealthData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to revoke veterinarian access.'));
    } finally {
      setSaving(false);
    }
  };

  if (pets.length === 0) {
    return (
      <div className="universe-surface rounded-2xl p-10 text-center space-y-3">
        <FileHeart className="w-10 h-10 text-[#7151D9] dark:text-[#66D9E8] mx-auto" />
        <h2 className="font-display text-xl font-semibold text-[#29243D] dark:text-[#F6F3FF]">
          Add a Pet to Track Health Records
        </h2>
        <p className="text-sm text-[#77718B] dark:text-[#AAA5C1] max-w-md mx-auto">
          Once you add your companion animal, you can track veterinary consultations, prescriptions, vaccinations, weight trends, and manage veterinarian sharing consent.
        </p>
        <button
          type="button"
          onClick={onAddPetFirst}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Your First Pet
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="universe-surface rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#29243D] dark:text-[#F6F3FF]">
            Pet Health Records &amp; Clinical Sharing
          </h2>
          <p className="mt-1 text-sm text-[#77718B] dark:text-[#AAA5C1]">
            Veterinarian-verified consultations and prescriptions appear alongside your owner-entered health observations and weight tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedPetId}
            onChange={(e) => setSelectedPetId(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="all">All Pets</option>
            {pets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.species})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowObsForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Observation
          </button>
          <button
            type="button"
            onClick={() => setShowWeightForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#29243D] dark:text-[#F6F3FF] bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg hover:border-[#7151D9] dark:hover:border-[#66D9E8] whitespace-nowrap cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 text-[#0E9AA7] dark:text-[#66D9E8]" />
            Log Weight
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-xl px-4 py-3">
          {notice}
        </p>
      )}

      {showObsForm && (
        <form
          onSubmit={handleSaveObservation}
          className="universe-surface border-[#7151D9]/50 dark:border-[#66D9E8]/50 rounded-2xl p-6 space-y-4"
        >
          <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF]">
            Log Owner-Entered Health Observation
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={obsPetId}
              onChange={(e) => setObsPetId(e.target.value)}
              className={INPUT_CLASS}
            >
              {pets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={obsType}
              onChange={(e) => setObsType(e.target.value)}
              placeholder="Category (e.g. Appetite, Coat, Mobility)"
              className={INPUT_CLASS}
            />
            <input
              type="text"
              required
              value={obsTitle}
              onChange={(e) => setObsTitle(e.target.value)}
              placeholder="Summary title *"
              className={INPUT_CLASS}
            />
          </div>
          <textarea
            rows={2}
            value={obsDetails}
            onChange={(e) => setObsDetails(e.target.value)}
            placeholder="Describe what you observed, timing, and context..."
            className={`w-full ${INPUT_CLASS}`}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-lg cursor-pointer"
            >
              Save Observation
            </button>
            <button
              type="button"
              onClick={() => setShowObsForm(false)}
              className="px-3 py-2 text-xs text-[#77718B] dark:text-[#AAA5C1] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {showWeightForm && (
        <form
          onSubmit={handleSaveWeight}
          className="universe-surface border-[#7151D9]/50 dark:border-[#66D9E8]/50 rounded-2xl p-6 space-y-4"
        >
          <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF]">
            Log Pet Weight Entry
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={weightPetId}
              onChange={(e) => setWeightPetId(e.target.value)}
              className={INPUT_CLASS}
            >
              {pets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={weightLabel}
              onChange={(e) => setWeightLabel(e.target.value)}
              placeholder="Weight (e.g. 12.4 kg / 420 g)"
              className={INPUT_CLASS}
            />
            <input
              type="text"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="Numeric kg (optional)"
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
            <input
              type="text"
              value={weightNotes}
              onChange={(e) => setWeightNotes(e.target.value)}
              placeholder="Notes (optional)"
              className={INPUT_CLASS}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-lg cursor-pointer"
            >
              Save Weight
            </button>
            <button
              type="button"
              onClick={() => setShowWeightForm(false)}
              className="px-3 py-2 text-xs text-[#77718B] dark:text-[#AAA5C1] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Veterinarian Record Access & Consent Manager */}
      <div className="universe-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#7151D9] dark:text-[#66D9E8]" />
              Veterinarian Patient Access &amp; Consent
            </h3>
            <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] mt-0.5">
              Control which verified veterinarians can view your pet&apos;s medical history. Revocation takes effect immediately.
            </p>
          </div>
        </div>

        {verifiedVets.length > 0 && (
          <form
            onSubmit={handleGrantConsent}
            className="p-4 bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-xl grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] mb-1">Pet</label>
              <select
                value={consentPetId}
                onChange={(e) => setConsentPetId(e.target.value)}
                className={MODAL_INPUT_CLASS}
              >
                {pets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] mb-1">
                Verified Veterinarian
              </label>
              <select
                value={consentVetId}
                onChange={(e) => setConsentVetId(e.target.value)}
                className={MODAL_INPUT_CLASS}
              >
                {verifiedVets.map((v) => (
                  <option key={v.id} value={v.id}>
                    Dr. {v.fullName} ({v.clinicName || v.city || 'Clinic'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] mb-1">Access Scope</label>
              <select
                value={consentScope}
                onChange={(e) =>
                  setConsentScope(e.target.value as 'full_history' | 'appointment_limited')
                }
                className={MODAL_INPUT_CLASS}
              >
                <option value="full_history">Full Medical History</option>
                <option value="appointment_limited">Appointment-Limited</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-lg whitespace-nowrap cursor-pointer"
            >
              Authorize Access
            </button>
          </form>
        )}

        {grants.filter((g) => g.isActive).length === 0 ? (
          <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
            No active veterinarian record sharing grants right now.
          </p>
        ) : (
          <div className="divide-y divide-[#DDD6FE]/60 dark:divide-[#30294B] border border-[#DDD6FE] dark:border-[#30294B] rounded-xl overflow-hidden">
            {grants
              .filter((g) => g.isActive)
              .map((g) => (
                <div
                  key={g.id}
                  className="p-3.5 bg-[#F5F2FF]/60 dark:bg-[#11101D]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                      {g.petName} &rarr; Dr. {g.vetName}
                    </p>
                    <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
                      {g.clinicName || 'Clinic'} ·{' '}
                      {g.accessScope === 'full_history'
                        ? 'Full Medical History'
                        : 'Appointment-Limited'}{' '}
                      · Granted via {g.grantedVia === 'owner_explicit' ? 'Explicit Consent' : 'Appointment'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleRevokeConsent(g.petId, g.veterinarianProfileId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    Revoke Access
                  </button>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Main Clinical vs Owner-Entered Sections */}
      {loading ? (
        <div className="universe-surface rounded-2xl p-8 text-sm text-[#77718B] dark:text-[#AAA5C1]">
          Loading synchronized pet health records...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Veterinarian Consultations */}
          <div className="universe-surface rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF] flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-[#0E9AA7] dark:text-[#66D9E8]" />
              Veterinarian-Verified Consultations
            </h3>
            {!overview || overview.consultations.length === 0 ? (
              <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
                No veterinarian consultations recorded for the selected pet yet.
              </p>
            ) : (
              <div className="space-y-3">
                {overview.consultations.map((c) => (
                  <div key={c.id} className="p-4 bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-xl space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                        {c.petName} · Dr. {c.vetName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-medium font-mono tabular-nums">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Vet Verified · {c.consultationDate}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF]">{c.diagnosis}</p>
                    <p className="text-xs text-[#29243D] dark:text-[#F6F3FF]">
                      <strong>Clinical Observations:</strong> {c.clinicalObservations}
                    </p>
                    <p className="text-xs text-[#29243D] dark:text-[#F6F3FF]">
                      <strong>Treatment Plan:</strong> {c.treatmentPlan}
                    </p>
                    {c.followUpRecommendations && (
                      <p className="text-xs text-[#0E9AA7] dark:text-[#66D9E8]">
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
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-[#7151D9] dark:text-[#66D9E8] bg-white dark:bg-[#201C35] border border-[#DDD6FE] dark:border-[#30294B] rounded-md"
                          >
                            <span>{doc.documentName}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ))}
                      </div>
                    )}
                    {c.notes.length > 0 && (
                      <div className="pt-2 border-t border-[#DDD6FE]/60 dark:border-[#30294B] space-y-1">
                        {c.notes.map((n) => (
                          <p key={n.id} className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
                            <strong>Addendum:</strong> {n.noteText}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Veterinarian Prescriptions */}
          <div className="universe-surface rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF] flex items-center gap-2">
              <Pill className="w-4 h-4 text-[#7151D9] dark:text-[#A78BFA]" />
              Veterinarian Prescriptions
            </h3>
            {!overview || overview.prescriptions.length === 0 ? (
              <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
                No prescriptions issued for the selected pet yet.
              </p>
            ) : (
              <div className="space-y-3">
                {overview.prescriptions.map((rx) => (
                  <div key={rx.id} className="p-4 bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-xl space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                        {rx.petName} · {rx.medicationName}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium font-mono tabular-nums">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Dr. {rx.vetName} · {new Date(rx.prescribedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[#29243D] dark:text-[#F6F3FF]">
                      {rx.dosage} · {rx.frequency} · {rx.duration}
                    </p>
                    {rx.specialInstructions && (
                      <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">{rx.specialInstructions}</p>
                    )}
                    {rx.documentSignedUrl && (
                      <a
                        href={rx.documentSignedUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#7151D9] dark:text-[#66D9E8] hover:underline pt-1"
                      >
                        <span>{rx.documentName || 'Download Signed Prescription'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Vaccinations & Weight History */}
          <div className="universe-surface rounded-2xl p-6 space-y-5">
            <div>
              <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF] flex items-center gap-2 mb-3">
                <Syringe className="w-4 h-4 text-[#0E9AA7] dark:text-[#66D9E8]" />
                Immunization History
              </h3>
              {!overview || overview.vaccinations.length === 0 ? (
                <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">No vaccination records logged yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {overview.vaccinations.map((v) => (
                    <div key={v.id} className="p-3 bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                          {v.petName}: {v.vaccineName}
                        </span>
                        <span
                          className={
                            v.source === 'veterinarian'
                              ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                              : 'text-amber-700 dark:text-amber-300 font-medium'
                          }
                        >
                          {v.source === 'veterinarian'
                            ? v.vetName
                              ? `Vet Verified · Dr. ${v.vetName}`
                              : 'Vet Verified'
                            : 'Owner Entered'}
                        </span>
                      </div>
                      <p className="font-mono text-[#77718B] dark:text-[#AAA5C1] mt-1 tabular-nums">
                        Given: {v.administeredDate}
                        {v.nextDueDate ? ` · Due: ${v.nextDueDate}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#DDD6FE]/60 dark:border-[#30294B]">
              <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF] flex items-center gap-2 mb-3">
                <Scale className="w-4 h-4 text-[#7151D9] dark:text-[#A78BFA]" />
                Weight History
              </h3>
              {!overview || overview.weightHistory.length === 0 ? (
                <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">No weight history logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {overview.weightHistory.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 p-2.5 bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg text-xs"
                    >
                      <span className="text-[#29243D] dark:text-[#F6F3FF]">
                        <strong>{w.petName}</strong> ·{' '}
                        <span className="font-mono tabular-nums">{w.weightLabel}</span>
                        {w.notes ? ` · ${w.notes}` : ''}
                      </span>
                      <span className="font-mono text-[#77718B] dark:text-[#AAA5C1] tabular-nums">
                        {w.recordedByRole === 'veterinarian' ? 'Vet' : 'Owner'} ·{' '}
                        {new Date(w.recordedAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Owner Observations */}
          <div className="universe-surface rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF]">
              Owner-Entered Health Observations
            </h3>
            {!overview || overview.ownerObservations.length === 0 ? (
              <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
                No owner health observations logged yet. Use &ldquo;Log Observation&rdquo; above to keep track of symptoms or wellness notes between vet visits.
              </p>
            ) : (
              <div className="space-y-2.5">
                {overview.ownerObservations.map((obs) => (
                  <div key={obs.id} className="p-3.5 bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-xl text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                        {obs.petName} · {obs.title}
                      </span>
                      <span className="text-amber-700 dark:text-amber-300 font-medium">Owner Entered</span>
                    </div>
                    <p className="text-[#77718B] dark:text-[#AAA5C1]">{obs.recordType}</p>
                    {obs.treatmentNotes && (
                      <p className="text-[#29243D] dark:text-[#F6F3FF]">{obs.treatmentNotes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
