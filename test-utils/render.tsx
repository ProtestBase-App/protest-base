/**
 * Shared test render utility for component and screen tests.
 *
 * Provides `renderWithProviders()` which mocks all context hooks with sensible
 * defaults. Each test can override individual hook return values via options.
 *
 * Usage:
 * ```tsx
 * import { renderWithProviders, createMockEvent } from '@/test-utils/render';
 *
 * it('renders event card', () => {
 *   const { getByText } = renderWithProviders(<MyComponent />, {
 *     globalContext: { isLogged: true, user: createMockUser() },
 *   });
 *   expect(getByText('My Event')).toBeTruthy();
 * });
 * ```
 */
import React from 'react';
import { render, RenderOptions } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { LocationFilterOption } from '@/utils/locationFilterOptions';
import type { ExploreAppliedFilters } from '@/context/ExploreTabProvider';

// Re-export everything from testing library
export * from '@testing-library/react-native';

// Re-export mock factories from integration test utils
export {
  createMockEvent,
  createMockUser,
  createMockTemplate,
  flushPromises,
  resetTestState,
} from '../__integration_tests__/test-utils';

// ============================================================================
// Context mock types — each matches the real hook return type
// ============================================================================

export interface MockGlobalContext {
  isLogged?: boolean;
  setIsLogged?: jest.Mock;
  user?: { $id: string; email: string; name: string; [key: string]: any } | null;
  setUser?: jest.Mock;
  loading?: boolean;
  setLoading?: jest.Mock;
  userLanguage?: string;
  eventsCache?: Record<string, any>;
  eventsLoading?: boolean;
  refetchEvents?: jest.Mock;
  upsertEventInCache?: jest.Mock;
  removeEventFromCache?: jest.Mock;
  userEventCounts?: { total?: number; upcoming: number; past: number; draft?: number } | null;
  userEventCountsLoading?: boolean;
  refreshUserEventCounts?: jest.Mock;
  clearAuthState?: jest.Mock;
  localDataGeneration?: number;
}

export interface MockSavedEventsContext {
  savedEventIds?: string[];
  saveEvent?: jest.Mock;
  unsaveEvent?: jest.Mock;
  isSaved?: jest.Mock;
  loading?: boolean;
}

export interface MockLikedEventsContext {
  likedEventIds?: string[];
  likeEvent?: jest.Mock;
  unlikeEvent?: jest.Mock;
  isLiked?: jest.Mock;
  loading?: boolean;
}

export interface MockFollowedOrgsContext {
  followedOrgIds?: string[];
  followOrganization?: jest.Mock;
  unfollowOrganization?: jest.Mock;
  isFollowing?: jest.Mock;
  markOrganizationDeleted?: jest.Mock;
  isKnownDeletedOrg?: jest.Mock;
  loading?: boolean;
}

export interface MockPostalCodeContext {
  getSubMunicipalityName?: jest.Mock;
  loading?: boolean;
  loadPostalCodesForCountry?: jest.Mock;
  cacheVersion?: number;
  getPostalCodeData?: jest.Mock;
  locationFilterOptions?: LocationFilterOption[];
  expandLocationTokens?: jest.Mock;
  resolveLocationLabel?: jest.Mock;
  isLocationSelectionTooBroad?: jest.Mock;
  buildLocationMatch?: jest.Mock;
  franceEnabled?: boolean;
  franceLoading?: boolean;
}

export interface MockHomeAreaContext {
  homeAreaToken?: string | null;
  homeAreaLabel?: string;
  homeAreaMatch?: any;
  setHomeArea?: jest.Mock;
  loading?: boolean;
}

export interface MockConnectivityContext {
  isOffline?: boolean;
  isConnected?: boolean | undefined;
  isInternetReachable?: boolean | undefined;
}

export interface MockExploreTabContext {
  searchQuery?: string;
  setSearchQuery?: jest.Mock;
  appliedFilters?: ExploreAppliedFilters;
  setAppliedFilters?: jest.Mock;
  shouldScrollToTop?: boolean;
  setShouldScrollToTop?: jest.Mock;
}

export interface MockOrganizationsContext {
  organizations?: any[];
  dropdownItems?: any[];
  loading?: boolean;
  error?: string | null;
  ensureOrganizations?: jest.Mock;
  refreshOrganizations?: jest.Mock;
}

export interface MockUserOrganizationsContext {
  userOrganizations?: any[];
  dropdownItems?: any[];
  selectedOrganizationId?: string | null;
  setSelectedOrganizationId?: jest.Mock;
  hasOrganizations?: boolean;
  hasSingleOrganization?: boolean;
  hasMultipleOrganizations?: boolean;
  loading?: boolean;
  error?: string | null;
  refreshOrganizations?: jest.Mock;
}

export interface MockTemplatesContext {
  templates?: any[];
  loading?: boolean;
  error?: string | null;
  refreshTemplates?: jest.Mock;
  addTemplate?: jest.Mock;
  editTemplate?: jest.Mock;
  removeTemplate?: jest.Mock;
  isStale?: jest.Mock;
  lastFetchTime?: number | null;
}

export interface MockPastEventsContext {
  pastEvents?: any[];
  pastEventsTotal?: number;
  loading?: boolean;
  error?: string | null;
  refreshPastEvents?: jest.Mock;
  isStale?: jest.Mock;
  lastFetchTime?: number | null;
}

export interface MockVersionCheckContext {
  canProceed?: boolean;
  showMaintenanceScreen?: boolean;
  showBlockingUpdateScreen?: boolean;
  showDismissibleUpdatePrompt?: boolean;
  showUpdateBadge?: boolean;
  maintenanceMessage?: string | null;
  updateMessage?: string | null;
  updateUrl?: string;
  features?: {
    recurringEvents: boolean;
    titleOnlyDrafts?: boolean;
    passkeySignIn?: boolean;
    mfa?: boolean;
    passkeys?: boolean;
    passkeysStandalone?: boolean;
    deviceChecksOff?: boolean;
  };
  isLoading?: boolean;
  dismissUpdatePrompt?: jest.Mock;
  openStore?: jest.Mock;
  retryCheck?: jest.Mock;
  refreshConfig?: jest.Mock;
}

export interface ProviderOverrides {
  globalContext?: MockGlobalContext;
  savedEventsContext?: MockSavedEventsContext;
  likedEventsContext?: MockLikedEventsContext;
  followedOrgsContext?: MockFollowedOrgsContext;
  postalCodeContext?: MockPostalCodeContext;
  homeAreaContext?: MockHomeAreaContext;
  connectivityContext?: MockConnectivityContext;
  exploreTabContext?: MockExploreTabContext;
  organizationsContext?: MockOrganizationsContext;
  userOrganizationsContext?: MockUserOrganizationsContext;
  templatesContext?: MockTemplatesContext;
  pastEventsContext?: MockPastEventsContext;
  versionCheckContext?: MockVersionCheckContext;
}

// ============================================================================
// Default context values
// ============================================================================

const defaultGlobalContext: Required<MockGlobalContext> = {
  isLogged: false,
  setIsLogged: jest.fn(),
  user: null,
  setUser: jest.fn(),
  loading: false,
  setLoading: jest.fn(),
  userLanguage: 'en',
  eventsCache: {},
  eventsLoading: false,
  refetchEvents: jest.fn().mockResolvedValue(undefined),
  upsertEventInCache: jest.fn(),
  removeEventFromCache: jest.fn(),
  userEventCounts: null,
  userEventCountsLoading: false,
  refreshUserEventCounts: jest.fn().mockResolvedValue(undefined),
  clearAuthState: jest.fn().mockResolvedValue(undefined),
  localDataGeneration: 0,
};

const defaultSavedEventsContext: Required<MockSavedEventsContext> = {
  savedEventIds: [],
  saveEvent: jest.fn().mockResolvedValue(null),
  unsaveEvent: jest.fn().mockResolvedValue(null),
  isSaved: jest.fn().mockReturnValue(false),
  loading: false,
};

const defaultLikedEventsContext: Required<MockLikedEventsContext> = {
  likedEventIds: [],
  likeEvent: jest.fn().mockResolvedValue(null),
  unlikeEvent: jest.fn().mockResolvedValue(null),
  isLiked: jest.fn().mockReturnValue(false),
  loading: false,
};

const defaultFollowedOrgsContext: Required<MockFollowedOrgsContext> = {
  followedOrgIds: [],
  followOrganization: jest.fn().mockResolvedValue(null),
  unfollowOrganization: jest.fn().mockResolvedValue(null),
  isFollowing: jest.fn().mockReturnValue(false),
  markOrganizationDeleted: jest.fn(),
  isKnownDeletedOrg: jest.fn().mockReturnValue(false),
  loading: false,
};

const defaultPostalCodeContext: Required<MockPostalCodeContext> = {
  getSubMunicipalityName: jest.fn().mockReturnValue(''),
  loading: false,
  loadPostalCodesForCountry: jest.fn().mockResolvedValue(undefined),
  cacheVersion: 0,
  getPostalCodeData: jest.fn().mockReturnValue([]),
  locationFilterOptions: [],
  expandLocationTokens: jest.fn().mockReturnValue({ codes: [], truncated: false }),
  resolveLocationLabel: jest.fn((value: string) => value),
  isLocationSelectionTooBroad: jest.fn().mockReturnValue(false),
  buildLocationMatch: jest.fn().mockReturnValue({
    codesByCountry: new Map(),
    wholeCountries: new Set(),
    rawCodes: new Set(),
  }),
  // France stays hidden unless a test opens the gate.
  franceEnabled: false,
  franceLoading: false,
};

const defaultHomeAreaContext: Required<MockHomeAreaContext> = {
  homeAreaToken: null,
  homeAreaLabel: '',
  homeAreaMatch: null,
  setHomeArea: jest.fn().mockResolvedValue(undefined),
  loading: false,
};

const defaultConnectivityContext: Required<MockConnectivityContext> = {
  isOffline: false,
  isConnected: true,
  isInternetReachable: true,
};

const defaultExploreTabContext: Required<MockExploreTabContext> = {
  searchQuery: '',
  setSearchQuery: jest.fn(),
  appliedFilters: {
    category: null,
    dateFilter: null,
    country: null,
    locations: [],
    organizations: [],
  },
  setAppliedFilters: jest.fn(),
  shouldScrollToTop: false,
  setShouldScrollToTop: jest.fn(),
};

const defaultOrganizationsContext: Required<MockOrganizationsContext> = {
  organizations: [],
  dropdownItems: [],
  loading: false,
  error: null,
  ensureOrganizations: jest.fn().mockResolvedValue(undefined),
  refreshOrganizations: jest.fn().mockResolvedValue(undefined),
};

const defaultUserOrganizationsContext: Required<MockUserOrganizationsContext> = {
  userOrganizations: [],
  dropdownItems: [],
  selectedOrganizationId: null,
  setSelectedOrganizationId: jest.fn(),
  hasOrganizations: false,
  hasSingleOrganization: false,
  hasMultipleOrganizations: false,
  loading: false,
  error: null,
  refreshOrganizations: jest.fn().mockResolvedValue(undefined),
};

const defaultTemplatesContext: Required<MockTemplatesContext> = {
  templates: [],
  loading: false,
  error: null,
  refreshTemplates: jest.fn().mockResolvedValue(undefined),
  addTemplate: jest.fn().mockResolvedValue({}),
  editTemplate: jest.fn().mockResolvedValue({}),
  removeTemplate: jest.fn().mockResolvedValue(undefined),
  isStale: jest.fn().mockReturnValue(false),
  lastFetchTime: null,
};

const defaultPastEventsContext: Required<MockPastEventsContext> = {
  pastEvents: [],
  pastEventsTotal: 0,
  loading: false,
  error: null,
  refreshPastEvents: jest.fn().mockResolvedValue(undefined),
  isStale: jest.fn().mockReturnValue(false),
  lastFetchTime: null,
};

const defaultVersionCheckContext: Required<MockVersionCheckContext> = {
  canProceed: true,
  showMaintenanceScreen: false,
  showBlockingUpdateScreen: false,
  showDismissibleUpdatePrompt: false,
  showUpdateBadge: false,
  maintenanceMessage: null,
  updateMessage: null,
  updateUrl: '',
  features: {
    recurringEvents: false,
    titleOnlyDrafts: false,
    passkeySignIn: false,
    mfa: false,
    passkeys: false,
    passkeysStandalone: false,
    deviceChecksOff: false,
  },
  isLoading: false,
  dismissUpdatePrompt: jest.fn(),
  openStore: jest.fn(),
  retryCheck: jest.fn().mockResolvedValue(undefined),
  refreshConfig: jest.fn().mockResolvedValue(undefined),
};

// ============================================================================
// Setup and teardown helpers
// ============================================================================

/**
 * Apply context mocks before rendering. Call this in beforeEach or at the top
 * of individual tests. This uses jest.mock at the module level for each
 * context module so the hooks return the mocked values.
 */
function applyContextMocks(overrides: ProviderOverrides = {}) {
  const global = { ...defaultGlobalContext, ...overrides.globalContext };
  const saved = { ...defaultSavedEventsContext, ...overrides.savedEventsContext };
  const liked = { ...defaultLikedEventsContext, ...overrides.likedEventsContext };
  const followed = { ...defaultFollowedOrgsContext, ...overrides.followedOrgsContext };
  const postal = { ...defaultPostalCodeContext, ...overrides.postalCodeContext };
  const homeArea = { ...defaultHomeAreaContext, ...overrides.homeAreaContext };
  const connectivity = { ...defaultConnectivityContext, ...overrides.connectivityContext };
  const explore = { ...defaultExploreTabContext, ...overrides.exploreTabContext };
  const orgs = { ...defaultOrganizationsContext, ...overrides.organizationsContext };
  const userOrgs = { ...defaultUserOrganizationsContext, ...overrides.userOrganizationsContext };
  const templates = { ...defaultTemplatesContext, ...overrides.templatesContext };
  const pastEvents = { ...defaultPastEventsContext, ...overrides.pastEventsContext };
  const version = { ...defaultVersionCheckContext, ...overrides.versionCheckContext };

  // Mock each context module's hook
  jest
    .spyOn(require('@/context/GlobalProvider'), 'useGlobalContext')
    .mockReturnValue(global as any);
  jest
    .spyOn(require('@/context/SavedEventsProvider'), 'useSavedEvents')
    .mockReturnValue(saved as any);
  jest
    .spyOn(require('@/context/LikedEventsProvider'), 'useLikedEvents')
    .mockReturnValue(liked as any);
  jest
    .spyOn(require('@/context/FollowedOrgsProvider'), 'useFollowedOrgs')
    .mockReturnValue(followed as any);
  jest
    .spyOn(require('@/context/PostalCodeProvider'), 'usePostalCodes')
    .mockReturnValue(postal as any);
  jest.spyOn(require('@/context/HomeAreaProvider'), 'useHomeArea').mockReturnValue(homeArea as any);
  jest
    .spyOn(require('@/context/ConnectivityProvider'), 'useConnectivity')
    .mockReturnValue(connectivity as any);
  jest
    .spyOn(require('@/context/ExploreTabProvider'), 'useExploreTabContext')
    .mockReturnValue(explore as any);
  jest
    .spyOn(require('@/context/OrganizationsProvider'), 'useOrganizations')
    .mockReturnValue(orgs as any);
  jest
    .spyOn(require('@/context/UserOrganizationsProvider'), 'useUserOrganizations')
    .mockReturnValue(userOrgs as any);
  jest
    .spyOn(require('@/context/UserOrganizationsProvider'), 'useIsOrganizationMember')
    .mockImplementation(
      (organizationId: unknown) =>
        !!organizationId &&
        (userOrgs.userOrganizations ?? []).some((org: any) => org.$id === organizationId)
    );
  jest
    .spyOn(require('@/context/UserOrganizationsProvider'), 'usePlatformOrganization')
    .mockImplementation(
      (organizationId: unknown) =>
        (userOrgs.userOrganizations ?? []).find(
          (org: any) => !!organizationId && org.$id === organizationId && org.is_platform === true
        ) ?? null
    );
  jest
    .spyOn(require('@/context/TemplatesProvider'), 'useTemplates')
    .mockReturnValue(templates as any);
  jest
    .spyOn(require('@/context/PastEventsProvider'), 'usePastEvents')
    .mockReturnValue(pastEvents as any);
  jest
    .spyOn(require('@/context/VersionCheckProvider'), 'useVersionCheck')
    .mockReturnValue(version as any);
  jest
    .spyOn(require('@/context/VersionCheckProvider'), 'useRecurringEventsEnabled')
    .mockReturnValue(version.features.recurringEvents);
  jest
    .spyOn(require('@/context/VersionCheckProvider'), 'useTitleOnlyDraftsEnabled')
    .mockReturnValue(version.features.titleOnlyDrafts === true);
  jest
    .spyOn(require('@/context/VersionCheckProvider'), 'usePasskeySignInEnabled')
    .mockReturnValue(version.features.passkeySignIn === true);
  jest
    .spyOn(require('@/context/VersionCheckProvider'), 'useMfaEnabled')
    .mockReturnValue(version.features.mfa === true);
  jest
    .spyOn(require('@/context/VersionCheckProvider'), 'usePasskeysEnabled')
    .mockReturnValue(version.features.passkeys === true);
  jest
    .spyOn(require('@/context/VersionCheckProvider'), 'usePasskeysStandalone')
    .mockReturnValue(version.features.passkeysStandalone === true);
  jest
    .spyOn(require('@/context/VersionCheckProvider'), 'useDeviceChecksOff')
    .mockReturnValue(version.features.deviceChecksOff === true);
}

// ============================================================================
// Wrapper component
// ============================================================================

// Mirrors the app root: gesture-handler 3 throws when a GestureDetector has no
// GestureHandlerRootView ancestor.
function TestWrapper({ children }: { children: React.ReactNode }) {
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 375, height: 812 },
          insets: { top: 44, left: 0, right: 0, bottom: 34 },
        }}
      >
        {children}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

// ============================================================================
// Main render function
// ============================================================================

export interface RenderWithProvidersOptions extends Omit<RenderOptions, 'wrapper'> {
  providerOverrides?: ProviderOverrides;
}

/**
 * Render a component with all context hooks mocked and SafeAreaProvider wrapper.
 *
 * @example
 * ```tsx
 * const { getByText } = renderWithProviders(<MyScreen />, {
 *   providerOverrides: {
 *     globalContext: { isLogged: true, user: createMockUser() },
 *     savedEventsContext: { savedEventIds: ['event-1'] },
 *   },
 * });
 * ```
 */
export function renderWithProviders(
  ui: React.ReactElement,
  options: RenderWithProvidersOptions = {}
) {
  const { providerOverrides = {}, ...renderOptions } = options;

  // Apply context mocks before rendering
  applyContextMocks(providerOverrides);

  return render(ui, {
    wrapper: TestWrapper,
    ...renderOptions,
  });
}
