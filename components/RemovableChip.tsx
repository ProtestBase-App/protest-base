import React, { memo, useCallback } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { useColorScheme } from '@/hooks/useColorScheme';
import * as Haptics from 'expo-haptics';

import { ThemedText } from '@/components/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Spacing, BorderRadius, Typography } from '@/constants/DesignTokens';
import { t } from '@/utils/i18n';
import { logger } from '@/utils/logger';

interface RemovableChipProps {
  label: string;
  value: string;
  onRemove: (value: string) => void;
  disabled?: boolean;
  accessibilityContext?: string;
}

const RemovableChipComponent: React.FC<RemovableChipProps> = ({
  label,
  value,
  onRemove,
  disabled = false,
  accessibilityContext,
}) => {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const handleRemove = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch((error: unknown) => {
      logger.debug('[RemovableChip] Haptic feedback failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    });
    onRemove(value);
  }, [onRemove, value]);

  const containerStyle = [
    styles.container,
    {
      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.03)',
      borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
    },
    disabled && styles.containerDisabled,
  ];

  const iconColor = isDark ? 'rgba(255, 255, 255, 0.6)' : 'rgba(0, 0, 0, 0.5)';

  return (
    <TouchableOpacity
      style={containerStyle}
      onPress={handleRemove}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Remove ${label} from ${accessibilityContext || 'selection'}`}
      accessibilityHint={t('a11y.hints.removeSelection')}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
    >
      <ThemedText style={styles.label} numberOfLines={1}>
        {label}
      </ThemedText>
      <IconSymbol name="xmark" size={16} color={iconColor} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  containerDisabled: {
    opacity: 0.5,
  },
  label: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.sm,
    flexShrink: 1,
  },
});

export const RemovableChip = memo(RemovableChipComponent);
export default RemovableChip;
