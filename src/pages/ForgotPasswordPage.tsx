import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
import { PetOoWordmark } from '../components/BrandMark';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { mapFirebaseAuthError, requestPasswordReset } from '../lib/firebase';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSent(false);
    setSubmitting(true);

    try {
      await requestPasswordReset(email.trim());
      setSent(true);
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
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#77718B] dark:text-[#AAA5C1] hover:text-[#7151D9] dark:hover:text-[#66D9E8] mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to sign in
        </Link>

        <h1 className="font-display text-2xl font-bold">Reset your password</h1>
        <p className="mt-1.5 text-sm text-[#77718B] dark:text-[#AAA5C1]">
          Enter the email associated with your PetOo account and we will send a password reset link.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reset-email" className="block text-xs font-semibold mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#77718B] dark:text-[#AAA5C1] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white/90 dark:bg-[#11101D] border border-[#7151D9]/18 dark:border-[#A78BFA]/20 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#7151D9]/30"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          {sent && (
            <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-3.5 py-2.5">
              Password reset email sent to <strong>{email}</strong>. Check your inbox and spam folder.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#7151D9] to-[#8C6DF0] rounded-xl shadow-[0_12px_24px_-10px_rgba(113,81,217,0.75)] hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer"
          >
            {submitting ? 'Sending Reset Link...' : 'Send Password Reset Link'}
          </button>
        </form>
      </div>

      <div className="max-w-md w-full mx-auto text-center text-xs text-[#77718B] dark:text-[#AAA5C1] pb-4">
        PetOo Account Security
      </div>
    </div>
  );
}
