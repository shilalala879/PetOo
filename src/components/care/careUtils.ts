import {
  CARE_TASK_CATEGORIES,
  type CareScheduleItem,
  type CareTaskCategory,
} from '../../types/petoo';

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function getCategoriesForSpecies(petCategory?: string): {
  recommended: CareTaskCategory[];
  other: CareTaskCategory[];
} {
  let recommendedList: CareTaskCategory[];
  switch (petCategory) {
    case 'Dogs':
      recommendedList = [
        'Feeding',
        'Fresh Water',
        'Exercise and Activity',
        'Grooming',
        'Training and Enrichment',
        'Medication',
        'Vaccination',
        'Veterinary Follow-up',
      ];
      break;
    case 'Cats':
      recommendedList = [
        'Feeding',
        'Fresh Water',
        'Habitat Cleaning',
        'Grooming',
        'Exercise and Activity',
        'Training and Enrichment',
        'Medication',
        'Vaccination',
        'Veterinary Follow-up',
      ];
      break;
    case 'Birds':
      recommendedList = [
        'Feeding',
        'Fresh Water',
        'Habitat Cleaning',
        'Training and Enrichment',
        'Grooming',
        'Medication',
        'Veterinary Follow-up',
      ];
      break;
    case 'Fish & Aquatic':
      recommendedList = [
        'Feeding',
        'Aquarium Maintenance',
        'Habitat Cleaning',
        'Medication',
        'Veterinary Follow-up',
        'General Care',
      ];
      break;
    case 'Rabbits':
    case 'Hamsters':
    case 'Other Small Mammals':
      recommendedList = [
        'Feeding',
        'Fresh Water',
        'Habitat Cleaning',
        'Grooming',
        'Exercise and Activity',
        'Training and Enrichment',
        'Medication',
        'Veterinary Follow-up',
      ];
      break;
    case 'Reptiles':
      recommendedList = [
        'Feeding',
        'Fresh Water',
        'Habitat Cleaning',
        'General Care',
        'Medication',
        'Veterinary Follow-up',
      ];
      break;
    default:
      recommendedList = [...CARE_TASK_CATEGORIES];
      break;
  }

  const recommendedSet = new Set(recommendedList);
  const other = CARE_TASK_CATEGORIES.filter((cat) => !recommendedSet.has(cat));
  return { recommended: recommendedList, other };
}

export function formatTimeDisplay(timeStr: string | null | undefined): string {
  if (!timeStr) return 'Anytime';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function toTimeInputValue(timeStr: string | null | undefined): string {
  if (!timeStr) return '';
  return timeStr.slice(0, 5);
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatRepeatSummary(schedule: CareScheduleItem): string {
  switch (schedule.repeatFrequency) {
    case 'daily':
      return 'Daily';
    case 'weekly': {
      const days = schedule.repeatRule?.weekdays;
      if (Array.isArray(days) && days.length > 0) {
        return `Weekly (${days.map((d) => WEEKDAY_SHORT[d] ?? '').join(', ')})`;
      }
      return 'Weekly';
    }
    case 'monthly': {
      const day = schedule.repeatRule?.dayOfMonth;
      return day ? `Monthly (Day ${day})` : 'Monthly';
    }
    case 'custom_interval': {
      const interval = schedule.repeatRule?.intervalDays ?? 2;
      return interval === 1 ? 'Daily' : `Every ${interval} days`;
    }
    case 'weekdays': {
      const days = schedule.repeatRule?.weekdays ?? [1, 2, 3, 4, 5];
      return days.map((d) => WEEKDAY_SHORT[d] ?? '').join(', ');
    }
    default:
      return schedule.repeatFrequency;
  }
}

export function addDaysClient(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getMonthGridDates(year: number, monthZeroBased: number): string[] {
  const firstDay = new Date(Date.UTC(year, monthZeroBased, 1));
  const startDow = firstDay.getUTCDay(); // 0=Sun..6=Sat
  const startOffset = -startDow;
  const cells: string[] = [];
  for (let i = 0; i < 42; i += 1) {
    const dt = new Date(Date.UTC(year, monthZeroBased, 1 + startOffset + i));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    cells.push(`${yy}-${mm}-${dd}`);
  }
  return cells;
}

export function getWeekDatesAround(anchorDateStr: string): string[] {
  const [y, m, d] = anchorDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const dow = dt.getUTCDay();
  const result: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    result.push(addDaysClient(anchorDateStr, i - dow));
  }
  return result;
}

export function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString(undefined, {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
