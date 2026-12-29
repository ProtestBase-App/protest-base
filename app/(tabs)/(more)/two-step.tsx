import React, { useCallback, useEffect, useState } from 'react';
import { Alert, BackHandler, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useNavigation } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import MfaReauthStep from '@/components/auth/MfaReauthStep';
import { SetupView } from '@/components/auth/MfaEnrollmentStep';
import RecoveryCodesPanel from '@/components/auth/RecoveryCodesPanel';
import CustomButton from '@/components/CustomButton';
import FormField from '@/components/FormField';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { ErrorState } from '@/components/ui/ErrorState';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { LoadingState } from '@/components/ui/LoadingState';
import { PillButton } from '@/components/ui/PillButton';
import { BorderRadius, IconSizes, Spacing, Typography } from '@/constants/DesignTokens';
import { useGlobalContext } from '@/context/GlobalProvider';
import { usePasskeysEnabled, usePasskeysStandalone } from '@/context/VersionCheckProvider';
import { useColorScheme } from '@/hooks/useColorScheme';
import {
  confirmTotpSetup,
  getMfaOverview,
  getPasskeyRegistrationOptions,
  getReauthPasskeyOptions,
  reauthenticate,
  reauthenticateWithPasskey,
  regenerateRecoveryCodes,
  registerPasskey,
  removeMfaMethod,
  startTotpSetup,
} from '@/services/mfa.service';
import type {
  MfaCodeMethod,
  MfaFactorChange,
  MfaMethodView,
  MfaOverview,
  TotpSetup,
} from '@/types/mfa.types';
import type { PasskeyCreationOptions } from '@/types/passkey.types';
import { t } from '@/utils/i18n';
import { logger } from '@/utils/logger';
import { describeMfaFailure, type MfaFailure } from '@/utils/mfa';
import {
  createPasskey,
  deviceMaySupportPasskeys,
  getPasskeyAssertion,
  PasskeyError,
} from '@/utils/passkey';
import { getThemeColors } from '@/utils/themeColors';
import { openTotpSetupUri } from '@/utils/urlSafety';

type Action =
  | { kind: 'addTotp' }
  | { kind: 'addPasskey' }
  | { kind: 'remove'; method: MfaMethodView }
  | { kind: 'regenerate' };

type StepUpSource = 'password' | 'code' | 'passkey';

type Step =
  | { name: 'overview' }
  | { name: 'password'; action: Action }
  | { name: 'factor'; action: Action; password: string }
  | { name: 'totp'; setup: TotpSetup }
  | { name: 'passkey'; options: PasskeyCreationOptions }
  | { name: 'codes'; codes: string[]; notice: string };

function errorCode(error: unknown): string | null {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : null;
}

function methodTitle(method: MfaMethodView): string {
  if (method.label) return method.label;
  return method.type === 'totp' ? t('mfa.methodAuthenticator') : t('mfa.methodPasskey');
}

export default function TwoStepScreen() {
  const themeColors = getThemeColors(useColorScheme());
  const navigation = useNavigation();
  const { userLanguage } = useGlobalContext();
  const passkeysEnabled = usePasskeysEnabled();
  const passkeysStandalone = usePasskeysStandalone();
  const [overview, setOverview] = useState<MfaOverview | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [step, setStep] = useState<Step>({ name: 'overview' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [failure, setFailure] = useState<MfaFailure | null>(null);
  const [passkeyMessage, setPasskeyMessage] = useState<string | null>(null);
  const [passkeyTried, setPasskeyTried] = useState(false);
  const [today] = useState(() => new Date().toDateString());

  const [loadAttempt, setLoadAttempt] = useState(0);
  const load = useCallback(() => setLoadAttempt((attempt) => attempt + 1), []);

  useEffect(() => {
    let active = true;
    getMfaOverview().then(
      (next) => {
        if (!active) return;
        setOverview(next);
        setLoadFailed(false);
      },
      (error) => {
        if (!active) return;
        logger.warn('[TwoStep] Could not load the sign-in methods', { code: errorCode(error) });
        setLoadFailed(true);
      }
    );
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const locked = busy || step.name === 'codes';

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !locked, headerBackVisible: !locked });
  }, [locked, navigation]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (locked) return true;
      if (step.name !== 'overview') {
        setStep({ name: 'overview' });
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [locked, step.name]);

  const confirmed = overview?.methods.filter((method) => method.confirmed) ?? [];
  const hasTotp = confirmed.some((method) => method.type === 'totp');
  const hasPasskey = confirmed.some((method) => method.type === 'webauthn');
  const hasFactor = confirmed.length > 0;
  const canAddPasskey =
    passkeysEnabled && deviceMaySupportPasskeys() && (hasTotp || passkeysStandalone);

  const backToOverview = (message: string | null = null) => {
    setNotice(message);
    setStep({ name: 'overview' });
    load();
  };

  const afterChange = (change: MfaFactorChange, message: string) => {
    const text =
      change.otherSessionsRevoked > 0 ? `${message} ${t('mfa.noticeOtherSessions')}` : message;
    if (change.recoveryCodes?.length) {
      setStep({ name: 'codes', codes: change.recoveryCodes, notice: text });
    } else {
      backToOverview(text);
    }
  };

  const askPassword = (action: Action) => {
    setNotice(null);
    setPassword('');
    setPasswordError(null);
    setStep({ name: 'password', action });
  };

  const start = (action: Action) => {
    if (action.kind === 'remove') {
      Alert.alert(t('mfa.removeTitle'), t('mfa.removeMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('mfa.remove'), style: 'destructive', onPress: () => askPassword(action) },
      ]);
    } else if (action.kind === 'regenerate') {
      Alert.alert(t('mfa.regenerateTitle'), t('mfa.regenerateMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.continue'), onPress: () => askPassword(action) },
      ]);
    } else {
      askPassword(action);
    }
  };

  const createAndRegister = async (options: PasskeyCreationOptions) => {
    setBusy(true);
    setPasskeyMessage(null);
    try {
      const registration = await createPasskey(options);
      afterChange(await registerPasskey(registration), t('mfa.noticePasskeyAdded'));
    } catch (error) {
      if (error instanceof PasskeyError) {
        if (error.reason === 'alreadyExists') backToOverview(t('mfa.passkeyAlreadyOnPhone'));
        else if (error.reason === 'unsupported') backToOverview(t('mfa.passkeyCannotCreate'));
        else if (error.reason === 'failed') setPasskeyMessage(t('mfa.passkeyAddFailed'));
      } else {
        backToOverview(t('mfa.passkeyAddFailed'));
      }
    } finally {
      setBusy(false);
      setPasskeyTried(true);
    }
  };

  const runAction = async (action: Action, proof: string) => {
    if (action.kind === 'addTotp') {
      setFailure(null);
      setStep({ name: 'totp', setup: await startTotpSetup(proof) });
    } else if (action.kind === 'addPasskey') {
      let options: PasskeyCreationOptions;
      try {
        options = await getPasskeyRegistrationOptions(proof);
      } catch (error) {
        if (errorCode(error) !== 'MFA_AUTHENTICATOR_REQUIRED') throw error;
        setStep({ name: 'overview' });
        Alert.alert(t('mfa.authenticatorRequiredTitle'), t('mfa.authenticatorRequiredMessage'), [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('mfa.addAuthenticator'),
            onPress: () => void perform({ kind: 'addTotp' }, async () => proof, 'password'),
          },
        ]);
        return;
      }
      setPasskeyTried(false);
      setStep({ name: 'passkey', options });
      await createAndRegister(options);
    } else if (action.kind === 'remove') {
      const result = await removeMfaMethod(action.method.id, proof);
      afterChange({ otherSessionsRevoked: result.otherSessionsRevoked }, t('mfa.noticeRemoved'));
    } else {
      const codes = await regenerateRecoveryCodes(proof);
      setStep({ name: 'codes', codes, notice: t('mfa.noticeNewCodes') });
    }
  };

  const actionFailed = (error: unknown) => {
    const code = errorCode(error);
    if (code === 'MFA_LAST_FACTOR_REQUIRED') {
      Alert.alert(t('common.error'), t('mfa.lastFactorRequired'));
    } else if (code === 'MFA_LAST_AUTHENTICATOR_REQUIRED') {
      Alert.alert(t('common.error'), t('mfa.lastAuthenticatorRequired'));
    } else {
      const next = describeMfaFailure(error);
      const message =
        next.kind === 'network'
          ? t('errors.network')
          : next.kind === 'rateLimited'
            ? t('errors.rateLimit.message')
            : t('errors.unknownError');
      Alert.alert(t('common.error'), message);
    }
    backToOverview();
  };

  const stepUpFailed = (error: unknown, action: Action, entered: string, source: StepUpSource) => {
    const code = errorCode(error);
    if (error instanceof PasskeyError) {
      if (error.reason === 'noPasskey') setPasskeyMessage(t('mfa.passkeyNotOnDevice'));
      else if (error.reason === 'unsupported') setPasskeyMessage(t('mfa.passkeyUnsupported'));
      else if (error.reason === 'failed') setPasskeyMessage(t('mfa.passkeyFailed'));
      return;
    }
    if (code === 'INVALID_CREDENTIALS') {
      setPassword('');
      setPasswordError(t('account.incorrectPassword'));
      setStep({ name: 'password', action });
      return;
    }
    if (code === 'ACCOUNT_LOCKED') {
      setPasswordError(t('errors.rateLimit.accountLockedMessage'));
      setStep({ name: 'password', action });
      return;
    }
    if (code === 'MFA_CODE_REQUIRED') {
      setStep({ name: 'factor', action, password: entered });
      return;
    }
    const next = describeMfaFailure(error);
    if (source === 'password') {
      setPasswordError(
        next.kind === 'network'
          ? t('errors.network')
          : next.kind === 'rateLimited'
            ? t('errors.rateLimit.message')
            : t('errors.unknownError')
      );
    } else if (source === 'passkey' && next.kind === 'wrongCode' && next.attemptsRemaining !== 0) {
      setPasskeyMessage(t('mfa.passkeyRejected'));
    } else {
      setFailure(next.kind === 'restart' ? { kind: 'other', message: null } : next);
    }
  };

  const perform = async (
    action: Action,
    getProof: () => Promise<string>,
    source: StepUpSource,
    entered = ''
  ) => {
    setBusy(true);
    let proof: string;
    try {
      proof = await getProof();
    } catch (error) {
      stepUpFailed(error, action, entered, source);
      setBusy(false);
      return;
    }
    try {
      await runAction(action, proof);
    } catch (error) {
      actionFailed(error);
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = () => {
    if (step.name !== 'password' || busy) return;
    if (!password) {
      setPasswordError(t('account.passwordRequired'));
      return;
    }
    if (hasFactor) {
      setFailure(null);
      setPasskeyMessage(null);
      setStep({ name: 'factor', action: step.action, password });
      return;
    }
    void perform(step.action, () => reauthenticate(password), 'password', password);
  };

  const submitCode = (method: MfaCodeMethod, code: string) => {
    if (step.name !== 'factor' || busy) return;
    setFailure(null);
    void perform(
      step.action,
      () => reauthenticate(step.password, method, code),
      'code',
      step.password
    );
  };

  const submitPasskey = () => {
    if (step.name !== 'factor' || busy) return;
    setFailure(null);
    setPasskeyMessage(null);
    void perform(
      step.action,
      async () =>
        reauthenticateWithPasskey(
          step.password,
          await getPasskeyAssertion(await getReauthPasskeyOptions())
        ),
      'passkey',
      step.password
    );
  };

  const confirmTotp = async (_method: MfaCodeMethod, code: string) => {
    if (step.name !== 'totp' || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      afterChange(
        await confirmTotpSetup(step.setup.methodId, code),
        t('mfa.noticeAuthenticatorAdded')
      );
    } catch (error) {
      setFailure(describeMfaFailure(error));
    } finally {
      setBusy(false);
    }
  };

  const openAuthenticator = async () => {
    if (step.name !== 'totp') return;
    if (!(await openTotpSetupUri(step.setup.otpauthUri))) {
      Alert.alert(t('mfa.noAuthenticatorTitle'), t('mfa.noAuthenticatorMessage'));
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(userLanguage, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString(userLanguage, { hour: '2-digit', minute: '2-digit' });

  const dayOf = (iso: string) => new Date(iso).toDateString();

  const addedText = (method: MfaMethodView, methods: MfaMethodView[]) => {
    const sharesDay = methods.some(
      (other) =>
        other.id !== method.id &&
        other.type === method.type &&
        dayOf(other.createdAt) === dayOf(method.createdAt)
    );
    return sharesDay
      ? t('mfa.addedOnAt', {
          date: formatDate(method.createdAt),
          time: formatTime(method.createdAt),
        })
      : t('mfa.addedOn', { date: formatDate(method.createdAt) });
  };

  const lastUsedText = (method: MfaMethodView) => {
    if (!method.lastUsedAt) return t('mfa.notUsedYet');
    return dayOf(method.lastUsedAt) === today
      ? t('mfa.lastUsedToday', { time: formatTime(method.lastUsedAt) })
      : t('mfa.lastUsedOn', { date: formatDate(method.lastUsedAt) });
  };

  const renderOverview = () => {
    if (loadFailed) {
      return (
        <View>
          <ErrorState message={t('mfa.loadFailed')} />
          <PillButton
            label={t('common.tryAgain')}
            onPress={() => {
              setLoadFailed(false);
              load();
            }}
            variant="outline"
            style={styles.action}
            testID="two-step-retry"
          />
        </View>
      );
    }
    if (!overview) return <LoadingState testID="two-step-loading" />;

    return (
      <View>
        <ThemedText style={[styles.text, { color: themeColors.secondaryText }]}>
          {t('mfa.settingsIntro')}
        </ThemedText>
        {notice ? (
          <ThemedView
            style={[
              styles.notice,
              {
                backgroundColor: themeColors.highlightBackground,
                borderColor: themeColors.highlightBorder,
              },
            ]}
          >
            <ThemedText style={styles.text} testID="two-step-notice">
              {notice}
            </ThemedText>
          </ThemedView>
        ) : null}

        {hasFactor ? (
          <ThemedView
            style={[
              styles.list,
              { backgroundColor: themeColors.cardBackground, borderColor: themeColors.cardBorder },
            ]}
          >
            {confirmed.map((method, index) => {
              const added = addedText(method, confirmed);
              const details = [
                method.passkey
                  ? method.passkey.backedUp
                    ? t('mfa.passkeySynced')
                    : t('mfa.passkeyOneDevice')
                  : null,
                added,
              ].filter(Boolean);
              return (
                <View
                  key={method.id}
                  style={[
                    styles.row,
                    index > 0 && { borderTopWidth: 1, borderTopColor: themeColors.separator },
                  ]}
                  testID={`two-step-method-${method.id}`}
                >
                  <IconSymbol
                    name={method.type === 'totp' ? 'lock.shield' : 'key'}
                    size={IconSizes.md}
                    color={themeColors.tint}
                  />
                  <View style={styles.rowText}>
                    <ThemedText type="defaultSemiBold">{methodTitle(method)}</ThemedText>
                    <ThemedText style={[styles.detail, { color: themeColors.secondaryText }]}>
                      {details.join(' · ')}
                    </ThemedText>
                    <ThemedText
                      style={[styles.detail, { color: themeColors.secondaryText }]}
                      testID={`two-step-last-used-${method.id}`}
                    >
                      {lastUsedText(method)}
                    </ThemedText>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`${t('mfa.remove')} ${methodTitle(method)}, ${added}`}
                    accessibilityHint={t('a11y.hints.removeMethod')}
                    onPress={() => start({ kind: 'remove', method })}
                    style={styles.remove}
                    testID={`two-step-remove-${method.id}`}
                  >
                    <ThemedText style={[styles.removeText, { color: themeColors.destructive }]}>
                      {t('mfa.remove')}
                    </ThemedText>
                  </TouchableOpacity>
                </View>
              );
            })}
          </ThemedView>
        ) : (
          <ThemedText style={[styles.text, styles.off]}>{t('mfa.settingsOff')}</ThemedText>
        )}

        {hasFactor ? (
          <View style={styles.section}>
            <ThemedText type="defaultSemiBold">
              {t('mfa.recoveryCodesLeft', { count: overview.recoveryCodesRemaining })}
            </ThemedText>
            <PillButton
              label={t('mfa.newRecoveryCodes')}
              onPress={() => start({ kind: 'regenerate' })}
              variant="outline"
              leftIcon="clock.arrow.circlepath"
              style={styles.action}
              accessibilityHint={t('a11y.hints.newRecoveryCodes')}
              testID="two-step-new-codes"
            />
          </View>
        ) : null}

        <View style={styles.section}>
          <PillButton
            label={t('mfa.addAuthenticator')}
            onPress={() => start({ kind: 'addTotp' })}
            leftIcon="lock.shield"
            style={styles.action}
            accessibilityHint={t('a11y.hints.addAuthenticator')}
            testID="two-step-add-totp"
          />
          {canAddPasskey ? (
            <PillButton
              label={t('mfa.addPasskey')}
              onPress={() => start({ kind: 'addPasskey' })}
              variant="outline"
              leftIcon="key"
              style={styles.action}
              accessibilityHint={t('a11y.hints.addPasskey')}
              testID="two-step-add-passkey"
            />
          ) : null}
        </View>
      </View>
    );
  };

  const cancelLink = (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityHint={t('a11y.hints.cancelSetup')}
      onPress={() => setStep({ name: 'overview' })}
      disabled={busy}
      style={[styles.cancel, busy && styles.disabled]}
      testID="two-step-cancel"
    >
      <ThemedText style={[styles.cancelText, { color: themeColors.tint }]}>
        {t('common.cancel')}
      </ThemedText>
    </TouchableOpacity>
  );

  const renderStep = () => {
    switch (step.name) {
      case 'overview':
        return renderOverview();
      case 'password':
        return (
          <View>
            <ThemedText type="subtitleBold" accessibilityRole="header">
              {t('mfa.stepUpTitle')}
            </ThemedText>
            <ThemedText style={[styles.text, styles.intro, { color: themeColors.secondaryText }]}>
              {t('mfa.stepUpPasswordIntro')}
            </ThemedText>
            <FormField
              title={t('auth.password')}
              value={password}
              placeholder={t('auth.passwordPlaceholder')}
              handleChangeText={(text) => {
                setPassword(text);
                setPasswordError(null);
              }}
              isPassword
              maxLength={128}
              textContentType="password"
              autoComplete="current-password"
              errorText={passwordError ?? undefined}
              onSubmitEditing={submitPassword}
              testID="two-step-password"
            />
            <CustomButton
              title={t('common.continue')}
              handlePress={submitPassword}
              isLoading={busy}
              containerStyles={styles.action}
              testID="two-step-password-continue"
            />
            {cancelLink}
          </View>
        );
      case 'factor':
        return (
          <MfaReauthStep
            title={t('mfa.stepUpTitle')}
            intro={{
              totp: t('mfa.challengeIntro'),
              recovery: hasTotp ? t('mfa.recoveryIntro') : undefined,
            }}
            submitLabel={t('mfa.verify')}
            allowAuthenticator={hasTotp}
            passkey={
              hasPasskey && deviceMaySupportPasskeys()
                ? { onUse: submitPasskey, message: passkeyMessage }
                : undefined
            }
            submitting={busy}
            failure={failure}
            onSubmit={submitCode}
            onEdit={() => setFailure(null)}
            onCancel={() => setStep({ name: 'overview' })}
          />
        );
      case 'totp':
        return (
          <SetupView
            stage="setup"
            setup={step.setup}
            submitting={busy}
            failure={failure}
            onRetry={() => setStep({ name: 'overview' })}
            onOpenAuthenticator={() => void openAuthenticator()}
            onConfirm={confirmTotp}
            onEdit={() => setFailure(null)}
            onRestart={() => backToOverview()}
            themeColors={themeColors}
            title={t('mfa.addAuthenticatorTitle')}
            intro={t('mfa.addAuthenticatorIntro')}
            backLabel={t('common.cancel')}
            backHint={t('a11y.hints.cancelSetup')}
          />
        );
      case 'passkey':
        return (
          <View>
            <ThemedText type="subtitleBold" accessibilityRole="header">
              {t('mfa.addPasskeyTitle')}
            </ThemedText>
            <ThemedText style={[styles.text, styles.intro, { color: themeColors.secondaryText }]}>
              {t('mfa.addPasskeyIntro')}
            </ThemedText>
            {passkeyMessage ? (
              <ThemedText
                style={[styles.text, { color: themeColors.errorText }]}
                testID="two-step-passkey-message"
              >
                {passkeyMessage}
              </ThemedText>
            ) : null}
            <CustomButton
              title={passkeyTried ? t('common.tryAgain') : t('mfa.createPasskey')}
              handlePress={() => void createAndRegister(step.options)}
              isLoading={busy}
              containerStyles={styles.action}
              testID="two-step-passkey-retry"
            />
            {cancelLink}
          </View>
        );
      case 'codes':
        return (
          <RecoveryCodesPanel
            codes={step.codes}
            saving={false}
            onSaved={() => backToOverview(step.notice)}
          />
        );
    }
  };

  return (
    <ThemedView style={styles.wrapper}>
      <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
        <KeyboardAwareScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.container}
        >
          {renderStep()}
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  container: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xl + Spacing.bottomTabOffset,
  },
  text: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.sm,
    lineHeight: 20,
  },
  intro: {
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  notice: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginTop: Spacing.md,
  },
  list: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  rowText: {
    flex: 1,
  },
  detail: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.xs,
    marginTop: 2,
  },
  remove: {
    minHeight: 44,
    justifyContent: 'center',
  },
  removeText: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.sm,
  },
  off: {
    marginTop: Spacing.lg,
  },
  section: {
    marginTop: Spacing.xl,
  },
  action: {
    marginTop: Spacing.md,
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
