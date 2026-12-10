import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  History,
  Layers,
  Pause,
  PawPrint,
  Pencil,
  Play,
  Plus,
  Repeat,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { PetAvatar } from '../SpeciesIllustration';
import {
  ANIMAL_CATEGORIES,
  CARE_PRIORITIES,
  CARE_TASK_CATEGORIES,
  type CareCompletionItem,
  type CarePlannerDashboardResponse,
  type CarePriority,
  type CareReminderOverviewItem,
  type CareScheduleItem,
  type CareTaskItem,
  type CareTemplateItem,
  type PetRecord,
} from '../../types/petoo';
import { CareCalendarView } from './CareCalendarView';
import { CareTaskFormModal } from './CareTaskFormModal';
import {
  addDaysClient,
  formatReadableDate,
  formatRepeatSummary,
  formatTimeDisplay,
  getBrowserTimezone,
} from './careUtils';

interface CarePlannerSectionProps {
  pets: PetRecord[];
  onAddPetFirst: () => void;
}

type PlannerTab =
  | 'overview'
  | 'calendar'
  | 'schedules'
  | 'templates'
  | 'reminders'
  | 'history';

type QueueFilter = 'all' | 'today' | 'overdue' | 'upcoming' | 'pending' | 'completed';

export function CarePlannerSection({ pets, onAddPetFirst }: CarePlannerSectionProps) {
  const timezone = useMemo(() => getBrowserTimezone(), []);
  const [selectedPetId, setSelectedPetId] = useState<string>('all');
  const [activeSubTab, setActiveSubTab] = useState<PlannerTab>('overview');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');

  const [windowRange, setWindowRange] = useState<{ start?: string; end?: string }>({});
  const [plannerData, setPlannerData] = useState<CarePlannerDashboardResponse | null>(null);
  const [templates, setTemplates] = useState<CareTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Task / Schedule Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'task' | 'schedule'>('task');
  const [formDefaultDate, setFormDefaultDate] = useState('');
  const [editingTask, setEditingTask] = useState<CareTaskItem | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<CareScheduleItem | null>(null);
  const [prefillTemplate, setPrefillTemplate] = useState<CareTemplateItem | null>(null);

  // Complete Task Modal (supports optional notes)
  const [completingTask, setCompletingTask] = useState<CareTaskItem | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [savingCompletion, setSavingCompletion] = useState(false);

  // Edit Completion Notes Inline
  const [editingCompletion, setEditingCompletion] = useState<CareCompletionItem | null>(null);
  const [editCompletionText, setEditCompletionText] = useState('');

  // Edit Reminder Inline
  const [editingReminder, setEditingReminder] = useState<CareReminderOverviewItem | null>(null);
  const [editReminderDate, setEditReminderDate] = useState('');
  const [editReminderTime, setEditReminderTime] = useState('');

  // Custom Template Creation
  const [showTemplateCreator, setShowTemplateCreator] = useState(false);
  const [tplCategory, setTplCategory] = useState<string>('Dogs');
  const [tplSpeciesName, setTplSpeciesName] = useState('Dog');
  const [tplTaskType, setTplTaskType] = useState<string>('General Care');
  const [tplTitle, setTplTitle] = useState('');
  const [tplDescription, setTplDescription] = useState('');
  const [tplPriority, setTplPriority] = useState<CarePriority>('Medium');
  const [tplFrequency, setTplFrequency] = useState<'daily' | 'weekly' | 'monthly' | ''>('daily');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateFilterCategory, setTemplateFilterCategory] = useState<string>('auto');

  // Delete confirmation modal (tasks or schedules)
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'task' | 'schedule' | 'template';
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadPlanner = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('timezone', timezone);
      if (selectedPetId !== 'all') params.set('petId', selectedPetId);
      if (windowRange.start) params.set('windowStart', windowRange.start);
      if (windowRange.end) params.set('windowEnd', windowRange.end);

      const [plannerRes, tplRes] = await Promise.all([
        authFetch(`/api/care/planner?${params.toString()}`),
        authFetch('/api/care/templates'),
      ]);

      const pBody = await plannerRes.json().catch(() => ({}));
      if (!plannerRes.ok) {
        throw new Error(pBody.error || 'Could not load Smart Care Planner.');
      }
      setPlannerData(pBody as CarePlannerDashboardResponse);

      if (tplRes.ok) {
        const tBody = await tplRes.json().catch(() => ({}));
        setTemplates((tBody.templates ?? []) as CareTemplateItem[]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load care planner.');
    } finally {
      setLoading(false);
    }
  }, [timezone, selectedPetId, windowRange.start, windowRange.end]);

  useEffect(() => {
    if (pets.length > 0) {
      loadPlanner();
    } else {
      setLoading(false);
    }
  }, [pets.length, loadPlanner]);

  const selectedPet = useMemo(
    () => pets.find((p) => p.id === selectedPetId) ?? null,
    [pets, selectedPetId],
  );

  const todayDate = plannerData?.todayDate ?? new Date().toISOString().slice(0, 10);

  const openCreateTask = (dateStr?: string) => {
    setEditingTask(null);
    setEditingSchedule(null);
    setPrefillTemplate(null);
    setFormMode('task');
    setFormDefaultDate(dateStr || todayDate);
    setFormOpen(true);
  };

  const openCreateSchedule = () => {
    setEditingTask(null);
    setEditingSchedule(null);
    setPrefillTemplate(null);
    setFormMode('schedule');
    setFormDefaultDate(todayDate);
    setFormOpen(true);
  };

  const openEditTask = (task: CareTaskItem) => {
    setEditingSchedule(null);
    setPrefillTemplate(null);
    setEditingTask(task);
    setFormMode('task');
    setFormDefaultDate(task.scheduledDate);
    setFormOpen(true);
  };

  const openEditSchedule = (schedule: CareScheduleItem) => {
    setEditingTask(null);
    setPrefillTemplate(null);
    setEditingSchedule(schedule);
    setFormMode('schedule');
    setFormDefaultDate(schedule.startDate);
    setFormOpen(true);
  };

  const handleUseTemplate = (tpl: CareTemplateItem) => {
    setEditingTask(null);
    setEditingSchedule(null);
    setPrefillTemplate(tpl);
    setFormMode(tpl.suggestedFrequency ? 'schedule' : 'task');
    setFormDefaultDate(todayDate);
    setFormOpen(true);
  };

  const handleConfirmCompletion = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!completingTask) return;
    setSavingCompletion(true);
    setError(null);
    try {
      const res = await authFetch(`/api/care/tasks/${completingTask.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ notes: completionNotes.trim() || null }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Could not complete task.');
      }
      setCompletingTask(null);
      setCompletionNotes('');
      setFeedback('Care task marked completed.');
      await loadPlanner();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete task.');
    } finally {
      setSavingCompletion(false);
    }
  };

  const handleReopenTask = async (task: CareTaskItem) => {
    setError(null);
    try {
      const res = await authFetch(`/api/care/tasks/${task.id}/reopen`, {
        method: 'POST',
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Could not reopen task.');
      }
      setFeedback(`Moved "${task.title}" back to pending.`);
      await loadPlanner();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reopen task.');
    }
  };

  const handleToggleScheduleActive = async (schedule: CareScheduleItem) => {
    setError(null);
    try {
      const res = await authFetch(`/api/care/schedules/${schedule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !schedule.isActive }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Could not update schedule.');
      }
      setFeedback(
        schedule.isActive
          ? `Paused recurring schedule "${schedule.title}".`
          : `Resumed recurring schedule "${schedule.title}".`,
      );
      await loadPlanner();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update schedule.');
    }
  };

  const handleSaveCompletionNoteEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCompletion) return;
    setError(null);
    try {
      const res = await authFetch(`/api/care/completions/${editingCompletion.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes: editCompletionText.trim() || null }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Could not update completion notes.');
      }
      setEditingCompletion(null);
      setEditCompletionText('');
      setFeedback('Completion note updated.');
      await loadPlanner();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save note.');
    }
  };

  const handleReminderAction = async (
    reminder: CareReminderOverviewItem,
    payload: {
      notificationEnabled?: boolean;
      reminderStatus?: 'pending' | 'dismissed' | 'disabled';
      reminderDate?: string;
      reminderTimeOfDay?: string;
    },
    successMsg: string,
  ) => {
    setError(null);
    try {
      const res = await authFetch(`/api/care/reminders/${reminder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...payload, timezone }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Could not update reminder.');
      }
      setFeedback(successMsg);
      await loadPlanner();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update reminder.');
    }
  };

  const handleSaveReminderEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingReminder) return;
    await handleReminderAction(
      editingReminder,
      {
        notificationEnabled: true,
        reminderStatus: 'pending',
        reminderDate: editReminderDate,
        reminderTimeOfDay: editReminderTime,
      },
      'Reminder time updated.',
    );
    setEditingReminder(null);
  };

  const handleCreateTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim()) return;
    setSavingTemplate(true);
    setError(null);
    try {
      const res = await authFetch('/api/care/templates', {
        method: 'POST',
        body: JSON.stringify({
          speciesCategory: tplCategory,
          speciesName: tplSpeciesName.trim() || tplCategory,
          taskType: tplTaskType,
          title: tplTitle.trim(),
          description: tplDescription.trim() || null,
          defaultPriority: tplPriority,
          suggestedFrequency: tplFrequency || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Could not save custom template.');
      }
      setTplTitle('');
      setTplDescription('');
      setShowTemplateCreator(false);
      setFeedback('Custom care template saved.');
      await loadPlanner();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const endpoint =
        deleteTarget.kind === 'task'
          ? `/api/care/tasks/${deleteTarget.id}`
          : deleteTarget.kind === 'schedule'
            ? `/api/care/schedules/${deleteTarget.id}`
            : `/api/care/templates/${deleteTarget.id}`;

      const res = await authFetch(endpoint, { method: 'DELETE' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Could not delete item.');
      }
      setDeleteTarget(null);
      setFeedback(`Deleted "${deleteTarget.label}".`);
      await loadPlanner();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    } finally {
      setDeleting(false);
    }
  };

  // Derived lists for queues & overviews
  const tasks = plannerData?.tasks ?? [];
  const schedules = plannerData?.schedules ?? [];
  const reminders = plannerData?.reminders ?? [];
  const completions = plannerData?.completions ?? [];
  const summary = plannerData?.summary;

  const todayTasks = useMemo(
    () => tasks.filter((t) => t.scheduledDate === todayDate),
    [tasks, todayDate],
  );
  const overdueTasks = useMemo(() => tasks.filter((t) => t.isOverdue), [tasks]);
  const upcomingTasks = useMemo(
    () => tasks.filter((t) => t.status === 'pending' && t.scheduledDate > todayDate),
    [tasks, todayDate],
  );
  const pendingTasks = useMemo(
    () => tasks.filter((t) => t.status === 'pending'),
    [tasks],
  );
  const completedTasks = useMemo(
    () => tasks.filter((t) => t.status === 'completed'),
    [tasks],
  );

  // Weekly & Monthly overview metrics
  const weekEnd = addDaysClient(todayDate, 6);
  const monthPrefix = todayDate.slice(0, 7);
  const weeklyStats = useMemo(() => {
    const inWeek = tasks.filter(
      (t) => t.scheduledDate >= todayDate && t.scheduledDate <= weekEnd,
    );
    const done = inWeek.filter((t) => t.status === 'completed').length;
    return { total: inWeek.length, done };
  }, [tasks, todayDate, weekEnd]);

  const monthlyStats = useMemo(() => {
    const inMonth = tasks.filter((t) => t.scheduledDate.startsWith(monthPrefix));
    const done = inMonth.filter((t) => t.status === 'completed').length;
    return { total: inMonth.length, done };
  }, [tasks, monthPrefix]);

  const dueReminders = useMemo(
    () =>
      reminders.filter(
        (r) =>
          r.notificationEnabled &&
          r.reminderStatus === 'pending' &&
          r.taskStatus === 'pending' &&
          new Date(r.reminderTime).getTime() <= Date.now(),
      ),
    [reminders],
  );

  const upcomingReminders = useMemo(
    () =>
      reminders.filter(
        (r) =>
          r.notificationEnabled &&
          r.reminderStatus === 'pending' &&
          r.taskStatus === 'pending' &&
          new Date(r.reminderTime).getTime() > Date.now(),
      ),
    [reminders],
  );

  const visibleTemplates = useMemo(() => {
    const targetCategory =
      templateFilterCategory === 'auto'
        ? selectedPet?.category ?? 'All'
        : templateFilterCategory;
    if (targetCategory === 'All') return templates;
    return templates.filter((t) => t.speciesCategory === targetCategory);
  }, [templates, templateFilterCategory, selectedPet?.category]);

  if (pets.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center mx-auto">
          <PawPrint className="w-6 h-6" />
        </div>
        <h2 className="mt-4 font-display text-xl font-bold text-slate-900">
          Add a pet to unlock Smart Care Planner
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Every care task, recurring routine, and reminder connects directly to one of your pet
          profiles. Add your first pet to start planning daily routines.
        </p>
        <button
          type="button"
          onClick={onAddPetFirst}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Your First Pet
        </button>
      </div>
    );
  }

  const renderTaskRow = (task: CareTaskItem) => (
    <div
      key={task.id}
      className="py-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFBF9] transition-colors"
    >
      <div className="flex items-start gap-3 min-w-0">
        <button
          type="button"
          onClick={() =>
            task.status === 'completed'
              ? handleReopenTask(task)
              : setCompletingTask(task)
          }
          aria-label={
            task.status === 'completed'
              ? `Mark ${task.title} as pending`
              : `Mark ${task.title} as completed`
          }
          className={`mt-0.5 shrink-0 w-5 h-5 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
            task.status === 'completed'
              ? 'bg-emerald-600 border-emerald-600 text-white'
              : task.isOverdue
                ? 'border-red-500 hover:bg-red-50'
                : 'border-slate-300 hover:border-teal-700'
          }`}
        >
          {task.status === 'completed' && <Check className="w-3.5 h-3.5" />}
        </button>

        <div className="min-w-0">
          <p
            className={`text-sm font-semibold ${
              task.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900'
            }`}
          >
            {task.title}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-medium text-teal-800">{task.petName}</span>
            <span aria-hidden="true">·</span>
            <span>{task.taskType}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              {task.scheduledDate === todayDate ? 'Today' : task.scheduledDate}{' '}
              {task.scheduledTime ? `at ${formatTimeDisplay(task.scheduledTime)}` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                task.isOverdue
                  ? 'text-red-700 font-semibold'
                  : task.priority === 'Urgent'
                    ? 'text-red-700 font-medium'
                    : task.priority === 'High'
                      ? 'text-amber-700 font-medium'
                      : ''
              }
            >
              {task.isOverdue ? 'Overdue' : `${task.priority} priority`}
            </span>
            {task.scheduleId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <Repeat className="w-3 h-3" /> Recurring
                </span>
              </>
            )}
            {task.reminder?.notificationEnabled && task.reminder.reminderStatus === 'pending' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-teal-700">
                  <Bell className="w-3 h-3" /> Reminder set
                </span>
              </>
            )}
          </p>
          {task.description && (
            <p className="mt-1 text-xs text-slate-600">{task.description}</p>
          )}
          {task.latestCompletion?.notes && task.status === 'completed' && (
            <p className="mt-1 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200/80 rounded-lg px-2.5 py-1 inline-block">
              Completion note: {task.latestCompletion.notes}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
        {task.status === 'pending' ? (
          <button
            type="button"
            onClick={() => setCompletingTask(task)}
            className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
          >
            Complete
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleReopenTask(task)}
            className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Reopen
          </button>
        )}
        <button
          type="button"
          onClick={() => openEditTask(task)}
          className="p-1.5 text-slate-500 hover:text-teal-800 rounded-md hover:bg-slate-100 cursor-pointer"
          aria-label={`Edit ${task.title}`}
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            setDeleteTarget({ kind: 'task', id: task.id, label: task.title })
          }
          className="p-1.5 text-slate-500 hover:text-red-700 rounded-md hover:bg-red-50 cursor-pointer"
          aria-label={`Delete ${task.title}`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header & Primary CTAs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-800">
            Smart Care Planner · {timezone}
          </p>
          <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Daily Routines &amp; Care Schedules
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Coordinate feeding, habitat cleaning, exercise, medications, and reminders across every
            companion animal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openCreateSchedule()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-teal-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Repeat className="w-4 h-4" />
            New Recurring Schedule
          </button>
          <button
            type="button"
            onClick={() => openCreateTask()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Care Task
          </button>
        </div>
      </div>

      {/* Pet Switcher Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setSelectedPetId('all')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedPetId === 'all'
              ? 'bg-teal-700 text-white border-teal-700'
              : 'bg-[#FAFBF9] text-slate-700 border-slate-200 hover:border-teal-600'
          }`}
        >
          All Pets ({pets.length})
        </button>

        {pets.map((pet) => {
          const active = selectedPetId === pet.id;
          return (
            <button
              key={pet.id}
              type="button"
              onClick={() => setSelectedPetId(pet.id)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-[#FAFBF9] text-slate-700 border-slate-200 hover:border-teal-600'
              }`}
            >
              <PetAvatar
                photoUrl={pet.primaryPhotoUrl}
                name={pet.name}
                category={pet.category}
                className="w-5 h-5 rounded-md border border-slate-200/70 shrink-0"
              />
              <span>{pet.name}</span>
              <span className="opacity-75 font-normal">· {pet.species}</span>
            </button>
          );
        })}
      </div>

      {/* Due In-App Reminder Alert Strip */}
      {dueReminders.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-950">
              <Bell className="w-4 h-4 text-amber-700 shrink-0" />
              <h3 className="text-sm font-semibold">
                {dueReminders.length} In-App {dueReminders.length === 1 ? 'Reminder' : 'Reminders'} Due
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveSubTab('reminders')}
              className="text-xs font-semibold text-amber-900 hover:underline cursor-pointer"
            >
              Manage All Reminders &rarr;
            </button>
          </div>
          <div className="divide-y divide-amber-200/70">
            {dueReminders.slice(0, 3).map((rem) => (
              <div
                key={rem.id}
                className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-amber-950">{rem.taskTitle}</span>{' '}
                  <span className="text-amber-800">
                    ({rem.petName} · {new Date(rem.reminderTime).toLocaleString()})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const task = tasks.find((t) => t.id === rem.taskId);
                      if (task) setCompletingTask(task);
                    }}
                    className="px-2.5 py-1 font-semibold text-emerald-900 bg-white border border-emerald-200 rounded-md hover:bg-emerald-50 cursor-pointer"
                  >
                    Complete Task
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleReminderAction(
                        rem,
                        { reminderStatus: 'dismissed' },
                        'Reminder dismissed.',
                      )
                    }
                    className="px-2.5 py-1 font-medium text-amber-900 bg-white/80 border border-amber-300 rounded-md hover:bg-white cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between gap-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Today’s Tasks</span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : `${summary?.todayCompletedCount ?? 0}/${summary?.todayCount ?? 0}`}
          </p>
          <span className="text-[11px] text-slate-400">completed today</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Overdue</span>
          <p
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              (summary?.overdueCount ?? 0) > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {loading ? '—' : summary?.overdueCount ?? 0}
          </p>
          <span className="text-[11px] text-slate-400">require attention</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Upcoming</span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : summary?.upcomingCount ?? 0}
          </p>
          <span className="text-[11px] text-slate-400">scheduled ahead</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Weekly Progress</span>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-800 tabular-nums">
            {loading ? '—' : `${weeklyStats.done}/${weeklyStats.total}`}
          </p>
          <span className="text-[11px] text-slate-400">7-day window</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Monthly Progress</span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : `${monthlyStats.done}/${monthlyStats.total}`}
          </p>
          <span className="text-[11px] text-slate-400">this month</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Active Routines</span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : summary?.activeSchedulesCount ?? 0}
          </p>
          <span className="text-[11px] text-slate-400">recurring schedules</span>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200">
        {(
          [
            { id: 'overview', label: 'Today & Queues', icon: CheckCircle2 },
            { id: 'calendar', label: 'Care Calendar', icon: Calendar },
            { id: 'schedules', label: 'Recurring Schedules', icon: Repeat },
            { id: 'templates', label: 'Species Templates', icon: Sparkles },
            {
              id: 'reminders',
              label:
                (summary?.dueRemindersCount ?? 0) > 0
                  ? `Reminders (${summary?.dueRemindersCount})`
                  : 'Reminders',
              icon: Bell,
            },
            { id: 'history', label: 'Task History', icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-teal-700 text-teal-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & TASK QUEUES */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {/* Queue Filter Strip */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
            {(
              [
                { id: 'all', label: 'All Queues' },
                { id: 'today', label: `Today (${todayTasks.length})` },
                { id: 'overdue', label: `Overdue (${overdueTasks.length})` },
                { id: 'upcoming', label: `Upcoming (${upcomingTasks.length})` },
                { id: 'pending', label: `Pending (${pendingTasks.length})` },
                { id: 'completed', label: `Completed (${completedTasks.length})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setQueueFilter(btn.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  queueFilter === btn.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Syncing care schedule and tasks...
            </div>
          ) : tasks.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-xl mx-auto">
              <Layers className="w-8 h-8 text-teal-700 mx-auto" />
              <h3 className="mt-3 font-display text-lg font-bold text-slate-900">
                No care tasks scheduled yet
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Create a one-off care task, activate a recurring routine, or start quickly with
                species-tailored suggestions in Species Templates.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => openCreateTask()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create First Task
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('templates')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-teal-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Browse Species Templates
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Overdue Section */}
              {(queueFilter === 'all' || queueFilter === 'overdue') && overdueTasks.length > 0 && (
                <section className="bg-white border border-red-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-red-50/70 border-b border-red-200 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-red-900">
                      <AlertCircle className="w-4 h-4 text-red-600" />
                      <h3 className="font-display text-sm font-bold">
                        Overdue Tasks ({overdueTasks.length})
                      </h3>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {overdueTasks.map(renderTaskRow)}
                  </div>
                </section>
              )}

              {/* Today's Tasks */}
              {(queueFilter === 'all' || queueFilter === 'today') && (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#FAFBF9] border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-900">
                      <Clock className="w-4 h-4 text-teal-700" />
                      <h3 className="font-display text-sm font-bold">
                        Today’s Tasks ({todayTasks.length})
                      </h3>
                      <span className="text-xs text-slate-500 hidden sm:inline">
                        · {formatReadableDate(todayDate)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreateTask(todayDate)}
                      className="text-xs font-semibold text-teal-800 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Today
                    </button>
                  </div>
                  {todayTasks.length === 0 ? (
                    <p className="p-5 text-sm text-slate-500">
                      No tasks scheduled specifically for today.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {todayTasks.map(renderTaskRow)}
                    </div>
                  )}
                </section>
              )}

              {/* Upcoming Tasks */}
              {(queueFilter === 'all' || queueFilter === 'upcoming') && (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#FAFBF9] border-b border-slate-200 flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Upcoming Tasks ({upcomingTasks.length})
                    </h3>
                    <span className="text-xs text-slate-500">Next 45 days</span>
                  </div>
                  {upcomingTasks.length === 0 ? (
                    <p className="p-5 text-sm text-slate-500">
                      No upcoming tasks scheduled after today.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {upcomingTasks.slice(0, queueFilter === 'upcoming' ? 50 : 10).map(renderTaskRow)}
                    </div>
                  )}
                </section>
              )}

              {/* Pending Queue */}
              {queueFilter === 'pending' && (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#FAFBF9] border-b border-slate-200">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      All Pending Tasks ({pendingTasks.length})
                    </h3>
                  </div>
                  {pendingTasks.length === 0 ? (
                    <p className="p-5 text-sm text-slate-500">All caught up! No pending tasks.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {pendingTasks.map(renderTaskRow)}
                    </div>
                  )}
                </section>
              )}

              {/* Completed Tasks */}
              {(queueFilter === 'all' || queueFilter === 'completed') &&
                completedTasks.length > 0 && (
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-5 py-3.5 bg-[#FAFBF9] border-b border-slate-200 flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        Completed Tasks ({completedTasks.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('history')}
                        className="text-xs font-semibold text-teal-800 hover:text-teal-900 cursor-pointer"
                      >
                        Full History &rarr;
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {completedTasks
                        .slice(0, queueFilter === 'completed' ? 50 : 6)
                        .map(renderTaskRow)}
                    </div>
                  </section>
                )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERACTIVE CARE CALENDAR */}
      {activeSubTab === 'calendar' && (
        <CareCalendarView
          todayDate={todayDate}
          tasks={tasks}
          onCreateTaskForDate={(dateStr) => openCreateTask(dateStr)}
          onCompleteTask={(task) => setCompletingTask(task)}
          onReopenTask={handleReopenTask}
          onEditTask={openEditTask}
          onDeleteTask={(task) =>
            setDeleteTarget({ kind: 'task', id: task.id, label: task.title })
          }
          onWindowExpand={(start, end) => setWindowRange({ start, end })}
        />
      )}

      {/* TAB 3: PET-WISE RECURRING SCHEDULES */}
      {activeSubTab === 'schedules' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Pet-Wise Recurring Schedules ({schedules.length})
              </h3>
              <p className="text-xs text-slate-500">
                Recurring rules generate upcoming calendar instances automatically without
                duplicating existing entries.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCreateSchedule()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Schedule
            </button>
          </div>

          {schedules.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
              <p className="text-sm text-slate-600">
                No recurring care schedules created yet. Add daily meals, weekly aquarium changes,
                or custom-interval routines.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {schedules.map((sched) => (
                <div
                  key={sched.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-teal-800">
                          {sched.petName} · {sched.taskType}
                        </p>
                        <h4 className="mt-0.5 font-display text-base font-bold text-slate-900">
                          {sched.title}
                        </h4>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          sched.isActive ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {sched.isActive ? 'Active' : 'Paused'}
                      </span>
                    </div>

                    {sched.description && (
                      <p className="mt-2 text-xs text-slate-600">{sched.description}</p>
                    )}

                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                      <p>
                        Pattern:{' '}
                        <strong className="text-slate-800">{formatRepeatSummary(sched)}</strong> ·{' '}
                        {formatTimeDisplay(sched.scheduledTime)} ({sched.timezone})
                      </p>
                      <p>
                        Dates: {sched.startDate}
                        {sched.endDate ? ` to ${sched.endDate}` : ' (Ongoing)'} · {sched.priority}{' '}
                        priority
                      </p>
                      {sched.reminderEnabled && (
                        <p className="text-teal-800">
                          In-app reminder enabled ({sched.reminderMinutesBefore} min before)
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleToggleScheduleActive(sched)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-[#FAFBF9] hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      {sched.isActive ? (
                        <>
                          <Pause className="w-3.5 h-3.5" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 text-emerald-700" /> Resume
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditSchedule(sched)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-teal-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            kind: 'schedule',
                            id: sched.id,
                            label: sched.title,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:text-red-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SPECIES-SPECIFIC CONFIGURABLE TEMPLATES */}
      {activeSubTab === 'templates' && (
        <div className="space-y-5">
          <div className="bg-[#FAFBF9] border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Configurable Species Care Templates
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Suggestions are customizable starting points—not fixed medical prescriptions.
                Always tailor feeding portions, medications, and schedules to your veterinarian’s
                guidance.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (selectedPet) {
                  setTplCategory(selectedPet.category);
                  setTplSpeciesName(selectedPet.species);
                }
                setShowTemplateCreator((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 shrink-0 cursor-pointer"
            >
              {showTemplateCreator ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showTemplateCreator ? 'Cancel' : 'Create Custom Template'}
            </button>
          </div>

          {showTemplateCreator && (
            <form
              onSubmit={handleCreateTemplate}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <h4 className="font-display text-sm font-bold text-slate-900">
                New Custom Care Template
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="tpl-cat" className="block text-xs font-medium text-slate-700 mb-1">
                    Animal Category
                  </label>
                  <select
                    id="tpl-cat"
                    value={tplCategory}
                    onChange={(e) => setTplCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
                  >
                    {ANIMAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="tpl-species" className="block text-xs font-medium text-slate-700 mb-1">
                    Species Name
                  </label>
                  <input
                    id="tpl-species"
                    type="text"
                    required
                    value={tplSpeciesName}
                    onChange={(e) => setTplSpeciesName(e.target.value)}
                    placeholder="e.g. Sun Conure, Axolotl"
                    className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="tpl-type" className="block text-xs font-medium text-slate-700 mb-1">
                    Care Category
                  </label>
                  <select
                    id="tpl-type"
                    value={tplTaskType}
                    onChange={(e) => setTplTaskType(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
                  >
                    {CARE_TASK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="tpl-title" className="block text-xs font-medium text-slate-700 mb-1">
                    Template Title *
                  </label>
                  <input
                    id="tpl-title"
                    type="text"
                    required
                    value={tplTitle}
                    onChange={(e) => setTplTitle(e.target.value)}
                    placeholder="e.g. Chiller Temperature & Ammonia Check"
                    className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="tpl-prio" className="block text-xs font-medium text-slate-700 mb-1">
                      Priority
                    </label>
                    <select
                      id="tpl-prio"
                      value={tplPriority}
                      onChange={(e) => setTplPriority(e.target.value as CarePriority)}
                      className="w-full px-2.5 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
                    >
                      {CARE_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="tpl-freq" className="block text-xs font-medium text-slate-700 mb-1">
                      Frequency
                    </label>
                    <select
                      id="tpl-freq"
                      value={tplFrequency}
                      onChange={(e) =>
                        setTplFrequency(e.target.value as 'daily' | 'weekly' | 'monthly' | '')
                      }
                      className="w-full px-2.5 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
                    >
                      <option value="">One-time</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="tpl-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Description / Care Notes
                </label>
                <input
                  id="tpl-desc"
                  type="text"
                  value={tplDescription}
                  onChange={(e) => setTplDescription(e.target.value)}
                  placeholder="Optional instructions or checklist details"
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingTemplate}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingTemplate ? 'Saving...' : 'Save Custom Template'}
                </button>
              </div>
            </form>
          )}

          {/* Filter Templates by Animal Category */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter templates by species category"
              value={templateFilterCategory}
              onChange={(e) => setTemplateFilterCategory(e.target.value)}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            >
              <option value="auto">
                {selectedPet
                  ? `Recommended for ${selectedPet.name} (${selectedPet.category})`
                  : 'All Species Categories'}
              </option>
              <option value="All">All Species Categories</option>
              {ANIMAL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-teal-800">
                      {tpl.speciesCategory} · {tpl.taskType}
                    </p>
                    {tpl.isCustom && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            kind: 'template',
                            id: tpl.id,
                            label: tpl.title,
                          })
                        }
                        aria-label={`Delete custom template ${tpl.title}`}
                        className="text-slate-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <h4 className="mt-1 font-display text-base font-bold text-slate-900">
                    {tpl.title}
                  </h4>
                  {tpl.description && (
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                      {tpl.description}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    {tpl.suggestedFrequency ? `Suggested: ${tpl.suggestedFrequency}` : 'Flexible'} ·{' '}
                    {tpl.defaultPriority}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleUseTemplate(tpl)}
                    className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-teal-50 hover:border-teal-600 cursor-pointer"
                  >
                    Use &amp; Customize
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: REMINDERS MANAGEMENT */}
      {activeSubTab === 'reminders' && (
        <div className="space-y-6">
          <div className="bg-[#FAFBF9] border border-slate-200 rounded-2xl p-4 text-xs text-slate-600">
            In-app reminders track upcoming and overdue care tasks directly in your Smart Care
            Planner. Reminder preferences (`in_app`, `push`, `email` channel support) are stored in
            PostgreSQL to support future push and email delivery without blocking current
            in-app alerts.
          </div>

          {/* Overdue / Due Reminders */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#FAFBF9] border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Due &amp; Overdue Reminders ({dueReminders.length})
              </h3>
            </div>
            {dueReminders.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">No overdue reminders right now.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {dueReminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-red-900">{rem.taskTitle}</p>
                      <p className="text-xs text-slate-500">
                        {rem.petName} · Due at {new Date(rem.reminderTime).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReminder(rem);
                          const dt = new Date(rem.reminderTime);
                          setEditReminderDate(dt.toISOString().slice(0, 10));
                          setEditReminderTime(
                            `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
                          );
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleReminderAction(
                            rem,
                            { reminderStatus: 'dismissed' },
                            'Reminder dismissed.',
                          )
                        }
                        className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Upcoming Reminders */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#FAFBF9] border-b border-slate-200">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Upcoming Reminders ({upcomingReminders.length})
              </h3>
            </div>
            {upcomingReminders.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                No upcoming reminders enabled. Toggle Enable Reminder when creating or editing a
                task or recurring schedule.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingReminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{rem.taskTitle}</p>
                      <p className="text-xs text-slate-500">
                        {rem.petName} · Scheduled reminder:{' '}
                        {new Date(rem.reminderTime).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReminder(rem);
                          const dt = new Date(rem.reminderTime);
                          setEditReminderDate(dt.toISOString().slice(0, 10));
                          setEditReminderTime(
                            `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
                          );
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        Edit Time
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleReminderAction(
                            rem,
                            { notificationEnabled: false, reminderStatus: 'disabled' },
                            'Reminder disabled.',
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <BellOff className="w-3.5 h-3.5" /> Disable
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Disabled / Dismissed Reminders */}
          {reminders.filter((r) => !r.notificationEnabled || r.reminderStatus === 'dismissed')
            .length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-[#FAFBF9] border-b border-slate-200">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Dismissed &amp; Disabled Reminders
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {reminders
                  .filter((r) => !r.notificationEnabled || r.reminderStatus === 'dismissed')
                  .slice(0, 10)
                  .map((rem) => (
                    <div
                      key={rem.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">{rem.taskTitle}</p>
                        <p className="text-slate-500">
                          {rem.petName} · Status: {rem.reminderStatus}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleReminderAction(
                            rem,
                            { notificationEnabled: true, reminderStatus: 'pending' },
                            'Reminder re-enabled.',
                          )
                        }
                        className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-teal-50 self-start sm:self-auto cursor-pointer"
                      >
                        Re-enable Reminder
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 6: TASK COMPLETION HISTORY */}
      {activeSubTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 bg-[#FAFBF9] border-b border-slate-200">
            <h3 className="font-display text-base font-bold text-slate-900">
              Completed Care Task History ({completions.length})
            </h3>
            <p className="text-xs text-slate-500">
              Audit trail of completed care activities and owner care notes.
            </p>
          </div>

          {completions.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No completed tasks logged yet. Mark a care task as completed to record history and
              observations.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {completions.map((comp) => (
                <div
                  key={comp.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {comp.taskTitle ?? 'Care Task'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {comp.petName} · {comp.taskType} · Completed{' '}
                      {new Date(comp.completedAt).toLocaleString()}
                    </p>
                    {comp.notes ? (
                      <p className="mt-2 text-xs text-slate-700 bg-[#FAFBF9] border border-slate-200/80 rounded-lg px-3 py-2">
                        {comp.notes}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-slate-400 italic">No completion notes logged.</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingCompletion(comp);
                      setEditCompletionText(comp.notes ?? '');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:text-teal-900 shrink-0 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {comp.notes ? 'Edit Note' : 'Add Note'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Task / Schedule Form Modal */}
      {formOpen && (
        <CareTaskFormModal
          pets={pets}
          defaultPetId={selectedPetId}
          defaultDate={formDefaultDate || todayDate}
          initialMode={formMode}
          editingTask={editingTask}
          editingSchedule={editingSchedule}
          prefillTemplate={prefillTemplate}
          onClose={() => setFormOpen(false)}
          onSaved={async (msg) => {
            setFormOpen(false);
            setFeedback(msg);
            await loadPlanner();
          }}
        />
      )}

      {/* Complete Task + Notes Modal */}
      {completingTask && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="complete-task-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
        >
          <form
            onSubmit={handleConfirmCompletion}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div>
              <h3 id="complete-task-title" className="font-display text-lg font-bold text-slate-900">
                Complete "{completingTask.title}"
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {completingTask.petName} · {completingTask.taskType}
              </p>
            </div>

            <div>
              <label htmlFor="comp-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
                Care Notes / Observations (optional)
              </label>
              <textarea
                id="comp-notes"
                rows={3}
                value={completionNotes}
                onChange={(e) => setCompletionNotes(e.target.value)}
                placeholder="e.g. Ate full meal, water pH 7.2, energetic during walk..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={savingCompletion}
                onClick={() => {
                  setCompletingTask(null);
                  setCompletionNotes('');
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCompletion}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                {savingCompletion ? 'Saving...' : 'Mark Completed'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Completion Note Modal */}
      {editingCompletion && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-note-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
        >
          <form
            onSubmit={handleSaveCompletionNoteEdit}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 id="edit-note-title" className="font-display text-lg font-bold text-slate-900">
              Update Completion Note
            </h3>
            <textarea
              rows={3}
              value={editCompletionText}
              onChange={(e) => setEditCompletionText(e.target.value)}
              placeholder="Add observations about how this care task went..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditingCompletion(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                Save Note
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Reminder Time Modal */}
      {editingReminder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-rem-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
        >
          <form
            onSubmit={handleSaveReminderEdit}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 id="edit-rem-title" className="font-display text-lg font-bold text-slate-900">
              Reschedule Reminder
            </h3>
            <p className="text-xs text-slate-500">
              {editingReminder.taskTitle} ({editingReminder.petName})
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-rem-date" className="block text-xs font-medium text-slate-700 mb-1">
                  Date
                </label>
                <input
                  id="edit-rem-date"
                  type="date"
                  required
                  value={editReminderDate}
                  onChange={(e) => setEditReminderDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-rem-time" className="block text-xs font-medium text-slate-700 mb-1">
                  Time
                </label>
                <input
                  id="edit-rem-time"
                  type="time"
                  required
                  value={editReminderTime}
                  onChange={(e) => setEditReminderTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditingReminder(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                Save Reminder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-care-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h3 id="delete-care-title" className="font-display text-lg font-bold text-slate-900">
                  Delete "{deleteTarget.label}"?
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  {deleteTarget.kind === 'schedule'
                    ? 'This removes the recurring schedule and any pending future tasks generated by it. Completed task history is preserved.'
                    : 'This permanently deletes the selected item.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
