import { useState, type FormEvent } from 'react';
import { Building2, HeartPulse, Stethoscope } from 'lucide-react';
import { useAuth, type PublicRegistrationRole } from '../context/AuthContext';
import { MARKETPLACE_CATEGORIES } from '../lib/marketplaceCategories';

export function CompleteRoleSetupCard({
  defaultRole = 'veterinarian',
}: {
  defaultRole?: PublicRegistrationRole;
}) {
  const { firebaseUser, completeRoleSelection, signOutUser, syncing } = useAuth();
  const [role, setRole] = useState<PublicRegistrationRole>(defaultRole);
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [phone, setPhone] = useState('');
  const [qualification, setQualification] = useState('');
  const [yearsExperience, setYearsExperience] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [specialization, setSpecialization] = useState('General Companion Medicine');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState<string>(MARKETPLACE_CATEGORIES[0]);
  const [city, setCity] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if ((fullName.trim() || firebaseUser?.displayName || '').length < 2) {
      setError('Please enter your full name.');
      return;
    }

    try {
      await completeRoleSelection({
        fullName: fullName.trim() || firebaseUser?.displayName || undefined,
        requestedRole: role,
        mode: 'register',
        phone: phone.trim() || undefined,
        city: city.trim() || undefined,
        ...(role === 'veterinarian'
          ? {
              qualification: qualification.trim() || undefined,
              yearsExperience: yearsExperience ? Math.round(Number(yearsExperience)) : undefined,
              clinicName: clinicName.trim() || undefined,
              clinicAddress: clinicAddress.trim() || undefined,
              licenseNumber: licenseNumber.trim() || undefined,
              specialization: specialization.trim() || undefined,
            }
          : {}),
        ...(role === 'business_owner'
          ? {
              businessName: businessName.trim() || undefined,
              businessType: businessType.trim() || undefined,
            }
          : {}),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your role selection.');
    }
  };

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 w-full max-w-lg">
      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
        Complete Your PetOo Account Setup
      </h2>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
        Signed in as <strong className="text-slate-900 dark:text-slate-100">{firebaseUser?.email}</strong>.
        Choose your account role to initialize your workspace.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {[
            { id: 'pet_owner' as const, label: 'Pet Owner', sub: 'Pets & smart care', icon: HeartPulse },
            { id: 'veterinarian' as const, label: 'Veterinarian', sub: 'Clinic & patients', icon: Stethoscope },
            { id: 'business_owner' as const, label: 'Pet Business', sub: 'Services & staff', icon: Building2 },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = role === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRole(opt.id)}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-teal-700 bg-teal-50/70 dark:bg-teal-950/40'
                    : 'border-slate-200 dark:border-slate-700 bg-[#FAFBF9] dark:bg-[#0B1120]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500'}`} />
                <span className="mt-2 block text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {opt.label}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{opt.sub}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full Name"
            className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone (optional)"
            className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>

        {role === 'veterinarian' && (
          <div className="p-3.5 bg-[#F2F6F3] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2.5">
            <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
              Veterinarian Profile (Starts Pending Admin Verification)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                placeholder="Qualification (e.g. DVM, BVSc)"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="Specialization"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                placeholder="Clinic / Hospital Name"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="Registration / License #"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                min={0}
                max={80}
                value={yearsExperience}
                onChange={(e) => setYearsExperience(e.target.value)}
                placeholder="Years of Experience"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <input
              type="text"
              value={clinicAddress}
              onChange={(e) => setClinicAddress(e.target.value)}
              placeholder="Clinic Street Address (optional)"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
        )}

        {role === 'business_owner' && (
          <div className="p-3.5 bg-[#F2F6F3] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Business Name"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {MARKETPLACE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Sign Out
          </button>
          <button
            type="submit"
            disabled={syncing}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
          >
            {syncing ? 'Saving Role...' : 'Complete Setup & Open Portal'}
          </button>
        </div>
      </form>
    </div>
  );
}
