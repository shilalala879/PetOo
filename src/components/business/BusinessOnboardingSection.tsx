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

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42] transition-colors';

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
        className={`earthy-card rounded-3xl p-5 sm:p-6 ${
          business.isSuspended || business.verificationStatus === 'rejected'
            ? 'border-red-300 dark:border-red-900'
            : business.verificationStatus === 'verified'
              ? 'border-[#788653]/45 dark:border-[#A1AD75]/45'
              : 'border-[#E9B78F] dark:border-[#8C5B36]'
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
                <span className="text-[#788653] dark:text-[#A1AD75] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Verified Marketplace Business
                </span>
              ) : (
                <span className="text-[#A95025] dark:text-[#E9B78F] flex items-center gap-1.5 capitalize">
                  <Building2 className="w-4 h-4" /> Verification Status:{' '}
                  {business.verificationStatus.replace('_', ' ')}
                </span>
              )}
              {business.reverificationRequired && (
                <span className="text-[#A95025] dark:text-[#E9B78F]">
                  · Re-verification pending
                </span>
              )}
            </div>
            <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">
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
              className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
            >
              Save &amp; Resubmit for Review
            </button>
          )}
        </div>
      </div>

      {!canEditProfile && (
        <p className="text-xs text-[#876A55] dark:text-[#C5A58C] earthy-card rounded-2xl px-4 py-3">
          You are signed in as Service Staff. Only Business Owners and Business Managers can edit
          storefront credentials or upload verification documents.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-[#788653] dark:text-[#A1AD75] bg-[#F5E6D5]/80 dark:bg-[#402B1E] border border-[#788653]/35 dark:border-[#A1AD75]/35 rounded-2xl px-4 py-3 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </p>
      )}

      {/* Brand Visuals: Cover, Logo, Gallery */}
      <div className="earthy-card rounded-3xl p-6 space-y-6">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Studio Visuals &amp; Gallery
          </h3>
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
            Stored securely in Supabase Storage and shown on your public marketplace profile.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Logo */}
          <div className="bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl p-4 space-y-3">
            <span className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] block">
              Business Logo
            </span>
            <div className="flex items-center gap-3">
              {business.logoUrl ? (
                <img
                  src={business.logoUrl}
                  alt={`${business.name} logo`}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover border border-[#E8D3BF] dark:border-[#57402F]"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] text-[#A95025] dark:text-[#E9B78F] flex items-center justify-center font-display font-bold text-lg">
                  {business.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer transition-colors">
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
          <div className="lg:col-span-2 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                Cover Banner
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer transition-colors">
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
                referrerPolicy="no-referrer"
                className="w-full h-32 object-cover rounded-xl border border-[#E8D3BF] dark:border-[#57402F]"
              />
            ) : (
              <div className="w-full h-32 rounded-xl border border-dashed border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center text-xs text-[#876A55] dark:text-[#C5A58C]">
                Upload a 16:9 studio or storefront photo to feature on your profile
              </div>
            )}
          </div>
        </div>

        {/* Gallery */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
              Facility Gallery ({business.galleryUrls.length} / 8)
            </span>
            {business.galleryUrls.length < 8 && (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer transition-colors">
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
                    className="relative group rounded-2xl overflow-hidden border border-[#E8D3BF] dark:border-[#57402F] aspect-[4/3]"
                  >
                    <img
                      src={url}
                      alt={`Gallery ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {path && (
                      <button
                        type="button"
                        onClick={() => handleDeleteGallery(path)}
                        aria-label="Remove gallery photo"
                        className="absolute top-2 right-2 p-1.5 rounded-xl bg-[#21150F]/80 text-[#FFF9F2] opacity-90 hover:bg-red-600 cursor-pointer"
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
        className="earthy-card rounded-3xl p-6 space-y-5"
      >
        <div>
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Business Identity &amp; Operations
          </h3>
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
            Keep contact info, service areas, hours, and supported species accurate for pet parents.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Business Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Primary Category *
            </label>
            <select
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value)}
              className={INPUT_CLASS}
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
          <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
            About Your Business
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe your facilities, safety standards, experience, and animal care expertise..."
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Business Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98..."
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Registration / License #
            </label>
            <input
              type="text"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="e.g. UDYAM / Municipal ID"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Street Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              City
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Bengaluru"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Neighborhood / Service Area
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Indiranagar, Koramangala"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Website
            </label>
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://..."
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
              Operating Timezone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className={INPUT_CLASS}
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
          <span className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-2">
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
                      ? 'bg-[#F0DCC8] dark:bg-[#402B1E] border-[#A95025] dark:border-[#D77A42] text-[#A95025] dark:text-[#E9B78F] font-semibold'
                      : 'bg-[#F5E6D5]/65 dark:bg-[#21150F] border-[#E8D3BF] dark:border-[#57402F] text-[#876A55] dark:text-[#C5A58C]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSpecies(sp)}
                    className="accent-[#A95025] dark:accent-[#D77A42]"
                  />
                  <span className="truncate">{sp}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Operating Hours */}
        <div>
          <span className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-2">
            Weekly Operating Hours
          </span>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {WEEKDAYS.map((day) => {
              const entry = operatingHours[day] ?? { open: '09:00', close: '19:00', closed: false };
              return (
                <div
                  key={day}
                  className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-xs"
                >
                  <span className="capitalize font-medium text-[#60351F] dark:text-[#FFF1E3] w-24">
                    {day}
                  </span>
                  <label className="flex items-center gap-1.5 text-[#876A55] dark:text-[#C5A58C] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(entry.closed)}
                      onChange={(e) => handleHoursChange(day, 'closed', e.target.checked)}
                      className="accent-[#A95025] dark:accent-[#D77A42]"
                    />
                    <span>Closed</span>
                  </label>
                  {!entry.closed ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="time"
                        value={entry.open}
                        onChange={(e) => handleHoursChange(day, 'open', e.target.value)}
                        className="px-2 py-1 bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-lg text-[#60351F] dark:text-[#FFF1E3] font-mono tabular-nums"
                      />
                      <span className="text-[#876A55] dark:text-[#C5A58C]">–</span>
                      <input
                        type="time"
                        value={entry.close}
                        onChange={(e) => handleHoursChange(day, 'close', e.target.value)}
                        className="px-2 py-1 bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-lg text-[#60351F] dark:text-[#FFF1E3] font-mono tabular-nums"
                      />
                    </div>
                  ) : (
                    <span className="text-[#876A55] dark:text-[#C5A58C] italic pr-2">
                      Closed all day
                    </span>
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
              className="px-5 py-2.5 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 cursor-pointer transition-colors"
            >
              {saving ? 'Saving...' : 'Save Business Profile'}
            </button>
          </div>
        )}
      </form>

      {/* Verification Documents */}
      <div className="earthy-card rounded-3xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Verification Documents
          </h3>
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
            Upload PDF or image scans of your registration, trade license, tax ID, or insurance.
          </p>
        </div>

        {canEditProfile && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Document Type
              </label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className={INPUT_CLASS}
              >
                {DOC_CATEGORIES.map((dc) => (
                  <option key={dc.value} value={dc.value}>
                    {dc.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Document Title (optional)
              </label>
              <input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="e.g. Karnataka Trade License 2026"
                className={INPUT_CLASS}
              />
            </div>
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#788653] hover:bg-[#647142] dark:bg-[#A1AD75] dark:hover:bg-[#B2BD88] rounded-xl cursor-pointer transition-colors">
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

        <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
          {documents.length === 0 ? (
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-3">
              No verification documents uploaded yet.
            </p>
          ) : (
            documents.map((doc) => (
              <div key={doc.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex items-center gap-3">
                  <FileText className="w-4 h-4 text-[#A95025] dark:text-[#D77A42] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#60351F] dark:text-[#FFF1E3] truncate">
                      {doc.documentName}
                    </p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] capitalize">
                      {doc.documentCategory.replace(/_/g, ' ')} ·{' '}
                      <span className="tabular-nums">
                        {Math.max(1, Math.round(doc.byteSize / 1024))} KB
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {doc.signedUrl && (
                    <a
                      href={doc.signedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E]"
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
                      className="p-1.5 text-[#876A55] hover:text-red-600 dark:text-[#C5A58C] dark:hover:text-red-400 cursor-pointer"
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
        <div className="earthy-card rounded-3xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <History className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C]" />
            <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Verification &amp; Profile Activity Log
            </h3>
          </div>
          <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
            {auditHistory.slice(0, 8).map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3] capitalize">
                    {item.action.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[#876A55] dark:text-[#C5A58C]"> · {item.summary}</span>
                </div>
                <span className="text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums shrink-0">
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
