import React, { memo, useMemo } from 'react';
import { TouchableOpacity, Platform, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useColorScheme } from '@/hooks/useColorScheme';
import { Colors } from '@/constants/Colors';
import { Spacing, IconSizes } from '@/constants/DesignTokens';

interface HeaderBackButtonProps {
  onPress?: () => void;
  color?: string;
  containerStyles?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  [key: string]: any;
}

function HeaderBackButtonComponent({
  onPress,
  color,
  containerStyles,
  accessibilityLabel = 'Go back',
  accessibilityHint = 'Navigates to the previous screen',
  ...props
}: HeaderBackButtonProps) {
  const colorScheme = useColorScheme();

  const isDark = colorScheme === 'dark';

  const iconColor = useMemo(() => {
    if (color) return color;
    return isDark ? Colors.dark.text : Colors.light.text;
  }, [color, isDark]);

  const platformMargin = useMemo(() => {
    return Platform.OS === 'ios' ? 0 : Spacing.sm;
  }, []);

  const handlePress = () => {
    if (onPress) {
      onPress();
    } else {
      router.back();
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      style={[styles.container, { marginLeft: platformMargin }, containerStyles]}
      hitSlop={styles.hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      {...props}
    >
      <IconSymbol name="chevron.left" size={IconSizes.xl} color={iconColor} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.sm,
  },
  hitSlop: {
    top: 10,
    bottom: 10,
    left: 10,
    right: 10,
  },
});

export const HeaderBackButton = memo(HeaderBackButtonComponent);
