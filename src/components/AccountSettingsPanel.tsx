import { useState, type FormEvent } from 'react';
import { CheckCircle2, Layers } from 'lucide-react';
import { getRoleLabel, useAuth } from '../context/AuthContext';
import { authFetch } from '../lib/firebase';

export function PhaseModuleNotice({
  title,
  description,
  databaseModel,
}: {
  title: string;
  description: string;
  databaseModel: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
      <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
        <Layers className="w-4 h-4" />
        <span>Phase 2 Module · Schema Ready</span>
      </div>
      <h2 className="mt-3 font-display text-2xl font-bold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-2xl">{description}</p>
      <div className="mt-6 pt-5 border-t border-slate-200/80 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
        <span>PostgreSQL Entity: <strong className="font-mono text-slate-800">{databaseModel}</strong></span>
        <span aria-hidden="true">·</span>
        <span>Phase 1 Authentication &amp; Role Guard Active</span>
      </div>
    </div>
  );
}

export function AccountSettingsPanel() {
  const { profile, refreshProfile } = useAuth();
  const user = profile?.user;

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredLocale, setPreferredLocale] = useState(user?.preferredLocale ?? 'en');
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMessage(null);
    setSaving(true);
    try {
      const response = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          phone,
          preferredLocale,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || 'Could not update profile settings.');
      }
      await refreshProfile();
      setSavedMessage('Account settings saved to the main database.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <h2 className="font-display text-xl font-semibold text-slate-900">Account &amp; Profile Settings</h2>
        <p className="mt-1 text-sm text-slate-600">
          Personal details below are stored in PetOo’s main PostgreSQL database, linked to your Firebase UID.
        </p>

        <form onSubmit={handleSave} className="mt-6 space-y-4 max-w-xl">
          <div>
            <label htmlFor="settings-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Full Name
            </label>
            <input
              id="settings-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                Phone Number (optional)
              </label>
              <input
                id="settings-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 555 010 9988"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="settings-locale" className="block text-xs font-medium text-slate-700 mb-1.5">
                Preferred Language
              </label>
              <select
                id="settings-locale"
                value={preferredLocale}
                onChange={(e) => setPreferredLocale(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="en">English (en)</option>
                <option value="es">Spanish (es)</option>
                <option value="fr">French (fr)</option>
              </select>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          {savedMessage && (
            <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedMessage}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <h3 className="font-display text-base font-semibold text-slate-900">Identity &amp; Security Metadata</h3>
        <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Assigned Role (Database-Enforced)</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {user ? getRoleLabel(user.role) : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Email Verification</dt>
            <dd className="mt-1 font-medium text-emerald-700">
              {user?.emailVerified ? 'Verified' : 'Pending'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Firebase UID Reference</dt>
            <dd className="mt-1 font-mono text-xs text-slate-700 break-all">{user?.firebaseUid}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Database Record ID</dt>
            <dd className="mt-1 font-mono text-xs text-slate-700 break-all">{user?.id}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
