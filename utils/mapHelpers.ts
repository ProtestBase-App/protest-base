import { Linking, Platform } from 'react-native';
import { logger } from '@/utils/logger';

const COOLDOWN_MS = 3000;
let isCooldown = false;

export function openMap(lat: number, lng: number, address?: string): void {
  if (isCooldown) return;

  const query = address ? encodeURIComponent(address) : `${lat},${lng}`;
  const url = Platform.select({
    ios: `maps:0,0?q=${query}`,
    android: `geo:0,0?q=${query}`,
  });

  if (url) {
    Linking.openURL(url).catch((err) => logger.error('Map open error', { error: err }));
  }

  isCooldown = true;
  setTimeout(() => {
    isCooldown = false;
  }, COOLDOWN_MS);
}

export function __resetMapCooldownForTests(): void {
  isCooldown = false;
}
