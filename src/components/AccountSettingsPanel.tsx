import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Layers, RefreshCw, ShieldAlert, Stethoscope } from 'lucide-react';
import { getRoleLabel, useAuth } from '../context/AuthContext';
import { auth, extractErrorMessage } from '../lib/firebase';
import { updateFirestoreProfile } from '../lib/firestore-service';
import { completeProfileSettingsUpdate, submitVetRoleRequest } from '../lib/vetPortalApi';

export function PhaseModuleNotice({
  title,
  description,
  databaseModel,
}: {
  title: string;
  description: string;
  databaseModel: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
      <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
        <Layers className="w-4 h-4" />
        <span>Phase 2 Module · Schema Ready</span>
      </div>
      <h2 className="mt-3 font-display text-2xl font-bold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-2xl">{description}</p>
      <div className="mt-6 pt-5 border-t border-slate-200/80 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
        <span>Data Collection: <strong className="font-mono text-slate-800">{databaseModel}</strong></span>
        <span aria-hidden="true">·</span>
        <span>Phase 1 Authentication &amp; Role Guard Active</span>
      </div>
    </div>
  );
}

export function AccountSettingsPanel() {
  const { profile, refreshProfile, switchActiveRole } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const vetIntent = searchParams.get('intent') === 'vet-onboarding';
  const user = profile?.user;
  const existingVetRequest = profile?.pendingVetRoleRequest ?? null;
  const approvedRoles =
    user?.approvedRoles && user.approvedRoles.length > 0
      ? user.approvedRoles
      : user
        ? [user.role]
        : [];
  const hasVetWorkspace = approvedRoles.includes('veterinarian');
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [openingVetPortal, setOpeningVetPortal] = useState(false);

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredLocale, setPreferredLocale] = useState(user?.preferredLocale ?? 'en');
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Veterinarian onboarding / role-change request state for existing non-vet users
  const [showVetForm, setShowVetForm] = useState(
    vetIntent || existingVetRequest?.status === 'pending',
  );
  const [vetFullName, setVetFullName] = useState(
    existingVetRequest?.fullName ?? user?.fullName ?? '',
  );
  const [vetPhone, setVetPhone] = useState(existingVetRequest?.phone ?? user?.phone ?? '');
  const [qualification, setQualification] = useState(existingVetRequest?.qualification ?? '');
  const [specialization, setSpecialization] = useState(
    existingVetRequest?.specialization ?? 'General Companion Medicine',
  );
  const [yearsExperience, setYearsExperience] = useState(
    existingVetRequest ? String(existingVetRequest.yearsExperience) : '0',
  );
  const [licenseNumber, setLicenseNumber] = useState(existingVetRequest?.licenseNumber ?? '');
  const [clinicName, setClinicName] = useState(existingVetRequest?.clinicName ?? '');
  const [clinicAddress, setClinicAddress] = useState(existingVetRequest?.clinicAddress ?? '');
  const [city, setCity] = useState(existingVetRequest?.city ?? '');
  const [bio, setBio] = useState(existingVetRequest?.bio ?? '');
  const [submittingVetReq, setSubmittingVetReq] = useState(false);
  const [vetReqSuccess, setVetReqSuccess] = useState<string | null>(null);
  const [vetReqError, setVetReqError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone ?? '');
      setPreferredLocale(user.preferredLocale || 'en');
    }
  }, [user]);

  useEffect(() => {
    if (vetIntent) {
      setShowVetForm(true);
    }
  }, [vetIntent]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMessage(null);
    if (!auth.currentUser) {
      setError('You must be signed in to update settings.');
      return;
    }
    setSaving(true);
    try {
      await completeProfileSettingsUpdate({
        fullName,
        phone,
        preferredLocale,
      });
      void updateFirestoreProfile(auth.currentUser, {
        fullName,
        phone,
        preferredLocale,
      }).catch(() => null);
      await refreshProfile();
      setSavedMessage('Account settings saved to the PetOo database.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Save failed.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitVetRequest = async (e: FormEvent) => {
    e.preventDefault();
    setVetReqError(null);
    setVetReqSuccess(null);

    if (vetFullName.trim().length < 2) {
      setVetReqError('Please enter your full professional name.');
      return;
    }
    if (!licenseNumber.trim() || !clinicName.trim()) {
      setVetReqError('Veterinary license number and clinic/workplace name are required.');
      return;
    }

    setSubmittingVetReq(true);
    try {
      await submitVetRoleRequest({
        fullName: vetFullName.trim(),
        phone: vetPhone.trim() || null,
        qualification: qualification.trim() || null,
        specialization: specialization.trim() || 'General Companion Medicine',
        yearsExperience: Math.max(0, Math.round(Number(yearsExperience || 0))),
        licenseNumber: licenseNumber.trim(),
        clinicName: clinicName.trim(),
        clinicAddress: clinicAddress.trim() || null,
        city: city.trim() || null,
        bio: bio.trim() || null,
      });
      await refreshProfile();
      setVetReqSuccess(
        'Your Veterinarian onboarding request has been submitted for administrator review. Your existing account records remain preserved.',
      );
    } catch (err) {
      setVetReqError(extractErrorMessage(err, 'Unable to submit veterinarian onboarding request.'));
    } finally {
      setSubmittingVetReq(false);
    }
  };

  const handleRefreshApprovalStatus = async () => {
    setRefreshingStatus(true);
    setVetReqError(null);
    try {
      await refreshProfile();
    } catch (err) {
      setVetReqError(extractErrorMessage(err, 'Unable to refresh approval status.'));
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleOpenVetPortal = async () => {
    setOpeningVetPortal(true);
    setVetReqError(null);
    try {
      await switchActiveRole('veterinarian');
      navigate('/dashboard/vet', { replace: true });
    } catch (err) {
      setVetReqError(extractErrorMessage(err, 'Unable to open Veterinarian Portal.'));
    } finally {
      setOpeningVetPortal(false);
    }
  };

  const canRequestVetOnboarding = Boolean(
    user && (user.role === 'pet_owner' || user.role === 'business_owner') && !hasVetWorkspace,
  );

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Account &amp; Profile Settings
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Personal details below are stored in PetOo’s authoritative PostgreSQL database, linked to your Firebase UID.
        </p>

        <form onSubmit={handleSave} className="mt-6 space-y-4 max-w-xl">
          <div>
            <label htmlFor="settings-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              id="settings-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Phone Number (optional)
              </label>
              <input
                id="settings-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 555 010 9988"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="settings-locale" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Preferred Language
              </label>
              <select
                id="settings-locale"
                value={preferredLocale}
                onChange={(e) => setPreferredLocale(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="en">English (en)</option>
                <option value="es">Spanish (es)</option>
                <option value="fr">French (fr)</option>
              </select>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          {savedMessage && (
            <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedMessage}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>

      {user && hasVetWorkspace && user.role !== 'veterinarian' && (
        <div className="bg-white dark:bg-[#111827] border border-teal-200 dark:border-teal-800 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Veterinarian Portal Access Approved
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Your Veterinarian role is active alongside your {getRoleLabel(user.role)} workspace. All existing pet records remain preserved.
              </p>
              {vetReqError && (
                <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-400">
                  {vetReqError}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={openingVetPortal}
            onClick={handleOpenVetPortal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{openingVetPortal ? 'Opening...' : 'Open Veterinarian Portal'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {canRequestVetOnboarding && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Veterinarian Portal Onboarding
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Licensed veterinary professional? Request a role upgrade to access the Veterinarian Portal. Your existing pet records remain preserved.
                </p>
              </div>
            </div>

            {!showVetForm && (
              <button
                type="button"
                onClick={() => setShowVetForm(true)}
                className="px-4 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 shrink-0 cursor-pointer"
              >
                {existingVetRequest?.status === 'pending' ? 'Edit Request' : 'Request Veterinarian Access'}
              </button>
            )}
          </div>

          {existingVetRequest?.status === 'pending' && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <p className="font-semibold">Veterinarian Role Request Pending Review</p>
                  <p className="mt-0.5">
                    License <strong>{existingVetRequest.licenseNumber}</strong> · Clinic{' '}
                    <strong>{existingVetRequest.clinicName}</strong>. An administrator will review your credentials shortly.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={refreshingStatus}
                onClick={handleRefreshApprovalStatus}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-amber-900 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                <span>{refreshingStatus ? 'Checking...' : 'Check Approval Status'}</span>
              </button>
            </div>
          )}

          {existingVetRequest?.status === 'rejected' && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-900">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              <div>
                <p className="font-semibold">Previous Veterinarian Request Declined</p>
                <p className="mt-0.5">
                  {existingVetRequest.reviewNotes || 'Please update your veterinary license and clinic credentials and resubmit.'}
                </p>
              </div>
            </div>
          )}

          {showVetForm && (
            <form onSubmit={handleSubmitVetRequest} className="pt-2 space-y-4 max-w-2xl border-t border-slate-100 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <input
                  type="text"
                  required
                  value={vetFullName}
                  onChange={(e) => setVetFullName(e.target.value)}
                  placeholder="Full Professional Name"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="tel"
                  value={vetPhone}
                  onChange={(e) => setVetPhone(e.target.value)}
                  placeholder="Clinic / Work Phone"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="text"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="Qualification (e.g. DVM, BVSc)"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="Specialization"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="Veterinary Registration / License #"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={yearsExperience}
                  onChange={(e) => setYearsExperience(e.target.value)}
                  placeholder="Years of Experience"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  placeholder="Clinic or Hospital Name"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <input
                type="text"
                value={clinicAddress}
                onChange={(e) => setClinicAddress(e.target.value)}
                placeholder="Clinic Street Address"
                className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Brief clinical background or notes for the administrator..."
                className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />

              {vetReqError && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {vetReqError}
                </p>
              )}

              {vetReqSuccess && (
                <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{vetReqSuccess}</span>
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={submittingVetReq}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {submittingVetReq
                    ? 'Submitting Request...'
                    : existingVetRequest?.status === 'pending'
                      ? 'Update Onboarding Request'
                      : 'Submit Veterinarian Onboarding Request'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowVetForm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Collapse
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Identity &amp; Security Metadata
        </h3>
        <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Active Workspace Role (Database-Enforced)</dt>
            <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
              {user ? getRoleLabel(user.role) : '—'}
              {approvedRoles.length > 1 && (
                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Approved Workspaces: {approvedRoles.map(getRoleLabel).join(', ')}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Email Verification</dt>
            <dd className="mt-1 font-medium text-emerald-700 dark:text-emerald-400">
              {user?.emailVerified ? 'Verified' : 'Pending'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Firebase UID Reference</dt>
            <dd className="mt-1 font-mono text-xs text-slate-700 dark:text-slate-300 break-all">
              {user?.firebaseUid}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Database Record ID</dt>
            <dd className="mt-1 font-mono text-xs text-slate-700 dark:text-slate-300 break-all">
              {user?.id}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
