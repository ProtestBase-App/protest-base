import React from 'react';
import { act, renderHook } from '@testing-library/react-native';

const mockGetCurrentUser = jest.fn();
jest.mock('@/services/auth.service', () => ({
  getCurrentUser: (...args: unknown[]) => mockGetCurrentUser(...args),
}));

const mockGlobalContext: { user: Record<string, unknown> | null; isLogged: boolean } = {
  user: null,
  isLogged: false,
};
jest.mock('@/context/GlobalProvider', () => ({
  useGlobalContext: () => mockGlobalContext,
}));

jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import {
  readInstagramImportFeature,
  UserFeaturesProvider,
  useUserFeatures,
} from '@/context/UserFeaturesProvider';
import { logger } from '@/utils/logger';

const makeUser = (features?: unknown, id = 'user-1') => ({
  $id: id,
  email: 'organizer@example.org',
  name: 'Organizer',
  ...(features === undefined ? {} : { features }),
});

const signIn = (features?: unknown, id = 'user-1') => {
  mockGlobalContext.user = makeUser(features, id);
  mockGlobalContext.isLogged = true;
};

const signOut = () => {
  mockGlobalContext.user = null;
  mockGlobalContext.isLogged = false;
};

function wrapper({ children }: { children: React.ReactNode }) {
  return <UserFeaturesProvider>{children}</UserFeaturesProvider>;
}

const renderFeatures = () => renderHook(() => useUserFeatures(), { wrapper });

describe('UserFeaturesProvider', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-13T10:00:00Z'));
    signOut();
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  it('throws when used outside the provider', () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useUserFeatures())).toThrow(
      'useUserFeatures must be used within a UserFeaturesProvider'
    );
    consoleSpy.mockRestore();
  });

  describe('readInstagramImportFeature', () => {
    it('accepts the two known values only', () => {
      expect(readInstagramImportFeature({ instagramImport: 'available' })).toBe('available');
      expect(readInstagramImportFeature({ instagramImport: 'temporarily_unavailable' })).toBe(
        'temporarily_unavailable'
      );
      expect(readInstagramImportFeature({ instagramImport: 'beta' })).toBeNull();
      expect(readInstagramImportFeature({ instagramImport: true })).toBeNull();
      expect(readInstagramImportFeature({})).toBeNull();
      expect(readInstagramImportFeature(undefined)).toBeNull();
      expect(readInstagramImportFeature(null)).toBeNull();
      expect(readInstagramImportFeature('available')).toBeNull();
    });
  });

  describe('at launch', () => {
    it('starts from the features of the launch call, with no request', () => {
      signIn({ instagramImport: 'available' });

      const { result } = renderFeatures();

      expect(result.current.instagramImport).toBe('available');
      expect(mockGetCurrentUser).not.toHaveBeenCalled();
    });

    it('hides the feature when the user has no features', () => {
      signIn();
      expect(renderFeatures().result.current.instagramImport).toBeNull();
    });

    it('hides the feature for a value it does not know', () => {
      signIn({ instagramImport: 'coming_soon' });
      expect(renderFeatures().result.current.instagramImport).toBeNull();
    });

    it('hides the feature for a signed out visitor, whatever the stored user says', () => {
      mockGlobalContext.user = makeUser({ instagramImport: 'available' });
      mockGlobalContext.isLogged = false;

      expect(renderFeatures().result.current.instagramImport).toBeNull();
    });
  });

  describe('refreshFeatures', () => {
    it('asks the server and keeps the answer', async () => {
      signIn();
      mockGetCurrentUser.mockResolvedValueOnce(makeUser({ instagramImport: 'available' }));
      const { result } = renderFeatures();

      let answer: unknown;
      await act(async () => {
        answer = await result.current.refreshFeatures();
      });

      expect(answer).toBe('available');
      expect(result.current.instagramImport).toBe('available');
      expect(mockGetCurrentUser).toHaveBeenCalledTimes(1);
    });

    it('hides a feature the server no longer lists', async () => {
      signIn({ instagramImport: 'available' });
      mockGetCurrentUser.mockResolvedValueOnce(makeUser());
      const { result } = renderFeatures();

      await act(async () => {
        await result.current.refreshFeatures();
      });

      expect(result.current.instagramImport).toBeNull();
    });

    it('asks again only after a minute', async () => {
      signIn();
      mockGetCurrentUser.mockResolvedValue(makeUser({ instagramImport: 'available' }));
      const { result } = renderFeatures();

      await act(async () => {
        await result.current.refreshFeatures();
      });
      jest.setSystemTime(new Date('2026-12-13T10:00:59Z'));
      await act(async () => {
        await result.current.refreshFeatures();
      });
      expect(mockGetCurrentUser).toHaveBeenCalledTimes(1);

      jest.setSystemTime(new Date('2026-12-13T10:01:01Z'));
      await act(async () => {
        await result.current.refreshFeatures();
      });
      expect(mockGetCurrentUser).toHaveBeenCalledTimes(2);
    });

    it('asks at once when forced, and returns the new answer', async () => {
      signIn();
      mockGetCurrentUser
        .mockResolvedValueOnce(makeUser({ instagramImport: 'available' }))
        .mockResolvedValueOnce(makeUser());
      const { result } = renderFeatures();

      await act(async () => {
        await result.current.refreshFeatures();
      });
      let forced: unknown = 'unset';
      await act(async () => {
        forced = await result.current.refreshFeatures({ force: true });
      });

      expect(forced).toBeNull();
      expect(result.current.instagramImport).toBeNull();
      expect(mockGetCurrentUser).toHaveBeenCalledTimes(2);
    });

    it('sends one request for calls made at the same time', async () => {
      signIn();
      mockGetCurrentUser.mockResolvedValue(makeUser({ instagramImport: 'available' }));
      const { result } = renderFeatures();

      await act(async () => {
        await Promise.all([
          result.current.refreshFeatures(),
          result.current.refreshFeatures({ force: true }),
        ]);
      });

      expect(mockGetCurrentUser).toHaveBeenCalledTimes(1);
    });

    it('keeps the last value when the request fails', async () => {
      signIn({ instagramImport: 'available' });
      mockGetCurrentUser.mockRejectedValueOnce(new Error('Network Error'));
      const { result } = renderFeatures();

      let answer: unknown;
      await act(async () => {
        answer = await result.current.refreshFeatures();
      });

      expect(answer).toBe('available');
      expect(result.current.instagramImport).toBe('available');
      expect(logger.warn).toHaveBeenCalledWith('[UserFeatures] Could not refresh the features', {
        error: 'Network Error',
      });
    });

    it('asks again after a failed request', async () => {
      signIn();
      mockGetCurrentUser
        .mockRejectedValueOnce('offline')
        .mockResolvedValueOnce(makeUser({ instagramImport: 'available' }));
      const { result } = renderFeatures();

      await act(async () => {
        await result.current.refreshFeatures();
      });
      await act(async () => {
        await result.current.refreshFeatures();
      });

      expect(mockGetCurrentUser).toHaveBeenCalledTimes(2);
      expect(result.current.instagramImport).toBe('available');
    });

    it('hides the feature when the server knows no signed in user', async () => {
      signIn({ instagramImport: 'available' });
      mockGetCurrentUser.mockResolvedValueOnce(null);
      const { result } = renderFeatures();

      await act(async () => {
        await result.current.refreshFeatures();
      });

      expect(result.current.instagramImport).toBeNull();
    });

    it('hides the feature when the answer is about another user', async () => {
      signIn({ instagramImport: 'available' });
      mockGetCurrentUser.mockResolvedValueOnce(
        makeUser({ instagramImport: 'available' }, 'user-2')
      );
      const { result } = renderFeatures();

      await act(async () => {
        await result.current.refreshFeatures();
      });

      expect(result.current.instagramImport).toBeNull();
    });

    it('sends nothing for a signed out visitor', async () => {
      const { result } = renderFeatures();

      let answer: unknown = 'unset';
      await act(async () => {
        answer = await result.current.refreshFeatures({ force: true });
      });

      expect(answer).toBeNull();
      expect(mockGetCurrentUser).not.toHaveBeenCalled();
    });
  });

  describe('when the user changes', () => {
    it('forgets the answer on sign out', async () => {
      signIn();
      mockGetCurrentUser.mockResolvedValueOnce(makeUser({ instagramImport: 'available' }));
      const { result, rerender } = renderFeatures();
      await act(async () => {
        await result.current.refreshFeatures();
      });
      expect(result.current.instagramImport).toBe('available');

      signOut();
      rerender({});

      expect(result.current.instagramImport).toBeNull();
    });

    it('does not show one user the answer of another', async () => {
      signIn(undefined, 'user-1');
      mockGetCurrentUser.mockResolvedValueOnce(makeUser({ instagramImport: 'available' }));
      const { result, rerender } = renderFeatures();
      await act(async () => {
        await result.current.refreshFeatures();
      });

      signIn(undefined, 'user-2');
      rerender({});
      expect(result.current.instagramImport).toBeNull();

      mockGetCurrentUser.mockResolvedValueOnce(makeUser(undefined, 'user-2'));
      await act(async () => {
        await result.current.refreshFeatures();
      });
      expect(mockGetCurrentUser).toHaveBeenCalledTimes(2);
      expect(result.current.instagramImport).toBeNull();
    });

    it('asks again when the same user signs in again, and forgets the earlier answer', async () => {
      signIn(undefined, 'user-1');
      mockGetCurrentUser.mockResolvedValueOnce(makeUser({ instagramImport: 'available' }));
      const { result, rerender } = renderFeatures();
      await act(async () => {
        await result.current.refreshFeatures();
      });

      signOut();
      rerender({});
      signIn(undefined, 'user-1');
      rerender({});
      expect(result.current.instagramImport).toBeNull();

      mockGetCurrentUser.mockResolvedValueOnce(makeUser());
      await act(async () => {
        await result.current.refreshFeatures();
      });
      expect(mockGetCurrentUser).toHaveBeenCalledTimes(2);
      expect(result.current.instagramImport).toBeNull();
    });

    it('is not stuck on a request that never came back before the sign out', async () => {
      signIn(undefined, 'user-1');
      mockGetCurrentUser.mockReturnValueOnce(new Promise(() => {}));
      const { result, rerender } = renderFeatures();
      act(() => {
        void result.current.refreshFeatures();
      });

      signOut();
      rerender({});
      signIn(undefined, 'user-1');
      rerender({});
      mockGetCurrentUser.mockResolvedValueOnce(makeUser({ instagramImport: 'available' }));
      let answer: unknown;
      await act(async () => {
        answer = await result.current.refreshFeatures();
      });

      expect(answer).toBe('available');
      expect(result.current.instagramImport).toBe('available');
    });

    it('drops the answer of an earlier session of the same user', async () => {
      signIn(undefined, 'user-1');
      let answerFirst: (user: unknown) => void = () => {};
      mockGetCurrentUser.mockReturnValueOnce(
        new Promise((resolve) => {
          answerFirst = resolve;
        })
      );
      const { result, rerender } = renderFeatures();
      let pending: Promise<unknown> = Promise.resolve();
      act(() => {
        pending = result.current.refreshFeatures();
      });

      signOut();
      rerender({});
      signIn(undefined, 'user-1');
      rerender({});
      await act(async () => {
        answerFirst(makeUser({ instagramImport: 'available' }));
        await pending;
      });

      expect(result.current.instagramImport).toBeNull();
    });

    it('drops an answer that arrives after the user changed', async () => {
      signIn(undefined, 'user-1');
      let answerFirst: (user: unknown) => void = () => {};
      mockGetCurrentUser.mockReturnValueOnce(
        new Promise((resolve) => {
          answerFirst = resolve;
        })
      );
      const { result, rerender } = renderFeatures();
      let pending: Promise<unknown> = Promise.resolve();
      act(() => {
        pending = result.current.refreshFeatures();
      });

      signIn(undefined, 'user-2');
      rerender({});
      await act(async () => {
        answerFirst(makeUser({ instagramImport: 'available' }, 'user-1'));
        await pending;
      });

      expect(result.current.instagramImport).toBeNull();
    });
  });

  describe('markInstagramImportUnavailable', () => {
    it('disables the feature and lets the server decide again next time', async () => {
      signIn();
      mockGetCurrentUser.mockResolvedValue(makeUser({ instagramImport: 'available' }));
      const { result } = renderFeatures();
      await act(async () => {
        await result.current.refreshFeatures();
      });

      act(() => result.current.markInstagramImportUnavailable());
      expect(result.current.instagramImport).toBe('temporarily_unavailable');

      await act(async () => {
        await result.current.refreshFeatures();
      });
      expect(mockGetCurrentUser).toHaveBeenCalledTimes(2);
      expect(result.current.instagramImport).toBe('available');
    });

    it('works from the launch value', () => {
      signIn({ instagramImport: 'available' });
      const { result } = renderFeatures();

      act(() => result.current.markInstagramImportUnavailable());

      expect(result.current.instagramImport).toBe('temporarily_unavailable');
    });

    it('never shows the feature to a user who does not have it', () => {
      signIn();
      const { result } = renderFeatures();

      act(() => result.current.markInstagramImportUnavailable());

      expect(result.current.instagramImport).toBeNull();
    });

    it('does nothing for a signed out visitor', () => {
      const { result } = renderFeatures();

      act(() => result.current.markInstagramImportUnavailable());

      expect(result.current.instagramImport).toBeNull();
    });

    it('is not undone by a request that was already on its way', async () => {
      signIn({ instagramImport: 'available' });
      let answerFirst: (user: unknown) => void = () => {};
      mockGetCurrentUser
        .mockReturnValueOnce(
          new Promise((resolve) => {
            answerFirst = resolve;
          })
        )
        .mockResolvedValueOnce(makeUser({ instagramImport: 'temporarily_unavailable' }));
      const { result } = renderFeatures();
      let pending: Promise<unknown> = Promise.resolve();
      act(() => {
        pending = result.current.refreshFeatures();
      });

      act(() => result.current.markInstagramImportUnavailable());
      let late: unknown;
      await act(async () => {
        answerFirst(makeUser({ instagramImport: 'available' }));
        late = await pending;
      });

      expect(late).toBe('temporarily_unavailable');
      expect(result.current.instagramImport).toBe('temporarily_unavailable');

      await act(async () => {
        await result.current.refreshFeatures();
      });
      expect(mockGetCurrentUser).toHaveBeenCalledTimes(2);
    });
  });
});
