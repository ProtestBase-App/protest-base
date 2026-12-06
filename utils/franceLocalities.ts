import type { FranceAreas } from '@/constants/PostalCodes_FR';
import { foldForSearch } from '@/utils/locationFilterOptions';
import { compareStrings } from '@/utils/compareStrings';

export interface FranceLocality {
  value: string;
  label: string;
  sublabel: string;
  searchText: string;
  postalCode: string;
  city: string;
  region: string;
}

export function buildFranceLocalities(data: FranceAreas): FranceLocality[] {
  const regionName = new Map(data.regions.map((region) => [region.token, region.name]));
  const departements = new Map(data.departements.map((d) => [d.code, d]));
  const foldedNames = new Map<string, string>();
  const localities: FranceLocality[] = [];
  for (const postalCode of Object.keys(data.postcodes).sort(compareStrings)) {
    for (const [city, insee, departementCode] of data.postcodes[postalCode]) {
      const departement = departements.get(departementCode);
      let searchText = foldedNames.get(city);
      if (searchText === undefined) {
        searchText = foldForSearch(city).spaced;
        foldedNames.set(city, searchText);
      }
      localities.push({
        value: `${postalCode}|${insee}`,
        label: `${city} (${postalCode})`,
        sublabel: departement?.name ?? '',
        searchText,
        postalCode,
        city,
        region: (departement && regionName.get(departement.region)) ?? '',
      });
    }
  }
  return localities;
}

export function findFranceLocalityValue(
  data: FranceAreas,
  postalCode: string | null,
  city: string
): string | null {
  if (!postalCode) return null;
  const commune = data.postcodes[postalCode]?.find(([name]) => name === city);
  return commune ? `${postalCode}|${commune[1]}` : null;
}

export function matchFranceLocalities<T extends { value: string; searchText?: string }>(
  options: T[],
  query: string
): T[] {
  const parts = foldForSearch(query).spaced.split(' ').filter(Boolean);
  const digits = parts.filter((part) => /^\d+$/.test(part)).join('');
  const words = parts.filter((part) => !/^\d+$/.test(part)).join(' ');
  const postalCodeOf = (option: T) => option.value.slice(0, 5);

  if (!words) return options.filter((option) => postalCodeOf(option).startsWith(digits));

  const ranked: T[][] = [[], [], [], []];
  for (const option of options) {
    if (digits && !postalCodeOf(option).includes(digits)) continue;
    const name = option.searchText ?? '';
    const index = name.indexOf(words);
    if (index === -1) continue;
    const rank = name === words ? 0 : index === 0 ? 1 : name.includes(` ${words}`) ? 2 : 3;
    ranked[rank].push(option);
  }
  return ranked.flat();
}
