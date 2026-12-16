import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  createBusinessServiceApi,
  deleteBusinessServiceImage,
  fetchBusinessOwnServices,
  updateBusinessServiceApi,
  uploadBusinessServiceImage,
} from '../../lib/marketplaceApi';
import {
  ALL_PET_SPECIES_OPTIONS,
  formatMoneyFromCents,
  MARKETPLACE_CATEGORIES,
  ServiceCategoryVisual,
} from '../../lib/marketplaceCategories';
import type {
  BusinessCategoryItem,
  BusinessPortalProfile,
  BusinessServiceItem,
  BusinessStaffRole,
} from '../../types/petoo';

const INPUT_CLASS =
  'w-full px-3.5 py-2 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42] transition-colors';

interface BusinessServicesSectionProps {
  business: BusinessPortalProfile;
  categories: BusinessCategoryItem[];
  memberRole?: BusinessStaffRole;
  onRefreshDashboard: () => Promise<void>;
}

export function BusinessServicesSection({
  business,
  categories,
  memberRole,
  onRefreshDashboard,
}: BusinessServicesSectionProps) {
  const canManageServices = memberRole !== 'service_staff';
  const categoryOptions =
    categories.length > 0 ? categories.map((c) => c.name) : [...MARKETPLACE_CATEGORIES];

  const [services, setServices] = useState<BusinessServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingService, setEditingService] = useState<BusinessServiceItem | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState(categoryOptions[0] || 'Pet grooming');
  const [description, setDescription] = useState('');
  const [priceInr, setPriceInr] = useState('799');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [serviceLocation, setServiceLocation] = useState('In-Studio');
  const [bookingPolicy, setBookingPolicy] = useState(
    'Free cancellation up to 12 hours before appointment.',
  );
  const [supportedSpecies, setSupportedSpecies] = useState<string[]>(
    business.supportedSpecies?.length ? business.supportedSpecies : ['Dogs', 'Cats'],
  );
  const [publishNow, setPublishNow] = useState(false);

  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isVerified = business.verificationStatus === 'verified' && !business.isSuspended;

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchBusinessOwnServices();
      setServices(res.services);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load services.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const openCreateForm = () => {
    setEditingService(null);
    setName('');
    setCategory(business.businessType || categoryOptions[0] || 'Pet grooming');
    setDescription('');
    setPriceInr('799');
    setDurationMinutes('60');
    setServiceLocation('In-Studio');
    setBookingPolicy('Free cancellation up to 12 hours before appointment.');
    setSupportedSpecies(
      business.supportedSpecies?.length ? business.supportedSpecies : ['Dogs', 'Cats'],
    );
    setPublishNow(isVerified);
    setFormOpen(true);
    setError(null);
  };

  const openEditForm = (svc: BusinessServiceItem) => {
    setEditingService(svc);
    setName(svc.name);
    setCategory(svc.category);
    setDescription(svc.description ?? '');
    setPriceInr(String(Math.round((svc.priceCents ?? 0) / 100)));
    setDurationMinutes(String(svc.durationMinutes ?? 60));
    setServiceLocation(svc.serviceLocation || 'In-Studio');
    setBookingPolicy(svc.bookingPolicy ?? '');
    setSupportedSpecies(
      svc.supportedSpeciesSlugs?.length ? svc.supportedSpeciesSlugs : [...ALL_PET_SPECIES_OPTIONS],
    );
    setPublishNow(svc.isActive);
    setFormOpen(true);
    setError(null);
  };

  const toggleSpecies = (sp: string) => {
    setSupportedSpecies((prev) =>
      prev.includes(sp) ? prev.filter((item) => item !== sp) : [...prev, sp],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const priceNum = Number(priceInr);
    const durNum = Number(durationMinutes);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setError('Enter a valid INR price.');
      return;
    }
    if (!Number.isFinite(durNum) || durNum < 15) {
      setError('Duration must be at least 15 minutes.');
      return;
    }
    if (supportedSpecies.length === 0) {
      setError('Select at least one supported pet category.');
      return;
    }

    setSaving(true);
    try {
      const matchedCat = categories.find(
        (c) => c.name.toLowerCase() === category.trim().toLowerCase(),
      );
      if (editingService) {
        await updateBusinessServiceApi(editingService.id, {
          name: name.trim(),
          category,
          description: description.trim() || null,
          priceInr: priceNum,
          durationMinutes: durNum,
          serviceLocation: serviceLocation.trim() || 'In-Studio',
          bookingPolicy: bookingPolicy.trim() || null,
          supportedSpeciesSlugs: supportedSpecies,
          isActive: isVerified ? publishNow : false,
        });
        setSuccess(`Updated "${name.trim()}".`);
      } else {
        await createBusinessServiceApi({
          name: name.trim(),
          category,
          categoryId: matchedCat?.id ?? null,
          description: description.trim() || null,
          priceInr: priceNum,
          durationMinutes: durNum,
          serviceLocation: serviceLocation.trim() || 'In-Studio',
          bookingPolicy: bookingPolicy.trim() || null,
          supportedSpeciesSlugs: supportedSpecies,
          isActive: isVerified ? publishNow : false,
        });
        setSuccess(
          isVerified && publishNow
            ? `Published "${name.trim()}" to the PetOo Marketplace.`
            : `Saved "${name.trim()}" as a draft.`,
        );
      }
      setFormOpen(false);
      setEditingService(null);
      await Promise.all([loadServices(), onRefreshDashboard()]);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save service.'));
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (svc: BusinessServiceItem) => {
    setError(null);
    setSuccess(null);
    try {
      await updateBusinessServiceApi(svc.id, { isActive: !svc.isActive, isArchived: false });
      await Promise.all([loadServices(), onRefreshDashboard()]);
      setSuccess(!svc.isActive ? `"${svc.name}" is now live.` : `"${svc.name}" moved to drafts.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not change publish state.'));
    }
  };

  const handleArchiveToggle = async (svc: BusinessServiceItem) => {
    setError(null);
    setSuccess(null);
    try {
      await updateBusinessServiceApi(svc.id, {
        isArchived: !svc.isArchived,
        isActive: !svc.isArchived ? false : svc.isActive,
      });
      await Promise.all([loadServices(), onRefreshDashboard()]);
      setSuccess(!svc.isArchived ? `"${svc.name}" archived.` : `"${svc.name}" restored.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update archive status.'));
    }
  };

  const handleImageUpload = async (serviceId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSuccess(null);
    setUploadingId(serviceId);
    try {
      await uploadBusinessServiceImage(serviceId, file);
      await loadServices();
      setSuccess('Service photo added.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to upload service photo.'));
    } finally {
      setUploadingId(null);
    }
  };

  const handleRemoveImage = async (serviceId: string, storagePath: string) => {
    setError(null);
    try {
      await deleteBusinessServiceImage(serviceId, storagePath);
      await loadServices();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to remove service photo.'));
    }
  };

  const filtered = services.filter((svc) => {
    if (filterMode === 'published') return svc.isActive && !svc.isArchived;
    if (filterMode === 'draft') return !svc.isActive && !svc.isArchived;
    if (filterMode === 'archived') return svc.isArchived;
    return !svc.isArchived;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="earthy-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Service Catalog
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Create species-aware services priced in INR (₹).{' '}
            {!isVerified && 'Drafts can be created anytime; publishing requires admin verification.'}
            {!canManageServices && ' Read-only view for Service Staff.'}
          </p>
        </div>
        {canManageServices && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Service</span>
          </button>
        )}
      </div>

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

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: 'Active Catalog' },
            { id: 'published', label: 'Published' },
            { id: 'draft', label: 'Drafts' },
            { id: 'archived', label: 'Archived' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterMode(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
              filterMode === tab.id
                ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] dark:text-[#21150F] border-[#A95025] dark:border-[#D77A42]'
                : 'bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Create / Edit Modal Panel */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="earthy-card border-[#A95025]/45 dark:border-[#D77A42]/45 rounded-3xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              {editingService ? `Edit "${editingService.name}"` : 'New Marketplace Service'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1.5 rounded-xl text-[#876A55] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Service Title *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Full Coat Spa & Deshedding"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Price (₹ INR) *
              </label>
              <input
                type="number"
                required
                min={0}
                max={500000}
                step="1"
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Duration (minutes) *
              </label>
              <input
                type="number"
                required
                min={15}
                max={720}
                step="15"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Service Location
              </label>
              <select
                value={serviceLocation}
                onChange={(e) => setServiceLocation(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="In-Studio">In-Studio / Facility</option>
                <option value="Home Visit">Home Visit (Doorstep)</option>
                <option value="Pickup & Drop">Pickup &amp; Drop Included</option>
                <option value="Outdoor / Neighborhood">Outdoor / Neighborhood</option>
                <option value="Virtual Consultation">Virtual / Remote</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
              Service Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detail what is included, safety precautions, and handling approach..."
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
              Booking &amp; Cancellation Policy
            </label>
            <input
              type="text"
              value={bookingPolicy}
              onChange={(e) => setBookingPolicy(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-2">
              Supported Pet Categories *
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ALL_PET_SPECIES_OPTIONS.map((sp) => {
                const checked = supportedSpecies.includes(sp);
                return (
                  <label
                    key={sp}
                    className={`flex items-center gap-2 px-3 py-1.5 text-xs rounded-xl border cursor-pointer transition-colors ${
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

          <label className="flex items-center gap-2 text-xs text-[#60351F] dark:text-[#FFF1E3] cursor-pointer">
            <input
              type="checkbox"
              checked={isVerified ? publishNow : false}
              disabled={!isVerified}
              onChange={(e) => setPublishNow(e.target.checked)}
              className="accent-[#A95025] dark:accent-[#D77A42]"
            />
            <span>
              Publish immediately to Pet Owner Marketplace{' '}
              {!isVerified && '(available after admin verification)'}
            </span>
          </label>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 cursor-pointer transition-colors"
            >
              {saving ? 'Saving...' : editingService ? 'Save Changes' : 'Create Service'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[#876A55] dark:text-[#C5A58C] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] rounded-xl cursor-pointer transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Services List */}
      {loading ? (
        <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
          Loading service catalog...
        </div>
      ) : filtered.length === 0 ? (
        <div className="earthy-card rounded-3xl p-8 text-center space-y-3">
          <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">
            No services in this view yet. Create your first service package to show pet parents what
            you offer.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((svc) => (
            <div key={svc.id} className="earthy-card rounded-3xl overflow-hidden flex flex-col">
              <div className="aspect-[16/9] bg-[#F5E6D5]/70 dark:bg-[#21150F] relative overflow-hidden">
                <ServiceCategoryVisual
                  category={svc.category}
                  imageUrl={svc.primaryImageUrl}
                  alt={svc.name}
                  className="w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#21150F]/60 via-transparent to-transparent"
                />
                <span className="absolute bottom-3 left-3 text-[11px] font-semibold uppercase tracking-wider text-[#FFF9F2] drop-shadow-sm">
                  {svc.isArchived ? 'Archived' : svc.isActive ? 'Published' : 'Draft'}
                </span>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#A95025] dark:text-[#E9B78F]">
                        {svc.category} · {svc.serviceLocation}
                      </p>
                      <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3] mt-0.5">
                        {svc.name}
                      </h3>
                    </div>
                    <p className="font-mono text-base font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums shrink-0">
                      {formatMoneyFromCents(svc.priceCents, svc.currency)}
                    </p>
                  </div>

                  {svc.description && (
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] line-clamp-2">
                      {svc.description}
                    </p>
                  )}

                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                    {svc.durationMinutes} mins · Supports:{' '}
                    {svc.supportedSpeciesSlugs.join(', ') || 'All species'}
                  </p>

                  {/* Service Image Strip */}
                  {svc.imageUrls.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {svc.imageUrls.map((url, idx) => {
                        const path = svc.imagePaths[idx];
                        return (
                          <div
                            key={path || url}
                            className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#E8D3BF] dark:border-[#57402F]"
                          >
                            <img
                              src={url}
                              alt={`${svc.name} ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            {path && canManageServices && (
                              <button
                                type="button"
                                onClick={() => handleRemoveImage(svc.id, path)}
                                aria-label="Remove service image"
                                className="absolute inset-0 bg-[#21150F]/70 opacity-0 hover:opacity-100 flex items-center justify-center text-[#FFF9F2] cursor-pointer"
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

                {canManageServices && (
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E8D3BF] dark:border-[#57402F]">
                    <button
                      type="button"
                      onClick={() => openEditForm(svc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    {!svc.isArchived && (
                      <button
                        type="button"
                        disabled={!isVerified && !svc.isActive}
                        onClick={() => handleTogglePublish(svc)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        {svc.isActive ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        {svc.isActive ? 'Unpublish' : 'Publish'}
                      </button>
                    )}

                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer transition-colors">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{uploadingId === svc.id ? 'Uploading...' : 'Add Photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => handleImageUpload(svc.id, e)}
                        className="sr-only"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => handleArchiveToggle(svc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] ml-auto cursor-pointer transition-colors"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      {svc.isArchived ? 'Restore' : 'Archive'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
