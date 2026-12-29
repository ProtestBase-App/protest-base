import { foldForSearch } from '@/utils/locationFilterOptions';

function nameAt(row: object, prefix: string): string {
  const value = Object.entries(row).find(([key]) => key.startsWith(prefix))?.[1];
  return typeof value === 'string' ? value.trim() : '';
}

export function pickPostalCodePlace(rows: readonly object[], city?: string | null): string {
  const fallback = (city ?? '').trim();
  const places = rows
    .map((row) => ({
      name: nameAt(row, 'sub_municipality_name'),
      municipality: nameAt(row, 'municipality_name'),
    }))
    .filter((place) => place.name);
  if (places.length === 0) return fallback;
  if (places.length === 1) return places[0].name;

  const cityWords = ` ${foldForSearch(fallback).spaced} `;
  const named = places.find((place) => cityWords.includes(` ${foldForSearch(place.name).spaced} `));
  if (named) return named.name;

  const municipalities = new Set(places.map((place) => place.municipality));
  if (municipalities.size === 1 && !municipalities.has('')) return places[0].municipality;

  return fallback || places[0].name;
}
