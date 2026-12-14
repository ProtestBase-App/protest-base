jest.mock('@/services/api', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  },
}));

jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('@/utils/eventStatus', () => ({
  isEventOngoing: jest.fn(),
}));

import api from '@/services/api';
import {
  followOrganizationOnServer,
  likeEventOnServer,
  saveEventOnServer,
  unfollowOrganizationOnServer,
  unlikeEventOnServer,
  unsaveEventOnServer,
} from '@/services/engagement.service';
import {
  addSeriesDates,
  cancelEvent,
  cancelSeries,
  deleteEvent,
  deleteSeriesOccurrences,
  editSeries,
  getDraftEventPreview,
  getEventByIdBackend,
  getOrganizationPastEvents,
  getOrganizationUpcomingEvents,
  getSeries,
  patchEvent,
  publishDraft,
  publishSeries,
  updateEvent,
} from '@/services/event.service';
import { trackEventView } from '@/services/eventView.service';
import { getInstagramImport } from '@/services/instagramImport.service';
import { removeMfaMethod } from '@/services/mfa.service';
import { getOrganizationById, getOrganizationMemberCount } from '@/services/organizer.service';
import { deleteTemplate, getTemplate, updateTemplate } from '@/services/template.service';
import { getEventWeather } from '@/services/weather.service';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

const METHODS: readonly Method[] = ['get', 'post', 'put', 'patch', 'delete'];
const HOSTILE_ID = '../../auth/user/info?scope=all#top';
const ENCODED_ID = '..%2F..%2Fauth%2Fuser%2Finfo%3Fscope%3Dall%23top';

const mockApi = api as unknown as Record<Method, jest.Mock>;

const CASES: [string, Method, string, () => Promise<unknown>][] = [
  ['saveEventOnServer', 'post', `/events/${ENCODED_ID}/save`, () => saveEventOnServer(HOSTILE_ID)],
  [
    'unsaveEventOnServer',
    'delete',
    `/events/${ENCODED_ID}/save`,
    () => unsaveEventOnServer(HOSTILE_ID),
  ],
  ['likeEventOnServer', 'post', `/events/${ENCODED_ID}/like`, () => likeEventOnServer(HOSTILE_ID)],
  [
    'unlikeEventOnServer',
    'delete',
    `/events/${ENCODED_ID}/like`,
    () => unlikeEventOnServer(HOSTILE_ID),
  ],
  [
    'followOrganizationOnServer',
    'post',
    `/organizations/${ENCODED_ID}/follow`,
    () => followOrganizationOnServer(HOSTILE_ID),
  ],
  [
    'unfollowOrganizationOnServer',
    'delete',
    `/organizations/${ENCODED_ID}/follow`,
    () => unfollowOrganizationOnServer(HOSTILE_ID),
  ],
  ['trackEventView', 'post', `/events/${ENCODED_ID}/view`, () => trackEventView(HOSTILE_ID)],
  [
    'getOrganizationUpcomingEvents',
    'get',
    `/organizations/${ENCODED_ID}/events`,
    () => getOrganizationUpcomingEvents(HOSTILE_ID),
  ],
  [
    'getOrganizationPastEvents',
    'get',
    `/organizations/${ENCODED_ID}/events`,
    () => getOrganizationPastEvents(HOSTILE_ID),
  ],
  ['getEventByIdBackend', 'get', `/events/${ENCODED_ID}`, () => getEventByIdBackend(HOSTILE_ID)],
  ['updateEvent', 'put', `/events/${ENCODED_ID}`, () => updateEvent(HOSTILE_ID, {})],
  ['cancelEvent', 'post', `/events/${ENCODED_ID}/cancel`, () => cancelEvent(HOSTILE_ID)],
  ['deleteEvent', 'delete', `/events/${ENCODED_ID}`, () => deleteEvent(HOSTILE_ID)],
  [
    'getDraftEventPreview',
    'get',
    `/events/${ENCODED_ID}/preview`,
    () => getDraftEventPreview(HOSTILE_ID),
  ],
  ['patchEvent', 'patch', `/events/${ENCODED_ID}`, () => patchEvent(HOSTILE_ID, {})],
  ['publishDraft', 'post', `/events/${ENCODED_ID}/publish`, () => publishDraft(HOSTILE_ID)],
  ['getSeries', 'get', `/events/series/${ENCODED_ID}`, () => getSeries(HOSTILE_ID)],
  ['editSeries', 'put', `/events/series/${ENCODED_ID}`, () => editSeries(HOSTILE_ID, {})],
  ['cancelSeries', 'post', `/events/series/${ENCODED_ID}/cancel`, () => cancelSeries(HOSTILE_ID)],
  [
    'deleteSeriesOccurrences',
    'delete',
    `/events/series/${ENCODED_ID}`,
    () => deleteSeriesOccurrences(HOSTILE_ID),
  ],
  [
    'publishSeries',
    'post',
    `/events/series/${ENCODED_ID}/publish`,
    () => publishSeries(HOSTILE_ID),
  ],
  [
    'addSeriesDates',
    'post',
    `/events/series/${ENCODED_ID}/dates`,
    () => addSeriesDates(HOSTILE_ID, { add_count: 1 }),
  ],
  [
    'getOrganizationById',
    'get',
    `/organizations/${ENCODED_ID}`,
    () => getOrganizationById(HOSTILE_ID),
  ],
  [
    'getOrganizationMemberCount',
    'get',
    `/organizations/${ENCODED_ID}/members`,
    () => getOrganizationMemberCount(HOSTILE_ID),
  ],
  ['getTemplate', 'get', `/templates/${ENCODED_ID}`, () => getTemplate(HOSTILE_ID)],
  ['updateTemplate', 'put', `/templates/${ENCODED_ID}`, () => updateTemplate(HOSTILE_ID, {})],
  ['deleteTemplate', 'delete', `/templates/${ENCODED_ID}`, () => deleteTemplate(HOSTILE_ID)],
  ['getEventWeather', 'get', `/events/${ENCODED_ID}/weather`, () => getEventWeather(HOSTILE_ID)],
  [
    'getInstagramImport',
    'get',
    `/events/import/instagram/${ENCODED_ID}`,
    () => getInstagramImport(HOSTILE_ID),
  ],
  [
    'removeMfaMethod',
    'delete',
    `/auth/mfa/methods/${ENCODED_ID}`,
    () => removeMfaMethod(HOSTILE_ID, 'reauth'),
  ],
];

describe('request paths built from an id', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    METHODS.forEach((method) => mockApi[method].mockRejectedValue(new Error('stopped')));
  });

  it('knows what the hostile id looks like once it is encoded', () => {
    expect(encodeURIComponent(HOSTILE_ID)).toBe(ENCODED_ID);
  });

  it.each(CASES)(
    '%s keeps a hostile id inside its own path segment',
    async (_name, method, path, call) => {
      await call().catch(() => undefined);

      const requests = METHODS.flatMap((used) =>
        mockApi[used].mock.calls.map(([sent]) => `${used} ${String(sent)}`)
      );
      expect(requests).toEqual([`${method} ${path}`]);
    }
  );
});
