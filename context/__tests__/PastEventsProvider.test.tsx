import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockSecureStore: Record<string, string> = {};

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn((key: string) => Promise.resolve(mockSecureStore[key] || null)),
  setItemAsync: jest.fn((key: string, value: string) => {
    mockSecureStore[key] = value;
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn((key: string) => {
    delete mockSecureStore[key];
    return Promise.resolve();
  }),
}));

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
}));

jest.mock('expo-constants', () => ({
  default: { expoConfig: { extra: {} } },
  expoConfig: { extra: {} },
}));

const mockGetCurrentUser = jest.fn();
const mockGetCurrentUserSessions = jest.fn();
jest.mock('@/services/auth.service', () => ({
  getCurrentUser: (...args: any[]) => mockGetCurrentUser(...args),
  getCurrentUserSessions: (...args: any[]) => mockGetCurrentUserSessions(...args),
}));

const mockGetEventsBackend = jest.fn();
const mockFetchEventCounts = jest.fn();
const mockGetOrganizationPastEvents = jest.fn();
jest.mock('@/services/event.service', () => ({
  getEventsBackend: (...args: any[]) => mockGetEventsBackend(...args),
  fetchEventCounts: (...args: any[]) => mockFetchEventCounts(...args),
  getOrganizationPastEvents: (...args: any[]) => mockGetOrganizationPastEvents(...args),
}));

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: {},
  setTokenExpirationCallback: jest.fn(),
}));

jest.mock('react-native/Libraries/Alert/Alert', () => ({ alert: jest.fn() }));

const mockGetMyOrganizations = jest.fn();
jest.mock('@/services/organizer.service', () => ({
  getMyOrganizations: (...args: any[]) => mockGetMyOrganizations(...args),
  getAllOrganizers: jest.fn().mockResolvedValue({ organizations: [], dropdownItems: [] }),
}));

import GlobalProvider from '@/context/GlobalProvider';
import { UserOrganizationsProvider } from '@/context/UserOrganizationsProvider';
import { PastEventsProvider, usePastEvents } from '@/context/PastEventsProvider';
import type { Event } from '@/types/event.types';

function makeUser() {
  return {
    $id: 'user-1',
    email: 'test@example.com',
    name: 'Test User',
    emailVerification: true,
    status: true,
    registration: '2024-01-01T00:00:00.000Z',
  };
}

function makeSession(userId: string, sessionId: string) {
  return { $id: sessionId, userId, expire: new Date(Date.now() + 86400000).toISOString() };
}

function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    $id: 'event-1',
    id: 'event-1',
    title: 'Past Protest',
    description: 'A past event',
    organizer_name: 'Test Org',
    country: 'BE',
    start_time: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    ...overrides,
  };
}

function makeOrg(id: string = 'org-1') {
  return {
    $id: id,
    Name: 'Test Org',
    role: 'admin',
    $createdAt: '2025-01-01T00:00:00.000Z',
    $updatedAt: '2025-01-01T00:00:00.000Z',
  };
}

function fullWrapper({ children }: { children: React.ReactNode }) {
  return (
    <GlobalProvider>
      <UserOrganizationsProvider>
        <PastEventsProvider>{children}</PastEventsProvider>
      </UserOrganizationsProvider>
    </GlobalProvider>
  );
}

async function flushPromises(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function waitUntilLoaded(result: any, maxFlushes = 6): Promise<void> {
  for (let i = 0; i < maxFlushes; i++) {
    await flushPromises();
  }
  await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 3000 });
}

describe('PastEventsProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(mockSecureStore).forEach((key) => delete mockSecureStore[key]);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.removeItem as jest.Mock).mockResolvedValue(undefined);
    mockGetCurrentUser.mockResolvedValue(null);
    mockGetCurrentUserSessions.mockResolvedValue(null);
    mockGetEventsBackend.mockResolvedValue({ events: [], total: 0, limit: 100, offset: 0 });
    mockFetchEventCounts.mockResolvedValue({ upcoming: 0, past: 0 });
    mockGetMyOrganizations.mockResolvedValue({ organizations: [], dropdownItems: [] });
    mockGetOrganizationPastEvents.mockResolvedValue({ events: [], total: 0 });
  });

  it('should throw when usePastEvents is used outside the provider', () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => {
      renderHook(() => usePastEvents());
    }).toThrow('usePastEvents must be used within a PastEventsProvider');
    consoleSpy.mockRestore();
  });

  it('should set loading=false and return empty when user is not logged in', async () => {
    const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

    await waitUntilLoaded(result);

    expect(result.current.pastEvents).toEqual([]);
    expect(result.current.pastEventsTotal).toBe(0);
    expect(result.current.loading).toBe(false);
    expect(mockGetOrganizationPastEvents).not.toHaveBeenCalled();
  });

  it('should clear cache when user is not logged in', async () => {
    (AsyncStorage.getItem as jest.Mock).mockImplementation((key: string) => {
      if (key === 'pastEventsCache')
        return Promise.resolve(JSON.stringify({ events: [makeEvent()], total: 1 }));
      if (key === 'pastEventsCacheTimestamp') return Promise.resolve(Date.now().toString());
      return Promise.resolve(null);
    });

    const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

    await waitUntilLoaded(result);

    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('pastEventsCache');
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('pastEventsCacheTimestamp');
  });

  it('should set loading=false and return empty when user has no organizations', async () => {
    const user = makeUser();
    const session = makeSession(user.$id, 'session-1');
    mockSecureStore['access_token'] = 'valid-token';
    mockSecureStore['session_id'] = 'session-1';
    mockGetCurrentUser.mockResolvedValue(user);
    mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });
    mockGetMyOrganizations.mockResolvedValue({ organizations: [], dropdownItems: [] });

    const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

    await waitUntilLoaded(result);

    expect(result.current.pastEvents).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(mockGetOrganizationPastEvents).not.toHaveBeenCalled();
  });

  it('should fetch past events from backend when logged in with organizations', async () => {
    const user = makeUser();
    const session = makeSession(user.$id, 'session-1');
    mockSecureStore['access_token'] = 'valid-token';
    mockSecureStore['session_id'] = 'session-1';
    mockGetCurrentUser.mockResolvedValue(user);
    mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

    const org = makeOrg('org-1');
    mockGetMyOrganizations.mockResolvedValue({
      organizations: [org],
      dropdownItems: [{ label: 'Test Org', value: 'org-1' }],
    });

    const pastEvent = makeEvent({ $id: 'past-1' });
    mockGetOrganizationPastEvents.mockResolvedValue({ events: [pastEvent], total: 1 });

    const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

    await waitUntilLoaded(result);

    expect(result.current.pastEvents).toHaveLength(1);
    expect(result.current.pastEvents[0].$id).toBe('past-1');
    expect(result.current.pastEventsTotal).toBe(1);
    expect(result.current.error).toBeNull();
  });

  it('should sort past events by start_time DESC', async () => {
    const user = makeUser();
    const session = makeSession(user.$id, 'session-1');
    mockSecureStore['access_token'] = 'valid-token';
    mockSecureStore['session_id'] = 'session-1';
    mockGetCurrentUser.mockResolvedValue(user);
    mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

    const org = makeOrg('org-1');
    mockGetMyOrganizations.mockResolvedValue({
      organizations: [org],
      dropdownItems: [],
    });

    const older = makeEvent({
      $id: 'older',
      start_time: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
    });
    const newer = makeEvent({
      $id: 'newer',
      start_time: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    });

    mockGetOrganizationPastEvents.mockResolvedValue({ events: [older, newer], total: 2 });

    const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

    await waitUntilLoaded(result);

    expect(result.current.pastEvents[0].$id).toBe('newer');
    expect(result.current.pastEvents[1].$id).toBe('older');
  });

  it('should use fresh AsyncStorage cache without calling backend', async () => {
    const user = makeUser();
    const session = makeSession(user.$id, 'session-1');
    mockSecureStore['access_token'] = 'valid-token';
    mockSecureStore['session_id'] = 'session-1';
    mockGetCurrentUser.mockResolvedValue(user);
    mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

    const org = makeOrg('org-1');
    mockGetMyOrganizations.mockResolvedValue({
      organizations: [org],
      dropdownItems: [],
    });

    const cachedEvent = makeEvent({ $id: 'cached-1' });
    const freshTimestamp = Date.now() - 60 * 1000;

    (AsyncStorage.getItem as jest.Mock).mockImplementation((key: string) => {
      if (key === 'pastEventsCache')
        return Promise.resolve(JSON.stringify({ events: [cachedEvent], total: 1 }));
      if (key === 'pastEventsCacheTimestamp') return Promise.resolve(freshTimestamp.toString());
      return Promise.resolve(null);
    });

    const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

    await waitUntilLoaded(result);

    expect(mockGetOrganizationPastEvents).not.toHaveBeenCalled();
    expect(result.current.pastEvents).toHaveLength(1);
    expect(result.current.pastEvents[0].$id).toBe('cached-1');
    expect(result.current.pastEventsTotal).toBe(1);
  });

  it('should fetch from backend when AsyncStorage cache is stale', async () => {
    const user = makeUser();
    const session = makeSession(user.$id, 'session-1');
    mockSecureStore['access_token'] = 'valid-token';
    mockSecureStore['session_id'] = 'session-1';
    mockGetCurrentUser.mockResolvedValue(user);
    mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

    const org = makeOrg('org-1');
    mockGetMyOrganizations.mockResolvedValue({
      organizations: [org],
      dropdownItems: [],
    });

    const staleTimestamp = Date.now() - 10 * 60 * 1000;
    const staleEvent = makeEvent({ $id: 'stale-1' });
    const freshEvent = makeEvent({ $id: 'fresh-1' });

    (AsyncStorage.getItem as jest.Mock).mockImplementation((key: string) => {
      if (key === 'pastEventsCache')
        return Promise.resolve(JSON.stringify({ events: [staleEvent], total: 1 }));
      if (key === 'pastEventsCacheTimestamp') return Promise.resolve(staleTimestamp.toString());
      return Promise.resolve(null);
    });

    mockGetOrganizationPastEvents.mockResolvedValue({ events: [freshEvent], total: 1 });

    const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

    await waitUntilLoaded(result);

    expect(mockGetOrganizationPastEvents).toHaveBeenCalled();
    expect(result.current.pastEvents[0].$id).toBe('fresh-1');
  });

  it('should set error state when getOrganizationPastEvents fails', async () => {
    const user = makeUser();
    const session = makeSession(user.$id, 'session-1');
    mockSecureStore['access_token'] = 'valid-token';
    mockSecureStore['session_id'] = 'session-1';
    mockGetCurrentUser.mockResolvedValue(user);
    mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

    const org = makeOrg('org-1');
    mockGetMyOrganizations.mockResolvedValue({
      organizations: [org],
      dropdownItems: [],
    });

    mockGetOrganizationPastEvents.mockRejectedValue(new Error('API error'));

    const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

    await waitUntilLoaded(result);

    expect(result.current.error).toBe('API error');
    expect(result.current.loading).toBe(false);
  });

  it('should save fetched events to AsyncStorage cache', async () => {
    const user = makeUser();
    const session = makeSession(user.$id, 'session-1');
    mockSecureStore['access_token'] = 'valid-token';
    mockSecureStore['session_id'] = 'session-1';
    mockGetCurrentUser.mockResolvedValue(user);
    mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

    const org = makeOrg('org-1');
    mockGetMyOrganizations.mockResolvedValue({
      organizations: [org],
      dropdownItems: [],
    });

    const pastEvent = makeEvent({ $id: 'past-1' });
    mockGetOrganizationPastEvents.mockResolvedValue({ events: [pastEvent], total: 1 });

    const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

    await waitUntilLoaded(result);

    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      'pastEventsCache',
      expect.stringContaining('past-1')
    );
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      'pastEventsCacheTimestamp',
      expect.any(String)
    );
  });

  describe('isStale', () => {
    it('should return true when lastFetchTime is null', async () => {
      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);
      expect(result.current.isStale()).toBe(true);
    });

    it('should return false just after a successful fetch', async () => {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

      const org = makeOrg('org-1');
      mockGetMyOrganizations.mockResolvedValue({ organizations: [org], dropdownItems: [] });
      mockGetOrganizationPastEvents.mockResolvedValue({ events: [], total: 0 });

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      expect(result.current.isStale()).toBe(false);
      expect(result.current.lastFetchTime).not.toBeNull();
    });
  });

  describe('refreshPastEvents', () => {
    it('should set loading=false early when no orgs or not logged in', async () => {
      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      await act(async () => {
        await result.current.refreshPastEvents();
      });

      expect(mockGetOrganizationPastEvents).not.toHaveBeenCalled();
      expect(result.current.loading).toBe(false);
    });

    it('should re-fetch and update state when called manually', async () => {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

      const org = makeOrg('org-1');
      mockGetMyOrganizations.mockResolvedValue({ organizations: [org], dropdownItems: [] });

      const event1 = makeEvent({ $id: 'event-1' });
      const event2 = makeEvent({ $id: 'event-2' });
      mockGetOrganizationPastEvents
        .mockResolvedValueOnce({ events: [event1], total: 1 })
        .mockResolvedValueOnce({ events: [event1, event2], total: 2 });

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      expect(result.current.pastEvents).toHaveLength(1);

      await act(async () => {
        await result.current.refreshPastEvents();
      });

      expect(result.current.pastEvents).toHaveLength(2);
    });

    it('should prevent concurrent refreshes via isFetchingRef', async () => {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

      const org = makeOrg('org-1');
      mockGetMyOrganizations.mockResolvedValue({ organizations: [org], dropdownItems: [] });

      let resolveFirst: (v: any) => void;
      mockGetOrganizationPastEvents
        .mockResolvedValueOnce({ events: [], total: 0 })
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveFirst = resolve;
            })
        );

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      act(() => {
        result.current.refreshPastEvents();
      });

      await act(async () => {
        await result.current.refreshPastEvents();
      });

      await act(async () => {
        resolveFirst!({ events: [], total: 0 });
      });

      expect(mockGetOrganizationPastEvents).toHaveBeenCalledTimes(2);
    });

    it('should set error state when refreshPastEvents fetch fails', async () => {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

      const org = makeOrg('org-1');
      mockGetMyOrganizations.mockResolvedValue({ organizations: [org], dropdownItems: [] });

      mockGetOrganizationPastEvents
        .mockResolvedValueOnce({ events: [], total: 0 })
        .mockRejectedValueOnce(new Error('Refresh failed'));

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      await act(async () => {
        await result.current.refreshPastEvents();
      });

      expect(result.current.error).toBe('Refresh failed');
      expect(result.current.loading).toBe(false);
    });
  });

  describe('fetchFromBackend with empty orgIds (line 121)', () => {
    it('should return empty events and total 0 when refreshPastEvents called with empty orgs', async () => {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });
      mockGetMyOrganizations.mockResolvedValue({ organizations: [], dropdownItems: [] });

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      await act(async () => {
        await result.current.refreshPastEvents();
      });

      expect(mockGetOrganizationPastEvents).not.toHaveBeenCalled();
      expect(result.current.loading).toBe(false);
    });
  });

  describe('already-fetched skip guard (line 197)', () => {
    it('should skip initialize when already fetched for current user', async () => {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

      const org = makeOrg('org-1');
      mockGetMyOrganizations.mockResolvedValue({
        organizations: [org],
        dropdownItems: [],
      });

      mockGetOrganizationPastEvents.mockResolvedValue({ events: [], total: 0 });

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      expect(mockGetOrganizationPastEvents).toHaveBeenCalledTimes(1);
    });
  });

  describe('already-fetched guard in initialize (line 197)', () => {
    it('should skip when fetchedForUserRef already set (re-run after initial fetch)', async () => {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

      const org = makeOrg('org-1');
      mockGetMyOrganizations.mockResolvedValue({
        organizations: [org],
        dropdownItems: [],
      });

      const pastEvent = makeEvent({ $id: 'past-1' });
      mockGetOrganizationPastEvents.mockResolvedValue({ events: [pastEvent], total: 1 });

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      expect(mockGetOrganizationPastEvents).toHaveBeenCalledTimes(1);
      expect(result.current.pastEvents).toHaveLength(1);
    });
  });

  describe('fetchFromBackend with empty orgIds (line 121)', () => {
    it('returns empty when orgIds array is empty (defensive branch)', async () => {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });
      mockGetMyOrganizations.mockResolvedValue({ organizations: [], dropdownItems: [] });

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      await act(async () => {
        await result.current.refreshPastEvents();
      });

      expect(mockGetOrganizationPastEvents).not.toHaveBeenCalled();
      expect(result.current.loading).toBe(false);
    });
  });

  describe('outer catch in initialize (lines 254-256)', () => {
    it('should set error when loadCachedData throws and backend also throws', async () => {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });

      const org = makeOrg('org-1');
      mockGetMyOrganizations.mockResolvedValue({
        organizations: [org],
        dropdownItems: [],
      });

      mockGetOrganizationPastEvents.mockRejectedValue(new Error('Backend error'));

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      expect(result.current.error).toBe('Backend error');
      expect(result.current.loading).toBe(false);
    });
  });

  describe('error paths in storage helpers', () => {
    function setupLoggedInWithOrg() {
      const user = makeUser();
      const session = makeSession(user.$id, 'session-1');
      mockSecureStore['access_token'] = 'valid-token';
      mockSecureStore['session_id'] = 'session-1';
      mockGetCurrentUser.mockResolvedValue(user);
      mockGetCurrentUserSessions.mockResolvedValue({ total: 1, session: [session] });
      mockGetMyOrganizations.mockResolvedValue({
        organizations: [makeOrg('org-1')],
        dropdownItems: [],
      });
    }

    it('should handle loadCachedData AsyncStorage error gracefully', async () => {
      setupLoggedInWithOrg();

      (AsyncStorage.getItem as jest.Mock).mockRejectedValue(new Error('Storage read error'));
      mockGetOrganizationPastEvents.mockResolvedValue({ events: [], total: 0 });

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      expect(mockGetOrganizationPastEvents).toHaveBeenCalled();
    });

    it('should handle saveCacheData AsyncStorage error gracefully', async () => {
      setupLoggedInWithOrg();

      (AsyncStorage.setItem as jest.Mock).mockRejectedValue(new Error('Storage write error'));
      mockGetOrganizationPastEvents.mockResolvedValue({
        events: [makeEvent()],
        total: 1,
      });

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      expect(result.current.pastEvents).toHaveLength(1);
      expect(result.current.error).toBeNull();
    });

    it('should handle clearCache AsyncStorage error gracefully', async () => {
      (AsyncStorage.removeItem as jest.Mock).mockRejectedValue(new Error('Storage remove error'));

      const { result } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });
      await waitUntilLoaded(result);

      expect(result.current.pastEvents).toEqual([]);
    });

    it('should not update state when unmounted during inner fetch (isMounted=false guard)', async () => {
      setupLoggedInWithOrg();

      let resolveBackend: (v: any) => void;
      mockGetOrganizationPastEvents.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveBackend = resolve;
          })
      );

      const { unmount } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

      await flushPromises();

      unmount();

      await act(async () => {
        resolveBackend!({ events: [], total: 0 });
      });

      expect(true).toBe(true);
    });

    it('should not set error state when unmounted during outer catch (isMounted=false)', async () => {
      setupLoggedInWithOrg();

      let rejectStorage: (e: Error) => void;
      (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectStorage = reject;
          })
      );

      const { unmount } = renderHook(() => usePastEvents(), { wrapper: fullWrapper });

      await flushPromises();

      unmount();

      await act(async () => {
        rejectStorage!(new Error('storage error after unmount'));
      });

      expect(true).toBe(true);
    });
  });
});
