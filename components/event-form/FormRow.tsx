import React from 'react';
import { Pressable, StyleSheet, View, type ViewInstance } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { getCategoryColors } from '@/constants/CategoryColors';
import { BorderRadius, IconSizes, Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { getThemeColors } from '@/utils/themeColors';

const TONE_CATEGORIES = { red: 'Protest', blue: 'Learn' } as const;

export interface FormRowProps {
  icon: IconSymbolName;
  tone?: keyof typeof TONE_CATEGORIES;
  title: string;
  subtitle?: string;
  note?: string;
  onPress?: () => void;
  accessibilityHint?: string;
  testID?: string;
  rowRef?: React.Ref<ViewInstance>;
}

export function FormRow({
  icon,
  tone,
  title,
  subtitle,
  note,
  onPress,
  accessibilityHint,
  testID,
  rowRef,
}: FormRowProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const colors = tone ? getCategoryColors(TONE_CATEGORIES[tone]) : null;

  return (
    <Pressable
      ref={rowRef}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={[title, subtitle, note].filter(Boolean).join('. ')}
      accessibilityHint={accessibilityHint}
      testID={testID}
    >
      <View style={[styles.tile, { backgroundColor: colors?.bg ?? themeColors.badgeBg }]}>
        <IconSymbol
          name={icon}
          size={IconSizes.md}
          color={colors?.color ?? themeColors.secondaryText}
        />
      </View>
      <View style={styles.text}>
        <ThemedText style={styles.title}>{title}</ThemedText>
        {!!subtitle && (
          <ThemedText style={[styles.subtitle, { color: themeColors.secondaryText }]}>
            {subtitle}
          </ThemedText>
        )}
        {!!note && (
          <View style={styles.note}>
            <IconSymbol
              name="exclamationmark.triangle"
              size={IconSizes.xs}
              color={themeColors.warning}
            />
            <ThemedText style={styles.noteText}>{note}</ThemedText>
          </View>
        )}
      </View>
      {!!onPress && (
        <IconSymbol name="chevron.forward" size={IconSizes.sm} color={themeColors.chevron} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 64,
    paddingVertical: Spacing.md,
    paddingHorizontal: 14,
  },
  pressed: {
    opacity: 0.7,
  },
  tile: {
    width: 42,
    height: 42,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontFamily: Typography.families.semiBold,
    lineHeight: 20,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: Typography.families.regular,
    lineHeight: 18,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: 2,
  },
  noteText: {
    flexShrink: 1,
    fontSize: 13,
    fontFamily: Typography.families.medium,
    lineHeight: 18,
  },
});
