import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  MessageSquare,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchBusinessBookings,
  fetchBusinessStaff,
  openBusinessChatConversation,
  updateBusinessBookingApi,
} from '../../lib/marketplaceApi';
import { formatMoneyFromCents } from '../../lib/marketplaceCategories';
import type {
  BusinessBookingItem,
  BusinessStaffItem,
  BusinessStaffRole,
  MarketplaceBookingStatus,
} from '../../types/petoo';

const STATUS_FILTERS: Array<{ id: 'all' | MarketplaceBookingStatus; label: string }> = [
  { id: 'all', label: 'All Bookings' },
  { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'rescheduled', label: 'Rescheduled' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'rejected', label: 'Rejected' },
];

export function BusinessBookingsSection({
  memberRole,
  onOpenChat,
  onRefreshDashboard,
}: {
  memberRole?: BusinessStaffRole;
  onOpenChat: (conversationId?: string) => void;
  onRefreshDashboard: () => Promise<void>;
}) {
  const canAssignStaff = memberRole !== 'service_staff';
  const [bookings, setBookings] = useState<BusinessBookingItem[]>([]);
  const [staff, setStaff] = useState<BusinessStaffItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | MarketplaceBookingStatus>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Per-booking inline panels
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('10:00');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const [bkRes, stRes] = await Promise.all([
        fetchBusinessBookings(statusFilter),
        fetchBusinessStaff(),
      ]);
      setBookings(bkRes.bookings);
      setStaff(stRes.staff.filter((m) => m.isActive));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load bookings.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const runAction = async (
    bookingId: string,
    payload: Parameters<typeof updateBusinessBookingApi>[1],
    msg: string,
  ) => {
    setError(null);
    setSuccess(null);
    setBusyId(bookingId);
    try {
      await updateBusinessBookingApi(bookingId, payload);
      setRejectingId(null);
      setRejectReason('');
      setReschedulingId(null);
      await Promise.all([loadBookings(), onRefreshDashboard()]);
      setSuccess(msg);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update booking.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleStartChat = async (booking: BusinessBookingItem) => {
    if (!booking.customerFirebaseUid) {
      setError('Customer messaging account reference is unavailable for this booking.');
      return;
    }
    try {
      const res = await openBusinessChatConversation({
        ownerFirebaseUid: booking.customerFirebaseUid,
        petId: booking.petId,
        bookingId: booking.id,
      });
      onOpenChat(res.conversation.id);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to open chat with customer.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="earthy-card rounded-3xl p-6">
        <h2 className="font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
          Incoming &amp; Active Bookings
        </h2>
        <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
          Review booking requests, pet allergies &amp; special care notes, assign specialists, or
          reschedule time slots.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                statusFilter === f.id
                  ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] dark:text-[#21150F] border-[#A95025] dark:border-[#D77A42]'
                  : 'bg-[#F5E6D5]/70 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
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

      {loading ? (
        <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
          Loading bookings...
        </div>
      ) : bookings.length === 0 ? (
        <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
          No bookings match this status filter yet.
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((bk) => {
            const isActive =
              bk.status === 'pending' ||
              bk.status === 'confirmed' ||
              bk.status === 'rescheduled';

            return (
              <div key={bk.id} className="earthy-card rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-semibold uppercase tracking-wide ${
                          bk.status === 'confirmed'
                            ? 'text-[#788653] dark:text-[#A1AD75]'
                            : bk.status === 'completed'
                              ? 'text-[#876A55] dark:text-[#C5A58C]'
                              : bk.status === 'rejected' || bk.status === 'cancelled'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-[#A95025] dark:text-[#E9B78F]'
                        }`}
                      >
                        {bk.status}
                      </span>
                      <span className="text-[#876A55]/60 dark:text-[#C5A58C]/60">·</span>
                      <span className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                        {bk.serviceName}
                      </span>
                      <span className="text-[#876A55]/60 dark:text-[#C5A58C]/60">·</span>
                      <span className="font-mono text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                        {formatMoneyFromCents(bk.totalPriceCents, bk.currency)}
                      </span>
                    </div>

                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                      When:{' '}
                      <strong className="text-[#60351F] dark:text-[#FFF1E3]">
                        {bk.bookingDate || bk.scheduledAt.slice(0, 10)}
                      </strong>{' '}
                      at{' '}
                      <strong className="text-[#60351F] dark:text-[#FFF1E3]">
                        {bk.startTime || '—'}–{bk.endTime || '—'}
                      </strong>{' '}
                      ({bk.timezone}) · {bk.serviceLocation || 'In-Studio'}
                    </p>

                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                      Customer:{' '}
                      <strong className="text-[#60351F] dark:text-[#FFF1E3]">
                        {bk.customerName || 'Pet Owner'}
                      </strong>
                      {bk.customerEmail ? ` · ${bk.customerEmail}` : ''}
                      {bk.customerPhone ? ` · ${bk.customerPhone}` : ''}
                    </p>

                    {bk.pet && (
                      <div className="mt-2 p-3.5 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-xs space-y-1">
                        <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          Pet: {bk.pet.name} ({bk.pet.category} · {bk.pet.species}
                          {bk.pet.breed ? ` · ${bk.pet.breed}` : ''})
                        </p>
                        {bk.pet.allergies && (
                          <p className="text-[#A95025] dark:text-[#E9B78F]">
                            Allergies: {bk.pet.allergies}
                          </p>
                        )}
                        {bk.pet.specialCareRequirements && (
                          <p className="text-[#60351F]/90 dark:text-[#FFF1E3]/90">
                            Special care: {bk.pet.specialCareRequirements}
                          </p>
                        )}
                      </div>
                    )}

                    {bk.ownerNotes && (
                      <p className="text-xs text-[#60351F]/90 dark:text-[#FFF1E3]/90">
                        Customer note: “{bk.ownerNotes}”
                      </p>
                    )}
                    {bk.rejectionReason && (
                      <p className="text-xs text-red-700 dark:text-red-400">
                        Rejection reason: {bk.rejectionReason}
                      </p>
                    )}
                    {bk.cancellationReason && (
                      <p className="text-xs text-red-700 dark:text-red-400">
                        Cancellation reason: {bk.cancellationReason}
                      </p>
                    )}

                    {bk.attachments && bk.attachments.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-2">
                        {bk.attachments.map((att) => (
                          <a
                            key={att.storagePath}
                            href={att.signedUrl || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-xl border ${
                              att.signedUrl
                                ? 'text-[#A95025] dark:text-[#E9B78F] bg-[#F5E6D5]/70 dark:bg-[#21150F] border-[#E8D3BF] dark:border-[#57402F] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E]'
                                : 'text-[#876A55]/60 border-[#E8D3BF] dark:border-[#57402F] pointer-events-none'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate max-w-[180px]">{att.name}</span>
                            {att.signedUrl && <ExternalLink className="w-3 h-3 shrink-0" />}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Staff assignment & actions */}
                  <div className="flex flex-col gap-2.5 lg:items-end shrink-0">
                    {isActive && staff.length > 0 && canAssignStaff ? (
                      <div className="flex items-center gap-2">
                        <UserCheck className="w-3.5 h-3.5 text-[#876A55] dark:text-[#C5A58C]" />
                        <select
                          value={bk.staffId ?? ''}
                          disabled={busyId === bk.id}
                          onChange={(e) =>
                            runAction(
                              bk.id,
                              {
                                action: 'assign_staff',
                                staffId: e.target.value || null,
                              },
                              'Staff assignment updated.',
                            )
                          }
                          className="px-2.5 py-1.5 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                        >
                          <option value="">Unassigned (Any Staff)</option>
                          {staff.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.fullName} ({m.role.replace('business_', '').replace('_', ' ')})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      bk.staffName && (
                        <p className="text-xs text-[#876A55] dark:text-[#C5A58C] flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Assigned: {bk.staffName}</span>
                        </p>
                      )
                    )}

                    <div className="flex flex-wrap gap-2">
                      {bk.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === bk.id}
                          onClick={() =>
                            runAction(
                              bk.id,
                              {
                                action: 'confirm',
                                staffId: bk.staffId,
                                businessNotes: notesDraft[bk.id] ?? bk.businessNotes,
                              },
                              'Booking confirmed.',
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#FFF9F2] bg-[#788653] hover:bg-[#647142] dark:bg-[#A1AD75] dark:text-[#21150F] dark:hover:bg-[#B2BD88] rounded-xl cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirm
                        </button>
                      )}

                      {(bk.status === 'confirmed' || bk.status === 'rescheduled') && (
                        <button
                          type="button"
                          disabled={busyId === bk.id}
                          onClick={() =>
                            runAction(
                              bk.id,
                              {
                                action: 'complete',
                                businessNotes: notesDraft[bk.id] ?? bk.businessNotes,
                              },
                              'Booking marked completed. Customer can now leave a review.',
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Completed
                        </button>
                      )}

                      {isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setReschedulingId(reschedulingId === bk.id ? null : bk.id);
                            setRescheduleDate(bk.bookingDate || new Date().toISOString().slice(0, 10));
                            setRescheduleTime(bk.startTime || '10:00');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer transition-colors"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          Reschedule
                        </button>
                      )}

                      {bk.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingId(rejectingId === bk.id ? null : bk.id);
                            setRejectReason('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleStartChat(bk)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] cursor-pointer transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Message
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inline Business Note */}
                {isActive && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#E8D3BF] dark:border-[#57402F]">
                    <input
                      type="text"
                      value={notesDraft[bk.id] ?? bk.businessNotes ?? ''}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({ ...prev, [bk.id]: e.target.value }))
                      }
                      placeholder="Internal or arrival prep note for this booking..."
                      className="flex-1 px-3 py-1.5 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                    />
                  </div>
                )}

                {/* Inline Reject Panel */}
                {rejectingId === bk.id && (
                  <div className="p-3.5 bg-red-50/75 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-2xl flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Required reason for declining this request..."
                      className="flex-1 px-3 py-1.5 text-xs bg-[#FFF9F2] dark:bg-[#21150F] border border-red-200 dark:border-red-800 rounded-xl text-[#60351F] dark:text-[#FFF1E3]"
                    />
                    <button
                      type="button"
                      disabled={!rejectReason.trim() || busyId === bk.id}
                      onClick={() =>
                        runAction(
                          bk.id,
                          { action: 'reject', rejectionReason: rejectReason.trim() },
                          'Booking declined.',
                        )
                      }
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl disabled:opacity-50 cursor-pointer"
                    >
                      Confirm Reject
                    </button>
                  </div>
                )}

                {/* Inline Reschedule Panel */}
                {reschedulingId === bk.id && (
                  <div className="p-3.5 bg-[#F0DCC8]/65 dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                    <input
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="px-3 py-1.5 text-xs font-mono tabular-nums bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3]"
                    />
                    <input
                      type="time"
                      value={rescheduleTime}
                      onChange={(e) => setRescheduleTime(e.target.value)}
                      className="px-3 py-1.5 text-xs font-mono tabular-nums bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3]"
                    />
                    <input
                      type="text"
                      value={rescheduleReason}
                      onChange={(e) => setRescheduleReason(e.target.value)}
                      placeholder="Reason (optional)"
                      className="px-3 py-1.5 text-xs bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3]"
                    />
                    <button
                      type="button"
                      disabled={busyId === bk.id}
                      onClick={() =>
                        runAction(
                          bk.id,
                          {
                            action: 'reschedule',
                            bookingDate: rescheduleDate,
                            startTime: rescheduleTime,
                            rescheduleReason: rescheduleReason.trim() || null,
                          },
                          'Booking rescheduled.',
                        )
                      }
                      className="px-3.5 py-1.5 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
                    >
                      Save New Slot
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
