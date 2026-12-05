import { Event, EventCountry } from '@/types/event.types';
import { getEventDateKeyInBelgium } from '@/utils/calendarUtils';
import { EVENT_TIMEZONE, parseAsUTC } from '@/utils/eventFormatters';
import { canonicalCountry, normalizeEventPostcode } from '@/utils/eventLocation';
import { isEventOngoing } from '@/utils/eventStatus';

export type MapTimeFilter = 'all' | 'today' | 'week';

export interface MapFilters {
  categories: string[];
  country: EventCountry | null;
  postalCodes: string[];
  organizations: string[];
  savedOnly: boolean;
  helpNeeded: boolean;
}

export const DEFAULT_MAP_FILTERS: MapFilters = {
  categories: [],
  country: null,
  postalCodes: [],
  organizations: [],
  savedOnly: false,
  helpNeeded: false,
};

export interface MapFilterContext {
  isSaved: (eventId: string) => boolean;
}

export function hasMapCoordinates<T extends Pick<Event, 'geocod_lat' | 'geocod_lng'>>(
  event: T
): event is T & { geocod_lat: number; geocod_lng: number } {
  return (
    typeof event.geocod_lat === 'number' &&
    Number.isFinite(event.geocod_lat) &&
    typeof event.geocod_lng === 'number' &&
    Number.isFinite(event.geocod_lng)
  );
}

function eventEndDateKey(event: Event): string {
  return event.end_time
    ? getEventDateKeyInBelgium(event.end_time)
    : getEventDateKeyInBelgium(event.start_time);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day + days);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

export function isNotEnded(event: Event, now: Date): boolean {
  if (!event.start_time) return false;
  return isEventOngoing(event, now);
}

export function matchesTimeWindow(
  event: Event,
  timeFilter: MapTimeFilter,
  todayKey: string,
  now: Date
): boolean {
  if (!isNotEnded(event, now)) return false;
  if (timeFilter === 'all') return true;

  const startKey = getEventDateKeyInBelgium(event.start_time);
  if (timeFilter === 'today') return startKey <= todayKey;
  return startKey <= addDaysToDateKey(todayKey, 7);
}

export function postalTokenForEvent(event: Event): string | null {
  if (event.postal_code === null || event.postal_code === undefined) return null;
  if (!event.country) return null;
  const country = canonicalCountry(event.country) ?? event.country.toLowerCase();
  const code =
    country === 'france'
      ? (normalizeEventPostcode(event.postal_code, country) ?? event.postal_code)
      : event.postal_code;
  return `${country}:${code}`;
}

export function countryOfPostalToken(token: string): string {
  return token.split(':')[0];
}

export function matchesMapFilters(
  event: Event,
  filters: MapFilters,
  context: MapFilterContext
): boolean {
  if (filters.categories.length > 0) {
    const eventCategories = event.categories ?? [];
    if (!eventCategories.some((category) => filters.categories.includes(category))) {
      return false;
    }
  }

  if (filters.country && canonicalCountry(event.country) !== filters.country) return false;

  if (filters.postalCodes.length > 0) {
    const token = postalTokenForEvent(event);
    if (!token || !filters.postalCodes.includes(token)) return false;
  }

  if (filters.organizations.length > 0) {
    const ownerShown = event.owner_organizer_role !== null;
    if (
      !ownerShown ||
      !event.organization_id ||
      !filters.organizations.includes(event.organization_id)
    ) {
      return false;
    }
  }

  if (filters.savedOnly && !context.isSaved(event.$id)) return false;

  if (filters.helpNeeded && event.help_needed !== true) return false;

  return true;
}

export function sortEventsChronologically(events: Event[]): Event[] {
  return [...events].sort((a, b) => {
    const diff = parseAsUTC(a.start_time).getTime() - parseAsUTC(b.start_time).getTime();
    if (diff !== 0) return diff;
    return a.$id.localeCompare(b.$id);
  });
}

export function countActiveMapFilters(filters: MapFilters): number {
  return (
    (filters.categories.length > 0 ? 1 : 0) +
    (filters.country ? 1 : 0) +
    filters.postalCodes.length +
    filters.organizations.length +
    (filters.savedOnly ? 1 : 0) +
    (filters.helpNeeded ? 1 : 0)
  );
}

export function hasActiveMapFilters(filters: MapFilters): boolean {
  return countActiveMapFilters(filters) > 0;
}

export interface MapPostalCodeOption {
  value: string;
  label: string;
  searchText: string;
  country: string;
}

export function buildPostalCodeOptions(
  events: Event[],
  resolveCommune: (postalCode: string, country: string, fallbackCity?: string | null) => string
): MapPostalCodeOption[] {
  const byToken = new Map<string, MapPostalCodeOption>();

  for (const event of events) {
    const token = postalTokenForEvent(event);
    if (!token || byToken.has(token)) continue;

    const country = countryOfPostalToken(token);
    const code = token.slice(country.length + 1);
    const commune = resolveCommune(code, country, event.city);
    const label = commune ? `${code} · ${commune}` : code;

    byToken.set(token, {
      value: token,
      label,
      searchText: label.toLowerCase(),
      country,
    });
  }

  return [...byToken.values()].sort((a, b) => a.label.localeCompare(b.label));
}

const LOCALE_MAP: Record<string, string> = {
  en: 'en-GB',
  fr: 'fr-FR',
  nl: 'nl-NL',
};

function belgianDateParts(isoString: string, locale: string) {
  const resolvedLocale = LOCALE_MAP[locale] || 'en-GB';
  const date = parseAsUTC(isoString);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(resolvedLocale, { timeZone: EVENT_TIMEZONE, ...options }).format(date);
  return {
    weekday: part({ weekday: 'short' }),
    day: part({ day: 'numeric' }),
    monthLong: part({ month: 'long' }),
    monthShort: part({ month: 'short' }),
  };
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatMapCardDateLabel(
  event: Event,
  locale: string,
  todayKey: string,
  todayLabel: string
): string {
  const startKey = getEventDateKeyInBelgium(event.start_time);
  const endKey = eventEndDateKey(event);

  if (endKey > startKey && event.end_time) {
    const start = belgianDateParts(event.start_time, locale);
    const end = belgianDateParts(event.end_time, locale);
    if (start.monthLong === end.monthLong) {
      return `${start.day}–${end.day} ${start.monthLong}`;
    }
    return `${start.day} ${start.monthShort} – ${end.day} ${end.monthShort}`;
  }

  if (startKey === todayKey) return todayLabel;

  const { weekday, day, monthLong } = belgianDateParts(event.start_time, locale);
  return `${capitalize(weekday)} ${day} ${monthLong}`;
}
