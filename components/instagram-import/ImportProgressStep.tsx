import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { BrandLoader } from '@/components/ui/loaders/BrandLoader';
import { Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';
import type { InstagramImportStage } from '@/types/instagramImport.types';
import { t } from '@/utils/i18n';
import { getThemeColors } from '@/utils/themeColors';

export interface ImportProgressStepProps {
  stage: InstagramImportStage;
  offline?: boolean;
}

export function ImportProgressStep({ stage, offline = false }: ImportProgressStepProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const stageRef = useOverlayFocus();
  const stageText = t(
    stage === 'reading' ? 'instagramImport.stageReading' : 'instagramImport.stageFetching'
  );

  const spokenRef = useRef(stageText);
  useEffect(() => {
    if (spokenRef.current === stageText) return;
    spokenRef.current = stageText;
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(stageText);
  }, [stageText]);

  return (
    <View style={styles.step} testID="import-step-progress">
      <BrandLoader />
      <ThemedText
        ref={stageRef}
        style={styles.stage}
        accessibilityLiveRegion="polite"
        testID="import-stage"
      >
        {stageText}
      </ThemedText>
      <ThemedText style={[styles.caption, { color: themeColors.secondaryText }]}>
        {t('instagramImport.progressHint')}
      </ThemedText>
      <ThemedText style={[styles.caption, { color: themeColors.secondaryText }]}>
        {t('instagramImport.progressLeaveHint')}
      </ThemedText>
      {offline && (
        <ThemedText style={styles.offline} testID="import-offline">
          {t('connectivity.actionUnavailableOffline')}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  step: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing['3xl'],
  },
  stage: {
    marginTop: Spacing.sm,
    fontSize: Typography.sizes.lg,
    fontFamily: Typography.families.semiBold,
    textAlign: 'center',
  },
  caption: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.regular,
    lineHeight: 20,
    textAlign: 'center',
  },
  offline: {
    marginTop: Spacing.sm,
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.medium,
    lineHeight: 20,
    textAlign: 'center',
  },
});
