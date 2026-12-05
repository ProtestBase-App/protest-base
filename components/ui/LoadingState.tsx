import React, { memo } from 'react';
import { ActivityIndicator, ActivityIndicatorProps, StyleSheet, ViewStyle } from 'react-native';
import { ThemedView } from '@/components/ThemedView';
import { useColorScheme } from '@/hooks/useColorScheme';
import { Colors } from '@/constants/Colors';
import { BrandLoader } from '@/components/ui/loaders/BrandLoader';
import { PlacardLoader } from '@/components/ui/loaders/PlacardLoader';

export type LoadingVariant = 'spinner' | 'brand' | 'placard';

interface LoadingStateProps {
  variant?: LoadingVariant;
  color?: string;
  size?: ActivityIndicatorProps['size'];
  containerStyles?: ViewStyle | ViewStyle[];
  label?: string;
  scale?: number;
  testID?: string;
}

function LoadingStateComponent({
  variant = 'brand',
  color,
  size = 'large',
  containerStyles,
  label = 'Loading content',
  scale,
  testID,
}: LoadingStateProps) {
  const colorScheme = useColorScheme();
  const indicatorColor = color ?? Colors[colorScheme ?? 'light'].tint;

  const renderInner = () => {
    if (variant === 'brand') {
      return <BrandLoader color={color} size={scale ? 56 * scale : undefined} testID={testID} />;
    }
    if (variant === 'placard') {
      return <PlacardLoader scale={scale} testID={testID} />;
    }
    return <ActivityIndicator size={size} color={indicatorColor} />;
  };

  return (
    <ThemedView
      style={[styles.container, containerStyles]}
      accessibilityRole="progressbar"
      aria-label={label}
      accessibilityState={{ busy: true }}
      testID={variant === 'spinner' ? testID : undefined}
    >
      {renderInner()}
    </ThemedView>
  );
}

export const LoadingState = memo(LoadingStateComponent);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
