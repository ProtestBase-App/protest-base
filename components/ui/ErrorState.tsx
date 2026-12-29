import React, { memo } from 'react';
import { StyleSheet, type ViewProps } from 'react-native';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useColorScheme } from '@/hooks/useColorScheme';
import { Colors } from '@/constants/Colors';
import { Spacing, Typography } from '@/constants/DesignTokens';

interface ErrorStateProps extends ViewProps {
  message: string;
  color?: string;
  containerStyles?: object;
  textStyles?: object;
  accessibilityLabel?: string;
}

function ErrorStateComponent({
  message,
  color,
  containerStyles,
  textStyles,
  accessibilityLabel,
  ...props
}: ErrorStateProps) {
  const colorScheme = useColorScheme();
  const textColor = color ?? Colors[colorScheme ?? 'light'].tint;

  return (
    <ThemedView
      style={[styles.container, containerStyles]}
      accessibilityRole="alert"
      aria-label={accessibilityLabel ?? message}
      accessibilityLiveRegion="polite"
      {...props}
    >
      <ThemedText style={[styles.errorText, { color: textColor }, textStyles]}>
        {message}
      </ThemedText>
    </ThemedView>
  );
}

export const ErrorState = memo(ErrorStateComponent);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  errorText: {
    textAlign: 'center',
    fontSize: Typography.sizes.base,
    fontFamily: Typography.families.regular,
  },
});
