import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { ImageWithFallback, PetOoWordmark } from '../components/BrandMark';
import { CompleteRoleSetupCard } from '../components/CompleteRoleSetupCard';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';
import { loginWithEmail, mapFirebaseAuthError, signInWithGoogle } from '../lib/firebase';
import earthyCompanionsImg from '../assets/images/earthy_hero_companions_1797430208459.jpg';

export function LoginPage() {
  const { firebaseUser, profile, loading, error: authError, needsRoleSelection } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const intent = searchParams.get('intent');
  const fromPath = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authError) {
      setError(authError);
      setSubmitting(false);
    }
  }, [authError]);

  useEffect(() => {
    if (loading || needsRoleSelection) return;
    if (firebaseUser && profile) {
      if (!firebaseUser.emailVerified) {
        navigate('/verify-email', { replace: true });
        return;
      }
      if (intent === 'vet-onboarding') {
        if (profile.user.role === 'pet_owner') {
          navigate('/dashboard/owner/settings?intent=vet-onboarding', { replace: true });
          return;
        }
        if (profile.user.role === 'business_owner') {
          navigate('/dashboard/business?tab=settings&intent=vet-onboarding', { replace: true });
          return;
        }
      }
      navigate(fromPath || getRoleDashboardPath(profile.user.role), { replace: true });
    }
  }, [firebaseUser, profile, loading, needsRoleSelection, intent, fromPath, navigate]);

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await loginWithEmail(email.trim(), password);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setSubmitting(false);
    }
  };

  if (firebaseUser && !profile && needsRoleSelection) {
    return (
      <div className="min-h-screen bg-[#F5E6D5] dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] earthy-grid-bg flex flex-col justify-between p-4 sm:p-8 transition-colors">
        <div className="max-w-lg w-full mx-auto pt-4 flex items-center justify-between">
          <Link to="/" className="inline-flex">
            <PetOoWordmark />
          </Link>
          <ThemeToggleButton compact />
        </div>
        <div className="my-8 mx-auto w-full flex justify-center">
          <CompleteRoleSetupCard
            defaultRole={intent === 'vet-onboarding' ? 'veterinarian' : 'pet_owner'}
          />
        </div>
        <div className="max-w-lg w-full mx-auto text-center text-xs text-[#876A55] dark:text-[#C5A58C] pb-4">
          One Platform. Every Pet. Smarter Care.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5E6D5] dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] earthy-grid-bg flex flex-col justify-between p-4 sm:p-8 transition-colors">
      <div className="max-w-4xl w-full mx-auto pt-2 flex items-center justify-between">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
        <ThemeToggleButton compact />
      </div>

      <div className="max-w-4xl w-full mx-auto my-8 earthy-card rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="hidden md:flex md:col-span-5 flex-col justify-between bg-[#F0DCC8] dark:bg-[#402B1E] p-6 border-r border-[#E8D3BF] dark:border-[#57402F]">
          <div className="rounded-2xl overflow-hidden border border-[#E8D3BF] dark:border-[#57402F] aspect-[4/3]">
            <ImageWithFallback
              src={earthyCompanionsImg}
              alt="Golden retriever and tabby cat resting together in warm natural sunlight"
              fallbackTitle="PetOo Companion Care"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="mt-6 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A95025] dark:text-[#E9B78F]">
              Every Companion · Connected
            </p>
            <h2 className="font-display text-xl font-bold leading-snug text-[#60351F] dark:text-[#FFF1E3]">
              Medical passports, smart schedules, and trusted local care in one calm home.
            </h2>
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
              Sign in to access your Pet Owner, Veterinarian, Pet Business, or Admin workspace.
            </p>
          </div>
        </div>

        <div className="md:col-span-7 p-6 sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A95025] dark:text-[#E9B78F]">
            Welcome Back
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold">Sign in to PetOo</h1>
          <p className="mt-1.5 text-sm text-[#876A55] dark:text-[#C5A58C]">
            {intent === 'vet-onboarding'
              ? 'Sign in with your existing account to submit a Veterinarian onboarding request.'
              : 'Continue to your connected pet-care workspace.'}
          </p>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={submitting}
            className="mt-6 w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] disabled:opacity-60 transition-colors cursor-pointer"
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
            Continue with Google
          </button>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#E8D3BF] dark:border-[#57402F]" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-[#FFF9F2] dark:bg-[#302016] px-3 text-[#876A55] dark:text-[#C5A58C]">
                or sign in with email
              </span>
            </div>
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A95025]/35 dark:focus:ring-[#D77A42]/40"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-xs font-semibold">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A95025]/35 dark:focus:ring-[#D77A42]/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl shadow-sm disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
            New to PetOo?{' '}
            <Link to="/register" className="font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>

      <div className="max-w-4xl w-full mx-auto text-center text-xs text-[#876A55] dark:text-[#C5A58C] pb-4">
        One Platform. Every Pet. Smarter Care.
      </div>
    </div>
  );
}
