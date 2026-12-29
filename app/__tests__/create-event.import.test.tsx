jest.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: jest.fn().mockReturnValue('light'),
}));

jest.mock('@/utils/i18n', () => ({
  t: jest.fn((key) => key),
}));

jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('@/services/event.service', () => ({
  createEventBackend: jest.fn(),
  createDraftEvent: jest.fn(),
  getEventByIdBackend: jest.fn(),
  DuplicateEventError: class DuplicateEventError extends Error {},
}));

jest.mock('@/services/template.service', () => ({
  getTemplate: jest.fn(),
}));

jest.mock('@/services/localStorageService', () => ({
  saveEventDraft: jest.fn(),
  getEventDraft: jest.fn(),
  clearEventDraft: jest.fn(),
}));

jest.mock('@/services/instagramImport.service', () => ({
  ...jest.requireActual('@/services/instagramImport.service'),
  getInstagramImport: jest.fn(),
}));

import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';

import { DRAFT_CONFIG } from '@/constants/StorageConfig';
import { getInstagramImport, InstagramImportError } from '@/services/instagramImport.service';
import { renderWithProviders, createMockUser } from '@/test-utils/render';
import type {
  InstagramImportOccurrence,
  InstagramImportResult,
} from '@/types/instagramImport.types';
import CreateEventModal from '../(tabs)/(more)/create-event';

const { router, useLocalSearchParams } = require('expo-router');
const { createEventBackend, createDraftEvent } = require('@/services/event.service');
const {
  getEventDraft,
  clearEventDraft,
  saveEventDraft,
} = require('@/services/localStorageService');

const mockGetImport = getInstagramImport as jest.Mock;

const POST_LINK = 'https://www.instagram.com/p/DAbCdEfGhIj/';

const timed: InstagramImportOccurrence = {
  label: null,
  date: '2099-06-13',
  start: '14:00',
  end_date: null,
  end: '17:00',
  all_day: false,
  start_time: '2099-06-13T12:00:00.000Z',
  end_time: '2099-06-13T15:00:00.000Z',
  unverified: [],
};

const allDay: InstagramImportOccurrence = {
  label: 'Day of action',
  date: '2099-06-20',
  start: null,
  end_date: null,
  end: null,
  all_day: true,
  start_time: '2099-06-19T22:00:00.000Z',
  end_time: null,
  unverified: ['date'],
};

const makeResult = (
  overrides: {
    prefill?: Partial<InstagramImportResult['prefill']>;
    hints?: Partial<InstagramImportResult['hints']>;
    occurrences?: InstagramImportOccurrence[];
  } = {}
): InstagramImportResult => ({
  prefill: {
    title: 'March for housing',
    description: 'Bring a banner.',
    categories: ['Protest'],
    images: ['https://storage.example/a.jpg', 'https://storage.example/b.jpg'],
    start_time: '2099-06-13T12:00:00.000Z',
    end_time: '2099-06-13T15:00:00.000Z',
    all_day: false,
    street_address: 'Place de la Monnaie',
    postal_code: '1000',
    city: 'Bruxelles',
    country: 'belgium',
    website_url: POST_LINK,
    ...overrides.prefill,
  },
  occurrences: overrides.occurrences ?? [timed],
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

const answerWith = (result: InstagramImportResult) =>
  mockGetImport.mockResolvedValue({ view: { status: 'done', result }, rateLimitRemaining: 100 });

const providerOverrides = {
  globalContext: {
    user: createMockUser(),
    isLogged: true,
    loading: false,
    userLanguage: 'en',
    eventsCache: {},
    refetchEvents: jest.fn(),
    refreshUserEventCounts: jest.fn(),
    upsertEventInCache: jest.fn(),
  },
  userOrganizationsContext: {
    hasOrganizations: true,
    selectedOrganizationId: 'org-1',
    userOrganizations: [{ $id: 'org-1', name: 'Test Org' }],
    loading: false,
  },
  userFeaturesContext: { instagramImport: 'available' as const },
};

const openForm = (params: Record<string, string> = { importId: 'imp-1' }, overrides = {}) => {
  useLocalSearchParams.mockReturnValue({ source: 'instagram', ...params });
  return renderWithProviders(<CreateEventModal />, {
    providerOverrides: { ...providerOverrides, ...overrides },
  });
};

const publish = async (getByTestId: (id: string) => any) => {
  await act(async () => {
    fireEvent.press(getByTestId('btn-create-event-submit'));
  });
  await act(async () => {
    fireEvent.press(getByTestId('btn-publish-confirm'));
  });
};

describe('CreateEventModal started from an import', () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    getEventDraft.mockResolvedValue(null);
    clearEventDraft.mockResolvedValue(undefined);
    saveEventDraft.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  it('shows a loader with its own line while the result loads', async () => {
    mockGetImport.mockReturnValue(new Promise(() => {}));

    const { getByText, queryByTestId } = openForm();

    expect(getByText('instagramImport.loading')).toBeTruthy();
    expect(queryByTestId('input-event-title')).toBeNull();
    expect(mockGetImport).toHaveBeenCalledWith('imp-1');
  });

  it('fills the form with the imported details', async () => {
    answerWith(makeResult());

    const { findByDisplayValue, getByDisplayValue, getByTestId } = openForm();

    expect(await findByDisplayValue('March for housing')).toBeTruthy();
    expect(getByDisplayValue('Bring a banner.')).toBeTruthy();
    expect(getByDisplayValue(POST_LINK)).toBeTruthy();
    expect(getByTestId('row-event-when').props.accessibilityLabel).toContain('Saturday 13 June');
    expect(getByTestId('row-event-where').props.accessibilityLabel).toBe(
      'Place de la Monnaie. 1000 Bruxelles'
    );
    expect(getByTestId('btn-event-photos')).toBeTruthy();
    expect(getByTestId('import-review-banner')).toBeTruthy();
  });

  it('sends the imported event through the normal create call', async () => {
    answerWith(makeResult());
    createEventBackend.mockResolvedValue({ $id: 'evt-1' });
    const { findByTestId, getByTestId } = openForm();
    await findByTestId('btn-create-event-submit');

    await publish(getByTestId);

    expect(createEventBackend).toHaveBeenCalledTimes(1);
    const [request] = createEventBackend.mock.calls[0];
    expect(request).toMatchObject({
      organization_id: 'org-1',
      title: 'March for housing',
      description: 'Bring a banner.',
      categories: 'Protest',
      start_time: '2099-06-13T12:00:00.000Z',
      end_time: '2099-06-13T15:00:00.000Z',
      street_address: 'Place de la Monnaie',
      city: 'Bruxelles',
      postal_code: '1000',
      country: 'belgium',
      website_url: POST_LINK,
      images: ['https://storage.example/a.jpg', 'https://storage.example/b.jpg'],
    });
    expect(request).not.toHaveProperty('all_day');
  });

  describe('a date with no hour', () => {
    const result = makeResult({
      prefill: { start_time: '2099-06-19T22:00:00.000Z', end_time: null, all_day: true },
      occurrences: [allDay],
      hints: { unverified: ['date'] },
    });

    it('shows as all day and is sent as all day', async () => {
      answerWith(result);
      createEventBackend.mockResolvedValue({ $id: 'evt-1' });
      const { findByTestId, getByTestId } = openForm();
      await findByTestId('btn-create-event-submit');

      expect(getByTestId('row-event-when').props.accessibilityLabel).toContain(
        'Saturday 20 June. events.allDay'
      );
      await publish(getByTestId);

      const [request] = createEventBackend.mock.calls[0];
      expect(request).toMatchObject({ start_time: '2099-06-19T22:00:00.000Z', all_day: true });
      expect(request.end_time).toBeUndefined();
    });

    it('keeps all day when saved as a draft', async () => {
      answerWith(result);
      createDraftEvent.mockResolvedValue({ $id: 'draft-1' });
      const { findByTestId, getByTestId } = openForm();
      await findByTestId('btn-create-event-draft');

      await act(async () => {
        fireEvent.press(getByTestId('btn-create-event-draft'));
      });

      expect(createDraftEvent.mock.calls[0][0]).toMatchObject({
        start_time: '2099-06-19T22:00:00.000Z',
        all_day: true,
      });
    });
  });

  it('uses the date the user picked', async () => {
    answerWith(makeResult({ occurrences: [timed, allDay] }));

    const { findByTestId } = openForm({ importId: 'imp-1', occurrence: '1' });

    expect((await findByTestId('row-event-when')).props.accessibilityLabel).toContain(
      'Saturday 20 June. events.allDay'
    );
  });

  it('asks for the date when the post gave none', async () => {
    answerWith(
      makeResult({
        prefill: { start_time: null, end_time: null },
        occurrences: [],
        hints: { missing: ['date'] },
      })
    );

    const { findByTestId } = openForm();

    expect((await findByTestId('row-event-when')).props.accessibilityLabel).toBe(
      'createEvent.pickTheDate. instagramImport.noDate'
    );
  });

  describe('the review notice', () => {
    const result = makeResult({
      occurrences: [{ ...timed, unverified: ['date', 'time'] }],
      hints: { notAnEvent: true, unverified: ['date', 'time', 'city'] },
    });

    it('marks what was read from an image, on the notice and on the rows', async () => {
      answerWith(result);

      const { findByTestId, getByTestId, getByText } = openForm();
      await findByTestId('import-review-banner');

      expect(getByText('instagramImport.reviewNotAnEvent')).toBeTruthy();
      expect(getByText('instagramImport.reviewFromImage')).toBeTruthy();
      expect(getByTestId('row-event-when').props.accessibilityLabel).toContain(
        'instagramImport.rowCheck'
      );
      expect(getByTestId('row-event-where').props.accessibilityLabel).toContain(
        'instagramImport.rowCheck'
      );
    });

    it('hides the notice and the marks once the user says they checked', async () => {
      answerWith(result);
      const { findByTestId, getByTestId, queryByTestId, queryByText } = openForm();

      fireEvent.press(await findByTestId('btn-import-review-dismiss'));

      expect(queryByTestId('import-review-banner')).toBeNull();
      expect(getByTestId('import-origin')).toBeTruthy();
      expect(queryByText('instagramImport.rowCheck')).toBeNull();
      expect(getByTestId('row-event-when').props.accessibilityLabel).not.toContain(
        'instagramImport.rowCheck'
      );
    });

    it('tells the user to choose the country of a place that came without one', async () => {
      answerWith(makeResult({ prefill: { country: '' } }));

      const { findByTestId } = openForm();

      expect((await findByTestId('row-event-where')).props.accessibilityLabel).toBe(
        'Place de la Monnaie. 1000 Bruxelles. instagramImport.rowPickCountry'
      );
    });

    it('leaves out a place abroad and says so', async () => {
      answerWith(
        makeResult({
          prefill: {
            street_address: 'Alexanderplatz 1',
            city: 'Berlin',
            postal_code: '',
            country: '',
          },
          hints: { countryUnsupported: true },
        })
      );

      const { findByTestId, getByTestId, getByText } = openForm();
      await findByTestId('import-review-banner');

      expect(getByText('instagramImport.reviewCountryUnsupported')).toBeTruthy();
      expect(getByTestId('row-event-where').props.accessibilityLabel).toBe('createEvent.addPlace');
    });

    it('leaves the cover empty when the post had no usable image, and says so', async () => {
      answerWith(
        makeResult({
          prefill: { images: ['https://storage.example/default.jpg'] },
          hints: { defaultImage: true },
        })
      );

      const { findByTestId, getByTestId, getByText } = openForm();
      await findByTestId('import-review-banner');

      expect(getByTestId('btn-add-cover')).toBeTruthy();
      expect(getByText('instagramImport.reviewNoImage')).toBeTruthy();
    });
  });

  describe('the local draft', () => {
    const waitPastAutosave = () =>
      act(async () => {
        await new Promise((resolve) =>
          setTimeout(resolve, DRAFT_CONFIG.AUTO_SAVE_DEBOUNCE_MS + 50)
        );
      });

    it('keeps the imported form as the local draft, all day included', async () => {
      answerWith(
        makeResult({
          prefill: { start_time: '2099-06-19T22:00:00.000Z', end_time: null, all_day: true },
          occurrences: [allDay],
        })
      );
      const { findByTestId } = openForm();
      await findByTestId('btn-create-event-submit');

      await waitPastAutosave();

      expect(saveEventDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'March for housing',
          start_time: '2099-06-19T22:00:00.000Z',
          all_day: true,
        })
      );
    });

    it('asks before closing, since the import was paid for', async () => {
      answerWith(makeResult());
      const { findByLabelText } = openForm();

      fireEvent.press(await findByLabelText('createEvent.closeAccessibilityLabel'));

      expect(alertSpy).toHaveBeenCalledWith(
        'draft.closeTitle',
        'draft.closeMessage',
        expect.any(Array)
      );
      expect(router.back).not.toHaveBeenCalled();
    });
  });

  describe('when the result cannot be loaded', () => {
    const buttonsOf = () => alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];

    it('says the import is gone and goes back', async () => {
      mockGetImport.mockRejectedValue(new InstagramImportError('not_found'));

      const { queryByTestId } = openForm();
      await waitFor(() => expect(alertSpy).toHaveBeenCalled());

      expect(alertSpy).toHaveBeenCalledWith(
        'common.error',
        'instagramImport.expired',
        expect.any(Array),
        { cancelable: false }
      );
      expect(queryByTestId('input-event-title')).toBeNull();
      expect(buttonsOf()).toHaveLength(1);
      buttonsOf()[0].onPress?.();
      expect(router.back).toHaveBeenCalledTimes(1);
    });

    it('treats an import that is not finished as gone', async () => {
      mockGetImport.mockResolvedValue({
        view: { status: 'pending', stage: 'reading' },
        rateLimitRemaining: null,
      });

      openForm();
      await waitFor(() => expect(alertSpy).toHaveBeenCalled());

      expect(alertSpy.mock.calls[0][1]).toBe('instagramImport.expired');
    });

    it.each([
      ['network', 'errors.network'],
      ['timeout', 'errors.timeout'],
      ['rate_limited', 'errors.rateLimit.message'],
      ['unknown', 'errors.generic'],
    ] as const)('offers to try again after a %s failure', async (kind, message) => {
      mockGetImport.mockRejectedValueOnce(new InstagramImportError(kind));
      answerWith(makeResult());

      const { findByDisplayValue } = openForm();
      await waitFor(() => expect(alertSpy).toHaveBeenCalled());

      expect(alertSpy.mock.calls[0][1]).toBe(message);
      const tryAgain = buttonsOf().find((button) => button.text === 'common.tryAgain');
      await act(async () => {
        tryAgain?.onPress?.();
      });

      expect(await findByDisplayValue('March for housing')).toBeTruthy();
      expect(mockGetImport).toHaveBeenCalledTimes(2);
    });

    it('goes back when the user gives up', async () => {
      mockGetImport.mockRejectedValue(new Error('boom'));

      openForm();
      await waitFor(() => expect(alertSpy).toHaveBeenCalled());

      expect(alertSpy.mock.calls[0][1]).toBe('errors.generic');
      buttonsOf()
        .find((button) => button.text === 'common.back')
        ?.onPress?.();
      expect(router.back).toHaveBeenCalledTimes(1);
    });
  });

  it('ignores an import in the link for a user without the grant, and mentions no import', async () => {
    const { findByTestId, queryByTestId, queryByText } = openForm(
      { importId: 'imp-1' },
      { userFeaturesContext: { instagramImport: null } }
    );

    await findByTestId('input-event-title');

    expect(mockGetImport).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(queryByTestId('import-review-banner')).toBeNull();
    expect(queryByText('instagramImport.loading')).toBeNull();
  });

  it('asks for no import when the form opens without one', async () => {
    const { findByTestId, queryByTestId } = openForm({});

    await findByTestId('input-event-title');

    expect(mockGetImport).not.toHaveBeenCalled();
    expect(queryByTestId('import-review-banner')).toBeNull();
  });

  it('leaves out a French place while France is off, and keeps it once France is on', async () => {
    const france = makeResult({
      prefill: {
        street_address: 'Place de la République',
        city: 'Paris',
        postal_code: '75011',
        country: 'france',
      },
    });
    answerWith(france);

    const off = openForm();
    expect((await off.findByTestId('row-event-where')).props.accessibilityLabel).toBe(
      'createEvent.addPlace'
    );
    off.unmount();

    const on = openForm(undefined, { postalCodeContext: { franceEnabled: true } });
    expect((await on.findByTestId('row-event-where')).props.accessibilityLabel).toBe(
      'Place de la République. 75011 Paris'
    );
  });
});
