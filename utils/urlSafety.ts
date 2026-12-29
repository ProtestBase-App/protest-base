if (typeof jest === 'undefined') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react-native-url-polyfill/auto');
}

import { Linking } from 'react-native';
import { logger } from '@/utils/logger';

function parseUrl(url: string): URL | null {
  try {
    return new URL(url.trim());
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const parsed = parseUrl(url);
  if (!parsed) return false;
  return parsed.protocol === 'http:' || parsed.protocol === 'https:';
}

export function isAllowedStoreUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const parsed = parseUrl(url);
  if (!parsed) return false;

  const storeSchemes = ['market:', 'itms-apps:', 'itms-appss:'];
  if (storeSchemes.includes(parsed.protocol.toLowerCase())) {
    return true;
  }

  if (parsed.protocol.toLowerCase() === 'https:') {
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = ['apps.apple.com', 'itunes.apple.com', 'play.google.com'];
    return allowedHosts.includes(host);
  }

  return false;
}

function toMarketUrl(url: string): string | null {
  const parsed = parseUrl(url);
  if (parsed?.hostname.toLowerCase() !== 'play.google.com') return null;
  const appId = parsed.searchParams.get('id');
  return appId ? `market://details?id=${encodeURIComponent(appId)}` : null;
}

export async function openExternalUrlSafely(
  url: string | null | undefined,
  context?: string
): Promise<boolean> {
  if (!isSafeHttpUrl(url)) {
    logger.warn('[urlSafety] Refused to open non-http(s) URL', {
      context,
      url: typeof url === 'string' ? url.slice(0, 100) : String(url),
    });
    return false;
  }
  try {
    await Linking.openURL(url as string);
    return true;
  } catch (error) {
    logger.warn('[urlSafety] Failed to open external URL', {
      context,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

export async function openStoreUrlSafely(
  url: string | null | undefined,
  context?: string
): Promise<boolean> {
  if (!isAllowedStoreUrl(url)) {
    logger.warn('[urlSafety] Refused to open non-store update URL', {
      context,
      url: typeof url === 'string' ? url.slice(0, 100) : String(url),
    });
    return false;
  }
  const storeUrl = url as string;
  try {
    await Linking.openURL(toMarketUrl(storeUrl) ?? storeUrl);
    return true;
  } catch (error) {
    logger.warn('[urlSafety] Failed to open store URL', {
      context,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

export function isTotpSetupUri(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const parsed = parseUrl(url);
  return parsed?.protocol.toLowerCase() === 'otpauth:' && parsed.host.toLowerCase() === 'totp';
}

export async function openTotpSetupUri(url: string | null | undefined): Promise<boolean> {
  if (!isTotpSetupUri(url)) {
    logger.warn('[urlSafety] Refused to open an authenticator link that is not otpauth://totp');
    return false;
  }
  try {
    await Linking.openURL(url as string);
    return true;
  } catch (error) {
    logger.warn('[urlSafety] No app opened the authenticator link', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return false;
  }
}
