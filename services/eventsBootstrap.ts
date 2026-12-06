import { getEventsBackend } from '@/services/event.service';
import { apiPrefixReady, hasKnownApiPrefix } from '@/services/api';
import { loadPersistedEvents, PersistedEventsSnapshot } from '@/services/eventsCacheStorage';
import { API_LIMITS } from '@/constants/ApiConfig';
import { MAX_EVENT_LOOKBACK_MS } from '@/constants/EventConfig';
import { Event } from '@/types/event.types';
import { logger } from '@/utils/logger';

const CACHE_FETCH_TIMEOUT_MS = 30000;

export interface CacheableEventsFetch {
  events: Event[];
  lookbackDate: string;
  truncated: boolean;
  notModified: boolean;
  etag?: string;
}

export async function fetchAllCacheableEvents(ifNoneMatch?: string): Promise<CacheableEventsFetch> {
  const lookbackDate = new Date(Date.now() - MAX_EVENT_LOOKBACK_MS).toISOString();

  const result = await getEventsBackend(
    {
      startDate: lookbackDate,
      limit: API_LIMITS.EVENTS_MAX,
      offset: 0,
      includeEnded: true,
    },
    {
      timeout: CACHE_FETCH_TIMEOUT_MS,
      skipAuth: true,
      ...(ifNoneMatch ? { ifNoneMatch } : {}),
    }
  );

  if (result.notModified) {
    return { events: [], lookbackDate, truncated: false, notModified: true, etag: result.etag };
  }

  const truncated = result.total > result.events.length;
  if (truncated) {
    logger.warn('[EventsBootstrap] Events cache truncated at fetch ceiling', {
      fetched: result.events.length,
      total: result.total,
    });
  }

  return {
    events: result.events,
    lookbackDate,
    truncated,
    notModified: false,
    etag: result.etag,
  };
}

export interface EventsFetch {
  snapshot: Promise<PersistedEventsSnapshot | null>;
  result: Promise<CacheableEventsFetch>;
  speculative: boolean;
}

let pending: EventsFetch | null = null;
let claimed = false;

function createEventsFetch(speculative: boolean): EventsFetch {
  const snapshot = loadPersistedEvents();
  const result = snapshot.then((persisted) => fetchAllCacheableEvents(persisted?.etag));
  result.catch(() => {});
  return { snapshot, result, speculative };
}

export function startEventsPrefetch(): void {
  if (pending || claimed) return;

  if (!hasKnownApiPrefix()) {
    logger.debug('[EventsBootstrap] API prefix not known yet; leaving the fetch to GlobalProvider');
    return;
  }

  logger.debug('[EventsBootstrap] Prefetching the events window ahead of the startup gates');
  pending = createEventsFetch(true);
}

export function claimEventsFetch(): EventsFetch {
  claimed = true;
  const fetch = pending ?? createEventsFetch(false);
  pending = null;
  return fetch;
}
