import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  HardDrive,
  ImagePlus,
  RefreshCw,
  Save,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchAdminPlatformSettings,
  updateAdminPlatformSetting,
  uploadAdminBrandingLogo,
} from '../../lib/adminPlatformApi';
import type { AdminPlatformSettingsResponse } from '../../types/petoo';

export function AdminPlatformSettingsPanel({
  onPublicConfigChanged,
}: {
  onPublicConfigChanged?: () => Promise<void>;
}) {
  const [data, setData] = useState<AdminPlatformSettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Branding state
  const [appName, setAppName] = useState('PetOo');
  const [tagline, setTagline] = useState('One Platform. Every Pet. Smarter Care.');
  const [supportEmail, setSupportEmail] = useState('support@petoo.app');

  // Maintenance state
  const [maintEnabled, setMaintEnabled] = useState(false);
  const [maintMessage, setMaintMessage] = useState('');

  // Notification config state
  const [announcementsEnabled, setAnnouncementsEnabled] = useState(true);
  const [careRemindersEnabled, setCareRemindersEnabled] = useState(true);
  const [vetAlertsEnabled, setVetAlertsEnabled] = useState(true);
  const [bizAlertsEnabled, setBizAlertsEnabled] = useState(true);
  const [defaultCategory, setDefaultCategory] = useState('announcement');

  // Operational platform config
  const [allowCustomSpecies, setAllowCustomSpecies] = useState(true);
  const [allowPublicReg, setAllowPublicReg] = useState(true);
  const [requireVetVerif, setRequireVetVerif] = useState(true);
  const [requireBizVerif, setRequireBizVerif] = useState(true);
  const [defaultCurrency, setDefaultCurrency] = useState('INR');

  const hydrateFromResponse = (res: AdminPlatformSettingsResponse) => {
    setData(res);
    setAppName(res.settings.appBranding.appName);
    setTagline(res.settings.appBranding.tagline);
    setSupportEmail(res.settings.appBranding.supportEmail);
    setMaintEnabled(res.settings.maintenanceMode.enabled);
    setMaintMessage(res.settings.maintenanceMode.message);
    setAnnouncementsEnabled(res.settings.notificationConfig.announcementsEnabled);
    setCareRemindersEnabled(res.settings.notificationConfig.careRemindersEnabled);
    setVetAlertsEnabled(res.settings.notificationConfig.vetVerificationAlertsEnabled);
    setBizAlertsEnabled(res.settings.notificationConfig.businessVerificationAlertsEnabled);
    setDefaultCategory(res.settings.notificationConfig.defaultCategory);
    setAllowCustomSpecies(res.settings.platformConfig.allowCustomPetSpecies);
    setAllowPublicReg(res.settings.platformConfig.allowPublicRegistration);
    setRequireVetVerif(res.settings.platformConfig.requireVetVerificationBeforePractice);
    setRequireBizVerif(res.settings.platformConfig.requireBusinessVerificationBeforeListing);
    setDefaultCurrency(res.settings.platformConfig.defaultCurrency);
  };

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminPlatformSettings();
      hydrateFromResponse(res);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load platform settings and system health.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveBranding = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSavingKey('app_branding');
    try {
      const res = await updateAdminPlatformSetting('app_branding', {
        appName,
        tagline,
        supportEmail,
      });
      hydrateFromResponse(res);
      setSuccess('Saved platform branding settings.');
      if (onPublicConfigChanged) await onPublicConfigChanged();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update branding settings.'));
    } finally {
      setSavingKey(null);
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setSuccess(null);
    setUploadingLogo(true);
    try {
      const res = await uploadAdminBrandingLogo(file);
      hydrateFromResponse(res);
      setSuccess('Uploaded branding logo to private Supabase Storage.');
      if (onPublicConfigChanged) await onPublicConfigChanged();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to upload branding logo.'));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveMaintenance = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSavingKey('maintenance_mode');
    try {
      const res = await updateAdminPlatformSetting('maintenance_mode', {
        enabled: maintEnabled,
        message: maintMessage,
      });
      hydrateFromResponse(res);
      setSuccess(
        res.settings.maintenanceMode.enabled
          ? 'Maintenance mode ENABLED. Non-administrator API writes/reads are now gated.'
          : 'Maintenance mode disabled. Normal platform access restored.',
      );
      if (onPublicConfigChanged) await onPublicConfigChanged();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update maintenance mode.'));
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveNotifications = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSavingKey('notification_config');
    try {
      const res = await updateAdminPlatformSetting('notification_config', {
        announcementsEnabled,
        careRemindersEnabled,
        vetVerificationAlertsEnabled: vetAlertsEnabled,
        businessVerificationAlertsEnabled: bizAlertsEnabled,
        defaultCategory,
      });
      hydrateFromResponse(res);
      setSuccess('Saved notification configuration.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update notification configuration.'));
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveOperational = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSavingKey('platform_config');
    try {
      const res = await updateAdminPlatformSetting('platform_config', {
        allowCustomPetSpecies: allowCustomSpecies,
        allowPublicRegistration: allowPublicReg,
        requireVetVerificationBeforePractice: requireVetVerif,
        requireBusinessVerificationBeforeListing: requireBizVerif,
        defaultCurrency,
      });
      hydrateFromResponse(res);
      setSuccess('Saved operational platform policies.');
      if (onPublicConfigChanged) await onPublicConfigChanged();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update platform policies.'));
    } finally {
      setSavingKey(null);
    }
  };

  const health = data?.systemHealth;

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3"
        >
          {success}
        </p>
      )}

      {/* System Diagnostics & Health */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Runtime &amp; Infrastructure Health
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void loadSettings()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Run Check</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>PostgreSQL</span>
              <Database className="w-3.5 h-3.5" />
            </div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {health?.database.connected ? 'Connected' : 'Disconnected'} ({health?.database.mode ?? '—'})
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              TLS/SSL: {health?.database.sslEnabled ? 'Enabled' : 'Disabled'}
            </p>
          </div>

          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>Supabase Storage</span>
              <HardDrive className="w-3.5 h-3.5" />
            </div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {health?.storage.connected ? 'Connected' : 'Unavailable'} ({health?.storage.bucket ?? 'pet-media'})
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Private bucket: {health?.storage.privateBucket ? 'Yes' : 'Check configuration'}
            </p>
          </div>

          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
            <span className="text-slate-500 dark:text-slate-400">Security &amp; Integrations</span>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Gemini AI: {health?.integrations.geminiApiConfigured ? 'Configured' : 'Missing Key'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Signed Media HMAC:{' '}
              {health?.integrations.mediaSigningConfigured ? 'Strong key' : 'Needs 32+ chars'}
            </p>
          </div>

          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
            <span className="text-slate-500 dark:text-slate-400">Admin Access Guard</span>
            <p className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {health?.activeAdminsCount ?? 0} active administrator(s)
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Env: {health?.environment ?? '—'} · Bootstrap:{' '}
              {health?.integrations.adminBootstrapConfigured ? 'Configured' : 'First-run only'}
            </p>
          </div>
        </div>
      </div>

      {/* Branding + Maintenance Mode */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveBranding}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Platform Branding &amp; Logo
          </h3>
          <div className="flex items-center gap-4">
            {data?.settings.appBranding.logoUrl ? (
              <img
                src={data.settings.appBranding.logoUrl}
                alt="Platform logo"
                className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs font-bold text-teal-800 dark:text-teal-300">
                {appName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{uploadingLogo ? 'Uploading...' : 'Upload Platform Logo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                disabled={uploadingLogo}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.currentTarget.value = '';
                  void handleLogoUpload(file);
                }}
              />
            </label>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Application Name
              </label>
              <input
                type="text"
                required
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="w-full px-3 py-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tagline
              </label>
              <input
                type="text"
                required
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Support Contact Email
              </label>
              <input
                type="email"
                required
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="w-full px-3 py-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingKey === 'app_branding'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingKey === 'app_branding' ? 'Saving...' : 'Save Branding'}</span>
          </button>
        </form>

        <form
          onSubmit={handleSaveMaintenance}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Maintenance Mode Control
            </h3>
            {maintEnabled ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Maintenance Active</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Normal Operations</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            When enabled, non-administrator workspace API requests return HTTP 503 with the notice
            below while administrators retain full console access.
          </p>

          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={maintEnabled}
              onChange={(e) => setMaintEnabled(e.target.checked)}
            />
            <span>Enable Scheduled Maintenance Mode</span>
          </label>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Public Maintenance Notice
            </label>
            <textarea
              required
              rows={3}
              value={maintMessage}
              onChange={(e) => setMaintMessage(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={savingKey === 'maintenance_mode'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-800 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {savingKey === 'maintenance_mode' ? 'Applying...' : 'Apply Maintenance Policy'}
            </span>
          </button>
        </form>
      </div>

      {/* Notification Policies + Platform Governance Config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveNotifications}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3 text-xs"
        >
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Notification Policies
          </h3>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={announcementsEnabled}
              onChange={(e) => setAnnouncementsEnabled(e.target.checked)}
            />
            <span>Enable Platform-Wide Announcements</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={careRemindersEnabled}
              onChange={(e) => setCareRemindersEnabled(e.target.checked)}
            />
            <span>Enable Smart Care Planner Reminder Alerts</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={vetAlertsEnabled}
              onChange={(e) => setVetAlertsEnabled(e.target.checked)}
            />
            <span>Notify Veterinarians on Credential Review Transitions</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={bizAlertsEnabled}
              onChange={(e) => setBizAlertsEnabled(e.target.checked)}
            />
            <span>Notify Businesses on Verification &amp; Booking Updates</span>
          </label>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Broadcast Category
            </label>
            <input
              type="text"
              required
              value={defaultCategory}
              onChange={(e) => setDefaultCategory(e.target.value)}
              className="w-full px-3 py-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={savingKey === 'notification_config'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {savingKey === 'notification_config' ? 'Saving...' : 'Save Notification Policies'}
            </span>
          </button>
        </form>

        <form
          onSubmit={handleSaveOperational}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3 text-xs"
        >
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Operational Governance Rules
          </h3>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={allowPublicReg}
              onChange={(e) => setAllowPublicReg(e.target.checked)}
            />
            <span>Allow New Account Registrations</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={allowCustomSpecies}
              onChange={(e) => setAllowCustomSpecies(e.target.checked)}
            />
            <span>Allow Custom Pet Species Submissions</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={requireVetVerif}
              onChange={(e) => setRequireVetVerif(e.target.checked)}
            />
            <span>Require Admin Verification Before Veterinarian Public Listing</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={requireBizVerif}
              onChange={(e) => setRequireBizVerif(e.target.checked)}
            />
            <span>Require Admin Verification Before Marketplace Business Listing</span>
          </label>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Marketplace Currency
            </label>
            <input
              type="text"
              required
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())}
              maxLength={6}
              className="w-36 px-3 py-2 font-mono bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={savingKey === 'platform_config'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {savingKey === 'platform_config' ? 'Saving...' : 'Save Operational Rules'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
