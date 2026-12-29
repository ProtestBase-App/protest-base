import { Alert, Linking, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { t } from '@/utils/i18n';
import { logger } from '@/utils/logger';

const COOLDOWN_MS = 3000;
let isCooldown = false;

async function copyPlace(place: string): Promise<void> {
  let copied = false;
  try {
    copied = await Clipboard.setStringAsync(place);
  } catch (error) {
    logger.warn('[Maps] Could not copy the address', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
  if (!copied) Alert.alert(t('common.error'), t('maps.copyFailed'));
}

function offerToCopy(place: string): void {
  Alert.alert(
    t('maps.noMapAppTitle'),
    t('maps.noMapAppMessage', { place }),
    [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('maps.copyAddress'), onPress: () => void copyPlace(place) },
    ],
    { cancelable: true }
  );
}

export function openMap(lat: number, lng: number, address?: string): void {
  if (isCooldown) return;

  const query = address ? encodeURIComponent(address) : `${lat},${lng}`;
  const url = Platform.select({
    ios: `maps:0,0?q=${query}`,
    android: `geo:0,0?q=${query}`,
  });

  if (url) {
    Linking.openURL(url).catch((err) => {
      logger.error('Map open error', { error: err });
      offerToCopy(address || `${lat}, ${lng}`);
    });
  }

  isCooldown = true;
  setTimeout(() => {
    isCooldown = false;
  }, COOLDOWN_MS);
}

export function __resetMapCooldownForTests(): void {
  isCooldown = false;
}
