import { EVENT_TIMEZONE, parseAsUTC } from '@/utils/eventFormatters';

export interface CalendarDay {
  date: Date;
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isPast: boolean;
  dateKey: string;
}

export interface CalendarWeek {
  weekNumber: number;
  days: CalendarDay[];
}

export function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function belgiumDateKey(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function getTodayDateKeyInBelgium(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: EVENT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function generateCalendarGrid(year: number, month: number): CalendarWeek[] {
  const todayKey = getTodayDateKeyInBelgium();
  const firstOfMonth = new Date(year, month, 1);

  let dayOfWeek = firstOfMonth.getDay();
  const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

  const startDate = new Date(year, month, 1 - mondayOffset);

  const weeks: CalendarWeek[] = [];

  for (let week = 0; week < 6; week++) {
    const days: CalendarDay[] = [];
    for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
      const cellDate = new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        startDate.getDate() + week * 7 + dayIdx
      );

      const dateKey = belgiumDateKey(
        cellDate.getFullYear(),
        cellDate.getMonth(),
        cellDate.getDate()
      );
      days.push({
        date: cellDate,
        day: cellDate.getDate(),
        isCurrentMonth: cellDate.getMonth() === month && cellDate.getFullYear() === year,
        isToday: dateKey === todayKey,
        isPast: dateKey < todayKey,
        dateKey,
      });
    }

    weeks.push({
      weekNumber: getISOWeekNumber(days[0].date),
      days,
    });
  }

  return weeks;
}

export function getEventDateKeyInBelgium(startTime: string): string {
  const date = parseAsUTC(startTime);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: EVENT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function buildEventDateSet(events: { start_time: string }[]): Set<string> {
  const dateSet = new Set<string>();
  for (const event of events) {
    dateSet.add(getEventDateKeyInBelgium(event.start_time));
  }
  return dateSet;
}

export function getDayHeaders(locale: string): string[] {
  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };
  const resolvedLocale = localeMap[locale] || 'en-US';
  const monday = new Date(2026, 0, 5);
  const headers: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const name = d.toLocaleDateString(resolvedLocale, { weekday: 'narrow' });
    headers.push(name.toUpperCase());
  }
  return headers;
}

export function getMonthName(month: number, locale: string): string {
  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };
  const resolvedLocale = localeMap[locale] || 'en-US';
  const date = new Date(2000, month, 1);
  const name = date.toLocaleDateString(resolvedLocale, { month: 'long' });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function formatDayHeader(date: Date, locale: string): string {
  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };
  const resolvedLocale = localeMap[locale] || 'en-US';
  const dayName = date.toLocaleDateString(resolvedLocale, { weekday: 'long' });
  const capitalizedDayName = dayName.charAt(0).toUpperCase() + dayName.slice(1);
  return `${capitalizedDayName} ${date.getDate()}`;
}
