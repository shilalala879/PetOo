import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { MailCheck, RefreshCw } from 'lucide-react';
import { PetOoWordmark } from '../components/BrandMark';
import { CompleteRoleSetupCard } from '../components/CompleteRoleSetupCard';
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
      <div className="min-h-screen bg-[#FAFBF9] flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-lg w-full mx-auto pt-4">
          <Link to="/" className="inline-flex">
            <PetOoWordmark />
          </Link>
        </div>
        <div className="my-8 mx-auto w-full flex justify-center">
          <CompleteRoleSetupCard />
        </div>
        <div className="max-w-lg w-full mx-auto text-center text-xs text-slate-500 pb-4">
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
    <div className="min-h-screen bg-[#FAFBF9] flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-md w-full mx-auto pt-4">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
      </div>

      <div className="max-w-md w-full mx-auto my-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 mb-5">
          <MailCheck className="w-5 h-5" />
        </div>

        <h1 className="font-display text-2xl font-bold text-slate-900">Verify your email address</h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          We sent a verification link to{' '}
          <strong className="text-slate-900">{firebaseUser?.email}</strong>. Open that link to
          activate full access to your PetOo workspace.
        </p>

        {feedback && (
          <p role="status" className="mt-4 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
            {feedback}
          </p>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            {error}
          </p>
        )}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={handleCheckVerification}
            disabled={checking}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking Status...' : "I've Verified — Continue"}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="w-full py-2.5 text-sm font-medium text-slate-700 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {resending ? 'Sending Email...' : 'Resend Verification Email'}
          </button>

          <button
            type="button"
            onClick={() => signOutUser()}
            className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
          >
            Sign out and use another account
          </button>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto text-center text-xs text-slate-500 pb-4">
        PetOo Account Verification
      </div>
    </div>
  );
}
