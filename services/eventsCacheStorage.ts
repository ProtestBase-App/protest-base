import AsyncStorage from '@react-native-async-storage/async-storage';
import { Event } from '@/types/event.types';
import { STORAGE_KEYS } from '@/constants/StorageConfig';
import { MAX_EVENT_LOOKBACK_MS } from '@/constants/EventConfig';
import { hasEventEnded } from '@/utils/eventStatus';
import { parseAsUTC } from '@/utils/eventFormatters';
import { logger } from '@/utils/logger';

const EVENTS_CACHE_KEY = STORAGE_KEYS.EVENTS_CACHE;

export const EVENTS_CACHE_SCHEMA_VERSION = 2;

const MAX_PERSISTED_EVENTS = 200;

const FALLBACK_EVENT_COUNTS = [MAX_PERSISTED_EVENTS, 100, 50] as const;

const MAX_PAYLOAD_BYTES = 1_500_000;

const MAX_HYDRATION_AGE_MS = 24 * 60 * 60 * 1000;

interface PersistedEventsCache {
  version: number;
  events: Event[];
  timestamp: number;
  etag?: string;
}

export interface PersistedEventsSnapshot {
  events: Event[];
  etag?: string;
}

function isPersistableEvent(value: unknown): value is Event {
  if (typeof value !== 'object' || value === null) return false;
  const event = value as Record<string, unknown>;
  return (
    typeof event.$id === 'string' &&
    typeof event.title === 'string' &&
    typeof event.start_time === 'string'
  );
}

export async function loadPersistedEvents(): Promise<PersistedEventsSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(EVENTS_CACHE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as PersistedEventsCache;
    if (!parsed || parsed.version !== EVENTS_CACHE_SCHEMA_VERSION) return null;
    if (typeof parsed.timestamp !== 'number') return null;
    if (Date.now() - parsed.timestamp > MAX_HYDRATION_AGE_MS) return null;
    if (!Array.isArray(parsed.events)) return null;

    const events = parsed.events.filter(isPersistableEvent);
    if (events.length === 0) return null;

    return { events, etag: typeof parsed.etag === 'string' ? parsed.etag : undefined };
  } catch (error) {
    logger.warn('[eventsCacheStorage] Failed to load persisted events', {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

export async function persistEvents(
  events: Event[],
  options?: { etag?: string; coversWindow?: boolean }
): Promise<void> {
  try {
    const now = new Date();
    const windowStartMs = now.getTime() - MAX_EVENT_LOOKBACK_MS;

    const inWindow = events
      .map((event) => ({
        startMs: parseAsUTC(event.start_time).getTime(),
        ended: hasEventEnded(event, now),
        event,
      }))
      .filter(({ startMs }) => startMs >= windowStartMs);

    const upcoming = inWindow.filter((entry) => !entry.ended).sort((a, b) => a.startMs - b.startMs);
    const ended = inWindow.filter((entry) => entry.ended).sort((a, b) => b.startMs - a.startMs);
    const ordered = [...upcoming, ...ended].map(({ event }) => event);

    if (upcoming.length === 0) return;

    for (const count of FALLBACK_EVENT_COUNTS) {
      const slice = ordered.slice(0, count);
      const complete = options?.coversWindow === true && slice.length === ordered.length;
      const payload: PersistedEventsCache = {
        version: EVENTS_CACHE_SCHEMA_VERSION,
        events: slice,
        timestamp: now.getTime(),
        ...(options?.etag && complete ? { etag: options.etag } : {}),
      };
      const serialized = JSON.stringify(payload);
      if (serialized.length > MAX_PAYLOAD_BYTES) continue;
      await AsyncStorage.setItem(EVENTS_CACHE_KEY, serialized);
      return;
    }

    logger.warn('[eventsCacheStorage] Snapshot too large to persist; skipped', {
      count: ordered.length,
    });
  } catch (error) {
    logger.warn('[eventsCacheStorage] Failed to persist events', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
