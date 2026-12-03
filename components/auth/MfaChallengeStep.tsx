import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, StyleSheet, TouchableOpacity, View } from 'react-native';
import CustomButton from '@/components/CustomButton';
import MfaCodeForm from '@/components/auth/MfaCodeForm';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';
import { Spacing, Typography } from '@/constants/DesignTokens';
import { getMfaPasskeyOptions, verifyMfaCode, verifyMfaPasskey } from '@/services/mfa.service';
import type { User } from '@/types/auth.types';
import type { MfaChallenge, MfaCodeMethod } from '@/types/mfa.types';
import { t } from '@/utils/i18n';
import {
  acceptsAuthenticatorCode,
  acceptsPasskey,
  describeMfaFailure,
  isMfaBlocked,
  isPasskeyGone,
  mfaFailureMessage,
  type MfaFailure,
} from '@/utils/mfa';
import { deviceMaySupportPasskeys, getPasskeyAssertion, PasskeyError } from '@/utils/passkey';
import { getThemeColors } from '@/utils/themeColors';

export interface MfaChallengeStepProps {
  challenge: MfaChallenge;
  onSignedIn: (result: { user: User; recoveryCodesRemaining?: number }) => void;
  /** Back to the password: the user chose to, or the challenge can't be answered any more. */
  onRestart: () => void;
  /** True while a code is being checked, when leaving would drop an answer on its way. */
  onBusyChange?: (busy: boolean) => void;
}

type PasskeyHidden = 'unsupported' | 'notOnDevice' | 'unavailable';

function hiddenNote(reason: PasskeyHidden): string {
  switch (reason) {
    case 'unsupported':
      return t('mfa.passkeyUnsupported');
    case 'notOnDevice':
      return t('mfa.passkeyNotOnDevice');
    case 'unavailable':
      return t('mfa.passkeyUnavailable');
  }
}

function rejectedMessage(attemptsRemaining: number | null): string {
  return attemptsRemaining === null
    ? t('mfa.passkeyRejected')
    : `${t('mfa.passkeyRejected')} ${t('mfa.attemptsLeft', { count: attemptsRemaining })}`;
}

/** The second step of a sign-in: a code from the authenticator app, or a recovery code. */
export default function MfaChallengeStep({
  challenge,
  onSignedIn,
  onRestart,
  onBusyChange,
}: MfaChallengeStepProps) {
  const themeColors = getThemeColors(useColorScheme());
  const headingRef = useOverlayFocus();
  const [expiresAt] = useState(() => Date.now() + challenge.expiresIn * 1000);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<MfaFailure | null>(null);
  const hasPasskey = acceptsPasskey(challenge.methods);
  const [passkeyHidden, setPasskeyHidden] = useState<PasskeyHidden | null>(() =>
    hasPasskey && !deviceMaySupportPasskeys() ? 'unsupported' : null
  );
  const [passkeyMessage, setPasskeyMessage] = useState<string | null>(null);
  const allowAuthenticator = acceptsAuthenticatorCode(challenge.methods);
  const offerPasskey = hasPasskey && passkeyHidden === null;

  const lockUntil = failure?.kind === 'locked' ? failure.until : null;
  useEffect(() => {
    if (lockUntil === null) return;
    const timeoutId = setTimeout(
      () => setFailure((current) => (current?.kind === 'locked' ? null : current)),
      Math.max(0, lockUntil - Date.now())
    );
    return () => clearTimeout(timeoutId);
  }, [lockUntil]);

  const expire = () => {
    Alert.alert(t('mfa.expiredTitle'), t('mfa.expiredMessage'));
    onRestart();
  };

  const begin = (): boolean => {
    if (Date.now() >= expiresAt) {
      expire();
      return false;
    }
    setSubmitting(true);
    onBusyChange?.(true);
    setFailure(null);
    setPasskeyMessage(null);
    return true;
  };

  const finish = () => {
    setSubmitting(false);
    onBusyChange?.(false);
  };

  const handleRestart = (next: MfaFailure): boolean => {
    if (next.kind !== 'restart') return false;
    if (next.reason === 'disabled') {
      Alert.alert(t('session.accountDisabled'), t('auth.accountDisabledMessage'));
      onRestart();
    } else {
      expire();
    }
    return true;
  };

  const submit = async (method: MfaCodeMethod, code: string) => {
    if (!begin()) return;
    try {
      onSignedIn(await verifyMfaCode(challenge.challengeId, method, code));
    } catch (error) {
      const next = describeMfaFailure(error);
      if (!handleRestart(next)) setFailure(next);
    } finally {
      finish();
    }
  };

  const showPasskeyMessage = (message: string) => {
    setPasskeyMessage(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  const hidePasskey = (reason: PasskeyHidden) => {
    setPasskeyHidden(reason);
    AccessibilityInfo.announceForAccessibility(hiddenNote(reason));
  };

  const answerWithPasskey = async () => {
    if (submitting || !begin()) return;
    try {
      const options = await getMfaPasskeyOptions(challenge.challengeId);
      const assertion = await getPasskeyAssertion(options);
      onSignedIn(await verifyMfaPasskey(challenge.challengeId, assertion));
    } catch (error) {
      if (error instanceof PasskeyError) {
        if (error.reason === 'unsupported') hidePasskey('unsupported');
        else if (error.reason === 'noPasskey') hidePasskey('notOnDevice');
        else if (error.reason === 'failed') showPasskeyMessage(t('mfa.passkeyFailed'));
        return;
      }
      if (isPasskeyGone(error)) {
        hidePasskey('unavailable');
        return;
      }
      const next = describeMfaFailure(error);
      if (handleRestart(next)) return;
      if (isMfaBlocked(next)) {
        setFailure(next);
        return;
      }
      showPasskeyMessage(
        next.kind === 'wrongCode'
          ? rejectedMessage(next.attemptsRemaining)
          : (mfaFailureMessage(next, Date.now()) ?? t('mfa.passkeyFailed'))
      );
    } finally {
      finish();
    }
  };

  return (
    <ThemedView style={styles.container}>
      <View ref={headingRef} accessible accessibilityRole="header" style={styles.heading}>
        <ThemedText type="title">{t('mfa.challengeTitle')}</ThemedText>
      </View>
      {offerPasskey ? (
        <View style={styles.passkey}>
          <CustomButton
            title={t('mfa.usePasskey')}
            handlePress={answerWithPasskey}
            isLoading={submitting}
            disabled={isMfaBlocked(failure)}
            accessibilityHint={t('a11y.hints.usePasskey')}
            testID="mfa-challenge-passkey"
          />
          {passkeyMessage ? (
            <ThemedText
              style={[styles.passkeyMessage, { color: themeColors.errorText }]}
              testID="mfa-challenge-passkey-message"
            >
              {passkeyMessage}
            </ThemedText>
          ) : null}
          <ThemedText style={[styles.or, { color: themeColors.secondaryText }]}>
            {t('mfa.orEnterCode')}
          </ThemedText>
        </View>
      ) : null}
      {passkeyHidden ? (
        <ThemedText
          style={[styles.note, { color: themeColors.secondaryText }]}
          testID="mfa-challenge-passkey-note"
        >
          {hiddenNote(passkeyHidden)}
        </ThemedText>
      ) : null}
      <MfaCodeForm
        allowAuthenticator={allowAuthenticator}
        allowRecovery
        intro={{
          totp: t('mfa.challengeIntro'),
          recovery: allowAuthenticator ? t('mfa.recoveryIntro') : undefined,
        }}
        submitLabel={t('mfa.verify')}
        submitting={submitting}
        failure={failure}
        onSubmit={submit}
        onEdit={() => setFailure(null)}
        autoSubmit
        testID="mfa-challenge"
      />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityHint={t('a11y.hints.backToSignIn')}
        onPress={onRestart}
        disabled={submitting}
        style={[styles.back, submitting && styles.disabled]}
        testID="mfa-back-to-sign-in"
      >
        <ThemedText style={[styles.backText, { color: themeColors.tint }]}>
          {t('mfa.backToSignIn')}
        </ThemedText>
      </TouchableOpacity>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingTop: Spacing.sm,
  },
  heading: {
    marginBottom: Spacing.md,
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
  note: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.sm,
    lineHeight: 20,
    marginBottom: Spacing.md,
  },
  back: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  backText: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.base,
  },
  disabled: {
    opacity: 0.5,
  },
});
