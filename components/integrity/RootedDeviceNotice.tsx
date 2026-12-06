import React from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import CustomButton from '@/components/CustomButton';
import { BorderRadius, IconSizes, Shadows, Spacing } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { getThemeColors } from '@/utils/themeColors';
import { t } from '@/utils/i18n';

export interface RootedDeviceNoticeProps {
  visible: boolean;
  onDismiss: () => void;
}

export function RootedDeviceNotice({
  visible,
  onDismiss,
}: RootedDeviceNoticeProps): React.ReactElement {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const isIos = Platform.OS === 'ios';
  const shadowStyle = isIos ? Shadows.modal.ios : Shadows.modal.android;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.overlay}>
        <ThemedView
          style={[styles.card, shadowStyle]}
          accessibilityViewIsModal
          testID="rooted-device-notice"
        >
          <Ionicons
            name="warning-outline"
            size={IconSizes['3xl']}
            color={themeColors.warning}
            aria-hidden
          />
          <ThemedText type="subtitleBold" style={styles.title} accessibilityRole="header">
            {isIos ? t('integrity.rooted.iosTitle') : t('integrity.rooted.androidTitle')}
          </ThemedText>
          <ThemedText style={[styles.message, { color: themeColors.secondaryText }]}>
            {isIos ? t('integrity.rooted.iosMessage') : t('integrity.rooted.androidMessage')}
          </ThemedText>
          <CustomButton
            title={t('integrity.rooted.dismissButton')}
            handlePress={onDismiss}
            containerStyles={styles.button}
            isLoading={false}
            accessibilityHint={t('a11y.hints.closeDialog')}
            testID="rooted-device-notice-dismiss"
          />
        </ThemedView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  card: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
  },
  title: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  message: {
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  button: {
    width: '100%',
  },
});
