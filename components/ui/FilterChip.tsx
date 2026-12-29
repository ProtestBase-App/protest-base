import React from 'react';
import { Pressable, StyleSheet, View, StyleProp, ViewStyle } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { getThemeColors } from '@/utils/themeColors';

export interface FilterChipProps {
  label: string;
  onPress: () => void;
  active?: boolean;
  small?: boolean;
  activeColor?: string;
  activeBackground?: string;
  leading?: React.ReactNode;
  removable?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  containerStyle?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}

export function FilterChip({
  label,
  onPress,
  active = false,
  small = false,
  activeColor,
  activeBackground,
  leading,
  removable = false,
  disabled = false,
  accessibilityLabel,
  testID,
  containerStyle,
  accessibilityHint,
}: FilterChipProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  const accent = activeColor ?? themeColors.tint;
  const backgroundColor = active
    ? (activeBackground ?? themeColors.categoryBadgeBg)
    : themeColors.surfaceAltBackground;
  const borderColor = active ? accent : themeColors.cardBorder;
  const textColor = active ? accent : themeColors.secondaryText;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
        small ? styles.chipSmall : styles.chipRegular,
        { backgroundColor, borderColor, opacity: pressed || disabled ? 0.7 : 1 },
        containerStyle,
      ]}
    >
      {leading && <View style={styles.leading}>{leading}</View>}
      <ThemedText
        style={[
          styles.label,
          small ? styles.labelSmall : styles.labelRegular,
          { color: textColor },
        ]}
        numberOfLines={1}
      >
        {label}
      </ThemedText>
      {removable && <IconSymbol name="xmark" size={10} color={textColor} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 30,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  chipRegular: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  chipSmall: {
    paddingVertical: 5,
    paddingHorizontal: 11,
  },
  leading: {
    flexShrink: 0,
  },
  label: {
    fontFamily: Typography.families.semiBold,
  },
  labelRegular: {
    fontSize: 13,
    lineHeight: 18,
  },
  labelSmall: {
    fontSize: Typography.sizes.xs,
    lineHeight: 16,
  },
});

export default FilterChip;
