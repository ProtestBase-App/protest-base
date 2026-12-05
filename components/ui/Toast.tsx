import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';

import { ThemedText } from '@/components/ThemedText';
import { IconSymbol, IconSymbolName } from '@/components/ui/IconSymbol';
import { BorderRadius, Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { getThemeColors } from '@/utils/themeColors';

export interface ToastAction {
  label: string;
  hint?: string;
  onPress: () => void;
}

export interface ToastProps {
  visible: boolean;
  title: string;
  helper?: string;
  icon?: IconSymbolName;
  iconColor?: string;
  action?: ToastAction;
  durationMs?: number;
  onTimeout?: () => void;
  bottom?: number;
  testID?: string;
}

export function Toast({
  visible,
  title,
  helper,
  icon,
  iconColor,
  action,
  durationMs,
  onTimeout,
  bottom = 112,
  testID,
}: ToastProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const isDark = colorScheme === 'dark';

  const onTimeoutRef = React.useRef(onTimeout);
  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  });

  useEffect(() => {
    if (!visible || !durationMs) return;
    const id = setTimeout(() => onTimeoutRef.current?.(), durationMs);
    return () => clearTimeout(id);
  }, [visible, durationMs, title]);

  const progress = useSharedValue(1);
  useEffect(() => {
    if (!visible || !durationMs) return;
    progress.value = 1;
    progress.value = withTiming(0, { duration: durationMs, easing: Easing.linear });
  }, [visible, durationMs, title, progress]);

  const progressStyle = useAnimatedStyle(() => ({
    width: `${Math.max(progress.value, 0) * 100}%`,
  }));

  if (!visible) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(140)}
      style={[
        styles.container,
        {
          bottom,
          borderColor: themeColors.cardBorder,
          shadowOpacity: isDark ? 0.45 : 0.16,
        },
      ]}
      testID={testID}
      accessibilityLiveRegion="polite"
    >
      <BlurView
        intensity={22}
        tint={isDark ? 'dark' : 'light'}
        style={[
          styles.blur,
          { backgroundColor: isDark ? 'rgba(37,37,55,0.96)' : 'rgba(255,255,255,0.96)' },
        ]}
      >
        {icon && (
          <IconSymbol name={icon} size={19} color={iconColor ?? themeColors.secondaryText} />
        )}

        <View style={styles.copy}>
          <ThemedText style={styles.title} numberOfLines={1}>
            {title}
          </ThemedText>
          {!!helper && (
            <ThemedText style={[styles.helper, { color: themeColors.secondaryText }]}>
              {helper}
            </ThemedText>
          )}
        </View>

        {action && (
          <Pressable
            onPress={action.onPress}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            accessibilityHint={action.hint}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            testID={testID ? `${testID}-action` : undefined}
          >
            <ThemedText style={[styles.actionLabel, { color: themeColors.tint }]}>
              {action.label.toUpperCase()}
            </ThemedText>
          </Pressable>
        )}
      </BlurView>

      {!!durationMs && (
        <View style={styles.progressTrack}>
          <Animated.View
            style={[styles.progressFill, { backgroundColor: themeColors.tint }, progressStyle]}
          />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: Spacing.xl - 4,
    right: Spacing.xl - 4,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  blur: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 12.5,
    fontFamily: Typography.families.semiBold,
    lineHeight: 17,
  },
  helper: {
    fontSize: 11,
    fontFamily: Typography.families.regular,
    lineHeight: 15,
  },
  actionLabel: {
    fontSize: 13,
    fontFamily: Typography.families.bold,
    letterSpacing: 0.3,
  },
  progressTrack: {
    height: 2,
    width: '100%',
  },
  progressFill: {
    height: 2,
  },
});

export default Toast;
