import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  ImagePlus,
  Trash2,
  Upload,
} from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  deleteBusinessGalleryPhotoApi,
  deleteBusinessVerificationDocument,
  saveBusinessOnboarding,
  uploadBusinessMedia,
  uploadBusinessVerificationDocument,
} from '../../lib/marketplaceApi';
import {
  ALL_PET_SPECIES_OPTIONS,
  MARKETPLACE_CATEGORIES,
} from '../../lib/marketplaceCategories';
import type {
  BusinessCategoryItem,
  BusinessOperatingHoursEntry,
  BusinessPortalProfile,
  BusinessStaffRole,
  BusinessVerificationDocItem,
} from '../../types/petoo';

const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
];

const DOC_CATEGORIES = [
  { value: 'registration', label: 'Business Registration Certificate' },
  { value: 'license', label: 'Trade / Facility License' },
  { value: 'tax_id', label: 'GST / Tax ID Document' },
  { value: 'insurance', label: 'Liability Insurance' },
  { value: 'other', label: 'Other Verification Document' },
];

interface BusinessOnboardingSectionProps {
  business: BusinessPortalProfile;
  documents: BusinessVerificationDocItem[];
  categories: BusinessCategoryItem[];
  auditHistory: Array<{ id: string; action: string; summary: string; createdAt: string }>;
  memberRole?: BusinessStaffRole;
  onUpdated: () => Promise<void>;
}

export function BusinessOnboardingSection({
  business,
  documents,
  categories,
  auditHistory,
  memberRole,
  onUpdated,
}: BusinessOnboardingSectionProps) {
  const canEditProfile = memberRole !== 'service_staff';
  const categoryOptions =
    categories.length > 0 ? categories.map((c) => c.name) : [...MARKETPLACE_CATEGORIES];

  const [name, setName] = useState(business.name ?? '');
  const [businessType, setBusinessType] = useState(
    business.businessType || categoryOptions[0] || 'Pet grooming',
  );
  const [description, setDescription] = useState(business.description ?? '');
  const [email, setEmail] = useState(business.email ?? '');
  const [phone, setPhone] = useState(business.phone ?? '');
  const [address, setAddress] = useState(business.address ?? '');
  const [city, setCity] = useState(business.city ?? '');
  const [location, setLocation] = useState(business.location ?? '');
  const [website, setWebsite] = useState(business.website ?? '');
  const [registrationNumber, setRegistrationNumber] = useState(business.registrationNumber ?? '');
  const [timezone, setTimezone] = useState(business.timezone || 'Asia/Kolkata');
  const [supportedSpecies, setSupportedSpecies] = useState<string[]>(
    business.supportedSpecies?.length ? business.supportedSpecies : [...ALL_PET_SPECIES_OPTIONS],
  );
  const [operatingHours, setOperatingHours] = useState<
    Record<string, BusinessOperatingHoursEntry>
  >(() => {
    const base: Record<string, BusinessOperatingHoursEntry> = {};
    for (const day of WEEKDAYS) {
      base[day] = business.operatingHours?.[day] ?? {
        open: '09:00',
        close: '19:00',
        closed: day === 'sunday',
      };
    }
    return base;
  });

  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<string | null>(null);
  const [docCategory, setDocCategory] = useState('registration');
  const [docName, setDocName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const toggleSpecies = (sp: string) => {
    setSupportedSpecies((prev) =>
      prev.includes(sp) ? prev.filter((item) => item !== sp) : [...prev, sp],
    );
  };

  const handleHoursChange = (
    day: string,
    field: keyof BusinessOperatingHoursEntry,
    value: string | boolean,
  ) => {
    setOperatingHours((prev) => ({
      ...prev,
      [day]: {
        ...prev[day],
        [field]: value,
      },
    }));
  };

  const handleSave = async (e: FormEvent, resubmitForVerification = false) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (supportedSpecies.length === 0) {
      setError('Select at least one companion animal category your business serves.');
      return;
    }

    setSaving(true);
    try {
      const res = await saveBusinessOnboarding({
        name: name.trim(),
        businessType,
        description: description.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        location: location.trim() || null,
        website: website.trim() || null,
        registrationNumber: registrationNumber.trim() || null,
        timezone: timezone.trim() || 'Asia/Kolkata',
        operatingHours,
        supportedSpecies,
        resubmitForVerification,
      });
      await onUpdated();
      setSuccess(
        res.business.reverificationRequired
          ? 'Profile saved. Critical registration or category changes triggered admin re-verification.'
          : resubmitForVerification
            ? 'Business application resubmitted for administrator review.'
            : 'Business profile saved to PostgreSQL.',
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save business profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleMediaUpload = async (
    kind: 'logo' | 'cover' | 'gallery',
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSuccess(null);
    setUploadingKind(kind);
    try {
      await uploadBusinessMedia(kind, file);
      await onUpdated();
      setSuccess(
        kind === 'logo'
          ? 'Business logo uploaded.'
          : kind === 'cover'
            ? 'Cover photo updated.'
            : 'Gallery photo added.',
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Image upload failed.'));
    } finally {
      setUploadingKind(null);
    }
  };

  const handleDeleteGallery = async (storagePath: string) => {
    setError(null);
    setSuccess(null);
    try {
      await deleteBusinessGalleryPhotoApi(storagePath);
      await onUpdated();
      setSuccess('Gallery photo removed.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not remove gallery photo.'));
    }
  };

  const handleUploadDoc = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSuccess(null);
    setUploadingKind('document');
    try {
      await uploadBusinessVerificationDocument(
        file,
        docCategory,
        docName.trim() || file.name,
      );
      setDocName('');
      await onUpdated();
      setSuccess('Verification document uploaded securely.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Document upload failed.'));
    } finally {
      setUploadingKind(null);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    setError(null);
    setSuccess(null);
    try {
      await deleteBusinessVerificationDocument(docId);
      await onUpdated();
      setSuccess('Verification document removed.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not remove document.'));
    }
  };

  const needsResubmit =
    business.verificationStatus === 'rejected' ||
    business.verificationStatus === 'requires_info';

  return (
    <div className="space-y-6">
      {/* Verification Banner */}
      <div
        className={`rounded-2xl border p-5 sm:p-6 ${
          business.isSuspended
            ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900'
            : business.verificationStatus === 'verified'
              ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900'
              : business.verificationStatus === 'rejected'
                ? 'bg-red-50/80 dark:bg-red-950/25 border-red-200 dark:border-red-900'
                : 'bg-[#FAF8FF] dark:bg-[#161326] border-violet-200 dark:border-violet-900/70'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              {business.isSuspended ? (
                <span className="text-red-700 dark:text-red-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> Business Suspended
                </span>
              ) : business.verificationStatus === 'verified' ? (
                <span className="text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Verified Marketplace Business
                </span>
              ) : (
                <span className="text-violet-800 dark:text-violet-300 flex items-center gap-1.5 capitalize">
                  <Building2 className="w-4 h-4" /> Verification Status:{' '}
                  {business.verificationStatus.replace('_', ' ')}
                </span>
              )}
              {business.reverificationRequired && (
                <span className="text-amber-700 dark:text-amber-300">
                  · Re-verification pending
                </span>
              )}
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300">
              {business.isSuspended
                ? `Marketplace visibility and booking updates are paused. ${business.suspendedReason || ''}`
                : business.verificationStatus === 'verified'
                  ? 'Your business is live on the PetOo Marketplace. Note: modifying your business name, category, or registration number will trigger admin re-verification.'
                  : business.verificationStatus === 'requires_info'
                    ? `Admin requested more information: ${business.infoRequestedReason || 'Please update your details or upload supporting registration documents and resubmit.'}`
                    : business.verificationStatus === 'rejected'
                      ? `Application rejected: ${business.rejectionReason || 'Update your business details and documents, then resubmit for review.'}`
                      : 'Complete your profile details and upload verification documents below. Admin approval is required before your services can be published to pet owners.'}
            </p>
          </div>
          {needsResubmit && !business.isSuspended && canEditProfile && (
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSave(e, true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl shrink-0 cursor-pointer disabled:opacity-60"
            >
              Save &amp; Resubmit for Review
            </button>
          )}
        </div>
      </div>

      {!canEditProfile && (
        <p className="text-xs text-slate-600 dark:text-slate-400 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
          You are signed in as Service Staff. Only Business Owners and Business Managers can edit storefront credentials or upload verification documents.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </p>
      )}

      {/* Brand Visuals: Cover, Logo, Gallery */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Studio Visuals &amp; Gallery
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Stored securely in Supabase Storage and shown on your public marketplace profile.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Logo */}
          <div className="bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Business Logo
            </span>
            <div className="flex items-center gap-3">
              {business.logoUrl ? (
                <img
                  src={business.logoUrl}
                  alt={`${business.name} logo`}
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-violet-100 dark:bg-violet-950/60 text-violet-800 dark:text-violet-300 flex items-center justify-center font-display font-bold text-lg">
                  {business.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-800 dark:text-violet-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingKind === 'logo' ? 'Uploading...' : 'Upload Logo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleMediaUpload('logo', e)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Cover Photo */}
          <div className="lg:col-span-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Cover Banner
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-violet-800 dark:text-violet-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{uploadingKind === 'cover' ? 'Uploading...' : 'Change Cover'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleMediaUpload('cover', e)}
                  className="sr-only"
                />
              </label>
            </div>
            {business.coverPhotoUrl ? (
              <img
                src={business.coverPhotoUrl}
                alt={`${business.name} cover`}
                className="w-full h-32 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-full h-32 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
                Upload a 16:9 studio or storefront photo to feature on your profile
              </div>
            )}
          </div>
        </div>

        {/* Gallery */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Facility Gallery ({business.galleryUrls.length} / 8)
            </span>
            {business.galleryUrls.length < 8 && (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{uploadingKind === 'gallery' ? 'Uploading...' : 'Add Gallery Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleMediaUpload('gallery', e)}
                  className="sr-only"
                />
              </label>
            )}
          </div>
          {business.galleryUrls.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {business.galleryUrls.map((url, idx) => {
                const path = business.galleryPaths[idx];
                return (
                  <div
                    key={path || url}
                    className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-[4/3]"
                  >
                    <img src={url} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                    {path && (
                      <button
                        type="button"
                        onClick={() => handleDeleteGallery(path)}
                        aria-label="Remove gallery photo"
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 text-white opacity-90 hover:bg-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Core Business Details Form */}
      <form
        onSubmit={(e) => handleSave(e, false)}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
      >
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Business Identity &amp; Operations
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Keep contact info, service areas, hours, and supported species accurate for pet parents.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Business Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-violet-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Primary Category *
            </label>
            <select
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-violet-600"
            >
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            About Your Business
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe your facilities, safety standards, experience, and animal care expertise..."
            className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-violet-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Business Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Registration / License #
            </label>
            <input
              type="text"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="e.g. UDYAM / Municipal ID"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Street Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              City
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Bengaluru"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Neighborhood / Service Area
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Indiranagar, Koramangala"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Website
            </label>
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Operating Timezone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Supported Species */}
        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Supported Pet Categories *
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {ALL_PET_SPECIES_OPTIONS.map((sp) => {
              const checked = supportedSpecies.includes(sp);
              return (
                <label
                  key={sp}
                  className={`flex items-center gap-2 px-3 py-2 text-xs rounded-xl border cursor-pointer transition-colors ${
                    checked
                      ? 'bg-violet-50 dark:bg-violet-950/40 border-violet-500 text-violet-900 dark:text-violet-200 font-medium'
                      : 'bg-[#FAFBF9] dark:bg-[#0B1120] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSpecies(sp)}
                    className="accent-violet-700"
                  />
                  <span className="truncate">{sp}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Operating Hours */}
        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Weekly Operating Hours
          </span>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {WEEKDAYS.map((day) => {
              const entry = operatingHours[day] ?? { open: '09:00', close: '19:00', closed: false };
              return (
                <div
                  key={day}
                  className="flex items-center justify-between gap-2 px-3 py-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl text-xs"
                >
                  <span className="capitalize font-medium text-slate-800 dark:text-slate-200 w-24">
                    {day}
                  </span>
                  <label className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(entry.closed)}
                      onChange={(e) => handleHoursChange(day, 'closed', e.target.checked)}
                      className="accent-violet-700"
                    />
                    <span>Closed</span>
                  </label>
                  {!entry.closed ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="time"
                        value={entry.open}
                        onChange={(e) => handleHoursChange(day, 'open', e.target.value)}
                        className="px-2 py-1 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                      />
                      <span className="text-slate-400">–</span>
                      <input
                        type="time"
                        value={entry.close}
                        onChange={(e) => handleHoursChange(day, 'close', e.target.value)}
                        className="px-2 py-1 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  ) : (
                    <span className="text-slate-400 dark:text-slate-500 italic pr-2">Closed all day</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {canEditProfile && (
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Business Profile'}
            </button>
          </div>
        )}
      </form>

      {/* Verification Documents */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Verification Documents
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Upload PDF or image scans of your registration, trade license, tax ID, or insurance.
          </p>
        </div>

        {canEditProfile && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Document Type
            </label>
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            >
              {DOC_CATEGORIES.map((dc) => (
                <option key={dc.value} value={dc.value}>
                  {dc.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Document Title (optional)
            </label>
            <input
              type="text"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="e.g. Karnataka Trade License 2026"
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>
          <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{uploadingKind === 'document' ? 'Uploading...' : 'Upload PDF / Image'}</span>
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={handleUploadDoc}
              className="sr-only"
            />
          </label>
        </div>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {documents.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
              No verification documents uploaded yet.
            </p>
          ) : (
            documents.map((doc) => (
              <div key={doc.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex items-center gap-3">
                  <FileText className="w-4 h-4 text-violet-700 dark:text-violet-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {doc.documentName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                      {doc.documentCategory.replace(/_/g, ' ')} ·{' '}
                      <span className="tabular-nums">{Math.max(1, Math.round(doc.byteSize / 1024))} KB</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {doc.signedUrl && (
                    <a
                      href={doc.signedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span>View</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {canEditProfile && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(doc.id)}
                      aria-label="Delete verification document"
                      className="p-1.5 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Audit History */}
      {auditHistory.length > 0 && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <History className="w-4 h-4 text-slate-500" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Verification &amp; Profile Activity Log
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {auditHistory.slice(0, 8).map((item) => (
              <div key={item.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                    {item.action.replace(/_/g, ' ')}
                  </span>
                  <span className="text-slate-600 dark:text-slate-400"> · {item.summary}</span>
                </div>
                <span className="text-slate-400 dark:text-slate-500 font-mono tabular-nums shrink-0">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
