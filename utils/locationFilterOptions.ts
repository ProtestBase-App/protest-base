import { logger } from '@/utils/logger';
import { canonicalCountry, normalizeEventPostcode } from '@/utils/eventLocation';
import { compareStrings } from '@/utils/compareStrings';
import type { LuxembourgCanton, LuxembourgCommune } from '@/constants/PostalCodes_LU';
import type { FranceAreas } from '@/constants/PostalCodes_FR';

export type Lang = 'en' | 'fr' | 'nl';
export type LocationTier = 'country' | 'region' | 'province' | 'municipality';

export interface LocationFilterOption {
  value: string;
  label: string;
  tier: LocationTier;
  count: number;
  provinceLabel: string;
  searchText: string;
  parentToken?: string;
}

export interface LocationFilterData {
  options: LocationFilterOption[];
  tokenToCodes: Map<string, string[]>;
  tokenToLabel: Map<string, string>;
}

export const BACKEND_SAFE_LIMIT = 3800;

export const AREA_TOKEN_PATTERN =
  /^(c:(be|nl|lu|fr)|r:(be|fr):[a-z0-9-]+|p:(be|nl|lu|fr):[a-z0-9-]+|m:(be|nl):\d{1,4}|m:lu:[a-z0-9-]+)$/;
export const MAX_AREA_TOKENS = 50;
export const MAX_AREA_TOKEN_LENGTH = 64;

const TOKEN_COUNTRY: Record<string, string> = {
  be: 'belgium',
  nl: 'netherlands',
  lu: 'luxembourg',
  fr: 'france',
};

const BE_REGION_SLUG: Record<string, string> = {
  'Région wallonne': 'wallonia',
  'Waals Gewest': 'wallonia',
  'Région flamande': 'flanders',
  'Vlaams Gewest': 'flanders',
  'Région de Bruxelles-Capitale': 'brussels',
  'Brussels Hoofdstedelijk Gewest': 'brussels',
};

const BE_REGION_LABEL: Record<string, Record<Lang, string>> = {
  wallonia: { en: 'Wallonia', fr: 'Région wallonne', nl: 'Waals Gewest' },
  flanders: { en: 'Flanders', fr: 'Région flamande', nl: 'Vlaams Gewest' },
  brussels: { en: 'Brussels-Capital', fr: 'Bruxelles-Capitale', nl: 'Brussel-Hoofdstad' },
};

const BE_PROVINCE_SLUG: Record<string, string> = {
  Antwerp: 'antwerp',
  Antwerpen: 'antwerp',
  Anvers: 'antwerp',
  'Flandre orientale (la)': 'east-flanders',
  'Oost-Vlaanderen': 'east-flanders',
  'Brabant flamand (le)': 'flemish-brabant',
  'Vlaams-Brabant': 'flemish-brabant',
  'Hainaut (le)': 'hainaut',
  Henegouwen: 'hainaut',
  Liège: 'liege',
  Lüttich: 'liege',
  Luik: 'liege',
  'Limbourg (le)': 'limburg',
  Limburg: 'limburg',
  Luxembourg: 'luxembourg',
  Luxemburg: 'luxembourg',
  Namur: 'namur',
  Namen: 'namur',
  'Brabant wallon (le)': 'walloon-brabant',
  'Waals-Brabant': 'walloon-brabant',
  'Flandre occidentale (la)': 'west-flanders',
  'West-Vlaanderen': 'west-flanders',
};

const BE_PROVINCE_LABEL: Record<string, Record<Lang, string>> = {
  antwerp: { en: 'Antwerp', fr: 'Anvers', nl: 'Antwerpen' },
  'east-flanders': { en: 'East Flanders', fr: 'Flandre orientale', nl: 'Oost-Vlaanderen' },
  'flemish-brabant': { en: 'Flemish Brabant', fr: 'Brabant flamand', nl: 'Vlaams-Brabant' },
  hainaut: { en: 'Hainaut', fr: 'Hainaut', nl: 'Henegouwen' },
  liege: { en: 'Liège', fr: 'Liège', nl: 'Luik' },
  limburg: { en: 'Limburg', fr: 'Limbourg', nl: 'Limburg' },
  luxembourg: { en: 'Luxembourg', fr: 'Luxembourg', nl: 'Luxemburg' },
  namur: { en: 'Namur', fr: 'Namur', nl: 'Namen' },
  'walloon-brabant': { en: 'Walloon Brabant', fr: 'Brabant wallon', nl: 'Waals-Brabant' },
  'west-flanders': { en: 'West Flanders', fr: 'Flandre occidentale', nl: 'West-Vlaanderen' },
};

const NL_PROVINCE_SLUG: Record<string, string> = {
  'Zuid-Holland': 'zuid-holland',
  'Noord-Holland': 'noord-holland',
  'Noord-Brabant': 'noord-brabant',
  Gelderland: 'gelderland',
  Utrecht: 'utrecht',
  Overijssel: 'overijssel',
  Limburg: 'limburg',
  Groningen: 'groningen',
  Fryslân: 'fryslan',
  Drenthe: 'drenthe',
  Flevoland: 'flevoland',
  Zeeland: 'zeeland',
};

const BE_LUXEMBOURG_PROVINCE_QUALIFIED: Record<Lang, string> = {
  en: 'Luxembourg (Belgium)',
  fr: 'Luxembourg (Belgique)',
  nl: 'Luxemburg (België)',
};
const LU_COUNTRY_LABEL: Record<Lang, string> = {
  en: 'Luxembourg (country)',
  fr: 'Luxembourg (pays)',
  nl: 'Luxemburg (land)',
};
const LU_CANTON_PREFIX: Record<Lang, string> = { en: 'Canton', fr: 'Canton', nl: 'Kanton' };
const LU_CANTON_NAME_NL: Record<string, string> = { luxembourg: 'Luxemburg' };
const FR_COUNTRY_LABEL: Record<Lang, string> = { en: 'France', fr: 'France', nl: 'Frankrijk' };

const TIER_RANK: Record<LocationTier, number> = {
  country: 0,
  region: 1,
  province: 2,
  municipality: 3,
};

function findKey(row: Record<string, unknown>, prefix: string): string | undefined {
  return Object.keys(row).find((k) => k.startsWith(prefix));
}

export function foldForSearch(text: string): { folded: string; spaced: string } {
  const lower = text.toLowerCase();
  const folded = /[^ -~]/.test(lower)
    ? lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    : lower;
  return {
    folded,
    spaced: folded
      .replace(/[-'’]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  };
}

interface BuildParams {
  belgiumRows?: Record<string, unknown>[];
  netherlandsRows?: Record<string, unknown>[];
  luxembourg?: { cantons: LuxembourgCanton[]; communes: LuxembourgCommune[] };
  france?: FranceAreas;
  lang: Lang;
}

export function buildLocationFilterOptions({
  belgiumRows,
  netherlandsRows,
  luxembourg,
  france,
  lang,
}: BuildParams): LocationFilterData {
  const tokenToCodes = new Map<string, string[]>();
  const tokenToLabel = new Map<string, string>();
  const options: LocationFilterOption[] = [];

  const register = (
    value: string,
    label: string,
    tier: LocationTier,
    codes: Set<number>,
    provinceLabel = ''
  ) => {
    const codeList = [...codes].sort((a, b) => a - b).map(String);
    tokenToCodes.set(value, codeList);
    tokenToLabel.set(value, label);
    const searchText =
      tier === 'municipality'
        ? `${label} ${provinceLabel} ${codeList.join(' ')}`.toLowerCase()
        : label.toLowerCase();
    options.push({ value, label, tier, count: codeList.length, provinceLabel, searchText });
  };

  if (belgiumRows && belgiumRows.length > 0) {
    const muniKey = findKey(belgiumRows[0], 'municipality_name');
    const provKey = findKey(belgiumRows[0], 'province_name');
    const regionKey = findKey(belgiumRows[0], 'region_name');

    const muniCodes = new Map<string, Set<number>>();
    const muniProvinceSlug = new Map<string, string>();
    const provCodes = new Map<string, Set<number>>();
    const regionCodes = new Map<string, Set<number>>();
    const unmappedProvince = new Set<string>();
    const unmappedRegion = new Set<string>();

    for (const row of belgiumRows) {
      const code = row.post_code as number;
      const muni = muniKey ? (row[muniKey] as string | null) : null;
      const provRaw = provKey ? (row[provKey] as string | null) : null;
      const regionRaw = regionKey ? (row[regionKey] as string | null) : null;

      if (muni) {
        if (!muniCodes.has(muni)) muniCodes.set(muni, new Set());
        muniCodes.get(muni)!.add(code);
      }
      if (provRaw) {
        const slug = BE_PROVINCE_SLUG[provRaw];
        if (slug) {
          if (!provCodes.has(slug)) provCodes.set(slug, new Set());
          provCodes.get(slug)!.add(code);
          if (muni && !muniProvinceSlug.has(muni)) muniProvinceSlug.set(muni, slug);
        } else {
          unmappedProvince.add(provRaw);
        }
      }
      if (regionRaw) {
        const slug = BE_REGION_SLUG[regionRaw];
        if (slug) {
          if (!regionCodes.has(slug)) regionCodes.set(slug, new Set());
          regionCodes.get(slug)!.add(code);
        } else {
          unmappedRegion.add(regionRaw);
        }
      }
    }

    if (unmappedProvince.size > 0 || unmappedRegion.size > 0) {
      logger.warn('[locationFilter] Unmapped BE administrative names', {
        provinces: [...unmappedProvince],
        regions: [...unmappedRegion],
      });
    }

    for (const [slug, codes] of regionCodes) {
      register(`r:be:${slug}`, BE_REGION_LABEL[slug]?.[lang] ?? slug, 'region', codes);
    }
    const beProvinceLabel = (slug: string) =>
      slug === 'luxembourg' && luxembourg
        ? BE_LUXEMBOURG_PROVINCE_QUALIFIED[lang]
        : (BE_PROVINCE_LABEL[slug]?.[lang] ?? slug);

    for (const [slug, codes] of provCodes) {
      register(`p:be:${slug}`, beProvinceLabel(slug), 'province', codes);
    }
    for (const [muni, codes] of muniCodes) {
      const minCode = Math.min(...codes);
      const provSlug = muniProvinceSlug.get(muni);
      const provLabel = provSlug ? beProvinceLabel(provSlug) : '';
      register(`m:be:${minCode}`, muni, 'municipality', codes, provLabel);
    }
  }

  if (netherlandsRows && netherlandsRows.length > 0) {
    const provCodes = new Map<string, Set<number>>();
    const provLabelBySlug = new Map<string, string>();
    const subMuniCodes = new Map<string, Set<number>>();
    const subMuniProvLabel = new Map<string, string>();
    const unmappedProvince = new Set<string>();

    for (const row of netherlandsRows) {
      const code = row.post_code as number;
      const sub = row.sub_municipality_name as string | null;
      const provRaw = row.prov_name as string | null;
      let provLabel = '';

      if (provRaw) {
        const slug = NL_PROVINCE_SLUG[provRaw];
        if (slug) {
          provLabel = provRaw;
          if (!provCodes.has(slug)) provCodes.set(slug, new Set());
          provCodes.get(slug)!.add(code);
          provLabelBySlug.set(slug, provLabel);
        } else {
          unmappedProvince.add(provRaw);
        }
      }
      if (sub) {
        if (!subMuniCodes.has(sub)) subMuniCodes.set(sub, new Set());
        subMuniCodes.get(sub)!.add(code);
        if (provLabel && !subMuniProvLabel.has(sub)) subMuniProvLabel.set(sub, provLabel);
      }
    }

    if (unmappedProvince.size > 0) {
      logger.warn('[locationFilter] Unmapped NL province names', {
        provinces: [...unmappedProvince],
      });
    }

    for (const [slug, codes] of provCodes) {
      register(`p:nl:${slug}`, provLabelBySlug.get(slug) ?? slug, 'province', codes);
    }
    for (const [sub, codes] of subMuniCodes) {
      const minCode = Math.min(...codes);
      register(`m:nl:${minCode}`, sub, 'municipality', codes, subMuniProvLabel.get(sub) ?? '');
    }
  }

  if (luxembourg && luxembourg.communes.length > 0) {
    const cantonLabel = (slug: string) => {
      const name = luxembourg.cantons.find((canton) => canton.slug === slug)?.name ?? slug;
      return `${LU_CANTON_PREFIX[lang]} ${lang === 'nl' ? (LU_CANTON_NAME_NL[slug] ?? name) : name}`;
    };
    const countryCodes = new Set<number>();
    const cantonCodes = new Map<string, Set<number>>();
    for (const commune of luxembourg.communes) {
      if (!cantonCodes.has(commune.canton)) cantonCodes.set(commune.canton, new Set());
      for (const code of commune.codes) {
        countryCodes.add(code);
        cantonCodes.get(commune.canton)!.add(code);
      }
    }

    register('c:lu', LU_COUNTRY_LABEL[lang], 'country', countryCodes);
    for (const canton of luxembourg.cantons) {
      const codes = cantonCodes.get(canton.slug);
      if (codes) register(`p:lu:${canton.slug}`, cantonLabel(canton.slug), 'province', codes);
    }
    for (const commune of luxembourg.communes) {
      register(
        `m:lu:${commune.slug}`,
        commune.name,
        'municipality',
        new Set(commune.codes),
        cantonLabel(commune.canton)
      );
    }
  }

  if (france) {
    const departementByCode = new Map(france.departements.map((d) => [d.code, d]));
    const areaCodes = new Map<string, Set<string>>();
    const addCode = (token: string, code: string) => {
      if (!areaCodes.has(token)) areaCodes.set(token, new Set());
      areaCodes.get(token)!.add(code);
    };
    for (const [code, communes] of Object.entries(france.postcodes)) {
      addCode('c:fr', code);
      for (const [, , departementCode] of communes) {
        const departement = departementByCode.get(departementCode);
        if (!departement) continue;
        addCode(departement.token, code);
        addCode(departement.region, code);
      }
    }

    const registerFrench = (
      value: string,
      label: string,
      tier: LocationTier,
      provinceLabel = '',
      parentToken?: string
    ) => {
      const codeList = [...(areaCodes.get(value) ?? [])].sort(compareStrings);
      tokenToCodes.set(value, codeList);
      tokenToLabel.set(value, label);
      const { folded, spaced } = foldForSearch(label);
      const searchText = [...new Set([label.toLowerCase(), folded, spaced])].join(' ');
      options.push({
        value,
        label,
        tier,
        count: codeList.length,
        provinceLabel,
        searchText,
        ...(parentToken ? { parentToken } : {}),
      });
    };

    registerFrench('c:fr', FR_COUNTRY_LABEL[lang], 'country');
    const regionName = new Map(france.regions.map((r) => [r.token, r.name]));
    for (const region of france.regions) registerFrench(region.token, region.name, 'region');
    for (const departement of france.departements) {
      registerFrench(
        departement.token,
        `${departement.name} (${departement.code})`,
        'province',
        regionName.get(departement.region) ?? '',
        departement.region
      );
    }
  }

  options.sort((a, b) => {
    if (TIER_RANK[a.tier] !== TIER_RANK[b.tier]) return TIER_RANK[a.tier] - TIER_RANK[b.tier];
    return a.label.localeCompare(b.label);
  });

  return { options, tokenToCodes, tokenToLabel };
}

function joinedLength(codes: string[]): number {
  if (codes.length === 0) return 0;
  return codes.reduce((sum, c) => sum + c.length + 1, -1);
}

export function expandLocationTokens(
  values: string[],
  tokenToCodes: Map<string, string[]>
): { codes: string[]; truncated: boolean } {
  const set = new Set<string>();
  for (const value of values) {
    const codes = tokenToCodes.get(value);
    if (codes) {
      for (const code of codes) set.add(code);
    } else {
      set.add(value);
    }
  }
  const codes = [...set];
  return { codes, truncated: joinedLength(codes) > BACKEND_SAFE_LIMIT };
}

export function isAreaTokenSelection(values: string[]): boolean {
  return (
    values.length > 0 &&
    values.length <= MAX_AREA_TOKENS &&
    values.every((value) => value.length <= MAX_AREA_TOKEN_LENGTH && AREA_TOKEN_PATTERN.test(value))
  );
}

export function countryOfLocationToken(value: string): string | null {
  if (!AREA_TOKEN_PATTERN.test(value)) return null;
  return TOKEN_COUNTRY[value.split(':')[1]] ?? null;
}

export function withoutFrenchAreas(values: string[]): string[] {
  return values.filter((value) => countryOfLocationToken(value) !== 'france');
}

export function isLocationSelectionTooBroad(
  values: string[],
  tokenToCodes: Map<string, string[]>
): boolean {
  if (isAreaTokenSelection(values)) return false;
  return expandLocationTokens(withoutFrenchAreas(values), tokenToCodes).truncated;
}

export interface LocationMatch {
  codesByCountry: Map<string, Set<string>>;
  wholeCountries: Set<string>;
  rawCodes: Set<string>;
}

export function buildLocationMatch(
  values: string[],
  tokenToCodes: Map<string, string[]>
): LocationMatch {
  const match: LocationMatch = {
    codesByCountry: new Map(),
    wholeCountries: new Set(),
    rawCodes: new Set(),
  };
  for (const value of values) {
    if (!AREA_TOKEN_PATTERN.test(value)) {
      match.rawCodes.add(value);
      continue;
    }
    const [tier, countryCode] = value.split(':');
    const country = TOKEN_COUNTRY[countryCode];
    if (tier === 'c') {
      match.wholeCountries.add(country);
      continue;
    }
    const codes = tokenToCodes.get(value);
    if (!codes) continue;
    if (!match.codesByCountry.has(country)) match.codesByCountry.set(country, new Set());
    const countryCodes = match.codesByCountry.get(country)!;
    for (const code of codes) countryCodes.add(code);
  }
  return match;
}

export function matchesLocationFilter(
  event: { country?: string | null; postal_code?: string | number | null },
  match: LocationMatch
): boolean {
  const code =
    event.postal_code === null || event.postal_code === undefined
      ? null
      : normalizeEventPostcode(event.postal_code, event.country);
  if (code && match.rawCodes.has(code)) return true;
  const country = canonicalCountry(event.country);
  if (!country) return false;
  if (match.wholeCountries.has(country)) return true;
  return code !== null && (match.codesByCountry.get(country)?.has(code) ?? false);
}

export function resolveLocationLabel(
  value: string,
  tokenToLabel: Map<string, string>,
  resolveRawCode?: (code: string) => string
): string {
  const label = tokenToLabel.get(value);
  if (label) return label;
  if (resolveRawCode && /^\d+$/.test(value)) return resolveRawCode(value);
  return value;
}
