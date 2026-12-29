import React, { useState } from 'react';
import { AccessibilityInfo, Alert, StyleSheet } from 'react-native';
import CustomButton from '@/components/CustomButton';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useColorScheme } from '@/hooks/useColorScheme';
import { Spacing, Typography } from '@/constants/DesignTokens';
import { getPasskeySignInOptions, signInWithPasskey } from '@/services/mfa.service';
import type { User } from '@/types/auth.types';
import { t } from '@/utils/i18n';
import { describeMfaFailure } from '@/utils/mfa';
import { deviceMaySupportPasskeys, getPasskeyAssertion, PasskeyError } from '@/utils/passkey';
import { getThemeColors } from '@/utils/themeColors';

export interface PasskeySignInButtonProps {
  onSignedIn: (user: User) => void;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}

type Message = { text: string; tone: 'note' | 'error' };

export default function PasskeySignInButton({
  onSignedIn,
  disabled = false,
  onBusyChange,
}: PasskeySignInButtonProps) {
  const themeColors = getThemeColors(useColorScheme());
  const [busy, setBusy] = useState(false);
  const [unsupported, setUnsupported] = useState(() => !deviceMaySupportPasskeys());
  const [message, setMessage] = useState<Message | null>(null);

  const show = (text: string, tone: Message['tone']) => {
    setMessage({ text, tone });
    AccessibilityInfo.announceForAccessibility(text);
  };

  const failureText = (error: unknown): string => {
    const failure = describeMfaFailure(error);
    if (failure.kind === 'rateLimited') return t('errors.rateLimit.loginMessage');
    if (failure.kind === 'network') return t('errors.network');
    return t('auth.passkeyFailed');
  };

  const signIn = async () => {
    if (busy || disabled) return;
    setBusy(true);
    onBusyChange?.(true);
    setMessage(null);
    try {
      const { challengeId, options } = await getPasskeySignInOptions();
      const assertion = await getPasskeyAssertion(options);
      onSignedIn(await signInWithPasskey(challengeId, assertion));
    } catch (error) {
      if (error instanceof PasskeyError) {
        if (error.reason === 'unsupported') {
          setUnsupported(true);
          show(t('auth.passkeyUnsupported'), 'note');
        } else if (error.reason === 'noPasskey') {
          show(t('auth.passkeyNoneOnPhone'), 'note');
        } else if (error.reason === 'failed') {
          show(t('auth.passkeyFailed'), 'error');
        }
        return;
      }
      const code = (error as { code?: unknown } | null)?.code;
      if (code === 'ACCOUNT_DISABLED') {
        Alert.alert(t('session.accountDisabled'), t('auth.accountDisabledMessage'));
      } else if (code === 'PASSKEY_SIGN_IN_FAILED') {
        show(t('auth.passkeyNotRecognized'), 'error');
      } else {
        show(failureText(error), 'error');
      }
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };

  const messageView = message ? (
    <ThemedText
      style={[
        styles.message,
        { color: message.tone === 'error' ? themeColors.errorText : themeColors.secondaryText },
      ]}
      testID="passkey-sign-in-message"
    >
      {message.text}
    </ThemedText>
  ) : null;

  if (unsupported) {
    return message ? <ThemedView style={styles.container}>{messageView}</ThemedView> : null;
  }

  return (
    <ThemedView style={styles.container}>
      <CustomButton
        title={t('auth.signInWithPasskey')}
        handlePress={signIn}
        isLoading={busy || disabled}
        containerStyles={[
          styles.button,
          {
            backgroundColor: themeColors.buttonSecondaryBackground,
            borderColor: themeColors.buttonSecondaryBorder,
          },
        ]}
        textStyles={{ color: themeColors.text }}
        accessibilityHint={t('a11y.hints.signInWithPasskey')}
        testID="btn-sign-in-passkey"
      />
      {messageView}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.md,
  },
  button: {
    borderWidth: 1,
  },
  message: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.sm,
    lineHeight: 20,
    marginTop: Spacing.sm,
  },
});
