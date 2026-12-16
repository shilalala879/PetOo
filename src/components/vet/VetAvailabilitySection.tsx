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

const INPUT_CLASS =
  'w-full px-3.5 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42] transition-colors';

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
      <div className="earthy-card rounded-3xl p-6 sm:p-8">
        <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
          Clinic Hours &amp; Time Off
        </p>
        <h2 className="mt-0.5 font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
          Clinic Consultation Availability &amp; Leave Blocks
        </h2>
        <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
          Define weekly recurring consultation hours, specific open dates, or holiday/leave blocks.
          Overlapping windows are prevented automatically.
        </p>

        <form
          onSubmit={handleAddSlot}
          className="mt-6 p-5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleRuleTypeChange('available')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors whitespace-nowrap ${
                  ruleType === 'available'
                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-white border-[#A95025] dark:border-[#D77A42]'
                    : 'bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F]'
                }`}
              >
                Available Clinic Hours
              </button>
              <button
                type="button"
                onClick={() => handleRuleTypeChange('block')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors whitespace-nowrap ${
                  ruleType === 'block'
                    ? 'bg-[#8E411C] dark:bg-[#B85C28] text-white border-[#8E411C] dark:border-[#B85C28]'
                    : 'bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F]'
                }`}
              >
                Holiday / Leave Block
              </button>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F0DCC8]/80 dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F]">
              <button
                type="button"
                onClick={() => setMode('weekly')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                  mode === 'weekly'
                    ? 'bg-[#60351F] dark:bg-[#FFF1E3] text-[#FFF9F2] dark:text-[#21150F]'
                    : 'text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
                }`}
              >
                Weekly Recurring Day
              </button>
              <button
                type="button"
                onClick={() => setMode('date')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                  mode === 'date'
                    ? 'bg-[#60351F] dark:bg-[#FFF1E3] text-[#FFF9F2] dark:text-[#21150F]'
                    : 'text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
                }`}
              >
                Specific Calendar Date
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {mode === 'weekly' ? (
              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Day of Week
                </label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className={INPUT_CLASS}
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
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={specificDate}
                  onChange={(e) => setSpecificDate(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Start Time
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                End Time
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>

            {ruleType === 'available' ? (
              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Slot Length
                </label>
                <select
                  value={slotDurationMinutes}
                  onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
                  className={INPUT_CLASS}
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Block Reason
                </label>
                <input
                  type="text"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Conference / Holiday"
                  className={INPUT_CLASS}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Timezone
              </label>
              <input
                type="text"
                required
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white rounded-xl disabled:opacity-60 whitespace-nowrap cursor-pointer transition-colors ${
              ruleType === 'block'
                ? 'bg-[#8E411C] hover:bg-[#753415] dark:bg-[#B85C28] dark:hover:bg-[#A95025]'
                : 'bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56]'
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

      <div className="earthy-card rounded-3xl p-6 sm:p-8">
        <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
          Active Schedule Windows &amp; Blocks
        </h3>
        {loading ? (
          <p className="mt-4 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Loading availability...
          </p>
        ) : slots.length === 0 ? (
          <div className="mt-4 p-6 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl text-center">
            <Calendar className="w-8 h-8 text-[#A95025]/45 dark:text-[#E9B78F]/45 mx-auto" />
            <p className="mt-2 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3]">
              No consultation windows configured
            </p>
            <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C]">
              Add weekly recurring clinic hours above so pet owners see your real-time bookable
              slots.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#E8D3BF] dark:divide-[#57402F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl overflow-hidden">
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
                      ? 'bg-[#FFF9F2] dark:bg-[#302016]'
                      : 'bg-[#FDF3E3] dark:bg-[#3A2818]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {slot.isAvailable ? (
                        <Clock className="w-4 h-4 text-[#788653] dark:text-[#A1AD75] shrink-0" />
                      ) : (
                        <CalendarOff className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] shrink-0" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                            {dayName}
                          </p>
                          {!slot.isAvailable && (
                            <span className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
                              · Unavailable · {slot.blockReason || 'Holiday / Leave'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums mt-0.5">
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
                        className="p-1.5 text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#E9B78F] rounded-lg cursor-pointer transition-colors"
                        aria-label="Edit availability slot"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(slot.id)}
                        className="p-1.5 text-[#876A55] dark:text-[#C5A58C] hover:text-red-700 dark:hover:text-red-400 rounded-lg cursor-pointer transition-colors"
                        aria-label="Delete availability slot"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-3 border-t border-[#E8D3BF] dark:border-[#57402F] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                      <div>
                        <label className="block text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] mb-1">
                          Rule Type
                        </label>
                        <select
                          value={editIsAvailable ? 'available' : 'block'}
                          onChange={(e) => setEditIsAvailable(e.target.value === 'available')}
                          className="w-full px-2.5 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl"
                        >
                          <option value="available">Available</option>
                          <option value="block">Unavailable / Leave</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] mb-1">
                          Start Time
                        </label>
                        <input
                          type="time"
                          value={editStartTime}
                          onChange={(e) => setEditStartTime(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] mb-1">
                          End Time
                        </label>
                        <input
                          type="time"
                          value={editEndTime}
                          onChange={(e) => setEditEndTime(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl font-mono tabular-nums"
                        />
                      </div>
                      {editIsAvailable ? (
                        <div>
                          <label className="block text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] mb-1">
                            Slot Length
                          </label>
                          <select
                            value={editSlotDuration}
                            onChange={(e) => setEditSlotDuration(Number(e.target.value))}
                            className="w-full px-2.5 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl"
                          >
                            <option value={15}>15 min</option>
                            <option value={30}>30 min</option>
                            <option value={45}>45 min</option>
                            <option value={60}>60 min</option>
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] mb-1">
                            Block Reason
                          </label>
                          <input
                            type="text"
                            value={editBlockReason}
                            onChange={(e) => setEditBlockReason(e.target.value)}
                            placeholder="Holiday / Leave"
                            className="w-full px-2.5 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl"
                          />
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => handleSaveEdit(slot)}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-50 cursor-pointer transition-colors"
                        >
                          {savingEdit ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSlotId(null)}
                          className="px-3 py-2 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl cursor-pointer"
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
