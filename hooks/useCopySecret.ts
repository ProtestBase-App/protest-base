import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { t } from '@/utils/i18n';
import { logger } from '@/utils/logger';

export const COPIED_LABEL_MS = 2500;
export const SECRET_CLIPBOARD_LIFETIME_MS = 5 * 60 * 1000;

export interface CopySecret {
  copied: boolean;
  copy: (text: string) => Promise<boolean>;
}

export function useCopySecret(announcement: string): CopySecret {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    []
  );

  const copy = useCallback(
    async (text: string) => {
      let stored = false;
      try {
        stored = await Clipboard.setStringAsync(text, {
          android: { isSensitive: true },
          ios: {
            localOnly: true,
            expiresAt: new Date(Date.now() + SECRET_CLIPBOARD_LIFETIME_MS),
          },
        });
      } catch (error) {
        logger.warn('[Clipboard] Copy failed', {
          error: error instanceof Error ? error.name : 'unknown',
        });
      }
      if (!stored) {
        Alert.alert(t('common.error'), t('mfa.copyFailed'));
        return false;
      }
      setCopied(true);
      AccessibilityInfo.announceForAccessibility(announcement);
      if (resetTimer.current) clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopied(false), COPIED_LABEL_MS);
      return true;
    },
    [announcement]
  );

  return { copied, copy };
}
