import { countries } from '@/constants/Countries';
import type { EventCountry } from '@/types/event.types';

export interface CountryFilterOption {
  value: EventCountry;
  label: string;
}

export function getCountryLabel(value: string, locale: string): string {
  const entry = countries.find((country) => country.value === value.toLowerCase());
  if (!entry) return value;
  return entry.label[locale as keyof typeof entry.label] ?? entry.label.en;
}

export function getSelectableCountries({ franceEnabled }: { franceEnabled: boolean }) {
  return countries.filter(({ value }) => value !== 'france' || franceEnabled);
}

export function getCountryFilterOptions(
  locale: string,
  { franceEnabled }: { franceEnabled: boolean }
): CountryFilterOption[] {
  return getSelectableCountries({ franceEnabled }).map(({ value }) => ({
    value: value as EventCountry,
    label: getCountryLabel(value, locale),
  }));
}
