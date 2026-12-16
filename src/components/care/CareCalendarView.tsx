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
      <div className="earthy-card rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center justify-between sm:justify-start gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigateRange(-1)}
              aria-label="Previous period"
              className="p-2 rounded-xl border border-[#E8D3BF] dark:border-[#57402F] bg-[#F5E6D5]/65 dark:bg-[#21150F] hover:border-[#A95025] dark:hover:border-[#D77A42] text-[#60351F] dark:text-[#FFF1E3] cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#E8D3BF] dark:border-[#57402F] bg-[#F5E6D5]/65 dark:bg-[#21150F] hover:border-[#A95025] dark:hover:border-[#D77A42] text-[#60351F] dark:text-[#FFF1E3] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => navigateRange(1)}
              aria-label="Next period"
              className="p-2 rounded-xl border border-[#E8D3BF] dark:border-[#57402F] bg-[#F5E6D5]/65 dark:bg-[#21150F] hover:border-[#A95025] dark:hover:border-[#D77A42] text-[#60351F] dark:text-[#FFF1E3] cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <h3 className="font-display text-base sm:text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
            {headerTitle}
          </h3>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
          {/* View Mode Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-[#F0DCC8]/80 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl">
            {(['daily', 'weekly', 'monthly'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === mode
                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] shadow-xs'
                    : 'text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onCreateTaskForDate(selectedDate)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Task on Date
          </button>
        </div>
      </div>

      {/* Indicator Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#876A55] dark:text-[#C5A58C] px-1">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#788653] dark:text-[#A1AD75]" />
          Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
          Scheduled / Upcoming
        </span>
        <span className="inline-flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
          Overdue
        </span>
      </div>

      {/* Monthly Grid */}
      {viewMode === 'monthly' && (
        <div className="earthy-card rounded-2xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[#E8D3BF] dark:border-[#57402F] bg-[#F0DCC8]/65 dark:bg-[#21150F]">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd}
                className="py-2.5 text-center text-[11px] font-semibold text-[#876A55] dark:text-[#C5A58C]"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#E8D3BF]/70 dark:divide-[#57402F]/80">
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
                      ? 'bg-[#F0DCC8]/85 dark:bg-[#402B1E] ring-1 ring-inset ring-[#A95025] dark:ring-[#D77A42]'
                      : inMonth
                        ? 'bg-[#FFF9F2] dark:bg-[#302016] hover:bg-[#F5E6D5]/70 dark:hover:bg-[#402B1E]/65'
                        : 'bg-[#F5E6D5]/50 dark:bg-[#21150F]/75 text-[#876A55]/70 dark:text-[#C5A58C]/50 hover:bg-[#F5E6D5]/80 dark:hover:bg-[#21150F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                        isToday
                          ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] font-semibold'
                          : inMonth
                            ? 'text-[#60351F] dark:text-[#FFF1E3] font-medium'
                            : 'text-[#876A55]/70 dark:text-[#C5A58C]/50'
                      }`}
                    >
                      {parts[2]}
                    </span>
                    {counts.total > 0 && (
                      <span className="hidden sm:inline text-[10px] font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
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
                        <div className="flex items-center gap-1 text-[10px] font-medium text-[#A95025] dark:text-[#E9B78F] truncate">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span className="hidden sm:inline tabular-nums">{counts.upcoming} due</span>
                          <span className="sm:hidden tabular-nums">{counts.upcoming}</span>
                        </div>
                      )}
                      {counts.completed > 0 && (
                        <div className="flex items-center gap-1 text-[10px] font-medium text-[#788653] dark:text-[#A1AD75] truncate">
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
                className={`earthy-card rounded-2xl p-3.5 flex flex-col justify-between transition-colors ${
                  isSelected
                    ? 'border-[#A95025] dark:border-[#D77A42] ring-1 ring-[#A95025]/35 dark:ring-[#D77A42]/35'
                    : ''
                }`}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(dateStr)}
                    className="w-full flex items-center justify-between gap-2 pb-2.5 border-b border-[#E8D3BF] dark:border-[#57402F] text-left cursor-pointer"
                  >
                    <div>
                      <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                        {WEEKDAY_HEADERS[idx]}
                      </span>
                      <span
                        className={`text-sm font-mono font-bold tabular-nums ${
                          isToday
                            ? 'text-[#A95025] dark:text-[#D77A42]'
                            : 'text-[#60351F] dark:text-[#FFF1E3]'
                        }`}
                      >
                        {dayNum}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                      {dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'}
                    </span>
                  </button>

                  <div className="mt-2.5 space-y-2">
                    {dayTasks.length === 0 ? (
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-2">No tasks</p>
                    ) : (
                      dayTasks.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedDate(dateStr)}
                          className={`w-full text-left p-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                            t.status === 'completed'
                              ? 'bg-[#788653]/12 dark:bg-[#A1AD75]/15 border-[#788653]/35 dark:border-[#A1AD75]/40 text-[#49542F] dark:text-[#D4DFB4]'
                              : t.isOverdue
                                ? 'bg-red-50/80 dark:bg-red-950/35 border-red-200 dark:border-red-900/60 text-red-900 dark:text-red-200'
                                : 'bg-[#F5E6D5]/65 dark:bg-[#21150F] border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] hover:border-[#A95025] dark:hover:border-[#D77A42]'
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
                  className="mt-3 pt-2 border-t border-[#E8D3BF] dark:border-[#57402F] text-[11px] font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline inline-flex items-center gap-1 cursor-pointer"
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
      <div className="earthy-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8D3BF] dark:border-[#57402F]">
          <div>
            <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
              {selectedDate === todayDate ? 'Today’s Agenda' : 'Selected Date Agenda'}
            </p>
            <h4 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
              {formatReadableDate(selectedDate)}
            </h4>
          </div>
          <button
            type="button"
            onClick={() => onCreateTaskForDate(selectedDate)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] self-start sm:self-auto cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Task for <span className="font-mono tabular-nums">{selectedDate}</span>
          </button>
        </div>

        {selectedDayTasks.length === 0 ? (
          <p className="text-sm text-[#876A55] dark:text-[#C5A58C] py-4">
            No care tasks scheduled for {formatReadableDate(selectedDate)}. Click Create Task to
            schedule one.
          </p>
        ) : (
          <div className="divide-y divide-[#E8D3BF]/70 dark:divide-[#57402F]/80">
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
                        ? 'bg-[#788653] dark:bg-[#A1AD75] border-[#788653] dark:border-[#A1AD75] text-white dark:text-[#21150F]'
                        : task.isOverdue
                          ? 'border-red-500 hover:bg-red-50 dark:hover:bg-red-950/30'
                          : 'border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
                    }`}
                  >
                    {task.status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  </button>

                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold ${
                        task.status === 'completed'
                          ? 'line-through text-[#876A55] dark:text-[#C5A58C]'
                          : 'text-[#60351F] dark:text-[#FFF1E3]'
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#876A55] dark:text-[#C5A58C] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-[#788653] dark:text-[#A1AD75]">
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
                              ? 'text-[#A95025] dark:text-[#E9B78F] font-medium'
                              : ''
                        }
                      >
                        {task.isOverdue ? 'Overdue' : `${task.priority} priority`}
                      </span>
                      {task.scheduleId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#A95025] dark:text-[#E9B78F]">
                            <Repeat className="w-3 h-3" /> Recurring
                          </span>
                        </>
                      )}
                    </p>
                    {task.description && (
                      <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C]">
                        {task.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onEditTask(task)}
                    className="p-1.5 text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#E9B78F] rounded-lg hover:bg-[#F0DCC8]/65 dark:hover:bg-[#402B1E] cursor-pointer transition-colors"
                    aria-label={`Edit ${task.title}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task)}
                    className="p-1.5 text-[#876A55] dark:text-[#C5A58C] hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer transition-colors"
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
