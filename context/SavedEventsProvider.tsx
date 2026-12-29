import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  ReactNode,
} from 'react';
import { useGlobalContext } from './GlobalProvider';
import {
  fetchSavedEntriesLocally,
  writeSavedEntriesLocally,
  addSavedEntryLocally,
  removeSavedIdLocally,
  SavedEntry,
} from '@/services/localStorageService';
import { Event, EventNotFoundError, getEventByIdBackend } from '@/services/event.service';
import { saveEventOnServer, unsaveEventOnServer } from '@/services/engagement.service';
import {
  requestNotificationPermissionsOnFirstSave,
  requestSavedDayReconcile,
} from '@/services/notifications.service';
import { logger } from '@/utils/logger';
import { getEffectiveEndTime } from '@/utils/eventStatus';
import { pruneStaleEntries, RETENTION_DAYS } from '@/utils/listCleanup';

const ENDS_AT_FALLBACK_MS = 365 * 24 * 60 * 60 * 1000;

function isEventNotFoundError(err: unknown): boolean {
  if (typeof EventNotFoundError === 'function' && err instanceof EventNotFoundError) {
    return true;
  }
  return (
    typeof err === 'object' &&
    err !== null &&
    (err as { code?: unknown }).code === 'EVENT_NOT_FOUND'
  );
}

interface SavedEventsContextType {
  savedEventIds: string[];
  saveEvent: (eventId: string, endsAt?: number) => Promise<number | null>;
  unsaveEvent: (eventId: string) => Promise<number | null>;
  isSaved: (eventId: string) => boolean;
  loading: boolean;
}

const SavedEventsContext = createContext<SavedEventsContextType | undefined>(undefined);

export function SavedEventsProvider({ children }: { children: ReactNode }) {
  const {
    eventsCache,
    eventsLoading,
    upsertEventInCache,
    userLanguage,
    isLogged,
    localDataGeneration,
  } = useGlobalContext();
  const [savedEventIds, setSavedEventIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const inFlightHydrationRef = useRef<Set<string>>(new Set());
  const knownMissingRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const initialize = async () => {
      try {
        setLoading(true);
        const entries = await fetchSavedEntriesLocally();
        const { kept, removedCount } = pruneStaleEntries(entries, RETENTION_DAYS);
        if (removedCount > 0) {
          try {
            await writeSavedEntriesLocally(kept);
          } catch (writeError) {
            logger.warn('[SavedEvents] Failed to persist pruned entries', {
              error: writeError instanceof Error ? writeError.message : String(writeError),
            });
          }
        }
        if (isMounted) {
          setSavedEventIds(kept.map((e) => e.id));
        }
      } catch (error) {
        logger.error('Failed to initialize saved events:', { error });
        if (isMounted) {
          setSavedEventIds([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void initialize();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (eventsLoading) return;
    if (savedEventIds.length === 0) return;

    const missingIds = savedEventIds.filter(
      (id) =>
        !eventsCache[id] &&
        !inFlightHydrationRef.current.has(id) &&
        !knownMissingRef.current.has(id)
    );

    if (missingIds.length === 0) return;

    for (const id of missingIds) {
      inFlightHydrationRef.current.add(id);
      getEventByIdBackend(id)
        .then((event) => {
          if (!isMountedRef.current) return;
          upsertEventInCache(event);
        })
        .catch(async (error: unknown) => {
          if (isEventNotFoundError(error)) {
            knownMissingRef.current.add(id);
            try {
              await removeSavedIdLocally(id);
            } catch (removeError) {
              logger.warn('[SavedEvents] failed to drop missing saved entry', {
                eventId: id,
                error: removeError instanceof Error ? removeError.message : String(removeError),
              });
            }
            if (!isMountedRef.current) return;
            setSavedEventIds((prev) => prev.filter((existing) => existing !== id));
          } else {
            logger.warn('[SavedEvents] hydration fetch failed', {
              eventId: id,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        })
        .finally(() => {
          inFlightHydrationRef.current.delete(id);
        });
    }
  }, [savedEventIds, eventsCache, eventsLoading, upsertEventInCache]);

  const generationRef = useRef(localDataGeneration);
  useEffect(() => {
    if (generationRef.current === localDataGeneration) return;
    generationRef.current = localDataGeneration;
    fetchSavedEntriesLocally()
      .then((entries) => {
        if (!isMountedRef.current) return;
        setSavedEventIds(entries.map((e) => e.id));
      })
      .catch((error) => {
        logger.warn('[SavedEvents] reload after a wipe failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
  }, [localDataGeneration]);

  const wasLoggedRef = useRef(false);
  useEffect(() => {
    const wasLogged = wasLoggedRef.current;
    wasLoggedRef.current = isLogged;
    if (!wasLogged || isLogged) return;
    fetchSavedEntriesLocally()
      .then((entries) => {
        if (!isMountedRef.current) return;
        setSavedEventIds(entries.map((e) => e.id));
      })
      .catch((error) => {
        logger.warn('[SavedEvents] post-logout reload failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
  }, [isLogged]);

  useEffect(() => {
    if (loading || eventsLoading) return;
    requestSavedDayReconcile({ savedEventIds, eventsCache, language: userLanguage });
  }, [savedEventIds, eventsCache, eventsLoading, loading, userLanguage]);

  const saveEvent = useCallback(
    async (eventId: string, endsAtArg?: number): Promise<number | null> => {
      const cachedEvent = eventsCache[eventId] as Event | undefined;
      const resolvedEndsAt =
        endsAtArg ??
        (cachedEvent
          ? getEffectiveEndTime(cachedEvent).getTime()
          : Date.now() + ENDS_AT_FALLBACK_MS);

      setSavedEventIds((prev) => (prev.includes(eventId) ? prev : [...prev, eventId]));
      try {
        await addSavedEntryLocally({ id: eventId, endsAt: resolvedEndsAt });
      } catch (error) {
        logger.error('Failed to persist saved event:', { error });
        const current = await fetchSavedEntriesLocally();
        setSavedEventIds(current.map((e) => e.id));
      }

      void requestNotificationPermissionsOnFirstSave();

      try {
        return await saveEventOnServer(eventId);
      } catch (error) {
        logger.warn('[SavedEvents] server save_count bump failed', {
          eventId,
          error: error instanceof Error ? error.message : String(error),
        });
        return null;
      }
    },
    [eventsCache]
  );

  const unsaveEvent = useCallback(async (eventId: string): Promise<number | null> => {
    setSavedEventIds((prev) => prev.filter((id) => id !== eventId));
    try {
      await removeSavedIdLocally(eventId);
    } catch (error) {
      logger.error('Failed to persist unsaved event:', { error });
      const current = await fetchSavedEntriesLocally();
      setSavedEventIds(current.map((e: SavedEntry) => e.id));
    }

    try {
      return await unsaveEventOnServer(eventId);
    } catch (error) {
      logger.warn('[SavedEvents] server save_count decrement failed', {
        eventId,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }, []);

  const isSaved = useCallback(
    (eventId: string): boolean => savedEventIds.includes(eventId),
    [savedEventIds]
  );

  const contextValue = useMemo(
    () => ({ savedEventIds, saveEvent, unsaveEvent, isSaved, loading }),
    [savedEventIds, saveEvent, unsaveEvent, isSaved, loading]
  );

  return <SavedEventsContext.Provider value={contextValue}>{children}</SavedEventsContext.Provider>;
}

export function useSavedEvents(): SavedEventsContextType {
  const context = useContext(SavedEventsContext);
  if (context === undefined) {
    throw new Error('useSavedEvents must be used within a SavedEventsProvider');
  }
  return context;
}
