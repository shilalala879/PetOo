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
    <div className="min-h-screen bg-[#F5E6D5] dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] earthy-grid-bg flex flex-col justify-between p-4 sm:p-8 transition-colors">
      <div className="max-w-md w-full mx-auto pt-4 flex items-center justify-between">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
        <ThemeToggleButton compact />
      </div>

      <div className="max-w-md w-full mx-auto my-8 earthy-card rounded-3xl p-6 sm:p-8">
        {loading ? (
          <div className="text-center py-6">
            <div className="w-8 h-8 border-2 border-[#A95025] dark:border-[#D77A42] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">Validating security code...</p>
          </div>
        ) : completed ? (
          <div>
            <div className="w-11 h-11 rounded-2xl bg-[#EEF1E7] dark:bg-[#2A2C22] border border-[#D4DEC9] dark:border-[#494E3B] flex items-center justify-center text-[#788653] dark:text-[#A1AD75] mb-4">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl font-bold">
              {mode === 'verifyEmail' ? 'Email verified' : 'Password updated'}
            </h1>
            <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C]">
              {mode === 'verifyEmail'
                ? 'Your email address is confirmed. You can now sign in and access your PetOo dashboard.'
                : 'Your password has been reset successfully. Sign in using your new password.'}
            </p>
            <Link
              to="/login"
              className="mt-6 inline-flex w-full justify-center py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors"
            >
              Continue to Sign In
            </Link>
          </div>
        ) : mode === 'resetPassword' && verifiedEmail ? (
          <div>
            <h1 className="font-display text-2xl font-bold">Set a new password</h1>
            <p className="mt-1.5 text-sm text-[#876A55] dark:text-[#C5A58C]">
              Resetting password for <strong className="text-[#60351F] dark:text-[#FFF1E3]">{verifiedEmail}</strong>.
            </p>

            <form onSubmit={handlePasswordReset} className="mt-6 space-y-4">
              <div>
                <label htmlFor="new-pw" className="block text-xs font-semibold mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="new-pw"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A95025]/35"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="confirm-pw" className="block text-xs font-semibold mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="confirm-pw"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A95025]/35"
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
                className="w-full py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 transition-colors cursor-pointer"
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
              className="mt-6 inline-flex w-full justify-center py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors"
            >
              Return to Sign In
            </Link>
          </div>
        )}
      </div>

      <div className="max-w-md w-full mx-auto text-center text-xs text-[#876A55] dark:text-[#C5A58C] pb-4">
        PetOo Authentication
      </div>
    </div>
  );
}
