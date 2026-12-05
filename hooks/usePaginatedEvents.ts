import { useState, useEffect, useCallback, useRef, useMemo, useLayoutEffect } from 'react';
import { useGlobalContext } from '@/context/GlobalProvider';
import { useUserOrganizations } from '@/context/UserOrganizationsProvider';
import { logger } from '@/utils/logger';

interface PaginationResponse<T> {
  events: T[];
  total: number;
  limit: number;
  offset: number;
}

type FetchFunction<TApiData> = (
  pageSize: number,
  offset: number,
  organizationIds: string[]
) => Promise<PaginationResponse<TApiData>>;

type FormatFunction<TApiData, TFormatted> = (events: TApiData[]) => TFormatted[];

interface UsePaginatedEventsOptions<TApiData, TFormatted> {
  fetchFn: FetchFunction<TApiData>;

  formatFn: FormatFunction<TApiData, TFormatted>;

  pageSize?: number;

  refetchKey?: string;
}

interface UsePaginatedEventsReturn<T> {
  events: T[];
  loading: boolean;
  refreshing: boolean;
  fetching: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  total: number;
  handleRefresh: () => void;
  handleEndReached: () => void;
}

export function usePaginatedEvents<TApiData, TFormatted>({
  fetchFn,
  formatFn,
  pageSize = 10,
  refetchKey,
}: UsePaginatedEventsOptions<TApiData, TFormatted>): UsePaginatedEventsReturn<TFormatted> {
  const { user, isLogged } = useGlobalContext();
  const { userOrganizations, loading: orgsLoading } = useUserOrganizations();

  const [events, setEvents] = useState<TFormatted[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [fetching, setFetching] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [total, setTotal] = useState<number>(0);
  const [offset, setOffset] = useState<number>(0);

  const loadingRef = useRef<boolean>(false);

  const hasFetchedRef = useRef<boolean>(false);
  const requestIdRef = useRef<number>(0);

  const fetchFnRef = useRef(fetchFn);
  const formatFnRef = useRef(formatFn);
  useLayoutEffect(() => {
    fetchFnRef.current = fetchFn;
  }, [fetchFn]);
  useLayoutEffect(() => {
    formatFnRef.current = formatFn;
  }, [formatFn]);

  const offsetRef = useRef(offset);
  useLayoutEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  const organizationIds = useMemo(
    () => userOrganizations.map((org) => org.$id),
    [userOrganizations]
  );

  const fetchEvents = useCallback(
    async (isRefresh: boolean = false) => {
      if (!user?.$id || organizationIds.length === 0) {
        logger.debug('[usePaginatedEvents] Skipping fetch, user not logged in or no organizations');
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const currentRequestId = ++requestIdRef.current;
      setFetching(true);

      try {
        logger.debug(`[usePaginatedEvents] Fetching events`, {
          isRefresh,
          pageSize,
          organizationIds,
        });
        setError(null);

        const response = await fetchFnRef.current(pageSize, 0, organizationIds);

        if (currentRequestId !== requestIdRef.current) return;

        const formattedEvents = formatFnRef.current(response.events);

        setEvents(formattedEvents);
        setTotal(response.total);
        setOffset(pageSize);

        logger.debug(`[usePaginatedEvents] Fetch success`, {
          count: formattedEvents.length,
          total: response.total,
        });

        setHasMore(response.total > pageSize);
      } catch (err: any) {
        if (currentRequestId !== requestIdRef.current) return;
        logger.error('Error fetching events:', { error: err });
        setError(err.message || 'Failed to fetch events');
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
          setFetching(false);
        }
      }
    },
    [user?.$id, pageSize, organizationIds]
  );

  const loadMoreEvents = useCallback(async () => {
    if (!user?.$id || organizationIds.length === 0 || loadingRef.current || !hasMore) {
      return;
    }

    const currentRequestId = requestIdRef.current;

    try {
      loadingRef.current = true;
      setLoadingMore(true);

      const currentOffset = offsetRef.current;

      const response = await fetchFnRef.current(pageSize, currentOffset, organizationIds);

      if (currentRequestId !== requestIdRef.current) return;

      const formattedEvents = formatFnRef.current(response.events);

      logger.debug(`[usePaginatedEvents] Load more success`, {
        count: formattedEvents.length,
        offset: currentOffset,
      });

      setEvents((prev) => [...prev, ...formattedEvents]);
      setTotal(response.total);
      setOffset((prev) => prev + pageSize);

      setHasMore(currentOffset + pageSize < response.total);
    } catch (err: any) {
      logger.error('Error loading more events:', { error: err });
    } finally {
      setLoadingMore(false);
      loadingRef.current = false;
    }
  }, [user?.$id, hasMore, pageSize, organizationIds]);

  useEffect(() => {
    if (
      isLogged &&
      user?.$id &&
      !orgsLoading &&
      organizationIds.length > 0 &&
      !hasFetchedRef.current
    ) {
      hasFetchedRef.current = true;
      void fetchEvents();
    } else if (!isLogged || (!orgsLoading && organizationIds.length === 0)) {
      setLoading(false);
    }
  }, [fetchEvents, isLogged, user?.$id, orgsLoading, organizationIds.length]);

  const lastRefetchKeyRef = useRef<string | undefined>(refetchKey);
  useEffect(() => {
    if (refetchKey === undefined || refetchKey === lastRefetchKeyRef.current) {
      return;
    }
    lastRefetchKeyRef.current = refetchKey;

    if (!hasFetchedRef.current) {
      return;
    }

    setOffset(0);
    setHasMore(true);
    void fetchEvents();
  }, [refetchKey, fetchEvents]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setOffset(0);
    setHasMore(true);
    void fetchEvents(true);
  }, [fetchEvents]);

  const handleEndReached = useCallback(() => {
    if (!loadingMore && hasMore) {
      void loadMoreEvents();
    }
  }, [loadMoreEvents, loadingMore, hasMore]);

  return {
    events,
    loading: loading || orgsLoading,
    refreshing,
    fetching,
    loadingMore,
    error,
    hasMore,
    total,
    handleRefresh,
    handleEndReached,
  };
}
