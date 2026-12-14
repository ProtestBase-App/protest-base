const mockStart = jest.fn();
const mockGet = jest.fn();

jest.mock('@/services/api', () => ({ __esModule: true, default: {} }));

jest.mock('@/services/instagramImport.service', () => ({
  ...jest.requireActual('@/services/instagramImport.service'),
  startInstagramImport: (...args: unknown[]) => mockStart(...args),
  getInstagramImport: (...args: unknown[]) => mockGet(...args),
}));

const mockFeatures = {
  instagramImport: 'available',
  refreshFeatures: jest.fn(),
  markInstagramImportUnavailable: jest.fn(),
};
jest.mock('@/context/UserFeaturesProvider', () => ({
  useUserFeatures: () => mockFeatures,
}));

import { AppState } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { useInstagramImport } from '@/hooks/useInstagramImport';
import { InstagramImportError } from '@/services/instagramImport.service';
import type {
  InstagramImportOccurrence,
  InstagramImportResult,
} from '@/types/instagramImport.types';

const POST_LINK = 'https://www.instagram.com/p/DAbCdEfGhIj/';

const occurrence: InstagramImportOccurrence = {
  label: null,
  date: '2027-06-12',
  start: '14:00',
  end_date: null,
  end: null,
  all_day: false,
  start_time: '2027-06-12T12:00:00.000Z',
  end_time: null,
  unverified: [],
};

const makeResult = (
  overrides: {
    occurrences?: InstagramImportOccurrence[];
    existingEventId?: string | null;
  } = {}
): InstagramImportResult => ({
  prefill: {
    title: 'March',
    description: '',
    categories: [],
    images: [],
    start_time: null,
    end_time: null,
    all_day: false,
    street_address: '',
    postal_code: '',
    city: '',
    country: '',
    website_url: POST_LINK,
  },
  occurrences: overrides.occurrences ?? [occurrence],
  hints: {
    notAnEvent: false,
    missing: [],
    unverified: [],
    pastDatesDropped: false,
    countryUnsupported: false,
    defaultImage: false,
    existingEventId: overrides.existingEventId ?? null,
    existingEventStatus: null,
  },
});

const pending = (
  stage: 'fetching' | 'reading' = 'fetching',
  rateLimitRemaining: number | null = 140
) => ({
  view: { status: 'pending', stage },
  rateLimitRemaining,
});
const done = (result: InstagramImportResult = makeResult()) => ({
  view: { status: 'done', result },
  rateLimitRemaining: 140,
});
const failed = (reason: string) => ({
  view: { status: 'failed', reason },
  rateLimitRemaining: 140,
});

const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

const renderImport = (focused = true) =>
  renderHook(
    ({ isFocused }: { isFocused: boolean }) => useInstagramImport({ focused: isFocused }),
    {
      initialProps: { isFocused: focused },
    }
  );

type Rendered = ReturnType<typeof renderImport>;

const startImport = async (rendered: Rendered, link = POST_LINK) => {
  let trouble: unknown;
  await act(async () => {
    trouble = await rendered.result.current.start(link);
  });
  return trouble;
};

describe('useInstagramImport', () => {
  let appStateListener: (state: string) => void = () => {};

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-13T10:00:00Z'));
    mockStart.mockResolvedValue('imp-1');
    mockGet.mockResolvedValue(pending());
    mockFeatures.refreshFeatures.mockResolvedValue('available');
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      appStateListener = listener as (state: string) => void;
      return { remove: jest.fn() } as never;
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('starts on the link step', () => {
    const { result } = renderImport();

    expect(result.current.step).toEqual({ name: 'link' });
    expect(result.current.linkError).toBeNull();
    expect(result.current.checking).toBe(false);
  });

  describe('starting an import', () => {
    it('shows the fetching stage from the tap, before the server answers', async () => {
      let answer: (id: string) => void = () => {};
      mockStart.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        })
      );
      const rendered = renderImport();

      act(() => {
        void rendered.result.current.start(POST_LINK);
      });

      expect(rendered.result.current.step).toEqual({ name: 'progress', stage: 'fetching' });
      expect(mockStart).toHaveBeenCalledWith(POST_LINK);

      await act(async () => {
        answer('imp-1');
      });
      expect(rendered.result.current.step).toEqual({ name: 'progress', stage: 'fetching' });
    });

    it.each(['invalid_link', 'only_posts', 'link_refused'] as const)(
      'goes back to the link with the %s message',
      async (kind) => {
        mockStart.mockRejectedValue(new InstagramImportError(kind));
        const rendered = renderImport();

        const trouble = await startImport(rendered);

        expect(trouble).toBeNull();
        expect(rendered.result.current.step).toEqual({ name: 'link' });
        expect(rendered.result.current.linkError).toBe(kind);
        expect(mockGet).not.toHaveBeenCalled();
      }
    );

    it('clears the link message when the next attempt starts', async () => {
      mockStart.mockRejectedValueOnce(new InstagramImportError('invalid_link'));
      const rendered = renderImport();
      await startImport(rendered);

      await startImport(rendered);

      expect(rendered.result.current.linkError).toBeNull();
      expect(rendered.result.current.step.name).toBe('progress');
    });

    it('marks the feature unavailable on a 503', async () => {
      mockStart.mockRejectedValue(new InstagramImportError('unavailable'));
      const rendered = renderImport();

      await startImport(rendered);

      expect(rendered.result.current.step).toEqual({ name: 'unavailable' });
      expect(mockFeatures.markInstagramImportUnavailable).toHaveBeenCalledTimes(1);
    });

    it('leaves when the grant is gone', async () => {
      mockStart.mockRejectedValue(new InstagramImportError('not_found'));
      mockFeatures.refreshFeatures.mockResolvedValue(null);
      const rendered = renderImport();

      await startImport(rendered);

      expect(mockFeatures.refreshFeatures).toHaveBeenCalledWith({ force: true });
      expect(rendered.result.current.step).toEqual({ name: 'revoked' });
    });

    it('reports a plain failure for a 404 while the grant is still there', async () => {
      mockStart.mockRejectedValue(new InstagramImportError('not_found'));
      const rendered = renderImport();

      const trouble = await startImport(rendered);

      expect(trouble).toBe('unknown');
      expect(rendered.result.current.step).toEqual({ name: 'link' });
      expect(rendered.result.current.linkError).toBeNull();
    });

    it('shows the rate limited step, with the time to try again', async () => {
      mockStart.mockRejectedValue(new InstagramImportError('rate_limited', 120));
      const rendered = renderImport();

      await startImport(rendered);

      expect(rendered.result.current.step).toEqual({
        name: 'rateLimited',
        retryAt: Date.now() + 120_000,
        during: 'start',
      });
    });

    it.each(['network', 'timeout', 'unknown'] as const)(
      'goes back to the link and reports a %s failure',
      async (kind) => {
        mockStart.mockRejectedValue(new InstagramImportError(kind));
        const rendered = renderImport();

        const trouble = await startImport(rendered);

        expect(trouble).toBe(kind);
        expect(rendered.result.current.step).toEqual({ name: 'link' });
      }
    );

    it('reads an error that is not from the service as unknown', async () => {
      mockStart.mockRejectedValue(new Error('boom'));
      const rendered = renderImport();

      expect(await startImport(rendered)).toBe('unknown');
    });

    it('sends the same link again on retry', async () => {
      mockStart.mockRejectedValueOnce(new InstagramImportError('timeout'));
      const rendered = renderImport();
      await startImport(rendered);

      await act(async () => {
        await rendered.result.current.retry();
      });

      expect(mockStart).toHaveBeenCalledTimes(2);
      expect(mockStart).toHaveBeenLastCalledWith(POST_LINK);
      expect(rendered.result.current.step.name).toBe('progress');
    });
  });

  describe('polling', () => {
    it('asks first after 2 seconds, then every 2 seconds', async () => {
      const rendered = renderImport();
      await startImport(rendered);

      await advance(1999);
      expect(mockGet).not.toHaveBeenCalled();

      await advance(1);
      expect(mockGet).toHaveBeenCalledTimes(1);
      expect(mockGet).toHaveBeenCalledWith('imp-1');

      await advance(2000);
      expect(mockGet).toHaveBeenCalledTimes(2);
      await advance(2000);
      expect(mockGet).toHaveBeenCalledTimes(3);
    });

    it('shows the stage the server reports', async () => {
      mockGet.mockResolvedValue(pending('reading'));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);

      expect(rendered.result.current.step).toEqual({ name: 'progress', stage: 'reading' });
    });

    it('slows down to every 5 seconds after 40 seconds', async () => {
      const rendered = renderImport();
      await startImport(rendered);

      await advance(40_000);
      expect(mockGet).toHaveBeenCalledTimes(20);

      await advance(4999);
      expect(mockGet).toHaveBeenCalledTimes(20);
      await advance(1);
      expect(mockGet).toHaveBeenCalledTimes(21);
      await advance(5000);
      expect(mockGet).toHaveBeenCalledTimes(22);
    });

    it('stops at 3 minutes with the slow step, after 48 requests at most', async () => {
      const rendered = renderImport();
      await startImport(rendered);

      await advance(179_999);
      expect(rendered.result.current.step.name).toBe('progress');

      await advance(1);
      expect(rendered.result.current.step).toEqual({ name: 'slow' });
      const requests = mockGet.mock.calls.length;
      expect(requests).toBeLessThanOrEqual(48);

      await advance(600_000);
      expect(mockGet).toHaveBeenCalledTimes(requests);
    });

    it('keeps trying on the same rhythm after a passing failure', async () => {
      mockGet
        .mockRejectedValueOnce(new InstagramImportError('network'))
        .mockRejectedValueOnce(new InstagramImportError('timeout'))
        .mockRejectedValueOnce(new InstagramImportError('unknown'))
        .mockResolvedValue(pending('reading'));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(6000);
      expect(mockGet).toHaveBeenCalledTimes(3);
      expect(rendered.result.current.step).toEqual({ name: 'progress', stage: 'fetching' });

      await advance(2000);
      expect(rendered.result.current.step).toEqual({ name: 'progress', stage: 'reading' });
    });

    it('stops on unmount', async () => {
      const rendered = renderImport();
      await startImport(rendered);
      await advance(2000);

      rendered.unmount();
      await advance(60_000);

      expect(mockGet).toHaveBeenCalledTimes(1);
    });
  });

  describe('a finished import', () => {
    it('is ready for the form when it has one date and no existing event', async () => {
      mockGet.mockResolvedValue(done());
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);

      expect(rendered.result.current.step).toEqual({
        name: 'ready',
        importId: 'imp-1',
        occurrence: null,
      });
      await advance(60_000);
      expect(mockGet).toHaveBeenCalledTimes(1);
    });

    it('is ready for the form when it has no date', async () => {
      mockGet.mockResolvedValue(done(makeResult({ occurrences: [] })));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);

      expect(rendered.result.current.step.name).toBe('ready');
    });

    it('asks which date when it has several, and takes the one picked', async () => {
      const result = makeResult({
        occurrences: [occurrence, { ...occurrence, date: '2027-06-19' }],
      });
      mockGet.mockResolvedValue(done(result));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);
      expect(rendered.result.current.step).toEqual({ name: 'pick', importId: 'imp-1', result });

      act(() => rendered.result.current.pickOccurrence(1));
      expect(rendered.result.current.step).toEqual({
        name: 'ready',
        importId: 'imp-1',
        occurrence: 1,
      });
    });

    it('shows the existing event first, then goes on', async () => {
      const result = makeResult({ existingEventId: 'event-9' });
      mockGet.mockResolvedValue(done(result));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);
      expect(rendered.result.current.step).toEqual({ name: 'existing', importId: 'imp-1', result });

      act(() => rendered.result.current.continueAnyway());
      expect(rendered.result.current.step).toEqual({
        name: 'ready',
        importId: 'imp-1',
        occurrence: null,
      });
    });

    it('asks which date after the existing event when there are several', async () => {
      const result = makeResult({
        existingEventId: 'event-9',
        occurrences: [occurrence, { ...occurrence, date: '2027-06-19' }],
      });
      mockGet.mockResolvedValue(done(result));
      const rendered = renderImport();
      await startImport(rendered);
      await advance(2000);

      act(() => rendered.result.current.continueAnyway());

      expect(rendered.result.current.step.name).toBe('pick');
    });

    it('ignores a pick or a continue on another step', async () => {
      const rendered = renderImport();

      act(() => {
        rendered.result.current.pickOccurrence(0);
        rendered.result.current.continueAnyway();
      });

      expect(rendered.result.current.step).toEqual({ name: 'link' });
    });
  });

  describe('a failed import', () => {
    it.each(['post_unavailable', 'timeout', 'unknown'] as const)(
      'shows the %s failure',
      async (reason) => {
        mockGet.mockResolvedValue(failed(reason));
        const rendered = renderImport();
        await startImport(rendered);

        await advance(2000);

        expect(rendered.result.current.step).toEqual({ name: 'failed', reason });
        expect(mockFeatures.markInstagramImportUnavailable).not.toHaveBeenCalled();
      }
    );

    it('marks the feature unavailable when the server says so', async () => {
      mockGet.mockResolvedValue(failed('temporarily_unavailable'));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);

      expect(rendered.result.current.step).toEqual({ name: 'unavailable' });
      expect(mockFeatures.markInstagramImportUnavailable).toHaveBeenCalledTimes(1);
    });

    it('marks the feature unavailable on the import code of a poll', async () => {
      mockGet.mockRejectedValue(new InstagramImportError('unavailable'));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);

      expect(rendered.result.current.step).toEqual({ name: 'unavailable' });
    });
  });

  describe('a rate limit', () => {
    it('stops the polling at once, with no further request', async () => {
      mockGet
        .mockResolvedValueOnce(pending())
        .mockRejectedValue(new InstagramImportError('rate_limited', 840));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(4000);
      expect(mockGet).toHaveBeenCalledTimes(2);
      expect(rendered.result.current.step).toEqual({
        name: 'rateLimited',
        retryAt: Date.now() + 840_000,
        during: 'poll',
      });

      await advance(3_600_000);
      expect(mockGet).toHaveBeenCalledTimes(2);
    });

    it('waits 5 minutes when the server gives no delay', async () => {
      mockGet.mockRejectedValue(new InstagramImportError('rate_limited'));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);

      expect(rendered.result.current.step).toMatchObject({
        name: 'rateLimited',
        retryAt: Date.now() + 300_000,
      });
    });

    it('refuses a check before the delay has passed, and allows one after', async () => {
      mockGet.mockRejectedValueOnce(new InstagramImportError('rate_limited', 60));
      const rendered = renderImport();
      await startImport(rendered);
      await advance(2000);

      await act(async () => {
        await rendered.result.current.checkAgain();
      });
      expect(mockGet).toHaveBeenCalledTimes(1);

      await advance(60_000);
      mockGet.mockResolvedValue(done());
      await act(async () => {
        await rendered.result.current.checkAgain();
      });

      expect(mockGet).toHaveBeenCalledTimes(2);
      expect(rendered.result.current.step.name).toBe('ready');
    });

    it('goes to the slow step when the import is still running after the delay', async () => {
      mockGet.mockRejectedValueOnce(new InstagramImportError('rate_limited', 60));
      const rendered = renderImport();
      await startImport(rendered);
      await advance(62_000);

      await act(async () => {
        await rendered.result.current.checkAgain();
      });

      expect(rendered.result.current.step).toEqual({ name: 'slow' });
      await advance(60_000);
      expect(mockGet).toHaveBeenCalledTimes(2);
    });

    it('stops the automatic polling when few requests are left, and checks by hand', async () => {
      mockGet
        .mockResolvedValueOnce(pending('fetching', 20))
        .mockResolvedValue(pending('reading', 19));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);
      expect(rendered.result.current.step.name).toBe('progress');

      await advance(2000);
      expect(rendered.result.current.step).toEqual({ name: 'slow' });
      await advance(60_000);
      expect(mockGet).toHaveBeenCalledTimes(2);

      await act(async () => {
        await rendered.result.current.checkAgain();
      });
      expect(mockGet).toHaveBeenCalledTimes(3);
      expect(rendered.result.current.step).toEqual({ name: 'slow' });
    });

    it('keeps polling when the server does not say how many requests are left', async () => {
      mockGet.mockResolvedValue(pending('fetching', null));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(6000);

      expect(mockGet).toHaveBeenCalledTimes(3);
    });
  });

  describe('a 404 on a poll', () => {
    it('leaves when the grant is gone', async () => {
      mockGet.mockRejectedValue(new InstagramImportError('not_found'));
      mockFeatures.refreshFeatures.mockResolvedValue(null);
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);

      expect(mockFeatures.refreshFeatures).toHaveBeenCalledWith({ force: true });
      expect(rendered.result.current.step).toEqual({ name: 'revoked' });
      await advance(60_000);
      expect(mockGet).toHaveBeenCalledTimes(1);
    });

    it('goes back to the link, kept, when the grant is still there', async () => {
      mockGet.mockRejectedValue(new InstagramImportError('not_found'));
      const rendered = renderImport();
      await startImport(rendered);

      await advance(2000);

      expect(rendered.result.current.step).toEqual({ name: 'link' });
      expect(rendered.result.current.linkError).toBe('expired');
    });
  });

  describe('cancel and reset', () => {
    it('stops the polling and returns to the link', async () => {
      const rendered = renderImport();
      await startImport(rendered);
      await advance(2000);

      act(() => rendered.result.current.cancel());
      await advance(60_000);

      expect(rendered.result.current.step).toEqual({ name: 'link' });
      expect(mockGet).toHaveBeenCalledTimes(1);
    });

    it('ignores an answer that arrives after the cancel', async () => {
      let answer: (value: unknown) => void = () => {};
      mockGet.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        })
      );
      const rendered = renderImport();
      await startImport(rendered);
      await advance(2000);

      act(() => rendered.result.current.cancel());
      await act(async () => {
        answer(done());
      });

      expect(rendered.result.current.step).toEqual({ name: 'link' });
    });

    it('ignores the start answer when the user cancelled while it was on its way', async () => {
      let answer: (id: string) => void = () => {};
      mockStart.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        })
      );
      const rendered = renderImport();
      act(() => {
        void rendered.result.current.start(POST_LINK);
      });

      act(() => rendered.result.current.cancel());
      await act(async () => {
        answer('imp-1');
      });
      await advance(10_000);

      expect(rendered.result.current.step).toEqual({ name: 'link' });
      expect(mockGet).not.toHaveBeenCalled();
    });

    it('ignores a start failure that arrives after the cancel', async () => {
      let refuse: (error: unknown) => void = () => {};
      mockStart.mockReturnValue(
        new Promise((_resolve, reject) => {
          refuse = reject;
        })
      );
      const rendered = renderImport();
      act(() => {
        void rendered.result.current.start(POST_LINK);
      });

      act(() => rendered.result.current.cancel());
      await act(async () => {
        refuse(new InstagramImportError('unavailable'));
      });

      expect(rendered.result.current.step).toEqual({ name: 'link' });
      expect(mockFeatures.markInstagramImportUnavailable).not.toHaveBeenCalled();
    });

    it('clears the link message on reset', async () => {
      mockStart.mockRejectedValue(new InstagramImportError('only_posts'));
      const rendered = renderImport();
      await startImport(rendered);

      act(() => rendered.result.current.reset());

      expect(rendered.result.current.linkError).toBeNull();
      expect(rendered.result.current.step).toEqual({ name: 'link' });
    });

    it('has nothing to check after a reset', async () => {
      const rendered = renderImport();
      await startImport(rendered);
      await advance(2000);
      act(() => rendered.result.current.reset());

      await act(async () => {
        await rendered.result.current.checkAgain();
      });

      expect(mockGet).toHaveBeenCalledTimes(1);
    });
  });

  describe('checking by hand', () => {
    const reachSlowStep = async () => {
      const rendered = renderImport();
      await startImport(rendered);
      await advance(180_000);
      expect(rendered.result.current.step).toEqual({ name: 'slow' });
      mockGet.mockClear();
      return rendered;
    };

    it('asks once and moves on when the import has finished', async () => {
      const rendered = await reachSlowStep();
      mockGet.mockResolvedValue(done());

      await act(async () => {
        await rendered.result.current.checkAgain();
      });

      expect(mockGet).toHaveBeenCalledTimes(1);
      expect(rendered.result.current.step.name).toBe('ready');
    });

    it('says it is checking while the request is on its way', async () => {
      const rendered = await reachSlowStep();
      let answer: (value: unknown) => void = () => {};
      mockGet.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        })
      );

      act(() => {
        void rendered.result.current.checkAgain();
      });
      expect(rendered.result.current.checking).toBe(true);

      await act(async () => {
        answer(pending());
      });
      expect(rendered.result.current.checking).toBe(false);
      expect(rendered.result.current.step).toEqual({ name: 'slow' });
    });

    it('reports a passing failure and stays on the step', async () => {
      const rendered = await reachSlowStep();
      mockGet.mockRejectedValue(new InstagramImportError('network'));

      let trouble: unknown;
      await act(async () => {
        trouble = await rendered.result.current.checkAgain();
      });

      expect(trouble).toBe('network');
      expect(rendered.result.current.step).toEqual({ name: 'slow' });
    });

    it('shows the rate limited step when the check is refused', async () => {
      const rendered = await reachSlowStep();
      mockGet.mockRejectedValue(new InstagramImportError('rate_limited', 30));

      await act(async () => {
        await rendered.result.current.checkAgain();
      });

      expect(rendered.result.current.step).toMatchObject({ name: 'rateLimited', during: 'poll' });
    });

    it('ignores the answer of a check when the user cancelled meanwhile', async () => {
      const rendered = await reachSlowStep();
      let answer: (value: unknown) => void = () => {};
      mockGet.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        })
      );
      act(() => {
        void rendered.result.current.checkAgain();
      });

      act(() => rendered.result.current.cancel());
      await act(async () => {
        answer(done());
      });

      expect(rendered.result.current.step).toEqual({ name: 'link' });
    });
  });

  describe('pausing', () => {
    it('sends nothing while the screen is not focused, and asks at once on return', async () => {
      const rendered = renderImport();
      await startImport(rendered);
      await advance(2000);
      expect(mockGet).toHaveBeenCalledTimes(1);

      rendered.rerender({ isFocused: false });
      await advance(30_000);
      expect(mockGet).toHaveBeenCalledTimes(1);

      rendered.rerender({ isFocused: true });
      await advance(0);
      expect(mockGet).toHaveBeenCalledTimes(2);

      await advance(2000);
      expect(mockGet).toHaveBeenCalledTimes(3);
    });

    it('sends nothing while the app is in the background, and asks at once on return', async () => {
      const rendered = renderImport();
      await startImport(rendered);
      await advance(2000);

      act(() => appStateListener('background'));
      await advance(20_000);
      expect(mockGet).toHaveBeenCalledTimes(1);

      act(() => appStateListener('active'));
      await advance(0);
      expect(mockGet).toHaveBeenCalledTimes(2);
      expect(rendered.result.current.step.name).toBe('progress');
    });

    it('pauses on the inactive state too', async () => {
      const rendered = renderImport();
      await startImport(rendered);

      act(() => appStateListener('inactive'));
      await advance(20_000);

      expect(mockGet).not.toHaveBeenCalled();
      expect(rendered.result.current.step.name).toBe('progress');
    });

    it('counts the time spent away: back after 3 minutes shows the slow step with no request', async () => {
      const rendered = renderImport();
      await startImport(rendered);

      act(() => appStateListener('background'));
      await advance(200_000);
      act(() => appStateListener('active'));
      await advance(0);

      expect(rendered.result.current.step).toEqual({ name: 'slow' });
      expect(mockGet).not.toHaveBeenCalled();
    });

    it('does not start polling on return when nothing is running', async () => {
      const rendered = renderImport();

      rendered.rerender({ isFocused: false });
      rendered.rerender({ isFocused: true });
      await advance(10_000);

      expect(mockGet).not.toHaveBeenCalled();
    });

    it('starts polling on return when the import was accepted while away', async () => {
      let answer: (id: string) => void = () => {};
      mockStart.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        })
      );
      const rendered = renderImport();
      act(() => {
        void rendered.result.current.start(POST_LINK);
      });

      act(() => appStateListener('background'));
      await act(async () => {
        answer('imp-1');
      });
      await advance(10_000);
      expect(mockGet).not.toHaveBeenCalled();

      act(() => appStateListener('active'));
      await advance(0);
      expect(mockGet).toHaveBeenCalledTimes(1);
    });
  });
});
