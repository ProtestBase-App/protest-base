import { Event, CoOrganizerAvatar, EventStatus, OwnerOrganizerRole } from '@/types/event.types';
import { t } from '@/utils/i18n';

export const EVENT_TIMEZONE = 'Europe/Brussels';

export function getOwnerOrganizerRole(
  event: Pick<Event, 'owner_organizer_role'>
): OwnerOrganizerRole | null {
  return event.owner_organizer_role === undefined ? 'primary' : event.owner_organizer_role;
}

export function parseAsUTC(isoString: string): Date {
  if (isoString.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(isoString)) {
    return new Date(isoString);
  }
  return new Date(isoString + 'Z');
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

export function getDateFormatter(
  locale: string,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    formatterCache.set(key, formatter);
  }
  return formatter;
}

function formatInBelgiumTimezone(
  date: Date,
  locale: string,
  options: Intl.DateTimeFormatOptions
): string {
  return getDateFormatter(locale, { ...options, timeZone: EVENT_TIMEZONE }).format(date);
}

export function getDatePartsInBelgium(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const formatter = getDateFormatter('en-US', {
    timeZone: EVENT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const getValue = (type: string) => {
    const part = parts.find((p) => p.type === type);
    return part ? Number.parseInt(part.value, 10) : 0;
  };

  return {
    year: getValue('year'),
    month: getValue('month'),
    day: getValue('day'),
    hour: getValue('hour'),
    minute: getValue('minute'),
  };
}

type TimedEvent = Pick<Event, 'start_time' | 'all_day'>;

export function isBelgiumMidnight(isoString: string): boolean {
  const parts = getDatePartsInBelgium(parseAsUTC(isoString));
  return parts.hour === 0 && parts.minute === 0;
}

export function getAllDayLabel(locale: string = 'en'): string {
  return t('events.allDay', { locale });
}

export function allDaySubmitField(
  wasAllDay: boolean,
  startTime: string | undefined
): { all_day?: boolean } {
  if (!wasAllDay) return {};
  return { all_day: !!startTime && isBelgiumMidnight(startTime) };
}

export interface FormattedEvent {
  $id: string;
  id: string;
  title: string;
  description: string;
  image: string;
  images: string[];
  street_address: string | null;
  city: string | null;
  region: string | null;
  country: string;
  start_date: string;
  start_time: string;
  end_date: string;
  end_time: string;
  startDateNoFormat: string;
  startDateFull: string;
  endDateNoFormat: string | null;
  endDateFull: string | null;

  all_day: boolean;

  series_id: string | null;

  isMultiDay: boolean;

  organization_id: string;
  organization_name?: string | null;
  owner_organizer_role: OwnerOrganizerRole | null;
  organizer_id: string;
  organizer_name: string;
  website_url: string | null;
  categories: string[];
  disclaimer: string | null;
  postal_code: string | null;
  geocod_status: string | null;
  geocod_lat: number | null;
  geocod_lng: number | null;
  co_organizers: string[];
  help_needed: boolean;
  help_description: string;
  organizer_avatar?: string | null;
  co_organizer_avatars?: CoOrganizerAvatar[];

  view_count: number;
  participant_count: number;
  save_count: number;
  like_count: number;

  status: EventStatus;
  cancelled_at: string | null;
  cancellation_reason: string | null;
}

function isDayFirstLocale(locale: string): boolean {
  return locale === 'fr' || locale === 'nl';
}

export function formatEventForDisplay(event: Event, locale: string = 'en'): FormattedEvent {
  const capitalize = (str: string) => str.charAt(0).toUpperCase() + str.slice(1);

  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };
  const resolvedLocale = localeMap[locale] || 'en-US';

  const startDateObj = parseAsUTC(event.start_time);
  const startParts = getDatePartsInBelgium(startDateObj);
  const startDayOfWeek = capitalize(
    formatInBelgiumTimezone(startDateObj, resolvedLocale, { weekday: 'long' })
  );
  const startDayOfMonth = startParts.day.toString().padStart(2, '0');
  const startMonth = formatInBelgiumTimezone(startDateObj, resolvedLocale, { month: 'long' });
  const dayFirst = isDayFirstLocale(locale);

  const timeOptions: Intl.DateTimeFormatOptions =
    locale === 'en'
      ? { hour: 'numeric', minute: '2-digit', hour12: true }
      : { hour: '2-digit', minute: '2-digit', hour12: false };

  const isAllDay = event.all_day === true;

  const formattedStartTime = isAllDay
    ? getAllDayLabel(locale)
    : formatInBelgiumTimezone(startDateObj, resolvedLocale, timeOptions);
  const formattedStartDate = dayFirst
    ? `${startDayOfWeek} ${startParts.day} ${startMonth}`
    : `${startDayOfWeek}, ${capitalize(startMonth)} ${startDayOfMonth}`;
  const startDateNoFormat = event.start_time.split('T')[0];

  let formattedEndDate = '';
  let formattedEndTime = '';
  let endDateNoFormat = null;
  let isMultiDay = false;

  if (event.end_time) {
    const endDateObj = parseAsUTC(event.end_time);
    const endParts = getDatePartsInBelgium(endDateObj);
    const endDayOfMonth = endParts.day.toString().padStart(2, '0');
    const endMonth = formatInBelgiumTimezone(endDateObj, resolvedLocale, { month: 'long' });

    formattedEndDate = dayFirst
      ? `${endParts.day} ${endMonth}`
      : `${capitalize(endMonth)} ${endDayOfMonth}`;
    formattedEndTime = isAllDay
      ? ''
      : formatInBelgiumTimezone(endDateObj, resolvedLocale, timeOptions);
    endDateNoFormat = event.end_time.split('T')[0];

    isMultiDay =
      startParts.year !== endParts.year ||
      startParts.month !== endParts.month ||
      startParts.day !== endParts.day;
  }

  return {
    $id: event.$id,
    id: event.$id,
    title: event.title,
    description: event.description,
    image: event.image || '',
    images: event.images?.length ? event.images : event.image ? [event.image] : [],
    street_address: event.street_address || null,
    city: event.city || null,
    region: event.region || null,
    country: event.country || '',
    start_date: formattedStartDate,
    start_time: formattedStartTime,
    end_date: formattedEndDate,
    end_time: formattedEndTime,
    startDateNoFormat,
    startDateFull: event.start_time,
    endDateNoFormat,
    endDateFull: event.end_time ?? null,
    all_day: isAllDay,
    series_id: event.series_id ?? null,
    isMultiDay,
    organization_id: event.organization_id ?? '',
    organization_name: event.organization_name ?? null,
    owner_organizer_role: getOwnerOrganizerRole(event),
    organizer_id: event.organizer_id ?? '',
    organizer_name: event.organizer_name,
    website_url: event.website_url || null,
    categories: event.categories || [],
    disclaimer: event.disclaimer || null,
    postal_code: event.postal_code || null,
    geocod_status: event.geocod_status || null,
    geocod_lat: event.geocod_lat || null,
    geocod_lng: event.geocod_lng || null,
    co_organizers: event.co_organizers || [],
    help_needed: event.help_needed || false,
    help_description: event.help_description || '',
    organizer_avatar: event.organizer_avatar,
    co_organizer_avatars: event.co_organizer_avatars,

    view_count: event.view_count ?? 0,
    participant_count: event.participant_count ?? 0,
    save_count: event.save_count ?? 0,
    like_count: event.like_count ?? 0,

    status: event.status ?? 'active',
    cancelled_at: event.cancelled_at ?? null,
    cancellation_reason: event.cancellation_reason ?? null,
  };
}

export interface FormattedEventListItem {
  $id: string;
  id: string;
  title: string;
  description: string;
  city: string;
  image: string;
  start_time: string;
  startDateNoFormat: string;
  startDateFull: string;
  endDateFull: string | null;
  all_day: boolean;
  series_id?: string | null;
  categories: string[];
  country?: string;
  organization_id?: string;
  organizer_name?: string;
  co_organizers?: string[];
  postal_code?: string | null;
  view_count: number;
  help_needed: boolean;
}

export function formatEventForList(event: Event, locale: string = 'en'): FormattedEventListItem {
  const capitalize = (str: string) => str.charAt(0).toUpperCase() + str.slice(1);

  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };
  const resolvedLocale = localeMap[locale] || 'en-US';

  const dateObj = parseAsUTC(event.start_time);
  const parts = getDatePartsInBelgium(dateObj);
  const dayOfWeek = capitalize(
    formatInBelgiumTimezone(dateObj, resolvedLocale, { weekday: 'long' })
  );
  const dayOfMonth = parts.day.toString().padStart(2, '0');
  const month = parts.month.toString().padStart(2, '0');
  const hours = parts.hour.toString().padStart(2, '0');
  const minutes = parts.minute.toString().padStart(2, '0');

  const isAllDay = event.all_day === true;
  const timeSegment = isAllDay ? getAllDayLabel(locale) : `${hours}:${minutes}`;

  const formattedStartTime = `${dayOfWeek} ${dayOfMonth}/${month}, ${timeSegment}`;
  const startDateNoFormat = event.start_time.split('T')[0];

  return {
    $id: event.$id,
    id: event.$id,
    title: event.title,
    description: event.description,
    city: event.city || '',
    image: event.image || '',
    start_time: formattedStartTime,
    startDateNoFormat,
    startDateFull: event.start_time,
    endDateFull: event.end_time ?? null,
    all_day: isAllDay,
    series_id: event.series_id ?? null,
    categories: event.categories || [],
    country: event.country,
    organization_id: event.organization_id,
    organizer_name: event.organizer_name,
    co_organizers: event.co_organizers,
    postal_code: event.postal_code,
    view_count: (event as any).view_count || 0,
    help_needed: event.help_needed || false,
  };
}

export function formatTodayDate(locale: string = 'en'): string {
  const date = new Date();

  const capitalize = (str: string) => str.charAt(0).toUpperCase() + str.slice(1);

  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };

  const resolvedLocale = localeMap[locale] || 'en-US';

  const month = capitalize(date.toLocaleDateString(resolvedLocale, { month: 'long' }));
  const dayOfMonth = date.getDate();
  const year = date.getFullYear();

  if (locale === 'en') {
    return `${month} ${dayOfMonth}, ${year}`;
  }
  return `${dayOfMonth} ${month} ${year}`;
}

export function formatEventTime(isoDateString: string, locale: string = 'en'): string {
  const date = parseAsUTC(isoDateString);

  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };

  const resolvedLocale = localeMap[locale] || 'en-US';

  const timeOptions: Intl.DateTimeFormatOptions =
    locale === 'en'
      ? { hour: 'numeric', minute: '2-digit', hour12: true }
      : { hour: '2-digit', minute: '2-digit', hour12: false };

  return formatInBelgiumTimezone(date, resolvedLocale, timeOptions);
}

export function formatEventTime24h(isoDateString: string): string {
  const date = parseAsUTC(isoDateString);
  return formatInBelgiumTimezone(date, 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatCardDate(date: Date, locale: string): string {
  const capitalize = (str: string) => str.charAt(0).toUpperCase() + str.slice(1);

  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };
  const resolvedLocale = localeMap[locale] || 'en-US';

  const dayOfWeek = capitalize(formatInBelgiumTimezone(date, resolvedLocale, { weekday: 'long' }));
  const month = formatInBelgiumTimezone(date, resolvedLocale, { month: 'long' });
  const dayOfMonth = getDatePartsInBelgium(date).day;

  return isDayFirstLocale(locale)
    ? `${dayOfWeek} ${dayOfMonth} ${month}`
    : `${dayOfWeek} ${capitalize(month)} ${dayOfMonth}`;
}

export function formatEventDateTime(isoDateString: string, locale: string = 'en'): string {
  const date = parseAsUTC(isoDateString);

  const localeMap: Record<string, string> = {
    en: 'en-US',
    fr: 'fr-FR',
    nl: 'nl-NL',
  };

  const resolvedLocale = localeMap[locale] || 'en-US';

  const timeOptions: Intl.DateTimeFormatOptions =
    locale === 'en'
      ? { hour: 'numeric', minute: '2-digit', hour12: true }
      : { hour: '2-digit', minute: '2-digit', hour12: false };

  const time = formatInBelgiumTimezone(date, resolvedLocale, timeOptions);

  const connector = locale === 'en' ? 'at' : locale === 'fr' ? 'à' : 'om';

  return `${formatCardDate(date, locale)} ${connector} ${time}`;
}

export function formatEventStartLabel(event: TimedEvent, locale: string = 'en'): string {
  if (event.all_day === true) return getAllDayLabel(locale);
  return formatEventTime(event.start_time, locale);
}

export function formatEventStartLabel24h(event: TimedEvent, locale: string = 'en'): string {
  if (event.all_day === true) return getAllDayLabel(locale);
  return formatEventTime24h(event.start_time);
}

export function formatEventDateTimeLabel(event: TimedEvent, locale: string = 'en'): string {
  if (event.all_day !== true) return formatEventDateTime(event.start_time, locale);
  return `${formatCardDate(parseAsUTC(event.start_time), locale)} · ${getAllDayLabel(locale)}`;
}
