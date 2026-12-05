import {
  getDeviceLocale,
  getCurrentLocale,
  setLocale,
  isSupportedLocale,
  t,
  tPlural,
  tScope,
  i18n,
} from '../i18n';

jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'en' }]),
}));

describe('i18n Configuration', () => {
  afterEach(() => {
    jest.clearAllMocks();
    setLocale('en');
  });

  describe('getDeviceLocale', () => {
    it('should return device locale when supported', () => {
      const locale = getDeviceLocale();
      expect(['en', 'fr', 'nl']).toContain(locale);
    });

    it('should return "en" as default when locale not available', () => {
      const { getLocales } = require('expo-localization');
      getLocales.mockReturnValueOnce([]);
      const locale = getDeviceLocale();
      expect(locale).toBe('en');
    });

    it('should return "en" as default when locales is null', () => {
      const { getLocales } = require('expo-localization');
      getLocales.mockReturnValueOnce(null);
      const locale = getDeviceLocale();
      expect(locale).toBe('en');
    });

    it('should return "en" as default when locales[0].languageCode is undefined', () => {
      const { getLocales } = require('expo-localization');
      getLocales.mockReturnValueOnce([{ languageTag: 'en-US' }]);
      const locale = getDeviceLocale();
      expect(locale).toBe('en');
    });

    it('should return "en" as default when languageCode is null', () => {
      const { getLocales } = require('expo-localization');
      getLocales.mockReturnValueOnce([{ languageCode: null }]);
      const locale = getDeviceLocale();
      expect(locale).toBe('en');
    });

    it('should map supported locales correctly', () => {
      const { getLocales } = require('expo-localization');

      getLocales.mockReturnValueOnce([{ languageCode: 'en' }]);
      expect(getDeviceLocale()).toBe('en');

      getLocales.mockReturnValueOnce([{ languageCode: 'fr' }]);
      expect(getDeviceLocale()).toBe('fr');

      getLocales.mockReturnValueOnce([{ languageCode: 'nl' }]);
      expect(getDeviceLocale()).toBe('nl');
    });

    it('should fallback to "en" for unsupported locales', () => {
      const { getLocales } = require('expo-localization');
      getLocales.mockReturnValueOnce([{ languageCode: 'de' }]);
      expect(getDeviceLocale()).toBe('en');
    });

    it('should handle languageCode that is an unsupported value', () => {
      const { getLocales } = require('expo-localization');
      getLocales.mockReturnValueOnce([{ languageCode: 'zh' }]);
      expect(getDeviceLocale()).toBe('en');
    });
  });

  describe('getCurrentLocale', () => {
    it('should return current locale', () => {
      const locale = getCurrentLocale();
      expect(['en', 'fr', 'nl']).toContain(locale);
    });
  });

  describe('setLocale', () => {
    it('should set locale for supported languages', () => {
      setLocale('fr');
      expect(getCurrentLocale()).toBe('fr');

      setLocale('nl');
      expect(getCurrentLocale()).toBe('nl');

      setLocale('en');
      expect(getCurrentLocale()).toBe('en');
    });

    it('should not change locale for unsupported languages', () => {
      setLocale('en');
      const currentLocale = getCurrentLocale();
      setLocale('de' as any);
      expect(getCurrentLocale()).toBe(currentLocale);
    });

    it('should not change locale for empty string', () => {
      setLocale('en');
      setLocale('' as any);
      expect(getCurrentLocale()).toBe('en');
    });

    it('should not change locale for a numeric value', () => {
      setLocale('en');
      setLocale(42 as any);
      expect(getCurrentLocale()).toBe('en');
    });
  });

  describe('isSupportedLocale', () => {
    it('should return true for supported locales', () => {
      expect(isSupportedLocale('en')).toBe(true);
      expect(isSupportedLocale('fr')).toBe(true);
      expect(isSupportedLocale('nl')).toBe(true);
    });

    it('should return false for unsupported locales', () => {
      expect(isSupportedLocale('de')).toBe(false);
      expect(isSupportedLocale('es')).toBe(false);
      expect(isSupportedLocale('')).toBe(false);
    });

    it('should return false for null and undefined', () => {
      expect(isSupportedLocale(null as any)).toBe(false);
      expect(isSupportedLocale(undefined as any)).toBe(false);
    });

    it('should return false for variations of supported locales with region code', () => {
      expect(isSupportedLocale('en-US')).toBe(false);
      expect(isSupportedLocale('fr-BE')).toBe(false);
      expect(isSupportedLocale('nl-BE')).toBe(false);
    });
  });

  describe('Translation functions', () => {
    describe('t', () => {
      it('should return translation key when translation missing', () => {
        const result = t('nonexistent.key');
        expect(result).toBe('nonexistent.key');
      });

      it('should handle interpolation options', () => {
        expect(() => t('test.key', { name: 'Alice' })).not.toThrow();
      });

      it('should return a real translation for known keys', () => {
        const result = t('common.welcome');
        expect(result).toBe('Welcome');
      });

      it('should return translation key as fallback when i18n.t throws', () => {
        const originalT = i18n.t.bind(i18n);
        i18n.t = () => {
          throw new Error('Simulated i18n.t error');
        };

        try {
          const result = t('some.key');

          expect(result).toBe('some.key');
        } finally {
          i18n.t = originalT;
        }
      });

      it('should return the key when result starts with "[missing "', () => {
        const result = t('some.definitely.missing.key.xyz');
        expect(result).toBe('some.definitely.missing.key.xyz');
      });
    });

    describe('tScope', () => {
      it('should combine scope and key', () => {
        const result = tScope('common', 'welcome');
        expect(result).toBe('Welcome');
      });

      it('should handle missing key in scope', () => {
        const result = tScope('common', 'nonexistentKey');
        expect(result).toBe('common.nonexistentKey');
      });
    });

    describe('tPlural', () => {
      it('should handle count parameter', () => {
        expect(() => tPlural('items.count', 5)).not.toThrow();
      });

      it('should merge count with additional options', () => {
        expect(() => tPlural('items.count', 5, { type: 'events' })).not.toThrow();
      });

      it('should pass count as part of options to t()', () => {
        const result = tPlural('nonexistent.plural.key', 3);
        expect(result).toBe('nonexistent.plural.key');
      });
    });
  });

  describe('Upcoming timeline keys (organizer redesign)', () => {
    it('renders French zero counts in the singular via the zero variant', () => {
      setLocale('fr');
      expect(t('myEvents.eventCount', { count: 0 })).toBe('0 événement');
      expect(t('myEvents.viewsPill', { count: 0, formatted: '0' })).toBe('0 vue');
    });

    it('pluralizes event counts per locale', () => {
      setLocale('en');
      expect(t('myEvents.eventCount', { count: 1 })).toBe('1 event');
      expect(t('myEvents.eventCount', { count: 33 })).toBe('33 events');
      setLocale('nl');
      expect(t('myEvents.eventCount', { count: 2 })).toBe('2 evenementen');
    });

    it('resolves every startsIn unit key in every locale', () => {
      const units = ['minutes', 'hours', 'days'] as const;
      for (const locale of ['en', 'fr', 'nl'] as const) {
        setLocale(locale);
        for (const unit of units) {
          const result = t(`myEvents.startsIn.${unit}`, { count: 2 });
          expect(result).not.toBe(`myEvents.startsIn.${unit}`);
          expect(result).toContain('2');
        }
      }
    });

    it('formats the views pill with the compact value', () => {
      setLocale('en');
      expect(t('myEvents.viewsPill', { count: 1240, formatted: '1.2k' })).toBe('1.2k views');
      expect(t('myEvents.viewsPill', { count: 1, formatted: '1' })).toBe('1 view');
    });
  });
});

describe('i18n initializeI18n error handling', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should use empty translations and log warning when @/constants/locales require throws an Error', () => {
    jest.isolateModules(() => {
      jest.doMock('@/constants/locales', () => {
        throw new Error('Locales failed to load');
      });

      jest.doMock('expo-localization', () => ({
        getLocales: jest.fn(() => [{ languageCode: 'en' }]),
      }));

      const freshI18n = require('../i18n');

      expect(freshI18n).toBeDefined();
      expect(typeof freshI18n.t).toBe('function');

      const result = freshI18n.t('common.welcome');
      expect(typeof result).toBe('string');
    });
  });

  it('should handle non-Error thrown objects in initializeI18n catch block', () => {
    jest.isolateModules(() => {
      jest.doMock('@/constants/locales', () => {
        throw 'string error — not an Error object';
      });

      jest.doMock('expo-localization', () => ({
        getLocales: jest.fn(() => [{ languageCode: 'en' }]),
      }));

      const freshI18n = require('../i18n');
      expect(freshI18n).toBeDefined();
      expect(typeof freshI18n.t).toBe('function');
    });
  });

  it('should use fallback empty object when locales.en/fr/nl are undefined', () => {
    jest.isolateModules(() => {
      jest.doMock('@/constants/locales', () => ({}));

      jest.doMock('expo-localization', () => ({
        getLocales: jest.fn(() => [{ languageCode: 'en' }]),
      }));

      const freshI18n = require('../i18n');
      expect(freshI18n).toBeDefined();
      const result = freshI18n.t('common.welcome');
      expect(typeof result).toBe('string');
    });
  });

  it('should handle non-Error thrown in t() catch block', () => {
    const freshT = require('../i18n').t;
    const freshI18n = require('../i18n').i18n;

    const originalT = freshI18n.t.bind(freshI18n);
    freshI18n.t = () => {
      throw 'a plain string error';
    };

    try {
      const result = freshT('some.key');
      expect(result).toBe('some.key');
    } finally {
      freshI18n.t = originalT;
    }
  });
});
