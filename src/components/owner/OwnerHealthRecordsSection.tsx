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
  'px-3 py-2 text-sm bg-[#F5E6D5]/60 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55]/75 dark:placeholder-[#C5A58C]/70 focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

const MODAL_INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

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
      <div className="earthy-card rounded-3xl p-10 text-center space-y-3 max-w-xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] text-[#A95025] dark:text-[#E9B78F] flex items-center justify-center mx-auto">
          <FileHeart className="w-6 h-6" />
        </div>
        <h2 className="font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
          Add a Pet to Track Health Records
        </h2>
        <p className="text-sm text-[#876A55] dark:text-[#C5A58C] max-w-md mx-auto">
          Once you add your companion animal, you can track veterinary consultations, prescriptions,
          vaccinations, weight trends, and manage veterinarian sharing consent.
        </p>
        <button
          type="button"
          onClick={onAddPetFirst}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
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
      <div className="earthy-card rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
            Medical &amp; Wellness History
          </p>
          <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
            Pet Health Records &amp; Clinical Sharing
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Veterinarian-verified consultations and prescriptions appear alongside your
            owner-entered health observations and weight tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter health records by pet"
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Observation
          </button>
          <button
            type="button"
            onClick={() => setShowWeightForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Scale className="w-3.5 h-3.5 text-[#788653] dark:text-[#A1AD75]" />
            Log Weight
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="text-sm text-[#49542F] dark:text-[#D4DFB4] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/35 dark:border-[#A1AD75]/40 rounded-xl px-4 py-3"
        >
          {notice}
        </p>
      )}

      {showObsForm && (
        <form
          onSubmit={handleSaveObservation}
          className="earthy-card border-[#A95025]/55 dark:border-[#D77A42]/55 rounded-2xl p-6 space-y-4"
        >
          <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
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
              className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
            >
              Save Observation
            </button>
            <button
              type="button"
              onClick={() => setShowObsForm(false)}
              className="px-3 py-2 text-xs font-semibold text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {showWeightForm && (
        <form
          onSubmit={handleSaveWeight}
          className="earthy-card border-[#A95025]/55 dark:border-[#D77A42]/55 rounded-2xl p-6 space-y-4"
        >
          <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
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
              className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
            >
              Save Weight
            </button>
            <button
              type="button"
              onClick={() => setShowWeightForm(false)}
              className="px-3 py-2 text-xs font-semibold text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Veterinarian Record Access & Consent Manager */}
      <div className="earthy-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
              Veterinarian Patient Access &amp; Consent
            </h3>
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
              Control which verified veterinarians can view your pet&apos;s medical history.
              Revocation takes effect immediately.
            </p>
          </div>
        </div>

        {verifiedVets.length > 0 && (
          <form
            onSubmit={handleGrantConsent}
            className="p-4 bg-[#F5E6D5]/60 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Pet
              </label>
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
              <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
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
              <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Access Scope
              </label>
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
              className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl whitespace-nowrap cursor-pointer transition-colors"
            >
              Authorize Access
            </button>
          </form>
        )}

        {grants.filter((g) => g.isActive).length === 0 ? (
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
            No active veterinarian record sharing grants right now.
          </p>
        ) : (
          <div className="divide-y divide-[#E8D3BF]/70 dark:divide-[#57402F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl overflow-hidden">
            {grants
              .filter((g) => g.isActive)
              .map((g) => (
                <div
                  key={g.id}
                  className="p-3.5 bg-[#F5E6D5]/45 dark:bg-[#21150F]/75 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {g.petName} &rarr; Dr. {g.vetName}
                    </p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    Revoke Access
                  </button>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Main Clinical vs Owner-Entered Bento Grid */}
      {loading ? (
        <div className="earthy-card rounded-2xl p-8 text-sm font-mono text-[#876A55] dark:text-[#C5A58C]">
          Loading synchronized pet health records...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Veterinarian Consultations */}
          <div className="earthy-card rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
              Veterinarian-Verified Consultations
            </h3>
            {!overview || overview.consultations.length === 0 ? (
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                No veterinarian consultations recorded for the selected pet yet.
              </p>
            ) : (
              <div className="space-y-3">
                {overview.consultations.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                        {c.petName} · Dr. {c.vetName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#788653] dark:text-[#A1AD75] font-semibold font-mono tabular-nums">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Vet Verified · {c.consultationDate}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#60351F] dark:text-[#FFF1E3]">{c.diagnosis}</p>
                    <p className="text-xs text-[#60351F] dark:text-[#FFF1E3]">
                      <strong>Clinical Observations:</strong> {c.clinicalObservations}
                    </p>
                    <p className="text-xs text-[#60351F] dark:text-[#FFF1E3]">
                      <strong>Treatment Plan:</strong> {c.treatmentPlan}
                    </p>
                    {c.followUpRecommendations && (
                      <p className="text-xs text-[#788653] dark:text-[#A1AD75]">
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
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-lg hover:border-[#A95025]"
                          >
                            <span>{doc.documentName}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ))}
                      </div>
                    )}
                    {c.notes.length > 0 && (
                      <div className="pt-2 border-t border-[#E8D3BF]/70 dark:border-[#57402F] space-y-1">
                        {c.notes.map((n) => (
                          <p key={n.id} className="text-xs text-[#876A55] dark:text-[#C5A58C]">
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
          <div className="earthy-card rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-2">
              <Pill className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
              Veterinarian Prescriptions
            </h3>
            {!overview || overview.prescriptions.length === 0 ? (
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                No prescriptions issued for the selected pet yet.
              </p>
            ) : (
              <div className="space-y-3">
                {overview.prescriptions.map((rx) => (
                  <div
                    key={rx.id}
                    className="p-4 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                        {rx.petName} · {rx.medicationName}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[#788653] dark:text-[#A1AD75] font-semibold font-mono tabular-nums">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Dr. {rx.vetName} · {new Date(rx.prescribedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                      {rx.dosage} · {rx.frequency} · {rx.duration}
                    </p>
                    {rx.specialInstructions && (
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">{rx.specialInstructions}</p>
                    )}
                    {rx.documentSignedUrl && (
                      <a
                        href={rx.documentSignedUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline pt-1"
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
          <div className="earthy-card rounded-2xl p-6 space-y-5">
            <div>
              <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-2 mb-3">
                <Syringe className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
                Immunization History
              </h3>
              {!overview || overview.vaccinations.length === 0 ? (
                <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">No vaccination records logged yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {overview.vaccinations.map((v) => (
                    <div
                      key={v.id}
                      className="p-3 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          {v.petName}: {v.vaccineName}
                        </span>
                        <span
                          className={
                            v.source === 'veterinarian'
                              ? 'text-[#788653] dark:text-[#A1AD75] font-semibold'
                              : 'text-[#A95025] dark:text-[#E9B78F] font-semibold'
                          }
                        >
                          {v.source === 'veterinarian'
                            ? v.vetName
                              ? `Vet Verified · Dr. ${v.vetName}`
                              : 'Vet Verified'
                            : 'Owner Entered'}
                        </span>
                      </div>
                      <p className="font-mono text-[#876A55] dark:text-[#C5A58C] mt-1 tabular-nums">
                        Given: {v.administeredDate}
                        {v.nextDueDate ? ` · Due: ${v.nextDueDate}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E8D3BF] dark:border-[#57402F]">
              <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-2 mb-3">
                <Scale className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
                Weight History
              </h3>
              {!overview || overview.weightHistory.length === 0 ? (
                <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">No weight history logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {overview.weightHistory.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 p-2.5 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-xs"
                    >
                      <span className="text-[#60351F] dark:text-[#FFF1E3]">
                        <strong>{w.petName}</strong> ·{' '}
                        <span className="font-mono tabular-nums">{w.weightLabel}</span>
                        {w.notes ? ` · ${w.notes}` : ''}
                      </span>
                      <span className="font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums shrink-0">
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
          <div className="earthy-card rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
              Owner-Entered Health Observations
            </h3>
            {!overview || overview.ownerObservations.length === 0 ? (
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                No owner health observations logged yet. Use &ldquo;Log Observation&rdquo; above to
                keep track of symptoms or wellness notes between vet visits.
              </p>
            ) : (
              <div className="space-y-2.5">
                {overview.ownerObservations.map((obs) => (
                  <div
                    key={obs.id}
                    className="p-3.5 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                        {obs.petName} · {obs.title}
                      </span>
                      <span className="text-[#A95025] dark:text-[#E9B78F] font-semibold">
                        Owner Entered
                      </span>
                    </div>
                    <p className="text-[#876A55] dark:text-[#C5A58C]">{obs.recordType}</p>
                    {obs.treatmentNotes && (
                      <p className="text-[#60351F] dark:text-[#FFF1E3]">{obs.treatmentNotes}</p>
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
