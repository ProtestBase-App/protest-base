import { Event } from '@/types/event.types';
import { DEFAULT_EVENT_DURATION_MS } from '@/constants/EventConfig';
import { WEATHER_HORIZON_DAYS, WEATHER_NO_LOCATION_SENTINEL } from '@/constants/WeatherConfig';
import { getEventDateKeyInBelgium } from '@/utils/calendarUtils';
import { parseAsUTC } from '@/utils/eventFormatters';
import { addDaysToDateKey, hasMapCoordinates } from '@/utils/mapTabUtils';

const SENTINEL_TOLERANCE = 1e-6;

type WeatherLocationFields = Pick<Event, 'geocod_status' | 'geocod_lat' | 'geocod_lng'>;
type WeatherWindowFields = Pick<Event, 'start_time' | 'end_time'>;
type WeatherEligibilityFields = Pick<Event, 'status'> & WeatherWindowFields & WeatherLocationFields;

export function hasUsableWeatherLocation(event: WeatherLocationFields): boolean {
  if (event.geocod_status !== 'OK' || !hasMapCoordinates(event)) return false;
  const isSentinel =
    Math.abs(event.geocod_lat - WEATHER_NO_LOCATION_SENTINEL.lat) < SENTINEL_TOLERANCE &&
    Math.abs(event.geocod_lng - WEATHER_NO_LOCATION_SENTINEL.lng) < SENTINEL_TOLERANCE;
  return !isSentinel;
}

function effectiveEnd(start: Date, endTime: string | null | undefined): Date {
  const end = endTime ? parseAsUTC(endTime) : null;
  return end && end.getTime() > start.getTime()
    ? end
    : new Date(start.getTime() + DEFAULT_EVENT_DURATION_MS);
}

export function getWeatherFingerprint(event: WeatherWindowFields & WeatherLocationFields): string {
  return [
    event.start_time,
    event.end_time ?? '',
    event.geocod_lat ?? '',
    event.geocod_lng ?? '',
  ].join('|');
}

export function isWeatherEligible(
  event: WeatherEligibilityFields,
  todayKey: string,
  now: Date
): boolean {
  if ((event.status ?? 'active') !== 'active') return false;
  if (!event.start_time) return false;
  const start = parseAsUTC(event.start_time);
  if (Number.isNaN(start.getTime())) return false;
  if (effectiveEnd(start, event.end_time).getTime() <= now.getTime()) return false;
  if (!hasUsableWeatherLocation(event)) return false;
  return (
    getEventDateKeyInBelgium(event.start_time) <= addDaysToDateKey(todayKey, WEATHER_HORIZON_DAYS)
  );
}
