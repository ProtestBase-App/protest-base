import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { BorderRadius, IconSizes, Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';
import type { InstagramImportOccurrence } from '@/types/instagramImport.types';
import { t } from '@/utils/i18n';
import { occurrenceSummary } from '@/utils/instagramImport';
import { getThemeColors } from '@/utils/themeColors';

export interface ImportDateStepProps {
  occurrences: InstagramImportOccurrence[];
  selected: number | null;
  onSelect: (index: number) => void;
  userLanguage: string;
}

export function ImportDateStep({
  occurrences,
  selected,
  onSelect,
  userLanguage,
}: ImportDateStepProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const headingRef = useOverlayFocus();

  return (
    <View style={styles.step} testID="import-step-pick">
      <ThemedText ref={headingRef} accessibilityRole="header" style={styles.title}>
        {t('instagramImport.pickTitle')}
      </ThemedText>
      <ThemedText style={[styles.body, { color: themeColors.secondaryText }]}>
        {t('instagramImport.pickBody')}
      </ThemedText>

      <View
        accessibilityRole="radiogroup"
        style={[
          styles.options,
          { backgroundColor: themeColors.cardBackground, borderColor: themeColors.cardBorder },
        ]}
      >
        {occurrences.map((occurrence, index) => {
          const summary = occurrenceSummary(occurrence, userLanguage);
          const isSelected = selected === index;
          return (
            <Pressable
              key={`${occurrence.start_time}-${index}`}
              testID={`import-date-${index}`}
              onPress={() => onSelect(index)}
              style={({ pressed }) => [
                styles.option,
                index > 0 && [styles.optionBorder, { borderTopColor: themeColors.separator }],
                pressed && styles.pressed,
              ]}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={summary.spoken}
              accessibilityHint={t('a11y.hints.pickImportDate')}
            >
              <IconSymbol
                name={isSelected ? 'checkmark.circle.fill' : 'circle'}
                size={IconSizes.md}
                color={isSelected ? themeColors.tint : themeColors.icon}
              />
              <View style={styles.optionText}>
                {!!summary.label && (
                  <ThemedText style={[styles.label, { color: themeColors.secondaryText }]}>
                    {summary.label}
                  </ThemedText>
                )}
                <ThemedText style={styles.day}>{summary.day}</ThemedText>
                <ThemedText style={[styles.time, { color: themeColors.secondaryText }]}>
                  {summary.time}
                </ThemedText>
                {summary.fromImage && (
                  <View style={styles.fromImage}>
                    <IconSymbol
                      name="exclamationmark.triangle"
                      size={IconSizes.xs}
                      color={themeColors.warning}
                    />
                    <ThemedText style={styles.fromImageText}>
                      {t('instagramImport.pickFromImage')}
                    </ThemedText>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      <ThemedText style={[styles.footnote, { color: themeColors.secondaryText }]}>
        {t('instagramImport.pickOtherDates')}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  step: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
  },
  title: {
    fontSize: Typography.sizes.xl,
    fontFamily: Typography.families.bold,
    lineHeight: 26,
  },
  body: {
    fontSize: 15,
    fontFamily: Typography.families.regular,
    lineHeight: 22,
  },
  options: {
    borderWidth: 1,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 64,
    paddingVertical: Spacing.md,
    paddingHorizontal: 14,
  },
  optionBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: 0.7,
  },
  optionText: {
    flex: 1,
  },
  label: {
    fontSize: 13,
    fontFamily: Typography.families.medium,
    lineHeight: 18,
  },
  day: {
    fontSize: 15,
    fontFamily: Typography.families.semiBold,
    lineHeight: 20,
    textTransform: 'capitalize',
  },
  time: {
    fontSize: 13,
    fontFamily: Typography.families.regular,
    lineHeight: 18,
  },
  fromImage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: 2,
  },
  fromImageText: {
    flexShrink: 1,
    fontSize: 13,
    fontFamily: Typography.families.medium,
    lineHeight: 18,
  },
  footnote: {
    fontSize: 13,
    fontFamily: Typography.families.regular,
    lineHeight: 18,
  },
});
