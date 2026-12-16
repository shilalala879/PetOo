import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CalendarCheck,
  Clock,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  cancelOwnerAppointment,
  fetchOwnerAppointments,
  fetchVerifiedVetDetail,
  fetchVerifiedVetDirectory,
  fetchVetAvailableSlots,
  openChatConversation,
  requestVetAppointment,
  submitVetAppointmentReview,
  syncOwnerPetsToPostgres,
} from '../../lib/vetPortalApi';
import { extractErrorMessage } from '../../lib/firebase';
import { PortalMessagesSection } from '../shared/PortalMessagesSection';
import {
  ANIMAL_CATEGORIES,
  type PetRecord,
  type PortalAppointmentItem,
  type VetAvailabilitySlot,
  type VetPortalProfile,
  type VetReviewItem,
} from '../../types/petoo';

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-[#F5E6D5]/60 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55]/75 dark:placeholder-[#C5A58C]/70 focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

const MODAL_INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55]/75 dark:placeholder-[#C5A58C]/70 focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

function getAppointmentStatusTextClass(status: string): string {
  switch (status) {
    case 'confirmed':
    case 'completed':
      return 'text-[#788653] dark:text-[#A1AD75]';
    case 'cancelled':
    case 'rejected':
      return 'text-red-700 dark:text-red-300';
    default:
      return 'text-[#A95025] dark:text-[#E9B78F]';
  }
}

export function OwnerAppointmentsSection({
  pets,
  onAddPetFirst,
}: {
  pets: PetRecord[];
  onAddPetFirst: () => void;
}) {
  const { profile } = useAuth();
  const [subTab, setSubTab] = useState<'appointments' | 'directory' | 'messages'>('appointments');
  const [appointments, setAppointments] = useState<PortalAppointmentItem[]>([]);
  const [directoryVets, setDirectoryVets] = useState<VetPortalProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [selectedVet, setSelectedVet] = useState<VetPortalProfile | null>(null);
  const [vetAvailability, setVetAvailability] = useState<VetAvailabilitySlot[]>([]);
  const [vetReviews, setVetReviews] = useState<VetReviewItem[]>([]);
  const [loadingVetDetail, setLoadingVetDetail] = useState(false);

  const [bookPetId, setBookPetId] = useState('');
  const [bookDate, setBookDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [availableSlots, setAvailableSlots] = useState<
    Array<{ startTime: string; endTime: string; timezone: string }>
  >([]);
  const [hasConfiguredAvailability, setHasConfiguredAvailability] = useState(false);
  const [isBlockedDate, setIsBlockedDate] = useState(false);
  const [blockReason, setBlockReason] = useState<string | null>(null);
  const [selectedStartTime, setSelectedStartTime] = useState('09:00');
  const [selectedEndTime, setSelectedEndTime] = useState('09:30');
  const [bookReason, setBookReason] = useState('');
  const [bookNotes, setBookNotes] = useState('');
  const [shareFullHistory, setShareFullHistory] = useState(true);
  const [submittingBooking, setSubmittingBooking] = useState(false);

  const [reviewAppt, setReviewAppt] = useState<PortalAppointmentItem | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const loadAppointmentsAndDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (pets.length > 0) {
        await syncOwnerPetsToPostgres(pets);
        setBookPetId((prev) => prev || pets[0].id);
      }
      const [apptRes, dirRes] = await Promise.all([
        fetchOwnerAppointments(),
        fetchVerifiedVetDirectory({
          search: searchQuery || undefined,
          city: cityFilter || undefined,
          category: categoryFilter !== 'All' ? categoryFilter : undefined,
        }),
      ]);
      setAppointments(apptRes.appointments);
      setDirectoryVets(dirRes.veterinarians);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load appointments & verified clinics.'));
    } finally {
      setLoading(false);
    }
  }, [pets, searchQuery, cityFilter, categoryFilter]);

  useEffect(() => {
    loadAppointmentsAndDirectory();
  }, [loadAppointmentsAndDirectory]);

  const openVetProfile = async (vet: VetPortalProfile) => {
    setSelectedVet(vet);
    setLoadingVetDetail(true);
    setIsBlockedDate(false);
    setBlockReason(null);
    setError(null);
    try {
      const [detailRes, slotsRes] = await Promise.all([
        fetchVerifiedVetDetail(vet.id),
        fetchVetAvailableSlots(vet.id, bookDate),
      ]);
      setSelectedVet(detailRes.veterinarian);
      setVetAvailability(detailRes.availability);
      setVetReviews(detailRes.reviews);
      setAvailableSlots(slotsRes.slots);
      setHasConfiguredAvailability(slotsRes.hasConfiguredAvailability);
      setIsBlockedDate(Boolean(slotsRes.isBlockedDate));
      setBlockReason(slotsRes.blockReason ?? null);
      if (slotsRes.slots.length > 0) {
        setSelectedStartTime(slotsRes.slots[0].startTime);
        setSelectedEndTime(slotsRes.slots[0].endTime);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load veterinarian profile details.'));
    } finally {
      setLoadingVetDetail(false);
    }
  };

  useEffect(() => {
    if (!selectedVet || !bookDate) return;
    fetchVetAvailableSlots(selectedVet.id, bookDate)
      .then((res) => {
        setAvailableSlots(res.slots);
        setHasConfiguredAvailability(res.hasConfiguredAvailability);
        setIsBlockedDate(Boolean(res.isBlockedDate));
        setBlockReason(res.blockReason ?? null);
        if (res.slots.length > 0) {
          setSelectedStartTime(res.slots[0].startTime);
          setSelectedEndTime(res.slots[0].endTime);
        }
      })
      .catch(() => {
        // leave current slots untouched on transient error
      });
  }, [selectedVet, bookDate]);

  const handleRequestAppointment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedVet || !bookPetId) return;
    setSubmittingBooking(true);
    setError(null);
    setNotice(null);
    try {
      await requestVetAppointment({
        petId: bookPetId,
        veterinarianProfileId: selectedVet.id,
        appointmentDate: bookDate,
        startTime: selectedStartTime,
        endTime: selectedEndTime,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        reason: bookReason.trim(),
        ownerNotes: bookNotes.trim() || null,
        shareFullHistory,
      });
      setSelectedVet(null);
      setBookReason('');
      setBookNotes('');
      setNotice('Appointment request submitted to the clinic.');
      setSubTab('appointments');
      await loadAppointmentsAndDirectory();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to book appointment.'));
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleCancelAppointment = async (apptId: string) => {
    setError(null);
    setNotice(null);
    try {
      await cancelOwnerAppointment(apptId, 'Cancelled by pet owner');
      setNotice('Appointment cancelled.');
      await loadAppointmentsAndDirectory();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to cancel appointment.'));
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewAppt) return;
    setSubmittingReview(true);
    setError(null);
    setNotice(null);
    try {
      await submitVetAppointmentReview({
        appointmentId: reviewAppt.id,
        rating,
        reviewText: reviewText.trim() || null,
      });
      setReviewAppt(null);
      setRating(5);
      setReviewText('');
      setNotice('Thank you! Your review has been published.');
      await loadAppointmentsAndDirectory();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to submit review.'));
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleMessageVet = async (
    veterinarianProfileId: string,
    petId?: string | null,
    appointmentId?: string | null,
  ) => {
    try {
      const res = await openChatConversation({
        veterinarianProfileId,
        petId: petId ?? null,
        appointmentId: appointmentId ?? null,
      });
      setActiveConversationId(res.conversation.id);
      setSelectedVet(null);
      setSubTab('messages');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to start chat conversation.'));
    }
  };

  const quickVetContacts = useMemo(
    () =>
      directoryVets.map((v) => ({
        id: v.id,
        label: `Dr. ${v.fullName}`,
        sublabel: v.clinicName || v.specialization,
        petId: pets[0]?.id,
      })),
    [directoryVets, pets],
  );

  return (
    <div className="space-y-6">
      <div className="earthy-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
            Veterinary Care Network
          </p>
          <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
            Veterinary Appointments &amp; Verified Clinics
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Discover administrator-verified veterinarians, book available consultation slots,
            message clinics, and review completed visits.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'appointments', label: 'My Appointments' },
              { id: 'directory', label: 'Find Verified Vets' },
              { id: 'messages', label: 'Messages' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                subTab === t.id
                  ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] border-[#A95025] dark:border-[#D77A42]'
                  : 'bg-[#F5E6D5]/70 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="text-sm text-[#49542F] dark:text-[#D4DFB4] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/35 dark:border-[#A1AD75]/40 rounded-xl px-4 py-3"
        >
          {notice}
        </p>
      )}

      {subTab === 'appointments' && (
        <div className="earthy-card rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
              Scheduled &amp; Past Consultations
            </h3>
            <button
              type="button"
              onClick={() => setSubTab('directory')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Book Consultation
            </button>
          </div>

          {loading ? (
            <p className="text-sm font-mono text-[#876A55] dark:text-[#C5A58C]">
              Loading your appointments...
            </p>
          ) : appointments.length === 0 ? (
            <div className="p-8 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl text-center space-y-2">
              <CalendarCheck className="w-8 h-8 text-[#A95025] dark:text-[#E9B78F] mx-auto" />
              <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                No appointments booked yet
              </p>
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C] max-w-md mx-auto">
                Browse verified veterinarians to inspect qualifications, clinic hours, and book an
                appointment for your pet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E8D3BF]/70 dark:divide-[#57402F]/80">
              {appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                        {appt.appointmentDate} · {appt.startTime.slice(0, 5)}–{appt.endTime.slice(0, 5)}
                      </span>
                      <span aria-hidden="true" className="text-[#876A55] dark:text-[#C5A58C]">·</span>
                      <span
                        className={`text-xs font-semibold capitalize ${getAppointmentStatusTextClass(appt.status)}`}
                      >
                        {appt.status === 'pending' ? 'Requested' : appt.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {appt.petName} with Dr. {appt.vetName}{' '}
                      {appt.vetClinicName ? `(${appt.vetClinicName})` : ''}
                    </p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">Reason: {appt.reason}</p>
                    {appt.vetNotes && (
                      <p className="text-xs text-[#788653] dark:text-[#A1AD75]">
                        Clinic notes: {appt.vetNotes}
                      </p>
                    )}
                    {appt.rescheduleReason && (
                      <p className="text-xs text-[#A95025] dark:text-[#E9B78F]">
                        Rescheduled: {appt.rescheduleReason}
                      </p>
                    )}
                    {appt.rejectionReason && (
                      <p className="text-xs text-red-700 dark:text-red-300">
                        Declined: {appt.rejectionReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleMessageVet(appt.veterinarianProfileId, appt.petId, appt.id)
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Message Vet
                    </button>

                    {(appt.status === 'pending' ||
                      appt.status === 'confirmed' ||
                      appt.status === 'rescheduled') && (
                      <button
                        type="button"
                        onClick={() => handleCancelAppointment(appt.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        Cancel
                      </button>
                    )}

                    {appt.status === 'completed' && !appt.hasReview && (
                      <button
                        type="button"
                        onClick={() => setReviewAppt(appt)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Star className="w-3.5 h-3.5" />
                        Leave Review
                      </button>
                    )}

                    {appt.hasReview && (
                      <span className="inline-flex items-center gap-1 text-xs font-mono text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        Reviewed ({appt.reviewRating}/5)
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'directory' && (
        <div className="space-y-6">
          <div className="earthy-card rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doctor, clinic, specialization..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F5E6D5]/60 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55]/75 dark:placeholder-[#C5A58C]/70 focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
              />
            </div>
            <input
              type="text"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="Filter by city..."
              className={INPUT_CLASS}
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="All">All Animal Categories</option>
              {ANIMAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {directoryVets.length === 0 ? (
            <div className="earthy-card rounded-3xl p-10 text-center space-y-2">
              <Stethoscope className="w-10 h-10 text-[#A95025] dark:text-[#E9B78F] mx-auto" />
              <p className="text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
                No verified veterinarians match your filter
              </p>
              <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">
                Only administrator-verified veterinary practitioners appear in this directory.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {directoryVets.map((vet) => (
                <div
                  key={vet.id}
                  className="earthy-card rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[#A95025]/65 dark:hover:border-[#D77A42]/65 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      {vet.profilePhotoUrl ? (
                        <img
                          src={vet.profilePhotoUrl}
                          alt={vet.fullName}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center font-display font-bold text-[#A95025] dark:text-[#E9B78F] shrink-0">
                          {vet.fullName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3] truncate">
                            Dr. {vet.fullName}
                          </h3>
                          <ShieldCheck className="w-4 h-4 text-[#788653] dark:text-[#A1AD75] shrink-0" />
                        </div>
                        <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75] truncate">
                          {vet.specialization}
                        </p>
                        <p className="text-xs text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums">
                          {vet.qualification || 'DVM'} · {vet.yearsExperience} yrs experience
                        </p>
                      </div>
                    </div>

                    <div className="text-xs text-[#876A55] dark:text-[#C5A58C] space-y-1 pt-2 border-t border-[#E8D3BF] dark:border-[#57402F]">
                      <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">{vet.clinicName}</p>
                      {(vet.clinicAddress || vet.city) && (
                        <p className="flex items-center gap-1 text-[#876A55] dark:text-[#C5A58C]">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {[vet.clinicAddress, vet.city].filter(Boolean).join(', ')}
                          </span>
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <span className="flex items-center gap-1 font-mono tabular-nums">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                          {vet.averageRating !== null && vet.averageRating !== undefined
                            ? `${vet.averageRating.toFixed(1)} (${vet.reviewCount ?? 0})`
                            : 'New'}
                        </span>
                        {vet.consultationFeeCents ? (
                          <span className="font-mono font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                            ${(vet.consultationFeeCents / 100).toFixed(2)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openVetProfile(vet)}
                      className="flex-1 px-3.5 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl whitespace-nowrap cursor-pointer transition-colors"
                    >
                      View Profile &amp; Book
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMessageVet(vet.id)}
                      className="p-2 text-[#876A55] dark:text-[#C5A58C] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] hover:text-[#A95025] dark:hover:text-[#E9B78F] cursor-pointer transition-colors"
                      aria-label={`Message Dr. ${vet.fullName}`}
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'messages' && (
        <PortalMessagesSection
          role="pet_owner"
          currentUserUid={profile?.user.firebaseUid ?? ''}
          initialConversationId={activeConversationId}
          quickContacts={quickVetContacts}
        />
      )}

      {/* Public Vet Profile + Booking Modal */}
      {selectedVet && (
        <div className="fixed inset-0 z-50 bg-[#21150F]/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="earthy-card rounded-3xl max-w-3xl w-full p-6 sm:p-8 space-y-6 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                {selectedVet.profilePhotoUrl ? (
                  <img
                    src={selectedVet.profilePhotoUrl}
                    alt={selectedVet.fullName}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center font-display font-bold text-[#A95025] dark:text-[#E9B78F] shrink-0">
                    {selectedVet.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
                      Dr. {selectedVet.fullName}
                    </h3>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
                      <ShieldCheck className="w-4 h-4" />
                      Verified Veterinarian
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#788653] dark:text-[#A1AD75]">
                    {selectedVet.specialization}
                  </p>
                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5 font-mono tabular-nums">
                    {selectedVet.qualification || 'Veterinary Practitioner'} ·{' '}
                    {selectedVet.yearsExperience} yrs experience · {selectedVet.clinicName}
                  </p>
                  {(selectedVet.clinicAddress || selectedVet.city) && (
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
                      {[selectedVet.clinicAddress, selectedVet.city].filter(Boolean).join(', ')}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVet(null)}
                aria-label="Close clinic modal"
                className="p-1.5 text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedVet.bio && (
              <p className="text-sm text-[#60351F] dark:text-[#FFF1E3] leading-relaxed">
                {selectedVet.bio}
              </p>
            )}

            {loadingVetDetail ? (
              <p className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C]">
                Loading clinic availability and reviews...
              </p>
            ) : (
              <>
                {vetAvailability.length > 0 && (
                  <div className="p-4 bg-[#F5E6D5]/60 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-2">
                    <p className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
                      Clinic Consultation Schedule
                    </p>
                    <div className="flex flex-wrap gap-2 text-xs font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                      {vetAvailability.map((av) => {
                        const label =
                          av.dayOfWeek !== null
                            ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][av.dayOfWeek]
                            : av.specificDate;
                        return (
                          <span
                            key={av.id}
                            className={`px-2.5 py-1 border rounded-lg ${
                              av.isAvailable
                                ? 'bg-[#FFF9F2] dark:bg-[#302016] border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3]'
                                : 'bg-[#FDF3E3] dark:bg-[#3A2818] border-[#E9B78F] dark:border-[#7B5434] text-[#7D441E] dark:text-[#F2CBA8]'
                            }`}
                          >
                            {av.isAvailable
                              ? `${label} ${av.startTime.slice(0, 5)}–${av.endTime.slice(0, 5)}`
                              : `Unavailable · ${label}${av.blockReason ? ` (${av.blockReason})` : ''}`}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {pets.length === 0 ? (
                  <div className="p-5 bg-[#F5E6D5]/60 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl flex items-center justify-between gap-4">
                    <p className="text-sm text-[#60351F] dark:text-[#FFF1E3]">
                      Add your pet first to request a consultation.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedVet(null);
                        onAddPetFirst();
                      }}
                      className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
                    >
                      Add Pet
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleRequestAppointment}
                    className="p-5 bg-[#F5E6D5]/60 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
                        Request Appointment
                      </h4>
                      {selectedVet.consultationFeeCents ? (
                        <span className="font-mono text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                          Fee: ${(selectedVet.consultationFeeCents / 100).toFixed(2)}
                        </span>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                          Select Pet *
                        </label>
                        <select
                          required
                          value={bookPetId}
                          onChange={(e) => setBookPetId(e.target.value)}
                          className={MODAL_INPUT_CLASS}
                        >
                          {pets.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.species})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                          Preferred Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={bookDate}
                          onChange={(e) => setBookDate(e.target.value)}
                          className={`${MODAL_INPUT_CLASS} font-mono tabular-nums`}
                        />
                      </div>
                    </div>

                    {isBlockedDate ? (
                      <div className="p-3.5 bg-[#FDF3E3] dark:bg-[#3A2818] border border-[#E9B78F] dark:border-[#7B5434] rounded-xl text-xs text-[#7D441E] dark:text-[#F2CBA8]">
                        Dr. {selectedVet.fullName} is unavailable on{' '}
                        <span className="font-mono tabular-nums">{bookDate}</span> (
                        {blockReason || 'Clinic holiday / leave block'}) — please choose another date.
                      </div>
                    ) : availableSlots.length > 0 ? (
                      <div>
                        <span className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
                          Available Slots for <span className="font-mono tabular-nums">{bookDate}</span>
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {availableSlots.map((sl) => {
                            const active = selectedStartTime === sl.startTime;
                            return (
                              <button
                                key={sl.startTime}
                                type="button"
                                onClick={() => {
                                  setSelectedStartTime(sl.startTime);
                                  setSelectedEndTime(sl.endTime);
                                }}
                                className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded-xl border cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] border-[#A95025] dark:border-[#D77A42]'
                                    : 'bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
                                }`}
                              >
                                {sl.startTime}–{sl.endTime}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                            Preferred Start Time *
                          </label>
                          <input
                            type="time"
                            required
                            value={selectedStartTime}
                            onChange={(e) => setSelectedStartTime(e.target.value)}
                            className={`${MODAL_INPUT_CLASS} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                            Preferred End Time *
                          </label>
                          <input
                            type="time"
                            required
                            value={selectedEndTime}
                            onChange={(e) => setSelectedEndTime(e.target.value)}
                            className={`${MODAL_INPUT_CLASS} font-mono tabular-nums`}
                          />
                        </div>
                        {hasConfiguredAvailability && (
                          <p className="sm:col-span-2 text-xs text-[#7D441E] dark:text-[#F2CBA8]">
                            No configured open slots remain on this date — consider selecting another
                            date or requesting a custom time.
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                        Reason for Consultation *
                      </label>
                      <input
                        type="text"
                        required
                        value={bookReason}
                        onChange={(e) => setBookReason(e.target.value)}
                        placeholder="e.g. Annual wellness exam, skin check, wing feather checkup"
                        className={MODAL_INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                        Pre-Visit Notes (optional)
                      </label>
                      <textarea
                        rows={2}
                        value={bookNotes}
                        onChange={(e) => setBookNotes(e.target.value)}
                        className={MODAL_INPUT_CLASS}
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#60351F] dark:text-[#FFF1E3] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shareFullHistory}
                        onChange={(e) => setShareFullHistory(e.target.checked)}
                        className="rounded accent-[#A95025] dark:accent-[#D77A42]"
                      />
                      <span>
                        Share full medical history with Dr. {selectedVet.fullName} for this pet
                        (can be revoked anytime in Health Records)
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={submittingBooking || isBlockedDate}
                        className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-50 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        {submittingBooking ? 'Requesting...' : 'Submit Appointment Request'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMessageVet(selectedVet.id, bookPetId)}
                        className="px-3.5 py-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] whitespace-nowrap cursor-pointer transition-colors"
                      >
                        Message Clinic First
                      </button>
                    </div>
                  </form>
                )}

                {vetReviews.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-[#E8D3BF] dark:border-[#57402F]">
                    <h4 className="font-display text-sm font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                      Owner Reviews (<span className="font-mono">{vetReviews.length}</span>)
                    </h4>
                    <div className="space-y-2.5">
                      {vetReviews.slice(0, 5).map((r) => (
                        <div
                          key={r.id}
                          className="p-3 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                              {r.ownerName}
                            </span>
                            <span className="font-mono text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                              {r.rating} / 5 ★
                            </span>
                          </div>
                          {r.reviewText && (
                            <p className="text-[#876A55] dark:text-[#C5A58C]">{r.reviewText}</p>
                          )}
                          {r.vetResponse && (
                            <p className="text-[#788653] dark:text-[#A1AD75] pt-1">
                              <strong>Clinic reply:</strong> {r.vetResponse}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewAppt && (
        <div className="fixed inset-0 z-50 bg-[#21150F]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReview}
            className="earthy-card rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
              Review Visit with Dr. {reviewAppt.vetName}
            </h3>
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums">
              Appointment for {reviewAppt.petName} on {reviewAppt.appointmentDate}
            </p>

            <div>
              <span className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1.5">
                Star Rating
              </span>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 cursor-pointer"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= rating
                          ? 'text-amber-500 fill-amber-400'
                          : 'text-[#E8D3BF] dark:text-[#57402F]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Review Comments (optional)
              </label>
              <textarea
                rows={3}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Share your experience with the consultation, clarity, and care..."
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewAppt(null)}
                className="px-4 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReview}
                className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
