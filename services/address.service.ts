import api from './api';
import type { AddressSuggestion, AddressCountryCode, AddressLang } from '@/types/address.types';
import { isNetworkError } from '@/utils/networkError';
import { logger } from '@/utils/logger';

export type { AddressSuggestion, AddressCountryCode, AddressLang };

export type AddressSearchErrorKind = 'unavailable' | 'rate_limited' | 'generic';

export class AddressSearchError extends Error {
  kind: AddressSearchErrorKind;
  constructor(kind: AddressSearchErrorKind, message: string) {
    super(message);
    this.name = 'AddressSearchError';
    this.kind = kind;
  }
}

function isCanceled(error: unknown): boolean {
  const e = error as { code?: string; name?: string } | null;
  return (
    !!e && (e.code === 'ERR_CANCELED' || e.name === 'CanceledError' || e.name === 'AbortError')
  );
}

export async function searchAddress(
  q: string,
  country: AddressCountryCode,
  lang?: AddressLang,
  postalCode?: string,
  signal?: AbortSignal
): Promise<AddressSuggestion[]> {
  try {
    const params: Record<string, string> = { q, country };
    if (lang) params.lang = lang;
    if (postalCode) params.postal_code = postalCode;

    const response = await api.get<{ success: boolean; data: AddressSuggestion[] }>(
      '/address/autocomplete',
      { params, signal }
    );

    if (!response.data.success) {
      throw new AddressSearchError('generic', 'Failed to search addresses');
    }

    return response.data.data ?? [];
  } catch (error: any) {
    if (isCanceled(error)) {
      throw error;
    }
    if (error instanceof AddressSearchError) {
      throw error;
    }

    const status = error.response?.status;
    const code = error.response?.data?.code;

    if (status === 503 || code === 'GEOCODING_UNAVAILABLE') {
      logger.warn('[AddressService] Address search unavailable (503)');
      throw new AddressSearchError('unavailable', 'Address search is temporarily unavailable');
    }

    if (error.code === 'RATE_LIMIT_EXCEEDED' || status === 429) {
      logger.warn('[AddressService] Address search rate-limited (429)');
      throw new AddressSearchError('rate_limited', 'Too many requests, please slow down');
    }

    if (isNetworkError(error)) {
      logger.warn('[AddressService] Address search network error');
      throw new AddressSearchError('unavailable', 'Address search is unavailable (network)');
    }

    logger.error('[AddressService] Address search failed', { status, code });
    throw new AddressSearchError(
      'generic',
      error.response?.data?.error || error.message || 'Failed to search addresses'
    );
  }
}
