import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Calendar, CalendarOff, Clock, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  createVetAvailability,
  deleteVetAvailability,
  fetchVetAvailability,
  updateVetAvailability,
} from '../../lib/vetPortalApi';
import { extractErrorMessage } from '../../lib/firebase';
import type { VetAvailabilitySlot } from '../../types/petoo';

const DAYS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

export function VetAvailabilitySection() {
  const [slots, setSlots] = useState<VetAvailabilitySlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [ruleType, setRuleType] = useState<'available' | 'block'>('available');
  const [mode, setMode] = useState<'weekly' | 'date'>('weekly');
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [specificDate, setSpecificDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [slotDurationMinutes, setSlotDurationMinutes] = useState(30);
  const [blockReason, setBlockReason] = useState('');
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [saving, setSaving] = useState(false);

  // Inline edit state
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editStartTime, setEditStartTime] = useState('09:00');
  const [editEndTime, setEditEndTime] = useState('17:00');
  const [editSlotDuration, setEditSlotDuration] = useState(30);
  const [editIsAvailable, setEditIsAvailable] = useState(true);
  const [editBlockReason, setEditBlockReason] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchVetAvailability();
      setSlots(res.availability);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load availability schedule.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  const handleRuleTypeChange = (nextType: 'available' | 'block') => {
    setRuleType(nextType);
    if (nextType === 'block') {
      setMode('date');
      setStartTime('00:00');
      setEndTime('23:59');
    } else {
      setStartTime('09:00');
      setEndTime('17:00');
      setBlockReason('');
    }
  };

  const handleAddSlot = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const isAvailable = ruleType === 'available';
      const res = await createVetAvailability({
        dayOfWeek: mode === 'weekly' ? dayOfWeek : null,
        specificDate: mode === 'date' ? specificDate : null,
        startTime,
        endTime,
        slotDurationMinutes,
        timezone,
        isAvailable,
        blockReason: !isAvailable ? blockReason.trim() || 'Clinic holiday / leave' : null,
      });
      setSlots((prev) => [...prev, res.slot]);
      if (mode === 'date') setSpecificDate('');
      setBlockReason('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not add availability rule.'));
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (slot: VetAvailabilitySlot) => {
    setEditingSlotId(slot.id);
    setEditStartTime(slot.startTime.slice(0, 5));
    setEditEndTime(slot.endTime.slice(0, 5));
    setEditSlotDuration(slot.slotDurationMinutes);
    setEditIsAvailable(slot.isAvailable);
    setEditBlockReason(slot.blockReason ?? '');
  };

  const handleSaveEdit = async (slot: VetAvailabilitySlot) => {
    setSavingEdit(true);
    setError(null);
    try {
      const res = await updateVetAvailability(slot.id, {
        startTime: editStartTime,
        endTime: editEndTime,
        slotDurationMinutes: editSlotDuration,
        isAvailable: editIsAvailable,
        blockReason: !editIsAvailable
          ? editBlockReason.trim() || 'Clinic holiday / leave'
          : null,
      });
      setSlots((prev) => prev.map((item) => (item.id === slot.id ? res.slot : item)));
      setEditingSlotId(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update availability rule.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (slotId: string) => {
    setError(null);
    try {
      await deleteVetAvailability(slotId);
      setSlots((prev) => prev.filter((s) => s.id !== slotId));
      if (editingSlotId === slotId) setEditingSlotId(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not remove availability window.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Clinic Consultation Availability &amp; Leave Blocks
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Define weekly recurring consultation hours, specific open dates, or holiday/leave blocks.
          Overlapping windows are prevented automatically.
        </p>

        <form
          onSubmit={handleAddSlot}
          className="mt-6 p-5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleRuleTypeChange('available')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  ruleType === 'available'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                Available Clinic Hours
              </button>
              <button
                type="button"
                onClick={() => handleRuleTypeChange('block')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  ruleType === 'block'
                    ? 'bg-amber-700 text-white border-amber-700'
                    : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                Holiday / Leave Block
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMode('weekly')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                  mode === 'weekly'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                Weekly Recurring Day
              </button>
              <button
                type="button"
                onClick={() => setMode('date')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                  mode === 'date'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                Specific Calendar Date
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {mode === 'weekly' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Day of Week
                </label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                >
                  {DAYS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={specificDate}
                  onChange={(e) => setSpecificDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Time
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                End Time
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono"
              />
            </div>

            {ruleType === 'available' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Slot Length
                </label>
                <select
                  value={slotDurationMinutes}
                  onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Block Reason
                </label>
                <input
                  type="text"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Conference / Holiday"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Timezone
              </label>
              <input
                type="text"
                required
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white rounded-lg disabled:opacity-60 whitespace-nowrap cursor-pointer ${
              ruleType === 'block'
                ? 'bg-amber-700 hover:bg-amber-800'
                : 'bg-teal-700 hover:bg-teal-800'
            }`}
          >
            <Plus className="w-4 h-4" />
            {saving
              ? 'Saving...'
              : ruleType === 'block'
                ? 'Block Date / Hours'
                : 'Add Availability Window'}
          </button>
        </form>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Active Schedule Windows &amp; Blocks
        </h3>
        {loading ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            Loading availability...
          </p>
        ) : slots.length === 0 ? (
          <div className="mt-4 p-6 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl text-center">
            <Calendar className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
              No consultation windows configured
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add weekly recurring clinic hours above so pet owners see your real-time bookable
              slots.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {slots.map((slot) => {
              const dayName =
                slot.dayOfWeek !== null
                  ? DAYS.find((d) => d.value === slot.dayOfWeek)?.label ?? 'Day'
                  : slot.specificDate;
              const isEditing = editingSlotId === slot.id;

              return (
                <div
                  key={slot.id}
                  className={`p-4 space-y-3 ${
                    slot.isAvailable
                      ? 'bg-white dark:bg-[#111827]'
                      : 'bg-amber-50/40 dark:bg-amber-950/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {slot.isAvailable ? (
                        <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                      ) : (
                        <CalendarOff className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {dayName}
                          </p>
                          {!slot.isAvailable && (
                            <span className="px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-md">
                              Unavailable · {slot.blockReason || 'Holiday / Leave'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {slot.startTime.slice(0, 5)} – {slot.endTime.slice(0, 5)}
                          {slot.isAvailable ? ` · ${slot.slotDurationMinutes} min slots` : ''} ·{' '}
                          {slot.timezone}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingSlotId(null) : startEditing(slot))}
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 rounded-lg cursor-pointer"
                        aria-label="Edit availability slot"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(slot.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded-lg cursor-pointer"
                        aria-label="Delete availability slot"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Rule Type
                        </label>
                        <select
                          value={editIsAvailable ? 'available' : 'block'}
                          onChange={(e) => setEditIsAvailable(e.target.value === 'available')}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                        >
                          <option value="available">Available</option>
                          <option value="block">Unavailable / Leave</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Start Time
                        </label>
                        <input
                          type="time"
                          value={editStartTime}
                          onChange={(e) => setEditStartTime(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          End Time
                        </label>
                        <input
                          type="time"
                          value={editEndTime}
                          onChange={(e) => setEditEndTime(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono"
                        />
                      </div>
                      {editIsAvailable ? (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Slot Length
                          </label>
                          <select
                            value={editSlotDuration}
                            onChange={(e) => setEditSlotDuration(Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                          >
                            <option value={15}>15 min</option>
                            <option value={30}>30 min</option>
                            <option value={45}>45 min</option>
                            <option value={60}>60 min</option>
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Block Reason
                          </label>
                          <input
                            type="text"
                            value={editBlockReason}
                            onChange={(e) => setEditBlockReason(e.target.value)}
                            placeholder="Holiday / Leave"
                            className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                          />
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => handleSaveEdit(slot)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                        >
                          {savingEdit ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSlotId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
