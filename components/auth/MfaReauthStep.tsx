import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import MfaCodeForm from '@/components/auth/MfaCodeForm';
import CustomButton from '@/components/CustomButton';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';
import { Spacing, Typography } from '@/constants/DesignTokens';
import type { MfaCodeMethod } from '@/types/mfa.types';
import { t } from '@/utils/i18n';
import type { MfaFailure } from '@/utils/mfa';
import { getThemeColors } from '@/utils/themeColors';

export interface MfaReauthPasskey {
  onUse: () => void;
  message: string | null;
}

export interface MfaReauthStepProps {
  submitting: boolean;
  failure: MfaFailure | null;
  onSubmit: (method: MfaCodeMethod, code: string) => void;
  onEdit: () => void;
  onCancel: () => void;
  title?: string;
  intro?: Partial<Record<MfaCodeMethod, string>>;
  submitLabel?: string;
  allowAuthenticator?: boolean;
  passkey?: MfaReauthPasskey;
}

/** The second factor a sensitive action asks for after the password (deleting the account). */
export default function MfaReauthStep({
  submitting,
  failure,
  onSubmit,
  onEdit,
  onCancel,
  title = t('mfa.reauthTitle'),
  intro = { totp: t('mfa.reauthIntro'), recovery: t('mfa.reauthRecoveryIntro') },
  submitLabel = t('account.confirmButton'),
  allowAuthenticator = true,
  passkey,
}: MfaReauthStepProps) {
  const themeColors = getThemeColors(useColorScheme());
  const headingRef = useOverlayFocus();

  return (
    <ThemedView style={styles.container}>
      <View ref={headingRef} accessible accessibilityRole="header" style={styles.heading}>
        <ThemedText type="subtitleBold">{title}</ThemedText>
      </View>
      {passkey ? (
        <View style={styles.passkey}>
          <CustomButton
            title={t('mfa.usePasskey')}
            handlePress={passkey.onUse}
            isLoading={submitting}
            accessibilityHint={t('a11y.hints.usePasskey')}
            testID="mfa-reauth-passkey"
          />
          {passkey.message ? (
            <ThemedText
              style={[styles.passkeyMessage, { color: themeColors.errorText }]}
              testID="mfa-reauth-passkey-message"
            >
              {passkey.message}
            </ThemedText>
          ) : null}
          <ThemedText style={[styles.or, { color: themeColors.secondaryText }]}>
            {t('mfa.orEnterCode')}
          </ThemedText>
        </View>
      ) : null}
      <MfaCodeForm
        allowAuthenticator={allowAuthenticator}
        allowRecovery
        intro={intro}
        submitLabel={submitLabel}
        submitting={submitting}
        failure={failure}
        onSubmit={onSubmit}
        onEdit={onEdit}
        testID="mfa-reauth"
      />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityHint={t('a11y.hints.cancelCodeStep')}
        onPress={onCancel}
        disabled={submitting}
        style={[styles.cancel, submitting && styles.disabled]}
        testID="mfa-reauth-cancel"
      >
        <ThemedText style={[styles.cancelText, { color: themeColors.tint }]}>
          {t('common.cancel')}
        </ThemedText>
      </TouchableOpacity>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginTop: Spacing.lg,
  },
  heading: {
    marginBottom: Spacing.sm,
  },
  passkey: {
    marginBottom: Spacing.sm,
  },
  passkeyMessage: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.sm,
    lineHeight: 20,
    marginTop: Spacing.sm,
  },
  or: {
    fontFamily: Typography.families.medium,
    fontSize: Typography.sizes.sm,
    textAlign: 'center',
    marginTop: Spacing.lg,
  },
  cancel: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  cancelText: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.base,
  },
  disabled: {
    opacity: 0.5,
  },
});
