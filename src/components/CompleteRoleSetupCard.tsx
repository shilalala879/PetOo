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
    <div className="earthy-glass rounded-3xl p-6 sm:p-8 w-full max-w-lg">
      <h2 className="font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
        Complete Your PetOo Account Setup
      </h2>
      <p className="mt-1.5 text-sm text-[#876A55] dark:text-[#C5A58C]">
        Signed in as <strong className="text-[#60351F] dark:text-[#FFF1E3]">{firebaseUser?.email}</strong>.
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
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#A95025] dark:border-[#D77A42] bg-[#F0DCC8] dark:bg-[#402B1E]'
                    : 'border-[#E8D3BF] dark:border-[#57402F] bg-[#FFF9F2] dark:bg-[#21150F] hover:border-[#A95025]/45'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#A95025] dark:text-[#E9B78F]' : 'text-[#876A55] dark:text-[#C5A58C]'}`} />
                <span className="mt-2 block text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                  {opt.label}
                </span>
                <span className="block text-xs text-[#876A55] dark:text-[#C5A58C]">{opt.sub}</span>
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
            className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3]"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone (optional)"
            className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3]"
          />
        </div>

        {role === 'veterinarian' && (
          <div className="p-3.5 bg-[#F0DCC8]/65 dark:bg-[#402B1E]/65 border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-2.5">
            <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
              Veterinarian Profile (Starts Pending Admin Verification)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                placeholder="Qualification (e.g. DVM, BVSc)"
                className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
              />
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="Specialization"
                className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
              />
              <input
                type="text"
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                placeholder="Clinic / Hospital Name"
                className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
              />
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="Registration / License #"
                className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
              />
              <input
                type="number"
                min={0}
                max={80}
                value={yearsExperience}
                onChange={(e) => setYearsExperience(e.target.value)}
                placeholder="Years of Experience"
                className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
              />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
              />
            </div>
            <input
              type="text"
              value={clinicAddress}
              onChange={(e) => setClinicAddress(e.target.value)}
              placeholder="Clinic Street Address (optional)"
              className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
            />
          </div>
        )}

        {role === 'business_owner' && (
          <div className="p-3.5 bg-[#F0DCC8]/65 dark:bg-[#402B1E]/65 border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Business Name"
                className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
              />
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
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
              className="w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="px-4 py-2 text-xs font-semibold border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer"
          >
            Sign Out
          </button>
          <button
            type="submit"
            disabled={syncing}
            className="px-5 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 cursor-pointer"
          >
            {syncing ? 'Saving Role...' : 'Complete Setup & Open Portal'}
          </button>
        </div>
      </form>
    </div>
  );
}
