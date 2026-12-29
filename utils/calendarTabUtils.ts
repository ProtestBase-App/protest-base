import { Event } from '@/types/event.types';
import { getEventDateKeyInBelgium } from '@/utils/calendarUtils';
import { parseAsUTC } from '@/utils/eventFormatters';
import { matchesLocationFilter, type LocationMatch } from '@/utils/locationFilterOptions';

export interface CalendarFilters {
  categories: string[];
  locations: string[];
  organizations: string[];
  savedOnly: boolean;
  helpNeeded: boolean;
}

export const DEFAULT_CALENDAR_FILTERS: CalendarFilters = {
  categories: [],
  locations: [],
  organizations: [],
  savedOnly: false,
  helpNeeded: false,
};

export function countActiveCalendarFilters(filters: CalendarFilters): number {
  return (
    (filters.categories.length > 0 ? 1 : 0) +
    filters.locations.length +
    filters.organizations.length +
    (filters.savedOnly ? 1 : 0) +
    (filters.helpNeeded ? 1 : 0)
  );
}

export function hasActiveCalendarFilters(filters: CalendarFilters): boolean {
  return countActiveCalendarFilters(filters) > 0;
}

export interface CalendarFilterContext {
  isSaved: (eventId: string) => boolean;
  locationMatch: LocationMatch | null;
}

export function matchesCalendarFilters(
  event: Event,
  filters: CalendarFilters,
  context: CalendarFilterContext
): boolean {
  if (filters.categories.length > 0) {
    const eventCategories = event.categories ?? [];
    if (!eventCategories.some((category) => filters.categories.includes(category))) {
      return false;
    }
  }

  if (context.locationMatch && !matchesLocationFilter(event, context.locationMatch)) {
    return false;
  }

  if (filters.organizations.length > 0) {
    const ownerShown = event.owner_organizer_role !== null;
    if (
      !ownerShown ||
      !event.organization_id ||
      !filters.organizations.includes(event.organization_id)
    ) {
      return false;
    }
  }

  if (filters.savedOnly && !context.isSaved(event.$id)) return false;

  if (filters.helpNeeded && event.help_needed !== true) return false;

  return true;
}

export interface CalendarDayEntry {
  event: Event;
  dayIndex: number;
  totalDays: number;
}

export type EventsByDay = Record<string, CalendarDayEntry[]>;

const MAX_MULTI_DAY_SPAN = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

export function dateKeyToDate(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function dateToKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function expandEventsByDay(events: Event[]): EventsByDay {
  const byDay: EventsByDay = {};

  for (const event of events) {
    if (!event.start_time) continue;

    const startKey = getEventDateKeyInBelgium(event.start_time);
    const endKey = event.end_time ? getEventDateKeyInBelgium(event.end_time) : startKey;

    const startDate = dateKeyToDate(startKey);
    const endDate = dateKeyToDate(endKey);

    let spanDays = Math.round((endDate.getTime() - startDate.getTime()) / DAY_MS) + 1;
    if (!Number.isFinite(spanDays) || spanDays < 1) spanDays = 1;
    if (spanDays > MAX_MULTI_DAY_SPAN) spanDays = MAX_MULTI_DAY_SPAN;

    for (let index = 0; index < spanDays; index++) {
      const dayDate = new Date(startDate);
      dayDate.setDate(startDate.getDate() + index);
      const dayKey = dateToKey(dayDate);
      (byDay[dayKey] = byDay[dayKey] ?? []).push({
        event,
        dayIndex: index + 1,
        totalDays: spanDays,
      });
    }
  }

  for (const entries of Object.values(byDay)) {
    entries.sort(
      (a, b) => parseAsUTC(a.event.start_time).getTime() - parseAsUTC(b.event.start_time).getTime()
    );
  }

  return byDay;
}

export function isEventInProgress(event: Event, todayKey: string): boolean {
  if (!event.start_time) return false;
  const startKey = getEventDateKeyInBelgium(event.start_time);
  const endKey = event.end_time ? getEventDateKeyInBelgium(event.end_time) : startKey;
  if (event.all_day === true) return startKey <= todayKey && endKey >= todayKey;
  return startKey < todayKey && endKey >= todayKey;
}

export function findNextEventDayKey(
  byDay: EventsByDay,
  fromKey: string,
  inclusive = false
): string | null {
  let next: string | null = null;
  for (const key of Object.keys(byDay)) {
    if (byDay[key].length === 0) continue;
    if (inclusive ? key < fromKey : key <= fromKey) continue;
    if (next === null || key < next) next = key;
  }
  return next;
}

export function countUpcomingCalendarMatches(
  events: Event[],
  filters: CalendarFilters,
  context: CalendarFilterContext,
  todayKey: string
): number {
  let count = 0;
  for (const event of events) {
    if (!event.start_time) continue;
    const endKey = event.end_time
      ? getEventDateKeyInBelgium(event.end_time)
      : getEventDateKeyInBelgium(event.start_time);
    if (endKey < todayKey) continue;
    if (matchesCalendarFilters(event, filters, context)) count++;
  }
  return count;
}

export function formatCompactCount(count: number, locale: string): string {
  if (count < 1000) return String(count);
  const compact = (count / 1000).toFixed(1).replace(/\.0$/, '');
  if (locale === 'en') return `${compact}k`;
  return `${compact.replace('.', ',')} k`;
}
