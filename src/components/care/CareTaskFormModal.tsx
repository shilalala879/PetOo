import { useMemo, useState, type FormEvent } from 'react';
import { Bell, Calendar, CheckCircle2, Repeat, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import {
  CARE_PRIORITIES,
  type CarePriority,
  type CareScheduleItem,
  type CareTaskItem,
  type CareTemplateItem,
  type PetRecord,
  type RepeatFrequency,
} from '../../types/petoo';
import {
  COMMON_TIMEZONES,
  getBrowserTimezone,
  getCategoriesForSpecies,
  toTimeInputValue,
} from './careUtils';

interface CareTaskFormModalProps {
  pets: PetRecord[];
  defaultPetId?: string;
  defaultDate: string;
  initialMode: 'task' | 'schedule';
  editingTask?: CareTaskItem | null;
  editingSchedule?: CareScheduleItem | null;
  prefillTemplate?: CareTemplateItem | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const WEEKDAY_BUTTONS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

const REMINDER_OFFSETS = [
  { value: 0, label: 'At task time' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
];

export function CareTaskFormModal({
  pets,
  defaultPetId,
  defaultDate,
  initialMode,
  editingTask,
  editingSchedule,
  prefillTemplate,
  onClose,
  onSaved,
}: CareTaskFormModalProps) {
  const isEditing = Boolean(editingTask || editingSchedule);
  const [entryKind, setEntryKind] = useState<'task' | 'schedule'>(
    editingSchedule ? 'schedule' : editingTask ? 'task' : initialMode,
  );

  const initialPetId =
    editingTask?.petId ??
    editingSchedule?.petId ??
    (defaultPetId && defaultPetId !== 'all' ? defaultPetId : pets[0]?.id ?? '');

  const [petId, setPetId] = useState(initialPetId);
  const [title, setTitle] = useState(
    editingTask?.title ?? editingSchedule?.title ?? prefillTemplate?.title ?? '',
  );
  const [description, setDescription] = useState(
    editingTask?.description ??
      editingSchedule?.description ??
      prefillTemplate?.description ??
      '',
  );

  const selectedPet = useMemo(
    () => pets.find((p) => p.id === petId) ?? pets[0],
    [pets, petId],
  );
  const speciesCategories = useMemo(
    () => getCategoriesForSpecies(selectedPet?.category),
    [selectedPet?.category],
  );

  const [taskType, setTaskType] = useState(
    editingTask?.taskType ??
      editingSchedule?.taskType ??
      prefillTemplate?.taskType ??
      speciesCategories.recommended[0] ??
      'General Care',
  );
  const [customTaskTypeLabel, setCustomTaskTypeLabel] = useState('');

  const [priority, setPriority] = useState<CarePriority>(
    editingTask?.priority ??
      editingSchedule?.priority ??
      prefillTemplate?.defaultPriority ??
      'Medium',
  );
  const [scheduledDate, setScheduledDate] = useState(
    editingTask?.scheduledDate ?? defaultDate,
  );
  const [scheduledTime, setScheduledTime] = useState(
    toTimeInputValue(editingTask?.scheduledTime ?? editingSchedule?.scheduledTime) || '09:00',
  );

  const browserTz = useMemo(() => getBrowserTimezone(), []);
  const timezoneOptions = useMemo(() => {
    const set = new Set([browserTz, ...COMMON_TIMEZONES]);
    return Array.from(set);
  }, [browserTz]);
  const [timezone, setTimezone] = useState(
    editingTask?.timezone ?? editingSchedule?.timezone ?? browserTz,
  );

  // Recurring fields
  const [repeatFrequency, setRepeatFrequency] = useState<RepeatFrequency>(
    editingSchedule?.repeatFrequency ?? prefillTemplate?.suggestedFrequency ?? 'daily',
  );
  const [intervalDays, setIntervalDays] = useState(
    String(editingSchedule?.repeatRule?.intervalDays ?? 2),
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    editingSchedule?.repeatRule?.weekdays ?? [1, 3, 5],
  );
  const [dayOfMonth, setDayOfMonth] = useState(
    String(editingSchedule?.repeatRule?.dayOfMonth ?? Number(defaultDate.split('-')[2] || 1)),
  );
  const [startDate, setStartDate] = useState(editingSchedule?.startDate ?? defaultDate);
  const [endDate, setEndDate] = useState(editingSchedule?.endDate ?? '');

  // Reminder configuration
  const [reminderEnabled, setReminderEnabled] = useState(
    editingTask?.reminder?.notificationEnabled ??
      editingSchedule?.reminderEnabled ??
      false,
  );
  const [reminderMode, setReminderMode] = useState<'offset' | 'custom'>(
    editingTask?.reminder ? 'custom' : 'offset',
  );
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState(
    editingSchedule?.reminderMinutesBefore ?? 30,
  );
  const [reminderDate, setReminderDate] = useState(() => {
    if (editingTask?.reminder) {
      return new Date(editingTask.reminder.reminderTime).toISOString().slice(0, 10);
    }
    return defaultDate;
  });
  const [reminderTimeOfDay, setReminderTimeOfDay] = useState(() => {
    if (editingTask?.reminder) {
      const dt = new Date(editingTask.reminder.reminderTime);
      return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    }
    return '08:30';
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!petId) {
      setError('Please select a pet.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a care task title.');
      return;
    }

    const resolvedTaskType =
      taskType === 'Custom Task' && customTaskTypeLabel.trim()
        ? customTaskTypeLabel.trim()
        : taskType;

    setSubmitting(true);
    try {
      if (entryKind === 'task') {
        const payload = {
          petId,
          title: title.trim(),
          description: description.trim() || null,
          taskType: resolvedTaskType,
          scheduledDate,
          scheduledTime: scheduledTime || null,
          timezone,
          priority,
          reminderEnabled,
          ...(reminderEnabled && reminderMode === 'custom'
            ? {
                reminderDate,
                reminderTimeOfDay,
              }
            : {
                reminderMinutesBefore,
              }),
          reminderChannel: 'in_app' as const,
        };

        const url = editingTask ? `/api/care/tasks/${editingTask.id}` : '/api/care/tasks';
        const method = editingTask ? 'PATCH' : 'POST';
        const res = await authFetch(url, {
          method,
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error || 'Unable to save care task.');
        }
        onSaved(editingTask ? 'Care task updated.' : 'Care task scheduled.');
      } else {
        if ((repeatFrequency === 'weekdays' || repeatFrequency === 'weekly') && weekdays.length === 0) {
          throw new Error('Select at least one weekday for your recurring schedule.');
        }
        if (endDate && endDate < startDate) {
          throw new Error('End date must be on or after the start date.');
        }

        const repeatRule =
          repeatFrequency === 'custom_interval'
            ? { intervalDays: Math.max(1, Number(intervalDays) || 1) }
            : repeatFrequency === 'weekdays' || repeatFrequency === 'weekly'
              ? { weekdays }
              : repeatFrequency === 'monthly'
                ? { dayOfMonth: Math.min(31, Math.max(1, Number(dayOfMonth) || 1)) }
                : {};

        const payload = {
          petId,
          title: title.trim(),
          description: description.trim() || null,
          taskType: resolvedTaskType,
          scheduledTime: scheduledTime || null,
          priority,
          repeatFrequency,
          repeatRule,
          startDate,
          endDate: endDate || null,
          timezone,
          reminderEnabled,
          reminderMinutesBefore,
        };

        const url = editingSchedule
          ? `/api/care/schedules/${editingSchedule.id}`
          : '/api/care/schedules';
        const method = editingSchedule ? 'PATCH' : 'POST';
        const res = await authFetch(url, {
          method,
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error || 'Unable to save recurring care schedule.');
        }
        onSaved(
          editingSchedule
            ? 'Recurring care schedule updated.'
            : 'Recurring care schedule activated.',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save.');
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="care-form-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4 z-10">
          <div>
            <h3 id="care-form-title" className="font-display text-lg font-bold text-slate-900">
              {editingTask
                ? 'Edit Care Task'
                : editingSchedule
                  ? 'Edit Recurring Care Schedule'
                  : entryKind === 'schedule'
                    ? 'Create Recurring Care Schedule'
                    : 'Create Care Task'}
            </h3>
            <p className="text-xs text-slate-500">
              {selectedPet
                ? `${selectedPet.name} (${selectedPet.category} · ${selectedPet.species})`
                : 'Assign task to one of your pets'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {!isEditing && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setEntryKind('task')}
                className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  entryKind === 'task'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Single Task
              </button>
              <button
                type="button"
                onClick={() => setEntryKind('schedule')}
                className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  entryKind === 'schedule'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                Recurring Schedule
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="care-pet" className="block text-xs font-medium text-slate-700 mb-1.5">
                Assign to Pet *
              </label>
              <select
                id="care-pet"
                value={petId}
                onChange={(e) => setPetId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {pets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.category} ({p.species})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="care-category" className="block text-xs font-medium text-slate-700 mb-1.5">
                Care Category *
              </label>
              <select
                id="care-category"
                value={taskType}
                onChange={(e) => setTaskType(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <optgroup label={`Recommended for ${selectedPet?.category ?? 'Pet'}`}>
                  {speciesCategories.recommended.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </optgroup>
                {speciesCategories.other.length > 0 && (
                  <optgroup label="Other Categories">
                    {speciesCategories.other.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          </div>

          {taskType === 'Custom Task' && (
            <div>
              <label htmlFor="care-custom-type" className="block text-xs font-medium text-slate-700 mb-1.5">
                Custom Task Label (optional)
              </label>
              <input
                id="care-custom-type"
                type="text"
                value={customTaskTypeLabel}
                onChange={(e) => setCustomTaskTypeLabel(e.target.value)}
                placeholder="e.g. Shell Polishing, Wing Mist, Therapy Session"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          )}

          <div>
            <label htmlFor="care-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Task Title *
            </label>
            <input
              id="care-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Morning meal, Aquarium 20% water change, Evening walk"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div>
            <label htmlFor="care-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
              Notes &amp; Instructions (optional)
            </label>
            <textarea
              id="care-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Portion amounts, veterinarian guidance, or care steps..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="care-priority" className="block text-xs font-medium text-slate-700 mb-1.5">
                Priority
              </label>
              <select
                id="care-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as CarePriority)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {CARE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="care-time" className="block text-xs font-medium text-slate-700 mb-1.5">
                Time of Day
              </label>
              <input
                id="care-time"
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="care-tz" className="block text-xs font-medium text-slate-700 mb-1.5">
                Timezone
              </label>
              <select
                id="care-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {entryKind === 'task' ? (
            <div>
              <label htmlFor="care-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                Scheduled Date *
              </label>
              <input
                id="care-date"
                type="date"
                required
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full sm:w-64 px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          ) : (
            <div className="p-4 bg-[#FAFBF9] border border-slate-200 rounded-xl space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="sched-freq" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Repeat Frequency *
                  </label>
                  <select
                    id="sched-freq"
                    value={repeatFrequency}
                    onChange={(e) => setRepeatFrequency(e.target.value as RepeatFrequency)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="custom_interval">Custom Interval (Days)</option>
                    <option value="weekdays">Specific Weekdays</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="sched-start" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Start Date *
                  </label>
                  <input
                    id="sched-start"
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label htmlFor="sched-end" className="block text-xs font-medium text-slate-700 mb-1.5">
                    End Date (optional)
                  </label>
                  <input
                    id="sched-end"
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              {repeatFrequency === 'custom_interval' && (
                <div>
                  <label htmlFor="sched-interval" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Repeat every N days
                  </label>
                  <input
                    id="sched-interval"
                    type="number"
                    min={1}
                    max={365}
                    value={intervalDays}
                    onChange={(e) => setIntervalDays(e.target.value)}
                    className="w-36 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              )}

              {(repeatFrequency === 'weekdays' || repeatFrequency === 'weekly') && (
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-2">
                    Select Weekdays
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAY_BUTTONS.map((day) => {
                      const active = weekdays.includes(day.value);
                      return (
                        <button
                          key={day.value}
                          type="button"
                          onClick={() => toggleWeekday(day.value)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-teal-600'
                          }`}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {repeatFrequency === 'monthly' && (
                <div>
                  <label htmlFor="sched-dom" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Day of Month (1–31)
                  </label>
                  <input
                    id="sched-dom"
                    type="number"
                    min={1}
                    max={31}
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                    className="w-32 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              )}
            </div>
          )}

          {/* Reminder Configuration */}
          <div className="p-4 bg-[#FAFBF9] border border-slate-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-teal-700" />
                <div>
                  <p className="text-xs font-semibold text-slate-900">In-App Reminder</p>
                  <p className="text-[11px] text-slate-500">
                    Surface upcoming and overdue alerts inside your Smart Care Planner.
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                />
                Enable Reminder
              </label>
            </div>

            {reminderEnabled && (
              <div className="pt-2 border-t border-slate-200/80 space-y-3">
                {entryKind === 'task' && (
                  <div className="flex flex-wrap gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="reminder-mode"
                        checked={reminderMode === 'offset'}
                        onChange={() => setReminderMode('offset')}
                        className="accent-teal-700"
                      />
                      Relative to task time
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="reminder-mode"
                        checked={reminderMode === 'custom'}
                        onChange={() => setReminderMode('custom')}
                        className="accent-teal-700"
                      />
                      Custom date &amp; time
                    </label>
                  </div>
                )}

                {entryKind === 'schedule' || reminderMode === 'offset' ? (
                  <div>
                    <label htmlFor="rem-offset" className="block text-xs font-medium text-slate-700 mb-1">
                      Remind Me
                    </label>
                    <select
                      id="rem-offset"
                      value={reminderMinutesBefore}
                      onChange={(e) => setReminderMinutesBefore(Number(e.target.value))}
                      className="w-full sm:w-64 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                    >
                      {REMINDER_OFFSETS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="rem-date" className="block text-xs font-medium text-slate-700 mb-1">
                        Reminder Date
                      </label>
                      <input
                        id="rem-date"
                        type="date"
                        value={reminderDate}
                        onChange={(e) => setReminderDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label htmlFor="rem-time" className="block text-xs font-medium text-slate-700 mb-1">
                        Reminder Time
                      </label>
                      <input
                        id="rem-time"
                        type="time"
                        value={reminderTimeOfDay}
                        onChange={(e) => setReminderTimeOfDay(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : entryKind === 'schedule'
                    ? 'Activate Schedule'
                    : 'Create Care Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
