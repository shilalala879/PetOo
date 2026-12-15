import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Eye,
  EyeOff,
  HeartPulse,
  Lock,
  Mail,
  Stethoscope,
  User,
} from 'lucide-react';
import { PetOoWordmark } from '../components/BrandMark';
import { CompleteRoleSetupCard } from '../components/CompleteRoleSetupCard';
import {
  getRoleDashboardPath,
  getRoleLabel,
  useAuth,
  type PublicRegistrationRole,
} from '../context/AuthContext';
import { mapFirebaseAuthError, registerWithEmail, signInWithGoogle } from '../lib/firebase';
import { MARKETPLACE_CATEGORIES } from '../lib/marketplaceCategories';

function parseInitialRoleParam(raw: string | null): PublicRegistrationRole {
  const normalized = (raw ?? '').trim().toLowerCase();
  if (normalized === 'veterinarian' || normalized === 'vet') return 'veterinarian';
  if (normalized === 'business_owner' || normalized === 'business') return 'business_owner';
  return 'pet_owner';
}

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole = parseInitialRoleParam(searchParams.get('role'));

  const {
    firebaseUser,
    profile,
    loading,
    error: authError,
    needsRoleSelection,
    roleConflict,
    setPendingOnboardingPayload,
    clearRoleConflict,
    signOutUser,
  } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<PublicRegistrationRole>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Optional partner onboarding fields stored in PostgreSQL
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

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingEmailConflict, setExistingEmailConflict] = useState(false);

  useEffect(() => {
    if (authError && !roleConflict) {
      setError(authError);
      setSubmitting(false);
    }
    if (roleConflict) {
      setSubmitting(false);
    }
  }, [authError, roleConflict]);

  useEffect(() => {
    if (loading || roleConflict || needsRoleSelection) return;
    if (firebaseUser && profile) {
      if (!firebaseUser.emailVerified) {
        navigate('/verify-email', { replace: true });
      } else {
        navigate(getRoleDashboardPath(profile.user.role), { replace: true });
      }
    }
  }, [firebaseUser, profile, loading, roleConflict, needsRoleSelection, navigate]);

  const buildOnboardingPayload = (fallbackName?: string, emailHint?: string) => {
    const parsedYears = yearsExperience.trim() ? Number(yearsExperience) : undefined;
    const roundedYears =
      parsedYears !== undefined && Number.isFinite(parsedYears)
        ? Math.max(0, Math.min(80, Math.round(parsedYears)))
        : undefined;

    return {
      fullName: fullName.trim() || fallbackName,
      requestedRole: role,
      mode: 'register' as const,
      emailHint,
      phone: phone.trim() || undefined,
      city: city.trim() || undefined,
      ...(role === 'veterinarian'
        ? {
            qualification: qualification.trim() || undefined,
            yearsExperience: roundedYears,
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
    };
  };

  const handleEmailRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setExistingEmailConflict(false);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setSubmitting(true);
    const trimmedEmail = email.trim();
    setPendingOnboardingPayload(buildOnboardingPayload(undefined, trimmedEmail.toLowerCase()));
    try {
      await registerWithEmail(trimmedEmail, password, fullName.trim());
    } catch (err) {
      setPendingOnboardingPayload(null);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/email-already-in-use') {
        setExistingEmailConflict(true);
        setError(
          role === 'veterinarian'
            ? 'An account with this email already exists. Sign in with your existing account to keep your records intact, or submit a Veterinarian Onboarding Request from Account Settings.'
            : 'An account with this email address already exists. Please sign in instead.',
        );
      } else {
        setError(mapFirebaseAuthError(err));
      }
      setSubmitting(false);
    }
  };

  const handleGoogleRegister = async () => {
    if (submitting) return;
    setError(null);
    setExistingEmailConflict(false);
    setSubmitting(true);
    setPendingOnboardingPayload(buildOnboardingPayload());
    try {
      await signInWithGoogle();
    } catch (err) {
      setPendingOnboardingPayload(null);
      setError(mapFirebaseAuthError(err));
      setSubmitting(false);
    }
  };

  if (firebaseUser && !profile && needsRoleSelection) {
    return (
      <div className="min-h-screen bg-[#FAFBF9] flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-lg w-full mx-auto pt-4">
          <Link to="/" className="inline-flex">
            <PetOoWordmark />
          </Link>
        </div>
        <div className="my-8 mx-auto w-full flex justify-center">
          <CompleteRoleSetupCard defaultRole={role} />
        </div>
        <div className="max-w-lg w-full mx-auto text-center text-xs text-slate-500 pb-4">
          Role permissions are enforced securely by the PetOo backend database.
        </div>
      </div>
    );
  }

  if (roleConflict) {
    const onboardingTarget =
      roleConflict.existingRole === 'pet_owner'
        ? '/dashboard/owner/settings?intent=vet-onboarding'
        : roleConflict.existingRole === 'business_owner'
          ? '/dashboard/business?tab=settings&intent=vet-onboarding'
          : getRoleDashboardPath(roleConflict.existingRole);

    return (
      <div className="min-h-screen bg-[#FAFBF9] flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-lg w-full mx-auto pt-4">
          <Link to="/" className="inline-flex">
            <PetOoWordmark />
          </Link>
        </div>

        <div className="max-w-lg w-full mx-auto my-8 bg-white border border-amber-200 rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Existing Account Detected ({getRoleLabel(roleConflict.existingRole)})
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">{roleConflict.message}</p>
          <p className="text-xs text-slate-500">
            Signed in as <strong>{firebaseUser?.email}</strong>. Your existing profile and records remain untouched.
          </p>

          <div className="pt-2 flex flex-col gap-2.5">
            {(roleConflict.existingRole === 'pet_owner' ||
              roleConflict.existingRole === 'business_owner') &&
              roleConflict.requestedRole === 'veterinarian' && (
                <button
                  type="button"
                  onClick={() => {
                    clearRoleConflict();
                    navigate(onboardingTarget, { replace: true });
                  }}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  Apply for Veterinarian Onboarding (Keep Existing Pets)
                </button>
              )}

            <button
              type="button"
              onClick={() => {
                const dest = getRoleDashboardPath(roleConflict.existingRole);
                clearRoleConflict();
                navigate(dest, { replace: true });
              }}
              className="w-full py-2.5 px-4 text-sm font-semibold text-slate-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              Continue to My {getRoleLabel(roleConflict.existingRole)} Dashboard
            </button>

            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Sign out and register with a different email
            </button>
          </div>
        </div>

        <div className="max-w-lg w-full mx-auto text-center text-xs text-slate-500 pb-4">
          PetOo Account Protection
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFBF9] flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-lg w-full mx-auto pt-4">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
      </div>

      <div className="max-w-lg w-full mx-auto my-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-slate-900">Create your PetOo account</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Choose your role to initialize your dedicated workspace and database profile.
        </p>

        {/* Role Selector (strictly non-admin public roles) */}
        <div className="mt-6">
          <span className="block text-xs font-medium text-slate-700 mb-2">Select Account Role</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              {
                id: 'pet_owner' as const,
                label: 'Pet Owner',
                sub: 'Manage pets & care',
                icon: HeartPulse,
              },
              {
                id: 'veterinarian' as const,
                label: 'Veterinarian',
                sub: 'Clinic & patients',
                icon: Stethoscope,
              },
              {
                id: 'business_owner' as const,
                label: 'Pet Business',
                sub: 'Services & bookings',
                icon: Building2,
              },
            ].map((option) => {
              const Icon = option.icon;
              const selected = role === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setRole(option.id)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-teal-700 bg-teal-50/70'
                      : 'border-slate-200 bg-[#FAFBF9] hover:border-slate-300'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${selected ? 'text-teal-700' : 'text-slate-500'}`} />
                  <span className="mt-2 block text-sm font-semibold text-slate-900">
                    {option.label}
                  </span>
                  <span className="block text-xs text-slate-500">{option.sub}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGoogleRegister}
          disabled={submitting}
          className="mt-5 w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          Register with Google as {role === 'pet_owner' ? 'Pet Owner' : role === 'veterinarian' ? 'Veterinarian' : 'Pet Business'}
        </button>

        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white px-3 text-slate-500">or register with email</span>
          </div>
        </div>

        <form onSubmit={handleEmailRegister} className="space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Full Name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reg-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-medium text-slate-700 mb-1.5">
              Password (minimum 6 characters)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a secure password"
                className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {role === 'veterinarian' && (
            <div className="p-4 bg-[#F2F6F3] border border-slate-200 rounded-xl space-y-3">
              <p className="text-xs font-semibold text-teal-800">
                Veterinary Credential Details (Queued for Admin Verification)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <input
                  type="text"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="Qualification (e.g. DVM, BVSc)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="Specialization (e.g. Avian & Exotic)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <input
                  type="number"
                  min={0}
                  max={80}
                  step="any"
                  value={yearsExperience}
                  onChange={(e) => setYearsExperience(e.target.value)}
                  placeholder="Years of Experience"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  placeholder="Clinic / Hospital Name"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <input
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="Vet Registration / License #"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={clinicAddress}
                  onChange={(e) => setClinicAddress(e.target.value)}
                  placeholder="Clinic Street Address"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <p className="text-[11px] text-slate-600">
                After registration, upload your profile photo and qualification/license documents inside My Profile to complete verification.
              </p>
            </div>
          )}

          {role === 'business_owner' && (
            <div className="p-4 bg-[#F2F6F3] border border-slate-200 rounded-xl space-y-3">
              <p className="text-xs font-semibold text-teal-800">
                Pet-Care Business Details (Queued for Admin Verification)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Business Name"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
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
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          )}

          {error && (
            <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 space-y-1.5">
              <p>{error}</p>
              {existingEmailConflict && (
                <p className="text-xs">
                  <Link
                    to={role === 'veterinarian' ? '/login?intent=vet-onboarding' : '/login'}
                    className="font-semibold text-teal-800 underline hover:text-teal-900"
                  >
                    {role === 'veterinarian'
                      ? 'Sign in and request Veterinarian onboarding →'
                      : 'Sign in with this email →'}
                  </Link>
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-teal-700 hover:text-teal-800">
            Sign in
          </Link>
        </p>
      </div>

      <div className="max-w-lg w-full mx-auto text-center text-xs text-slate-500 pb-4">
        Role permissions are enforced securely by the PetOo backend database.
      </div>
    </div>
  );
}
