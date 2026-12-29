import { getLocales } from 'expo-localization';

import { en } from '@/constants/locales/en';
import { fr } from '@/constants/locales/fr';
import { nl } from '@/constants/locales/nl';
import { isRateLimitError, rateLimitMessage, saveErrorMessage } from '@/utils/rateLimit';

jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'en' }]),
}));

const rateLimited = (retryAfter?: unknown) =>
  Object.assign(new Error('Too many requests. Please wait a moment and try again.'), {
    code: 'RATE_LIMIT_EXCEEDED',
    isRateLimited: true,
    retryAfter,
  });

describe('isRateLimitError', () => {
  it('knows the error of the API client', () => {
    expect(isRateLimitError(rateLimited())).toBe(true);
  });

  it.each([[new Error('Network Error')], [undefined], [null], ['text'], [{ isRateLimited: 1 }]])(
    'says no to %p',
    (error) => {
      expect(isRateLimitError(error)).toBe(false);
    }
  );
});

describe('rateLimitMessage', () => {
  it.each([
    [1, 'You have made too many requests. Please try again in 1 minute.'],
    [60, 'You have made too many requests. Please try again in 1 minute.'],
    [61, 'You have made too many requests. Please try again in 2 minutes.'],
    [3600, 'You have made too many requests. Please try again in 60 minutes.'],
  ])('rounds a wait of %d seconds up to whole minutes', (seconds, expected) => {
    expect(rateLimitMessage(rateLimited(seconds))).toBe(expected);
  });

  it.each([[undefined], [0], [-5], [Number.NaN], ['120']])(
    'keeps the general message when the wait is %p',
    (retryAfter) => {
      expect(rateLimitMessage(rateLimited(retryAfter))).toBe(en.errors.rateLimit.message);
    }
  );

  it.each([
    ['fr', fr, 'Vous avez effectué trop de requêtes. Veuillez réessayer dans 45 minutes.'],
    ['nl', nl, 'Je hebt te veel verzoeken gedaan. Probeer het over 45 minuten opnieuw.'],
  ])('says it in %s', (languageCode, locale, expected) => {
    (getLocales as jest.Mock).mockReturnValue([{ languageCode }]);
    jest.isolateModules(() => {
      const isolated = require('@/utils/rateLimit');
      expect(isolated.rateLimitMessage(rateLimited(45 * 60))).toBe(expected);
      expect(isolated.rateLimitMessage(rateLimited())).toBe(locale.errors.rateLimit.message);
    });
  });
});

describe('saveErrorMessage', () => {
  it('gives the wait for a rate limit', () => {
    expect(saveErrorMessage(rateLimited(600))).toBe(
      'You have made too many requests. Please try again in 10 minutes.'
    );
  });

  it('keeps the message of any other error', () => {
    expect(saveErrorMessage(new Error('Network Error'))).toBe('Network Error');
    expect(saveErrorMessage('plain text')).toBe('plain text');
  });
});
