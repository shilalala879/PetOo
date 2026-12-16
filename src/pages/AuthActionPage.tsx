import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Lock } from 'lucide-react';
import { PetOoWordmark } from '../components/BrandMark';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import {
  completeEmailVerification,
  completePasswordReset,
  mapFirebaseAuthError,
  verifyResetCode,
} from '../lib/firebase';

export function AuthActionPage() {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode');
  const oobCode = searchParams.get('oobCode') || '';

  const [loading, setLoading] = useState(true);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function initAction() {
      if (!oobCode || !mode) {
        if (active) {
          setError('Missing action parameters. Please open the full link from your email.');
          setLoading(false);
        }
        return;
      }

      try {
        if (mode === 'resetPassword') {
          const email = await verifyResetCode(oobCode);
          if (active) setVerifiedEmail(email);
        } else if (mode === 'verifyEmail') {
          await completeEmailVerification(oobCode);
          if (active) setCompleted(true);
        } else {
          if (active) setError('Unsupported authentication action.');
        }
      } catch (err) {
        if (active) setError(mapFirebaseAuthError(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    initAction();
    return () => {
      active = false;
    };
  }, [mode, oobCode]);

  const handlePasswordReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await completePasswordReset(oobCode, newPassword);
      setCompleted(true);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2FF] dark:bg-[#11101D] text-[#29243D] dark:text-[#F6F3FF] universe-grid-bg flex flex-col justify-between p-4 sm:p-8 transition-colors">
      <div className="max-w-md w-full mx-auto pt-4 flex items-center justify-between">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
        <ThemeToggleButton compact />
      </div>

      <div className="max-w-md w-full mx-auto my-8 universe-glass rounded-3xl p-6 sm:p-8 shadow-xl">
        {loading ? (
          <div className="text-center py-6">
            <div className="w-8 h-8 border-2 border-[#7151D9] dark:border-[#66D9E8] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-[#77718B] dark:text-[#AAA5C1]">Validating security code...</p>
          </div>
        ) : completed ? (
          <div>
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-300 mb-4">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl font-bold">
              {mode === 'verifyEmail' ? 'Email verified' : 'Password updated'}
            </h1>
            <p className="mt-2 text-sm text-[#77718B] dark:text-[#AAA5C1]">
              {mode === 'verifyEmail'
                ? 'Your email address is confirmed. You can now sign in and access your PetOo dashboard.'
                : 'Your password has been reset successfully. Sign in using your new password.'}
            </p>
            <Link
              to="/login"
              className="mt-6 inline-flex w-full justify-center py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#7151D9] to-[#8C6DF0] rounded-xl hover:opacity-95 transition-all"
            >
              Continue to Sign In
            </Link>
          </div>
        ) : mode === 'resetPassword' && verifiedEmail ? (
          <div>
            <h1 className="font-display text-2xl font-bold">Set a new password</h1>
            <p className="mt-1.5 text-sm text-[#77718B] dark:text-[#AAA5C1]">
              Resetting password for <strong className="text-[#29243D] dark:text-[#F6F3FF]">{verifiedEmail}</strong>.
            </p>

            <form onSubmit={handlePasswordReset} className="mt-6 space-y-4">
              <div>
                <label htmlFor="new-pw" className="block text-xs font-semibold mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#77718B] dark:text-[#AAA5C1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="new-pw"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white/90 dark:bg-[#11101D] border border-[#7151D9]/18 dark:border-[#A78BFA]/20 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#7151D9]/30"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="confirm-pw" className="block text-xs font-semibold mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#77718B] dark:text-[#AAA5C1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="confirm-pw"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white/90 dark:bg-[#11101D] border border-[#7151D9]/18 dark:border-[#A78BFA]/20 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#7151D9]/30"
                  />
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
                className="w-full py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#7151D9] to-[#8C6DF0] rounded-xl hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer"
              >
                {submitting ? 'Updating Password...' : 'Save New Password'}
              </button>
            </form>
          </div>
        ) : (
          <div>
            <h1 className="font-display text-xl font-bold">Action link error</h1>
            <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error || 'Unable to process this request.'}</p>
            <Link
              to="/login"
              className="mt-6 inline-flex w-full justify-center py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#7151D9] to-[#8C6DF0] rounded-xl hover:opacity-95 transition-all"
            >
              Return to Sign In
            </Link>
          </div>
        )}
      </div>

      <div className="max-w-md w-full mx-auto text-center text-xs text-[#77718B] dark:text-[#AAA5C1] pb-4">
        PetOo Authentication
      </div>
    </div>
  );
}
