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
  const inputClass =
    'w-full px-3 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-xs text-[#5B683B] dark:text-[#A1AD75] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/30 dark:border-[#A1AD75]/30 rounded-2xl px-4 py-3"
        >
          {success}
        </p>
      )}

      {/* System Diagnostics & Health */}
      <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
            <h2 className="font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Runtime &amp; Infrastructure Health
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void loadSettings()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Run Check</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-1">
            <div className="flex items-center justify-between text-[#876A55] dark:text-[#C5A58C]">
              <span>PostgreSQL</span>
              <Database className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
            </div>
            <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              {health?.database.connected ? 'Connected' : 'Disconnected'} (
              {health?.database.mode ?? '—'})
            </p>
            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
              TLS/SSL: {health?.database.sslEnabled ? 'Enabled' : 'Disabled'}
            </p>
          </div>

          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-1">
            <div className="flex items-center justify-between text-[#876A55] dark:text-[#C5A58C]">
              <span>Supabase Storage</span>
              <HardDrive className="w-3.5 h-3.5 text-[#788653] dark:text-[#A1AD75]" />
            </div>
            <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              {health?.storage.connected ? 'Connected' : 'Unavailable'} (
              {health?.storage.bucket ?? 'pet-media'})
            </p>
            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
              Private bucket: {health?.storage.privateBucket ? 'Yes' : 'Check configuration'}
            </p>
          </div>

          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-1">
            <span className="text-[#876A55] dark:text-[#C5A58C]">Security &amp; Integrations</span>
            <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Gemini AI: {health?.integrations.geminiApiConfigured ? 'Configured' : 'Missing Key'}
            </p>
            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
              Signed Media HMAC:{' '}
              {health?.integrations.mediaSigningConfigured ? 'Strong key' : 'Needs 32+ chars'}
            </p>
          </div>

          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-1">
            <span className="text-[#876A55] dark:text-[#C5A58C]">Admin Access Guard</span>
            <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
              {health?.activeAdminsCount ?? 0} active administrator(s)
            </p>
            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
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
          className="earthy-card rounded-3xl p-6 sm:p-7 space-y-4"
        >
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Platform Branding &amp; Logo
          </h3>
          <div className="flex items-center gap-4">
            {data?.settings.appBranding.logoUrl ? (
              <img
                src={data.settings.appBranding.logoUrl}
                alt="Platform logo"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-2xl object-cover border border-[#E8D3BF] dark:border-[#57402F]"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center text-xs font-bold text-[#A95025] dark:text-[#E9B78F]">
                {appName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] border border-[#A95025]/35 dark:border-[#E9B78F]/35 rounded-xl hover:bg-[#A95025]/10 dark:hover:bg-[#E9B78F]/10 transition-colors cursor-pointer">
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
              <label className="block font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Application Name
              </label>
              <input
                type="text"
                required
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Tagline
              </label>
              <input
                type="text"
                required
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Support Contact Email
              </label>
              <input
                type="email"
                required
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingKey === 'app_branding'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingKey === 'app_branding' ? 'Saving...' : 'Save Branding'}</span>
          </button>
        </form>

        <form
          onSubmit={handleSaveMaintenance}
          className="earthy-card rounded-3xl p-6 sm:p-7 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Maintenance Mode Control
            </h3>
            {maintEnabled ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Maintenance Active</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Normal Operations</span>
              </span>
            )}
          </div>
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
            When enabled, non-administrator workspace API requests return HTTP 503 with the notice
            below while administrators retain full console access.
          </p>

          <label className="flex items-center gap-2.5 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] cursor-pointer">
            <input
              type="checkbox"
              checked={maintEnabled}
              onChange={(e) => setMaintEnabled(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>Enable Scheduled Maintenance Mode</span>
          </label>

          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
              Public Maintenance Notice
            </label>
            <textarea
              required
              rows={3}
              value={maintMessage}
              onChange={(e) => setMaintMessage(e.target.value)}
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            disabled={savingKey === 'maintenance_mode'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#60351F] dark:bg-[#D77A42] rounded-xl hover:bg-[#492715] dark:hover:bg-[#E28B56] transition-colors cursor-pointer"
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
          className="earthy-card rounded-3xl p-6 sm:p-7 space-y-3 text-xs"
        >
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Notification Policies
          </h3>
          <label className="flex items-center gap-2 cursor-pointer text-[#60351F] dark:text-[#FFF1E3]">
            <input
              type="checkbox"
              checked={announcementsEnabled}
              onChange={(e) => setAnnouncementsEnabled(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>Enable Platform-Wide Announcements</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-[#60351F] dark:text-[#FFF1E3]">
            <input
              type="checkbox"
              checked={careRemindersEnabled}
              onChange={(e) => setCareRemindersEnabled(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>Enable Smart Care Planner Reminder Alerts</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-[#60351F] dark:text-[#FFF1E3]">
            <input
              type="checkbox"
              checked={vetAlertsEnabled}
              onChange={(e) => setVetAlertsEnabled(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>Notify Veterinarians on Credential Review Transitions</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-[#60351F] dark:text-[#FFF1E3]">
            <input
              type="checkbox"
              checked={bizAlertsEnabled}
              onChange={(e) => setBizAlertsEnabled(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>Notify Businesses on Verification &amp; Booking Updates</span>
          </label>
          <div>
            <label className="block font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
              Default Broadcast Category
            </label>
            <input
              type="text"
              required
              value={defaultCategory}
              onChange={(e) => setDefaultCategory(e.target.value)}
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            disabled={savingKey === 'notification_config'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {savingKey === 'notification_config' ? 'Saving...' : 'Save Notification Policies'}
            </span>
          </button>
        </form>

        <form
          onSubmit={handleSaveOperational}
          className="earthy-card rounded-3xl p-6 sm:p-7 space-y-3 text-xs"
        >
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Operational Governance Rules
          </h3>
          <label className="flex items-center gap-2 cursor-pointer text-[#60351F] dark:text-[#FFF1E3]">
            <input
              type="checkbox"
              checked={allowPublicReg}
              onChange={(e) => setAllowPublicReg(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>Allow New Account Registrations</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-[#60351F] dark:text-[#FFF1E3]">
            <input
              type="checkbox"
              checked={allowCustomSpecies}
              onChange={(e) => setAllowCustomSpecies(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>Allow Custom Pet Species Submissions</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-[#60351F] dark:text-[#FFF1E3]">
            <input
              type="checkbox"
              checked={requireVetVerif}
              onChange={(e) => setRequireVetVerif(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>Require Admin Verification Before Veterinarian Public Listing</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-[#60351F] dark:text-[#FFF1E3]">
            <input
              type="checkbox"
              checked={requireBizVerif}
              onChange={(e) => setRequireBizVerif(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>Require Admin Verification Before Marketplace Business Listing</span>
          </label>
          <div>
            <label className="block font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
              Default Marketplace Currency
            </label>
            <input
              type="text"
              required
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())}
              maxLength={6}
              className="w-36 px-3 py-2 font-mono text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
            />
          </div>
          <button
            type="submit"
            disabled={savingKey === 'platform_config'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer"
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
