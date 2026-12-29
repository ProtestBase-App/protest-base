import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View, type TextInstance } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { BorderRadius, IconSizes, Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useFocusOnChange } from '@/hooks/useOverlayFocus';
import type { InstagramImportUnverifiedField } from '@/types/instagramImport.types';
import { hexAlpha } from '@/utils/colorAlpha';
import { t } from '@/utils/i18n';
import { importReviewLines, type ImportReview } from '@/utils/instagramImport';
import { getThemeColors } from '@/utils/themeColors';

export interface ImportReviewBannerProps {
  review: ImportReview;
  unverified: InstagramImportUnverifiedField[];
  dismissed: boolean;
  onDismiss: () => void;
}

export function ImportReviewBanner({
  review,
  unverified,
  dismissed,
  onDismiss,
}: ImportReviewBannerProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const lines = importReviewLines(review, unverified);
  const originRef = useRef<TextInstance>(null);
  useFocusOnChange(dismissed ? 'dismissed' : null, originRef);

  const [announcement] = useState(() =>
    dismissed
      ? null
      : [t('instagramImport.reviewTitle'), t('instagramImport.reviewBody'), ...lines].join(' ')
  );
  useEffect(() => {
    if (announcement) AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement]);

  if (dismissed) {
    return (
      <View style={styles.origin} testID="import-origin">
        <IconSymbol
          name="arrow.down.to.line"
          size={IconSizes.xs}
          color={themeColors.secondaryText}
        />
        <ThemedText
          ref={originRef}
          style={[styles.originText, { color: themeColors.secondaryText }]}
        >
          {t('instagramImport.reviewTitle')}
        </ThemedText>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: themeColors.warningBg, borderColor: hexAlpha(themeColors.warning, 0.3) },
      ]}
      testID="import-review-banner"
    >
      <View style={styles.header}>
        <IconSymbol
          name="exclamationmark.triangle"
          size={IconSizes.sm}
          color={themeColors.warning}
        />
        <ThemedText accessibilityRole="header" style={styles.title}>
          {t('instagramImport.reviewTitle')}
        </ThemedText>
      </View>
      <ThemedText style={styles.body}>{t('instagramImport.reviewBody')}</ThemedText>
      {lines.map((line) => (
        <View key={line} style={styles.line}>
          <View style={[styles.dot, { backgroundColor: themeColors.warning }]} />
          <ThemedText style={styles.lineText}>{line}</ThemedText>
        </View>
      ))}
      <Pressable
        onPress={onDismiss}
        style={({ pressed }) => [
          styles.dismiss,
          { borderColor: themeColors.buttonSecondaryBorder },
          { backgroundColor: themeColors.buttonSecondaryBackground },
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={t('instagramImport.reviewDismiss')}
        accessibilityHint={t('a11y.hints.dismissImportReview')}
        testID="btn-import-review-dismiss"
      >
        <ThemedText style={styles.dismissText}>{t('instagramImport.reviewDismiss')}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: Spacing.sm,
    padding: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  title: {
    flexShrink: 1,
    fontSize: 15,
    fontFamily: Typography.families.semiBold,
    lineHeight: 20,
  },
  body: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.regular,
    lineHeight: 20,
  },
  line: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
  },
  lineText: {
    flex: 1,
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.medium,
    lineHeight: 20,
  },
  dismiss: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
  },
  dismissText: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.semiBold,
  },
  pressed: {
    opacity: 0.7,
  },
  origin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  originText: {
    flexShrink: 1,
    fontSize: 13,
    fontFamily: Typography.families.medium,
  },
});
