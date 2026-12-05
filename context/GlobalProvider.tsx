import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
  ReactNode,
} from 'react';
import { getLocales } from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCurrentUser, getCurrentUserSessions } from '@/services/auth.service';
import { fetchEventCounts, EventCounts } from '@/services/event.service';
import { persistEvents } from '@/services/eventsCacheStorage';
import {
  claimEventsFetch,
  fetchAllCacheableEvents,
  CacheableEventsFetch,
} from '@/services/eventsBootstrap';
import * as SecureStore from 'expo-secure-store';
import { setTokenExpirationCallback, type SessionEndReason } from '@/services/api';
import { deleteSessionKey } from '@/services/sessionKey';
import { Routes } from '@/constants/Routes';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { logger } from '@/utils/logger';
import { User } from '@/types/auth.types';
import { Event } from '@/types/event.types';
import { t } from '@/utils/i18n';
import { SECURE_STORE_KEYS, STORAGE_KEYS } from '@/constants/StorageConfig';
import { isNetworkError } from '@/utils/networkError';
import { claimLocalData, clearAllUserData } from '@/services/localStorageService';
import { parseAsUTC } from '@/utils/eventFormatters';

type EventsCacheSource = 'empty' | 'hydrated' | 'fresh';

function toEventsMap(events: Event[]): Record<string, Event> {
  const map: Record<string, Event> = {};
  events.forEach((event) => {
    map[event.$id] = event;
  });
  return map;
}

function applyFreshEvents(
  prev: Record<string, Event>,
  fetched: Event[],
  lookbackDate: string,
  truncated: boolean
): Record<string, Event> {
  const next = toEventsMap(fetched);
  const lookbackMs = parseAsUTC(lookbackDate).getTime();
  const horizonMs =
    truncated && fetched.length > 0
      ? Math.max(...fetched.map((event) => parseAsUTC(event.start_time).getTime()))
      : Number.POSITIVE_INFINITY;

  for (const [id, event] of Object.entries(prev)) {
    if (id in next) continue;
    const startMs = parseAsUTC(event.start_time).getTime();
    if (startMs < lookbackMs || startMs > horizonMs) {
      next[id] = event;
    }
  }
  return next;
}

export interface GlobalContextValue {
  isLogged: boolean;
  setIsLogged: (value: boolean) => void;
  user: User | null;
  setUser: (user: User | null) => void;
  loading: boolean;
  setLoading: (value: boolean) => void;

  userLanguage: string;

  eventsCache: Record<string, Event>;
  eventsLoading: boolean;
  refetchEvents: () => Promise<void>;
  upsertEventInCache: (event: Event) => void;
  removeEventFromCache: (eventId: string) => void;

  userEventCounts: EventCounts | null;
  userEventCountsLoading: boolean;
  refreshUserEventCounts: (organizationIds?: string[]) => Promise<void>;

  clearAuthState: () => Promise<void>;
  localDataGeneration: number;

  connectionError: boolean;
  retryConnection: () => Promise<void>;
}

interface GlobalProviderProps {
  children: ReactNode;
}

const GlobalContext = createContext<GlobalContextValue | undefined>(undefined);

const USER_EVENT_COUNTS_KEY = STORAGE_KEYS.USER_EVENT_COUNTS;

export const useGlobalContext = (): GlobalContextValue => {
  const context = useContext(GlobalContext);
  if (!context) {
    throw new Error('useGlobalContext must be used within a GlobalProvider');
  }
  return context;
};

const GlobalProvider: React.FC<GlobalProviderProps> = ({ children }) => {
  const [isLogged, setIsLogged] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [localDataGeneration, setLocalDataGeneration] = useState(0);
  const [loading, setLoading] = useState<boolean>(true);

  const [connectionError, setConnectionError] = useState<boolean>(false);

  const [eventsCache, setEventsCache] = useState<Record<string, Event>>({});
  const [eventsLoading, setEventsLoading] = useState<boolean>(false);

  const cacheSourceRef = useRef<EventsCacheSource>('empty');

  const cacheMirrorsSnapshotRef = useRef(false);

  const windowTruncatedRef = useRef(true);

  const etagRef = useRef<string | undefined>(undefined);

  const [userEventCounts, setUserEventCounts] = useState<EventCounts | null>(null);
  const [userEventCountsLoading, setUserEventCountsLoading] = useState<boolean>(false);

  const supportedLanguages = ['en', 'fr', 'nl'];
  const localeCode = getLocales()[0]?.languageCode;
  const userLanguage = localeCode && supportedLanguages.includes(localeCode) ? localeCode : 'en';

  const resetAuthMemoryState = useCallback((): void => {
    setIsLogged(false);
    setUser(null);
    setUserEventCounts(null);
  }, []);

  const resetAuthState = useCallback(async (): Promise<void> => {
    try {
      await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.ACCESS_TOKEN);
      await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.REFRESH_TOKEN);
      await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.SESSION_ID);
    } catch (error) {
      logger.error('Failed to clear auth tokens from storage:', { error });
    }
    resetAuthMemoryState();
  }, [resetAuthMemoryState]);

  const clearAuthState = useCallback(async (): Promise<void> => {
    try {
      await clearAllUserData();
    } catch (error) {
      logger.error('Failed to clear user data from storage:', { error });
    }
    setLocalDataGeneration((generation) => generation + 1);
    await deleteSessionKey();
    await resetAuthState();
  }, [resetAuthState]);

  const userId = user?.$id;
  useEffect(() => {
    if (!userId) return;
    claimLocalData(userId)
      .then((wiped) => {
        if (wiped) setLocalDataGeneration((generation) => generation + 1);
      })
      .catch((error) => {
        logger.warn('[GlobalProvider] Claiming the local user data failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
  }, [userId]);

  const refreshUserEventCounts = useCallback(async (organizationIds?: string[]): Promise<void> => {
    try {
      if (!organizationIds || organizationIds.length === 0) {
        const zeroCounts: EventCounts = { upcoming: 0, past: 0, draft: 0 };
        setUserEventCounts(zeroCounts);
        await AsyncStorage.setItem(USER_EVENT_COUNTS_KEY, JSON.stringify(zeroCounts));
        return;
      }

      setUserEventCountsLoading(true);
      const counts = await fetchEventCounts(organizationIds);
      setUserEventCounts(counts);

      await AsyncStorage.setItem(USER_EVENT_COUNTS_KEY, JSON.stringify(counts));
    } catch (error) {
      logger.error('Failed to refresh user event counts:', { error });
    } finally {
      setUserEventCountsLoading(false);
    }
  }, []);

  const validateUserSession = useCallback(async (): Promise<void> => {
    logger.debug('[GlobalProvider] Validating user session...');
    try {
      const accessToken = await SecureStore.getItemAsync(SECURE_STORE_KEYS.ACCESS_TOKEN);
      if (!accessToken) {
        logger.debug('[GlobalProvider] No access token — guest session');
        await resetAuthState();
        return;
      }

      const storedSessionId = await SecureStore.getItemAsync(SECURE_STORE_KEYS.SESSION_ID);
      if (!storedSessionId) {
        await resetAuthState();
        return;
      }

      const currentUser = await getCurrentUser();
      if (!currentUser) {
        await clearAuthState();
        return;
      }

      const sessions = await getCurrentUserSessions();
      if (!sessions?.session) {
        await clearAuthState();
        return;
      }

      const isValidSession = sessions.session.some(
        (session) => session.userId === currentUser.$id && session.$id === storedSessionId
      );

      if (isValidSession) {
        setIsLogged(true);
        setUser(currentUser);
        logger.info('[GlobalProvider] User logged in', { userId: currentUser.$id });

        try {
          const cachedCounts = await AsyncStorage.getItem(USER_EVENT_COUNTS_KEY);
          if (cachedCounts) {
            setUserEventCounts(JSON.parse(cachedCounts) as EventCounts);
          }
        } catch (error) {
          logger.error('Failed to load cached event counts:', { error });
        }
      } else {
        await clearAuthState();
      }
    } catch (error) {
      logger.error('[GlobalProvider] Session validation failed', { error });
      if (isNetworkError(error)) {
        setConnectionError(true);
      } else {
        resetAuthMemoryState();
      }
    } finally {
      setLoading(false);
    }
  }, [clearAuthState, resetAuthState, resetAuthMemoryState]);

  const fetchInitialEvents = useCallback(async (): Promise<void> => {
    try {
      setEventsLoading(true);

      const bootstrap = claimEventsFetch();

      const persisted = cacheSourceRef.current !== 'fresh' ? await bootstrap.snapshot : null;
      if (persisted && cacheSourceRef.current !== 'fresh') {
        cacheSourceRef.current = 'hydrated';
        etagRef.current = persisted.etag;
        setEventsCache((prev) => {
          cacheMirrorsSnapshotRef.current = Object.keys(prev).length === 0;
          return { ...toEventsMap(persisted.events), ...prev };
        });
      }

      let fetched: CacheableEventsFetch;
      try {
        fetched = await bootstrap.result;
      } catch (error) {
        if (!bootstrap.speculative || isNetworkError(error)) throw error;
        logger.warn('[GlobalProvider] Speculative events fetch failed; retrying', {
          error: error instanceof Error ? error.message : String(error),
        });
        fetched = await fetchAllCacheableEvents(persisted?.etag);
      }

      const { events, lookbackDate, truncated, notModified, etag } = fetched;

      if (notModified) {
        cacheSourceRef.current = 'fresh';
        if (etag) etagRef.current = etag;
        windowTruncatedRef.current = false;
        logger.info('[GlobalProvider] Events cache revalidated — window unchanged (304)');
        return;
      }

      cacheSourceRef.current = 'fresh';
      cacheMirrorsSnapshotRef.current = false;
      etagRef.current = etag;
      windowTruncatedRef.current = truncated;
      setEventsCache((prev) => applyFreshEvents(prev, events, lookbackDate, truncated));
      logger.info('[GlobalProvider] Events cache initialized', { count: events.length });
    } catch (error) {
      logger.error('Failed to fetch events cache:', { error });
      if (isNetworkError(error)) {
        setConnectionError(true);
      }
    } finally {
      setEventsLoading(false);
    }
  }, []);

  const retryConnection = useCallback(async (): Promise<void> => {
    setConnectionError(false);
    setLoading(true);
    setEventsLoading(true);
    await validateUserSession();
    await fetchInitialEvents();
  }, [validateUserSession, fetchInitialEvents]);

  useEffect(() => {
    void validateUserSession();

    const handleTokenExpiration = async (reason?: SessionEndReason): Promise<void> => {
      if (reason === 'unreachable' || reason === 'key_lost') {
        await resetAuthState();
      } else {
        await clearAuthState();
      }
      setLoading(false);

      const navigateToSignIn = () => router.replace('/(auth)/sign-in');

      if (reason === 'account_disabled') {
        Alert.alert(t('session.accountDisabled'), t('session.accountDisabledMessage'), [
          {
            text: t('common.ok'),
            onPress: () => {
              if (router.canDismiss()) router.dismissAll();
              router.replace(Routes.EXPLORE);
            },
          },
        ]);
      } else if (reason === 'token_reuse') {
        Alert.alert(t('session.securityAlert'), t('session.securityAlertMessage'), [
          { text: t('session.signInAgain'), onPress: navigateToSignIn },
        ]);
      } else if (reason === 'session_replaced') {
        Alert.alert(t('session.signedInElsewhere'), t('session.signedInElsewhereMessage'), [
          { text: t('session.signInAgain'), onPress: navigateToSignIn },
        ]);
      } else if (reason === 'unreachable') {
        Alert.alert(t('session.unreachable'), t('session.unreachableMessage'), [
          { text: t('session.signInAgain'), onPress: navigateToSignIn },
        ]);
      } else {
        Alert.alert(t('session.expired'), t('session.expiredMessage'), [
          { text: t('session.signInAgain'), onPress: navigateToSignIn },
        ]);
      }
    };

    setTokenExpirationCallback(handleTokenExpiration);

    return () => {};
  }, [validateUserSession, clearAuthState, resetAuthState]);

  useEffect(() => {
    void fetchInitialEvents();
  }, [fetchInitialEvents]);

  const upsertEventInCache = useCallback((event: Event): void => {
    cacheMirrorsSnapshotRef.current = false;
    setEventsCache((prev) => ({ ...prev, [event.$id]: event }));
  }, []);

  const removeEventFromCache = useCallback((eventId: string): void => {
    cacheMirrorsSnapshotRef.current = false;
    setEventsCache((prev) => {
      if (!(eventId in prev)) return prev;
      const next = { ...prev };
      delete next[eventId];
      return next;
    });
  }, []);

  const refetchEvents = useCallback(async (): Promise<void> => {
    try {
      setEventsLoading(true);

      const { events, lookbackDate, truncated, etag } = await fetchAllCacheableEvents();

      cacheSourceRef.current = 'fresh';
      cacheMirrorsSnapshotRef.current = false;
      etagRef.current = etag;
      windowTruncatedRef.current = truncated;
      setEventsCache((prev) => applyFreshEvents(prev, events, lookbackDate, truncated));
    } finally {
      setEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (cacheSourceRef.current !== 'fresh') return;
    if (cacheMirrorsSnapshotRef.current) return;
    const events = Object.values(eventsCache);
    if (events.length === 0) return;
    void persistEvents(events, {
      etag: etagRef.current,
      coversWindow: !windowTruncatedRef.current,
    });
  }, [eventsCache]);

  const contextValue = useMemo(
    () => ({
      isLogged,
      setIsLogged,
      user,
      setUser,
      loading,
      setLoading,
      userLanguage,
      eventsCache,
      eventsLoading,
      refetchEvents,
      upsertEventInCache,
      removeEventFromCache,
      userEventCounts,
      userEventCountsLoading,
      refreshUserEventCounts,
      clearAuthState,
      localDataGeneration,
      connectionError,
      retryConnection,
    }),
    [
      localDataGeneration,
      isLogged,
      user,
      loading,
      userLanguage,
      eventsCache,
      eventsLoading,
      refetchEvents,
      upsertEventInCache,
      removeEventFromCache,
      userEventCounts,
      userEventCountsLoading,
      refreshUserEventCounts,
      clearAuthState,
      connectionError,
      retryConnection,
    ]
  );

  return <GlobalContext.Provider value={contextValue}>{children}</GlobalContext.Provider>;
};

export default GlobalProvider;
