import { HOME_AREA_CENTROIDS } from '@/constants/HomeAreaCentroids';
import { Event } from '@/types/event.types';
import { parseAsUTC } from '@/utils/eventFormatters';
import { hasMapCoordinates } from '@/utils/mapTabUtils';
import { countryOfLocationToken, LocationFilterOption } from '@/utils/locationFilterOptions';
import { canonicalCountry, normalizeEventPostcode } from '@/utils/eventLocation';

export interface HomeAreaMatch {
  token: string;
  country: string | null;
  municipalityCodes: Set<string>;
  provinceCodes: Set<string>;
  regionCodes: Set<string>;
  provinceToken: string | null;
  regionToken: string | null;
}

type ExpandTokens = (values: string[]) => { codes: string[]; truncated: boolean };

function findContainingTier(
  options: LocationFilterOption[],
  tierPrefix: string,
  code: string,
  expandTokens: ExpandTokens
): { token: string; codes: Set<string> } | null {
  for (const option of options) {
    if (!option.value.startsWith(tierPrefix)) continue;
    const codes = expandTokens([option.value]).codes;
    if (codes.includes(code)) return { token: option.value, codes: new Set(codes) };
  }
  return null;
}

export function buildHomeAreaMatch(
  token: string | null,
  options: LocationFilterOption[],
  expandTokens: ExpandTokens
): HomeAreaMatch | null {
  if (!token) return null;

  const homeCodes = new Set(expandTokens([token]).codes);
  if (homeCodes.size === 0) return null;

  const parts = token.split(':');
  const tierPrefix = parts.length >= 3 ? parts[0] : '';
  const countrySegment = parts.length >= 3 ? parts[1] : '';
  const country = countryOfLocationToken(token);

  let municipalityCodes = new Set<string>();
  let provinceCodes = new Set<string>();
  let regionCodes = new Set<string>();
  let provinceToken: string | null = null;
  let regionToken: string | null = null;

  if (tierPrefix === 'p') {
    provinceCodes = homeCodes;
    provinceToken = token;
  } else if (tierPrefix === 'r') {
    regionCodes = homeCodes;
    regionToken = token;
  } else {
    municipalityCodes = homeCodes;
  }

  if (country && (tierPrefix === 'm' || tierPrefix === 'p' || tierPrefix === '')) {
    const rep = homeCodes.values().next().value as string;
    if (tierPrefix !== 'p') {
      const province = findContainingTier(options, `p:${countrySegment}:`, rep, expandTokens);
      if (province) {
        provinceCodes = province.codes;
        provinceToken = province.token;
      }
    }
    const parentToken = options.find((option) => option.value === token)?.parentToken;
    const region = parentToken
      ? { token: parentToken, codes: new Set(expandTokens([parentToken]).codes) }
      : findContainingTier(options, `r:${countrySegment}:`, rep, expandTokens);
    if (region) {
      regionCodes = region.codes;
      regionToken = region.token;
    }
  }

  return {
    token,
    country,
    municipalityCodes,
    provinceCodes,
    regionCodes,
    provinceToken,
    regionToken,
  };
}

export function rankEventByHomeArea(event: Event, match: HomeAreaMatch): 0 | 1 | 2 | 3 {
  if (match.country && canonicalCountry(event.country) !== match.country) return 3;
  if (event.postal_code === null || event.postal_code === undefined) return 3;
  const code = normalizeEventPostcode(event.postal_code, event.country);
  if (!code) return 3;
  if (match.municipalityCodes.has(code)) return 0;
  if (match.provinceCodes.has(code)) return 1;
  if (match.regionCodes.has(code)) return 2;
  return 3;
}

export function sortEventsByHomeArea(events: Event[], match: HomeAreaMatch): Event[] {
  return [...events].sort((a, b) => {
    const rankDiff = rankEventByHomeArea(a, match) - rankEventByHomeArea(b, match);
    if (rankDiff !== 0) return rankDiff;
    const timeDiff = parseAsUTC(a.start_time).getTime() - parseAsUTC(b.start_time).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.$id.localeCompare(b.$id);
  });
}

function meanCenter(
  events: Event[],
  match: HomeAreaMatch,
  codes: Set<string>
): [number, number] | null {
  let sumLng = 0;
  let sumLat = 0;
  let n = 0;
  for (const event of events) {
    if (match.country && canonicalCountry(event.country) !== match.country) continue;
    if (event.postal_code === null || event.postal_code === undefined) continue;
    const code = normalizeEventPostcode(event.postal_code, event.country);
    if (!code || !codes.has(code)) continue;
    if (!hasMapCoordinates(event)) continue;
    sumLng += event.geocod_lng!;
    sumLat += event.geocod_lat!;
    n += 1;
  }
  if (n === 0) return null;
  return [sumLng / n, sumLat / n];
}

export function resolveHomeAreaCenter(match: HomeAreaMatch): [number, number] | null {
  for (const tokenAtTier of [match.token, match.provinceToken, match.regionToken]) {
    if (!tokenAtTier) continue;
    const center = HOME_AREA_CENTROIDS[tokenAtTier];
    if (center) return center;
  }
  return null;
}

export function deriveHomeAreaCenter(
  events: Event[],
  match: HomeAreaMatch
): [number, number] | null {
  for (const codes of [match.municipalityCodes, match.provinceCodes, match.regionCodes]) {
    if (codes.size === 0) continue;
    const center = meanCenter(events, match, codes);
    if (center) return center;
  }
  return null;
}
