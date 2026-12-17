import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  Globe,
  MapPin,
  MessageSquare,
  Navigation,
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

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42] transition-colors';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
const MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim() || 'DEMO_MAP_ID';
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

interface BusinessPublicProfileViewProps {
  businessId: string;
  pets?: PetRecord[];
  isAuthenticatedOwner?: boolean;
  distanceKm?: number | null;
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
  distanceKm = null,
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
      <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
        Loading business storefront...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="earthy-card rounded-3xl p-8 space-y-4">
        <p className="text-sm text-red-700 dark:text-red-300">
          {error || 'Business profile is unavailable.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl cursor-pointer hover:border-[#A95025]"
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
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#E9B78F] cursor-pointer transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Marketplace
      </button>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-[#5B683E] dark:text-[#DDE5C1] bg-[#EEF2E4] dark:bg-[#272D1F] border border-[#D4DEC1] dark:border-[#495438] rounded-2xl px-4 py-3 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#788653] dark:text-[#A1AD75]" />
          <span>{success}</span>
        </p>
      )}

      {/* Business Hero Card */}
      <div className="earthy-card rounded-3xl overflow-hidden">
        {business.coverPhotoUrl ? (
          <img
            src={business.coverPhotoUrl}
            alt={`${business.name} banner`}
            referrerPolicy="no-referrer"
            className="w-full h-48 sm:h-64 object-cover"
          />
        ) : (
          <div className="w-full h-36 bg-gradient-to-r from-[#F0DCC8] via-[#E9B78F]/55 to-[#F5E6D5] dark:from-[#402B1E] dark:via-[#302016] dark:to-[#21150F]" />
        )}

        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              {business.logoUrl ? (
                <img
                  src={business.logoUrl}
                  alt={business.name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] text-[#A95025] dark:text-[#E9B78F] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center font-display font-bold text-2xl shrink-0">
                  {business.name.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                  <span className="font-semibold text-[#A95025] dark:text-[#E9B78F]">
                    {business.businessType}
                  </span>
                  <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#788653] dark:text-[#A1AD75] font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified Business
                  </span>
                  {ratingSummary.averageRating !== null && (
                    <>
                      <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#A95025] dark:text-[#E9B78F] font-mono font-semibold tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {ratingSummary.averageRating.toFixed(1)} ({ratingSummary.reviewCount})
                      </span>
                    </>
                  )}
                </div>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
                  {business.name}
                </h1>
                <p className="mt-1.5 text-xs text-[#876A55] dark:text-[#C5A58C] flex flex-wrap items-center gap-3">
                  {(business.city || business.location || business.address) && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {[business.address, business.location, business.city, business.postalCode]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  )}
                  {typeof distanceKm === 'number' && Number.isFinite(distanceKm) && (
                    <span className="font-mono font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                      {distanceKm.toFixed(1)} km away
                    </span>
                  )}
                  {business.phone && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Phone className="w-3.5 h-3.5" />
                      {business.phone}
                    </span>
                  )}
                  {business.website && (
                    <a
                      href={business.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#A95025] dark:text-[#E9B78F] hover:underline"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      Website
                    </a>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(() => {
                const hasValidCoords =
                  typeof business.latitude === 'number' &&
                  typeof business.longitude === 'number' &&
                  Number.isFinite(business.latitude) &&
                  Number.isFinite(business.longitude) &&
                  !(Math.abs(business.latitude) < 0.00001 && Math.abs(business.longitude) < 0.00001);
                const fallbackAddress = [
                  business.name,
                  business.address,
                  business.location,
                  business.city,
                  business.postalCode,
                ]
                  .filter(Boolean)
                  .join(', ')
                  .trim();
                const dest = hasValidCoords
                  ? `${business.latitude},${business.longitude}`
                  : fallbackAddress;
                if (!dest) return null;
                const qs = new URLSearchParams({ api: '1', destination: dest });
                if (business.googlePlaceId) {
                  qs.set('destination_place_id', business.googlePlaceId);
                }
                return (
                  <a
                    href={`https://www.google.com/maps/dir/?${qs.toString()}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/80 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] rounded-xl transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
                    <span>Directions</span>
                  </a>
                );
              })()}

              <button
                type="button"
                onClick={handleMessageBusiness}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl shrink-0 cursor-pointer transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{isAuthenticatedOwner ? 'Message Business' : 'Sign In to Book or Message'}</span>
              </button>
            </div>
          </div>

          {business.description && (
            <p className="text-sm text-[#60351F] dark:text-[#FFF1E3] max-w-3xl leading-relaxed">
              {business.description}
            </p>
          )}

          <div className="pt-5 border-t border-[#E8D3BF] dark:border-[#57402F] grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div>
              <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
                Supported Companion Animals
              </p>
              <p className="text-[#876A55] dark:text-[#C5A58C]">
                {business.supportedSpecies.join(' · ')}
              </p>
              {staff.length > 0 && (
                <div className="mt-4">
                  <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
                    Care Specialists
                  </p>
                  <div className="space-y-1 text-[#876A55] dark:text-[#C5A58C]">
                    {staff.map((m) => (
                      <p key={m.id}>
                        <strong className="text-[#60351F] dark:text-[#FFF1E3]">{m.fullName}</strong>
                        {m.specialization ? ` · ${m.specialization}` : ''}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
                Operating Hours ({business.timezone})
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums">
                {DAY_ORDER.map((day) => {
                  const h = business.operatingHours?.[day];
                  return (
                    <div key={day} className="flex justify-between">
                      <span className="capitalize font-sans">{day.slice(0, 3)}</span>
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
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[4/3] object-cover rounded-2xl border border-[#E8D3BF] dark:border-[#57402F]"
                />
              ))}
            </div>
          )}

          {MAPS_API_KEY &&
            typeof business.latitude === 'number' &&
            typeof business.longitude === 'number' &&
            Number.isFinite(business.latitude) &&
            Number.isFinite(business.longitude) &&
            !(Math.abs(business.latitude) < 0.00001 && Math.abs(business.longitude) < 0.00001) && (
              <div className="pt-4 border-t border-[#E8D3BF] dark:border-[#57402F] space-y-2">
                <p className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                  Business Map Location
                </p>
                <div className="h-56 w-full rounded-2xl overflow-hidden border border-[#E8D3BF] dark:border-[#57402F]">
                  <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']}>
                    <GoogleMap
                      mapId={MAPS_MAP_ID}
                      defaultCenter={{ lat: business.latitude, lng: business.longitude }}
                      defaultZoom={15}
                      disableDefaultUI
                      gestureHandling="cooperative"
                      clickableIcons={false}
                      internalUsageAttributionIds={ATTRIBUTION_IDS}
                      className="w-full h-full"
                    >
                      <AdvancedMarker
                        position={{ lat: business.latitude, lng: business.longitude }}
                        title={business.name}
                      >
                        <Pin background="#788653" borderColor="#495438" glyphColor="#FFF9F2" />
                      </AdvancedMarker>
                    </GoogleMap>
                  </APIProvider>
                </div>
              </div>
            )}
        </div>
      </div>

      {/* Services List */}
      <div className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
          Available Services (<span className="font-mono tabular-nums">{services.length}</span>)
        </h2>
        {services.length === 0 ? (
          <div className="earthy-card rounded-3xl p-6 text-sm text-[#876A55] dark:text-[#C5A58C]">
            This business has not published services yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="earthy-card rounded-3xl overflow-hidden flex flex-col hover:border-[#A95025]/60 dark:hover:border-[#D77A42]/60 transition-colors"
              >
                <div className="aspect-[16/9] bg-[#F0DCC8] dark:bg-[#402B1E] overflow-hidden">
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
                        <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
                          {svc.category} · {svc.serviceLocation}
                        </p>
                        <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          {svc.name}
                        </h3>
                      </div>
                      <span className="font-mono text-base font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums shrink-0">
                        {formatMoneyFromCents(svc.priceCents, svc.currency)}
                      </span>
                    </div>
                    {svc.description && (
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                        {svc.description}
                      </p>
                    )}
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 inline mr-1" />
                      {svc.durationMinutes} mins ·{' '}
                      <span className="font-sans">{svc.supportedSpeciesSlugs.join(', ')}</span>
                    </p>
                    {svc.bookingPolicy && (
                      <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                        Policy: {svc.bookingPolicy}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E8D3BF] dark:border-[#57402F]">
                    <button
                      type="button"
                      onClick={() => openBookModal(svc)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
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
                        className="inline-flex items-center gap-1 text-xs text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#E9B78F] cursor-pointer"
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
      <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Verified Pet Parent Reviews (
            <span className="font-mono tabular-nums">{ratingSummary.reviewCount}</span>)
          </h2>
          {ratingSummary.averageRating !== null && (
            <span className="font-mono text-base font-bold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
              {ratingSummary.averageRating.toFixed(1)} / 5.0
            </span>
          )}
        </div>

        {reviews.length === 0 ? (
          <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">
            No customer reviews yet. Completed bookings allow pet owners to leave verified feedback.
          </p>
        ) : (
          <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-mono font-bold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                      {rev.rating}.0★
                    </span>
                    <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {rev.authorName}
                    </span>
                    {rev.serviceName && (
                      <span className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        · {rev.serviceName}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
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
                        className="text-xs text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#E9B78F] cursor-pointer"
                        title="Report review"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {rev.comment && (
                  <p className="text-sm text-[#60351F] dark:text-[#FFF1E3] leading-relaxed">
                    {rev.comment}
                  </p>
                )}
                {rev.businessResponse && (
                  <div className="p-3.5 bg-[#F0DCC8]/65 dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl text-xs">
                    <p className="font-semibold text-[#A95025] dark:text-[#E9B78F]">
                      Response from {business.name}
                    </p>
                    <p className="mt-0.5 text-[#60351F] dark:text-[#FFF1E3]">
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
        <div className="fixed inset-0 z-50 bg-[#21150F]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="earthy-card rounded-3xl p-6 max-w-md w-full space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                Report {reportingTarget.label}
              </h3>
              <button
                type="button"
                onClick={() => setReportingTarget(null)}
                className="p-1.5 text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
                aria-label="Close"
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
              className={INPUT_CLASS}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingTarget(null)}
                className="px-4 py-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Booking Modal */}
      {bookingService && (
        <div className="fixed inset-0 z-50 bg-[#21150F]/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateBooking}
            className="earthy-card rounded-3xl p-6 max-w-lg w-full space-y-4 my-8"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
                  {business.name}
                </p>
                <h3 className="font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
                  Book {bookingService.name}
                </h3>
                <p className="text-xs text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums mt-0.5">
                  {formatMoneyFromCents(bookingService.priceCents, bookingService.currency)} ·{' '}
                  {bookingService.durationMinutes} mins
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingService(null)}
                className="p-1.5 rounded-xl text-[#876A55] dark:text-[#C5A58C] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Select Pet *
              </label>
              <select
                required
                value={selectedPetId}
                onChange={(e) => setSelectedPetId(e.target.value)}
                className={INPUT_CLASS}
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
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Preferred Date *
                </label>
                <input
                  type="date"
                  required
                  min={new Date().toISOString().slice(0, 10)}
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Specialist (optional)
                </label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className={INPUT_CLASS}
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

            <div>
              <span className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-2">
                Available Time Slots ({business.timezone}) *
              </span>
              {slotsLoading ? (
                <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                  Checking live availability...
                </p>
              ) : blockedReason ? (
                <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl px-3 py-2">
                  Unavailable on <span className="font-mono tabular-nums">{bookingDate}</span>:{' '}
                  {blockedReason}
                </p>
              ) : slots.filter((s) => s.available).length === 0 ? (
                <p className="text-xs text-[#A95025] dark:text-[#E9B78F] bg-[#FDF3E3] dark:bg-[#3A2818] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl px-3 py-2">
                  No open slots remain on{' '}
                  <span className="font-mono tabular-nums">{bookingDate}</span>. Please choose
                  another day.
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
                        className={`px-2.5 py-2 text-xs font-mono font-semibold rounded-xl border tabular-nums cursor-pointer transition-colors ${
                          selectedStartTime === slot.startTime
                            ? 'bg-[#A95025] dark:bg-[#D77A42] text-white border-[#A95025] dark:border-[#D77A42]'
                            : 'bg-[#F5E6D5]/65 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
                        }`}
                      >
                        {slot.startTime}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Notes for Provider (temperament, allergies, pickup notes)
              </label>
              <textarea
                rows={2}
                value={ownerNotes}
                onChange={(e) => setOwnerNotes(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] cursor-pointer hover:underline">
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
                className="px-4 py-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingBooking || !selectedStartTime || !selectedPetId}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-50 cursor-pointer transition-colors"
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
