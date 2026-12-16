import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { MailCheck, RefreshCw } from 'lucide-react';
import { PetOoWordmark } from '../components/BrandMark';
import { CompleteRoleSetupCard } from '../components/CompleteRoleSetupCard';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';
import { mapFirebaseAuthError, resendVerificationEmail } from '../lib/firebase';

export function VerifyEmailPage() {
  const {
    firebaseUser,
    profile,
    loading,
    needsRoleSelection,
    reloadFirebaseUser,
    signOutUser,
  } = useAuth();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (firebaseUser?.emailVerified && profile) {
      navigate(getRoleDashboardPath(profile.user.role), { replace: true });
    }
  }, [firebaseUser, profile, navigate]);

  if (!loading && !firebaseUser) {
    return <Navigate to="/login" replace />;
  }

  if (firebaseUser?.emailVerified && !profile && needsRoleSelection) {
    return (
      <div className="min-h-screen bg-[#F5F2FF] dark:bg-[#11101D] text-[#29243D] dark:text-[#F6F3FF] universe-grid-bg flex flex-col justify-between p-4 sm:p-8 transition-colors">
        <div className="max-w-lg w-full mx-auto pt-4 flex items-center justify-between">
          <Link to="/" className="inline-flex">
            <PetOoWordmark />
          </Link>
          <ThemeToggleButton compact />
        </div>
        <div className="my-8 mx-auto w-full flex justify-center">
          <CompleteRoleSetupCard />
        </div>
        <div className="max-w-lg w-full mx-auto text-center text-xs text-[#77718B] dark:text-[#AAA5C1] pb-4">
          PetOo Account Verification
        </div>
      </div>
    );
  }

  const handleCheckVerification = async () => {
    setError(null);
    setFeedback(null);
    setChecking(true);
    try {
      const verified = await reloadFirebaseUser();
      if (verified) {
        setFeedback('Email verified! Redirecting to your dashboard...');
      } else {
        setFeedback('Verification is still pending. Please click the link sent to your email.');
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setFeedback(null);
    setResending(true);
    try {
      await resendVerificationEmail();
      setFeedback('A fresh verification email has been dispatched.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setResending(false);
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
        <div className="w-11 h-11 rounded-2xl bg-[#E7DEFF] dark:bg-[#30294B] border border-[#7151D9]/25 dark:border-[#A78BFA]/25 flex items-center justify-center text-[#7151D9] dark:text-[#66D9E8] mb-5">
          <MailCheck className="w-5 h-5" />
        </div>

        <h1 className="font-display text-2xl font-bold">Verify your email address</h1>
        <p className="mt-2 text-sm text-[#77718B] dark:text-[#AAA5C1] leading-relaxed">
          We sent a verification link to{' '}
          <strong className="text-[#29243D] dark:text-[#F6F3FF]">{firebaseUser?.email}</strong>. Open that link to
          activate full access to your PetOo workspace.
        </p>

        {feedback && (
          <p role="status" className="mt-4 text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-3.5 py-2.5">
            {feedback}
          </p>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={handleCheckVerification}
            disabled={checking}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#7151D9] to-[#8C6DF0] rounded-xl shadow-[0_12px_24px_-10px_rgba(113,81,217,0.75)] hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking Status...' : "I've Verified — Continue"}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="w-full py-2.5 text-sm font-semibold bg-white dark:bg-[#201C35] border border-[#7151D9]/20 dark:border-[#A78BFA]/25 rounded-xl hover:bg-[#E7DEFF]/40 dark:hover:bg-[#30294B] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {resending ? 'Sending Email...' : 'Resend Verification Email'}
          </button>

          <button
            type="button"
            onClick={() => signOutUser()}
            className="w-full py-2 text-xs font-medium text-[#77718B] dark:text-[#AAA5C1] hover:text-[#7151D9] transition-colors cursor-pointer"
          >
            Sign out and use another account
          </button>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto text-center text-xs text-[#77718B] dark:text-[#AAA5C1] pb-4">
        PetOo Account Verification
      </div>
    </div>
  );
}
