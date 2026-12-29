import { CONFIDENCE_BANDS } from '@/constants/EventConfig';
import { Event } from '@/types/event.types';
import {
  EVENT_TIMEZONE,
  formatEventTime24h,
  getAllDayLabel,
  getDateFormatter,
  parseAsUTC,
} from '@/utils/eventFormatters';
import { getPublishIssues } from '@/utils/eventPublishReadiness';

export type DraftStatusKind = 'ready' | 'missing' | 'pastDate';

export interface DraftStatus {
  kind: DraftStatusKind;
  missingFieldKeys: string[];
}

const FIELD_TO_LABEL_KEY: Record<string, string> = {
  description: 'drafts.fieldDescription',
  categories: 'drafts.fieldCategory',
  location: 'drafts.fieldLocation',
  start_time: 'drafts.fieldDate',
};

function parseStartMs(startTime?: string | null): number {
  if (typeof startTime !== 'string' || startTime.trim() === '') return Number.NaN;
  return parseAsUTC(startTime).getTime();
}

export function getDraftStatus(event: Event, now: Date): DraftStatus {
  const issues = getPublishIssues(
    {
      description: event.description,
      categories: event.categories,
      city: event.city,
      street_address: event.street_address,
      start_time: event.start_time,
      end_time: event.end_time,
      all_day: event.all_day,
    },
    now
  );

  const hasPastDate =
    Number.isFinite(parseStartMs(event.start_time)) &&
    issues.some((issue) => issue.field === 'start_time');

  const missingFieldKeys = issues
    .filter((issue) => !(issue.field === 'start_time' && hasPastDate))
    .map((issue) => FIELD_TO_LABEL_KEY[issue.field] ?? FIELD_TO_LABEL_KEY.start_time);

  if (hasPastDate) return { kind: 'pastDate', missingFieldKeys };
  if (missingFieldKeys.length > 0) return { kind: 'missing', missingFieldKeys };
  return { kind: 'ready', missingFieldKeys: [] };
}

export interface EditedAgoParts {
  key: string;
  count?: number;
}

export interface EditedTimestamps {
  $updatedAt?: string;
  $createdAt?: string;
}

export function getEditedAgoParts(event: EditedTimestamps, now: Date): EditedAgoParts | null {
  const stamp = event.$updatedAt || event.$createdAt;
  if (!stamp) return null;

  const elapsedMs = now.getTime() - parseAsUTC(stamp).getTime();
  if (!Number.isFinite(elapsedMs)) return null;

  const minutes = Math.floor(elapsedMs / 60000);
  if (minutes < 1) return { key: 'drafts.editedJustNow' };
  if (minutes < 60) return { key: 'drafts.editedMinutesAgo', count: minutes };

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { key: 'drafts.editedHoursAgo', count: hours };

  const days = Math.floor(hours / 24);
  if (days === 1) return { key: 'drafts.editedYesterday' };
  if (days < 7) return { key: 'drafts.editedDaysAgo', count: days };

  return { key: 'drafts.editedWeeksAgo', count: Math.floor(days / 7) };
}

const LOCALE_MAP: Record<string, string> = { en: 'en-GB', fr: 'fr-FR', nl: 'nl-NL' };

export function formatDraftDateLine(
  startTime: string | undefined,
  locale: string,
  allDay?: boolean
): string | null {
  const startMs = parseStartMs(startTime);
  if (!Number.isFinite(startMs)) return null;

  const resolvedLocale = LOCALE_MAP[locale] ?? 'en-GB';
  const datePart = getDateFormatter(resolvedLocale, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    timeZone: EVENT_TIMEZONE,
  }).format(new Date(startMs));

  const timePart =
    allDay === true ? getAllDayLabel(locale) : formatEventTime24h(startTime as string);

  return `${datePart} · ${timePart}`;
}

export function sortDraftsByLastEdited<T extends EditedTimestamps>(events: T[]): T[] {
  return [...events].sort((a, b) => editedMs(b) - editedMs(a));
}

function editedMs(event: EditedTimestamps): number {
  const stamp = event.$updatedAt || event.$createdAt;
  if (!stamp) return 0;
  const ms = parseAsUTC(stamp).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export function hasConfidenceScore(event: Pick<Event, 'confidence_score'>): boolean {
  return typeof event.confidence_score === 'number';
}

export type ConfidenceBand = 'high' | 'medium' | 'low';

export function getConfidenceBand(score: number): ConfidenceBand {
  if (score >= CONFIDENCE_BANDS.high) return 'high';
  if (score >= CONFIDENCE_BANDS.medium) return 'medium';
  return 'low';
}

export type ConfidenceCheckState = 'found' | 'partial' | 'notFound' | 'notChecked';

export interface ConfidenceCheck {
  field: string;
  state: ConfidenceCheckState;
  ratio?: number;
}

export const CONFIDENCE_FIELDS = ['start_date', 'start_time_of_day', 'title', 'city'] as const;

export function getConfidenceChecks(
  details: Record<string, unknown> | null | undefined
): ConfidenceCheck[] {
  return CONFIDENCE_FIELDS.map((field) => {
    const raw = details?.[field];

    if (typeof raw === 'number') {
      if (raw >= 1) return { field, state: 'found' as const, ratio: raw };
      if (raw <= 0) return { field, state: 'notFound' as const, ratio: raw };
      return { field, state: 'partial' as const, ratio: raw };
    }

    if (typeof raw === 'boolean') {
      return { field, state: raw ? ('found' as const) : ('notFound' as const) };
    }

    if (typeof raw === 'string') {
      const value = raw.toLowerCase();
      if (value === 'found' || value === 'true' || value === 'yes') {
        return { field, state: 'found' as const };
      }
      if (value === 'partial' || value === 'partly') return { field, state: 'partial' as const };
      if (value === 'not_found' || value === 'false' || value === 'no') {
        return { field, state: 'notFound' as const };
      }
    }

    return { field, state: 'notChecked' as const };
  });
}

export function countChecksRan(checks: ConfidenceCheck[]): number {
  return checks.filter((check) => check.state !== 'notChecked').length;
}

export function isCappedByStartDate(details: Record<string, unknown> | null | undefined): boolean {
  return details?.capped_by === 'start_date';
}

export type DraftSortKey = 'lastEdited' | 'date' | 'confidence';
export type DraftSortDirection = 'asc' | 'desc';

export const DEFAULT_SORT_DIRECTION: Record<DraftSortKey, DraftSortDirection> = {
  lastEdited: 'desc',
  date: 'asc',
  confidence: 'asc',
};

export function sortDrafts<T extends Event>(
  events: T[],
  key: DraftSortKey,
  direction: DraftSortDirection = 'desc'
): T[] {
  const sign = direction === 'asc' ? 1 : -1;

  return [...events].sort((a, b) => {
    if (key === 'lastEdited') {
      return sign * (editedMs(a) - editedMs(b));
    }

    if (key === 'date') {
      const aMs = parseStartMs(a.start_time);
      const bMs = parseStartMs(b.start_time);
      const aDated = Number.isFinite(aMs);
      const bDated = Number.isFinite(bMs);
      if (!aDated && !bDated) return editedMs(b) - editedMs(a);
      if (!aDated) return 1;
      if (!bDated) return -1;
      if (aMs === bMs) return editedMs(b) - editedMs(a);
      return sign * (aMs - bMs);
    }

    const aScored = hasConfidenceScore(a);
    const bScored = hasConfidenceScore(b);
    if (!aScored && !bScored) return editedMs(b) - editedMs(a);
    if (!aScored) return 1;
    if (!bScored) return -1;
    const aScore = a.confidence_score as number;
    const bScore = b.confidence_score as number;
    if (aScore === bScore) return editedMs(b) - editedMs(a);
    return sign * (aScore - bScore);
  });
}

export interface RescheduleOption {
  isoDate: string;
  label: string;
}

export function getRescheduleOptions(
  startTime: string | undefined | null,
  locale: string,
  now: Date = new Date()
): RescheduleOption[] {
  const startMs = parseStartMs(startTime);
  if (!Number.isFinite(startMs)) return [];

  const DAY_MS = 24 * 60 * 60 * 1000;
  let candidate = startMs;
  const nowMs = now.getTime();
  if (candidate <= nowMs) {
    const weeksBehind = Math.ceil((nowMs - candidate) / (7 * DAY_MS));
    candidate += weeksBehind * 7 * DAY_MS;
    if (candidate <= nowMs) candidate += 7 * DAY_MS;
  }

  return [candidate, candidate + 7 * DAY_MS].map((ms) => ({
    isoDate: new Date(ms).toISOString(),
    label: formatShortDayDate(ms, locale),
  }));
}

export function formatShortDayDate(ms: number, locale: string): string {
  const resolvedLocale = LOCALE_MAP[locale] ?? 'en-GB';
  return getDateFormatter(resolvedLocale, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    timeZone: EVENT_TIMEZONE,
  }).format(new Date(ms));
}

export function isNewDraft(event: EditedTimestamps, now: Date = new Date()): boolean {
  if (!event.$createdAt) return false;
  const createdMs = parseAsUTC(event.$createdAt).getTime();
  if (!Number.isFinite(createdMs)) return false;
  const elapsed = now.getTime() - createdMs;
  return elapsed >= 0 && elapsed <= 48 * 60 * 60 * 1000;
}
