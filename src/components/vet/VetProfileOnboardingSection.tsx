import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  FileText,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteVetCredentialDoc,
  saveVetOnboarding,
  uploadVetCredentialDoc,
  uploadVetProfilePhoto,
} from '../../lib/vetPortalApi';
import { extractErrorMessage } from '../../lib/firebase';
import { ANIMAL_CATEGORIES, type VetPortalProfile } from '../../types/petoo';

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42] transition-colors';

export function VetProfileOnboardingSection({
  vetProfile,
  onProfileUpdated,
}: {
  vetProfile: VetPortalProfile;
  onProfileUpdated: (updated: VetPortalProfile) => void;
}) {
  const [fullName, setFullName] = useState(vetProfile.fullName);
  const [email, setEmail] = useState(vetProfile.email);
  const [phone, setPhone] = useState(vetProfile.phone ?? '');
  const [qualification, setQualification] = useState(vetProfile.qualification ?? '');
  const [specialization, setSpecialization] = useState(
    vetProfile.specialization || 'General Companion Medicine',
  );
  const [yearsExperience, setYearsExperience] = useState(String(vetProfile.yearsExperience ?? 0));
  const [licenseNumber, setLicenseNumber] = useState(vetProfile.licenseNumber ?? '');
  const [clinicName, setClinicName] = useState(vetProfile.clinicName ?? '');
  const [clinicAddress, setClinicAddress] = useState(vetProfile.clinicAddress ?? '');
  const [city, setCity] = useState(vetProfile.city ?? '');
  const [bio, setBio] = useState(vetProfile.bio ?? '');
  const [consultationFeeDollars, setConsultationFeeDollars] = useState(
    vetProfile.consultationFeeCents ? (vetProfile.consultationFeeCents / 100).toFixed(2) : '',
  );
  const [supportedCategories, setSupportedCategories] = useState<string[]>(
    vetProfile.supportedCategories?.length ? vetProfile.supportedCategories : ['Dogs', 'Cats'],
  );

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docCategory, setDocCategory] = useState<'qualification' | 'license' | 'other'>('license');
  const [docName, setDocName] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleCategory = (cat: string) => {
    setSupportedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const feeNum = consultationFeeDollars.trim()
        ? Math.round(Number(consultationFeeDollars) * 100)
        : null;
      const res = await saveVetOnboarding({
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || null,
        qualification: qualification.trim() || null,
        specialization: specialization.trim(),
        yearsExperience: Math.max(0, Math.min(80, Number(yearsExperience) || 0)),
        licenseNumber: licenseNumber.trim(),
        clinicName: clinicName.trim(),
        clinicAddress: clinicAddress.trim() || null,
        city: city.trim() || null,
        bio: bio.trim() || null,
        consultationFeeCents: feeNum !== null && Number.isFinite(feeNum) ? feeNum : null,
        currency: vetProfile.currency || 'USD',
        supportedCategories:
          supportedCategories.length > 0 ? supportedCategories : ['Dogs', 'Cats'],
      });
      onProfileUpdated(res.profile);
      const revertedToPending =
        vetProfile.verificationStatus === 'verified' &&
        res.profile.verificationStatus === 'pending';
      setStatusMessage(
        revertedToPending
          ? 'Credential changes saved. Your profile has been returned to Pending status for Administrator re-verification.'
          : res.profile.verificationStatus === 'verified'
            ? 'Professional profile and clinic details updated.'
            : 'Credentials saved. Your application is queued for Administrator review.',
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save veterinarian profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await uploadVetProfilePhoto(file);
      onProfileUpdated(res.profile);
      setStatusMessage('Profile photograph uploaded securely.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to upload profile photo.'));
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleDocumentUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await uploadVetCredentialDoc(
        file,
        docCategory,
        docName.trim() || file.name,
      );
      const triggered = Boolean(res.document.reverificationTriggered);
      onProfileUpdated({
        ...vetProfile,
        verificationStatus: triggered ? 'pending' : vetProfile.verificationStatus,
        reverificationRequired: triggered ? true : vetProfile.reverificationRequired,
        documents: [res.document, ...(vetProfile.documents ?? [])],
      });
      setDocName('');
      setStatusMessage(
        triggered
          ? 'Credential document uploaded. Because a verification credential changed, your profile was queued for Administrator re-verification.'
          : 'Credential document uploaded for administrator review.',
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to upload credential document.'));
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    setError(null);
    setStatusMessage(null);
    try {
      const res = await deleteVetCredentialDoc(docId);
      onProfileUpdated({
        ...vetProfile,
        verificationStatus: res.reverificationTriggered
          ? 'pending'
          : vetProfile.verificationStatus,
        reverificationRequired: res.reverificationTriggered
          ? true
          : vetProfile.reverificationRequired,
        documents: (vetProfile.documents ?? []).filter((d) => d.id !== docId),
      });
      if (res.reverificationTriggered) {
        setStatusMessage(
          'Credential document removed. Your profile was returned to Pending status for Administrator re-verification.',
        );
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to delete document.'));
    }
  };

  const docs = vetProfile.documents ?? [];

  return (
    <div className="space-y-6">
      {/* Verification Status Summary */}
      <div className="earthy-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          {vetProfile.verificationStatus === 'verified' ? (
            <ShieldCheck className="w-6 h-6 text-[#788653] dark:text-[#A1AD75] shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert
              className={`w-6 h-6 shrink-0 mt-0.5 ${
                vetProfile.verificationStatus === 'rejected'
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-[#A95025] dark:text-[#E9B78F]'
              }`}
            />
          )}
          <div>
            <p className="text-xs font-medium text-[#876A55] dark:text-[#C5A58C]">
              Credential Verification Status
            </p>
            <h2 className="font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3] mt-0.5">
              {vetProfile.verificationStatus === 'verified'
                ? 'Verified Practitioner'
                : vetProfile.verificationStatus === 'rejected'
                  ? 'Application Rejected'
                  : vetProfile.verificationStatus === 'requires_info'
                    ? 'Additional Verification Information Requested'
                    : vetProfile.reverificationRequired
                      ? 'Pending Re-Verification'
                      : 'Pending Administrator Verification'}
            </h2>
            <p className="text-sm text-[#876A55] dark:text-[#C5A58C] mt-1">
              {vetProfile.verificationStatus === 'verified'
                ? 'Your clinic profile is visible in the PetOo verified directory and clinical tools are unlocked.'
                : vetProfile.verificationStatus === 'rejected'
                  ? vetProfile.rejectionReason ||
                    'Your credentials require updates before administrator approval.'
                  : vetProfile.verificationStatus === 'requires_info'
                    ? vetProfile.infoRequestedReason ||
                      'An administrator requested updated license or clinic documentation. Update your profile or documents below to resubmit.'
                    : 'Complete your qualification details, license number, clinic information, and verification documents below. An administrator will verify your credentials.'}
            </p>
          </div>
        </div>

        {/* Profile Photo Uploader */}
        <div className="flex items-center gap-3 shrink-0">
          {vetProfile.profilePhotoUrl ? (
            <img
              src={vetProfile.profilePhotoUrl}
              alt={vetProfile.fullName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border border-[#E8D3BF] dark:border-[#57402F]"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center text-[#A95025] dark:text-[#E9B78F] font-display font-bold text-lg">
              {vetProfile.fullName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] whitespace-nowrap cursor-pointer transition-colors">
            <Camera className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
            <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoUpload}
              disabled={uploadingPhoto}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* Onboarding & Profile Details Form */}
      <form onSubmit={handleSaveProfile} className="earthy-card rounded-3xl p-6 sm:p-8 space-y-6">
        <div>
          <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
            Professional Credentials &amp; Clinic Profile
          </h3>
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-1">
            Accurate license and clinic details are required for administrator approval. Changing your
            registration number, qualification, clinic name, or verification documents while verified
            returns your profile to Pending for re-verification.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 555 204 8810"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Professional Qualification
            </label>
            <input
              type="text"
              value={qualification}
              onChange={(e) => setQualification(e.target.value)}
              placeholder="DVM, BVSc & AH, DACVIM"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Specialization *
            </label>
            <input
              type="text"
              required
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              placeholder="Small Animal, Avian & Exotic Medicine"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Years of Experience *
            </label>
            <input
              type="number"
              required
              min={0}
              max={80}
              value={yearsExperience}
              onChange={(e) => setYearsExperience(e.target.value)}
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Veterinary Registration / License # *
            </label>
            <input
              type="text"
              required
              value={licenseNumber}
              onChange={(e) => setLicenseNumber(e.target.value)}
              placeholder="VET-90210"
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Clinic or Hospital Name *
            </label>
            <input
              type="text"
              required
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              placeholder="Greenleaf Veterinary Care"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Consultation Fee (USD)
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={consultationFeeDollars}
              onChange={(e) => setConsultationFeeDollars(e.target.value)}
              placeholder="65.00"
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Clinic Address
            </label>
            <input
              type="text"
              value={clinicAddress}
              onChange={(e) => setClinicAddress(e.target.value)}
              placeholder="410 Evergreen Way, Suite 200"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              City
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Portland"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-2">
            Supported Companion Animal Categories
          </span>
          <div className="flex flex-wrap gap-2">
            {ANIMAL_CATEGORIES.map((cat) => {
              const selected = supportedCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#A95025] dark:bg-[#D77A42] text-white border-[#A95025] dark:border-[#D77A42]'
                      : 'bg-[#F5E6D5]/65 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
            Professional Biography
          </label>
          <textarea
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Describe your clinical training, diagnostic capabilities, and species experience..."
            className={INPUT_CLASS}
          />
        </div>

        {error && (
          <p
            role="alert"
            className="text-sm text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3"
          >
            {error}
          </p>
        )}
        {statusMessage && (
          <p
            role="status"
            className="text-sm text-[#5B683E] dark:text-[#DDE5C1] bg-[#EEF2E4] dark:bg-[#272D1F] border border-[#D4DEC1] dark:border-[#495438] rounded-2xl px-4 py-3 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#788653] dark:text-[#A1AD75]" />
            <span>{statusMessage}</span>
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 whitespace-nowrap cursor-pointer transition-colors"
        >
          {saving ? 'Saving Profile...' : 'Save Credential Profile'}
        </button>
      </form>

      {/* Qualification & License Verification Documents */}
      <div className="earthy-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div>
          <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
            Qualification &amp; License Verification Documents
          </h3>
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-1">
            Upload PDF or high-resolution scans of your veterinary degree and active state/national
            license. Files are stored privately and visible only to you and PetOo administrators.
          </p>
        </div>

        <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl flex flex-col sm:flex-row sm:items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
              Document Type
            </label>
            <select
              value={docCategory}
              onChange={(e) =>
                setDocCategory(e.target.value as 'qualification' | 'license' | 'other')
              }
              className="px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl"
            >
              <option value="license">Veterinary License</option>
              <option value="qualification">Degree / Qualification</option>
              <option value="other">Other Credential</option>
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
              Document Title (optional)
            </label>
            <input
              type="text"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="e.g. State Veterinary Board License 2026"
              className="w-full px-3.5 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl"
            />
          </div>
          <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl whitespace-nowrap cursor-pointer transition-colors">
            <Upload className="w-4 h-4" />
            <span>{uploadingDoc ? 'Uploading...' : 'Upload Document'}</span>
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={handleDocumentUpload}
              disabled={uploadingDoc}
              className="sr-only"
            />
          </label>
        </div>

        {docs.length === 0 ? (
          <p className="text-sm text-[#876A55] dark:text-[#C5A58C] py-2">
            No qualification or license documents uploaded yet.
          </p>
        ) : (
          <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl overflow-hidden">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFF9F2] dark:bg-[#302016]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-[#A95025] dark:text-[#E9B78F] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#60351F] dark:text-[#FFF1E3] truncate">
                      {doc.documentName}
                    </p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] capitalize">
                      {doc.documentCategory.replace('_', ' ')} ·{' '}
                      <span className="font-mono tabular-nums">
                        {Math.round(doc.byteSize / 1024)} KB
                      </span>{' '}
                      · {new Date(doc.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={doc.signedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] whitespace-nowrap transition-colors"
                  >
                    <span>View</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(doc.id)}
                    className="p-1.5 text-[#876A55] dark:text-[#C5A58C] hover:text-red-700 dark:hover:text-red-400 rounded-lg cursor-pointer transition-colors"
                    aria-label={`Remove ${doc.documentName}`}
                  >
                    <Trash2 className="w-4 h-4" />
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
