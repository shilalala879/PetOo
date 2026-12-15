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
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Incoming &amp; Active Bookings
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Review booking requests, pet allergies &amp; special care notes, assign specialists, or reschedule time slots.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-violet-700 text-white border-violet-700'
                  : 'bg-[#FAFBF9] dark:bg-[#0B1120] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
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

      {loading ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
          Loading bookings...
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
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
              <div
                key={bk.id}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-semibold uppercase tracking-wide ${
                          bk.status === 'confirmed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : bk.status === 'completed'
                              ? 'text-teal-700 dark:text-teal-400'
                              : bk.status === 'rejected' || bk.status === 'cancelled'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {bk.status}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                        {bk.serviceName}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatMoneyFromCents(bk.totalPriceCents, bk.currency)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      When: <strong className="text-slate-800 dark:text-slate-200">{bk.bookingDate || bk.scheduledAt.slice(0, 10)}</strong> at{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {bk.startTime || '—'}–{bk.endTime || '—'}
                      </strong>{' '}
                      ({bk.timezone}) · {bk.serviceLocation || 'In-Studio'}
                    </p>

                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Customer: <strong className="text-slate-800 dark:text-slate-200">{bk.customerName || 'Pet Owner'}</strong>
                      {bk.customerEmail ? ` · ${bk.customerEmail}` : ''}
                      {bk.customerPhone ? ` · ${bk.customerPhone}` : ''}
                    </p>

                    {bk.pet && (
                      <div className="mt-2 p-3 rounded-xl bg-[#FAF8FF] dark:bg-[#17132B] border border-violet-200/70 dark:border-violet-900/50 text-xs space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Pet: {bk.pet.name} ({bk.pet.category} · {bk.pet.species}
                          {bk.pet.breed ? ` · ${bk.pet.breed}` : ''})
                        </p>
                        {bk.pet.allergies && (
                          <p className="text-amber-800 dark:text-amber-300">
                            Allergies: {bk.pet.allergies}
                          </p>
                        )}
                        {bk.pet.specialCareRequirements && (
                          <p className="text-slate-700 dark:text-slate-300">
                            Special care: {bk.pet.specialCareRequirements}
                          </p>
                        )}
                      </div>
                    )}

                    {bk.ownerNotes && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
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
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border ${
                              att.signedUrl
                                ? 'text-teal-800 dark:text-teal-300 bg-[#FAFBF9] dark:bg-[#0B1120] border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                                : 'text-slate-400 border-slate-200 dark:border-slate-800 pointer-events-none'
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
                        <UserCheck className="w-3.5 h-3.5 text-slate-400" />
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
                          className="px-2.5 py-1.5 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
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
                        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleStartChat(bk)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-800 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 rounded-lg hover:bg-violet-100 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Message
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inline Business Note */}
                {isActive && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <input
                      type="text"
                      value={notesDraft[bk.id] ?? bk.businessNotes ?? ''}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({ ...prev, [bk.id]: e.target.value }))
                      }
                      placeholder="Internal or arrival prep note for this booking..."
                      className="flex-1 px-3 py-1.5 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                    />
                  </div>
                )}

                {/* Inline Reject Panel */}
                {rejectingId === bk.id && (
                  <div className="p-3.5 bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Required reason for declining this request..."
                      className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-red-200 dark:border-red-800 rounded-lg text-slate-900 dark:text-slate-100"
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
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-50 cursor-pointer"
                    >
                      Confirm Reject
                    </button>
                  </div>
                )}

                {/* Inline Reschedule Panel */}
                {reschedulingId === bk.id && (
                  <div className="p-3.5 bg-[#FAF8FF] dark:bg-[#17132B] border border-violet-200 dark:border-violet-800 rounded-xl grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                    <input
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="time"
                      value={rescheduleTime}
                      onChange={(e) => setRescheduleTime(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={rescheduleReason}
                      onChange={(e) => setRescheduleReason(e.target.value)}
                      placeholder="Reason (optional)"
                      className="px-3 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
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
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-lg cursor-pointer"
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
