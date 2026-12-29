import type { AxiosRequestConfig } from 'axios';
import api from './api';
import {
  Event,
  CreateEventRequest,
  CreateDraftRequest,
  DuplicateReason,
  DuplicateRelationship,
  DuplicateStrength,
  DuplicateSummary,
  DuplicateWarningReport,
  EventCountry,
  EventCreatedVia,
  UpdateEventRequest,
  PublishDraftResponse,
  PickedImage,
} from '@/types/event.types';
import type {
  CreateEventReport,
  CreateSeriesDraftRequest,
  CreateSeriesRequest,
  EventSeries,
  EventSeriesSummary,
  RecurrenceInput,
  RecurrencePreview,
  SeriesAddDatesRequest,
  SeriesAddDatesResult,
  SeriesCancelResult,
  SeriesDeleteResult,
  SeriesEditRequest,
  SeriesEditResult,
  SeriesPublishResult,
} from '@/types/eventSeries.types';
import { API_LIMITS } from '@/constants/ApiConfig';
import { MAX_EVENT_LOOKBACK_MS } from '@/constants/EventConfig';
import { parseAsUTC } from '@/utils/eventFormatters';
import { isEventOngoing } from '@/utils/eventStatus';
import { isNetworkError } from '@/utils/networkError';
import { logger } from '@/utils/logger';
import { isAreaTokenSelection, withoutFrenchAreas } from '@/utils/locationFilterOptions';

export type {
  Event,
  CreateEventRequest,
  CreateDraftRequest,
  DuplicateSummary,
  DuplicateWarningReport,
  UpdateEventRequest,
  PublishDraftResponse,
  PickedImage,
};

export interface EventFilterParams {
  startDate?: string;
  limit?: number;
  offset?: number;
  dateFilter?: 'today' | 'tomorrow' | 'thisWeek' | 'thisWeekend' | 'thisMonth';
  postalCodes?: string[];
  areas?: string[];
  organizers?: string[];
  category?: string;
  country?: EventCountry;
  search?: string;
  includeEnded?: boolean;
  organizerId?: string;
  organizationId?: string;
}

export interface EventsPageResponse {
  events: Event[];
  total: number;
  limit: number;
  offset: number;
  etag?: string;
  notModified?: boolean;
  filters_applied?: Record<string, unknown>;
}

function readETag(headers: unknown): string | undefined {
  if (!headers || typeof headers !== 'object') return undefined;
  const bag = headers as Record<string, unknown>;
  const value = bag.etag ?? bag.ETag ?? bag.Etag;
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export async function getEventsBackend(
  filters: EventFilterParams = {},
  options?: { timeout?: number; ifNoneMatch?: string; skipAuth?: boolean }
): Promise<EventsPageResponse> {
  try {
    const {
      startDate,
      limit = API_LIMITS.EVENTS_DEFAULT,
      offset = 0,
      dateFilter,
      postalCodes,
      areas,
      organizers,
      category,
      country,
      search,
      includeEnded,
      organizerId,
      organizationId,
    } = filters;

    logger.debug('[EventService] getEventsBackend called', {
      startDate,
      limit,
      offset,
      dateFilter,
      postalCodes,
      areas,
      organizers,
      category,
      country,
      search,
      includeEnded,
      organizerId,
      organizationId,
    });

    const params: Record<string, string | number | boolean> = {
      limit,
      offset,
    };

    if (startDate) {
      params.startDate = startDate;
    }

    if (dateFilter) {
      params.dateFilter = dateFilter;
    }

    if (postalCodes && postalCodes.length > 0) {
      params.postalCodes = postalCodes.join(',');
    }

    if (areas && areas.length > 0) {
      params.areas = areas.join(',');
    }

    if (organizers && organizers.length > 0) {
      params.organizers = organizers.join(',');
    }

    if (category) {
      params.category = category;
    }

    if (country) {
      params.country = country;
    }

    if (search && search.trim()) {
      params.search = search.trim();
    }

    if (includeEnded !== undefined) {
      params.includeEnded = includeEnded;
    }

    if (organizerId) {
      params.organizer_id = organizerId;
    }

    if (organizationId) {
      params.organization_id = organizationId;
    }

    const config: AxiosRequestConfig = { params };

    if (options?.timeout !== undefined) {
      config.timeout = options.timeout;
    }

    if (options?.skipAuth) {
      config.skipAuth = true;
    }

    if (options?.ifNoneMatch) {
      config.headers = { 'If-None-Match': options.ifNoneMatch };
      config.validateStatus = (status) => (status >= 200 && status < 300) || status === 304;
    }

    const response = await api.get<{
      success: boolean;
      data: {
        events: Event[];
        total: number;
        limit: number;
        offset: number;
        filters_applied?: Record<string, unknown>;
      };
    }>('/events', config);

    if (response.status === 304) {
      return {
        events: [],
        total: 0,
        limit,
        offset,
        etag: readETag(response.headers) ?? options?.ifNoneMatch,
        notModified: true,
      };
    }

    if (!response.data.success) {
      throw new Error('Failed to fetch events');
    }

    return { ...response.data.data, etag: readETag(response.headers) };
  } catch (error: any) {
    if (isNetworkError(error)) {
      throw error;
    }
    throw new Error(error.response?.data?.error || error.message || 'Failed to fetch events');
  }
}

export type FranceSupport = 'available' | 'unavailable' | 'unknown';

export async function probeFranceSupport(): Promise<FranceSupport> {
  try {
    const response = await api.get<{ success: boolean }>('/events', {
      params: { country: 'france', limit: 1 },
      skipAuth: true,
      validateStatus: (status) => status === 200 || status === 400,
    });
    if (response.status === 400) return 'unavailable';
    return response.data?.success === true ? 'available' : 'unknown';
  } catch (error) {
    logger.warn('[EventService] France support probe failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return 'unknown';
  }
}

export class LocationSelectionTooBroadError extends Error {
  constructor() {
    super('Location selection is too broad');
    this.name = 'LocationSelectionTooBroadError';
  }
}

export async function getEventsForLocations(
  filters: EventFilterParams,
  locations: string[],
  expandToPostalCodes: (values: string[]) => { codes: string[]; truncated: boolean }
): Promise<EventsPageResponse> {
  if (locations.length === 0) return getEventsBackend(filters);

  if (isAreaTokenSelection(locations)) {
    const response = await getEventsBackend({ ...filters, areas: locations });
    if (response.filters_applied && 'areas' in response.filters_applied) return response;
    logger.info('[EventService] Backend ignored areas; retrying with postal codes');
  }

  const legacyLocations = withoutFrenchAreas(locations);
  if (legacyLocations.length === 0) {
    return {
      events: [],
      total: 0,
      limit: filters.limit ?? API_LIMITS.EVENTS_DEFAULT,
      offset: filters.offset ?? 0,
    };
  }
  const { codes, truncated } = expandToPostalCodes(legacyLocations);
  if (truncated) throw new LocationSelectionTooBroadError();
  return getEventsBackend({ ...filters, postalCodes: codes });
}

export interface OrganizationEventsOptions {
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
  includeAvatars?: boolean;
}

export interface OrganizationEventsResponse {
  events: Event[];
  total: number;
}

export async function getOrganizationUpcomingEvents(
  organizationId: string,
  options?: Omit<OrganizationEventsOptions, 'endDate'>
): Promise<OrganizationEventsResponse> {
  try {
    const params: Record<string, string | number | boolean> = {};

    params.startDate = options?.startDate || new Date().toISOString();

    if (options?.limit) params.limit = options.limit;
    if (options?.offset) params.offset = options.offset;
    if (options?.includeAvatars) params.includeAvatars = true;

    logger.debug('[EventService] getOrganizationUpcomingEvents called', {
      organizationId,
      params,
    });

    const response = await api.get<{
      success: boolean;
      data: {
        events: Event[];
        total: number;
      };
      message: string;
    }>(`/organizations/${encodeURIComponent(organizationId)}/events`, { params });

    if (!response.data.success) {
      throw new Error('Failed to fetch organization events');
    }

    return response.data.data;
  } catch (error: any) {
    throw new Error(
      error.response?.data?.error || error.message || 'Failed to fetch organization events'
    );
  }
}

export async function getOrganizationPastEvents(
  organizationId: string,
  options?: Omit<OrganizationEventsOptions, 'startDate'>
): Promise<OrganizationEventsResponse> {
  try {
    const params: Record<string, string | number | boolean> = {};

    params.endDate = options?.endDate || new Date().toISOString();

    if (options?.limit) params.limit = options.limit;
    if (options?.offset) params.offset = options.offset;
    if (options?.includeAvatars) params.includeAvatars = true;

    logger.debug('[EventService] getOrganizationPastEvents called', {
      organizationId,
      params,
    });

    const response = await api.get<{
      success: boolean;
      data: {
        events: Event[];
        total: number;
      };
      message: string;
    }>(`/organizations/${encodeURIComponent(organizationId)}/events`, { params });

    if (!response.data.success) {
      throw new Error('Failed to fetch organization past events');
    }

    return response.data.data;
  } catch (error: any) {
    throw new Error(
      error.response?.data?.error || error.message || 'Failed to fetch organization past events'
    );
  }
}

export class EventNotFoundError extends Error {
  code = 'EVENT_NOT_FOUND' as const;
  constructor(eventId: string) {
    super(`Event with ID ${eventId} not found`);
    this.name = 'EventNotFoundError';
  }
}

export class EventNetworkError extends Error {
  code = 'EVENT_NETWORK_ERROR' as const;
  constructor(eventId: string) {
    super(`Network failure while loading event ${eventId}`);
    this.name = 'EventNetworkError';
  }
}

const isEventInstant = (value: unknown): boolean =>
  typeof value === 'string' && value !== '' && !Number.isNaN(parseAsUTC(value).getTime());

function isEventShaped(value: unknown): value is Event {
  if (typeof value !== 'object' || value === null) return false;
  const { $id, title, start_time: start, end_time: end } = value as Record<string, unknown>;
  return (
    typeof $id === 'string' &&
    $id !== '' &&
    typeof title === 'string' &&
    isEventInstant(start) &&
    (end === undefined || end === null || end === '' || isEventInstant(end))
  );
}

export async function getEventByIdBackend(
  eventId: string,
  includeAvatars: boolean = false
): Promise<Event> {
  try {
    const config = includeAvatars ? { params: { includeAvatars: true } } : undefined;

    const response = await api.get<{
      success: boolean;
      data: Event;
    }>(`/events/${encodeURIComponent(eventId)}`, config);

    if (!response.data.success || !isEventShaped(response.data.data)) {
      throw new Error('Failed to fetch event');
    }

    return response.data.data;
  } catch (error: any) {
    if (error.response?.status === 404) {
      throw new EventNotFoundError(eventId);
    }

    if (isNetworkError(error)) {
      throw new EventNetworkError(eventId);
    }

    throw new Error(error.response?.data?.error || error.message || 'Failed to fetch event');
  }
}

function normalizeArrayField(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    const cleaned = value.filter((v): v is string => typeof v === 'string' && v.trim() !== '');
    return cleaned.length > 0 ? cleaned : undefined;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    return [value];
  }
  return undefined;
}

function normalizeEventPayload<T extends Record<string, unknown>>(eventData: T): T {
  const normalized: Record<string, unknown> = {
    ...eventData,
    categories: normalizeArrayField(eventData.categories),
    co_organizers: normalizeArrayField(eventData.co_organizers),
    postal_code:
      eventData.postal_code !== null && eventData.postal_code !== undefined
        ? String(eventData.postal_code)
        : undefined,
  };
  if (normalized.recurrence) {
    delete normalized.start_time;
    delete normalized.end_time;
    delete normalized.all_day;
  }
  return normalized as T;
}

function isPickedImage(value: unknown): value is PickedImage {
  return typeof value === 'object' && value !== null && 'uri' in value;
}

function toImageFilePart(image: PickedImage): Blob {
  return {
    uri: image.uri,
    type: image.mimeType || 'image/jpeg',
    name: image.fileName || `event_${Date.now()}.jpg`,
  } as unknown as Blob;
}

function buildEventFormData(
  eventData: Record<string, unknown>,
  image: PickedImage | null,
  images?: (PickedImage | string)[]
): { payload: FormData; headers: Record<string, string> } {
  const formData = new FormData();

  Object.keys(eventData).forEach((key) => {
    if (key === 'image' || key === 'images') return;

    const value = eventData[key];

    if (value === null || value === undefined) return;

    if (key === 'categories' || key === 'co_organizers') {
      if (Array.isArray(value)) {
        formData.append(key, JSON.stringify(value));
      }
    } else if (key === 'recurrence') {
      formData.append(key, JSON.stringify(value));
    } else if (key === 'postal_code') {
      formData.append(key, String(value));
    } else if (key === 'geocod_lat' || key === 'geocod_lng') {
      formData.append(key, String(value));
    } else if (
      key === 'help_needed' ||
      key === 'is_draft' ||
      key === 'all_day' ||
      key === 'duplicate_override' ||
      key === 'owner_is_co_organizer'
    ) {
      formData.append(key, String(value));
    } else if (typeof value === 'string') {
      formData.append(key, value);
    }
  });

  if (images) {
    formData.append(
      'images',
      JSON.stringify(images.map((entry) => (isPickedImage(entry) ? 'new' : entry)))
    );
    images
      .filter(isPickedImage)
      .forEach((file) => formData.append('images', toImageFilePart(file)));
  } else if (image) {
    formData.append('image', toImageFilePart(image));
  }

  return { payload: formData, headers: { 'Content-Type': 'multipart/form-data' } };
}

const DUPLICATE_RELATIONSHIPS: DuplicateRelationship[] = ['own', 'co_organized', 'other_org'];
const DUPLICATE_REASONS: DuplicateReason[] = ['url', 'content', 'url-recurring', 'fuzzy'];
const DUPLICATE_STRENGTHS: DuplicateStrength[] = ['strong', 'weak'];

const stringOrNull = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;

function parseDuplicateSummary(raw: unknown): DuplicateSummary | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const entry = raw as Record<string, unknown>;
  const id = stringOrNull(entry.id);
  if (!id) return null;

  const relationship = DUPLICATE_RELATIONSHIPS.includes(entry.relationship as DuplicateRelationship)
    ? (entry.relationship as DuplicateRelationship)
    : 'other_org';
  const reason = DUPLICATE_REASONS.includes(entry.reason as DuplicateReason)
    ? (entry.reason as DuplicateReason)
    : 'content';
  const strength = DUPLICATE_STRENGTHS.includes(entry.strength as DuplicateStrength)
    ? (entry.strength as DuplicateStrength)
    : 'strong';

  return {
    id,
    title: stringOrNull(entry.title),
    start_time: stringOrNull(entry.start_time),
    city: stringOrNull(entry.city),
    status: stringOrNull(entry.status),
    organization_id: stringOrNull(entry.organization_id),
    relationship,
    reason,
    strength,
    ...(typeof entry.similarity === 'number' ? { similarity: entry.similarity } : {}),
    ...(stringOrNull(entry.occurrence_start_time)
      ? { occurrence_start_time: stringOrNull(entry.occurrence_start_time) }
      : {}),
  };
}

function parseDuplicateSummaries(raw: unknown): DuplicateSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(parseDuplicateSummary)
    .filter((entry): entry is DuplicateSummary => entry !== null);
}

function collectDuplicateWarnings(
  responseData: unknown,
  report: DuplicateWarningReport | undefined,
  wasOverridden = false
): void {
  if (!report || wasOverridden) return;
  const warnings = (responseData as { warnings?: { possibleDuplicates?: unknown } } | undefined)
    ?.warnings?.possibleDuplicates;
  const parsed = parseDuplicateSummaries(warnings);
  if (parsed.length > 0) {
    report.possibleDuplicates = parsed;
  }
}

export class DuplicateEventError extends Error {
  code = 'DUPLICATE_EVENT' as const;
  duplicates: DuplicateSummary[];
  canOverride: boolean;
  constructor(message: string, duplicates: DuplicateSummary[], canOverride: boolean) {
    super(message);
    this.name = 'DuplicateEventError';
    this.duplicates = duplicates;
    this.canOverride = canOverride;
  }
}

function isDuplicateEventResponse(error: {
  response?: { status?: number; data?: { code?: string } };
}): boolean {
  return error.response?.status === 409 && error.response?.data?.code === 'DUPLICATE_EVENT';
}

function duplicateEventErrorFrom(
  data: { error?: string; duplicates?: unknown; canOverride?: unknown } | undefined,
  fallbackMessage: string
): DuplicateEventError {
  return new DuplicateEventError(
    data?.error || fallbackMessage,
    parseDuplicateSummaries(data?.duplicates),
    data?.canOverride === true
  );
}

export interface CreateEventOptions {
  duplicateOverride?: boolean;
  report?: CreateEventReport;
}

const SERIES_ERROR_CODES = new Set([
  'RECURRENCE_DISABLED',
  'RECURRENCE_INVALID',
  'RECURRENCE_UNTIL_BEFORE_START',
  'RECURRENCE_TOO_FEW_OCCURRENCES',
  'RECURRENCE_TOO_MANY_OCCURRENCES',
  'VALIDATION_ERROR',
  'MISSING_START_TIME',
  'SERIES_NOT_FOUND',
  'SERIES_NOTHING_UPCOMING',
  'SERIES_SCHEDULE_IMMUTABLE',
  'SERIES_ENDED',
  'INVALID_FROM_EVENT',
  'CANCELLATION_REASON_TOO_LONG',
  'NOT_ORGANIZATION_MEMBER',
  'CONFLICT',
]);

export class EventSeriesError extends Error {
  code: string;
  max?: number;
  windowEnd?: string;
  constructor(code: string, message: string, cap?: { max?: number; windowEnd?: string }) {
    super(message);
    this.name = 'EventSeriesError';
    this.code = code;
    this.max = cap?.max;
    this.windowEnd = cap?.windowEnd;
  }
}

function seriesErrorFrom(data: unknown): EventSeriesError | null {
  const body = data as
    { code?: unknown; error?: unknown; max?: unknown; window_end?: unknown } | undefined;
  if (typeof body?.code !== 'string' || !SERIES_ERROR_CODES.has(body.code)) return null;
  return new EventSeriesError(body.code, typeof body.error === 'string' ? body.error : body.code, {
    max: typeof body.max === 'number' ? body.max : undefined,
    windowEnd: typeof body.window_end === 'string' ? body.window_end : undefined,
  });
}

function incompleteFieldsFrom(data: { fields?: unknown } | undefined): string[] {
  if (!Array.isArray(data?.fields)) return [];
  return data.fields
    .map((entry) => (typeof entry === 'string' ? entry : (entry as { field?: unknown })?.field))
    .filter((field): field is string => typeof field === 'string');
}

function rethrowSeriesError(error: any, fallbackMessage: string): never {
  if (error?.isRateLimited || error?.code === 'RATE_LIMIT_EXCEEDED') {
    throw error;
  }
  if (error instanceof EventSeriesError) {
    throw error;
  }
  if (isDuplicateEventResponse(error)) {
    throw duplicateEventErrorFrom(error.response.data, 'This event already exists');
  }
  if (error.response?.status === 422 && error.response?.data?.code === 'EVENT_INCOMPLETE') {
    throw new EventIncompleteError(incompleteFieldsFrom(error.response.data));
  }
  const seriesError = seriesErrorFrom(error.response?.data);
  if (seriesError) {
    throw seriesError;
  }
  if (error.response?.status === 401) {
    throw new Error('Please log in to perform this action');
  }
  if (error.response?.status === 403) {
    throw new Error('You do not have permission to perform this action');
  }
  throw new Error(error.response?.data?.error || error.message || fallbackMessage);
}

export async function createEventBackend(
  eventData: CreateEventRequest | CreateSeriesRequest,
  options?: CreateEventOptions
): Promise<Event> {
  const isRecurring = 'recurrence' in eventData && !!eventData.recurrence;
  try {
    logger.debug('[EventService] createEventBackend called', {
      title: eventData.title,
      hasImage: !!eventData.image,
      imageCount: eventData.images?.length ?? 0,
      duplicateOverride: options?.duplicateOverride === true,
    });
    const normalized = normalizeEventPayload(eventData as unknown as Record<string, unknown>);
    if (options?.duplicateOverride) {
      (normalized as Record<string, unknown>).duplicate_override = true;
    }
    const hasImagesList = Array.isArray(eventData.images) && eventData.images.length > 0;
    const imagesHasNewFile = hasImagesList && eventData.images!.some(isPickedImage);
    const hasImageFile = !!eventData.image?.uri;

    let payload: FormData | Record<string, unknown>;
    let headers: Record<string, string> = {};

    if (imagesHasNewFile) {
      ({ payload, headers } = buildEventFormData(normalized, null, eventData.images));
    } else if (!hasImagesList && hasImageFile) {
      ({ payload, headers } = buildEventFormData(normalized, eventData.image!));
    } else {
      payload = normalized;
      if (hasImagesList) {
        delete (payload as Record<string, unknown>).image;
      } else {
        delete (payload as Record<string, unknown>).images;
      }
      headers['Content-Type'] = 'application/json';
    }

    const response = await api.post<{
      success: boolean;
      data: Event;
      series?: EventSeriesSummary;
      message: string;
    }>('/events', payload, {
      headers,
      timeout: 60000,
    });

    if (!response.data.success || !response.data.data?.$id) {
      throw new Error('Failed to create event');
    }

    collectDuplicateWarnings(response.data, options?.report, options?.duplicateOverride);

    if (isRecurring) {
      if (!response.data.series) {
        throw new EventSeriesError('SERIES_NOT_CONFIRMED', 'The server did not confirm the series');
      }
      if (options?.report) options.report.series = response.data.series;
    }

    return response.data.data;
  } catch (error: any) {
    if (isRecurring) {
      rethrowSeriesError(error, 'Failed to create the series');
    }
    if (error?.isRateLimited || error?.code === 'RATE_LIMIT_EXCEEDED') {
      throw error;
    }
    if (isDuplicateEventResponse(error)) {
      throw duplicateEventErrorFrom(error.response.data, 'This event already exists');
    }
    throw new Error(error.response?.data?.error || error.message || 'Failed to create event');
  }
}

export async function updateEvent(eventId: string, eventData: UpdateEventRequest): Promise<Event> {
  try {
    logger.debug('[EventService] updateEvent called', { eventId });
    const normalized = normalizeEventPayload(eventData as unknown as Record<string, unknown>);
    const imagesHasNewFile =
      Array.isArray(eventData.images) && eventData.images.some(isPickedImage);
    const imageIsFile = isPickedImage(eventData.image);

    let payload: FormData | Record<string, unknown>;
    let headers: Record<string, string> = {};

    if (imagesHasNewFile) {
      ({ payload, headers } = buildEventFormData(normalized, null, eventData.images!));
    } else if (eventData.images === undefined && imageIsFile) {
      ({ payload, headers } = buildEventFormData(normalized, eventData.image as PickedImage));
    } else {
      payload = normalized;
      if (eventData.images !== undefined) {
        delete (payload as Record<string, unknown>).image;
      }
      headers['Content-Type'] = 'application/json';
    }

    const response = await api.put<{
      success: boolean;
      data: Event;
      message: string;
    }>(`/events/${encodeURIComponent(eventId)}`, payload, {
      headers,
      timeout: 60000,
    });

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to update event');
    }

    return response.data.data;
  } catch (error: any) {
    if (error?.isRateLimited || error?.code === 'RATE_LIMIT_EXCEEDED') {
      throw error;
    }
    if (error.response?.status === 403) {
      throw new Error('You do not have permission to update this event');
    }
    if (error.response?.status === 404) {
      throw new Error('Event not found');
    }

    throw new Error(error.response?.data?.error || error.message || 'Failed to update event');
  }
}

export interface CancelEventResponse {
  $id: string;
  status: 'cancelled';
  cancelled_at: string;
  cancellation_reason: string | null;
}

export class EventAlreadyCancelledError extends Error {
  code = 'EVENT_ALREADY_CANCELLED' as const;
  constructor(message = 'This event has already been cancelled') {
    super(message);
    this.name = 'EventAlreadyCancelledError';
  }
}

export class PastEventCancelError extends Error {
  code = 'PAST_EVENT_CANCEL_FORBIDDEN' as const;
  constructor(message = 'This event is over and can no longer be cancelled') {
    super(message);
    this.name = 'PastEventCancelError';
  }
}

export async function cancelEvent(eventId: string, reason?: string): Promise<CancelEventResponse> {
  try {
    const body = reason && reason.trim() ? { reason: reason.trim() } : {};
    const response = await api.post<{
      success: boolean;
      data: CancelEventResponse;
    }>(`/events/${encodeURIComponent(eventId)}/cancel`, body);

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to cancel event');
    }
    return response.data.data;
  } catch (error: any) {
    if (error.response?.status === 409) {
      throw new EventAlreadyCancelledError();
    }
    if (error.response?.status === 401) {
      throw new Error('Please log in to cancel this event');
    }
    if (error.response?.data?.code === 'PAST_EVENT_CANCEL_FORBIDDEN') {
      throw new PastEventCancelError();
    }
    if (error.response?.status === 403) {
      throw new Error('You do not have permission to cancel this event');
    }
    if (error.response?.status === 404) {
      throw new Error('Event not found');
    }
    throw new Error(error.response?.data?.error || error.message || 'Failed to cancel event');
  }
}

export async function deleteEvent(eventId: string): Promise<void> {
  try {
    await api.delete(`/events/${encodeURIComponent(eventId)}`);
  } catch (error: any) {
    if (error.response?.status === 404) {
      throw new Error('Event not found');
    }
    if (error.response?.status === 403) {
      throw new Error('You do not have permission to delete this event');
    }
    if (error.response?.status === 401) {
      throw new Error('Please log in to delete this event');
    }

    throw new Error(error.response?.data?.error || error.message || 'Failed to delete event');
  }
}

export interface EventCounts {
  upcoming: number;
  past: number;
  draft: number;
}

export async function fetchEventCounts(organizationIds: string[]): Promise<EventCounts> {
  try {
    if (organizationIds.length === 0) {
      return { upcoming: 0, past: 0, draft: 0 };
    }

    const lookbackDate = new Date(Date.now() - MAX_EVENT_LOOKBACK_MS).toISOString();

    const [upcomingResponse, pastResponse, draftTotal] = await Promise.all([
      getOrganizationUpcomingEvents(organizationIds[0], {
        startDate: lookbackDate,
        limit: API_LIMITS.EVENTS_DEFAULT,
      }),
      getOrganizationPastEvents(organizationIds[0], { limit: 1 }),
      getDraftsTotalForOrganizations(organizationIds),
    ]);

    const ongoingCount = upcomingResponse.events.filter((event) => isEventOngoing(event)).length;

    return {
      upcoming: ongoingCount,
      past: pastResponse.total,
      draft: draftTotal,
    };
  } catch (error: any) {
    throw new Error(error.response?.data?.error || error.message || 'Failed to fetch event counts');
  }
}

async function getDraftsTotalForOrganizations(organizationIds: string[]): Promise<number> {
  const results = await Promise.allSettled(
    organizationIds.map((organizationId) => getDraftEvents(organizationId, { limit: 1 }))
  );

  let total = 0;
  for (const [index, result] of results.entries()) {
    if (result.status === 'fulfilled') {
      total += result.value.total;
    } else {
      logger.warn('[EventService] Draft count failed for one organization', {
        organizationId: organizationIds[index],
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
    }
  }

  return total;
}

export async function createDraftEvent(
  eventData: CreateDraftRequest | CreateSeriesDraftRequest,
  options?: CreateEventOptions
): Promise<Event> {
  return createEventBackend({ ...eventData, is_draft: true } as CreateEventRequest, options);
}

export interface DraftEventsQuery {
  limit?: number;
  offset?: number;
  includeAvatars?: boolean;
  search?: string;
  category?: string;
  createdVia?: EventCreatedVia;
}

export async function getDraftEvents(
  organizationId: string,
  options?: DraftEventsQuery
): Promise<OrganizationEventsResponse> {
  try {
    const params: Record<string, string | number | boolean> = {
      organization_id: organizationId,
    };
    if (options?.includeAvatars) params.includeAvatars = true;
    if (options?.limit) params.limit = options.limit;
    if (options?.offset) params.offset = options.offset;
    if (options?.search?.trim()) params.search = options.search.trim().slice(0, 200);
    if (options?.category) params.category = options.category;
    if (options?.createdVia) params.created_via = options.createdVia;

    logger.debug('[EventService] getDraftEvents called', { organizationId, params });

    const response = await api.get<{
      success: boolean;
      data: {
        events: Event[];
        total: number;
      };
    }>('/events/drafts', { params });

    if (!response.data.success) {
      throw new Error('Failed to fetch draft events');
    }

    return response.data.data;
  } catch (error: any) {
    throw new Error(error.response?.data?.error || error.message || 'Failed to fetch draft events');
  }
}

export async function getDraftEventsForOrganizations(
  organizationIds: string[],
  options?: DraftEventsQuery
): Promise<OrganizationEventsResponse> {
  if (organizationIds.length === 0) {
    return { events: [], total: 0 };
  }
  if (organizationIds.length === 1) {
    return getDraftEvents(organizationIds[0], options);
  }

  const responses = await Promise.all(
    organizationIds.map((organizationId) => getDraftEvents(organizationId, options))
  );

  const seen = new Set<string>();
  const events: Event[] = [];
  let total = 0;

  for (const response of responses) {
    total += response.total;
    for (const event of response.events) {
      if (seen.has(event.$id)) continue;
      seen.add(event.$id);
      events.push(event);
    }
  }

  return { events, total };
}

export async function getDraftEventPreview(eventId: string): Promise<Event> {
  try {
    const response = await api.get<{
      success: boolean;
      data: Event;
    }>(`/events/${encodeURIComponent(eventId)}/preview`);

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to load draft');
    }

    return response.data.data;
  } catch (error: any) {
    if (error.response?.status === 404) {
      throw new EventNotFoundError(eventId);
    }
    throw new Error(error.response?.data?.error || error.message || 'Failed to load draft');
  }
}

export async function patchEvent(eventId: string, partial: UpdateEventRequest): Promise<Event> {
  const imageIsFile = isPickedImage(partial.image);
  const imagesHasNewFile = Array.isArray(partial.images) && partial.images.some(isPickedImage);
  if (imageIsFile || imagesHasNewFile) {
    return updateEvent(eventId, partial);
  }

  try {
    logger.debug('[EventService] patchEvent called', { eventId });
    const normalized = normalizeEventPayload(partial as unknown as Record<string, unknown>);
    if (partial.images !== undefined) {
      delete (normalized as Record<string, unknown>).image;
    }

    const response = await api.patch<{
      success: boolean;
      data: Event;
      message: string;
    }>(`/events/${encodeURIComponent(eventId)}`, normalized, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 60000,
    });

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to update draft');
    }

    return response.data.data;
  } catch (error: any) {
    if (error?.isRateLimited || error?.code === 'RATE_LIMIT_EXCEEDED') {
      throw error;
    }
    if (error.response?.status === 403) {
      throw new Error('You do not have permission to edit this event');
    }
    if (error.response?.status === 404) {
      throw new Error('Event not found');
    }
    throw new Error(error.response?.data?.error || error.message || 'Failed to update draft');
  }
}

export class EventIncompleteError extends Error {
  code = 'EVENT_INCOMPLETE' as const;
  fields: string[];
  constructor(fields: string[]) {
    super('This draft is missing required fields and cannot be published yet');
    this.name = 'EventIncompleteError';
    this.fields = fields;
  }
}

export class EventNotDraftError extends Error {
  code = 'EVENT_NOT_DRAFT' as const;
  constructor() {
    super('This event has already been published');
    this.name = 'EventNotDraftError';
  }
}

export async function publishDraft(
  eventId: string,
  options?: { duplicateOverride?: boolean; report?: DuplicateWarningReport }
): Promise<PublishDraftResponse> {
  try {
    const body = options?.duplicateOverride ? { duplicate_override: true } : {};
    const response = await api.post<{
      success: boolean;
      data: PublishDraftResponse;
    }>(`/events/${encodeURIComponent(eventId)}/publish`, body);

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to publish draft');
    }

    collectDuplicateWarnings(response.data, options?.report, options?.duplicateOverride);

    return response.data.data;
  } catch (error: any) {
    if (error?.isRateLimited || error?.code === 'RATE_LIMIT_EXCEEDED') {
      throw error;
    }
    if (error.response?.status === 422 && error.response?.data?.code === 'EVENT_INCOMPLETE') {
      throw new EventIncompleteError(incompleteFieldsFrom(error.response.data));
    }
    if (isDuplicateEventResponse(error)) {
      throw duplicateEventErrorFrom(error.response.data, 'This event already exists');
    }
    if (error.response?.status === 409) {
      throw new EventNotDraftError();
    }
    if (error.response?.status === 401) {
      throw new Error('Please log in to publish this event');
    }
    if (error.response?.status === 403) {
      throw new Error('You do not have permission to publish this event');
    }
    if (error.response?.status === 404) {
      throw new Error('Event not found');
    }
    throw new Error(error.response?.data?.error || error.message || 'Failed to publish draft');
  }
}

export async function previewRecurrence(recurrence: RecurrenceInput): Promise<RecurrencePreview> {
  try {
    const response = await api.post<{ success: boolean; data: RecurrencePreview }>(
      '/events/recurrence/preview',
      { recurrence },
      { validateStatus: (status) => status === 200 || status === 400 }
    );

    if (response.status === 400) {
      throw seriesErrorFrom(response.data) ?? new Error('Failed to preview the series');
    }
    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to preview the series');
    }
    return response.data.data;
  } catch (error: any) {
    rethrowSeriesError(error, 'Failed to preview the series');
  }
}

export async function getSeries(seriesId: string): Promise<EventSeries> {
  try {
    const response = await api.get<{ success: boolean; data: EventSeries }>(
      `/events/series/${encodeURIComponent(seriesId)}`
    );

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to load the series');
    }
    return response.data.data;
  } catch (error: any) {
    rethrowSeriesError(error, 'Failed to load the series');
  }
}

function seriesScopeParams(fromEventId?: string): { from_event_id: string } | undefined {
  return fromEventId ? { from_event_id: fromEventId } : undefined;
}

export async function editSeries(
  seriesId: string,
  eventData: SeriesEditRequest,
  options?: { fromEventId?: string }
): Promise<SeriesEditResult> {
  try {
    logger.debug('[EventService] editSeries called', {
      seriesId,
      fromEventId: options?.fromEventId,
    });
    const normalized = normalizeEventPayload(eventData as unknown as Record<string, unknown>);
    const imagesHasNewFile =
      Array.isArray(eventData.images) && eventData.images.some(isPickedImage);
    const imageIsFile = isPickedImage(eventData.image);

    let payload: FormData | Record<string, unknown>;
    let headers: Record<string, string> = {};

    if (imagesHasNewFile || (eventData.images === undefined && imageIsFile)) {
      const fields = { ...normalized, ...(normalized.end_local === null && { end_local: '' }) };
      ({ payload, headers } = imagesHasNewFile
        ? buildEventFormData(fields, null, eventData.images!)
        : buildEventFormData(fields, eventData.image as PickedImage));
    } else {
      payload = normalized;
      if (eventData.images !== undefined) {
        delete (payload as Record<string, unknown>).image;
      }
      headers['Content-Type'] = 'application/json';
    }

    const response = await api.put<{ success: boolean; data: SeriesEditResult }>(
      `/events/series/${encodeURIComponent(seriesId)}`,
      payload,
      { headers, params: seriesScopeParams(options?.fromEventId), timeout: 60000 }
    );

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to update the series');
    }
    return response.data.data;
  } catch (error: any) {
    rethrowSeriesError(error, 'Failed to update the series');
  }
}

export async function cancelSeries(
  seriesId: string,
  options?: { fromEventId?: string }
): Promise<SeriesCancelResult> {
  try {
    const response = await api.post<{ success: boolean; data: SeriesCancelResult }>(
      `/events/series/${encodeURIComponent(seriesId)}/cancel`,
      {},
      { params: seriesScopeParams(options?.fromEventId) }
    );

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to cancel the series');
    }
    return response.data.data;
  } catch (error: any) {
    rethrowSeriesError(error, 'Failed to cancel the series');
  }
}

export async function deleteSeriesOccurrences(
  seriesId: string,
  options?: { fromEventId?: string }
): Promise<SeriesDeleteResult> {
  try {
    const response = await api.delete<{ success: boolean; data: SeriesDeleteResult }>(
      `/events/series/${encodeURIComponent(seriesId)}`,
      { params: seriesScopeParams(options?.fromEventId) }
    );

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to delete the dates');
    }
    return response.data.data;
  } catch (error: any) {
    rethrowSeriesError(error, 'Failed to delete the dates');
  }
}

export async function publishSeries(
  seriesId: string,
  options?: { duplicateOverride?: boolean; report?: DuplicateWarningReport }
): Promise<SeriesPublishResult> {
  try {
    const body = options?.duplicateOverride ? { duplicate_override: true } : {};
    const response = await api.post<{ success: boolean; data: SeriesPublishResult }>(
      `/events/series/${encodeURIComponent(seriesId)}/publish`,
      body,
      { timeout: 60000 }
    );

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to publish the series');
    }

    collectDuplicateWarnings(response.data, options?.report, options?.duplicateOverride);

    return response.data.data;
  } catch (error: any) {
    rethrowSeriesError(error, 'Failed to publish the series');
  }
}

export async function addSeriesDates(
  seriesId: string,
  dates: SeriesAddDatesRequest,
  options?: { duplicateOverride?: boolean; report?: DuplicateWarningReport }
): Promise<SeriesAddDatesResult> {
  try {
    const body = options?.duplicateOverride ? { ...dates, duplicate_override: true } : dates;
    const response = await api.post<{ success: boolean; data: SeriesAddDatesResult }>(
      `/events/series/${encodeURIComponent(seriesId)}/dates`,
      body
    );

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to add dates');
    }

    collectDuplicateWarnings(response.data, options?.report, options?.duplicateOverride);

    return response.data.data;
  } catch (error: any) {
    rethrowSeriesError(error, 'Failed to add dates');
  }
}
