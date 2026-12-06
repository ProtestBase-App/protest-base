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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAllOrganizers, Organization } from '@/services/organizer.service';
import { STORAGE_KEYS } from '@/constants/StorageConfig';
import { OrganizationDropdownItem } from '@/types/organization.types';
import { logger } from '@/utils/logger';

const CACHE_KEY = STORAGE_KEYS.ORGANIZATIONS_CACHE;
const TIMESTAMP_KEY = STORAGE_KEYS.ORGANIZATIONS_CACHE_TIMESTAMP;

export const CACHE_EXPIRY_MS = 24 * 60 * 60 * 1000;

const MAX_PERSISTED_CHARS = 1_000_000;

interface CachedOrganizations {
  dropdownItems: OrganizationDropdownItem[];
}

interface OrganizationsContextType {
  organizations: Organization[];
  dropdownItems: OrganizationDropdownItem[];
  loading: boolean;
  error: string | null;
  ensureOrganizations: () => Promise<void>;
  refreshOrganizations: () => Promise<void>;
}

const OrganizationsContext = createContext<OrganizationsContextType | undefined>(undefined);

interface OrganizationsProviderProps {
  children: ReactNode;
}

export function OrganizationsProvider({ children }: OrganizationsProviderProps) {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [dropdownItems, setDropdownItems] = useState<OrganizationDropdownItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stateRef = useRef<{ hasData: boolean; lastFetchTime: number | null }>({
    hasData: false,
    lastFetchTime: null,
  });
  const inFlightRef = useRef<Promise<void> | null>(null);
  const hydrationRef = useRef<Promise<void> | null>(null);

  const persist = useCallback(async (payload: CachedOrganizations, timestamp: number) => {
    try {
      const serialized = JSON.stringify(payload);
      if (serialized.length > MAX_PERSISTED_CHARS) {
        logger.warn('[OrganizationsProvider] Listing too large to cache — skipping write', {
          count: payload.dropdownItems.length,
          chars: serialized.length,
        });
        return;
      }
      await Promise.all([
        AsyncStorage.setItem(CACHE_KEY, serialized),
        AsyncStorage.setItem(TIMESTAMP_KEY, timestamp.toString()),
      ]);
    } catch (err) {
      logger.warn('[OrganizationsProvider] Failed to persist cache', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  const hydrate = useCallback(async () => {
    try {
      const [cached, cachedTimestamp] = await Promise.all([
        AsyncStorage.getItem(CACHE_KEY),
        AsyncStorage.getItem(TIMESTAMP_KEY),
      ]);

      if (stateRef.current.hasData || !cached || !cachedTimestamp) return;

      const parsed = JSON.parse(cached) as CachedOrganizations;
      const timestamp = Number.parseInt(cachedTimestamp, 10);
      if (!Array.isArray(parsed?.dropdownItems) || Number.isNaN(timestamp)) return;

      stateRef.current = { hasData: true, lastFetchTime: timestamp };
      setDropdownItems(parsed.dropdownItems);
    } catch (err) {
      logger.warn('[OrganizationsProvider] Failed to read cache', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  const startHydration = useCallback((): Promise<void> => {
    if (!hydrationRef.current) {
      hydrationRef.current = hydrate();
    }
    return hydrationRef.current;
  }, [hydrate]);

  const fetchOrganizations = useCallback((): Promise<void> => {
    if (inFlightRef.current) return inFlightRef.current;

    const request = (async () => {
      if (!stateRef.current.hasData) setLoading(true);
      setError(null);

      try {
        const result = await getAllOrganizers();
        const timestamp = Date.now();
        stateRef.current = { hasData: true, lastFetchTime: timestamp };
        setOrganizations(result.organizations);
        setDropdownItems(result.dropdownItems);
        logger.info('Organizations loaded', { count: result.organizations.length });
        await persist({ dropdownItems: result.dropdownItems }, timestamp);
      } catch (err: any) {
        logger.error('Failed to fetch organizations:', { error: err });
        setError(err.message || 'Failed to fetch organizations');
      } finally {
        setLoading(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = request;
    return request;
  }, [persist]);

  const ensureOrganizations = useCallback(async () => {
    await startHydration();

    const { hasData, lastFetchTime } = stateRef.current;
    const isFresh =
      hasData && lastFetchTime !== null && Date.now() - lastFetchTime < CACHE_EXPIRY_MS;
    if (isFresh) return;

    await fetchOrganizations();
  }, [startHydration, fetchOrganizations]);

  const refreshOrganizations = useCallback(async () => {
    await fetchOrganizations();
  }, [fetchOrganizations]);

  useEffect(() => {
    void startHydration();
  }, [startHydration]);

  const value: OrganizationsContextType = useMemo(
    () => ({
      organizations,
      dropdownItems,
      loading,
      error,
      ensureOrganizations,
      refreshOrganizations,
    }),
    [organizations, dropdownItems, loading, error, ensureOrganizations, refreshOrganizations]
  );

  return <OrganizationsContext.Provider value={value}>{children}</OrganizationsContext.Provider>;
}

export function useOrganizations(): OrganizationsContextType {
  const context = useContext(OrganizationsContext);
  if (context === undefined) {
    throw new Error('useOrganizations must be used within an OrganizationsProvider');
  }
  return context;
}
