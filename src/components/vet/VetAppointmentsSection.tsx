import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FilePlus2,
  List,
  MessageSquare,
  RotateCcw,
  UserRound,
  X,
} from 'lucide-react';
import {
  fetchVetAppointments,
  openChatConversation,
  vetRespondAppointment,
} from '../../lib/vetPortalApi';
import { extractErrorMessage } from '../../lib/firebase';
import type { AppointmentStatus, PortalAppointmentItem } from '../../types/petoo';

type ViewMode = 'list' | 'day' | 'week' | 'month';

const STATUS_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Requested' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'rescheduled', label: 'Rescheduled' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'rejected', label: 'Rejected' },
];

function statusStyle(status: AppointmentStatus): string {
  switch (status) {
    case 'confirmed':
      return 'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800';
    case 'pending':
      return 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800';
    case 'rescheduled':
      return 'text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-800';
    case 'completed':
      return 'text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700';
    case 'rejected':
    case 'cancelled':
      return 'text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800';
  }
}

function formatStatusLabel(status: AppointmentStatus): string {
  return status === 'pending' ? 'Requested' : status;
}

function isoDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function VetAppointmentsSection({
  onOpenPatientChart,
  onStartConsultation,
  onOpenConversation,
  onAppointmentUpdated,
}: {
  onOpenPatientChart: (petId: string) => void;
  onStartConsultation: (petId: string, appointmentId: string) => void;
  onOpenConversation: (conversationId: string) => void;
  onAppointmentUpdated?: () => void;
}) {
  const [appointments, setAppointments] = useState<PortalAppointmentItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [anchorDate, setAnchorDate] = useState<string>(() => isoDateLocal(new Date()));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Action modal state
  const [modalAppt, setModalAppt] = useState<PortalAppointmentItem | null>(null);
  const [modalAction, setModalAction] = useState<
    'reject' | 'reschedule' | 'complete' | 'cancel' | null
  >(null);
  const [reasonText, setReasonText] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [vetNotes, setVetNotes] = useState('');
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleStart, setRescheduleStart] = useState('09:00');
  const [rescheduleEnd, setRescheduleEnd] = useState('09:30');
  const [followUpDate, setFollowUpDate] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchVetAppointments(statusFilter);
      setAppointments(res.appointments);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load appointments.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  const handleQuickConfirm = async (appt: PortalAppointmentItem) => {
    setSubmittingId(appt.id);
    setError(null);
    try {
      await vetRespondAppointment(appt.id, { action: 'confirm' });
      await loadAppointments();
      onAppointmentUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not confirm appointment.'));
    } finally {
      setSubmittingId(null);
    }
  };

  const openActionModal = (
    appt: PortalAppointmentItem,
    action: 'reject' | 'reschedule' | 'complete' | 'cancel',
  ) => {
    setModalAppt(appt);
    setModalAction(action);
    setReasonText('');
    setRescheduleReason(appt.rescheduleReason ?? '');
    setVetNotes(appt.vetNotes ?? '');
    setRescheduleDate(appt.appointmentDate);
    setRescheduleStart(appt.startTime.slice(0, 5));
    setRescheduleEnd(appt.endTime.slice(0, 5));
    setFollowUpDate(appt.followUpRecommendedDate ?? '');
  };

  const handleModalSubmit = async () => {
    if (!modalAppt || !modalAction) return;
    setSubmittingId(modalAppt.id);
    setError(null);
    try {
      await vetRespondAppointment(modalAppt.id, {
        action: modalAction,
        rejectionReason: modalAction === 'reject' ? reasonText.trim() : undefined,
        cancellationReason: modalAction === 'cancel' ? reasonText.trim() : undefined,
        rescheduleReason:
          modalAction === 'reschedule' ? rescheduleReason.trim() || null : undefined,
        vetNotes: vetNotes.trim() || undefined,
        appointmentDate: modalAction === 'reschedule' ? rescheduleDate : undefined,
        startTime: modalAction === 'reschedule' ? rescheduleStart : undefined,
        endTime: modalAction === 'reschedule' ? rescheduleEnd : undefined,
        followUpRecommendedDate: modalAction === 'complete' ? followUpDate || null : undefined,
      });
      setModalAppt(null);
      setModalAction(null);
      await loadAppointments();
      onAppointmentUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update appointment.'));
    } finally {
      setSubmittingId(null);
    }
  };

  const handleMessageOwner = async (appt: PortalAppointmentItem) => {
    setError(null);
    try {
      const res = await openChatConversation({
        ownerFirebaseUid: appt.ownerFirebaseUid,
        petId: appt.petId,
        appointmentId: appt.id,
      });
      onOpenConversation(res.conversation.id);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to open chat thread.'));
    }
  };

  const stepAnchorDate = (deltaDays: number) => {
    const d = new Date(`${anchorDate}T00:00:00`);
    d.setDate(d.getDate() + deltaDays);
    setAnchorDate(isoDateLocal(d));
  };

  const weekDates = useMemo(() => {
    const base = new Date(`${anchorDate}T00:00:00`);
    const day = base.getDay();
    const start = new Date(base);
    start.setDate(base.getDate() - day);
    return Array.from({ length: 7 }).map((_, i) => {
      const cur = new Date(start);
      cur.setDate(start.getDate() + i);
      return isoDateLocal(cur);
    });
  }, [anchorDate]);

  const monthCells = useMemo(() => {
    const base = new Date(`${anchorDate}T00:00:00`);
    const year = base.getFullYear();
    const month = base.getMonth();
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<string | null> = [];
    for (let i = 0; i < startWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [anchorDate]);

  const visibleAppointments = useMemo(() => {
    if (viewMode === 'day') {
      return appointments.filter((a) => a.appointmentDate === anchorDate);
    }
    if (viewMode === 'week') {
      const set = new Set(weekDates);
      return appointments.filter((a) => set.has(a.appointmentDate));
    }
    if (viewMode === 'month') {
      const prefix = anchorDate.slice(0, 7);
      return appointments.filter((a) => a.appointmentDate.startsWith(prefix));
    }
    return appointments;
  }, [appointments, viewMode, anchorDate, weekDates]);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Clinic Appointments &amp; Schedule
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Review appointment requests, resolve schedule conflicts, and manage consultations
              across list, day, week, and month views.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'list', label: 'List', icon: List },
                { id: 'day', label: 'Day', icon: Clock },
                { id: 'week', label: 'Week', icon: CalendarDays },
                { id: 'month', label: 'Month', icon: CalendarDays },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = viewMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setViewMode(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-[#FAFBF9] dark:bg-[#0B1120] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-slate-800">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                  statusFilter === f.id
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'bg-[#FAFBF9] dark:bg-[#0B1120] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {viewMode !== 'list' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  stepAnchorDate(viewMode === 'day' ? -1 : viewMode === 'week' ? -7 : -30)
                }
                className="p-1.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Previous period"
              >
                <ChevronLeft className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              </button>
              <input
                type="date"
                value={anchorDate}
                onChange={(e) => setAnchorDate(e.target.value)}
                className="px-2.5 py-1 text-xs font-mono bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              />
              <button
                type="button"
                onClick={() =>
                  stepAnchorDate(viewMode === 'day' ? 1 : viewMode === 'week' ? 7 : 30)
                }
                className="p-1.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Next period"
              >
                <ChevronRight className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              </button>
            </div>
          )}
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

      {viewMode === 'month' && !loading && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3 font-mono">
            Month View · {anchorDate.slice(0, 7)}
          </p>
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {monthCells.map((cellDate, idx) => {
              if (!cellDate) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[76px] bg-slate-50/50 dark:bg-slate-900/40 rounded-lg"
                  />
                );
              }
              const dayAppts = appointments.filter((a) => a.appointmentDate === cellDate);
              return (
                <button
                  key={cellDate}
                  type="button"
                  onClick={() => {
                    setAnchorDate(cellDate);
                    setViewMode('day');
                  }}
                  className={`min-h-[76px] p-2 text-left border rounded-lg transition-colors cursor-pointer ${
                    cellDate === anchorDate
                      ? 'border-teal-700 bg-teal-50/50 dark:bg-teal-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-[#FAFBF9] dark:bg-[#0B1120] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {Number(cellDate.slice(-2))}
                  </span>
                  <div className="mt-1 space-y-1">
                    {dayAppts.slice(0, 2).map((a) => (
                      <div
                        key={a.id}
                        className="text-[10px] truncate px-1.5 py-0.5 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                      >
                        {a.startTime.slice(0, 5)} {a.petName}
                      </div>
                    ))}
                    {dayAppts.length > 2 && (
                      <div className="text-[10px] font-mono text-teal-800 dark:text-teal-400">
                        +{dayAppts.length - 2} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'week' && !loading && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="grid grid-cols-1 sm:grid-cols-7 gap-3">
            {weekDates.map((d) => {
              const dayAppts = appointments.filter((a) => a.appointmentDate === d);
              return (
                <div
                  key={d}
                  className="bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-3 min-h-[140px]"
                >
                  <p className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 pb-2 border-b border-slate-200 dark:border-slate-800 tabular-nums">
                    {new Date(`${d}T00:00:00`).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                  <div className="mt-2 space-y-2">
                    {dayAppts.length === 0 ? (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">Open</p>
                    ) : (
                      dayAppts.map((a) => (
                        <div
                          key={a.id}
                          className="p-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          <p className="font-mono text-[11px] font-semibold text-teal-800 dark:text-teal-400 tabular-nums">
                            {a.startTime.slice(0, 5)}
                          </p>
                          <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                            {a.petName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                            {formatStatusLabel(a.status)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Detailed Appointment Cards */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading appointments...</p>
        ) : visibleAppointments.length === 0 ? (
          <div className="p-8 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl text-center">
            <CalendarDays className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
              No appointments in this view
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Try switching filters or date windows. Incoming owner requests appear here
              immediately.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleAppointments.map((appt) => (
              <div
                key={appt.id}
                className="py-5 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {appt.appointmentDate} · {appt.startTime.slice(0, 5)}–
                      {appt.endTime.slice(0, 5)}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold border rounded-md capitalize ${statusStyle(
                        appt.status,
                      )}`}
                    >
                      {formatStatusLabel(appt.status)}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {appt.timezone}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {appt.petName}{' '}
                    <span className="font-normal text-slate-600 dark:text-slate-400">
                      ({appt.petCategory} · {appt.petSpecies}) · Owner: {appt.ownerName}
                    </span>
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    Reason: {appt.reason}
                  </p>
                  {appt.ownerNotes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Owner notes: {appt.ownerNotes}
                    </p>
                  )}
                  {appt.rescheduleReason && (
                    <p className="text-xs text-teal-800 dark:text-teal-300">
                      Reschedule note: {appt.rescheduleReason}
                    </p>
                  )}
                  {appt.vetNotes && (
                    <p className="text-xs text-teal-800 dark:text-teal-300">
                      Clinical note: {appt.vetNotes}
                    </p>
                  )}
                  {appt.rejectionReason && (
                    <p className="text-xs text-red-700 dark:text-red-400">
                      Rejection reason: {appt.rejectionReason}
                    </p>
                  )}
                  {appt.followUpRecommendedDate && (
                    <p className="text-xs text-teal-800 dark:text-teal-400 font-mono tabular-nums">
                      Follow-up recommended: {appt.followUpRecommendedDate}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {appt.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={submittingId === appt.id}
                        onClick={() => handleQuickConfirm(appt)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => openActionModal(appt, 'reschedule')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => openActionModal(appt, 'reject')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  )}

                  {(appt.status === 'confirmed' || appt.status === 'rescheduled') && (
                    <>
                      <button
                        type="button"
                        onClick={() => openActionModal(appt, 'complete')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark Completed
                      </button>
                      <button
                        type="button"
                        onClick={() => openActionModal(appt, 'reschedule')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => openActionModal(appt, 'cancel')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  )}

                  {(appt.status === 'confirmed' ||
                    appt.status === 'rescheduled' ||
                    appt.status === 'completed') && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenPatientChart(appt.petId)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <UserRound className="w-3.5 h-3.5" />
                        Patient Chart
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartConsultation(appt.petId, appt.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        Log Consultation
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => handleMessageOwner(appt)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Message
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Appointment Action Dialog */}
      {modalAppt && modalAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 capitalize">
              {modalAction} Appointment — {modalAppt.petName}
            </h3>

            {modalAction === 'reschedule' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      New Date
                    </label>
                    <input
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Start
                    </label>
                    <input
                      type="time"
                      value={rescheduleStart}
                      onChange={(e) => setRescheduleStart(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      End
                    </label>
                    <input
                      type="time"
                      value={rescheduleEnd}
                      onChange={(e) => setRescheduleEnd(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Reschedule Reason (optional)
                  </label>
                  <input
                    type="text"
                    value={rescheduleReason}
                    onChange={(e) => setRescheduleReason(e.target.value)}
                    placeholder="e.g. Clinic emergency surgery conflict"
                    className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                  />
                </div>
              </div>
            )}

            {(modalAction === 'reject' || modalAction === 'cancel') && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {modalAction === 'reject' ? 'Rejection Reason *' : 'Cancellation Reason'}
                </label>
                <textarea
                  rows={3}
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder="Provide a clear explanation for the pet owner..."
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                />
              </div>
            )}

            {modalAction === 'complete' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Recommended Follow-Up Date (optional)
                </label>
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Notes for Owner (optional)
              </label>
              <textarea
                rows={2}
                value={vetNotes}
                onChange={(e) => setVetNotes(e.target.value)}
                placeholder="Preparation or follow-up guidance..."
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setModalAppt(null);
                  setModalAction(null);
                }}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={
                  submittingId === modalAppt.id ||
                  (modalAction === 'reject' && reasonText.trim().length < 2)
                }
                onClick={handleModalSubmit}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {submittingId === modalAppt.id ? 'Saving...' : 'Confirm Update'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
