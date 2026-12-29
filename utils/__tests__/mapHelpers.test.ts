jest.mock('@/utils/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

import { Alert, Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { t } from '@/utils/i18n';
import { openMap, __resetMapCooldownForTests } from '@/utils/mapHelpers';

describe('mapHelpers.openMap', () => {
  let openURLSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    __resetMapCooldownForTests();
    openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  });

  afterEach(() => {
    openURLSpy.mockRestore();
    jest.useRealTimers();
  });

  it('calls Linking.openURL with address when provided', () => {
    openMap(50.85, 4.35, '123 Main St, Brussels');
    expect(openURLSpy).toHaveBeenCalledTimes(1);
    const url = openURLSpy.mock.calls[0][0];
    expect(url).toContain(encodeURIComponent('123 Main St, Brussels'));
  });

  it('falls back to coordinates when no address provided', () => {
    openMap(50.85, 4.35);
    expect(openURLSpy).toHaveBeenCalledTimes(1);
    const url = openURLSpy.mock.calls[0][0];
    expect(url).toContain('50.85,4.35');
  });

  it('prevents duplicate opens within 3s cooldown', () => {
    openMap(50.85, 4.35, 'A');
    openMap(50.85, 4.35, 'A');
    openMap(50.85, 4.35, 'A');
    expect(openURLSpy).toHaveBeenCalledTimes(1);
  });

  it('resets cooldown after 3 seconds', () => {
    openMap(50.85, 4.35, 'A');
    expect(openURLSpy).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(3001);

    openMap(50.85, 4.35, 'B');
    expect(openURLSpy).toHaveBeenCalledTimes(2);
  });

  describe('when no app can open the map link', () => {
    const ADDRESS = 'Rue Neuve 1, 1000, Brussels';
    let alertSpy: jest.SpyInstance;

    const flush = async () => {
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
    };

    const failToOpen = async (address?: string) => {
      openURLSpy.mockRejectedValueOnce(new Error('Cannot open'));
      openMap(50.85, 4.35, address);
      await flush();
    };

    const pressButton = async (label: string) => {
      const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];
      buttons.find((button) => button.text === label)?.onPress?.();
      await flush();
    };

    beforeEach(() => {
      alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      (Clipboard.setStringAsync as jest.Mock).mockReset().mockResolvedValue(true);
    });

    afterEach(() => alertSpy.mockRestore());

    it('logs the error and tells the user, naming the address', async () => {
      const { logger } = require('@/utils/logger');

      await failToOpen(ADDRESS);

      expect(logger.error).toHaveBeenCalled();
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy.mock.calls[0][0]).toBe(t('maps.noMapAppTitle'));
      expect(alertSpy.mock.calls[0][1]).toContain(ADDRESS);
    });

    it('says nothing when a map app opens', async () => {
      openMap(50.85, 4.35, ADDRESS);
      await flush();

      expect(alertSpy).not.toHaveBeenCalled();
    });

    it('copies the address', async () => {
      await failToOpen(ADDRESS);
      await pressButton(t('maps.copyAddress'));

      expect(Clipboard.setStringAsync).toHaveBeenCalledWith(ADDRESS);
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    it('copies the coordinates when there is no address', async () => {
      await failToOpen();
      await pressButton(t('maps.copyAddress'));

      expect(Clipboard.setStringAsync).toHaveBeenCalledWith('50.85, 4.35');
    });

    it.each([
      ['rejects', () => Promise.reject(new Error('No clipboard'))],
      ['stores nothing', () => Promise.resolve(false)],
    ])('says so when the clipboard %s', async (_, answer) => {
      (Clipboard.setStringAsync as jest.Mock).mockImplementation(answer);

      await failToOpen(ADDRESS);
      await pressButton(t('maps.copyAddress'));

      expect(alertSpy).toHaveBeenLastCalledWith(t('common.error'), t('maps.copyFailed'));
    });
  });
});
