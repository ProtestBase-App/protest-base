import React, {
  createContext,
  useState,
  useContext,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { AppState } from 'react-native';
import { useConnectivity } from '@/context/ConnectivityProvider';
import { useGlobalContext } from '@/context/GlobalProvider';
import type { FranceAreas } from '@/constants/PostalCodes_FR';
import type { LuxembourgCanton, LuxembourgCommune } from '@/constants/PostalCodes_LU';
import { probeFranceSupport } from '@/services/event.service';
import { logger } from '@/utils/logger';
import { pickPostalCodePlace } from '@/utils/postalCodePlace';
import {
  buildLocationFilterOptions,
  buildLocationMatch,
  expandLocationTokens,
  isLocationSelectionTooBroad,
  resolveLocationLabel,
  type Lang,
  type LocationFilterOption,
  type LocationMatch,
} from '@/utils/locationFilterOptions';

export type Country = 'belgium' | 'netherlands';

const isValidCountry = (country: string): country is Country => {
  return country === 'belgium' || country === 'netherlands';
};

interface PostalCodeContextType {
  getSubMunicipalityName: (
    postalCode: string,
    country: string,
    fallbackCity?: string | null
  ) => string;
  loading: boolean;
  loadPostalCodesForCountry: (country: string) => Promise<void>;
  cacheVersion: number;
  getPostalCodeData: (country: string) => any[];
  locationFilterOptions: LocationFilterOption[];
  expandLocationTokens: (values: string[]) => { codes: string[]; truncated: boolean };
  resolveLocationLabel: (value: string) => string;
  isLocationSelectionTooBroad: (values: string[]) => boolean;
  buildLocationMatch: (values: string[]) => LocationMatch;
  franceEnabled: boolean;
  franceLoading: boolean;
}

const PostalCodeContext = createContext<PostalCodeContextType>({
  getSubMunicipalityName: () => '',
  loading: false,
  loadPostalCodesForCountry: async () => {},
  cacheVersion: 0,
  getPostalCodeData: () => [],
  locationFilterOptions: [],
  expandLocationTokens: () => ({ codes: [], truncated: false }),
  resolveLocationLabel: (value) => value,
  isLocationSelectionTooBroad: () => false,
  buildLocationMatch: () => ({
    codesByCountry: new Map(),
    wholeCountries: new Set(),
    rawCodes: new Set(),
  }),
  franceEnabled: false,
  franceLoading: false,
});

interface PostalCodeProviderProps {
  children: ReactNode;
}

type PostalCodesCache = {
  [K in Country]?: any[];
};

export const PostalCodeProvider: React.FC<PostalCodeProviderProps> = ({ children }) => {
  const { userLanguage } = useGlobalContext();
  const [postalCodesCache, setPostalCodesCache] = useState<PostalCodesCache>({});
  const [loading, setLoading] = useState(true);
  const [cacheVersion, setCacheVersion] = useState(0);
  const loadedCountriesRef = useRef<Set<Country>>(new Set());
  const [luxembourgAreas, setLuxembourgAreas] = useState<{
    cantons: LuxembourgCanton[];
    communes: LuxembourgCommune[];
  } | null>(null);
  const luxembourgRequestedRef = useRef(false);

  const { isOffline } = useConnectivity();
  const [franceStatus, setFranceStatus] = useState<'pending' | 'on' | 'off'>('pending');
  const [franceAreas, setFranceAreas] = useState<FranceAreas | null>(null);
  const franceProbeRef = useRef({ inFlight: false, settled: false });

  const probeFrance = useCallback(async () => {
    const probe = franceProbeRef.current;
    if (probe.inFlight || probe.settled) return;
    probe.inFlight = true;
    const support = await probeFranceSupport();
    probe.inFlight = false;
    probe.settled = support !== 'unknown';
    if (support !== 'available') {
      setFranceStatus('off');
      return;
    }
    try {
      const module = await import('@/constants/PostalCodes_FR');
      setFranceAreas(module.FR_AREAS);
      setFranceStatus('on');
    } catch (error) {
      logger.error('Failed to load postal codes for country:', { country: 'france', error });
      setFranceStatus('off');
    }
  }, []);

  useEffect(() => {
    if (!isOffline) void probeFrance();
  }, [isOffline, probeFrance]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void probeFrance();
    });
    return () => subscription.remove();
  }, [probeFrance]);

  const loadPostalCodesForCountry = useCallback(
    async (country: string) => {
      if (country === 'luxembourg') {
        if (luxembourgRequestedRef.current) return;
        luxembourgRequestedRef.current = true;
        setLoading(true);
        try {
          const module = await import('@/constants/PostalCodes_LU');
          setLuxembourgAreas({ cantons: module.LU_CANTONS, communes: module.LU_COMMUNES });
          setCacheVersion((v) => v + 1);
        } catch (error) {
          luxembourgRequestedRef.current = false;
          logger.error('Failed to load postal codes for country:', { country, error });
        } finally {
          setLoading(false);
        }
        return;
      }

      if (!isValidCountry(country)) {
        return;
      }

      if (loadedCountriesRef.current.has(country)) {
        return;
      }

      setLoading(true);
      try {
        if (country === 'netherlands') {
          const module = await import('@/constants/PostalCodes_NL');
          setPostalCodesCache((prev) => ({ ...prev, netherlands: module.POSTAL_CODES_NL_NL }));
          loadedCountriesRef.current.add('netherlands');
          setCacheVersion((v) => v + 1);
        } else if (country === 'belgium') {
          let postalCodes;
          if (userLanguage === 'en') {
            const module = await import('@/constants/PostalCodes_BE_EN');
            postalCodes = module.POSTAL_CODES_EN;
          } else if (userLanguage === 'fr') {
            const module = await import('@/constants/PostalCodes_BE_FR');
            postalCodes = module.POSTAL_CODES_FR;
          } else if (userLanguage === 'nl') {
            const module = await import('@/constants/PostalCodes_BE_NL');
            postalCodes = module.POSTAL_CODES_NL;
          } else {
            const module = await import('@/constants/PostalCodes_BE_EN');
            postalCodes = module.POSTAL_CODES_EN;
          }
          setPostalCodesCache((prev) => ({ ...prev, belgium: postalCodes }));
          loadedCountriesRef.current.add('belgium');
          setCacheVersion((v) => v + 1);
        }
      } catch (error) {
        logger.error('Failed to load postal codes for country:', { country, error });
      } finally {
        setLoading(false);
      }
    },
    [userLanguage]
  );

  useEffect(() => {
    const preloadAll = async () => {
      setLoading(true);
      try {
        await Promise.all([
          loadPostalCodesForCountry('belgium'),
          loadPostalCodesForCountry('netherlands'),
          loadPostalCodesForCountry('luxembourg'),
        ]);
      } catch (error) {
        logger.error('Failed to preload postal codes:', { error });
      } finally {
        setLoading(false);
      }
    };

    void preloadAll();
  }, [loadPostalCodesForCountry]);

  const getSubMunicipalityName = useCallback(
    (postalCode: string, country: string, fallbackCity?: string | null): string => {
      const fallback = (fallbackCity ?? '').trim();

      if (!isValidCountry(country)) {
        return fallback;
      }

      const codes = postalCodesCache[country];
      if (!codes || !postalCode) return fallback;

      const postalCodeNum = Number.parseInt(postalCode, 10);
      if (Number.isNaN(postalCodeNum)) return fallback;

      const rows = codes.filter((row: { post_code?: unknown }) => row.post_code === postalCodeNum);
      return pickPostalCodePlace(rows, fallback);
    },
    [postalCodesCache]
  );

  const getPostalCodeData = useCallback(
    (country: string): any[] => {
      if (!isValidCountry(country)) {
        return [];
      }

      return postalCodesCache[country] || [];
    },
    [postalCodesCache]
  );

  const locationData = useMemo(() => {
    const lang: Lang = userLanguage === 'fr' || userLanguage === 'nl' ? userLanguage : 'en';
    return buildLocationFilterOptions({
      belgiumRows: postalCodesCache.belgium,
      netherlandsRows: postalCodesCache.netherlands,
      luxembourg: luxembourgAreas ?? undefined,
      france: franceAreas ?? undefined,
      lang,
    });
  }, [postalCodesCache, luxembourgAreas, franceAreas, userLanguage]);

  const resolveRawCode = useCallback(
    (code: string): string => {
      if (code.length > 4) return code;
      const city =
        getSubMunicipalityName(code, 'belgium') || getSubMunicipalityName(code, 'netherlands');
      return city ? `${city} (${code})` : code;
    },
    [getSubMunicipalityName]
  );

  const expandLocationTokensCb = useCallback(
    (values: string[]) => expandLocationTokens(values, locationData.tokenToCodes),
    [locationData]
  );

  const resolveLocationLabelCb = useCallback(
    (value: string) => resolveLocationLabel(value, locationData.tokenToLabel, resolveRawCode),
    [locationData, resolveRawCode]
  );

  const isLocationSelectionTooBroadCb = useCallback(
    (values: string[]) => isLocationSelectionTooBroad(values, locationData.tokenToCodes),
    [locationData]
  );

  const buildLocationMatchCb = useCallback(
    (values: string[]) => buildLocationMatch(values, locationData.tokenToCodes),
    [locationData]
  );

  const contextValue = useMemo(
    () => ({
      getSubMunicipalityName,
      loading,
      loadPostalCodesForCountry,
      cacheVersion,
      getPostalCodeData,
      locationFilterOptions: locationData.options,
      expandLocationTokens: expandLocationTokensCb,
      resolveLocationLabel: resolveLocationLabelCb,
      isLocationSelectionTooBroad: isLocationSelectionTooBroadCb,
      buildLocationMatch: buildLocationMatchCb,
      franceEnabled: franceStatus === 'on',
      franceLoading: franceStatus === 'pending',
    }),
    [
      getSubMunicipalityName,
      loading,
      loadPostalCodesForCountry,
      cacheVersion,
      getPostalCodeData,
      locationData,
      expandLocationTokensCb,
      resolveLocationLabelCb,
      isLocationSelectionTooBroadCb,
      buildLocationMatchCb,
      franceStatus,
    ]
  );

  return <PostalCodeContext.Provider value={contextValue}>{children}</PostalCodeContext.Provider>;
};

export const usePostalCodes = () => {
  const context = useContext(PostalCodeContext);
  if (!context) {
    throw new Error('usePostalCodes must be used within a PostalCodeProvider');
  }
  return context;
};
