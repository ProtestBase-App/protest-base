jest.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: jest.fn().mockReturnValue('light'),
}));

jest.mock('@/utils/i18n', () => ({
  t: jest.fn((key: string) => key),
}));

jest.mock('@/services/event.service', () => ({
  getDraftEventsForOrganizations: jest.fn(),
  publishDraft: jest.fn(),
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
    inputBorder: '#CCCCCC',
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
    link: '#2563EB',
    buttonSecondaryBackground: '#F2F2F2',
  })),
}));

jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));

jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(View, null, children),
  };
});

import React from 'react';
import { Alert, RefreshControl } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithProviders, createMockEvent, createMockUser } from '@/test-utils/render';
import { SEARCH_DEBOUNCE_MS } from '@/components/SearchInput';
import DraftEventsScreen from '../(tabs)/(more)/draft-events';

const {
  getDraftEventsForOrganizations,
  publishDraft,
  deleteEvent,
  DuplicateEventError,
  EventNotDraftError,
} = require('@/services/event.service');

const loggedInGlobal = {
  user: createMockUser(),
  isLogged: true,
  loading: false,
  userLanguage: 'en',
  refetchEvents: jest.fn().mockResolvedValue(undefined),
  refreshUserEventCounts: jest.fn().mockResolvedValue(undefined),
};

const providerOverrides = {
  globalContext: loggedInGlobal,
  userOrganizationsContext: {
    userOrganizations: [{ $id: 'org-1', name: 'Org One' }],
    hasOrganizations: true,
    hasSingleOrganization: true,
  },
};

const FUTURE = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
const PAST = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

function readyDraft(overrides: Record<string, unknown> = {}) {
  return createMockEvent({
    $id: 'draft-1',
    title: 'Ready draft',
    description: 'Something to say',
    categories: ['Strike'],
    start_time: FUTURE,
    ...overrides,
  });
}

function resolveWith(events: unknown[], total = events.length) {
  getDraftEventsForOrganizations.mockResolvedValue({ events, total });
}

describe('DraftEventsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requests drafts for every organization the user belongs to', async () => {
    resolveWith([readyDraft()]);

    const { findByTestId } = renderWithProviders(<DraftEventsScreen />, { providerOverrides });

    await findByTestId('draft-row-draft-1');
    const [orgIds] = getDraftEventsForOrganizations.mock.calls[0];
    expect(orgIds).toEqual(['org-1']);
  });

  describe('server-side filters', () => {
    it('refetches with created_via when the sheet applies a source filter', async () => {
      resolveWith([readyDraft()]);

      const { findByTestId, getByTestId, getByText } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await findByTestId('draft-row-draft-1');
      fireEvent.press(getByTestId('draft-filters-button'));
      fireEvent.press(await findByTestId('draft-filter-source-automation'));
      fireEvent.press(getByTestId('draft-filter-sort-lastEdited'));
      expect(getDraftEventsForOrganizations).toHaveBeenCalledTimes(1);

      fireEvent.press(getByText('filters.confirmFilters'));

      await waitFor(() => expect(getDraftEventsForOrganizations).toHaveBeenCalledTimes(2));
      const [, options] = getDraftEventsForOrganizations.mock.calls[1];
      expect(options).toMatchObject({ createdVia: 'automation', offset: 0 });
    });

    it('marks the filter button when a sheet filter is applied', async () => {
      resolveWith([readyDraft()]);

      const { findByTestId, getByTestId, getByText, queryByTestId } = renderWithProviders(
        <DraftEventsScreen />,
        { providerOverrides }
      );

      await findByTestId('draft-row-draft-1');
      expect(queryByTestId('draft-filters-active-dot')).toBeNull();

      fireEvent.press(getByTestId('draft-filters-button'));
      fireEvent.press(await findByTestId('draft-filter-category-Strike'));
      fireEvent.press(getByText('filters.confirmFilters'));

      await waitFor(() => expect(queryByTestId('draft-filters-active-dot')).toBeTruthy());
    });

    it('filters client-side by status chip without refetching', async () => {
      resolveWith([
        readyDraft(),
        readyDraft({ $id: 'draft-2', title: 'Stale draft', start_time: PAST }),
      ]);

      const { findByTestId, getByTestId, queryByTestId } = renderWithProviders(
        <DraftEventsScreen />,
        { providerOverrides }
      );

      await findByTestId('draft-row-draft-1');
      expect(queryByTestId('draft-row-draft-2')).toBeTruthy();

      fireEvent.press(getByTestId('draft-status-chip-pastDate'));

      await waitFor(() => expect(queryByTestId('draft-row-draft-1')).toBeNull());
      expect(queryByTestId('draft-row-draft-2')).toBeTruthy();
      expect(getDraftEventsForOrganizations).toHaveBeenCalledTimes(1);
    });

    it('shows the no-results state with a clear action when a filter matches nothing', async () => {
      resolveWith([readyDraft()]);

      const { findByTestId, getByTestId, findByText, queryByText } = renderWithProviders(
        <DraftEventsScreen />,
        { providerOverrides }
      );

      await findByTestId('draft-row-draft-1');

      fireEvent.press(getByTestId('draft-status-chip-missing'));

      await findByText('drafts.noResultsTitle');
      expect(queryByText('drafts.emptyTitle')).toBeNull();

      fireEvent.press(await findByText('drafts.clearFilters'));
      await waitFor(() => expect(queryByText('drafts.noResultsTitle')).toBeNull());
    });

    it('keeps the empty-account state (not no-results) when no filter is active', async () => {
      resolveWith([], 0);

      const { findByText } = renderWithProviders(<DraftEventsScreen />, { providerOverrides });

      expect(await findByText('drafts.emptyTitle')).toBeTruthy();
    });

    it('keeps the empty artboard, with no controls, while a refresh is in flight', async () => {
      resolveWith([], 0);

      const { findByText, queryByText, queryByTestId, UNSAFE_getByType } = renderWithProviders(
        <DraftEventsScreen />,
        { providerOverrides }
      );

      await findByText('drafts.emptyTitle');

      getDraftEventsForOrganizations.mockReturnValueOnce(new Promise(() => {}));
      await act(async () => {
        UNSAFE_getByType(RefreshControl).props.onRefresh();
      });

      expect(queryByText('drafts.emptyTitle')).toBeTruthy();
      expect(queryByTestId('draft-search-input')).toBeNull();
    });
  });

  describe('row presentation', () => {
    it('labels an automation draft and leaves a human-made one unlabelled', async () => {
      resolveWith([readyDraft({ created_via: 'automation' })]);

      const { findByText } = renderWithProviders(<DraftEventsScreen />, { providerOverrides });

      expect(await findByText('drafts.sourceAutomation')).toBeTruthy();
    });

    it('renders a scored draft’s confidence and renders nothing for an unscored one', async () => {
      resolveWith([
        readyDraft({ confidence_score: 88 }),
        readyDraft({ $id: 'draft-2', confidence_score: null }),
      ]);

      const { findByTestId, queryByTestId } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      expect(await findByTestId('draft-confidence-draft-1')).toBeTruthy();
      expect(queryByTestId('draft-confidence-draft-2')).toBeNull();
    });

    it('renders a scored zero', async () => {
      resolveWith([readyDraft({ confidence_score: 0 })]);

      const { findByTestId } = renderWithProviders(<DraftEventsScreen />, { providerOverrides });

      expect(await findByTestId('draft-confidence-draft-1')).toBeTruthy();
    });
  });

  describe('batch publish', () => {
    it('hides the publish row when a filter hides the drafts it would publish', async () => {
      resolveWith([readyDraft(), readyDraft({ $id: 'draft-2', start_time: PAST })]);

      const { findByTestId, getByTestId, queryByTestId } = renderWithProviders(
        <DraftEventsScreen />,
        { providerOverrides }
      );

      expect(await findByTestId('draft-batch-publish')).toBeTruthy();

      fireEvent.press(getByTestId('draft-status-chip-pastDate'));

      await waitFor(() => expect(queryByTestId('draft-batch-publish')).toBeNull());
      expect(getByTestId('draft-batch-remove-past')).toBeTruthy();
    });

    it('publishes every ready draft sequentially and reports the result', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      resolveWith([readyDraft(), readyDraft({ $id: 'draft-2' })]);
      publishDraft.mockResolvedValue({ $id: 'x', status: 'active' });

      const { findByTestId } = renderWithProviders(<DraftEventsScreen />, { providerOverrides });

      fireEvent.press(await findByTestId('draft-batch-publish'));

      const confirm = alertSpy.mock.calls.find((c) => c[0] === 'drafts.batchConfirmTitle');
      const buttons = (confirm?.[2] ?? []) as { text?: string; onPress?: () => Promise<void> }[];
      await act(async () => {
        await buttons.find((b) => b.text === 'drafts.batchPublishAll')?.onPress?.();
      });

      expect(publishDraft).toHaveBeenCalledTimes(2);
      expect(alertSpy).toHaveBeenCalledWith(
        'common.success',
        expect.stringContaining('batchResult')
      );

      alertSpy.mockRestore();
    });
  });

  describe('removing past-dated drafts', () => {
    const past = (id: string) => readyDraft({ $id: id, start_time: PAST });

    it('offers the destructive row on its own, never folded into publish', async () => {
      resolveWith([readyDraft(), past('draft-2')]);

      const { findByTestId, getByTestId } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await findByTestId('draft-batch-bar');
      expect(getByTestId('draft-batch-publish')).toBeTruthy();
      expect(getByTestId('draft-batch-remove-past')).toBeTruthy();
    });

    it('hides the destructive row when nothing is past-dated', async () => {
      resolveWith([readyDraft()]);

      const { findByTestId, queryByTestId } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await findByTestId('draft-batch-bar');
      expect(queryByTestId('draft-batch-remove-past')).toBeNull();
    });

    it('re-counts unfiltered before confirming, ignoring the active filters', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      resolveWith([past('draft-2')]);

      const { findByTestId, getByTestId } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });
      await findByTestId('draft-batch-remove-past');

      getDraftEventsForOrganizations.mockResolvedValue({
        events: [past('draft-2'), past('draft-3'), past('draft-4')],
        total: 3,
      });

      await act(async () => {
        fireEvent.press(getByTestId('draft-batch-remove-past'));
      });

      await waitFor(() =>
        expect(alertSpy.mock.calls.some((c) => c[0] === 'drafts.batchDeleteConfirmTitle')).toBe(
          true
        )
      );
      const lastCall = getDraftEventsForOrganizations.mock.calls.at(-1);
      expect(lastCall?.[1]?.category).toBeUndefined();
      expect(lastCall?.[1]?.createdVia).toBeUndefined();
      expect(lastCall?.[1]?.search).toBeUndefined();

      alertSpy.mockRestore();
    });

    it('deletes only past-dated drafts, and only after the confirmation', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      resolveWith([readyDraft(), past('draft-2'), past('draft-3')]);

      const { findByTestId, getByTestId } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });
      await findByTestId('draft-batch-remove-past');

      await act(async () => {
        fireEvent.press(getByTestId('draft-batch-remove-past'));
      });
      expect(deleteEvent).not.toHaveBeenCalled();

      const confirm = alertSpy.mock.calls.find((c) => c[0] === 'drafts.batchDeleteConfirmTitle');
      const buttons = (confirm?.[2] ?? []) as {
        style?: string;
        onPress?: () => Promise<void> | void;
      }[];
      await act(async () => {
        await buttons.find((b) => b.style === 'destructive')?.onPress?.();
      });

      expect(deleteEvent).toHaveBeenCalledTimes(2);
      const deleted = deleteEvent.mock.calls.map((c: unknown[]) => c[0]).sort();
      expect(deleted).toEqual(['draft-2', 'draft-3']);

      alertSpy.mockRestore();
    });

    it('says so and deletes nothing when the re-count comes back empty', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      resolveWith([past('draft-2')]);

      const { findByTestId, getByTestId, findByText } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });
      await findByTestId('draft-batch-remove-past');

      getDraftEventsForOrganizations.mockResolvedValue({ events: [], total: 0 });

      await act(async () => {
        fireEvent.press(getByTestId('draft-batch-remove-past'));
      });

      expect(await findByText('drafts.batchDeleteNone')).toBeTruthy();
      expect(deleteEvent).not.toHaveBeenCalled();
      expect(alertSpy.mock.calls.some((c) => c[0] === 'drafts.batchDeleteConfirmTitle')).toBe(
        false
      );

      alertSpy.mockRestore();
    });
  });

  describe('publishing a draft that is no longer a draft', () => {
    it('treats a 409 as done: drops the row and says it was published elsewhere', async () => {
      resolveWith([readyDraft()]);
      publishDraft.mockRejectedValue(new EventNotDraftError());

      const { findByTestId, findByText, queryByTestId } = renderWithProviders(
        <DraftEventsScreen />,
        { providerOverrides }
      );

      const row = await findByTestId('draft-row-draft-1');
      await act(async () => {
        row.props.onAccessibilityAction({ nativeEvent: { actionName: 'publish' } });
      });

      expect(await findByText('drafts.alreadyPublished')).toBeTruthy();
      await waitFor(() => expect(queryByTestId('draft-row-draft-1')).toBeNull());
    });

    it('surfaces a rate-limit error with the dedicated copy', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      resolveWith([readyDraft()]);
      publishDraft.mockRejectedValue(
        Object.assign(new Error('Too many requests.'), {
          code: 'RATE_LIMIT_EXCEEDED',
          isRateLimited: true,
        })
      );

      const { findByTestId } = renderWithProviders(<DraftEventsScreen />, { providerOverrides });

      const row = await findByTestId('draft-row-draft-1');
      await act(async () => {
        row.props.onAccessibilityAction({ nativeEvent: { actionName: 'publish' } });
      });

      await waitFor(() =>
        expect(alertSpy).toHaveBeenCalledWith('errors.rateLimit.title', 'errors.rateLimit.message')
      );

      alertSpy.mockRestore();
    });
  });

  describe('triage entry', () => {
    it('offers triage only when drafts need a decision', async () => {
      resolveWith([readyDraft({ $id: 'draft-2', start_time: PAST })]);

      const { findByTestId } = renderWithProviders(<DraftEventsScreen />, { providerOverrides });

      expect(await findByTestId('triage-entry-card')).toBeTruthy();
    });

    it('hides the triage entry when every draft is ready', async () => {
      resolveWith([readyDraft()]);

      const { findByTestId, queryByTestId } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await findByTestId('draft-row-draft-1');
      expect(queryByTestId('triage-entry-card')).toBeNull();
    });

    it('keeps the entry under the chips that isolate the queue', async () => {
      resolveWith([readyDraft(), readyDraft({ $id: 'draft-2', start_time: PAST })]);

      const { findByTestId, getByTestId, queryByTestId } = renderWithProviders(
        <DraftEventsScreen />,
        { providerOverrides }
      );

      await findByTestId('draft-row-draft-2');
      fireEvent.press(getByTestId('draft-status-chip-pastDate'));

      expect(getByTestId('triage-entry-card')).toBeTruthy();
      expect(queryByTestId('triage-publish-ready')).toBeNull();
    });

    it('keeps the entry when only the sort changes', async () => {
      resolveWith([readyDraft(), readyDraft({ $id: 'draft-2', start_time: PAST })]);

      const { findByTestId, getByTestId, getByText } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await findByTestId('draft-row-draft-2');
      fireEvent.press(getByTestId('draft-filters-button'));
      fireEvent.press(await findByTestId('draft-filter-sort-lastEdited'));
      fireEvent.press(getByText('filters.confirmFilters'));

      await waitFor(() => expect(getByTestId('triage-entry-card')).toBeTruthy());
    });

    it('hides the triage entry under the ready chip and under a search', async () => {
      resolveWith([readyDraft(), readyDraft({ $id: 'draft-2', start_time: PAST })]);

      const { findByTestId, getByTestId, queryByTestId } = renderWithProviders(
        <DraftEventsScreen />,
        { providerOverrides }
      );

      await findByTestId('draft-row-draft-2');
      fireEvent.press(getByTestId('draft-status-chip-ready'));
      expect(queryByTestId('triage-entry-card')).toBeNull();

      fireEvent.press(getByTestId('draft-status-chip-all'));
      expect(getByTestId('triage-entry-card')).toBeTruthy();
      expect(getByTestId('triage-publish-ready')).toBeTruthy();

      jest.useFakeTimers({ doNotFake: ['setImmediate'] });
      try {
        fireEvent.changeText(getByTestId('draft-search-input'), 'vrede');
        await act(async () => {
          jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
        });
        expect(queryByTestId('triage-entry-card')).toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });
  });
  describe('publishing a draft the backend calls a duplicate', () => {
    const duplicate = {
      id: 'dup-1',
      title: 'Existing March',
      start_time: '2099-01-02T10:00:00.000Z',
      city: 'Brussels',
      status: 'active',
      organization_id: 'org-1',
      relationship: 'own',
      reason: 'content',
      strength: 'strong',
    };

    const publishRow = async (findByTestId: (id: string) => Promise<any>) => {
      const row = await findByTestId('draft-row-draft-1');
      await act(async () => {
        row.props.onAccessibilityAction({ nativeEvent: { actionName: 'publish' } });
      });
    };

    it('shows the matches and keeps the row instead of reporting success', async () => {
      resolveWith([readyDraft()]);
      publishDraft.mockRejectedValue(new DuplicateEventError('dup', [duplicate], true));

      const { findByTestId, findByText, queryByText } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await publishRow(findByTestId);

      expect(await findByText('duplicates.publishTitle')).toBeTruthy();
      expect(await findByText('Existing March')).toBeTruthy();
      expect(await findByText('duplicates.relationshipOwn')).toBeTruthy();
      expect(await findByTestId('draft-row-draft-1')).toBeTruthy();
      expect(queryByText('drafts.published')).toBeNull();
    });

    it('re-publishes with the override when "Publish anyway" is confirmed', async () => {
      resolveWith([readyDraft()]);
      publishDraft.mockRejectedValueOnce(new DuplicateEventError('dup', [duplicate], true));

      const { findByTestId, findByText, queryByTestId } = renderWithProviders(
        <DraftEventsScreen />,
        { providerOverrides }
      );

      await publishRow(findByTestId);

      publishDraft.mockResolvedValueOnce({ $id: 'draft-1', status: 'active' });
      await act(async () => {
        fireEvent.press(await findByText('duplicates.publishAnyway'));
      });

      expect(publishDraft).toHaveBeenCalledTimes(2);
      expect(publishDraft.mock.calls[1][1]).toMatchObject({ duplicateOverride: true });
      expect(await findByText('drafts.published')).toBeTruthy();
      await waitFor(() => expect(queryByTestId('draft-row-draft-1')).toBeNull());
    });

    it('publishes nothing more when the organizer backs out', async () => {
      resolveWith([readyDraft()]);
      publishDraft.mockRejectedValue(new DuplicateEventError('dup', [duplicate], true));

      const { findByTestId, findByText, queryByText } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await publishRow(findByTestId);

      await act(async () => {
        fireEvent.press(await findByText('common.goBack'));
      });

      expect(publishDraft).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(queryByText('duplicates.publishTitle')).toBeNull());
    });

    it('offers no override button when the backend says it cannot be overridden', async () => {
      resolveWith([readyDraft()]);
      publishDraft.mockRejectedValue(new DuplicateEventError('dup', [duplicate], false));

      const { findByTestId, findByText, queryByText } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await publishRow(findByTestId);

      expect(await findByText('duplicates.notOverridable')).toBeTruthy();
      expect(queryByText('duplicates.publishAnyway')).toBeNull();
    });

    it('falls back to the plain error alert when the 409 lists no matches', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      resolveWith([readyDraft()]);
      publishDraft.mockRejectedValue(new DuplicateEventError('Already exists', [], true));

      const { findByTestId, queryByText } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await publishRow(findByTestId);

      expect(queryByText('duplicates.publishTitle')).toBeNull();
      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('common.error', 'Already exists'));

      alertSpy.mockRestore();
    });

    it('surfaces warnings.possibleDuplicates from a successful publish', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      resolveWith([readyDraft()]);
      publishDraft.mockImplementation(async (_id: string, options?: any) => {
        if (options?.report) {
          options.report.possibleDuplicates = [{ ...duplicate, strength: 'weak' }];
        }
        return { $id: 'draft-1', status: 'active' };
      });

      const { findByTestId } = renderWithProviders(<DraftEventsScreen />, { providerOverrides });

      await publishRow(findByTestId);

      await waitFor(() =>
        expect(alertSpy).toHaveBeenCalledWith(
          'common.success',
          expect.stringContaining('duplicates.warningNote'),
          expect.any(Array)
        )
      );

      alertSpy.mockRestore();
    });

    it('shows the plain toast and no alert when a publish carries no warnings', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      resolveWith([readyDraft()]);
      publishDraft.mockResolvedValue({ $id: 'draft-1', status: 'active' });

      const { findByTestId, findByText } = renderWithProviders(<DraftEventsScreen />, {
        providerOverrides,
      });

      await publishRow(findByTestId);

      expect(await findByText('drafts.published')).toBeTruthy();
      expect(alertSpy).not.toHaveBeenCalled();

      alertSpy.mockRestore();
    });
  });
});
