jest.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: jest.fn().mockReturnValue('light'),
}));

jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('@/services/instagramImport.service', () => ({
  ...jest.requireActual('@/services/instagramImport.service'),
  startInstagramImport: jest.fn(),
  getInstagramImport: jest.fn(),
}));

jest.mock('expo-clipboard', () => ({
  getStringAsync: jest.fn(),
  isPasteButtonAvailable: false,
  ClipboardPasteButton: () => null,
}));

import React from 'react';
import { AccessibilityInfo, Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';

import {
  getInstagramImport,
  InstagramImportError,
  startInstagramImport,
} from '@/services/instagramImport.service';
import {
  act,
  createMockUser,
  fireEvent,
  renderWithProviders,
  type ProviderOverrides,
} from '@/test-utils/render';
import type {
  InstagramImportOccurrence,
  InstagramImportResult,
} from '@/types/instagramImport.types';
import ImportInstagramScreen from '../(tabs)/(more)/import-instagram';

const mockStart = startInstagramImport as jest.Mock;
const mockGet = getInstagramImport as jest.Mock;
const mockClipboard = Clipboard.getStringAsync as jest.Mock;

const POST_LINK = 'https://www.instagram.com/p/DAbCdEfGhIj/';

const occurrence: InstagramImportOccurrence = {
  label: null,
  date: '2027-06-12',
  start: '14:00',
  end_date: null,
  end: '17:00',
  all_day: false,
  start_time: '2027-06-12T12:00:00.000Z',
  end_time: '2027-06-12T15:00:00.000Z',
  unverified: [],
};

const second: InstagramImportOccurrence = {
  ...occurrence,
  label: 'Session 2',
  date: '2027-06-19',
  start: null,
  end: null,
  all_day: true,
  start_time: '2027-06-18T22:00:00.000Z',
  end_time: null,
  unverified: ['date'],
};

const makeResult = (
  overrides: {
    occurrences?: InstagramImportOccurrence[];
    hints?: Partial<InstagramImportResult['hints']>;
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
    existingEventId: null,
    existingEventStatus: null,
    ...overrides.hints,
  },
});

const pending = (stage: 'fetching' | 'reading' = 'fetching') => ({
  view: { status: 'pending', stage },
  rateLimitRemaining: 140,
});
const done = (result: InstagramImportResult = makeResult()) => ({
  view: { status: 'done', result },
  rateLimitRemaining: 140,
});
const failed = (reason: string) => ({
  view: { status: 'failed', reason },
  rateLimitRemaining: 140,
});

const refreshFeatures = jest.fn();
const markInstagramImportUnavailable = jest.fn();

const renderScreen = (overrides: ProviderOverrides = {}) =>
  renderWithProviders(<ImportInstagramScreen />, {
    providerOverrides: {
      globalContext: { user: createMockUser(), isLogged: true, loading: false, eventsCache: {} },
      userOrganizationsContext: { hasOrganizations: true, loading: false },
      userFeaturesContext: {
        instagramImport: 'available',
        refreshFeatures,
        markInstagramImportUnavailable,
      },
      ...overrides,
    },
  });

type Screen = ReturnType<typeof renderScreen>;

const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

const press = async (screen: Screen, testID: string) => {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
};

const startWith = async (screen: Screen, text = POST_LINK) => {
  fireEvent.changeText(screen.getByTestId('input-import-link'), text);
  await press(screen, 'btn-import-start');
};

const goOffline = () =>
  jest
    .spyOn(require('@/context/ConnectivityProvider'), 'useConnectivity')
    .mockReturnValue({ isOffline: true, isConnected: false, isInternetReachable: false });

const isDisabled = (screen: Screen, testID: string) =>
  screen.getByTestId(testID).props.accessibilityState?.disabled === true;

describe('ImportInstagramScreen', () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-13T10:00:00Z'));
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    mockStart.mockResolvedValue('imp-1');
    mockGet.mockResolvedValue(pending());
    refreshFeatures.mockResolvedValue('available');
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  describe('who gets in', () => {
    it('sends a signed out visitor back to More', () => {
      const { getByTestId } = renderScreen({
        globalContext: { isLogged: false, loading: false },
      });

      expect(getByTestId('redirect').props.children).toBe('Redirect to /(tabs)/(more)/more');
    });

    it('sends a user with no organization to Become organizer, before anything is paid for', () => {
      const { getByTestId } = renderScreen({
        userOrganizationsContext: { hasOrganizations: false, loading: false },
      });

      expect(getByTestId('redirect').props.children).toBe(
        'Redirect to /(tabs)/(more)/become-organizer?from=create-event'
      );
      expect(mockStart).not.toHaveBeenCalled();
    });

    it('sends a user without the grant back to the options', () => {
      const { getByTestId, queryByText } = renderScreen({
        userFeaturesContext: { instagramImport: null },
      });

      expect(getByTestId('redirect').props.children).toBe(
        'Redirect to /(tabs)/(more)/create-event-options'
      );
      expect(queryByText(/instagram/i)).toBeNull();
    });

    it('says the import is unavailable when it is, without the link field', () => {
      const screen = renderScreen({
        userFeaturesContext: { instagramImport: 'temporarily_unavailable' },
      });

      expect(screen.getByText('Import is temporarily unavailable')).toBeTruthy();
      expect(screen.queryByTestId('input-import-link')).toBeNull();
    });
  });

  describe('the link step', () => {
    it('explains the import and keeps the button off until there is a link', () => {
      const screen = renderScreen();

      expect(
        screen.getByText(
          'Paste the link of an Instagram post. ProtestBase fills in the event for you to review. Nothing is published until you publish it.'
        )
      ).toBeTruthy();
      expect(
        screen.getByText("Posts only. Reels, stories and profiles can't be imported.")
      ).toBeTruthy();
      expect(isDisabled(screen, 'btn-import-start')).toBe(true);

      fireEvent.changeText(screen.getByTestId('input-import-link'), '   ');
      expect(isDisabled(screen, 'btn-import-start')).toBe(true);

      fireEvent.changeText(screen.getByTestId('input-import-link'), POST_LINK);
      expect(isDisabled(screen, 'btn-import-start')).toBe(false);
    });

    it('sends only the link, taken out of the words around it', async () => {
      const screen = renderScreen();

      await startWith(screen, `Look: ${POST_LINK}. See you there`);

      expect(mockStart).toHaveBeenCalledTimes(1);
      expect(mockStart).toHaveBeenCalledWith(POST_LINK);
    });

    it('starts from the keyboard too', async () => {
      const screen = renderScreen();
      fireEvent.changeText(screen.getByTestId('input-import-link'), POST_LINK);

      await act(async () => {
        fireEvent(screen.getByTestId('input-import-link'), 'submitEditing');
      });

      expect(mockStart).toHaveBeenCalledWith(POST_LINK);
    });

    it.each([
      ['words', 'correct horse battery staple'],
      ['a link to another site', 'https://example.org/reset?token=abc'],
      ['a look alike address', 'https://www.instagram.com.evil.example/p/DAbCdEfGhIj/'],
    ])('sends nothing for %s and says why under the field', async (_label, text) => {
      const message = "This doesn't look like the link of an Instagram post.";
      const screen = renderScreen();

      await startWith(screen, text);

      expect(mockStart).not.toHaveBeenCalled();
      expect(screen.getByText(message)).toBeTruthy();
      expect(screen.getByTestId('input-import-link').props.value).toBe(text);

      await act(async () => {
        fireEvent(screen.getByTestId('input-import-link'), 'submitEditing');
      });
      expect(mockStart).not.toHaveBeenCalled();

      fireEvent.changeText(screen.getByTestId('input-import-link'), POST_LINK);
      expect(screen.queryByText(message)).toBeNull();
    });

    it('checks the link before the connection, so a wrong link is never an offline alert', async () => {
      const screen = renderScreen({ connectivityContext: { isOffline: true } });

      await startWith(screen, 'correct horse battery staple');

      expect(alertSpy).not.toHaveBeenCalled();
      expect(
        screen.getByText("This doesn't look like the link of an Instagram post.")
      ).toBeTruthy();
    });

    it('does nothing from the keyboard while the field is empty', async () => {
      const screen = renderScreen();

      await act(async () => {
        fireEvent(screen.getByTestId('input-import-link'), 'submitEditing');
      });

      expect(mockStart).not.toHaveBeenCalled();
      expect(
        screen.queryByText("This doesn't look like the link of an Instagram post.")
      ).toBeNull();
    });

    it('sends nothing while offline', async () => {
      const screen = renderScreen({ connectivityContext: { isOffline: true } });

      await startWith(screen);

      expect(mockStart).not.toHaveBeenCalled();
      expect(alertSpy).toHaveBeenCalledWith(
        'Error',
        "You're offline. Connect to the internet to do this."
      );
    });

    it('never reads the clipboard on its own, only on the Paste button', async () => {
      mockClipboard.mockResolvedValue(` ${POST_LINK} `);
      const screen = renderScreen();
      expect(mockClipboard).not.toHaveBeenCalled();

      await press(screen, 'btn-import-paste');

      expect(mockClipboard).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('input-import-link').props.value).toBe(POST_LINK);
    });

    it('keeps the field as it is when the clipboard is empty or cannot be read', async () => {
      const screen = renderScreen();
      fireEvent.changeText(screen.getByTestId('input-import-link'), 'typed');

      mockClipboard.mockResolvedValue('  ');
      await press(screen, 'btn-import-paste');
      mockClipboard.mockRejectedValue(new Error('denied'));
      await press(screen, 'btn-import-paste');

      expect(screen.getByTestId('input-import-link').props.value).toBe('typed');
      expect(
        screen.queryByText("This doesn't look like the link of an Instagram post.")
      ).toBeNull();
    });

    it('keeps clipboard text with no Instagram link out of the field, and says why', async () => {
      const message = "This doesn't look like the link of an Instagram post.";
      const screen = renderScreen();

      mockClipboard.mockResolvedValue('correct horse battery staple');
      await press(screen, 'btn-import-paste');

      expect(screen.getByTestId('input-import-link').props.value).toBe('');
      expect(screen.getByText(message)).toBeTruthy();
      expect(mockStart).not.toHaveBeenCalled();

      mockClipboard.mockResolvedValue(`Look: ${POST_LINK}. See you there`);
      await press(screen, 'btn-import-paste');

      expect(screen.getByTestId('input-import-link').props.value).toBe(POST_LINK);
      expect(screen.queryByText(message)).toBeNull();
    });

    it.each([
      ['invalid_link', "This doesn't look like the link of an Instagram post."],
      [
        'only_posts',
        'Only posts can be imported. This link goes to something else, like a reel or a profile.',
      ],
      ['link_refused', "This link can't be imported."],
    ] as const)('explains a %s refusal under the field', async (kind, message) => {
      mockStart.mockRejectedValue(new InstagramImportError(kind));
      const screen = renderScreen();

      await startWith(screen);

      expect(screen.getByText(message)).toBeTruthy();
      expect(screen.getByTestId('input-import-link').props.value).toBe(POST_LINK);

      fireEvent.changeText(screen.getByTestId('input-import-link'), `${POST_LINK}x`);
      expect(screen.queryByText(message)).toBeNull();
    });

    it.each([
      ['network', 'Network error. Please check your internet connection.'],
      ['timeout', 'Request timed out. Please try again.'],
      ['unknown', 'Something went wrong. Please try again.'],
    ] as const)('tells the user about a %s failure and keeps the link', async (kind, message) => {
      mockStart.mockRejectedValue(new InstagramImportError(kind));
      const screen = renderScreen();

      await startWith(screen);

      expect(alertSpy).toHaveBeenCalledWith('Error', message);
      expect(screen.getByTestId('input-import-link').props.value).toBe(POST_LINK);
    });
  });

  describe('while the import runs', () => {
    it('shows the two stages and a way out', async () => {
      const screen = renderScreen();

      await startWith(screen);
      expect(screen.getByText('Fetching the post…')).toBeTruthy();
      expect(screen.getByText('This usually takes less than a minute.')).toBeTruthy();
      expect(
        screen.getByText(
          'You can leave this screen. Paste the same link again within 24 hours to pick it up.'
        )
      ).toBeTruthy();
      expect(screen.getByTestId('btn-import-cancel')).toBeTruthy();

      mockGet.mockResolvedValue(pending('reading'));
      await advance(2000);
      expect(screen.getByText('Reading the post…')).toBeTruthy();
      expect(screen.getByTestId('import-stage').props.accessibilityLiveRegion).toBe('polite');
    });

    it('says so when the phone goes offline during the wait', async () => {
      const screen = renderScreen();
      await startWith(screen);
      expect(screen.queryByTestId('import-offline')).toBeNull();

      goOffline();
      screen.rerender(<ImportInstagramScreen />);

      expect(screen.getByTestId('import-offline')).toBeTruthy();
      expect(screen.getByText("You're offline. Connect to the internet to do this.")).toBeTruthy();
    });

    it('goes back to the link, kept, on Cancel, and stops asking', async () => {
      const screen = renderScreen();
      await startWith(screen);
      await advance(2000);

      await press(screen, 'btn-import-cancel');
      await advance(30_000);

      expect(screen.getByTestId('input-import-link').props.value).toBe(POST_LINK);
      expect(mockGet).toHaveBeenCalledTimes(1);
    });

    it('offers to check by hand after 3 minutes', async () => {
      const screen = renderScreen();
      await startWith(screen);

      await advance(180_000);
      expect(screen.getByText('This is taking longer than usual')).toBeTruthy();
      expect(
        screen.getByText('The import is still running. Check again in a moment.')
      ).toBeTruthy();
      const requests = mockGet.mock.calls.length;

      mockGet.mockResolvedValue(done());
      await press(screen, 'btn-import-check-again');

      expect(mockGet).toHaveBeenCalledTimes(requests + 1);
      expect(router.replace).toHaveBeenCalledTimes(1);
    });

    it('reports a failed check and stays on the step', async () => {
      const screen = renderScreen();
      await startWith(screen);
      await advance(180_000);
      mockGet.mockRejectedValue(new InstagramImportError('network'));

      await press(screen, 'btn-import-check-again');

      expect(alertSpy).toHaveBeenCalledWith(
        'Error',
        'Network error. Please check your internet connection.'
      );
      expect(screen.getByText('This is taking longer than usual')).toBeTruthy();
    });
  });

  describe('when the import is done', () => {
    it('opens the create form with the import, in place of this screen', async () => {
      mockGet.mockResolvedValue(done());
      const screen = renderScreen();

      await startWith(screen);
      await advance(2000);

      expect(router.replace).toHaveBeenCalledTimes(1);
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/create-event',
        params: { importId: 'imp-1', source: 'instagram' },
      });
    });

    it('asks which date first when the post has several', async () => {
      mockGet.mockResolvedValue(done(makeResult({ occurrences: [occurrence, second] })));
      const screen = renderScreen();
      await startWith(screen);
      await advance(2000);

      expect(screen.getByText('Which date?')).toBeTruthy();
      expect(screen.getByText('Session 2')).toBeTruthy();
      expect(screen.getByText('14:00 to 17:00')).toBeTruthy();
      expect(screen.getByText('All day')).toBeTruthy();
      expect(screen.getByText('Read from the image')).toBeTruthy();
      expect(
        screen.getByText('For another date, paste the same link again afterwards.')
      ).toBeTruthy();
      expect(isDisabled(screen, 'btn-import-continue')).toBe(true);
      expect(router.replace).not.toHaveBeenCalled();

      await press(screen, 'import-date-1');
      expect(screen.getByTestId('import-date-1').props.accessibilityState).toEqual({
        selected: true,
      });
      expect(screen.getByTestId('import-date-0').props.accessibilityState).toEqual({
        selected: false,
      });
      expect(screen.getByTestId('import-date-1').props.accessibilityLabel).toBe(
        'Session 2, Saturday 19 June, All day, Read from the image'
      );

      await press(screen, 'btn-import-continue');
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/create-event',
        params: { importId: 'imp-1', source: 'instagram', occurrence: '1' },
      });
    });

    describe('and the post already looks like an event', () => {
      const withExisting = (
        status: InstagramImportResult['hints']['existingEventStatus'],
        occurrences = [occurrence]
      ) =>
        done(
          makeResult({
            occurrences,
            hints: { existingEventId: 'event-9', existingEventStatus: status },
          })
        );

      const reachNotice = async (
        status: InstagramImportResult['hints']['existingEventStatus'],
        overrides: ProviderOverrides = {}
      ) => {
        mockGet.mockResolvedValue(withExisting(status));
        const screen = renderScreen(overrides);
        await startWith(screen);
        await advance(2000);
        return screen;
      };

      it('says so before anything else', async () => {
        const screen = await reachNotice('active');

        expect(screen.getByText('This post already looks like an event')).toBeTruthy();
        expect(
          screen.getByText(
            'An event on ProtestBase already links to this post. Look at it before you create another one.'
          )
        ).toBeTruthy();
        expect(router.replace).not.toHaveBeenCalled();
      });

      it('opens a published event on its page', async () => {
        const screen = await reachNotice('active');

        await press(screen, 'btn-import-view-existing');

        expect(router.push).toHaveBeenCalledWith({
          pathname: '/event/[id]',
          params: { id: 'event-9' },
        });
      });

      it('opens a past event on its page', async () => {
        const screen = await reachNotice('past');

        await press(screen, 'btn-import-view-existing');

        expect(router.push).toHaveBeenCalledWith({
          pathname: '/event/[id]',
          params: { id: 'event-9' },
        });
      });

      it('opens a draft in the draft editor', async () => {
        const screen = await reachNotice('draft');

        await press(screen, 'btn-import-view-existing');

        expect(router.push).toHaveBeenCalledWith({
          pathname: '/draft-edit/[id]',
          params: { id: 'event-9' },
        });
      });

      it('falls back on the events it knows when the status is missing', async () => {
        const unknown = await reachNotice(null);
        await press(unknown, 'btn-import-view-existing');
        expect(router.push).toHaveBeenLastCalledWith({
          pathname: '/draft-edit/[id]',
          params: { id: 'event-9' },
        });
        unknown.unmount();

        const known = await reachNotice(null, {
          globalContext: {
            user: createMockUser(),
            isLogged: true,
            loading: false,
            eventsCache: { 'event-9': { $id: 'event-9' } },
          },
        });
        await press(known, 'btn-import-view-existing');
        expect(router.push).toHaveBeenLastCalledWith({
          pathname: '/event/[id]',
          params: { id: 'event-9' },
        });
      });

      it('goes on to the form when the user continues anyway', async () => {
        const screen = await reachNotice('active');

        await press(screen, 'btn-import-continue');

        expect(router.replace).toHaveBeenCalledWith({
          pathname: '/create-event',
          params: { importId: 'imp-1', source: 'instagram' },
        });
      });

      it('goes on to the date step when there are several dates', async () => {
        mockGet.mockResolvedValue(withExisting('draft', [occurrence, second]));
        const screen = renderScreen();
        await startWith(screen);
        await advance(2000);

        await press(screen, 'btn-import-continue');

        expect(screen.getByText('Which date?')).toBeTruthy();
      });
    });
  });

  describe('when the import fails', () => {
    it('explains a post it could not open, and clears the link for another one', async () => {
      mockGet.mockResolvedValue(failed('post_unavailable'));
      const screen = renderScreen();
      await startWith(screen);
      await advance(2000);

      expect(screen.getByText("We couldn't open this post")).toBeTruthy();
      expect(
        screen.getByText('It may be private or deleted. Check the link, or try another post.')
      ).toBeTruthy();
      expect(screen.queryByTestId('btn-import-retry')).toBeNull();

      await press(screen, 'btn-import-another-link');
      expect(screen.getByTestId('input-import-link').props.value).toBe('');
    });

    it('offers to start again after a timeout, with the same link', async () => {
      mockGet.mockResolvedValue(failed('timeout'));
      const screen = renderScreen();
      await startWith(screen);
      await advance(2000);

      expect(screen.getByText('The import took too long')).toBeTruthy();
      expect(screen.getByText('Nothing was imported. Try again.')).toBeTruthy();

      await press(screen, 'btn-import-retry');

      expect(mockStart).toHaveBeenCalledTimes(2);
      expect(mockStart).toHaveBeenLastCalledWith(POST_LINK);
      expect(screen.getByText('Fetching the post…')).toBeTruthy();
    });

    it('shows a plain failure for a reason it does not know', async () => {
      mockGet.mockResolvedValue(failed('unknown'));
      const screen = renderScreen();
      await startWith(screen);
      await advance(2000);

      expect(screen.getByText('Something went wrong. Please try again.')).toBeTruthy();
      expect(screen.getByTestId('btn-import-retry')).toBeTruthy();
      expect(screen.getByTestId('btn-import-another-link')).toBeTruthy();
    });

    it('does not start again while offline', async () => {
      mockGet.mockResolvedValue(failed('timeout'));
      const screen = renderScreen();
      await startWith(screen);
      await advance(2000);

      goOffline();
      screen.rerender(<ImportInstagramScreen />);
      await press(screen, 'btn-import-retry');

      expect(mockStart).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledWith(
        'Error',
        "You're offline. Connect to the internet to do this."
      );
      expect(screen.getByText('The import took too long')).toBeTruthy();
    });
  });

  describe('when the import is unavailable', () => {
    it('says so after a 503, marks the entry and goes back', async () => {
      mockStart.mockRejectedValue(new InstagramImportError('unavailable'));
      const screen = renderScreen();

      await startWith(screen);

      expect(screen.getByText('Import is temporarily unavailable')).toBeTruthy();
      expect(
        screen.getByText('Try again later. You can still create the event yourself.')
      ).toBeTruthy();
      expect(markInstagramImportUnavailable).toHaveBeenCalledTimes(1);

      await press(screen, 'btn-import-back');
      expect(router.back).toHaveBeenCalledTimes(1);
    });

    it('says so when a running import ends that way', async () => {
      mockGet.mockResolvedValue(failed('temporarily_unavailable'));
      const screen = renderScreen();
      await startWith(screen);

      await advance(2000);

      expect(screen.getByText('Import is temporarily unavailable')).toBeTruthy();
      expect(markInstagramImportUnavailable).toHaveBeenCalledTimes(1);
    });
  });

  describe('when the connection is rate limited', () => {
    it('stops asking, says until when, and unlocks the check at that time', async () => {
      mockGet.mockRejectedValue(new InstagramImportError('rate_limited', 120));
      const screen = renderScreen();
      await startWith(screen);
      await advance(2000);

      expect(screen.getByText('Too many requests right now')).toBeTruthy();
      expect(
        screen.getByText(/The import is not lost\. Check again after \d{2}:\d{2}\./)
      ).toBeTruthy();
      expect(isDisabled(screen, 'btn-import-check-again')).toBe(true);

      await advance(119_000);
      expect(isDisabled(screen, 'btn-import-check-again')).toBe(true);
      expect(mockGet).toHaveBeenCalledTimes(1);

      await advance(1000);
      expect(isDisabled(screen, 'btn-import-check-again')).toBe(false);

      mockGet.mockResolvedValue(done());
      await press(screen, 'btn-import-check-again');
      expect(mockGet).toHaveBeenCalledTimes(2);
      expect(router.replace).toHaveBeenCalledTimes(1);
    });

    it('holds the start back the same way, with wording for an import that did not start', async () => {
      mockStart.mockRejectedValueOnce(new InstagramImportError('rate_limited', 60));
      const screen = renderScreen();

      await startWith(screen);

      expect(screen.getByText(/Try again after \d{2}:\d{2}\./)).toBeTruthy();
      expect(screen.queryByText(/The import is not lost/)).toBeNull();
      expect(isDisabled(screen, 'btn-import-retry')).toBe(true);

      await advance(60_000);
      expect(isDisabled(screen, 'btn-import-retry')).toBe(false);

      await press(screen, 'btn-import-retry');
      expect(mockStart).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Fetching the post…')).toBeTruthy();
    });

    it('lets the user leave the wait', async () => {
      mockGet.mockRejectedValue(new InstagramImportError('rate_limited', 120));
      const screen = renderScreen();
      await startWith(screen);
      await advance(2000);

      await press(screen, 'btn-import-cancel');

      expect(screen.getByTestId('input-import-link').props.value).toBe(POST_LINK);
    });
  });

  describe('a 404', () => {
    it('leaves with one neutral line when the grant was revoked', async () => {
      mockGet.mockRejectedValue(new InstagramImportError('not_found'));
      refreshFeatures.mockResolvedValue(null);
      const screen = renderScreen();
      await startWith(screen);

      await advance(2000);

      expect(refreshFeatures).toHaveBeenCalledWith({ force: true });
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledWith(
        'Import from Instagram',
        'Import from Instagram is no longer available for your account.'
      );
      expect(router.back).toHaveBeenCalledTimes(1);
    });

    it('leaves the same way when the start itself is refused', async () => {
      mockStart.mockRejectedValue(new InstagramImportError('not_found'));
      refreshFeatures.mockResolvedValue(null);
      const screen = renderScreen();

      await startWith(screen);

      expect(router.back).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledWith(
        'Import from Instagram',
        'Import from Instagram is no longer available for your account.'
      );
    });

    it('asks for the link again when the import is gone but the grant is not', async () => {
      mockGet.mockRejectedValue(new InstagramImportError('not_found'));
      const screen = renderScreen();
      await startWith(screen);

      await advance(2000);

      expect(
        screen.getByText('This import is no longer available. Paste the link again.')
      ).toBeTruthy();
      expect(screen.getByTestId('input-import-link').props.value).toBe(POST_LINK);
      expect(router.back).not.toHaveBeenCalled();
    });
  });
});
