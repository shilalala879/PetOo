import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import type { CareTaskItem } from '../../types/petoo';
import {
  addDaysClient,
  formatReadableDate,
  formatTimeDisplay,
  getMonthGridDates,
  getWeekDatesAround,
} from './careUtils';

interface CareCalendarViewProps {
  todayDate: string;
  tasks: CareTaskItem[];
  onCreateTaskForDate: (dateStr: string) => void;
  onCompleteTask: (task: CareTaskItem) => void;
  onReopenTask: (task: CareTaskItem) => void;
  onEditTask: (task: CareTaskItem) => void;
  onDeleteTask: (task: CareTaskItem) => void;
  onWindowExpand: (windowStart: string, windowEnd: string) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function CareCalendarView({
  todayDate,
  tasks,
  onCreateTaskForDate,
  onCompleteTask,
  onReopenTask,
  onEditTask,
  onDeleteTask,
  onWindowExpand,
}: CareCalendarViewProps) {
  const [viewMode, setViewMode] = useState<'monthly' | 'weekly' | 'daily'>('monthly');
  const [selectedDate, setSelectedDate] = useState(todayDate);

  const selectedParts = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    return { year: y || 2026, monthZero: (m || 1) - 1, day: d || 1 };
  }, [selectedDate]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, CareTaskItem[]>();
    for (const t of tasks) {
      const list = map.get(t.scheduledDate) ?? [];
      list.push(t);
      map.set(t.scheduledDate, list);
    }
    return map;
  }, [tasks]);

  const monthGrid = useMemo(
    () => getMonthGridDates(selectedParts.year, selectedParts.monthZero),
    [selectedParts.year, selectedParts.monthZero],
  );

  const weekDates = useMemo(() => getWeekDatesAround(selectedDate), [selectedDate]);

  const navigateRange = (direction: -1 | 1) => {
    let nextDate = selectedDate;
    if (viewMode === 'daily') {
      nextDate = addDaysClient(selectedDate, direction);
    } else if (viewMode === 'weekly') {
      nextDate = addDaysClient(selectedDate, direction * 7);
    } else {
      const targetMonth = selectedParts.monthZero + direction;
      const dt = new Date(Date.UTC(selectedParts.year, targetMonth, 1));
      const yy = dt.getUTCFullYear();
      const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
      nextDate = `${yy}-${mm}-01`;
    }
    setSelectedDate(nextDate);

    const startWindow = addDaysClient(nextDate, -14);
    const endWindow = addDaysClient(nextDate, 45);
    onWindowExpand(startWindow, endWindow);
  };

  const jumpToToday = () => {
    setSelectedDate(todayDate);
  };

  const selectedDayTasks = tasksByDate.get(selectedDate) ?? [];

  const getCountsForDate = (dateStr: string) => {
    const dayTasks = tasksByDate.get(dateStr) ?? [];
    let completed = 0;
    let overdue = 0;
    let upcoming = 0;
    for (const t of dayTasks) {
      if (t.status === 'completed') completed += 1;
      else if (t.isOverdue) overdue += 1;
      else upcoming += 1;
    }
    return { total: dayTasks.length, completed, overdue, upcoming };
  };

  const headerTitle =
    viewMode === 'daily'
      ? formatReadableDate(selectedDate)
      : `${MONTH_NAMES[selectedParts.monthZero]} ${selectedParts.year}`;

  return (
    <div className="space-y-5">
      {/* Calendar Controls Bar */}
      <div className="universe-surface rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center justify-between sm:justify-start gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigateRange(-1)}
              aria-label="Previous period"
              className="p-2 rounded-lg border border-[#DDD6FE] dark:border-[#30294B] bg-[#F5F2FF] dark:bg-[#11101D] hover:border-[#7151D9] dark:hover:border-[#66D9E8] text-[#29243D] dark:text-[#F6F3FF] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#DDD6FE] dark:border-[#30294B] bg-[#F5F2FF] dark:bg-[#11101D] hover:border-[#7151D9] dark:hover:border-[#66D9E8] text-[#29243D] dark:text-[#F6F3FF] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => navigateRange(1)}
              aria-label="Next period"
              className="p-2 rounded-lg border border-[#DDD6FE] dark:border-[#30294B] bg-[#F5F2FF] dark:bg-[#11101D] hover:border-[#7151D9] dark:hover:border-[#66D9E8] text-[#29243D] dark:text-[#F6F3FF] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <h3 className="font-display text-base sm:text-lg font-bold text-[#29243D] dark:text-[#F6F3FF]">
            {headerTitle}
          </h3>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
          {/* View Mode Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-[#E7DEFF]/60 dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg">
            {(['daily', 'weekly', 'monthly'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === mode
                    ? 'bg-[#7151D9] text-white shadow-sm'
                    : 'text-[#77718B] dark:text-[#AAA5C1] hover:text-[#29243D] dark:hover:text-[#F6F3FF]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onCreateTaskForDate(selectedDate)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Task on Date
          </button>
        </div>
      </div>

      {/* Indicator Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#77718B] dark:text-[#AAA5C1] px-1">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#7151D9] dark:text-[#66D9E8]" />
          Scheduled / Upcoming
        </span>
        <span className="inline-flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
          Overdue
        </span>
      </div>

      {/* Monthly Grid */}
      {viewMode === 'monthly' && (
        <div className="universe-surface rounded-2xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[#DDD6FE] dark:border-[#30294B] bg-[#F5F2FF] dark:bg-[#11101D]">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd}
                className="py-2.5 text-center text-[11px] font-semibold text-[#77718B] dark:text-[#AAA5C1]"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#DDD6FE]/60 dark:divide-[#30294B]">
            {monthGrid.map((dateStr) => {
              const parts = dateStr.split('-').map(Number);
              const inMonth = (parts[1] || 1) - 1 === selectedParts.monthZero;
              const isToday = dateStr === todayDate;
              const isSelected = dateStr === selectedDate;
              const counts = getCountsForDate(dateStr);

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`min-h-[68px] sm:min-h-[96px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#E7DEFF]/75 dark:bg-[#30294B]/90 ring-1 ring-inset ring-[#7151D9] dark:ring-[#66D9E8]'
                      : inMonth
                        ? 'bg-white dark:bg-[#201C35] hover:bg-[#F5F2FF] dark:hover:bg-[#30294B]/50'
                        : 'bg-[#F5F2FF]/60 dark:bg-[#11101D]/60 text-[#77718B]/70 dark:text-[#AAA5C1]/50 hover:bg-[#F5F2FF] dark:hover:bg-[#11101D]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                        isToday
                          ? 'bg-[#7151D9] text-white font-semibold'
                          : inMonth
                            ? 'text-[#29243D] dark:text-[#F6F3FF] font-medium'
                            : 'text-[#77718B]/70 dark:text-[#AAA5C1]/50'
                      }`}
                    >
                      {parts[2]}
                    </span>
                    {counts.total > 0 && (
                      <span className="hidden sm:inline text-[10px] font-mono text-[#77718B] dark:text-[#AAA5C1] tabular-nums">
                        {counts.total}
                      </span>
                    )}
                  </div>

                  {counts.total > 0 && (
                    <div className="mt-1 space-y-0.5">
                      {counts.overdue > 0 && (
                        <div className="flex items-center gap-1 text-[10px] font-semibold text-red-700 dark:text-red-300 truncate">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span className="hidden sm:inline tabular-nums">{counts.overdue} overdue</span>
                          <span className="sm:hidden tabular-nums">{counts.overdue}</span>
                        </div>
                      )}
                      {counts.upcoming > 0 && (
                        <div className="flex items-center gap-1 text-[10px] font-medium text-[#7151D9] dark:text-[#66D9E8] truncate">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span className="hidden sm:inline tabular-nums">{counts.upcoming} due</span>
                          <span className="sm:hidden tabular-nums">{counts.upcoming}</span>
                        </div>
                      )}
                      {counts.completed > 0 && (
                        <div className="flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 truncate">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span className="hidden sm:inline tabular-nums">{counts.completed} done</span>
                          <span className="sm:hidden tabular-nums">{counts.completed}</span>
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Weekly View */}
      {viewMode === 'weekly' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDates.map((dateStr, idx) => {
            const isToday = dateStr === todayDate;
            const isSelected = dateStr === selectedDate;
            const dayTasks = tasksByDate.get(dateStr) ?? [];
            const dayNum = dateStr.split('-')[2];
            return (
              <div
                key={dateStr}
                className={`universe-surface rounded-2xl p-3.5 flex flex-col justify-between transition-colors ${
                  isSelected
                    ? 'border-[#7151D9] dark:border-[#66D9E8] ring-1 ring-[#7151D9]/30 dark:ring-[#66D9E8]/30'
                    : ''
                }`}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(dateStr)}
                    className="w-full flex items-center justify-between gap-2 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B] text-left cursor-pointer"
                  >
                    <div>
                      <span className="text-[11px] font-medium text-[#77718B] dark:text-[#AAA5C1] block">
                        {WEEKDAY_HEADERS[idx]}
                      </span>
                      <span
                        className={`text-sm font-mono font-bold tabular-nums ${
                          isToday
                            ? 'text-[#7151D9] dark:text-[#66D9E8]'
                            : 'text-[#29243D] dark:text-[#F6F3FF]'
                        }`}
                      >
                        {dayNum}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#77718B] dark:text-[#AAA5C1] tabular-nums">
                      {dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'}
                    </span>
                  </button>

                  <div className="mt-2.5 space-y-2">
                    {dayTasks.length === 0 ? (
                      <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] py-2">No tasks</p>
                    ) : (
                      dayTasks.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedDate(dateStr)}
                          className={`w-full text-left p-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                            t.status === 'completed'
                              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-950 dark:text-emerald-200'
                              : t.isOverdue
                                ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900/60 text-red-950 dark:text-red-200'
                                : 'bg-[#F5F2FF] dark:bg-[#11101D] border-[#DDD6FE] dark:border-[#30294B] text-[#29243D] dark:text-[#F6F3FF] hover:border-[#7151D9] dark:hover:border-[#66D9E8]'
                          }`}
                        >
                          <p className="font-semibold truncate">{t.title}</p>
                          <p className="text-[11px] opacity-80 truncate font-mono tabular-nums">
                            {t.petName} · {formatTimeDisplay(t.scheduledTime)}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(dateStr);
                    onCreateTaskForDate(dateStr);
                  }}
                  className="mt-3 pt-2 border-t border-[#DDD6FE]/60 dark:border-[#30294B] text-[11px] font-semibold text-[#7151D9] dark:text-[#66D9E8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add Task
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Date Agenda */}
      <div className="universe-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
          <div>
            <p className="text-xs font-semibold text-[#0E9AA7] dark:text-[#66D9E8]">
              {selectedDate === todayDate ? 'Today’s Agenda' : 'Selected Date Agenda'}
            </p>
            <h4 className="font-display text-lg font-bold text-[#29243D] dark:text-[#F6F3FF]">
              {formatReadableDate(selectedDate)}
            </h4>
          </div>
          <button
            type="button"
            onClick={() => onCreateTaskForDate(selectedDate)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg hover:border-[#7151D9] dark:hover:border-[#66D9E8] self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Task for <span className="font-mono tabular-nums">{selectedDate}</span>
          </button>
        </div>

        {selectedDayTasks.length === 0 ? (
          <p className="text-sm text-[#77718B] dark:text-[#AAA5C1] py-4">
            No care tasks scheduled for {formatReadableDate(selectedDate)}. Click Create Task to
            schedule one.
          </p>
        ) : (
          <div className="divide-y divide-[#DDD6FE]/60 dark:divide-[#30294B]">
            {selectedDayTasks.map((task) => (
              <div
                key={task.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      task.status === 'completed' ? onReopenTask(task) : onCompleteTask(task)
                    }
                    aria-label={
                      task.status === 'completed'
                        ? `Mark ${task.title} as pending`
                        : `Complete ${task.title}`
                    }
                    className={`mt-0.5 shrink-0 w-5 h-5 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                      task.status === 'completed'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : task.isOverdue
                          ? 'border-red-500 hover:bg-red-50 dark:hover:bg-red-950/30'
                          : 'border-[#DDD6FE] dark:border-[#30294B] hover:border-[#7151D9] dark:hover:border-[#66D9E8]'
                    }`}
                  >
                    {task.status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  </button>

                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold ${
                        task.status === 'completed'
                          ? 'line-through text-[#77718B] dark:text-[#AAA5C1]'
                          : 'text-[#29243D] dark:text-[#F6F3FF]'
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#77718B] dark:text-[#AAA5C1] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-[#0E9AA7] dark:text-[#66D9E8]">
                        {task.petName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{task.taskType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatTimeDisplay(task.scheduledTime)}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          task.isOverdue
                            ? 'text-red-700 dark:text-red-300 font-semibold'
                            : task.priority === 'Urgent' || task.priority === 'High'
                              ? 'text-amber-700 dark:text-amber-300 font-medium'
                              : ''
                        }
                      >
                        {task.isOverdue ? 'Overdue' : `${task.priority} priority`}
                      </span>
                      {task.scheduleId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#7151D9] dark:text-[#A78BFA]">
                            <Repeat className="w-3 h-3" /> Recurring
                          </span>
                        </>
                      )}
                    </p>
                    {task.description && (
                      <p className="mt-1 text-xs text-[#77718B] dark:text-[#AAA5C1]">
                        {task.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onEditTask(task)}
                    className="p-1.5 text-[#77718B] dark:text-[#AAA5C1] hover:text-[#7151D9] dark:hover:text-[#66D9E8] rounded-md hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] cursor-pointer"
                    aria-label={`Edit ${task.title}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task)}
                    className="p-1.5 text-[#77718B] dark:text-[#AAA5C1] hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    aria-label={`Delete ${task.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
