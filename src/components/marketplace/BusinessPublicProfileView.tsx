import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  Globe,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Star,
  Upload,
  X,
} from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  createOwnerMarketplaceBooking,
  fetchBusinessAvailableSlots,
  fetchPublicBusinessProfile,
  openBusinessChatConversation,
  reportMarketplaceReviewApi,
  reportMarketplaceServiceApi,
  uploadOwnerBookingAttachment,
} from '../../lib/marketplaceApi';
import { formatMoneyFromCents, ServiceCategoryVisual } from '../../lib/marketplaceCategories';
import type {
  BusinessServiceItem,
  MarketplaceBusinessProfileDetail,
  PetRecord,
} from '../../types/petoo';

const DAY_ORDER = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

interface BusinessPublicProfileViewProps {
  businessId: string;
  pets?: PetRecord[];
  isAuthenticatedOwner?: boolean;
  onBack: () => void;
  onAddPetFirst?: () => void;
  onRequireSignIn?: () => void;
  onBooked?: () => void;
  onOpenChat?: (conversationId: string) => void;
}

export function BusinessPublicProfileView({
  businessId,
  pets = [],
  isAuthenticatedOwner = false,
  onBack,
  onAddPetFirst,
  onRequireSignIn,
  onBooked,
  onOpenChat,
}: BusinessPublicProfileViewProps) {
  const [detail, setDetail] = useState<MarketplaceBusinessProfileDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Booking modal state
  const [bookingService, setBookingService] = useState<BusinessServiceItem | null>(null);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [bookingDate, setBookingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [selectedStartTime, setSelectedStartTime] = useState('');
  const [serviceLocation, setServiceLocation] = useState('');
  const [ownerNotes, setOwnerNotes] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  const [slots, setSlots] = useState<
    Array<{
      startTime: string;
      endTime: string;
      available: boolean;
      remainingSpots: number;
      timezone: string;
    }>
  >([]);
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // Report state
  const [reportingTarget, setReportingTarget] = useState<{
    type: 'service' | 'review';
    id: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPublicBusinessProfile(businessId);
      setDetail(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load business profile.'));
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const loadSlots = useCallback(
    async (svcId: string, date: string, staffId?: string) => {
      setSlotsLoading(true);
      setBlockedReason(null);
      try {
        const res = await fetchBusinessAvailableSlots({
          businessId,
          serviceId: svcId,
          date,
          staffId: staffId || null,
        });
        setBlockedReason(res.blockedReason);
        setSlots(res.slots);
        setSelectedStartTime((prev) =>
          res.slots.some((s) => s.startTime === prev && s.available)
            ? prev
            : res.slots.find((s) => s.available)?.startTime ?? '',
        );
      } catch (err) {
        setBlockedReason(extractErrorMessage(err, 'Unable to fetch slots for this date.'));
        setSlots([]);
      } finally {
        setSlotsLoading(false);
      }
    },
    [businessId],
  );

  useEffect(() => {
    if (!bookingService || !bookingDate) return;
    loadSlots(bookingService.id, bookingDate, selectedStaffId);
  }, [bookingService, bookingDate, selectedStaffId, loadSlots]);

  const openBookModal = (svc: BusinessServiceItem) => {
    setError(null);
    setSuccess(null);
    if (!isAuthenticatedOwner) {
      onRequireSignIn?.();
      return;
    }
    if (pets.length === 0) {
      onAddPetFirst?.();
      return;
    }
    setBookingService(svc);
    setSelectedPetId(pets[0]?.id ?? '');
    setBookingDate(new Date().toISOString().slice(0, 10));
    setSelectedStaffId('');
    setSelectedStartTime('');
    setServiceLocation(svc.serviceLocation || 'In-Studio');
    setOwnerNotes('');
    setAttachmentFile(null);
  };

  const handleCreateBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (!bookingService || !selectedPetId || !selectedStartTime) return;
    setError(null);
    setSubmittingBooking(true);
    try {
      const res = await createOwnerMarketplaceBooking({
        businessId,
        serviceId: bookingService.id,
        petId: selectedPetId,
        bookingDate,
        startTime: selectedStartTime,
        staffId: selectedStaffId || null,
        timezone: detail?.business.timezone || 'Asia/Kolkata',
        serviceLocation: serviceLocation || bookingService.serviceLocation,
        ownerNotes: ownerNotes.trim() || null,
      });
      if (attachmentFile) {
        await uploadOwnerBookingAttachment(res.booking.id, attachmentFile).catch(() => undefined);
      }
      setBookingService(null);
      setSuccess(
        `Booking requested for ${bookingDate} at ${selectedStartTime}. Track updates in My Bookings.`,
      );
      onBooked?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to complete booking request.'));
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleMessageBusiness = async () => {
    if (!isAuthenticatedOwner) {
      onRequireSignIn?.();
      return;
    }
    try {
      const res = await openBusinessChatConversation({ businessId });
      onOpenChat?.(res.conversation.id);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to open chat with business.'));
    }
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportingTarget || reportReason.trim().length < 5) return;
    setError(null);
    try {
      if (reportingTarget.type === 'service') {
        await reportMarketplaceServiceApi(reportingTarget.id, reportReason.trim());
      } else {
        await reportMarketplaceReviewApi(reportingTarget.id, reportReason.trim());
      }
      setReportingTarget(null);
      setReportReason('');
      setSuccess('Report submitted for administrator review.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not submit report.'));
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
        Loading business storefront...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-4">
        <p className="text-sm text-red-700 dark:text-red-300">
          {error || 'Business profile is unavailable.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Marketplace
        </button>
      </div>
    );
  }

  const { business, services, reviews, ratingSummary, staff } = detail;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-violet-700 dark:hover:text-violet-400 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Marketplace
      </button>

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

      {/* Business Hero Card */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        {business.coverPhotoUrl ? (
          <img
            src={business.coverPhotoUrl}
            alt={`${business.name} banner`}
            className="w-full h-48 sm:h-60 object-cover"
          />
        ) : (
          <div className="w-full h-36 bg-gradient-to-r from-[#F3EEFF] via-[#FAF8FF] to-[#FFF6EC] dark:from-[#1B1630] dark:via-[#151829] dark:to-[#1F1A2C]" />
        )}

        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              {business.logoUrl ? (
                <img
                  src={business.logoUrl}
                  alt={business.name}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-800 dark:text-violet-300 flex items-center justify-center font-display font-bold text-2xl shrink-0">
                  {business.name.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                  <span className="text-violet-700 dark:text-violet-400">
                    {business.businessType}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified Business
                  </span>
                  {ratingSummary.averageRating !== null && (
                    <>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {ratingSummary.averageRating.toFixed(1)} ({ratingSummary.reviewCount})
                      </span>
                    </>
                  )}
                </div>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                  {business.name}
                </h1>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-3">
                  {(business.city || business.location || business.address) && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {[business.address, business.location, business.city]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  )}
                  {business.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      {business.phone}
                    </span>
                  )}
                  {business.website && (
                    <a
                      href={business.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-400 hover:underline"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      Website
                    </a>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleMessageBusiness}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>{isAuthenticatedOwner ? 'Message Business' : 'Sign In to Book or Message'}</span>
            </button>
          </div>

          {business.description && (
            <p className="text-sm text-slate-700 dark:text-slate-300 max-w-3xl">
              {business.description}
            </p>
          )}

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                Supported Companion Animals
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                {business.supportedSpecies.join(' · ')}
              </p>
              {staff.length > 0 && (
                <div className="mt-4">
                  <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    Care Specialists
                  </p>
                  <div className="space-y-1 text-slate-600 dark:text-slate-400">
                    {staff.map((m) => (
                      <p key={m.id}>
                        <strong className="text-slate-800 dark:text-slate-200">{m.fullName}</strong>
                        {m.specialization ? ` · ${m.specialization}` : ''}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                Operating Hours ({business.timezone})
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600 dark:text-slate-400 tabular-nums">
                {DAY_ORDER.map((day) => {
                  const h = business.operatingHours?.[day];
                  return (
                    <div key={day} className="flex justify-between">
                      <span className="capitalize">{day.slice(0, 3)}</span>
                      <span>{!h || h.closed ? 'Closed' : `${h.open}–${h.close}`}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {business.galleryUrls.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              {business.galleryUrls.map((url, idx) => (
                <img
                  key={url}
                  src={url}
                  alt={`${business.name} facility ${idx + 1}`}
                  className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200 dark:border-slate-700"
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Services List */}
      <div className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Available Services ({services.length})
        </h2>
        {services.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-sm text-slate-500">
            This business has not published services yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/9] bg-[#FAF8FF] dark:bg-[#0B1120] overflow-hidden">
                  <ServiceCategoryVisual
                    category={svc.category}
                    imageUrl={svc.primaryImageUrl}
                    alt={svc.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
                          {svc.category} · {svc.serviceLocation}
                        </p>
                        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                          {svc.name}
                        </h3>
                      </div>
                      <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                        {formatMoneyFromCents(svc.priceCents, svc.currency)}
                      </span>
                    </div>
                    {svc.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {svc.description}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <Clock className="w-3.5 h-3.5 inline mr-1" />
                      {svc.durationMinutes} mins · {svc.supportedSpeciesSlugs.join(', ')}
                    </p>
                    {svc.bookingPolicy && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Policy: {svc.bookingPolicy}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => openBookModal(svc)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Book Service</span>
                    </button>
                    {isAuthenticatedOwner && (
                      <button
                        type="button"
                        onClick={() =>
                          setReportingTarget({
                            type: 'service',
                            id: svc.id,
                            label: svc.name,
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-amber-700 dark:text-slate-400 cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Report</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reviews */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Verified Pet Parent Reviews ({ratingSummary.reviewCount})
          </h2>
          {ratingSummary.averageRating !== null && (
            <span className="font-mono text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {ratingSummary.averageRating.toFixed(1)} / 5.0
            </span>
          )}
        </div>

        {reviews.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No customer reviews yet. Completed bookings allow pet owners to leave verified feedback.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {rev.rating}.0★
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {rev.authorName}
                    </span>
                    {rev.serviceName && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        · {rev.serviceName}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                    {isAuthenticatedOwner && (
                      <button
                        type="button"
                        onClick={() =>
                          setReportingTarget({
                            type: 'review',
                            id: rev.id,
                            label: `Review by ${rev.authorName}`,
                          })
                        }
                        className="text-xs text-slate-400 hover:text-amber-700 cursor-pointer"
                        title="Report review"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {rev.comment && (
                  <p className="text-sm text-slate-700 dark:text-slate-300">{rev.comment}</p>
                )}
                {rev.businessResponse && (
                  <div className="p-3 bg-[#FAF8FF] dark:bg-[#17132B] border border-violet-200/70 dark:border-violet-900/50 rounded-xl text-xs">
                    <p className="font-semibold text-violet-900 dark:text-violet-200">
                      Response from {business.name}
                    </p>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                      {rev.businessResponse}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Report Modal */}
      {reportingTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-md w-full space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Report {reportingTarget.label}
              </h3>
              <button
                type="button"
                onClick={() => setReportingTarget(null)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              required
              minLength={5}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Explain why an administrator should review this listing or review..."
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-xl cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Booking Modal */}
      {bookingService && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateBooking}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-lg w-full space-y-4 my-8"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
                  {business.name}
                </p>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Book {bookingService.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {formatMoneyFromCents(bookingService.priceCents, bookingService.currency)} ·{' '}
                  {bookingService.durationMinutes} mins
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingService(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Pet *
              </label>
              <select
                required
                value={selectedPetId}
                onChange={(e) => setSelectedPetId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              >
                {pets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.category} · {p.species})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Preferred Date *
                </label>
                <input
                  type="date"
                  required
                  min={new Date().toISOString().slice(0, 10)}
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Specialist (optional)
                </label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                >
                  <option value="">Any Available Specialist</option>
                  {staff.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Time Slot Grid */}
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Available Time Slots ({business.timezone}) *
              </span>
              {slotsLoading ? (
                <p className="text-xs text-slate-500">Checking live availability...</p>
              ) : blockedReason ? (
                <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl px-3 py-2">
                  Unavailable on {bookingDate}: {blockedReason}
                </p>
              ) : slots.filter((s) => s.available).length === 0 ? (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl px-3 py-2">
                  No open slots remain on {bookingDate}. Please choose another day.
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto">
                  {slots
                    .filter((s) => s.available)
                    .map((slot) => (
                      <button
                        key={slot.startTime}
                        type="button"
                        onClick={() => setSelectedStartTime(slot.startTime)}
                        className={`px-2.5 py-2 text-xs font-mono font-semibold rounded-xl border tabular-nums cursor-pointer ${
                          selectedStartTime === slot.startTime
                            ? 'bg-violet-700 text-white border-violet-700'
                            : 'bg-[#FAFBF9] dark:bg-[#0B1120] text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-violet-500'
                        }`}
                      >
                        {slot.startTime}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Notes for Provider (temperament, allergies, pickup notes)
              </label>
              <textarea
                rows={2}
                value={ownerNotes}
                onChange={(e) => setOwnerNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>

            <div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-violet-800 dark:text-violet-300 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {attachmentFile
                    ? `Attached: ${attachmentFile.name}`
                    : 'Attach Vaccination / Care Sheet (optional PDF/Image)'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setAttachmentFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setBookingService(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingBooking || !selectedStartTime || !selectedPetId}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {submittingBooking ? 'Booking...' : 'Confirm Booking Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
