import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Info,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  ShieldCheck,
  Star,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  fetchExternalPlaceDetail,
  fetchPublicVerifiedVetDetail,
} from '../../lib/discoveryApi';
import { extractErrorMessage } from '../../lib/firebase';
import { formatMoneyFromCents } from '../../lib/marketplaceCategories';
import {
  fetchVetAvailableSlots,
  openChatConversation,
  requestVetAppointment,
} from '../../lib/vetPortalApi';
import type {
  DiscoveryExternalPlaceDetail,
  DiscoveryProviderItem,
  PetRecord,
  VetAvailabilitySlot,
  VetPortalProfile,
  VetReviewItem,
} from '../../types/petoo';
import { DiscoveryVerificationBadge } from './DiscoveryResultCards';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
const MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim() || 'DEMO_MAP_ID';
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42] transition-colors';

interface DiscoveryDetailDrawerProps {
  item: DiscoveryProviderItem;
  pets: PetRecord[];
  isAuthenticatedOwner: boolean;
  onClose: () => void;
  onAddPetFirst: () => void;
  onRequireSignIn?: () => void;
  onBookedAppointment?: () => void;
  onOpenVetChat?: (conversationId: string) => void;
}

function MiniLocationMap({
  lat,
  lng,
  title,
  isVet,
}: {
  lat: number | null;
  lng: number | null;
  title: string;
  isVet: boolean;
}) {
  if (
    !MAPS_API_KEY ||
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return null;
  }

  return (
    <div className="h-52 w-full rounded-2xl overflow-hidden border border-[#E8D3BF] dark:border-[#57402F]">
      <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']}>
        <GoogleMap
          mapId={MAPS_MAP_ID}
          defaultCenter={{ lat, lng }}
          defaultZoom={15}
          disableDefaultUI
          gestureHandling="cooperative"
          clickableIcons={false}
          internalUsageAttributionIds={ATTRIBUTION_IDS}
          className="w-full h-full"
        >
          <AdvancedMarker position={{ lat, lng }} title={title}>
            <Pin
              background={isVet ? '#A95025' : '#788653'}
              borderColor="#60351F"
              glyphColor="#FFF9F2"
            />
          </AdvancedMarker>
        </GoogleMap>
      </APIProvider>
    </div>
  );
}

export function DiscoveryDetailDrawer({
  item,
  pets,
  isAuthenticatedOwner,
  onClose,
  onAddPetFirst,
  onRequireSignIn,
  onBookedAppointment,
  onOpenVetChat,
}: DiscoveryDetailDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [vetDetail, setVetDetail] = useState<{
    veterinarian: VetPortalProfile;
    availability: VetAvailabilitySlot[];
    reviews: VetReviewItem[];
  } | null>(null);
  const [placeDetail, setPlaceDetail] = useState<DiscoveryExternalPlaceDetail | null>(null);

  // Vet booking state
  const [selectedPetId, setSelectedPetId] = useState(pets[0]?.id ?? '');
  const [appointmentDate, setAppointmentDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [availableSlots, setAvailableSlots] = useState<
    Array<{ startTime: string; endTime: string; timezone: string }>
  >([]);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const [selectedTime, setSelectedTime] = useState('');
  const [reason, setReason] = useState('');
  const [ownerNotes, setOwnerNotes] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);

  const isVerifiedVet =
    item.entityKind === 'veterinarian' &&
    item.isPetooVerified &&
    Boolean(item.internalRecordId);
  const isExternalPlace = item.source === 'google_places' && Boolean(item.googlePlaceId);

  useEffect(() => {
    let active = true;
    setError(null);
    setSuccess(null);
    setVetDetail(null);
    setPlaceDetail(null);

    if (isVerifiedVet && item.internalRecordId) {
      setLoading(true);
      fetchPublicVerifiedVetDetail(item.internalRecordId)
        .then((res) => {
          if (active) setVetDetail(res);
        })
        .catch((err) => {
          if (active) setError(extractErrorMessage(err, 'Unable to load veterinarian profile.'));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else if (isExternalPlace && item.googlePlaceId) {
      setLoading(true);
      fetchExternalPlaceDetail(item.googlePlaceId)
        .then((res) => {
          if (active) setPlaceDetail(res.place);
        })
        .catch((err) => {
          if (active) setError(extractErrorMessage(err, 'Unable to load full place details.'));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [item.id, item.internalRecordId, item.googlePlaceId, isVerifiedVet, isExternalPlace]);

  const loadVetSlots = useCallback(async () => {
    if (!isVerifiedVet || !item.internalRecordId || !appointmentDate) return;
    setSlotsLoading(true);
    setSlotNotice(null);
    try {
      const res = await fetchVetAvailableSlots(item.internalRecordId, appointmentDate);
      setAvailableSlots(res.slots);
      setSelectedTime((prev) =>
        res.slots.some((s) => s.startTime === prev)
          ? prev
          : res.slots[0]?.startTime ?? '',
      );
      if (res.isBlockedDate) {
        setSlotNotice(res.blockReason || 'The veterinarian marked this date unavailable.');
      } else if (!res.hasConfiguredAvailability) {
        setSlotNotice(
          'This clinic has not published fixed online slots yet. You can still message them directly.',
        );
      } else if (res.slots.length === 0) {
        setSlotNotice('No open appointment slots remain on this date.');
      }
    } catch {
      setAvailableSlots([]);
      setSlotNotice('Sign in as a pet owner to view live bookable appointment slots.');
    } finally {
      setSlotsLoading(false);
    }
  }, [isVerifiedVet, item.internalRecordId, appointmentDate]);

  useEffect(() => {
    if (isVerifiedVet && isAuthenticatedOwner) {
      loadVetSlots();
    }
  }, [isVerifiedVet, isAuthenticatedOwner, loadVetSlots]);

  const handleBookVetAppointment = async (e: FormEvent) => {
    e.preventDefault();
    if (!item.internalRecordId) return;
    if (!isAuthenticatedOwner) {
      onRequireSignIn?.();
      return;
    }
    if (pets.length === 0) {
      onAddPetFirst();
      return;
    }
    const chosenPetId = selectedPetId || pets[0]?.id;
    const chosenSlot = availableSlots.find((s) => s.startTime === selectedTime);
    if (!chosenPetId || !selectedTime || reason.trim().length < 3) return;

    setSubmittingBooking(true);
    setError(null);
    try {
      await requestVetAppointment({
        petId: chosenPetId,
        veterinarianProfileId: item.internalRecordId,
        appointmentDate,
        startTime: selectedTime,
        endTime: chosenSlot?.endTime,
        timezone:
          chosenSlot?.timezone ||
          Intl.DateTimeFormat().resolvedOptions().timeZone ||
          'Asia/Kolkata',
        reason: reason.trim(),
        ownerNotes: ownerNotes.trim() || null,
      });
      setSuccess(
        `Appointment request sent for ${appointmentDate} at ${selectedTime}. Track confirmation in Care & Vet Visits.`,
      );
      setReason('');
      setOwnerNotes('');
      onBookedAppointment?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to request appointment.'));
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleStartVetChat = async () => {
    if (!item.internalRecordId) return;
    if (!isAuthenticatedOwner) {
      onRequireSignIn?.();
      return;
    }
    setOpeningChat(true);
    setError(null);
    try {
      const res = await openChatConversation({
        veterinarianProfileId: item.internalRecordId,
      });
      onOpenVetChat?.(res.conversation.id);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to start conversation with veterinarian.'));
    } finally {
      setOpeningChat(false);
    }
  };

  const displayLat = placeDetail?.latitude ?? item.latitude;
  const displayLng = placeDetail?.longitude ?? item.longitude;
  const displayDirectionsUrl = placeDetail?.directionsUrl ?? item.directionsUrl;
  const displayAddress = placeDetail?.formattedAddress ?? item.address;
  const displayPhone =
    placeDetail?.nationalPhoneNumber ?? placeDetail?.internationalPhoneNumber ?? item.phone;
  const displayWebsite = placeDetail?.websiteUri ?? item.website;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#21150F]/70 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
    >
      <div className="earthy-card rounded-3xl max-w-3xl w-full overflow-hidden my-4 sm:my-8 shadow-2xl">
        {/* Top Modal Bar */}
        <div className="px-6 py-4 border-b border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-between gap-4 bg-[#F5E6D5]/55 dark:bg-[#21150F]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
              {item.entityKind === 'veterinarian' ? (
                <Stethoscope className="w-4 h-4 shrink-0" />
              ) : (
                <Building2 className="w-4 h-4 shrink-0" />
              )}
              <span>{placeDetail?.primaryTypeDisplayName || item.categoryLabel}</span>
            </span>
            <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
              ·
            </span>
            <DiscoveryVerificationBadge item={item} />
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close provider details"
            className="p-2 rounded-xl text-[#876A55] dark:text-[#C5A58C] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 sm:p-7 space-y-6">
          {/* Disclaimer for External or Unverified Providers */}
          {item.verificationTier === 'external_maps' && (
            <div className="rounded-2xl p-4 bg-[#F5E6D5]/80 dark:bg-[#21150F] border border-[#D8B995] dark:border-[#57402F] flex items-start gap-3 text-xs text-[#60351F] dark:text-[#FFF1E3]">
              <Info className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] shrink-0 mt-0.5" />
              <div className="space-y-1 leading-relaxed">
                <p className="font-semibold">
                  External Google Maps Listing — PetOo Credentials Not Verified
                </p>
                <p className="text-[#876A55] dark:text-[#C5A58C]">
                  This business or clinic comes from Google Maps directory results and has not
                  completed PetOo professional credential or license verification. Always confirm
                  credentials, pricing, and availability directly with the provider.
                </p>
              </div>
            </div>
          )}

          {item.verificationTier === 'petoo_registered' && (
            <div className="rounded-2xl p-4 bg-[#FDF3E3] dark:bg-[#3A2818] border border-[#E8D3BF] dark:border-[#57402F] flex items-start gap-3 text-xs text-[#60351F] dark:text-[#FFF1E3]">
              <AlertTriangle className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] shrink-0 mt-0.5" />
              <div className="space-y-1 leading-relaxed">
                <p className="font-semibold">
                  Registered on PetOo — Credential Verification In Progress
                </p>
                <p className="text-[#876A55] dark:text-[#C5A58C]">
                  This provider created a PetOo account, but administrators have not yet verified
                  their credentials. Online booking and verified status become active only after
                  review.
                </p>
              </div>
            </div>
          )}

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

          {/* Header Summary */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              {item.photoUrl && (
                <img
                  src={item.photoUrl}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-2xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
                />
              )}
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
                  {item.entityKind === 'veterinarian' && !/^dr\.?\s/i.test(item.name)
                    ? `Dr. ${item.name}`
                    : placeDetail?.name || item.name}
                </h2>
                {item.clinicName && item.clinicName !== item.name && (
                  <p className="text-sm font-medium text-[#60351F] dark:text-[#FFF1E3]">
                    {item.clinicName}
                  </p>
                )}
                {(vetDetail?.veterinarian.specialization || item.specialization) && (
                  <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
                    {[
                      vetDetail?.veterinarian.specialization || item.specialization,
                      vetDetail?.veterinarian.qualification || item.qualification,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#876A55] dark:text-[#C5A58C]">
                  {item.distanceKm !== null && (
                    <span className="font-mono font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                      {item.distanceKm.toFixed(1)} km from selected location
                    </span>
                  )}
                  {(placeDetail?.rating ?? item.averageRating) !== null && (
                    <>
                      {item.distanceKm !== null && (
                        <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                          ·
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {(placeDetail?.rating ?? item.averageRating)!.toFixed(1)} (
                        {placeDetail?.userRatingCount ?? item.reviewCount ?? 0} reviews)
                      </span>
                    </>
                  )}
                  {typeof (vetDetail?.veterinarian.yearsExperience ?? item.yearsExperience) ===
                    'number' && (
                    <>
                      <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Award className="w-3.5 h-3.5" />
                        {vetDetail?.veterinarian.yearsExperience ?? item.yearsExperience} yrs exp
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {displayDirectionsUrl && (
                <a
                  href={displayDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Directions</span>
                </a>
              )}
              {isVerifiedVet && (
                <button
                  type="button"
                  disabled={openingChat}
                  onClick={handleStartVetChat}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/80 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] rounded-xl cursor-pointer transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{openingChat ? 'Opening...' : 'Message Vet'}</span>
                </button>
              )}
              {placeDetail?.googleMapsUri && (
                <a
                  href={placeDetail.googleMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/80 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] rounded-xl transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Google Maps</span>
                </a>
              )}
            </div>
          </div>

          {/* Photo Gallery with Mandatory Attribution for External Places */}
          {placeDetail && placeDetail.photos.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                Photos from Google Maps
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {placeDetail.photos.map((photo) => (
                  <div
                    key={photo.url}
                    className="rounded-2xl overflow-hidden border border-[#E8D3BF] dark:border-[#57402F] bg-[#F0DCC8] dark:bg-[#402B1E] flex flex-col"
                  >
                    <img
                      src={photo.url}
                      alt={placeDetail.name}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-[4/3] object-cover"
                    />
                    {photo.attributions.length > 0 && (
                      <div className="px-2.5 py-1.5 text-[10px] text-[#876A55] dark:text-[#C5A58C] bg-[#FFF9F2] dark:bg-[#302016] truncate">
                        Photo:{' '}
                        {photo.attributions.map((a, idx) =>
                          a.uri ? (
                            <a
                              key={`${a.displayName}-${idx}`}
                              href={a.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline hover:text-[#A95025]"
                            >
                              {a.displayName}
                            </a>
                          ) : (
                            <span key={`${a.displayName}-${idx}`}>{a.displayName}</span>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Location, Mini Map, Contact & Hours */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3 text-xs">
              <h3 className="font-semibold text-[#60351F] dark:text-[#FFF1E3] text-sm">
                Location &amp; Contact
              </h3>

              {displayAddress && (
                <p className="flex items-start gap-2 text-[#60351F] dark:text-[#FFF1E3] leading-relaxed">
                  <MapPin className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] shrink-0 mt-0.5" />
                  <span>{displayAddress}</span>
                </p>
              )}

              {displayPhone && (
                <p className="flex items-center gap-2 font-mono tabular-nums text-[#60351F] dark:text-[#FFF1E3]">
                  <Phone className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] shrink-0" />
                  <a href={`tel:${displayPhone}`} className="hover:underline">
                    {displayPhone}
                  </a>
                </p>
              )}

              {displayWebsite && (
                <p className="flex items-center gap-2 text-[#A95025] dark:text-[#E9B78F]">
                  <Globe className="w-4 h-4 shrink-0" />
                  <a
                    href={displayWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline truncate"
                  >
                    {displayWebsite}
                  </a>
                </p>
              )}

              {(vetDetail?.veterinarian.bio || placeDetail?.editorialSummary || item.description) && (
                <p className="text-[#876A55] dark:text-[#C5A58C] leading-relaxed pt-1">
                  {vetDetail?.veterinarian.bio || placeDetail?.editorialSummary || item.description}
                </p>
              )}

              {item.supportedSpecies.length > 0 && (
                <p className="text-[#60351F] dark:text-[#FFF1E3]">
                  <strong>Supported companion species:</strong>{' '}
                  {item.supportedSpecies.join(', ')}
                </p>
              )}

              {/* Opening Hours (Real Data Only) */}
              {placeDetail && (placeDetail.openNow !== null || placeDetail.weekdayDescriptions.length > 0) && (
                <div className="pt-2 space-y-1.5">
                  <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
                    <span>Opening Hours</span>
                    {placeDetail.openNow === true && (
                      <span className="text-[#5B683E] dark:text-[#A1AD75]">· Open now</span>
                    )}
                    {placeDetail.openNow === false && (
                      <span className="text-red-700 dark:text-red-300">· Closed now</span>
                    )}
                  </p>
                  {placeDetail.weekdayDescriptions.length > 0 && (
                    <ul className="space-y-0.5 text-[#876A55] dark:text-[#C5A58C] font-mono text-[11px] tabular-nums">
                      {placeDetail.weekdayDescriptions.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {vetDetail && vetDetail.availability.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#788653] dark:text-[#A1AD75]" />
                    <span>Clinic Schedule Windows</span>
                  </p>
                  <div className="space-y-1 text-[#876A55] dark:text-[#C5A58C] font-mono text-[11px] tabular-nums">
                    {vetDetail.availability
                      .filter((a) => a.isAvailable && a.dayOfWeek !== null)
                      .slice(0, 7)
                      .map((a) => (
                        <div key={a.id} className="flex justify-between">
                          <span className="font-sans">
                            {DAY_NAMES[a.dayOfWeek ?? 0] ?? 'Weekday'}
                          </span>
                          <span>
                            {a.startTime.slice(0, 5)}–{a.endTime.slice(0, 5)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <MiniLocationMap
                lat={displayLat}
                lng={displayLng}
                title={item.name}
                isVet={item.entityKind === 'veterinarian' || item.categoryKey.includes('vet')}
              />
              <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] flex items-center justify-between gap-2">
                <span>Source: {item.dataSourceLabel}</span>
                {(placeDetail?.fetchedAt || item.lastUpdatedAt) && (
                  <span className="font-mono tabular-nums">
                    Updated{' '}
                    {new Date(placeDetail?.fetchedAt || item.lastUpdatedAt!).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                )}
              </p>
            </div>
          </div>

          {loading && (
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
              Loading complete provider details...
            </p>
          )}

          {/* Direct Booking Section for PetOo Verified Veterinarians */}
          {isVerifiedVet && vetDetail && (
            <div className="pt-5 border-t border-[#E8D3BF] dark:border-[#57402F] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
                  <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
                    Book Consultation with Dr. {vetDetail.veterinarian.fullName}
                  </h3>
                </div>
                {typeof vetDetail.veterinarian.consultationFeeCents === 'number' && (
                  <span className="font-mono text-sm font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                    {formatMoneyFromCents(
                      vetDetail.veterinarian.consultationFeeCents,
                      vetDetail.veterinarian.currency || 'USD',
                    )}
                  </span>
                )}
              </div>

              {!isAuthenticatedOwner ? (
                <div className="rounded-2xl p-4 bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#60351F] dark:text-[#FFF1E3]">
                    Sign in to your PetOo owner account to check live slots and request an
                    appointment.
                  </p>
                  {onRequireSignIn && (
                    <button
                      type="button"
                      onClick={onRequireSignIn}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] rounded-xl cursor-pointer"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              ) : pets.length === 0 ? (
                <div className="rounded-2xl p-4 bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#60351F] dark:text-[#FFF1E3]">
                    Add a pet profile first to book a veterinary consultation.
                  </p>
                  <button
                    type="button"
                    onClick={onAddPetFirst}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] rounded-xl cursor-pointer"
                  >
                    Add Pet Profile
                  </button>
                </div>
              ) : (
                <form onSubmit={handleBookVetAppointment} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                            {p.name} ({p.species})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                        Preferred Date *
                      </label>
                      <input
                        type="date"
                        required
                        min={new Date().toISOString().slice(0, 10)}
                        value={appointmentDate}
                        onChange={(e) => setAppointmentDate(e.target.value)}
                        className={`${INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-2">
                      Available Appointment Slots *
                    </span>
                    {slotsLoading ? (
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        Loading available slots...
                      </p>
                    ) : slotNotice ? (
                      <p className="text-xs text-[#A95025] dark:text-[#E9B78F] bg-[#FDF3E3] dark:bg-[#3A2818] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl px-3 py-2">
                        {slotNotice}
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-36 overflow-y-auto">
                        {availableSlots.map((slot) => (
                          <button
                            key={slot.startTime}
                            type="button"
                            onClick={() => setSelectedTime(slot.startTime)}
                            className={`px-2.5 py-2 text-xs font-mono font-semibold rounded-xl border tabular-nums cursor-pointer transition-colors ${
                              selectedTime === slot.startTime
                                ? 'bg-[#A95025] dark:bg-[#D77A42] text-white border-[#A95025] dark:border-[#D77A42]'
                                : 'bg-[#F5E6D5]/65 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025]'
                            }`}
                          >
                            {slot.startTime.slice(0, 5)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                        Reason for Visit *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Annual wellness check, vaccination, skin rash..."
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                        Notes (optional)
                      </label>
                      <input
                        type="text"
                        value={ownerNotes}
                        onChange={(e) => setOwnerNotes(e.target.value)}
                        placeholder="Symptoms noticed or allergies..."
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={
                        submittingBooking ||
                        !selectedTime ||
                        reason.trim().length < 3
                      }
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>
                        {submittingBooking ? 'Requesting...' : 'Request Consultation'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Reviews Section */}
          {vetDetail && vetDetail.reviews.length > 0 && (
            <div className="pt-4 border-t border-[#E8D3BF] dark:border-[#57402F] space-y-3">
              <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
                Verified Patient Reviews ({vetDetail.reviews.length})
              </h3>
              <div className="space-y-3">
                {vetDetail.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl p-3.5 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                        {rev.ownerName}
                      </span>
                      <span className="font-mono font-bold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                        {rev.rating}.0★
                      </span>
                    </div>
                    {rev.reviewText && (
                      <p className="text-[#876A55] dark:text-[#C5A58C]">{rev.reviewText}</p>
                    )}
                    {rev.vetResponse && (
                      <p className="text-[#5B683E] dark:text-[#A1AD75] pt-1">
                        Dr. {vetDetail.veterinarian.fullName}: {rev.vetResponse}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {placeDetail && placeDetail.reviews.length > 0 && (
            <div className="pt-4 border-t border-[#E8D3BF] dark:border-[#57402F] space-y-3">
              <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
                Google Maps Reviews
              </h3>
              <div className="space-y-3">
                {placeDetail.reviews.map((rev, idx) => (
                  <div
                    key={`${rev.authorName}-${idx}`}
                    className="rounded-2xl p-3.5 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                        {rev.authorName}
                        {rev.relativePublishTimeDescription
                          ? ` · ${rev.relativePublishTimeDescription}`
                          : ''}
                      </span>
                      {rev.rating !== null && (
                        <span className="font-mono font-bold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                          {rev.rating}.0★
                        </span>
                      )}
                    </div>
                    {rev.text && (
                      <p className="text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                        {rev.text}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
