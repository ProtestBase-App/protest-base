export const CLEARABLE_LOCATION_FIELDS = [
  'street_address',
  'city',
  'region',
  'country',
  'postal_code',
] as const;

export type ClearableLocationField = (typeof CLEARABLE_LOCATION_FIELDS)[number];

export type LocationValues = Partial<Record<ClearableLocationField, string | null>>;

const hasText = (value: string | null | undefined): value is string =>
  typeof value === 'string' && value.trim() !== '';

export function toPostalCodeString(value: unknown): string | null {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return null;
}

export function buildLocationUpdate(
  current: LocationValues,
  loaded: LocationValues | null
): Partial<Record<ClearableLocationField, string>> {
  const update: Partial<Record<ClearableLocationField, string>> = {};
  for (const field of CLEARABLE_LOCATION_FIELDS) {
    const value = current[field];
    if (hasText(value)) {
      update[field] = value;
    } else if (hasText(loaded?.[field])) {
      update[field] = '';
    }
  }
  return update;
}

const COUNTRY_VARIANTS: Record<string, readonly string[]> = {
  belgium: ['belgium', 'belgique', 'belgie', 'belgië', 'be'],
  netherlands: ['netherlands', 'pays-bas', 'nederland', 'nl', 'the netherlands'],
  luxembourg: ['luxembourg', 'luxemburg', 'lëtzebuerg', 'letzebuerg', 'lu'],
  france: ['france', 'frankrijk', 'frankreich', 'fr'],
};

export function canonicalCountry(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = value.normalize('NFC').trim().toLowerCase();
  for (const [country, variants] of Object.entries(COUNTRY_VARIANTS)) {
    if (variants.includes(normalized)) return country;
  }
  return null;
}

const FR_POSTAL_CODE = /^(?:[Ff][Rr]?(?:\s*-)?\s*)?(\d{1,2}) ?(\d{3})$/;

export function normalizeEventPostcode(
  postalCode: string | number,
  country: string | null | undefined
): string | null {
  if (canonicalCountry(country) === 'france') {
    const match = String(postalCode).trim().match(FR_POSTAL_CODE);
    return match ? `${match[1]}${match[2]}`.padStart(5, '0') : null;
  }
  const match = String(postalCode).match(/\d{4}/);
  return match ? match[0] : null;
}

export type PostalCodeNameResolver = (
  postalCode: string,
  country: string,
  fallbackCity?: string | null
) => string;

interface CityLabelSource {
  postal_code?: string | null;
  country?: string | null;
  city?: string | null;
}

export function resolveEventCityLabel(
  event: CityLabelSource,
  resolveName: PostalCodeNameResolver
): string {
  if (event.postal_code && event.country) {
    const resolved = resolveName(String(event.postal_code), event.country, event.city);
    if (resolved) return resolved;
  }
  return event.city ?? '';
}
