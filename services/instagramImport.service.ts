import api from '@/services/api';
import { eventCategories } from '@/constants/EventCategories';
import { EVENT_TEXT_LIMITS, MAX_EVENT_IMAGES } from '@/constants/EventConfig';
import { INSTAGRAM_IMPORT } from '@/constants/InstagramImportConfig';
import type {
  InstagramImportDateField,
  InstagramImportErrorKind,
  InstagramImportExistingEventStatus,
  InstagramImportHints,
  InstagramImportMissingField,
  InstagramImportOccurrence,
  InstagramImportPoll,
  InstagramImportPrefill,
  InstagramImportResult,
  InstagramImportUnverifiedField,
  InstagramImportView,
} from '@/types/instagramImport.types';
import { logger } from '@/utils/logger';
import { isNetworkError } from '@/utils/networkError';

const IMPORT_PATH = '/events/import/instagram';

const STREET_MAX = 75;
const CITY_MAX = 35;
const POSTAL_CODE_MAX = 10;
const COUNTRY_MAX = 20;
const LABEL_MAX = 60;

const DATE_VALUE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_VALUE = /^\d{2}:\d{2}$/;
const WEB_URL = /^https?:\/\/\S+$/i;

const CATEGORIES: readonly string[] = eventCategories.map((category) => category.value);
const DATE_FIELDS: readonly InstagramImportDateField[] = ['date', 'time'];
const UNVERIFIED_FIELDS: readonly InstagramImportUnverifiedField[] = [
  'date',
  'time',
  'street_address',
  'postal_code',
  'city',
];
const MISSING_FIELDS: readonly InstagramImportMissingField[] = [
  'title',
  'description',
  'category',
  'date',
];
const EXISTING_STATUSES: readonly InstagramImportExistingEventStatus[] = [
  'draft',
  'active',
  'past',
];

export class InstagramImportError extends Error {
  readonly kind: InstagramImportErrorKind;
  readonly retryAfterSeconds: number | null;

  constructor(kind: InstagramImportErrorKind, retryAfterSeconds: number | null = null) {
    super(`Instagram import failed: ${kind}`);
    this.name = 'InstagramImportError';
    this.kind = kind;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';

const instantOrNull = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' && !Number.isNaN(Date.parse(value)) ? value : null;

const matching = (value: unknown, pattern: RegExp): string | null =>
  typeof value === 'string' && pattern.test(value) ? value : null;

function known<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  const found = value.filter((item): item is T => allowed.includes(item as T));
  return [...new Set(found)];
}

function toOccurrence(raw: unknown): InstagramImportOccurrence | null {
  if (!isRecord(raw)) return null;
  const date = matching(raw.date, DATE_VALUE);
  const startTime = instantOrNull(raw.start_time);
  if (!date || !startTime) return null;

  const start = matching(raw.start, TIME_VALUE);
  return {
    label: text(raw.label, LABEL_MAX).trim() || null,
    date,
    start,
    end_date: matching(raw.end_date, DATE_VALUE),
    end: start ? matching(raw.end, TIME_VALUE) : null,
    all_day: raw.all_day === true,
    start_time: startTime,
    end_time: instantOrNull(raw.end_time),
    unverified: known(raw.unverified, DATE_FIELDS),
  };
}

function toPrefill(raw: Record<string, unknown>): InstagramImportPrefill {
  const images = Array.isArray(raw.images)
    ? raw.images.filter(
        (image): image is string => typeof image === 'string' && WEB_URL.test(image)
      )
    : [];
  return {
    title: text(raw.title, EVENT_TEXT_LIMITS.title),
    description: text(raw.description, EVENT_TEXT_LIMITS.description),
    categories: known(raw.categories, CATEGORIES),
    images: images.slice(0, MAX_EVENT_IMAGES),
    start_time: instantOrNull(raw.start_time),
    end_time: instantOrNull(raw.end_time),
    all_day: raw.all_day === true,
    street_address: text(raw.street_address, STREET_MAX),
    postal_code: text(raw.postal_code, POSTAL_CODE_MAX),
    city: text(raw.city, CITY_MAX),
    country: text(raw.country, COUNTRY_MAX),
    website_url: text(raw.website_url, EVENT_TEXT_LIMITS.websiteUrl),
  };
}

function toHints(raw: unknown): InstagramImportHints {
  const hints = isRecord(raw) ? raw : {};
  const existingEventId =
    typeof hints.existingEventId === 'string' && hints.existingEventId !== ''
      ? hints.existingEventId
      : null;
  return {
    notAnEvent: hints.notAnEvent === true,
    missing: known(hints.missing, MISSING_FIELDS),
    unverified: known(hints.unverified, UNVERIFIED_FIELDS),
    pastDatesDropped: hints.pastDatesDropped === true,
    countryUnsupported: hints.countryUnsupported === true,
    defaultImage: hints.defaultImage === true,
    existingEventId,
    existingEventStatus: existingEventId
      ? (EXISTING_STATUSES.find((status) => status === hints.existingEventStatus) ?? null)
      : null,
  };
}

function toResult(data: Record<string, unknown>): InstagramImportResult | null {
  if (!isRecord(data.prefill)) return null;
  const occurrences = Array.isArray(data.occurrences)
    ? data.occurrences
        .map(toOccurrence)
        .filter((occurrence): occurrence is InstagramImportOccurrence => occurrence !== null)
        .slice(0, INSTAGRAM_IMPORT.maxOccurrences)
    : [];
  return {
    prefill: toPrefill(data.prefill),
    occurrences,
    hints: toHints(data.hints),
  };
}

export function toInstagramImportView(body: unknown): InstagramImportView | null {
  if (!isRecord(body) || body.success !== true || !isRecord(body.data)) return null;
  const data = body.data;

  if (data.status === 'pending') {
    return { status: 'pending', stage: data.stage === 'reading' ? 'reading' : 'fetching' };
  }
  if (data.status === 'failed') {
    const reason =
      data.reason === 'post_unavailable' ||
      data.reason === 'timeout' ||
      data.reason === 'temporarily_unavailable'
        ? data.reason
        : 'unknown';
    return { status: 'failed', reason };
  }
  if (data.status === 'done') {
    const result = toResult(data);
    return result ? { status: 'done', result } : { status: 'failed', reason: 'unknown' };
  }
  return null;
}

interface FailedRequest {
  isRateLimited?: boolean;
  retryAfter?: unknown;
  code?: unknown;
  response?: { status?: number; data?: { code?: unknown } };
}

function toImportError(error: unknown, call: 'start' | 'poll'): InstagramImportError {
  if (error instanceof InstagramImportError) return error;

  const failed = (error ?? {}) as FailedRequest;
  if (failed.isRateLimited === true) {
    const retryAfter = Number(failed.retryAfter);
    return new InstagramImportError(
      'rate_limited',
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null
    );
  }
  if (isNetworkError(error)) {
    return new InstagramImportError(failed.code === 'ECONNABORTED' ? 'timeout' : 'network');
  }

  const status = failed.response?.status;
  const code = failed.response?.data?.code;
  if (code === 'IMPORT_TEMPORARILY_UNAVAILABLE' || (call === 'start' && status === 503)) {
    return new InstagramImportError('unavailable');
  }
  if (status === 404) return new InstagramImportError('not_found');
  if (status === 400) {
    if (code === 'INVALID_INSTAGRAM_URL') return new InstagramImportError('invalid_link');
    if (code === 'ONLY_POSTS_SUPPORTED') return new InstagramImportError('only_posts');
    return new InstagramImportError('link_refused');
  }
  return new InstagramImportError('unknown');
}

function logFailure(call: 'start' | 'poll', error: InstagramImportError): void {
  logger.info('[InstagramImport] Request failed', { call, kind: error.kind });
}

function remainingRequests(headers: unknown): number | null {
  if (!isRecord(headers)) return null;
  const raw = headers['x-ratelimit-remaining'];
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const remaining = Number(raw);
  return raw !== '' && Number.isFinite(remaining) ? remaining : null;
}

export async function startInstagramImport(url: string): Promise<string> {
  try {
    const response = await api.post<unknown>(
      IMPORT_PATH,
      { url },
      { timeout: INSTAGRAM_IMPORT.startTimeoutMs }
    );
    const body = response.data;
    const importId = isRecord(body) && isRecord(body.data) ? body.data.importId : null;
    if (typeof importId !== 'string' || importId === '') {
      throw new InstagramImportError('unknown');
    }
    return importId;
  } catch (error) {
    const importError = toImportError(error, 'start');
    logFailure('start', importError);
    throw importError;
  }
}

export async function getInstagramImport(importId: string): Promise<InstagramImportPoll> {
  try {
    const response = await api.get<unknown>(`${IMPORT_PATH}/${encodeURIComponent(importId)}`);
    const view = toInstagramImportView(response.data);
    if (!view) throw new InstagramImportError('unknown');
    return { view, rateLimitRemaining: remainingRequests(response.headers) };
  } catch (error) {
    const importError = toImportError(error, 'poll');
    logFailure('poll', importError);
    throw importError;
  }
}
