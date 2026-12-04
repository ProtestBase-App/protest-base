import React, { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import CustomButton from '@/components/CustomButton';
import { Spacing, IconSizes } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { getThemeColors } from '@/utils/themeColors';
import { t } from '@/utils/i18n';
import { logger } from '@/utils/logger';

export const RETRY_COOLDOWN_MS = 3000;

export interface DeviceBlockedScreenProps {
  onRetry: () => Promise<void>;
}

export function DeviceBlockedScreen({ onRetry }: DeviceBlockedScreenProps): React.ReactElement {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const [retrying, setRetrying] = useState(false);

  const handleRetry = useCallback(async () => {
    setRetrying(true);
    const [attempt] = await Promise.allSettled([
      onRetry(),
      new Promise<void>((resolve) => setTimeout(resolve, RETRY_COOLDOWN_MS)),
    ]);
    if (attempt.status === 'rejected') {
      logger.warn('[DeviceBlockedScreen] Retry failed', {
        error: attempt.reason instanceof Error ? attempt.reason.message : String(attempt.reason),
      });
    }
    setRetrying(false);
  }, [onRetry]);

  return (
    <ThemedView style={styles.wrapper} testID="device-blocked-screen">
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.container}>
          <Ionicons
            name="shield-outline"
            size={IconSizes['3xl'] * 2}
            color={themeColors.tint}
            aria-hidden
          />
          <ThemedText type="title" style={styles.title} accessibilityRole="header">
            {t('integrity.blocked.title')}
          </ThemedText>
          <ThemedText style={[styles.message, { color: themeColors.secondaryText }]}>
            {t('integrity.blocked.message')}
          </ThemedText>
          <CustomButton
            title={t('common.tryAgain')}
            handlePress={handleRetry}
            containerStyles={styles.button}
            isLoading={retrying}
            accessibilityHint={t('a11y.hints.retryDeviceCheck')}
            testID="device-blocked-retry"
          />
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing['2xl'],
  },
  title: {
    marginTop: Spacing.xl,
    marginBottom: Spacing.lg,
    textAlign: 'center',
  },
  message: {
    textAlign: 'center',
    marginBottom: Spacing['2xl'],
  },
  button: {
    minWidth: 200,
  },
});
