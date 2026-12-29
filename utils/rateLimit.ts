import { t } from '@/utils/i18n';

interface RateLimitFailure {
  isRateLimited?: unknown;
  retryAfter?: unknown;
}

export function isRateLimitError(error: unknown): boolean {
  return (error as RateLimitFailure | null | undefined)?.isRateLimited === true;
}

export function rateLimitMessage(error: unknown): string {
  const seconds = (error as RateLimitFailure | null | undefined)?.retryAfter;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return t('errors.rateLimit.message');
  }
  return t('errors.rateLimit.waitMessage', { count: Math.ceil(seconds / 60) });
}

export function saveErrorMessage(error: unknown): string {
  if (isRateLimitError(error)) return rateLimitMessage(error);
  return error instanceof Error ? error.message : String(error);
}
