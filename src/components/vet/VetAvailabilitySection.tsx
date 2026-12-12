import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Calendar, Clock, Plus, Trash2 } from 'lucide-react';
import {
  createVetAvailability,
  deleteVetAvailability,
  fetchVetAvailability,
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

  const [mode, setMode] = useState<'weekly' | 'date'>('weekly');
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [specificDate, setSpecificDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [slotDurationMinutes, setSlotDurationMinutes] = useState(30);
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [saving, setSaving] = useState(false);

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

  const handleAddSlot = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await createVetAvailability({
        dayOfWeek: mode === 'weekly' ? dayOfWeek : null,
        specificDate: mode === 'date' ? specificDate : null,
        startTime,
        endTime,
        slotDurationMinutes,
        timezone,
      });
      setSlots((prev) => [...prev, res.slot]);
      if (mode === 'date') setSpecificDate('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not add availability window.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (slotId: string) => {
    setError(null);
    try {
      await deleteVetAvailability(slotId);
      setSlots((prev) => prev.filter((s) => s.id !== slotId));
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not remove availability window.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <h2 className="font-display text-xl font-semibold text-slate-900">
          Clinic Consultation Availability
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Define weekly recurring consultation hours or specific date windows. Pet owners can request open slots directly from your verified profile.
        </p>

        <form onSubmit={handleAddSlot} className="mt-6 p-5 bg-[#FAFBF9] border border-slate-200 rounded-xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('weekly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                mode === 'weekly'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              Weekly Recurring Day
            </button>
            <button
              type="button"
              onClick={() => setMode('date')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                mode === 'date'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              Specific Calendar Date
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {mode === 'weekly' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Day of Week</label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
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
                <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={specificDate}
                  onChange={(e) => setSpecificDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Time</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">End Time</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Slot Length</label>
              <select
                value={slotDurationMinutes}
                onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Timezone</label>
              <input
                type="text"
                required
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Adding...' : 'Add Availability Window'}
          </button>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <h3 className="font-display text-base font-semibold text-slate-900">
          Active Schedule Windows
        </h3>
        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading availability...</p>
        ) : slots.length === 0 ? (
          <div className="mt-4 p-6 bg-[#FAFBF9] border border-slate-200 rounded-xl text-center">
            <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-800">No consultation windows configured</p>
            <p className="mt-1 text-xs text-slate-500">
              Add weekly recurring clinic hours above so pet owners see your real-time bookable slots.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {slots.map((slot) => {
              const dayName =
                slot.dayOfWeek !== null
                  ? DAYS.find((d) => d.value === slot.dayOfWeek)?.label ?? 'Day'
                  : slot.specificDate;
              return (
                <div
                  key={slot.id}
                  className="p-4 flex items-center justify-between gap-4 bg-white"
                >
                  <div className="flex items-center gap-3">
                    <Clock className="w-4 h-4 text-teal-700 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{dayName}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {slot.startTime.slice(0, 5)} – {slot.endTime.slice(0, 5)} · {slot.slotDurationMinutes} min slots · {slot.timezone}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(slot.id)}
                    className="p-1.5 text-slate-400 hover:text-red-700 rounded-lg cursor-pointer"
                    aria-label="Delete availability slot"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
