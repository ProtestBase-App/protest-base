import React, { memo, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

export const PIN_WIDTH = 36;
export const PIN_HEIGHT = 46;

export const PIN_TIP_Y = 17 + 15 * Math.SQRT2;

const TIP_OFFSET_FROM_CENTER = PIN_TIP_Y - PIN_HEIGHT / 2;
const SELECTED_SCALE = 1.3;

export interface MapEventPinProps {
  color: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  testID?: string;
  accessibilityHint?: string;
}

function MapEventPin({
  color,
  selected,
  onPress,
  accessibilityLabel,
  testID,
  accessibilityHint,
}: MapEventPinProps) {
  const progress = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(selected ? 1 : 0, {
      duration: 180,
      easing: Easing.bezier(0.34, 1.56, 0.64, 1),
    });
  }, [selected, progress]);

  const animatedStyle = useAnimatedStyle(() => {
    const scale = 1 + (SELECTED_SCALE - 1) * progress.value;
    return {
      transform: [{ translateY: -TIP_OFFSET_FROM_CENTER * (scale - 1) }, { scale }],
    };
  });

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      testID={testID}
      hitSlop={4}
    >
      <Animated.View style={[styles.footprint, animatedStyle]}>
        <View style={[styles.halo, selected && { backgroundColor: `${color}55` }]}>
          <View
            style={[
              styles.body,
              {
                backgroundColor: color,
                borderColor: selected ? '#FFFFFF' : 'rgba(255, 255, 255, 0.95)',
              },
            ]}
          >
            <View style={styles.core} />
          </View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  footprint: {
    width: PIN_WIDTH,
    height: PIN_HEIGHT,
    alignItems: 'center',
  },
  halo: {
    position: 'absolute',
    top: -1,
    width: 36,
    height: 36,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomLeftRadius: 0,
    transform: [{ rotate: '-45deg' }],
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    width: 30,
    height: 30,
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
    borderBottomRightRadius: 15,
    borderBottomLeftRadius: 0,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  core: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
  },
});

export default memo(MapEventPin);
