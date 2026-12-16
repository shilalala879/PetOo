import { useMemo, useState, type FormEvent } from 'react';
import { Bell, Calendar, CheckCircle2, Repeat, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../lib/firebase';
import {
  createCareScheduleFs,
  createCareTaskFs,
  updateCareScheduleFs,
  updateCareTaskFs,
} from '../../lib/firestore-service';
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

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55]/75 dark:placeholder-[#C5A58C]/70 border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

const NESTED_INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

const LABEL_CLASS = 'block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1.5';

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
  const { profile } = useAuth();
  const uid = profile?.user.firebaseUid ?? '';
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

    if (!uid) {
      setError('You must be signed in to save care routines.');
      return;
    }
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

        if (editingTask) {
          await updateCareTaskFs(uid, editingTask.id, payload);
        } else {
          await createCareTaskFs(uid, payload);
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

        if (editingSchedule) {
          await updateCareScheduleFs(uid, editingSchedule.id, payload);
        } else {
          await createCareScheduleFs(uid, payload);
        }
        onSaved(
          editingSchedule
            ? 'Recurring care schedule updated.'
            : 'Recurring care schedule activated.',
        );
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save.'));
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="care-form-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#21150F]/65 backdrop-blur-sm overflow-y-auto"
    >
      <div className="earthy-card rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-[#FFF9F2] dark:bg-[#302016] border-b border-[#E8D3BF] dark:border-[#57402F] px-6 py-4 flex items-center justify-between gap-4 z-10">
          <div>
            <h3 id="care-form-title" className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
              {editingTask
                ? 'Edit Care Task'
                : editingSchedule
                  ? 'Edit Recurring Care Schedule'
                  : entryKind === 'schedule'
                    ? 'Create Recurring Care Schedule'
                    : 'Create Care Task'}
            </h3>
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
              {selectedPet
                ? `${selectedPet.name} (${selectedPet.category} · ${selectedPet.species})`
                : 'Assign task to one of your pets'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] rounded-xl hover:bg-[#F0DCC8]/65 dark:hover:bg-[#402B1E] cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {!isEditing && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#F0DCC8]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl">
              <button
                type="button"
                onClick={() => setEntryKind('task')}
                className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  entryKind === 'task'
                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] shadow-xs'
                    : 'text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Single Task
              </button>
              <button
                type="button"
                onClick={() => setEntryKind('schedule')}
                className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  entryKind === 'schedule'
                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] shadow-xs'
                    : 'text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                Recurring Schedule
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="care-pet" className={LABEL_CLASS}>
                Assign to Pet *
              </label>
              <select
                id="care-pet"
                value={petId}
                onChange={(e) => setPetId(e.target.value)}
                className={INPUT_CLASS}
              >
                {pets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.category} ({p.species})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="care-category" className={LABEL_CLASS}>
                Care Category *
              </label>
              <select
                id="care-category"
                value={taskType}
                onChange={(e) => setTaskType(e.target.value)}
                className={INPUT_CLASS}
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
              <label htmlFor="care-custom-type" className={LABEL_CLASS}>
                Custom Task Label (optional)
              </label>
              <input
                id="care-custom-type"
                type="text"
                value={customTaskTypeLabel}
                onChange={(e) => setCustomTaskTypeLabel(e.target.value)}
                placeholder="e.g. Shell Polishing, Wing Mist, Therapy Session"
                className={INPUT_CLASS}
              />
            </div>
          )}

          <div>
            <label htmlFor="care-title" className={LABEL_CLASS}>
              Task Title *
            </label>
            <input
              id="care-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Morning meal, Aquarium 20% water change, Evening walk"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="care-desc" className={LABEL_CLASS}>
              Notes &amp; Instructions (optional)
            </label>
            <textarea
              id="care-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Portion amounts, veterinarian guidance, or care steps..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="care-priority" className={LABEL_CLASS}>
                Priority
              </label>
              <select
                id="care-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as CarePriority)}
                className={INPUT_CLASS}
              >
                {CARE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="care-time" className={LABEL_CLASS}>
                Time of Day
              </label>
              <input
                id="care-time"
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="care-tz" className={LABEL_CLASS}>
                Timezone
              </label>
              <select
                id="care-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className={INPUT_CLASS}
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
              <label htmlFor="care-date" className={LABEL_CLASS}>
                Scheduled Date *
              </label>
              <input
                id="care-date"
                type="date"
                required
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full sm:w-64 px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F5E6D5]/55 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
              />
            </div>
          ) : (
            <div className="p-4 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="sched-freq" className={LABEL_CLASS}>
                    Repeat Frequency *
                  </label>
                  <select
                    id="sched-freq"
                    value={repeatFrequency}
                    onChange={(e) => setRepeatFrequency(e.target.value as RepeatFrequency)}
                    className={NESTED_INPUT_CLASS}
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="custom_interval">Custom Interval (Days)</option>
                    <option value="weekdays">Specific Weekdays</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="sched-start" className={LABEL_CLASS}>
                    Start Date *
                  </label>
                  <input
                    id="sched-start"
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className={`${NESTED_INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label htmlFor="sched-end" className={LABEL_CLASS}>
                    End Date (optional)
                  </label>
                  <input
                    id="sched-end"
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className={`${NESTED_INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>
              </div>

              {repeatFrequency === 'custom_interval' && (
                <div>
                  <label htmlFor="sched-interval" className={LABEL_CLASS}>
                    Repeat every N days
                  </label>
                  <input
                    id="sched-interval"
                    type="number"
                    min={1}
                    max={365}
                    value={intervalDays}
                    onChange={(e) => setIntervalDays(e.target.value)}
                    className="w-36 px-3 py-2 text-sm font-mono tabular-nums bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                  />
                </div>
              )}

              {(repeatFrequency === 'weekdays' || repeatFrequency === 'weekly') && (
                <div>
                  <span className="block text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-2">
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
                          className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] border-[#A95025] dark:border-[#D77A42]'
                              : 'bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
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
                  <label htmlFor="sched-dom" className={LABEL_CLASS}>
                    Day of Month (1–31)
                  </label>
                  <input
                    id="sched-dom"
                    type="number"
                    min={1}
                    max={31}
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                    className="w-32 px-3 py-2 text-sm font-mono tabular-nums bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                  />
                </div>
              )}
            </div>
          )}

          {/* Reminder Configuration */}
          <div className="p-4 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                    In-App Reminder
                  </p>
                  <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                    Surface upcoming and overdue alerts inside your Smart Care Planner.
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#A95025] dark:accent-[#D77A42] rounded cursor-pointer"
                />
                Enable Reminder
              </label>
            </div>

            {reminderEnabled && (
              <div className="pt-2.5 border-t border-[#E8D3BF]/75 dark:border-[#57402F] space-y-3">
                {entryKind === 'task' && (
                  <div className="flex flex-wrap gap-4 text-xs text-[#60351F] dark:text-[#FFF1E3]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="reminder-mode"
                        checked={reminderMode === 'offset'}
                        onChange={() => setReminderMode('offset')}
                        className="accent-[#A95025] dark:accent-[#D77A42]"
                      />
                      Relative to task time
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="reminder-mode"
                        checked={reminderMode === 'custom'}
                        onChange={() => setReminderMode('custom')}
                        className="accent-[#A95025] dark:accent-[#D77A42]"
                      />
                      Custom date &amp; time
                    </label>
                  </div>
                )}

                {entryKind === 'schedule' || reminderMode === 'offset' ? (
                  <div>
                    <label htmlFor="rem-offset" className={LABEL_CLASS}>
                      Remind Me
                    </label>
                    <select
                      id="rem-offset"
                      value={reminderMinutesBefore}
                      onChange={(e) => setReminderMinutesBefore(Number(e.target.value))}
                      className="w-full sm:w-64 px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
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
                      <label htmlFor="rem-date" className={LABEL_CLASS}>
                        Reminder Date
                      </label>
                      <input
                        id="rem-date"
                        type="date"
                        value={reminderDate}
                        onChange={(e) => setReminderDate(e.target.value)}
                        className={`${NESTED_INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor="rem-time" className={LABEL_CLASS}>
                        Reminder Time
                      </label>
                      <input
                        id="rem-time"
                        type="time"
                        value={reminderTimeOfDay}
                        onChange={(e) => setReminderTimeOfDay(e.target.value)}
                        className={`${NESTED_INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 cursor-pointer transition-colors"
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
