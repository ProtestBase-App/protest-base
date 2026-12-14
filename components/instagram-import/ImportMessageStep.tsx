import React from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { IconSizes, Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';
import { getThemeColors } from '@/utils/themeColors';

export interface ImportMessageStepProps {
  icon: IconSymbolName;
  title: string;
  body: string;
  tone?: 'warning' | 'neutral';
  testID?: string;
}

export function ImportMessageStep({
  icon,
  title,
  body,
  tone = 'neutral',
  testID,
}: ImportMessageStepProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const headingRef = useOverlayFocus();
  const warning = tone === 'warning';

  return (
    <View style={styles.step} testID={testID}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: warning ? themeColors.warningBg : themeColors.categoryBadgeBg },
        ]}
      >
        <IconSymbol
          name={icon}
          size={IconSizes.xl}
          color={warning ? themeColors.warning : themeColors.tint}
        />
      </View>
      <ThemedText ref={headingRef} accessibilityRole="header" style={styles.title}>
        {title}
      </ThemedText>
      <ThemedText style={[styles.body, { color: themeColors.secondaryText }]}>{body}</ThemedText>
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
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  title: {
    fontSize: Typography.sizes.xl,
    fontFamily: Typography.families.bold,
    lineHeight: 26,
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    fontFamily: Typography.families.regular,
    lineHeight: 22,
    textAlign: 'center',
  },
});
