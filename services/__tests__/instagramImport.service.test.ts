jest.mock('@/services/api', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  },
}));

jest.mock('@/utils/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

import { AxiosError } from 'axios';
import api from '@/services/api';
import {
  getInstagramImport,
  InstagramImportError,
  startInstagramImport,
  toInstagramImportView,
} from '@/services/instagramImport.service';
import { logger } from '@/utils/logger';

const mockApi = api as jest.Mocked<typeof api>;

const POST_LINK = 'https://www.instagram.com/p/DAbCdEfGhIj/';

const occurrence = {
  label: 'Session 2',
  date: '2027-06-13',
  start: '14:00',
  end_date: null,
  end: '17:00',
  all_day: false,
  start_time: '2027-06-13T12:00:00.000Z',
  end_time: '2027-06-13T15:00:00.000Z',
  unverified: ['time'],
};

const done = {
  status: 'done',
  prefill: {
    title: 'March for housing',
    description: 'Bring a banner.',
    categories: ['Protest'],
    images: ['https://storage.example/a.jpg', 'https://storage.example/b.jpg'],
    start_time: '2027-06-13T12:00:00.000Z',
    end_time: '2027-06-13T15:00:00.000Z',
    all_day: false,
    street_address: 'Place de la Monnaie',
    postal_code: '1000',
    city: 'Bruxelles',
    country: 'belgium',
    website_url: POST_LINK,
  },
  occurrences: [occurrence],
  hints: {
    notAnEvent: false,
    missing: [],
    unverified: ['time', 'city'],
    pastDatesDropped: true,
    countryUnsupported: false,
    defaultImage: false,
    existingEventId: 'event-9',
    existingEventStatus: 'draft',
  },
};

const httpError = (status: number, code?: string) => ({
  response: { status, data: { success: false, code } },
});

const failure = async (request: Promise<unknown>): Promise<InstagramImportError> => {
  try {
    await request;
  } catch (error) {
    return error as InstagramImportError;
  }
  throw new Error('The request did not fail');
};

const viewOf = (data: unknown) => toInstagramImportView({ success: true, data });

const resultOf = (data: unknown) => {
  const view = viewOf(data);
  if (view?.status !== 'done') throw new Error('Not a finished import');
  return view.result;
};

describe('instagramImport.service', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('startInstagramImport', () => {
    it('sends only the link, with its own timeout, and returns the import id', async () => {
      mockApi.post.mockResolvedValueOnce({ data: { success: true, data: { importId: 'imp-1' } } });

      await expect(startInstagramImport(POST_LINK)).resolves.toBe('imp-1');

      expect(mockApi.post).toHaveBeenCalledTimes(1);
      expect(mockApi.post).toHaveBeenCalledWith(
        '/events/import/instagram',
        { url: POST_LINK },
        { timeout: 25000 }
      );
    });

    it('fails when the answer holds no import id', async () => {
      mockApi.post.mockResolvedValueOnce({ data: { success: true, data: {} } });
      expect((await failure(startInstagramImport(POST_LINK))).kind).toBe('unknown');

      mockApi.post.mockResolvedValueOnce({ data: 'ok' });
      expect((await failure(startInstagramImport(POST_LINK))).kind).toBe('unknown');
    });

    it.each([
      ['INVALID_INSTAGRAM_URL', 'invalid_link'],
      ['ONLY_POSTS_SUPPORTED', 'only_posts'],
      ['BAD_REQUEST', 'link_refused'],
      ['SUSPICIOUS_CONTENT', 'link_refused'],
      [undefined, 'link_refused'],
    ])('reads a 400 with code %s as %s', async (code, kind) => {
      mockApi.post.mockRejectedValueOnce(httpError(400, code));

      const error = await failure(startInstagramImport(POST_LINK));

      expect(error).toBeInstanceOf(InstagramImportError);
      expect(error.kind).toBe(kind);
    });

    it('reads a 503 as unavailable, with or without the code', async () => {
      mockApi.post.mockRejectedValueOnce(httpError(503, 'IMPORT_TEMPORARILY_UNAVAILABLE'));
      expect((await failure(startInstagramImport(POST_LINK))).kind).toBe('unavailable');

      mockApi.post.mockRejectedValueOnce(httpError(503));
      expect((await failure(startInstagramImport(POST_LINK))).kind).toBe('unavailable');
    });

    it('reads a 404 as not found', async () => {
      mockApi.post.mockRejectedValueOnce(httpError(404, 'NOT_FOUND'));
      expect((await failure(startInstagramImport(POST_LINK))).kind).toBe('not_found');
    });

    it('reads the rate limit error of the API client, which has no response', async () => {
      mockApi.post.mockRejectedValueOnce(
        Object.assign(new Error('Too many requests'), {
          code: 'RATE_LIMIT_EXCEEDED',
          isRateLimited: true,
          retryAfter: 840,
        })
      );

      const error = await failure(startInstagramImport(POST_LINK));

      expect(error.kind).toBe('rate_limited');
      expect(error.retryAfterSeconds).toBe(840);
    });

    it('keeps no delay when the rate limit error gives none', async () => {
      mockApi.post.mockRejectedValueOnce({ code: 'RATE_LIMIT_EXCEEDED', isRateLimited: true });

      const error = await failure(startInstagramImport(POST_LINK));

      expect(error.kind).toBe('rate_limited');
      expect(error.retryAfterSeconds).toBeNull();
    });

    it('tells a timeout from a lost connection', async () => {
      mockApi.post.mockRejectedValueOnce(new AxiosError('timeout of 25000ms', 'ECONNABORTED'));
      expect((await failure(startInstagramImport(POST_LINK))).kind).toBe('timeout');

      mockApi.post.mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK'));
      expect((await failure(startInstagramImport(POST_LINK))).kind).toBe('network');
    });

    it('reads any other failure as unknown', async () => {
      mockApi.post.mockRejectedValueOnce(httpError(500, 'INTERNAL_ERROR'));
      expect((await failure(startInstagramImport(POST_LINK))).kind).toBe('unknown');

      mockApi.post.mockRejectedValueOnce(null);
      expect((await failure(startInstagramImport(POST_LINK))).kind).toBe('unknown');
    });

    it('never logs the link', async () => {
      mockApi.post.mockRejectedValueOnce(httpError(400, 'INVALID_INSTAGRAM_URL'));

      await failure(startInstagramImport(POST_LINK));

      expect(JSON.stringify((logger.info as jest.Mock).mock.calls)).not.toContain('instagram.com');
    });
  });

  describe('getInstagramImport', () => {
    it('asks for the import by id with the default timeout', async () => {
      mockApi.get.mockResolvedValueOnce({
        data: { success: true, data: { status: 'pending', stage: 'reading' } },
        headers: { 'x-ratelimit-remaining': '131' },
      });

      const poll = await getInstagramImport('imp-1');

      expect(mockApi.get).toHaveBeenCalledWith('/events/import/instagram/imp-1');
      expect(poll).toEqual({
        view: { status: 'pending', stage: 'reading' },
        rateLimitRemaining: 131,
      });
    });

    it('keeps an id from leaving its path segment', async () => {
      mockApi.get.mockResolvedValueOnce({
        data: { success: true, data: { status: 'pending', stage: 'fetching' } },
      });

      await getInstagramImport('../drafts?x=1');

      expect(mockApi.get).toHaveBeenCalledWith('/events/import/instagram/..%2Fdrafts%3Fx%3D1');
    });

    it.each([
      [undefined, null],
      [{}, null],
      [{ 'x-ratelimit-remaining': '' }, null],
      [{ 'x-ratelimit-remaining': 'soon' }, null],
      [{ 'x-ratelimit-remaining': ['4'] }, null],
      [{ 'x-ratelimit-remaining': 0 }, 0],
      [{ 'x-ratelimit-remaining': '19' }, 19],
    ])('reads the requests left from headers %p as %p', async (headers, expected) => {
      mockApi.get.mockResolvedValueOnce({
        data: { success: true, data: { status: 'pending', stage: 'fetching' } },
        headers,
      });

      expect((await getInstagramImport('imp-1')).rateLimitRemaining).toBe(expected);
    });

    it('fails on an answer it cannot read', async () => {
      mockApi.get.mockResolvedValueOnce({ data: { success: true, data: { status: 'queued' } } });
      expect((await failure(getInstagramImport('imp-1'))).kind).toBe('unknown');
    });

    it('reads a 404 as not found', async () => {
      mockApi.get.mockRejectedValueOnce(httpError(404));
      expect((await failure(getInstagramImport('imp-1'))).kind).toBe('not_found');
    });

    it('reads a bare 503 as a passing failure, and the import code as unavailable', async () => {
      mockApi.get.mockRejectedValueOnce(httpError(503));
      expect((await failure(getInstagramImport('imp-1'))).kind).toBe('unknown');

      mockApi.get.mockRejectedValueOnce(httpError(503, 'IMPORT_TEMPORARILY_UNAVAILABLE'));
      expect((await failure(getInstagramImport('imp-1'))).kind).toBe('unavailable');
    });

    it('reads the ban answer, which the API client turns into the rate limit error', async () => {
      mockApi.get.mockRejectedValueOnce({
        code: 'RATE_LIMIT_EXCEEDED',
        isRateLimited: true,
        retryAfter: 61,
      });

      const error = await failure(getInstagramImport('imp-1'));

      expect(error.kind).toBe('rate_limited');
      expect(error.retryAfterSeconds).toBe(61);
    });

    it('reads a lost connection as network', async () => {
      mockApi.get.mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK'));
      expect((await failure(getInstagramImport('imp-1'))).kind).toBe('network');
    });
  });

  describe('toInstagramImportView', () => {
    it('refuses anything but a success envelope', () => {
      expect(toInstagramImportView(null)).toBeNull();
      expect(toInstagramImportView('done')).toBeNull();
      expect(toInstagramImportView({ success: false, data: { status: 'pending' } })).toBeNull();
      expect(toInstagramImportView({ success: true, data: [] })).toBeNull();
      expect(viewOf({ status: 'archived' })).toBeNull();
    });

    it('reads the two stages, and an unknown stage as fetching', () => {
      expect(viewOf({ status: 'pending', stage: 'fetching' })).toEqual({
        status: 'pending',
        stage: 'fetching',
      });
      expect(viewOf({ status: 'pending', stage: 'reading' })).toEqual({
        status: 'pending',
        stage: 'reading',
      });
      expect(viewOf({ status: 'pending', stage: 'thinking' })).toEqual({
        status: 'pending',
        stage: 'fetching',
      });
    });

    it.each(['post_unavailable', 'timeout', 'temporarily_unavailable'])(
      'reads the failure reason %s',
      (reason) => {
        expect(viewOf({ status: 'failed', reason })).toEqual({ status: 'failed', reason });
      }
    );

    it('reads a reason it does not know as unknown', () => {
      expect(viewOf({ status: 'failed', reason: 'blocked' })).toEqual({
        status: 'failed',
        reason: 'unknown',
      });
      expect(viewOf({ status: 'failed' })).toEqual({ status: 'failed', reason: 'unknown' });
    });

    it('reads a finished import as it is', () => {
      expect(viewOf(done)).toEqual({
        status: 'done',
        result: {
          prefill: done.prefill,
          occurrences: [occurrence],
          hints: done.hints,
        },
      });
    });

    it('fails a finished import that has no prefill', () => {
      expect(viewOf({ status: 'done', occurrences: [], hints: {} })).toEqual({
        status: 'failed',
        reason: 'unknown',
      });
    });

    it('fills in what an older backend leaves out', () => {
      const result = resultOf({ status: 'done', prefill: {} });

      expect(result).toEqual({
        prefill: {
          title: '',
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
          website_url: '',
        },
        occurrences: [],
        hints: {
          notAnEvent: false,
          missing: [],
          unverified: [],
          pastDatesDropped: false,
          countryUnsupported: false,
          defaultImage: false,
          existingEventId: null,
          existingEventStatus: null,
        },
      });
    });

    it('drops values of the wrong type', () => {
      const result = resultOf({
        status: 'done',
        prefill: {
          title: 42,
          description: null,
          categories: 'Protest',
          images: 'https://storage.example/a.jpg',
          start_time: 'next week',
          end_time: 1781352000000,
          all_day: 'true',
          street_address: ['Rue Haute'],
          postal_code: 1000,
          city: {},
          country: true,
          website_url: undefined,
        },
        occurrences: 'none',
        hints: 'none',
      });

      expect(result.prefill.title).toBe('');
      expect(result.prefill.categories).toEqual([]);
      expect(result.prefill.images).toEqual([]);
      expect(result.prefill.start_time).toBeNull();
      expect(result.prefill.end_time).toBeNull();
      expect(result.prefill.all_day).toBe(false);
      expect(result.prefill.postal_code).toBe('');
      expect(result.occurrences).toEqual([]);
      expect(result.hints.notAnEvent).toBe(false);
    });

    it('keeps known categories in the order given, once each', () => {
      const result = resultOf({
        status: 'done',
        prefill: { categories: ['Strike', 'Party', 'Protest', 'Strike', 7] },
      });

      expect(result.prefill.categories).toEqual(['Strike', 'Protest']);
    });

    it('keeps web image links only, five at most', () => {
      const result = resultOf({
        status: 'done',
        prefill: {
          images: [
            'https://storage.example/1.jpg',
            'file:///data/secret.jpg',
            'javascript:alert(1)',
            7,
            'http://storage.example/2.jpg',
            'https://storage.example/3.jpg',
            'https://storage.example/4.jpg',
            'https://storage.example/5.jpg',
            'https://storage.example/6.jpg',
          ],
        },
      });

      expect(result.prefill.images).toEqual([
        'https://storage.example/1.jpg',
        'http://storage.example/2.jpg',
        'https://storage.example/3.jpg',
        'https://storage.example/4.jpg',
        'https://storage.example/5.jpg',
      ]);
    });

    it('cuts text that is longer than the form allows', () => {
      const result = resultOf({
        status: 'done',
        prefill: {
          title: 't'.repeat(150),
          description: 'd'.repeat(9000),
          street_address: 's'.repeat(100),
          city: 'c'.repeat(60),
        },
      });

      expect(result.prefill.title).toHaveLength(100);
      expect(result.prefill.description).toHaveLength(8000);
      expect(result.prefill.street_address).toHaveLength(75);
      expect(result.prefill.city).toHaveLength(35);
    });

    it('drops an occurrence without a real date or start, and keeps ten at most', () => {
      const many = Array.from({ length: 12 }, (_, index) => ({
        ...occurrence,
        label: `Date ${index + 1}`,
      }));
      const result = resultOf({
        status: 'done',
        prefill: {},
        occurrences: [
          null,
          { ...occurrence, date: '13 June' },
          { ...occurrence, start_time: 'soon' },
          { ...occurrence, start_time: '' },
          ...many,
        ],
      });

      expect(result.occurrences).toHaveLength(10);
      expect(result.occurrences[0].label).toBe('Date 1');
    });

    it('cleans the fields of an occurrence', () => {
      const [cleaned] = resultOf({
        status: 'done',
        prefill: {},
        occurrences: [
          {
            label: '   ',
            date: '2027-06-13',
            start: '2pm',
            end_date: 'later',
            end: '17:00',
            all_day: 1,
            start_time: '2027-06-12T22:00:00.000Z',
            end_time: 'unknown',
            unverified: ['date', 'city', 'date'],
          },
        ],
      }).occurrences;

      expect(cleaned).toEqual({
        label: null,
        date: '2027-06-13',
        start: null,
        end_date: null,
        end: null,
        all_day: false,
        start_time: '2027-06-12T22:00:00.000Z',
        end_time: null,
        unverified: ['date'],
      });
    });

    it('keeps known hint values only', () => {
      const { hints } = resultOf({
        status: 'done',
        prefill: {},
        hints: {
          notAnEvent: true,
          missing: ['date', 'price', 'title'],
          unverified: ['city', 'organizer'],
          pastDatesDropped: 'yes',
          countryUnsupported: true,
          defaultImage: true,
          existingEventId: 'event-9',
          existingEventStatus: 'cancelled',
        },
      });

      expect(hints).toEqual({
        notAnEvent: true,
        missing: ['date', 'title'],
        unverified: ['city'],
        pastDatesDropped: false,
        countryUnsupported: true,
        defaultImage: true,
        existingEventId: 'event-9',
        existingEventStatus: null,
      });
    });

    it('keeps no status without an existing event', () => {
      const { hints } = resultOf({
        status: 'done',
        prefill: {},
        hints: { existingEventId: '', existingEventStatus: 'draft' },
      });

      expect(hints.existingEventId).toBeNull();
      expect(hints.existingEventStatus).toBeNull();
    });
  });
});
