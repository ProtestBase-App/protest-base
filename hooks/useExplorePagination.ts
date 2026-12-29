import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  getEventsForLocations,
  EventFilterParams,
  LocationSelectionTooBroadError,
} from '@/services/event.service';
import type { EventCountry } from '@/types/event.types';
import { formatEventForList, FormattedEventListItem } from '@/utils/eventFormatters';
import { useGlobalContext } from '@/context/GlobalProvider';
import { isNetworkError } from '@/utils/networkError';
import { logger } from '@/utils/logger';
import { t } from '@/utils/i18n';

export interface ExploreFilters {
  dateFilter: string | null;
  country: EventCountry | null;
  locations: string[];
  organizers: string[];
  category: string | null;
  search: string;
}

interface UseExplorePaginationOptions {
  pageSize?: number;
  filters: ExploreFilters;
  isOffline?: boolean;
  expandLocations: (values: string[]) => { codes: string[]; truncated: boolean };
}

interface UseExplorePaginationReturn {
  events: FormattedEventListItem[];
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  total: number;
  handleRefresh: () => void;
  handleEndReached: () => void;
}

export function useExplorePagination({
  pageSize = 20,
  filters,
  isOffline = false,
  expandLocations,
}: UseExplorePaginationOptions): UseExplorePaginationReturn {
  const { userLanguage } = useGlobalContext();

  const isOfflineRef = useRef(isOffline);
  isOfflineRef.current = isOffline;

  const [events, setEvents] = useState<FormattedEventListItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [total, setTotal] = useState<number>(0);
  const [offset, setOffset] = useState<number>(0);

  const loadingRef = useRef<boolean>(false);
  const hasLoadedOnceRef = useRef<boolean>(false);
  const requestIdRef = useRef<number>(0);

  const userLanguageRef = useRef(userLanguage);
  userLanguageRef.current = userLanguage;

  const expandLocationsRef = useRef(expandLocations);
  expandLocationsRef.current = expandLocations;

  const locationsKey = useMemo(() => filters.locations.join(','), [filters.locations]);
  const organizersKey = useMemo(() => filters.organizers.join(','), [filters.organizers]);

  const buildFilterParams = useCallback(
    (currentOffset: number): EventFilterParams => {
      const params: EventFilterParams = {
        limit: pageSize,
        offset: currentOffset,
        includeEnded: false,
      };

      if (filters.dateFilter) {
        params.dateFilter = filters.dateFilter as EventFilterParams['dateFilter'];
      }

      if (filters.organizers && filters.organizers.length > 0) {
        params.organizers = filters.organizers;
      }

      if (filters.category) {
        params.category = filters.category;
      }

      if (filters.country) {
        params.country = filters.country;
      }

      if (filters.search && filters.search.trim()) {
        params.search = filters.search.trim();
      }

      return params;
    },
    [pageSize, filters.dateFilter, filters.category, filters.country, filters.search, organizersKey]
  );

  const fetchPage = useCallback(
    (params: EventFilterParams) =>
      getEventsForLocations(params, locationsKey ? locationsKey.split(',') : [], (values) =>
        expandLocationsRef.current(values)
      ),
    [locationsKey]
  );

  const fetchEvents = useCallback(
    async (isRefresh: boolean = false) => {
      if (isOfflineRef.current) {
        setError(t('connectivity.cannotRefreshOffline'));
        setLoading(false);
        setRefreshing(false);
        loadingRef.current = false;
        return;
      }

      const currentRequestId = ++requestIdRef.current;

      try {
        loadingRef.current = true;
        if (isRefresh) {
          setRefreshing(true);
        } else if (!hasLoadedOnceRef.current) {
          setLoading(true);
        }
        setError(null);

        const params = buildFilterParams(0);

        logger.debug('[useExplorePagination] Fetching events', { isRefresh, params });

        const response = await fetchPage(params);

        if (currentRequestId !== requestIdRef.current) return;

        const formattedEvents = response.events.map((event) =>
          formatEventForList(event, userLanguageRef.current)
        );

        setEvents(formattedEvents);
        setTotal(response.total);
        setOffset(pageSize);
        setHasMore(response.total > pageSize);
        hasLoadedOnceRef.current = true;
      } catch (err: any) {
        if (currentRequestId !== requestIdRef.current) return;
        const logAtLevel = isNetworkError(err) ? logger.warn : logger.error;
        logAtLevel('[useExplorePagination] Error fetching events:', { error: err });
        setError(
          err instanceof LocationSelectionTooBroadError
            ? t('filters.selectionTooBroad')
            : err.message || 'Failed to fetch events'
        );
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
          loadingRef.current = false;
        }
      }
    },
    [buildFilterParams, fetchPage, pageSize]
  );

  const loadMoreEvents = useCallback(async () => {
    if (isOfflineRef.current) return;
    if (loadingRef.current || !hasMore) return;

    const currentRequestId = requestIdRef.current;

    try {
      loadingRef.current = true;
      setLoadingMore(true);

      const params = buildFilterParams(offset);

      const response = await fetchPage(params);

      if (currentRequestId !== requestIdRef.current) return;

      const formattedEvents = response.events.map((event) =>
        formatEventForList(event, userLanguageRef.current)
      );

      setEvents((prev) => [...prev, ...formattedEvents]);
      const newOffset = offset + pageSize;
      setOffset(newOffset);
      setHasMore(newOffset < response.total);
    } catch (err: any) {
      const logAtLevel = isNetworkError(err) ? logger.warn : logger.error;
      logAtLevel('[useExplorePagination] Error loading more events:', { error: err });
    } finally {
      setLoadingMore(false);
      if (currentRequestId === requestIdRef.current) {
        loadingRef.current = false;
      }
    }
  }, [buildFilterParams, fetchPage, offset, hasMore, pageSize]);

  useEffect(() => {
    setOffset(0);
    setHasMore(true);

    if (!hasLoadedOnceRef.current) {
      setEvents([]);
    }

    void fetchEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    filters.dateFilter,
    filters.category,
    filters.country,
    filters.search,
    locationsKey,
    organizersKey,
  ]);

  const handleRefresh = useCallback(() => {
    void fetchEvents(true);
  }, [fetchEvents]);

  const handleEndReached = useCallback(() => {
    if (isOfflineRef.current) return;
    if (!loadingMore && hasMore && !loading) {
      void loadMoreEvents();
    }
  }, [loadMoreEvents, loadingMore, hasMore, loading]);

  return {
    events,
    loading,
    refreshing,
    loadingMore,
    error,
    hasMore,
    total,
    handleRefresh,
    handleEndReached,
  };
}
