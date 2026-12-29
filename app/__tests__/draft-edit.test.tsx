jest.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: jest.fn().mockReturnValue('light'),
}));

jest.mock('@/utils/i18n', () => ({
  t: jest.fn((key) => key),
}));

jest.mock('@/services/event.service', () => ({
  getDraftEventPreview: jest.fn(),
  patchEvent: jest.fn(),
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
    icon: '#000000',
    destructive: '#FF3B30',
    subtleText: '#888888',
  })),
}));

jest.mock('@/utils/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

import React from 'react';
import { Alert } from 'react-native';
import {
  renderWithProviders,
  createMockEvent,
  createMockUser,
  fireEvent,
  act,
} from '@/test-utils/render';
import { spyOnBackHandler } from '@/test-utils/backHandler';
import DraftEdit from '../draft-edit/[id]';

const { useLocalSearchParams } = require('expo-router');
const {
  getDraftEventPreview,
  patchEvent,
  publishDraft,
  deleteEvent,
  DuplicateEventError,
} = require('@/services/event.service');

const loggedInGlobal = {
  user: createMockUser(),
  isLogged: true,
  loading: false,
  userLanguage: 'en',
};

const orgOverrides = { organizationsContext: { dropdownItems: [] } };

describe('DraftEdit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useLocalSearchParams.mockReturnValue({ id: 'draft-1' });
  });

  it('loads the draft via the preview endpoint', async () => {
    getDraftEventPreview.mockResolvedValue(createMockEvent({ $id: 'draft-1' }));

    const { findByText } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    await findByText('drafts.editTitle');
    expect(getDraftEventPreview).toHaveBeenCalledWith('draft-1');
  });

  it('renders an incomplete draft with an empty start_time without crashing', async () => {
    getDraftEventPreview.mockResolvedValue(
      createMockEvent({
        $id: 'draft-1',
        start_time: '',
        description: '',
        categories: [],
        city: '',
        street_address: '',
      })
    );

    const { findByText } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    expect(await findByText('drafts.editTitle')).toBeTruthy();
  });

  it('blocks publishing an incomplete draft and never calls the publish API', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    getDraftEventPreview.mockResolvedValue(
      createMockEvent({
        $id: 'draft-1',
        start_time: '',
        description: '',
        categories: [],
        city: '',
        street_address: '',
      })
    );

    const { findByTestId, getByText, getByTestId } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    const publishButton = await findByTestId('btn-draft-publish');
    fireEvent.press(publishButton);

    expect(publishDraft).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(getByText('drafts.issueDescription')).toBeTruthy();
    expect(getByText('drafts.issueCategory')).toBeTruthy();
    expect(getByText('drafts.issueStartTime')).toBeTruthy();
    expect(getByTestId('form-issue-summary')).toBeTruthy();

    alertSpy.mockRestore();
  });

  it('publishes a draft the list calls ready, with the volunteer box ticked and empty', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    patchEvent.mockResolvedValue(undefined);
    publishDraft.mockResolvedValue(undefined);
    getDraftEventPreview.mockResolvedValue(
      createMockEvent({
        $id: 'draft-1',
        start_time: '2099-06-01T12:00:00.000Z',
        end_time: undefined,
        description: 'Ready',
        categories: ['protest'],
        help_needed: true,
        help_description: '',
      })
    );

    const { findByTestId, getByTestId } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    const publish = await findByTestId('btn-draft-publish');
    await act(async () => {
      fireEvent.press(publish);
    });
    await act(async () => {
      fireEvent.press(getByTestId('btn-publish-confirm'));
    });

    expect(publishDraft).toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('keeps saving an unfinished draft, which only publishing has to complete', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    patchEvent.mockResolvedValue(undefined);
    getDraftEventPreview.mockResolvedValue(
      createMockEvent({ $id: 'draft-1', start_time: '', description: '', categories: [] })
    );

    const { findByTestId } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    const save = await findByTestId('btn-draft-save');
    await act(async () => {
      fireEvent.press(save);
    });

    expect(patchEvent).toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  describe('the co-organizer question of the platform organization', () => {
    const renderDraft = async (role: 'primary' | 'co' | null) => {
      patchEvent.mockResolvedValue(undefined);
      getDraftEventPreview.mockResolvedValue(
        createMockEvent({ $id: 'draft-1', organization_id: 'org-1', owner_organizer_role: role })
      );
      return renderWithProviders(<DraftEdit />, {
        providerOverrides: {
          globalContext: loggedInGlobal,
          ...orgOverrides,
          userOrganizationsContext: {
            userOrganizations: [{ $id: 'org-1', Name: 'Platform Org', is_platform: true }],
          },
        },
      });
    };

    const save = async (findByTestId: (id: string) => Promise<any>) => {
      const button = await findByTestId('btn-draft-save');
      await act(async () => {
        fireEvent.press(button);
      });
    };

    it('sends the answer in the patch once it changes', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const { findByTestId } = await renderDraft(null);
      const yes = await findByTestId('owner-co-organizer-yes');
      expect(yes.props.accessibilityState.selected).toBe(false);
      fireEvent.press(yes);
      await save(findByTestId);

      expect(patchEvent.mock.calls[0][1]).toMatchObject({ owner_is_co_organizer: true });
      alertSpy.mockRestore();
    });

    it('leaves it out of the patch when unchanged', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const { findByTestId } = await renderDraft('co');
      await findByTestId('owner-co-organizer-question');
      await save(findByTestId);

      expect(patchEvent.mock.calls[0][1]).not.toHaveProperty('owner_is_co_organizer');
      alertSpy.mockRestore();
    });
  });

  it('keeps the form on screen while it saves', async () => {
    patchEvent.mockImplementation(() => new Promise(() => {}));
    getDraftEventPreview.mockResolvedValue(createMockEvent({ $id: 'draft-1', title: 'Rally' }));

    const { findByTestId, getByDisplayValue, getByText } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    const save = await findByTestId('btn-draft-save');
    await act(async () => {
      fireEvent.press(save);
    });

    expect(getByDisplayValue('Rally')).toBeTruthy();
    expect(getByText('common.saving')).toBeTruthy();
  });

  it('says so when it is publishing, and ignores the back button meanwhile', async () => {
    patchEvent.mockImplementation(() => new Promise(() => {}));
    const back = spyOnBackHandler();
    getDraftEventPreview.mockResolvedValue(
      createMockEvent({
        $id: 'draft-1',
        title: 'Rally',
        start_time: '2099-06-01T12:00:00.000Z',
        end_time: undefined,
        description: 'Ready',
        categories: ['protest'],
      })
    );

    const { findByTestId, getByTestId, getByText, findByDisplayValue } = renderWithProviders(
      <DraftEdit />,
      {
        providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
      }
    );

    await findByDisplayValue('Rally');
    const publish = await findByTestId('btn-draft-publish');
    await act(async () => {
      fireEvent.press(publish);
    });
    await act(async () => {
      fireEvent.press(getByTestId('btn-publish-confirm'));
    });

    expect(getByText('common.publishing')).toBeTruthy();
    let handled = false;
    act(() => {
      handled = back.pressBack();
    });
    expect(handled).toBe(true);

    back.restore();
  });

  it('shows the date and place before publishing, and can go back to editing', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    getDraftEventPreview.mockResolvedValue(
      createMockEvent({
        $id: 'draft-1',
        start_time: '2099-06-01T12:00:00.000Z',
        end_time: undefined,
        description: 'Ready',
        categories: ['protest'],
      })
    );

    const { findByTestId, getByTestId, queryByTestId } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    fireEvent.press(await findByTestId('btn-draft-publish'));
    expect(getByTestId('surface-publish')).toBeTruthy();
    expect(publishDraft).not.toHaveBeenCalled();

    fireEvent.press(getByTestId('btn-publish-keep-editing'));
    expect(queryByTestId('surface-publish')).toBeNull();
    expect(publishDraft).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('refuses a blank title rather than quietly keeping the old one', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    getDraftEventPreview.mockResolvedValue(createMockEvent({ $id: 'draft-1', title: 'Rally' }));

    const { findByDisplayValue, findByTestId, getByText } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    fireEvent.changeText(await findByDisplayValue('Rally'), '  ');
    fireEvent.press(await findByTestId('btn-draft-save'));

    expect(getByText('createEvent.titleRequired')).toBeTruthy();
    expect(patchEvent).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('refuses an end time before the start', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    getDraftEventPreview.mockResolvedValue(
      createMockEvent({
        $id: 'draft-1',
        start_time: '2099-06-01T12:00:00.000Z',
        end_time: '2099-06-01T10:00:00.000Z',
      })
    );

    const { findByTestId, getByText } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    fireEvent.press(await findByTestId('btn-draft-save'));

    expect(getByText('eventEdit.invalidTimeRangeError')).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(patchEvent).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('accepts a long top-level domain', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    patchEvent.mockResolvedValue(undefined);
    getDraftEventPreview.mockResolvedValue(
      createMockEvent({ $id: 'draft-1', website_url: 'actie.brussels' })
    );

    const { findByTestId } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    const save = await findByTestId('btn-draft-save');
    await act(async () => {
      fireEvent.press(save);
    });

    expect(patchEvent).toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('refuses a disclaimer over the server limit', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    getDraftEventPreview.mockResolvedValue(
      createMockEvent({ $id: 'draft-1', disclaimer: 'x'.repeat(501) })
    );

    const { findByTestId, getByText } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    fireEvent.press(await findByTestId('btn-draft-save'));

    expect(getByText('createEvent.disclaimerTooLong')).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(patchEvent).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('deletes the draft and shows a success message after confirming', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    getDraftEventPreview.mockResolvedValue(createMockEvent({ $id: 'draft-1' }));

    const { findByTestId } = renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    fireEvent.press(await findByTestId('btn-draft-delete'));

    const confirmCall = alertSpy.mock.calls.find((c) => c[0] === 'drafts.deleteConfirmTitle');
    const buttons = (confirmCall?.[2] ?? []) as {
      style?: string;
      onPress?: () => void | Promise<void>;
    }[];
    const destructive = buttons.find((b) => b.style === 'destructive');
    await act(async () => {
      await destructive?.onPress?.();
    });

    expect(deleteEvent).toHaveBeenCalledWith('draft-1');
    expect(alertSpy).toHaveBeenCalledWith('common.success', 'drafts.deleted');

    alertSpy.mockRestore();
  });

  describe('location on save', () => {
    const draftInBelgium = () =>
      createMockEvent({
        $id: 'draft-1',
        country: 'belgium',
        city: 'Brussels',
        region: 'Brussels-Capital',
        street_address: 'Rue de la Loi 16',
        postal_code: '1000',
      });

    const renderDraft = async () => {
      getDraftEventPreview.mockResolvedValue(draftInBelgium());
      patchEvent.mockResolvedValue(draftInBelgium());
      const utils = renderWithProviders(<DraftEdit />, {
        providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
      });
      await utils.findByTestId('btn-draft-save');
      return utils;
    };

    it('keeps the string postcode the API sends and re-sends it unchanged', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const { getByTestId } = await renderDraft();

      await act(async () => {
        fireEvent.press(getByTestId('btn-draft-save'));
      });

      const [, patch] = patchEvent.mock.calls[0];
      expect(patch).toMatchObject({
        postal_code: '1000',
        country: 'belgium',
        city: 'Brussels',
        street_address: 'Rue de la Loi 16',
      });
      alertSpy.mockRestore();
    });

    it("sends '' for the address it emptied on a country switch, and no stale pin", async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const { getByTestId } = await renderDraft();

      await act(async () => {
        fireEvent.press(getByTestId('row-event-where'));
      });
      await act(async () => {
        fireEvent.press(getByTestId('country-chip-netherlands'));
      });
      await act(async () => {
        fireEvent.press(getByTestId('btn-where-done'));
      });
      await act(async () => {
        fireEvent.press(getByTestId('btn-draft-save'));
      });

      const [, patch] = patchEvent.mock.calls[0];
      expect(patch).toMatchObject({
        country: 'netherlands',
        street_address: '',
        city: '',
        region: '',
        postal_code: '',
      });
      expect(patch).not.toHaveProperty('geocod_lat');
      expect(patch).not.toHaveProperty('geocod_lng');
      alertSpy.mockRestore();
    });
  });

  describe('Unsaved changes guard', () => {
    it('prompts before closing when the draft has unsaved edits', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const { router } = require('expo-router');
      const draft = createMockEvent({ $id: 'draft-1' });
      getDraftEventPreview.mockResolvedValue(draft);

      const { findByDisplayValue, getByTestId } = renderWithProviders(<DraftEdit />, {
        providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
      });

      const titleInput = await findByDisplayValue(draft.title);
      fireEvent.changeText(titleInput, 'A different title');
      fireEvent.press(getByTestId('btn-draft-close'));

      expect(alertSpy).toHaveBeenCalledWith(
        'eventEdit.discardTitle',
        'eventEdit.discardMessage',
        expect.any(Array)
      );
      expect(router.back).not.toHaveBeenCalled();

      const discardCall = alertSpy.mock.calls.find((c) => c[0] === 'eventEdit.discardTitle');
      const buttons = (discardCall?.[2] ?? []) as {
        style?: string;
        onPress?: () => void;
      }[];
      buttons.find((b) => b.style === 'destructive')?.onPress?.();
      expect(router.back).toHaveBeenCalled();

      alertSpy.mockRestore();
    });

    it('closes immediately without a prompt when nothing was edited', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const { router } = require('expo-router');
      const draft = createMockEvent({ $id: 'draft-1' });
      getDraftEventPreview.mockResolvedValue(draft);

      const { findByDisplayValue, getByTestId } = renderWithProviders(<DraftEdit />, {
        providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
      });

      await findByDisplayValue(draft.title);
      fireEvent.press(getByTestId('btn-draft-close'));

      expect(alertSpy).not.toHaveBeenCalled();
      expect(router.back).toHaveBeenCalled();

      alertSpy.mockRestore();
    });

    it('does not prompt on an untouched INCOMPLETE draft', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const { router } = require('expo-router');
      const draft = createMockEvent({
        $id: 'draft-1',
        start_time: '',
        description: '',
        categories: [],
        city: '',
        street_address: '',
        postal_code: undefined,
      });
      getDraftEventPreview.mockResolvedValue(draft);

      const { findByDisplayValue, getByTestId } = renderWithProviders(<DraftEdit />, {
        providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
      });

      await findByDisplayValue(draft.title);
      fireEvent.press(getByTestId('btn-draft-close'));

      expect(alertSpy).not.toHaveBeenCalled();
      expect(router.back).toHaveBeenCalled();

      alertSpy.mockRestore();
    });
  });

  it('redirects to the more tab when not logged in', () => {
    getDraftEventPreview.mockResolvedValue(createMockEvent({ $id: 'draft-1' }));

    const { getByText } = renderWithProviders(<DraftEdit />, {
      providerOverrides: {
        globalContext: { ...loggedInGlobal, user: null, isLogged: false },
      },
    });

    expect(getByText(/Redirect to.*more/)).toBeTruthy();
  });

  it('extracts the draft id from an array url parameter', () => {
    useLocalSearchParams.mockReturnValue({ id: ['draft-42'] });
    getDraftEventPreview.mockResolvedValue(createMockEvent({ $id: 'draft-42' }));

    renderWithProviders(<DraftEdit />, {
      providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
    });

    expect(getDraftEventPreview).toHaveBeenCalledWith('draft-42');
  });
  describe('too many requests', () => {
    const rateLimited = () =>
      Object.assign(new Error('Too many requests.'), { isRateLimited: true, retryAfter: 1800 });

    const renderDraft = async () => {
      const draft = createMockEvent({
        $id: 'draft-1',
        description: 'A long enough description',
        categories: ['Protest'],
        city: 'Brussels',
        street_address: 'Rue de la Loi 1',
      });
      getDraftEventPreview.mockResolvedValue(draft);
      patchEvent.mockRejectedValue(rateLimited());
      const utils = renderWithProviders(<DraftEdit />, {
        providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
      });
      await utils.findByDisplayValue(draft.title);
      return utils;
    };

    it('says how long to wait when saving the draft', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const { getByTestId } = await renderDraft();

      await act(async () => {
        fireEvent.press(getByTestId('btn-draft-save'));
      });

      expect(alertSpy).toHaveBeenCalledWith('common.error', 'errors.rateLimit.waitMessage');
      alertSpy.mockRestore();
    });

    it('says how long to wait when publishing, and does not publish', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      publishDraft.mockClear();
      const { getByTestId } = await renderDraft();

      await act(async () => {
        fireEvent.press(getByTestId('btn-draft-publish'));
      });
      await act(async () => {
        fireEvent.press(getByTestId('btn-publish-confirm'));
      });

      expect(alertSpy).toHaveBeenCalledWith(
        'errors.rateLimit.title',
        'errors.rateLimit.waitMessage'
      );
      expect(publishDraft).not.toHaveBeenCalled();
      alertSpy.mockRestore();
    });
  });

  describe('duplicate-event guard', () => {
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

    const publishableDraft = () =>
      createMockEvent({
        $id: 'draft-1',
        description: 'A long enough description',
        categories: ['Protest'],
        city: 'Brussels',
        street_address: 'Rue de la Loi 1',
      });

    const renderAndPublish = async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      getDraftEventPreview.mockResolvedValue(publishableDraft());
      patchEvent.mockResolvedValue(publishableDraft());

      const utils = renderWithProviders(<DraftEdit />, {
        providerOverrides: { globalContext: loggedInGlobal, ...orgOverrides },
      });

      const publishButton = await utils.findByTestId('btn-draft-publish');
      await act(async () => {
        fireEvent.press(publishButton);
      });
      await act(async () => {
        fireEvent.press(utils.getByTestId('btn-publish-confirm'));
      });

      return { ...utils, alertSpy };
    };

    it('shows the matches and does not report the draft as published', async () => {
      publishDraft.mockRejectedValue(new DuplicateEventError('dup', [duplicate], true));

      const { findByText, alertSpy } = await renderAndPublish();

      expect(await findByText('duplicates.publishTitle')).toBeTruthy();
      expect(await findByText('Existing March')).toBeTruthy();
      expect(alertSpy).not.toHaveBeenCalledWith('common.success', expect.anything());

      alertSpy.mockRestore();
    });

    it('re-sends only the publish on "Publish anyway" — never the patch again', async () => {
      publishDraft.mockRejectedValueOnce(new DuplicateEventError('dup', [duplicate], true));

      const { findByText, alertSpy } = await renderAndPublish();

      expect(patchEvent).toHaveBeenCalledTimes(1);

      publishDraft.mockResolvedValueOnce({ $id: 'draft-1', status: 'active' });
      await act(async () => {
        fireEvent.press(await findByText('duplicates.publishAnyway'));
      });

      expect(publishDraft).toHaveBeenCalledTimes(2);
      expect(publishDraft.mock.calls[1][1]).toMatchObject({ duplicateOverride: true });
      expect(patchEvent).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledWith('common.success', 'drafts.published');

      alertSpy.mockRestore();
    });
  });
});
