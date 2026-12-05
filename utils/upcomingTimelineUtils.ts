import { Event } from '@/types/event.types';
import { dateKeyToDate } from '@/utils/calendarTabUtils';
import { getEventDateKeyInBelgium } from '@/utils/calendarUtils';
import { parseAsUTC } from '@/utils/eventFormatters';
import { getEffectiveEndTime } from '@/utils/eventStatus';
import { compareStrings } from '@/utils/compareStrings';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface UpcomingSplit {
  ongoing: Event[];
  nextUp: Event[];
  rest: Event[];
}

export function isStartedAndOngoing(event: Event, now: Date): boolean {
  if (!event.start_time) return false;
  return parseAsUTC(event.start_time) <= now && getEffectiveEndTime(event) > now;
}

export function splitUpcomingEvents(events: Event[], now: Date): UpcomingSplit {
  const seen = new Set<string>();
  const ongoing: Event[] = [];
  const future: Event[] = [];

  for (const event of events) {
    if (!event.start_time || seen.has(event.$id)) continue;
    seen.add(event.$id);
    if (getEffectiveEndTime(event) <= now) continue;
    if (parseAsUTC(event.start_time) <= now) {
      ongoing.push(event);
    } else {
      future.push(event);
    }
  }

  const byStart = (a: Event, b: Event) =>
    parseAsUTC(a.start_time).getTime() - parseAsUTC(b.start_time).getTime();
  ongoing.sort(byStart);
  future.sort(byStart);

  if (future.length === 0) {
    return { ongoing, nextUp: [], rest: [] };
  }

  const firstStartMinute = Math.floor(parseAsUTC(future[0].start_time).getTime() / 60000);
  const nextUp = future.filter(
    (event) => Math.floor(parseAsUTC(event.start_time).getTime() / 60000) === firstStartMinute
  );

  return { ongoing, nextUp, rest: future.slice(nextUp.length) };
}

export interface UpcomingSectionRow {
  event: Event;
  ongoing: boolean;
}

export interface UpcomingSection {
  dayKey: string;
  isToday: boolean;
  data: UpcomingSectionRow[];
}

export function buildUpcomingSections(
  ongoing: Event[],
  rest: Event[],
  todayKey: string
): UpcomingSection[] {
  const byDay = new Map<string, UpcomingSectionRow[]>();

  if (ongoing.length > 0) {
    byDay.set(
      todayKey,
      ongoing.map((event) => ({ event, ongoing: true }))
    );
  }

  for (const event of rest) {
    const dayKey = getEventDateKeyInBelgium(event.start_time);
    const rows = byDay.get(dayKey) ?? [];
    rows.push({ event, ongoing: false });
    byDay.set(dayKey, rows);
  }

  return [...byDay.keys()].sort(compareStrings).map((dayKey) => ({
    dayKey,
    isToday: dayKey === todayKey,
    data: byDay.get(dayKey)!,
  }));
}

export function formatGroupDateLabel(dayKey: string, locale: string): string {
  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };
  return new Intl.DateTimeFormat(localeMap[locale] || 'en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
  }).format(dateKeyToDate(dayKey));
}

export interface StartsIn {
  unit: 'minutes' | 'hours' | 'days';
  value: number;
}

export function getStartsIn(startTime: string, now: Date): StartsIn {
  const diffMs = Math.max(parseAsUTC(startTime).getTime() - now.getTime(), 0);
  const minutes = Math.max(Math.ceil(diffMs / 60000), 1);
  if (minutes < 60) return { unit: 'minutes', value: minutes };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { unit: 'hours', value: hours };
  return { unit: 'days', value: Math.max(Math.round(hours / 24), 1) };
}

export interface OngoingDayProgress {
  dayIndex: number;
  totalDays: number;
}

export function getOngoingDayProgress(event: Event, todayKey: string): OngoingDayProgress {
  const startKey = getEventDateKeyInBelgium(event.start_time);
  const endKey = event.end_time ? getEventDateKeyInBelgium(event.end_time) : startKey;

  const startDate = dateKeyToDate(startKey);
  const spanDays = Math.round((dateKeyToDate(endKey).getTime() - startDate.getTime()) / DAY_MS) + 1;
  const totalDays = Number.isFinite(spanDays) && spanDays > 1 ? spanDays : 1;

  const todayOffset =
    Math.round((dateKeyToDate(todayKey).getTime() - startDate.getTime()) / DAY_MS) + 1;
  const dayIndex = Math.min(Math.max(todayOffset, 1), totalDays);

  return { dayIndex, totalDays };
}
