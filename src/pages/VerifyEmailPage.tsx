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
      <div className="min-h-screen bg-[#F5E6D5] dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] earthy-grid-bg flex flex-col justify-between p-4 sm:p-8 transition-colors">
        <div className="max-w-lg w-full mx-auto pt-4 flex items-center justify-between">
          <Link to="/" className="inline-flex">
            <PetOoWordmark />
          </Link>
          <ThemeToggleButton compact />
        </div>
        <div className="my-8 mx-auto w-full flex justify-center">
          <CompleteRoleSetupCard />
        </div>
        <div className="max-w-lg w-full mx-auto text-center text-xs text-[#876A55] dark:text-[#C5A58C] pb-4">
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
    <div className="min-h-screen bg-[#F5E6D5] dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] earthy-grid-bg flex flex-col justify-between p-4 sm:p-8 transition-colors">
      <div className="max-w-md w-full mx-auto pt-4 flex items-center justify-between">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
        <ThemeToggleButton compact />
      </div>

      <div className="max-w-md w-full mx-auto my-8 earthy-card rounded-3xl p-6 sm:p-8">
        <div className="w-11 h-11 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center text-[#A95025] dark:text-[#E9B78F] mb-5">
          <MailCheck className="w-5 h-5" />
        </div>

        <h1 className="font-display text-2xl font-bold">Verify your email address</h1>
        <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
          We sent a verification link to{' '}
          <strong className="text-[#60351F] dark:text-[#FFF1E3]">{firebaseUser?.email}</strong>. Open that link to
          activate full access to your PetOo workspace.
        </p>

        {feedback && (
          <p role="status" className="mt-4 text-sm text-[#5B683B] dark:text-[#A1AD75] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/35 dark:border-[#A1AD75]/40 rounded-xl px-3.5 py-2.5">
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
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl shadow-sm disabled:opacity-60 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking Status...' : "I've Verified — Continue"}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="w-full py-2.5 text-sm font-semibold bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {resending ? 'Sending Email...' : 'Resend Verification Email'}
          </button>

          <button
            type="button"
            onClick={() => signOutUser()}
            className="w-full py-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] transition-colors cursor-pointer"
          >
            Sign out and use another account
          </button>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto text-center text-xs text-[#876A55] dark:text-[#C5A58C] pb-4">
        PetOo Account Verification
      </div>
    </div>
  );
}
