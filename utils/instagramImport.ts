import { eventCategories } from '@/constants/EventCategories';
import { MAX_EVENT_IMAGES } from '@/constants/EventConfig';
import { INSTAGRAM_IMPORT } from '@/constants/InstagramImportConfig';
import type { FormState } from '@/types/eventForm.types';
import type {
  InstagramImportDateField,
  InstagramImportOccurrence,
  InstagramImportPlaceField,
  InstagramImportResult,
  InstagramImportUnverifiedField,
} from '@/types/instagramImport.types';
import { DynamicRoutes } from '@/constants/Routes';
import { getDateFormatter } from '@/utils/eventFormatters';
import { canonicalCountry } from '@/utils/eventLocation';
import { t } from '@/utils/i18n';
import { brusselsDateOf, brusselsTimeOf, formatLongDate } from '@/utils/recurrence';

const LINK_BREAKS = /[\s<>"']+/;
const WEB_SCHEME = /https?:\/\//i;
const LEADING_PUNCTUATION = /^[([]+/;
const TRAILING_PUNCTUATION = /[.,;:!?)\]]+$/;
const INSTAGRAM_ADDRESS = /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com(?:[/?#]|$)/i;
const DATE_FIELDS: readonly InstagramImportDateField[] = ['date', 'time'];
const PLACE_FIELDS: readonly InstagramImportPlaceField[] = [
  'street_address',
  'postal_code',
  'city',
];
const REVIEW_ORDER: readonly InstagramImportUnverifiedField[] = [...DATE_FIELDS, ...PLACE_FIELDS];

const FIELD_NAME_KEYS: Record<InstagramImportUnverifiedField, string> = {
  date: 'instagramImport.fieldDate',
  time: 'instagramImport.fieldTime',
  street_address: 'instagramImport.fieldStreet',
  postal_code: 'instagramImport.fieldPostalCode',
  city: 'instagramImport.fieldCity',
};

function linkStarts(word: string): string[] {
  const schemeAt = word.search(WEB_SCHEME);
  return schemeAt > 0 ? [word, word.slice(schemeAt)] : [word];
}

export function extractPostLink(pasted: string): string {
  for (const word of pasted.split(LINK_BREAKS)) {
    for (const part of linkStarts(word)) {
      const start = part.replace(LEADING_PUNCTUATION, '');
      if (start.length > INSTAGRAM_IMPORT.maxLinkLength) continue;
      const candidate = start.replace(TRAILING_PUNCTUATION, '');
      if (INSTAGRAM_ADDRESS.test(candidate)) return candidate;
    }
  }
  return '';
}

export type ImportedFormValues = Pick<
  FormState,
  | 'title'
  | 'description'
  | 'categories'
  | 'images'
  | 'start_time'
  | 'end_time'
  | 'street_address'
  | 'city'
  | 'postal_code'
  | 'country'
  | 'website_url'
> & { all_day?: true };

export interface ImportReview {
  notAnEvent: boolean;
  pastDatesDropped: boolean;
  placeLeftOut: boolean;
  noImage: boolean;
  unverified: InstagramImportUnverifiedField[];
}

export interface ImportFormStart {
  values: ImportedFormValues;
  review: ImportReview;
}

export interface ImportFormOptions {
  franceEnabled: boolean;
}

function chosenOccurrence(
  result: InstagramImportResult,
  occurrenceIndex: number | null
): InstagramImportOccurrence | null {
  const { occurrences } = result;
  const chosen =
    occurrenceIndex !== null && Number.isInteger(occurrenceIndex)
      ? occurrences[occurrenceIndex]
      : undefined;
  return chosen ?? occurrences[0] ?? null;
}

export function importToFormStart(
  result: InstagramImportResult,
  occurrenceIndex: number | null,
  { franceEnabled }: ImportFormOptions
): ImportFormStart {
  const { prefill, hints } = result;
  const occurrence = chosenOccurrence(result, occurrenceIndex);

  const startTime = occurrence ? occurrence.start_time : (prefill.start_time ?? '');
  const endTime = (occurrence ? occurrence.end_time : prefill.end_time) ?? '';
  const allDay = startTime !== '' && (occurrence ? occurrence.all_day : prefill.all_day);
  const unverifiedDate = occurrence
    ? occurrence.unverified
    : DATE_FIELDS.filter((field) => hints.unverified.includes(field));

  const country = canonicalCountry(prefill.country);
  const countryOffered = country !== null && (country !== 'france' || franceEnabled);
  const hasPlace =
    prefill.street_address !== '' || prefill.city !== '' || prefill.postal_code !== '';
  const placeLeftOut =
    hasPlace && (hints.countryUnsupported || (country !== null && !countryOffered));
  const place = placeLeftOut
    ? { street_address: '', city: '', postal_code: null, country: '' }
    : {
        street_address: prefill.street_address,
        city: prefill.city,
        postal_code: prefill.postal_code === '' ? null : prefill.postal_code,
        country: countryOffered && country ? country : '',
      };
  const unverifiedPlace = PLACE_FIELDS.filter(
    (field) => hints.unverified.includes(field) && !!place[field]
  );

  const category = prefill.categories[0];
  const values: ImportedFormValues = {
    title: prefill.title.replace(/\s+/g, ' ').trim(),
    description: prefill.description,
    categories: eventCategories.some(({ value }) => value === category) ? category : '',
    images: hints.defaultImage ? [] : prefill.images.slice(0, MAX_EVENT_IMAGES),
    start_time: startTime,
    end_time: startTime === '' ? '' : endTime,
    ...(allDay ? { all_day: true as const } : {}),
    ...place,
    website_url: prefill.website_url,
  };

  return {
    values,
    review: {
      notAnEvent: hints.notAnEvent,
      pastDatesDropped: hints.pastDatesDropped,
      placeLeftOut,
      noImage: values.images.length === 0,
      unverified: [...(startTime === '' ? [] : unverifiedDate), ...unverifiedPlace],
    },
  };
}

const timeOfDay = (instant: string): string => (instant ? brusselsTimeOf(instant) : '');

type ReviewedValues = Pick<
  FormState,
  'start_time' | 'end_time' | 'street_address' | 'city' | 'postal_code' | 'country'
>;

function isStillImported(
  field: InstagramImportUnverifiedField,
  imported: ReviewedValues,
  form: ReviewedValues
): boolean {
  switch (field) {
    case 'date':
      return (
        !!form.start_time && brusselsDateOf(form.start_time) === brusselsDateOf(imported.start_time)
      );
    case 'time':
      return (
        !!form.start_time &&
        timeOfDay(form.start_time) === timeOfDay(imported.start_time) &&
        timeOfDay(form.end_time) === timeOfDay(imported.end_time)
      );
    default:
      return form[field] === imported[field];
  }
}

export interface ImportMarks {
  fields: InstagramImportUnverifiedField[];
  when: boolean;
  where: boolean;
  needsCountry: boolean;
}

export function importMarks(start: ImportFormStart, form: ReviewedValues): ImportMarks {
  const fields = REVIEW_ORDER.filter(
    (field) => start.review.unverified.includes(field) && isStillImported(field, start.values, form)
  );
  const placeKept =
    !!start.values.street_address || !!start.values.city || !!start.values.postal_code;
  return {
    fields,
    when: fields.some((field) => field === 'date' || field === 'time'),
    where: fields.some((field) => field !== 'date' && field !== 'time'),
    needsCountry:
      placeKept &&
      !start.values.country &&
      !form.country &&
      (!!form.street_address || !!form.city || !!form.postal_code),
  };
}

export function importReviewLines(
  review: ImportReview,
  fields: InstagramImportUnverifiedField[]
): string[] {
  const lines = [
    review.notAnEvent ? t('instagramImport.reviewNotAnEvent') : null,
    fields.length > 0
      ? t('instagramImport.reviewFromImage', {
          fields: fields.map((field) => t(FIELD_NAME_KEYS[field])).join(', '),
        })
      : null,
    review.pastDatesDropped ? t('instagramImport.reviewPastDropped') : null,
    review.placeLeftOut ? t('instagramImport.reviewCountryUnsupported') : null,
    review.noImage ? t('instagramImport.reviewNoImage') : null,
  ];
  return lines.filter((line): line is string => line !== null);
}

export interface OccurrenceSummary {
  label: string | null;
  day: string;
  time: string;
  fromImage: boolean;
  spoken: string;
}

export function occurrenceSummary(
  occurrence: InstagramImportOccurrence,
  locale: string
): OccurrenceSummary {
  const day = formatLongDate(occurrence.date, locale);
  const lastDay = occurrence.end_date ? formatLongDate(occurrence.end_date, locale) : null;

  let time: string;
  if (occurrence.all_day || !occurrence.start) {
    time = lastDay ? t('events.allDayUntil', { date: lastDay }) : t('events.allDay');
  } else if (!occurrence.end) {
    time = occurrence.start;
  } else {
    time = t('createEvent.whenRange', {
      start: occurrence.start,
      end: lastDay ? `${lastDay}, ${occurrence.end}` : occurrence.end,
    });
  }

  const fromImage = occurrence.unverified.length > 0;
  const spoken = [
    occurrence.label,
    day,
    time,
    fromImage ? t('instagramImport.pickFromImage') : null,
  ]
    .filter(Boolean)
    .join(', ');

  return { label: occurrence.label, day, time, fromImage, spoken };
}

export function existingEventHref(
  hints: Pick<InstagramImportResult['hints'], 'existingEventId' | 'existingEventStatus'>,
  isInEventsCache: boolean
) {
  const id = hints.existingEventId;
  if (!id) return null;
  const isDraft =
    hints.existingEventStatus === 'draft' ||
    (hints.existingEventStatus === null && !isInEventsCache);
  return isDraft ? DynamicRoutes.draftEdit(id) : DynamicRoutes.event(id);
}

const MINUTE_MS = 60_000;

export function formatRetryTime(retryAt: number): string {
  const nextMinute = Math.ceil(retryAt / MINUTE_MS) * MINUTE_MS;
  return getDateFormatter('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(
    new Date(nextMinute)
  );
}
