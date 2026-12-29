import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  ReactNode,
  Dispatch,
  SetStateAction,
} from 'react';

import type { EventCountry } from '@/types/event.types';

export interface ExploreAppliedFilters {
  category: string | null;
  dateFilter: string | null;
  country: EventCountry | null;
  locations: string[];
  organizations: string[];
}

export const DEFAULT_EXPLORE_FILTERS: ExploreAppliedFilters = Object.freeze({
  category: null,
  dateFilter: null,
  country: null,
  locations: [],
  organizations: [],
});

export interface ExploreTabContextValue {
  searchQuery: string;
  setSearchQuery: Dispatch<SetStateAction<string>>;

  appliedFilters: ExploreAppliedFilters;
  setAppliedFilters: Dispatch<SetStateAction<ExploreAppliedFilters>>;

  shouldScrollToTop: boolean;
  setShouldScrollToTop: Dispatch<SetStateAction<boolean>>;
}

interface ExploreTabProviderProps {
  children: ReactNode;
}

const ExploreTabContext = createContext<ExploreTabContextValue | undefined>(undefined);

export const useExploreTabContext = (): ExploreTabContextValue => {
  const context = useContext(ExploreTabContext);
  if (!context) {
    throw new Error('useExploreTabContext must be used within an ExploreTabProvider');
  }
  return context;
};

export const ExploreTabProvider: React.FC<ExploreTabProviderProps> = ({ children }) => {
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [appliedFilters, setAppliedFilters] =
    useState<ExploreAppliedFilters>(DEFAULT_EXPLORE_FILTERS);

  const [shouldScrollToTop, setShouldScrollToTop] = useState<boolean>(false);

  const contextValue = useMemo(
    () => ({
      searchQuery,
      setSearchQuery,
      appliedFilters,
      setAppliedFilters,
      shouldScrollToTop,
      setShouldScrollToTop,
    }),
    [searchQuery, appliedFilters, shouldScrollToTop]
  );

  return <ExploreTabContext.Provider value={contextValue}>{children}</ExploreTabContext.Provider>;
};
