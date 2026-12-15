import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { PetOoWordmark } from '../components/BrandMark';
import { CompleteRoleSetupCard } from '../components/CompleteRoleSetupCard';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';
import { loginWithEmail, mapFirebaseAuthError, signInWithGoogle } from '../lib/firebase';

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
      <div className="min-h-screen bg-[#FAFBF9] flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-lg w-full mx-auto pt-4">
          <Link to="/" className="inline-flex">
            <PetOoWordmark />
          </Link>
        </div>
        <div className="my-8 mx-auto w-full flex justify-center">
          <CompleteRoleSetupCard
            defaultRole={intent === 'vet-onboarding' ? 'veterinarian' : 'pet_owner'}
          />
        </div>
        <div className="max-w-lg w-full mx-auto text-center text-xs text-slate-500 pb-4">
          One Platform. Every Pet. Smarter Care.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFBF9] flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-md w-full mx-auto pt-4">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
      </div>

      <div className="max-w-md w-full mx-auto my-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-slate-900">Sign in to PetOo</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {intent === 'vet-onboarding'
            ? 'Sign in with your existing account to submit a Veterinarian onboarding request.'
            : 'Access your pet care, clinic, business, or administration workspace.'}
        </p>

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={submitting}
          className="mt-6 w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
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
            <div className="w-full border-t border-slate-200" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white px-3 text-slate-500">or sign in with email</span>
          </div>
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-teal-700 hover:text-teal-800"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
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

          {error && (
            <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          New to PetOo?{' '}
          <Link to="/register" className="font-semibold text-teal-700 hover:text-teal-800">
            Create an account
          </Link>
        </p>
      </div>

      <div className="max-w-md w-full mx-auto text-center text-xs text-slate-500 pb-4">
        One Platform. Every Pet. Smarter Care.
      </div>
    </div>
  );
}
