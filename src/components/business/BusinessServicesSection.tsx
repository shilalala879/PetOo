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
  const [bookingPolicy, setBookingPolicy] = useState('Free cancellation up to 12 hours before appointment.');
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
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Service Catalog
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Create species-aware services priced in INR (₹). {!isVerified && 'Drafts can be created anytime; publishing requires admin verification.'}
            {!canManageServices && ' Read-only view for Service Staff.'}
          </p>
        </div>
        {canManageServices && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Service</span>
          </button>
        )}
      </div>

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
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
              filterMode === tab.id
                ? 'bg-violet-700 text-white border-violet-700'
                : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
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
          className="bg-white dark:bg-[#111827] border-2 border-violet-200 dark:border-violet-900 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {editingService ? `Edit "${editingService.name}"` : 'New Marketplace Service'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Service Title *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Full Coat Spa & Deshedding"
                className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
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
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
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
                className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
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
                className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Service Location
              </label>
              <select
                value={serviceLocation}
                onChange={(e) => setServiceLocation(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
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
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Service Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detail what is included, safety precautions, and handling approach..."
              className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Booking &amp; Cancellation Policy
            </label>
            <input
              type="text"
              value={bookingPolicy}
              onChange={(e) => setBookingPolicy(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Supported Pet Categories *
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ALL_PET_SPECIES_OPTIONS.map((sp) => {
                const checked = supportedSpecies.includes(sp);
                return (
                  <label
                    key={sp}
                    className={`flex items-center gap-2 px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${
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

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isVerified ? publishNow : false}
              disabled={!isVerified}
              onChange={(e) => setPublishNow(e.target.checked)}
              className="accent-violet-700"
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
              className="px-5 py-2 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : editingService ? 'Save Changes' : 'Create Service'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Services List */}
      {loading ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading service catalog...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No services in this view yet. Create your first service package to show pet parents what you offer.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((svc) => (
            <div
              key={svc.id}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/9] bg-[#FAF8FF] dark:bg-[#0B1120] relative overflow-hidden">
                <ServiceCategoryVisual
                  category={svc.category}
                  imageUrl={svc.primaryImageUrl}
                  alt={svc.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg ${
                      svc.isArchived
                        ? 'bg-slate-800/85 text-slate-100'
                        : svc.isActive
                          ? 'bg-emerald-700/90 text-white'
                          : 'bg-amber-600/90 text-white'
                    }`}
                  >
                    {svc.isArchived ? 'Archived' : svc.isActive ? 'Published' : 'Draft'}
                  </span>
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
                        {svc.category} · {svc.serviceLocation}
                      </p>
                      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {svc.name}
                      </h3>
                    </div>
                    <p className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                      {formatMoneyFromCents(svc.priceCents, svc.currency)}
                    </p>
                  </div>

                  {svc.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {svc.description}
                    </p>
                  )}

                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {svc.durationMinutes} mins · Supports:{' '}
                    {svc.supportedSpeciesSlugs.join(', ') || 'All species'}
                  </p>

                  {/* Service Image Strip */}
                  {svc.imageUrls.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {svc.imageUrls.map((url, idx) => {
                        const path = svc.imagePaths[idx];
                        return (
                          <div key={path || url} className="relative w-14 h-14 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                            <img src={url} alt={`${svc.name} ${idx + 1}`} className="w-full h-full object-cover" />
                            {path && canManageServices && (
                              <button
                                type="button"
                                onClick={() => handleRemoveImage(svc.id, path)}
                                aria-label="Remove service image"
                                className="absolute inset-0 bg-slate-950/60 opacity-0 hover:opacity-100 flex items-center justify-center text-white cursor-pointer"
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
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => openEditForm(svc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    {!svc.isArchived && (
                      <button
                        type="button"
                        disabled={!isVerified && !svc.isActive}
                        onClick={() => handleTogglePublish(svc)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-800 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 rounded-lg hover:bg-violet-100 dark:hover:bg-violet-950/70 disabled:opacity-50 cursor-pointer"
                      >
                        {svc.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {svc.isActive ? 'Unpublish' : 'Publish'}
                      </button>
                    )}

                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 ml-auto cursor-pointer"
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
