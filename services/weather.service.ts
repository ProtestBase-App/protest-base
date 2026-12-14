import api from '@/services/api';
import { logger } from '@/utils/logger';
import { isNetworkError } from '@/utils/networkError';
import {
  EventWeather,
  WeatherCondition,
  WeatherConfidence,
  WeatherDay,
} from '@/types/weather.types';
import { WEATHER_MEMORY_TTL_MS } from '@/constants/WeatherConfig';

export interface GetEventWeatherOptions {
  force?: boolean;
  cacheOnly?: boolean;
  fingerprint?: string;
}

interface CacheEntry {
  weather: EventWeather | null;
  fetchedAt: number;
  fingerprint: string;
}

const weatherCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<EventWeather | null>>();

const CONDITIONS: readonly string[] = [
  'clear',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'thunder',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isInstant = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));

const numberOrNull = (value: unknown): number | null => (isFiniteNumber(value) ? value : null);
const instantOrNull = (value: unknown): string | null => (isInstant(value) ? value : null);

const asCondition = (value: unknown): WeatherCondition | null =>
  typeof value === 'string' && CONDITIONS.includes(value) ? (value as WeatherCondition) : null;
const asConfidence = (value: unknown): WeatherConfidence => (value === 'high' ? 'high' : 'medium');

function toWeatherDay(raw: unknown): WeatherDay | null {
  if (
    !isRecord(raw) ||
    !isInstant(raw.window_start) ||
    !isInstant(raw.window_end) ||
    !isFiniteNumber(raw.temp_min) ||
    !isFiniteNumber(raw.temp_max)
  ) {
    return null;
  }
  return {
    date: typeof raw.date === 'string' ? raw.date : raw.window_start.slice(0, 10),
    window_start: raw.window_start,
    window_end: raw.window_end,
    confidence: asConfidence(raw.confidence),
    condition: asCondition(raw.condition),
    is_night: raw.is_night === true,
    temp_min: raw.temp_min,
    temp_max: raw.temp_max,
    feels_min: numberOrNull(raw.feels_min),
    feels_max: numberOrNull(raw.feels_max),
    precip_probability_max: numberOrNull(raw.precip_probability_max),
    precip_mm: numberOrNull(raw.precip_mm),
    gust_max_kmh: numberOrNull(raw.gust_max_kmh),
    uv_max: numberOrNull(raw.uv_max),
    sunrise: instantOrNull(raw.sunrise),
    sunset: instantOrNull(raw.sunset),
  };
}

type Normalized = { ok: true; weather: EventWeather | null } | { ok: false; reason: string };

function normalizeEventWeather(body: unknown): Normalized {
  if (!isRecord(body) || body.success !== true || !isRecord(body.data)) {
    return { ok: false, reason: 'envelope' };
  }
  const data = body.data;
  if (typeof data.status !== 'string' || !Array.isArray(data.days)) {
    return { ok: false, reason: 'shape' };
  }
  if (data.status !== 'available') return { ok: true, weather: null };

  const day = toWeatherDay(data.days[0]);
  if (!day) return { ok: false, reason: 'day' };

  return {
    ok: true,
    weather: {
      status: 'available',
      reason: null,
      available_from: null,
      generated_at: instantOrNull(data.generated_at),
      stale: data.stale === true,
      attribution: 'open-meteo',
      days: [day],
    },
  };
}

function logFailure(eventId: string, error: unknown): void {
  const failed = error as {
    isRateLimited?: boolean;
    message?: string;
    response?: { status?: number; data?: { code?: string } };
  };
  if (failed?.isRateLimited === true) {
    logger.info('[Weather] Rate limited; forecast hidden', { eventId });
    return;
  }
  const status = failed?.response?.status;
  const code = failed?.response?.data?.code;
  if (status === 404 || status === 503) {
    logger.info('[Weather] Forecast not available', { eventId, status, code });
    return;
  }
  if (isNetworkError(error)) {
    logger.info('[Weather] Network unavailable; forecast hidden', { eventId });
    return;
  }
  logger.warn('[Weather] Forecast request failed', {
    eventId,
    status,
    code,
    message: failed?.message,
  });
}

async function fetchEventWeather(
  eventId: string,
  fingerprint: string,
  fallback: EventWeather | null
): Promise<EventWeather | null> {
  try {
    const response = await api.get<unknown>(`/events/${encodeURIComponent(eventId)}/weather`, {
      skipAuth: true,
    });
    const normalized = normalizeEventWeather(response.data);
    if (!normalized.ok) {
      logger.warn('[Weather] Unexpected response shape', { eventId, reason: normalized.reason });
      return fallback;
    }
    weatherCache.set(eventId, { weather: normalized.weather, fetchedAt: Date.now(), fingerprint });
    return normalized.weather;
  } catch (error) {
    logFailure(eventId, error);
    return fallback;
  }
}

export async function getEventWeather(
  eventId: string,
  options: GetEventWeatherOptions = {}
): Promise<EventWeather | null> {
  const fingerprint = options.fingerprint ?? '';
  const cached = weatherCache.get(eventId);
  const usable = cached && cached.fingerprint === fingerprint ? cached : undefined;
  const key = `${eventId}|${fingerprint}`;

  if (options.cacheOnly) return inFlight.get(key) ?? usable?.weather ?? null;
  if (usable && !options.force && Date.now() - usable.fetchedAt < WEATHER_MEMORY_TTL_MS) {
    return usable.weather;
  }

  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = fetchEventWeather(eventId, fingerprint, usable?.weather ?? null).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, request);
  return request;
}

export function clearEventWeatherCache(): void {
  weatherCache.clear();
  inFlight.clear();
}
