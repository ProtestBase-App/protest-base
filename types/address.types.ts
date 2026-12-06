export type AddressCountryCode = 'be' | 'nl' | 'lu' | 'fr';

export type AddressLang = 'en' | 'nl' | 'fr' | 'de';

export interface AddressSuggestion {
  street_address: string;
  postal_code: string | null;
  city: string | null;
  region: string | null;
  country: string;
  lat: number;
  lng: number;
  label: string;
}
