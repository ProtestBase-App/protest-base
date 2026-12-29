import React, { ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { BorderRadius, Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { getThemeColors } from '@/utils/themeColors';
import { t } from '@/utils/i18n';

export interface ConfirmDialogShellProps {
  visible: boolean;
  title: string;
  message?: string;
  children?: ReactNode;
  dismissLabel: string;
  onDismiss: () => void;
  confirmLabel?: string;
  onConfirm?: () => void;
  destructive?: boolean;
  submitting?: boolean;
  testID?: string;
}

export default function ConfirmDialogShell({
  visible,
  title,
  message,
  children,
  dismissLabel,
  onDismiss,
  confirmLabel,
  onConfirm,
  destructive,
  submitting,
  testID,
}: ConfirmDialogShellProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  const handleDismiss = () => {
    if (submitting) return;
    onDismiss();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleDismiss}>
      <Pressable
        accessible={false}
        accessibilityRole="none"
        style={styles.scrim}
        onPress={handleDismiss}
      >
        <Pressable
          accessible={false}
          accessibilityRole="none"
          style={styles.cardWrapper}
          onPress={(e) => e.stopPropagation()}
        >
          <ThemedView style={[styles.card, { backgroundColor: themeColors.surfaceBackground }]}>
            <ThemedText style={styles.title}>{title}</ThemedText>
            {!!message && (
              <ThemedText style={[styles.message, { color: themeColors.subtleText }]}>
                {message}
              </ThemedText>
            )}

            {children}

            <View style={styles.buttonRow}>
              <TouchableOpacity
                testID={testID ? `${testID}-dismiss` : undefined}
                onPress={handleDismiss}
                disabled={submitting}
                style={[
                  styles.secondaryButton,
                  {
                    backgroundColor: themeColors.buttonSecondaryBackground,
                    borderColor: themeColors.cardBorder,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={dismissLabel}
                accessibilityHint={t('a11y.hints.closeDialog')}
              >
                <ThemedText style={styles.secondaryButtonText}>{dismissLabel}</ThemedText>
              </TouchableOpacity>

              {!!confirmLabel && !!onConfirm && (
                <TouchableOpacity
                  testID={testID ? `${testID}-confirm` : undefined}
                  onPress={onConfirm}
                  disabled={submitting}
                  style={[
                    styles.primaryButton,
                    { backgroundColor: destructive ? themeColors.destructive : themeColors.tint },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={confirmLabel}
                  accessibilityHint={message}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <ThemedText style={styles.primaryButtonText}>{confirmLabel}</ThemedText>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </ThemedView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  cardWrapper: {
    width: '100%',
    maxWidth: 420,
  },
  card: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
  },
  title: {
    fontFamily: Typography.families.bold,
    fontSize: Typography.sizes.lg,
    marginBottom: Spacing.sm,
  },
  message: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.sm,
    lineHeight: 20,
    marginBottom: Spacing.md,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  secondaryButton: {
    flex: 1,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.sm,
  },
  primaryButton: {
    flex: 1,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.sm,
    color: 'white',
  },
});
