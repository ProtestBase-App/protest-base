jest.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: jest.fn().mockReturnValue('light'),
}));

jest.mock('@/utils/i18n', () => ({
  t: jest.fn((key: string) => key),
}));

jest.mock('@/services/event.service', () => ({
  getDraftEventsForOrganizations: jest.fn(),
  publishDraft: jest.fn(),
  patchEvent: jest.fn(),
  deleteEvent: jest.fn(),
  EventIncompleteError: class EventIncompleteError extends Error {
    fields: string[];
    constructor(fields: string[] = []) {
      super('incomplete');
      this.name = 'EventIncompleteError';
      this.fields = fields;
    }
  },
  EventNotDraftError: class EventNotDraftError extends Error {
    code = 'EVENT_NOT_DRAFT';
    constructor() {
      super('already published');
      this.name = 'EventNotDraftError';
    }
  },
  DuplicateEventError: class DuplicateEventError extends Error {
    code = 'DUPLICATE_EVENT';
    duplicates: unknown[];
    canOverride: boolean;
    constructor(message = 'duplicate', duplicates: unknown[] = [], canOverride = true) {
      super(message);
      this.name = 'DuplicateEventError';
      this.duplicates = duplicates;
      this.canOverride = canOverride;
    }
  },
}));

jest.mock('@/utils/themeColors', () => ({
  getThemeColors: jest.fn(() => ({
    tint: '#F94460',
    text: '#000000',
    background: '#FAFAFA',
    secondaryText: '#666666',
    subtleText: '#999999',
    placeholder: '#AAAAAA',
    cardBackground: '#FFFFFF',
    cardBorder: '#E5E5E5',
    surfaceBackground: '#F5F5F5',
    surfaceAltBackground: '#ECECEC',
    badgeBg: '#F0F0F0',
    categoryBadgeBg: '#FDECEF',
    destructive: '#EF4444',
    warning: '#F59E0B',
    warningBg: 'rgba(245,158,11,0.15)',
    live: '#3DBE7B',
    liveBg: 'rgba(61,190,123,0.14)',
    liveText: '#2E9C63',
    modalBackdrop: '#F1F1F4',
    separator: '#E5E5E5',
    border: '#E5E5E5',
  })),
}));

jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));

import React from 'react';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithProviders, createMockEvent, createMockUser } from '@/test-utils/render';
import DraftTriageScreen from '../draft-triage';

const {
  getDraftEventsForOrganizations,
  publishDraft,
  patchEvent,
  deleteEvent,
  DuplicateEventError,
  EventNotDraftError,
} = require('@/services/event.service');

const providerOverrides = {
  globalContext: {
    user: createMockUser(),
    isLogged: true,
    loading: false,
    userLanguage: 'en',
    refetchEvents: jest.fn().mockResolvedValue(undefined),
    refreshUserEventCounts: jest.fn().mockResolvedValue(undefined),
  },
  userOrganizationsContext: {
    userOrganizations: [{ $id: 'org-1', name: 'Org One' }],
    hasOrganizations: true,
    hasSingleOrganization: true,
  },
};

const PAST = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

function staleDraft(id: string, overrides: Record<string, unknown> = {}) {
  return createMockEvent({
    $id: id,
    title: `Stale ${id}`,
    description: 'Has a description',
    categories: ['Strike'],
    start_time: PAST,
    ...overrides,
  });
}

function queueOf(events: unknown[]) {
  getDraftEventsForOrganizations.mockResolvedValue({ events, total: events.length });
}

describe('DraftTriageScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    publishDraft.mockResolvedValue({ $id: 'x', status: 'active' });
    patchEvent.mockResolvedValue({});
    deleteEvent.mockResolvedValue(undefined);
  });

  it('renders the first card of the queue with its progress counter', async () => {
    queueOf([staleDraft('a'), staleDraft('b')]);

    const { findByTestId, getByText } = renderWithProviders(<DraftTriageScreen />, {
      providerOverrides,
    });

    expect(await findByTestId('triage-card-a')).toBeTruthy();
    expect(getByText('0 / 2')).toBeTruthy();
  });

  it('excludes ready drafts from the queue', async () => {
    const ready = createMockEvent({
      $id: 'ready',
      title: 'Ready',
      description: 'Complete',
      categories: ['Strike'],
      start_time: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    });
    queueOf([ready, staleDraft('a')]);

    const { findByTestId, queryByTestId } = renderWithProviders(<DraftTriageScreen />, {
      providerOverrides,
    });

    await findByTestId('triage-card-a');
    expect(queryByTestId('triage-card-ready')).toBeNull();
  });

  it('shows the reschedule shortcuts on a past-dated card', async () => {
    queueOf([staleDraft('a')]);

    const { findByTestId, getByTestId } = renderWithProviders(<DraftTriageScreen />, {
      providerOverrides,
    });

    await findByTestId('triage-card-a');
    expect(getByTestId('triage-pick-date')).toBeTruthy();
  });

  describe('publishing', () => {
    it('publishes and advances to the next card', async () => {
      queueOf([staleDraft('a'), staleDraft('b')]);

      const { findByTestId, getByTestId } = renderWithProviders(<DraftTriageScreen />, {
        providerOverrides,
      });

      await findByTestId('triage-card-a');
      await act(async () => {
        fireEvent.press(getByTestId('triage-publish'));
      });

      expect(publishDraft).toHaveBeenCalledWith(
        'a',
        expect.objectContaining({ duplicateOverride: false })
      );
      await waitFor(() => expect(getByTestId('triage-card-b')).toBeTruthy());
    });

    it('saves a rescheduled date before publishing', async () => {
      queueOf([staleDraft('a')]);

      const { findByTestId, getByTestId, UNSAFE_getAllByProps } = renderWithProviders(
        <DraftTriageScreen />,
        { providerOverrides }
      );

      await findByTestId('triage-card-a');
      const shortcut = UNSAFE_getAllByProps({ accessibilityRole: 'button' }).find(
        (node: { props: { testID?: string } }) =>
          node.props.testID?.startsWith('triage-reschedule-')
      );
      if (!shortcut) throw new Error('no reschedule shortcut rendered');
      await act(async () => {
        fireEvent.press(shortcut);
      });

      await act(async () => {
        fireEvent.press(getByTestId('triage-publish'));
      });

      expect(patchEvent).toHaveBeenCalledTimes(1);
      const [, payload] = patchEvent.mock.calls[0];
      expect(payload.start_time).toBeTruthy();
      expect(publishDraft).toHaveBeenCalledWith(
        'a',
        expect.objectContaining({ duplicateOverride: false })
      );
      expect(patchEvent.mock.invocationCallOrder[0]).toBeLessThan(
        publishDraft.mock.invocationCallOrder[0]
      );
    });

    it('advances silently when the draft was already published elsewhere', async () => {
      queueOf([staleDraft('a'), staleDraft('b')]);
      publishDraft.mockRejectedValue(new EventNotDraftError());

      const { findByTestId, getByTestId } = renderWithProviders(<DraftTriageScreen />, {
        providerOverrides,
      });

      await findByTestId('triage-card-a');
      await act(async () => {
        fireEvent.press(getByTestId('triage-publish'));
      });

      await waitFor(() => expect(getByTestId('triage-card-b')).toBeTruthy());
    });

    it('keeps the card and shows the matches when the backend calls it a duplicate', async () => {
      queueOf([staleDraft('a'), staleDraft('b')]);
      publishDraft.mockRejectedValue(
        new DuplicateEventError(
          'dup',
          [
            {
              id: 'dup-1',
              title: 'Existing March',
              start_time: '2099-01-02T10:00:00.000Z',
              city: 'Brussels',
              status: 'active',
              organization_id: 'org-1',
              relationship: 'own',
              reason: 'content',
              strength: 'strong',
            },
          ],
          true
        )
      );

      const { findByTestId, getByTestId, findByText, queryByTestId } = renderWithProviders(
        <DraftTriageScreen />,
        { providerOverrides }
      );

      await findByTestId('triage-card-a');
      await act(async () => {
        fireEvent.press(getByTestId('triage-publish'));
      });

      expect(await findByText('Existing March')).toBeTruthy();
      expect(getByTestId('triage-card-a')).toBeTruthy();
      expect(queryByTestId('triage-card-b')).toBeNull();

      publishDraft.mockResolvedValueOnce({ $id: 'a', status: 'active' });
      await act(async () => {
        fireEvent.press(await findByText('duplicates.publishAnyway'));
      });

      expect(publishDraft).toHaveBeenLastCalledWith(
        'a',
        expect.objectContaining({ duplicateOverride: true })
      );
      await waitFor(() => expect(getByTestId('triage-card-b')).toBeTruthy());
    });

    it('does not re-send the reschedule patch on the override retry', async () => {
      queueOf([staleDraft('a')]);
      publishDraft.mockRejectedValueOnce(
        new DuplicateEventError(
          'dup',
          [
            {
              id: 'dup-1',
              title: 'Existing March',
              start_time: '2099-01-02T10:00:00.000Z',
              city: 'Brussels',
              status: 'active',
              organization_id: 'org-1',
              relationship: 'own',
              reason: 'content',
              strength: 'strong',
            },
          ],
          true
        )
      );

      const { findByTestId, getByTestId, findByText, UNSAFE_getAllByProps } = renderWithProviders(
        <DraftTriageScreen />,
        { providerOverrides }
      );

      await findByTestId('triage-card-a');
      const shortcut = UNSAFE_getAllByProps({ accessibilityRole: 'button' }).find(
        (node: { props: { testID?: string } }) =>
          node.props.testID?.startsWith('triage-reschedule-')
      );
      if (!shortcut) throw new Error('no reschedule shortcut rendered');
      await act(async () => {
        fireEvent.press(shortcut);
      });

      await act(async () => {
        fireEvent.press(getByTestId('triage-publish'));
      });
      expect(patchEvent).toHaveBeenCalledTimes(1);

      publishDraft.mockResolvedValueOnce({ $id: 'a', status: 'active' });
      await act(async () => {
        fireEvent.press(await findByText('duplicates.publishAnyway'));
      });

      expect(publishDraft).toHaveBeenLastCalledWith(
        'a',
        expect.objectContaining({ duplicateOverride: true })
      );
      expect(patchEvent).toHaveBeenCalledTimes(1);
    });

    it('shows a toast for warnings.possibleDuplicates on a successful publish', async () => {
      queueOf([staleDraft('a'), staleDraft('b')]);
      publishDraft.mockImplementation(async (_id: string, options?: any) => {
        if (options?.report) {
          options.report.possibleDuplicates = [
            {
              id: 'dup-1',
              title: 'Existing March',
              start_time: '2099-01-02T10:00:00.000Z',
              city: 'Brussels',
              status: 'active',
              organization_id: 'org-1',
              relationship: 'own',
              reason: 'content',
              strength: 'weak',
            },
          ];
        }
        return { $id: 'a', status: 'active' };
      });

      const { findByTestId, getByTestId } = renderWithProviders(<DraftTriageScreen />, {
        providerOverrides,
      });

      await findByTestId('triage-card-a');
      await act(async () => {
        fireEvent.press(getByTestId('triage-publish'));
      });

      expect(await findByTestId('triage-publish-note-toast')).toBeTruthy();
      await waitFor(() => expect(getByTestId('triage-card-b')).toBeTruthy());
    });

    it('keeps the card up and shows the error inline when publishing fails', async () => {
      queueOf([staleDraft('a')]);
      publishDraft.mockRejectedValue(new Error('Server exploded'));

      const { findByTestId, getByTestId, findByText } = renderWithProviders(<DraftTriageScreen />, {
        providerOverrides,
      });

      await findByTestId('triage-card-a');
      await act(async () => {
        fireEvent.press(getByTestId('triage-publish'));
      });

      expect(await findByText('Server exploded')).toBeTruthy();
      expect(getByTestId('triage-card-a')).toBeTruthy();
    });
  });

  describe('deferred delete', () => {
    it('removes the card but sends nothing while the undo window is open', async () => {
      queueOf([staleDraft('a'), staleDraft('b')]);

      const { findByTestId, getByTestId } = renderWithProviders(<DraftTriageScreen />, {
        providerOverrides,
      });

      await findByTestId('triage-card-a');
      await act(async () => {
        fireEvent.press(getByTestId('triage-delete'));
      });

      await waitFor(() => expect(getByTestId('triage-undo-toast')).toBeTruthy());
      expect(deleteEvent).not.toHaveBeenCalled();
      expect(getByTestId('triage-card-b')).toBeTruthy();
    });

    it('flushes a pending delete when the screen unmounts', async () => {
      queueOf([staleDraft('a'), staleDraft('b')]);

      const { findByTestId, getByTestId, unmount } = renderWithProviders(<DraftTriageScreen />, {
        providerOverrides,
      });

      await findByTestId('triage-card-a');
      await act(async () => {
        fireEvent.press(getByTestId('triage-delete'));
      });
      await waitFor(() => expect(getByTestId('triage-undo-toast')).toBeTruthy());
      expect(deleteEvent).not.toHaveBeenCalled();

      unmount();

      expect(deleteEvent).toHaveBeenCalledWith('a');
    });
  });

  it('undo cancels the pending DELETE and puts the card back', async () => {
    queueOf([staleDraft('a'), staleDraft('b')]);

    const { findByTestId, getByTestId, queryByTestId } = renderWithProviders(
      <DraftTriageScreen />,
      { providerOverrides }
    );

    await findByTestId('triage-card-a');
    await act(async () => {
      fireEvent.press(getByTestId('triage-delete'));
    });
    await waitFor(() => expect(getByTestId('triage-card-b')).toBeTruthy());
    expect(getByTestId('triage-undo-toast')).toBeTruthy();

    await act(async () => {
      fireEvent.press(getByTestId('triage-undo-toast-action'));
    });

    expect(getByTestId('triage-card-a')).toBeTruthy();
    expect(queryByTestId('triage-undo-toast')).toBeNull();
    expect(deleteEvent).not.toHaveBeenCalled();
  });

  describe('end of queue', () => {
    it('shows the receipt once every card has a decision', async () => {
      queueOf([staleDraft('a')]);

      const { findByTestId, getByTestId, getByText } = renderWithProviders(<DraftTriageScreen />, {
        providerOverrides,
      });

      await findByTestId('triage-card-a');
      await act(async () => {
        fireEvent.press(getByTestId('triage-publish'));
      });

      expect(await findByTestId('triage-receipt')).toBeTruthy();
      expect(getByText('1 / 1')).toBeTruthy();
      expect(getByText('drafts.summaryPublished')).toBeTruthy();
    });

    it('renders the receipt immediately for an empty queue', async () => {
      queueOf([]);

      const { findByTestId } = renderWithProviders(<DraftTriageScreen />, { providerOverrides });

      expect(await findByTestId('triage-receipt')).toBeTruthy();
    });
  });

  it('redirects when not logged in', () => {
    queueOf([]);

    const { getByText } = renderWithProviders(<DraftTriageScreen />, {
      providerOverrides: {
        ...providerOverrides,
        globalContext: { ...providerOverrides.globalContext, user: null, isLogged: false },
      },
    });

    expect(getByText(/Redirect to.*more/)).toBeTruthy();
  });
});
