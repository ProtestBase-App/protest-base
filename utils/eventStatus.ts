import { parseAsUTC } from './eventFormatters';
import { DEFAULT_EVENT_DURATION_MS } from '@/constants/EventConfig';

export function getEffectiveEndTime(event: { start_time: string; end_time?: string }): Date {
  if (event.end_time) {
    return parseAsUTC(event.end_time);
  }
  const startTime = parseAsUTC(event.start_time);
  return new Date(startTime.getTime() + DEFAULT_EVENT_DURATION_MS);
}

export function isEventOngoing(
  event: { start_time: string; end_time?: string },
  now: Date = new Date()
): boolean {
  const effectiveEndTime = getEffectiveEndTime(event);
  return effectiveEndTime > now;
}

export function hasEventEnded(
  event: { start_time: string; end_time?: string },
  now: Date = new Date()
): boolean {
  return !isEventOngoing(event, now);
}

export function isEventActiveDuringDate(
  event: { start_time: string; end_time?: string },
  targetDate: Date
): boolean {
  const startTime = parseAsUTC(event.start_time);
  const effectiveEndTime = getEffectiveEndTime(event);

  const targetDayStart = new Date(targetDate);
  targetDayStart.setHours(0, 0, 0, 0);

  const targetDayEnd = new Date(targetDate);
  targetDayEnd.setHours(23, 59, 59, 999);

  return startTime <= targetDayEnd && effectiveEndTime >= targetDayStart;
}

export function isEventActiveDuringRange(
  event: { start_time: string; end_time?: string },
  rangeStart: Date,
  rangeEnd: Date
): boolean {
  const startTime = parseAsUTC(event.start_time);
  const effectiveEndTime = getEffectiveEndTime(event);

  return startTime <= rangeEnd && effectiveEndTime >= rangeStart;
}
