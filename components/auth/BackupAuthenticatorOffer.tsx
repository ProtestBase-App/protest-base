import React, { useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';
import CustomButton from '@/components/CustomButton';
import { SetupView } from '@/components/auth/MfaEnrollmentStep';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';
import { Spacing, Typography } from '@/constants/DesignTokens';
import { confirmTotpSetup, startTotpSetup } from '@/services/mfa.service';
import type { AddFactorProof, MfaCodeMethod, TotpSetup } from '@/types/mfa.types';
import { t } from '@/utils/i18n';
import { describeMfaFailure, type MfaFailure } from '@/utils/mfa';
import { getThemeColors } from '@/utils/themeColors';
import { openTotpSetupUri } from '@/utils/urlSafety';

export interface BackupAuthenticatorOfferProps {
  proof: AddFactorProof;
  reason: 'noPasskeyHere' | 'afterPasskey';
  onDone: () => void;
  onBusyChange?: (busy: boolean) => void;
}

export default function BackupAuthenticatorOffer({
  proof,
  reason,
  onDone,
  onBusyChange,
}: BackupAuthenticatorOfferProps) {
  const themeColors = getThemeColors(useColorScheme());
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MfaFailure | null>(null);

  const setBusyState = (next: boolean) => {
    setBusy(next);
    onBusyChange?.(next);
  };

  const later = () => {
    Alert.alert(t('mfa.backupOfferLaterTitle'), t('mfa.backupOfferLaterMessage'));
    onDone();
  };

  const accept = async () => {
    if (busy) return;
    if (Date.now() >= proof.expiresAt) {
      later();
      return;
    }
    setBusyState(true);
    try {
      setSetup(await startTotpSetup(proof.token));
    } catch (error) {
      const next = describeMfaFailure(error);
      if (next.kind === 'network') {
        Alert.alert(t('common.error'), t('errors.network'));
      } else {
        later();
      }
    } finally {
      setBusyState(false);
    }
  };

  const confirm = async (_method: MfaCodeMethod, code: string) => {
    if (!setup || busy) return;
    setBusyState(true);
    setFailure(null);
    try {
      await confirmTotpSetup(setup.methodId, code);
      Alert.alert(t('mfa.noticeAuthenticatorAdded'));
      onDone();
    } catch (error) {
      setFailure(describeMfaFailure(error));
    } finally {
      setBusyState(false);
    }
  };

  const openAuthenticator = async () => {
    if (!setup) return;
    if (!(await openTotpSetupUri(setup.otpauthUri))) {
      Alert.alert(t('mfa.noAuthenticatorTitle'), t('mfa.noAuthenticatorMessage'));
    }
  };

  if (setup) {
    return (
      <SetupView
        stage="setup"
        setup={setup}
        submitting={busy}
        failure={failure}
        onRetry={onDone}
        onOpenAuthenticator={() => void openAuthenticator()}
        onConfirm={confirm}
        onEdit={() => setFailure(null)}
        onRestart={later}
        themeColors={themeColors}
        title={t('mfa.addAuthenticatorTitle')}
        intro={t('mfa.addAuthenticatorIntro')}
        backLabel={t('mfa.backupOfferLater')}
        backHint={t('a11y.hints.backupOfferLater')}
      />
    );
  }

  return (
    <OfferView
      reason={reason}
      busy={busy}
      onAccept={() => void accept()}
      onLater={later}
      themeColors={themeColors}
    />
  );
}

interface OfferViewProps {
  reason: BackupAuthenticatorOfferProps['reason'];
  busy: boolean;
  onAccept: () => void;
  onLater: () => void;
  themeColors: ReturnType<typeof getThemeColors>;
}

function OfferView({ reason, busy, onAccept, onLater, themeColors }: OfferViewProps) {
  const headingRef = useOverlayFocus();

  return (
    <ThemedView style={styles.container}>
      <View ref={headingRef} accessible accessibilityRole="header" style={styles.heading}>
        <ThemedText type="title">{t('mfa.backupOfferTitle')}</ThemedText>
      </View>
      <ThemedText style={[styles.text, { color: themeColors.secondaryText }]}>
        {reason === 'noPasskeyHere'
          ? t('mfa.backupOfferNoPasskey')
          : t('mfa.backupOfferAfterPasskey')}
      </ThemedText>
      <CustomButton
        title={t('mfa.addAuthenticator')}
        handlePress={onAccept}
        isLoading={busy}
        containerStyles={styles.accept}
        accessibilityHint={t('a11y.hints.addAuthenticator')}
        testID="mfa-backup-accept"
      />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityHint={t('a11y.hints.backupOfferLater')}
        onPress={onLater}
        disabled={busy}
        style={[styles.later, busy && styles.disabled]}
        testID="mfa-backup-later"
      >
        <ThemedText style={[styles.laterText, { color: themeColors.tint }]}>
          {t('mfa.backupOfferLater')}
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
  text: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.sm,
    lineHeight: 20,
  },
  accept: {
    marginTop: Spacing.xl,
  },
  later: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  laterText: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.base,
  },
  disabled: {
    opacity: 0.5,
  },
});
