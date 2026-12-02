import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  StyleSheet,
  Image,
  Alert,
  BackHandler,
  TouchableOpacity,
  Modal,
  TextInput,
  type TextInputInstance,
} from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useAutofillRemountKey } from '@/hooks/useAutofillRemountKey';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import FormField from '@/components/FormField';
import CustomButton from '@/components/CustomButton';
import BackupAuthenticatorOffer from '@/components/auth/BackupAuthenticatorOffer';
import MfaChallengeStep from '@/components/auth/MfaChallengeStep';
import MfaEnrollmentStep from '@/components/auth/MfaEnrollmentStep';
import PasskeySignInButton from '@/components/auth/PasskeySignInButton';
import { BrandLoader } from '@/components/ui/loaders/BrandLoader';
import { useGlobalContext } from '@/context/GlobalProvider';
import { usePasskeySignInEnabled } from '@/context/VersionCheckProvider';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { forgotPassword, login } from '@/services/auth.service';
import {
  clearPendingEnrollment,
  loadPendingEnrollment,
  savePendingEnrollment,
} from '@/services/mfa.service';
import type { User } from '@/types/auth.types';
import type { AddFactorProof, MfaSecondStep, MfaSignInResult } from '@/types/mfa.types';
import { acceptsAuthenticatorCode, secondStepFromError } from '@/utils/mfa';
import { ExternalLink } from '@/components/ExternalLink';
import { Colors } from '@/constants/Colors';
import { Routes, SIGN_IN_RETURN_TO_MORE } from '@/constants/Routes';
import { ExternalLinks } from '@/constants/ExternalLinks';
import { isValidEmail, getEmailValidationError } from '@/utils/validation';
import { t } from '@/utils/i18n';
import { getThemeColors } from '@/utils/themeColors';
import { Typography, Spacing, BorderRadius, IconSizes } from '@/constants/DesignTokens';

const MODAL_FADE_ANIMATION_DURATION = 300; // ms — must match the modal's fade animation
const INPUT_FOCUS_DELAY = 100; // ms
// Room kept between a focused field and the keyboard, so the Sign In button
// under the password field stays reachable while typing.
const KEYBOARD_BOTTOM_OFFSET = 112;

// Escalating cooldown between failed attempts, indexed by attempt count. This is
// client-side only: it smooths repeat-tapping from the app itself and does not
// (and cannot) stop direct-API abuse, which is enforced server-side.
const COOLDOWN_SCHEDULE_MS = [2_000, 5_000, 15_000, 30_000, 60_000];
const COOLDOWN_TICK_INTERVAL_MS = 1_000;
// After this many failed sign-ins, surface a "reset your password?" nudge so a
// confused legitimate user is routed to recovery instead of retrying a forgotten
// password.
const NUDGE_AFTER_FAILURES = 2;
// After a recovery code, warn when this few are left.
const LOW_RECOVERY_CODES = 2;

export default function SignIn() {
  const { setUser, setIsLogged } = useGlobalContext();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const navigation = useNavigation();
  const [secondStep, setSecondStep] = useState<MfaSecondStep | null>(null);
  // While new recovery codes are on screen, nothing may leave it.
  const [leaveBlocked, setLeaveBlocked] = useState(false);
  // While a code is being checked, leaving would drop the answer.
  const [stepBusy, setStepBusy] = useState(false);
  const [backup, setBackup] = useState<{
    user: User;
    proof: AddFactorProof;
    reason: 'noPasskeyHere' | 'afterPasskey';
    lowCodesWarning: string | null;
  } | null>(null);
  const holdStep = leaveBlocked || stepBusy || backup !== null;
  const [modalVisible, setModalVisible] = useState(false);
  const [modalMode, setModalMode] = useState<'forgot' | 'firstTime'>('forgot');
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const autofillKey = useAutofillRemountKey();
  const logoSource =
    colorScheme === 'dark'
      ? require('@/assets/images/auth-icon-dark.png')
      : require('@/assets/images/auth-icon-light.png');
  const [isSubmitting, setSubmitting] = useState(false);
  const passkeySignInEnabled = usePasskeySignInEnabled();
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [canSubmit, setCanSubmit] = useState(false);
  const [form, setForm] = useState({
    email: '',
    password: '',
  });
  const [emptyFields, setEmptyFields] = useState({
    email: false,
    password: false,
  });
  const [emailResetPassword, setEmailResetPassword] = useState('');
  const [canResetPassword, setCanResetPassword] = useState(false);
  const [isSubmittingReset, setIsSubmittingReset] = useState(false);
  const [resetEmailError, setResetEmailError] = useState('');
  const [resetPasswordStatus, setResetPasswordStatus] = useState<'idle' | 'success' | 'error'>(
    'idle'
  );
  const [resetPasswordMessage, setResetPasswordMessage] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const emailInputRef = useRef<TextInputInstance>(null);
  const onboardingFormUrl = ExternalLinks.ONBOARDING_FORM;

  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownEndTime, setCooldownEndTime] = useState<number | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);

  const [resetFailedAttempts, setResetFailedAttempts] = useState(0);
  const [resetCooldownEndTime, setResetCooldownEndTime] = useState<number | null>(null);
  const [resetCooldownRemaining, setResetCooldownRemaining] = useState(0);

  const handleBackPress = () => {
    router.back();
  };

  const handleLoginEmailChange = (text: string) => {
    setForm((prev) => ({ ...prev, email: text }));
    setCanSubmit(isValidEmail(text));
  };

  useEffect(() => {
    if (cooldownEndTime === null) {
      setCooldownRemaining(0);
      return;
    }
    const tick = () => {
      const remaining = Math.ceil((cooldownEndTime - Date.now()) / 1000);
      if (remaining <= 0) {
        setCooldownRemaining(0);
        setCooldownEndTime(null);
      } else {
        setCooldownRemaining(remaining);
      }
    };
    tick();
    const intervalId = setInterval(tick, COOLDOWN_TICK_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [cooldownEndTime]);

  useEffect(() => {
    if (resetCooldownEndTime === null) {
      setResetCooldownRemaining(0);
      return;
    }
    const tick = () => {
      const remaining = Math.ceil((resetCooldownEndTime - Date.now()) / 1000);
      if (remaining <= 0) {
        setResetCooldownRemaining(0);
        setResetCooldownEndTime(null);
      } else {
        setResetCooldownRemaining(remaining);
      }
    };
    tick();
    const intervalId = setInterval(tick, COOLDOWN_TICK_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [resetCooldownEndTime]);

  const applyCooldown = useCallback((attempts: number): number => {
    const index = Math.min(Math.max(attempts - 1, 0), COOLDOWN_SCHEDULE_MS.length - 1);
    return Date.now() + COOLDOWN_SCHEDULE_MS[index];
  }, []);

  const restartSignIn = useCallback(() => {
    setSecondStep(null);
    setLeaveBlocked(false);
    setStepBusy(false);
    void clearPendingEnrollment();
  }, []);

  // Leaving the screen (the iOS swipe back) ends an unfinished setup, so the next sign-in on
  // this phone doesn't open it. A system kill sends no event and keeps it to resume.
  useEffect(() => {
    const unsubscribe = navigation.addListener('removed', () => {
      void clearPendingEnrollment();
    });
    // The event comes after this screen's effects are cleaned up.
    return () => queueMicrotask(unsubscribe);
  }, [navigation]);

  // A setup the system interrupted (the app was closed while the user was in their
  // authenticator app) picks up where it was, with the same key.
  useEffect(() => {
    let active = true;
    void loadPendingEnrollment().then((enrollment) => {
      if (active && enrollment) {
        setSecondStep((current) => current ?? { kind: 'enroll', enrollment });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Android back on a second step returns to the password, and does nothing over new recovery
  // codes or while a code is being checked.
  useEffect(() => {
    if (!secondStep) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!holdStep) restartSignIn();
      return true;
    });
    return () => subscription.remove();
  }, [secondStep, holdStep, restartSignIn]);

  // The iOS swipe back belongs to the root stack's (auth) screen, one level up.
  useEffect(() => {
    if (!holdStep) return;
    const parent = navigation.getParent();
    parent?.setOptions({ gestureEnabled: false });
    return () => parent?.setOptions({ gestureEnabled: true });
  }, [holdStep, navigation]);

  const completeSignIn = (user: User) => {
    setFailedAttempts(0);
    void clearPendingEnrollment();
    setUser(user);
    setIsLogged(true);

    // Event counts are refreshed by UserOrganizationsProvider once the
    // user's organizations finish loading.

    if (returnTo === SIGN_IN_RETURN_TO_MORE && router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(Routes.EXPLORE);
  };

  const handleSecondStepSignedIn = ({
    user,
    recoveryCodesRemaining,
    addFactorProof,
  }: MfaSignInResult) => {
    // Read before completeSignIn: an account without an authenticator has only these codes here.
    const passkeyOnly =
      secondStep?.kind === 'challenge' && !acceptsAuthenticatorCode(secondStep.challenge.methods);
    const lowCodesWarning =
      recoveryCodesRemaining !== undefined && recoveryCodesRemaining <= LOW_RECOVERY_CODES
        ? passkeyOnly
          ? t('mfa.recoveryCodesLowPasskey', { count: recoveryCodesRemaining })
          : t('mfa.recoveryCodesLow', { count: recoveryCodesRemaining })
        : null;
    if (passkeyOnly && recoveryCodesRemaining !== undefined && addFactorProof) {
      setBackup({ user, proof: addFactorProof, reason: 'noPasskeyHere', lowCodesWarning });
      return;
    }
    completeSignIn(user);
    if (recoveryCodesRemaining !== undefined && !passkeyOnly) {
      Alert.alert(
        lowCodesWarning ? t('mfa.recoveryCodesLowTitle') : t('mfa.recoveryCodeUsedTitle'),
        lowCodesWarning ?? t('mfa.recoveryCodeUsed', { count: recoveryCodesRemaining }),
        [
          { text: t('mfa.backupOfferLater'), style: 'cancel' },
          { text: t('mfa.settingsTitle'), onPress: () => router.push(Routes.TWO_STEP) },
        ]
      );
    } else if (lowCodesWarning) {
      Alert.alert(t('mfa.recoveryCodesLowTitle'), lowCodesWarning);
    }
  };

  const handleEnrolled = (user: User, proof?: AddFactorProof) => {
    if (proof) {
      setBackup({ user, proof, reason: 'afterPasskey', lowCodesWarning: null });
      return;
    }
    completeSignIn(user);
  };

  const finishBackup = () => {
    if (!backup) return;
    const { user, lowCodesWarning } = backup;
    setBackup(null);
    completeSignIn(user);
    if (lowCodesWarning) Alert.alert(t('mfa.recoveryCodesLowTitle'), lowCodesWarning);
  };

  const submit = async () => {
    if (cooldownEndTime !== null && Date.now() < cooldownEndTime) return;

    const newEmptyFields = {
      email: form.email === '',
      password: form.password === '',
    };

    setEmptyFields(newEmptyFields);

    if (newEmptyFields.email || newEmptyFields.password) {
      Alert.alert(t('common.error'), t('auth.fillAllFields'));
      return;
    }

    setSubmitting(true);

    try {
      const session = await login(form.email.trim(), form.password);

      if (session && session.$id) {
        completeSignIn(session);
      } else {
        return;
      }
    } catch (error) {
      const step = secondStepFromError(error);
      if (step) {
        // The password was right: no cooldown, and the second step doesn't need it again.
        setFailedAttempts(0);
        setCooldownEndTime(null);
        setForm((prev) => ({ ...prev, password: '' }));
        if (step.kind === 'enroll') void savePendingEnrollment(step.enrollment);
        setSecondStep(step);
        return;
      }

      const errorCode = (error as { code?: string })?.code;

      // A disabled account is not a wrong password: no cooldown, no reset-password nudge.
      if (errorCode === 'ACCOUNT_DISABLED') {
        Alert.alert(t('session.accountDisabled'), t('auth.accountDisabledMessage'));
        return;
      }

      const newAttempts = failedAttempts + 1;
      setFailedAttempts(newAttempts);
      setCooldownEndTime(applyCooldown(newAttempts));

      const isRateLimitError =
        errorCode === 'RATE_LIMIT_EXCEEDED' ||
        (error as { isRateLimited?: boolean })?.isRateLimited;

      // Account lockout carries its own message. It also sets isRateLimited, so
      // it must be handled before the generic rate-limit branch.
      if (errorCode === 'ACCOUNT_LOCKED') {
        Alert.alert(t('errors.rateLimit.title'), t('errors.rateLimit.accountLockedMessage'));
      } else if (isRateLimitError) {
        Alert.alert(t('errors.rateLimit.title'), t('errors.rateLimit.loginMessage'));
      } else {
        Alert.alert(t('common.error'), (error as Error).message || t('errors.unknownError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetEmailChange = (text: string) => {
    setEmailResetPassword(text);
    if (text.trim()) {
      setCanResetPassword(isValidEmail(text));
      const errorMessage = getEmailValidationError(text);
      setResetEmailError(errorMessage || '');
    } else {
      setCanResetPassword(false);
      setResetEmailError('');
    }
  };

  const handleResetPassword = async () => {
    if (resetCooldownEndTime !== null && Date.now() < resetCooldownEndTime) return;

    const email = emailResetPassword.trim();

    setIsSubmittingReset(true);
    setResetPasswordStatus('idle');

    try {
      // forgotPassword throws on error and returns { success, data, message? } on success.
      const response = await forgotPassword(email);

      const successMessage = response.message || t('auth.resetPasswordSuccess');

      setResetFailedAttempts(0);
      setResetPasswordStatus('success');
      setResetPasswordMessage(successMessage);
    } catch (error: any) {
      const newAttempts = resetFailedAttempts + 1;
      setResetFailedAttempts(newAttempts);
      setResetCooldownEndTime(applyCooldown(newAttempts));

      const errorMessage = error.message || t('auth.resetPasswordError');

      setResetPasswordStatus('error');

      // Don't reveal whether the email exists — this prevents account enumeration.
      if (error.code === 'RATE_LIMIT_EXCEEDED' || error.isRateLimited) {
        setResetPasswordMessage(t('errors.rateLimit.forgotPasswordMessage'));
      } else if (
        errorMessage.toLowerCase().includes('network') ||
        errorMessage.toLowerCase().includes('timeout')
      ) {
        setResetPasswordMessage(t('errors.network'));
      } else {
        setResetPasswordMessage(errorMessage);
      }
    } finally {
      setIsSubmittingReset(false);
    }
  };

  const handleCloseModal = () => {
    setModalVisible(false);
    // Wait for the fade animation before resetting state so the form doesn't
    // flash briefly while the modal is closing.
    setTimeout(() => {
      setEmailResetPassword('');
      setResetEmailError('');
      setResetPasswordStatus('idle');
      setResetPasswordMessage('');
      setIsFocused(false);
      setResetFailedAttempts(0);
      setResetCooldownEndTime(null);
    }, MODAL_FADE_ANIMATION_DURATION);
  };

  const handleOpenModal = (mode: 'forgot' | 'firstTime' = 'forgot') => {
    setModalMode(mode);
    setModalVisible(true);
    // Delay focus until the modal has rendered.
    setTimeout(() => {
      emailInputRef.current?.focus();
    }, INPUT_FOCUS_DELAY);
  };

  if (isSubmitting) {
    return (
      <ThemedView style={styles.splashContainer}>
        <BrandLoader />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.wrapper}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAwareScrollView
          bottomOffset={KEYBOARD_BOTTOM_OFFSET}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          <ThemedView style={styles.container}>
            <ThemedView style={styles.logoContainer}>
              {secondStep ? null : (
                <TouchableOpacity
                  onPress={handleBackPress}
                  style={styles.iconContainer}
                  accessibilityLabel="Go back"
                  accessibilityHint={t('a11y.hints.goBack')}
                  accessibilityRole="button"
                >
                  <IconSymbol name="arrow.backward" size={24} color={themeColors.text} />
                </TouchableOpacity>
              )}
              <Image accessibilityIgnoresInvertColors source={logoSource} style={styles.logo} />
            </ThemedView>
            {backup ? (
              <BackupAuthenticatorOffer
                proof={backup.proof}
                reason={backup.reason}
                onDone={finishBackup}
                onBusyChange={setStepBusy}
              />
            ) : secondStep?.kind === 'challenge' ? (
              <MfaChallengeStep
                key={secondStep.challenge.challengeId}
                challenge={secondStep.challenge}
                onSignedIn={handleSecondStepSignedIn}
                onRestart={restartSignIn}
                onBusyChange={setStepBusy}
              />
            ) : secondStep?.kind === 'enroll' ? (
              <MfaEnrollmentStep
                key={secondStep.enrollment.enrollmentToken}
                enrollment={secondStep.enrollment}
                onSignedIn={handleEnrolled}
                onRestart={restartSignIn}
                onCodesShownChange={setLeaveBlocked}
                onBusyChange={setStepBusy}
              />
            ) : (
              <>
                <ThemedText type="title" style={styles.text1}>
                  {t('auth.signIn')}
                </ThemedText>
                <React.Fragment key={autofillKey}>
                  <FormField
                    title={t('auth.email')}
                    value={form.email}
                    placeholder={t('auth.emailPlaceholder')}
                    handleChangeText={handleLoginEmailChange}
                    otherStyles={styles.margintop}
                    keyboardType="email-address"
                    textContentType="username"
                    hasError={emptyFields.email}
                    autoCapitalize="none"
                    autoComplete="username"
                    autoCorrect={false}
                    testID="input-sign-in-email"
                  />
                  <FormField
                    title={t('auth.password')}
                    value={form.password}
                    placeholder={t('auth.passwordPlaceholder')}
                    handleChangeText={(e) => setForm((prev) => ({ ...prev, password: e }))}
                    otherStyles={styles.margintop}
                    textContentType="password"
                    autoComplete="current-password"
                    hasError={emptyFields.password}
                    isPassword={true}
                    maxLength={128}
                    testID="input-sign-in-password"
                  />
                </React.Fragment>
                <CustomButton
                  title={
                    cooldownRemaining > 0
                      ? t('auth.tryAgainIn', { seconds: cooldownRemaining })
                      : t('auth.signInButton')
                  }
                  handlePress={submit}
                  containerStyles={
                    canSubmit && cooldownRemaining === 0
                      ? styles.margintop
                      : { backgroundColor: 'rgba(128, 128, 128, 0.4)', marginTop: 24 }
                  }
                  isLoading={!canSubmit || isSubmitting || passkeyBusy || cooldownRemaining > 0}
                  testID="btn-sign-in-submit"
                />

                {passkeySignInEnabled ? (
                  <PasskeySignInButton
                    onSignedIn={completeSignIn}
                    disabled={isSubmitting}
                    onBusyChange={setPasskeyBusy}
                  />
                ) : null}

                {failedAttempts >= NUDGE_AFTER_FAILURES && (
                  <TouchableOpacity
                    style={[
                      styles.nudgeBanner,
                      {
                        backgroundColor: themeColors.highlightBackground,
                        borderColor: themeColors.highlightBorder,
                      },
                    ]}
                    onPress={() => handleOpenModal('forgot')}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('auth.troubleSigningInTitle')} ${t('auth.resetPassword')}`}
                    accessibilityHint={t('a11y.hints.resetPassword')}
                    testID="nudge-reset-password"
                  >
                    <ThemedView
                      style={[
                        styles.nudgeIconWrap,
                        { backgroundColor: themeColors.highlightIconBackground },
                      ]}
                    >
                      <IconSymbol
                        name="questionmark.circle"
                        size={IconSizes.md}
                        color={themeColors.tint}
                      />
                    </ThemedView>
                    <ThemedView style={styles.nudgeTextWrap}>
                      <ThemedText style={styles.nudgeTitle}>
                        {t('auth.troubleSigningInTitle')}
                      </ThemedText>
                      <ThemedText style={[styles.nudgeBody, { color: themeColors.secondaryText }]}>
                        {t('auth.troubleSigningInBody')}
                      </ThemedText>
                    </ThemedView>
                    <IconSymbol
                      name="chevron.right"
                      size={IconSizes.sm}
                      color={themeColors.chevron}
                    />
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.forgetPasswordButton}
                  onPress={() => handleOpenModal('forgot')}
                >
                  <ThemedText style={[styles.forgotPasswordText, { color: themeColors.tint }]}>
                    {t('auth.forgotPassword')}
                  </ThemedText>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.firstTimeButton}
                  onPress={() => handleOpenModal('firstTime')}
                >
                  <ThemedText style={[styles.firstTimeText, { color: themeColors.tint }]}>
                    {t('auth.firstTimeLogin')}
                  </ThemedText>
                </TouchableOpacity>

                <ThemedView style={styles.container2}>
                  <ThemedText style={styles.text2}>{t('auth.noAccount')}</ThemedText>
                  <ExternalLink
                    href={onboardingFormUrl}
                    style={[styles.link, { color: themeColors.tint }]}
                  >
                    {t('auth.requestAccess')}
                  </ExternalLink>
                </ThemedView>
              </>
            )}
          </ThemedView>
        </KeyboardAwareScrollView>

        <Modal
          visible={modalVisible}
          transparent={true}
          animationType="fade"
          onRequestClose={handleCloseModal}
        >
          <KeyboardAvoidingView behavior="padding" style={styles.flex1}>
            <TouchableOpacity
              accessible={false}
              accessibilityRole="none"
              style={styles.modalContainer}
              activeOpacity={1}
              onPress={handleCloseModal}
            >
              <TouchableOpacity
                accessible={false}
                accessibilityRole="none"
                activeOpacity={1}
                onPress={(e) => e.stopPropagation()}
                style={styles.modalTouchableWrapper}
              >
                <ThemedView style={styles.modalContent}>
                  {resetPasswordStatus === 'idle' ? (
                    <>
                      <ThemedView style={styles.modalTextContainer}>
                        <ThemedText type="subtitleBold" style={styles.modalTitle}>
                          {modalMode === 'firstTime'
                            ? t('auth.firstTimeTitle')
                            : t('auth.resetPasswordTitle')}
                        </ThemedText>
                        <ThemedText style={styles.stepsIntro}>
                          {modalMode === 'firstTime'
                            ? t('auth.firstTimeHowItWorks')
                            : t('auth.resetPasswordHowItWorks')}
                        </ThemedText>
                        <ThemedView style={styles.stepsList}>
                          <ThemedText style={styles.stepText}>
                            {modalMode === 'firstTime'
                              ? t('auth.firstTimeStep1')
                              : t('auth.resetPasswordStep1')}
                          </ThemedText>
                          <ThemedText style={styles.stepText}>
                            {modalMode === 'firstTime'
                              ? t('auth.firstTimeStep2')
                              : t('auth.resetPasswordStep2')}
                          </ThemedText>
                          <ThemedText style={styles.stepText}>
                            {modalMode === 'firstTime'
                              ? t('auth.firstTimeStep3')
                              : t('auth.resetPasswordStep3')}
                          </ThemedText>
                          <ThemedText style={styles.stepText}>
                            {modalMode === 'firstTime'
                              ? t('auth.firstTimeStep4')
                              : t('auth.resetPasswordStep4')}
                          </ThemedText>
                        </ThemedView>
                        <TextInput
                          ref={emailInputRef}
                          style={[
                            styles.textInput,
                            colorScheme === 'dark' ? styles.textInputDark : styles.textInputLight,
                            isFocused && styles.textInputFocused,
                            resetEmailError && styles.textInputError,
                          ]}
                          placeholder={t('auth.resetPasswordPlaceholder')}
                          placeholderTextColor={
                            colorScheme === 'dark'
                              ? Colors.semantic.placeholderDark
                              : Colors.semantic.placeholderLight
                          }
                          value={emailResetPassword}
                          onChangeText={handleResetEmailChange}
                          autoCapitalize="none"
                          keyboardType="email-address"
                          textContentType="emailAddress"
                          autoComplete="email"
                          autoCorrect={false}
                          onFocus={() => setIsFocused(true)}
                          onBlur={() => setIsFocused(false)}
                          returnKeyType="send"
                          onSubmitEditing={() => {
                            if (canResetPassword && !isSubmittingReset) {
                              void handleResetPassword();
                            }
                          }}
                          accessibilityLabel="Email address for password reset"
                          accessibilityHint="Enter your email to receive password reset instructions"
                        />
                        {resetEmailError ? (
                          <ThemedText style={styles.errorText}>{resetEmailError}</ThemedText>
                        ) : null}
                      </ThemedView>
                      <ThemedView style={styles.modalButtons}>
                        <TouchableOpacity
                          accessibilityRole="button"
                          style={[
                            styles.modalButtonCancelContainer,
                            { borderTopColor: themeColors.border },
                          ]}
                          onPress={handleCloseModal}
                          activeOpacity={0.7}
                        >
                          <ThemedText
                            style={[styles.modalButtonCancel, { color: themeColors.tint }]}
                          >
                            {t('common.cancel')}
                          </ThemedText>
                        </TouchableOpacity>

                        <ThemedView style={styles.modalButtonSendWrapper}>
                          <CustomButton
                            title={
                              resetCooldownRemaining > 0
                                ? t('auth.tryAgainIn', { seconds: resetCooldownRemaining })
                                : isSubmittingReset
                                  ? t('auth.resetPasswordSending')
                                  : t('auth.resetPasswordSend')
                            }
                            handlePress={handleResetPassword}
                            containerStyles={styles.modalButtonSendContainer}
                            textStyles={styles.modalButtonSendText}
                            isLoading={
                              !canResetPassword || isSubmittingReset || resetCooldownRemaining > 0
                            }
                          />
                        </ThemedView>
                      </ThemedView>
                    </>
                  ) : resetPasswordStatus === 'success' ? (
                    <ThemedView style={styles.statusContainer}>
                      <ThemedText type="subtitleBold" style={styles.statusTitle}>
                        {t('auth.resetPasswordCheckEmail')}
                      </ThemedText>
                      <ThemedText style={styles.statusMessage}>
                        {modalMode === 'firstTime'
                          ? t('auth.firstTimeSentTo')
                          : t('auth.resetPasswordSentTo')}
                      </ThemedText>
                      <ThemedText style={styles.emailDisplay}>{emailResetPassword}</ThemedText>
                      <ThemedText style={styles.statusMessage}>
                        {modalMode === 'firstTime'
                          ? t('auth.firstTimeNextSteps')
                          : t('auth.resetPasswordNextSteps')}
                      </ThemedText>
                      <ThemedText style={[styles.spamHint, { color: themeColors.subtleText }]}>
                        {t('auth.resetPasswordCheckSpam')}
                      </ThemedText>
                      <CustomButton
                        title={t('auth.resetPasswordGotIt')}
                        handlePress={handleCloseModal}
                        containerStyles={styles.gotItButton}
                        isLoading={false}
                      />
                    </ThemedView>
                  ) : (
                    <ThemedView style={styles.statusContainer}>
                      <ThemedText type="subtitleBold" style={styles.statusTitleError}>
                        {t('common.error')}
                      </ThemedText>
                      <ThemedText style={styles.statusMessage}>{resetPasswordMessage}</ThemedText>
                      <CustomButton
                        title={t('common.tryAgain')}
                        handlePress={() => {
                          setResetPasswordStatus('idle');
                          setResetPasswordMessage('');
                        }}
                        containerStyles={styles.tryAgainButton}
                        isLoading={false}
                      />
                    </ThemedView>
                  )}
                </ThemedView>
              </TouchableOpacity>
            </TouchableOpacity>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  flex1: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  container: {
    width: '100%',
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  iconContainer: {
    position: 'absolute',
    left: 10,
    resizeMode: 'contain',
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: {
    width: 80,
    height: 80,
    resizeMode: 'contain',
  },
  text1: {
    marginTop: Spacing.sm,
  },
  margintop: {
    marginTop: Spacing.lg,
  },
  container2: {
    flex: 1,
    justifyContent: 'center',
    paddingTop: Spacing['2xl'],
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    gap: 8,
  },
  text2: {
    fontSize: Typography.sizes.base,
    fontFamily: Typography.families.regular,
  },
  nudgeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginTop: Spacing.lg,
  },
  nudgeIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nudgeTextWrap: {
    flex: 1,
    gap: 2,
    backgroundColor: 'transparent',
  },
  nudgeTitle: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.sm,
  },
  nudgeBody: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.xs,
    lineHeight: 16,
  },
  forgetPasswordButton: {
    alignContent: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    marginTop: 20,
  },
  forgotPasswordText: {
    fontSize: Typography.sizes.base,
    fontFamily: Typography.families.semiBold,
    textDecorationLine: 'underline',
  },
  firstTimeButton: {
    alignContent: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    marginTop: Spacing.lg,
  },
  firstTimeText: {
    fontSize: Typography.sizes.base,
    fontFamily: Typography.families.semiBold,
    textDecorationLine: 'underline',
  },
  link: {
    fontSize: Typography.sizes.base,
    fontFamily: Typography.families.semiBold,
  },
  splashContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalTouchableWrapper: {
    width: '85%',
  },
  modalContent: {
    borderRadius: 16,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    overflow: 'hidden',
  },
  modalTextContainer: {
    padding: 24,
  },
  modalTitle: {
    textAlign: 'center',
    marginBottom: 12,
  },
  stepsIntro: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.semiBold,
    textAlign: 'left',
    marginBottom: 8,
  },
  stepsList: {
    paddingLeft: 4,
    marginBottom: 20,
    gap: 4,
  },
  stepText: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.regular,
    lineHeight: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    height: 56,
    gap: 1,
  },
  modalButtonCancelContainer: {
    flex: 0.4,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopWidth: 1,
  },
  modalButtonCancel: {
    textAlign: 'center',
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.base,
  },
  modalButtonSendWrapper: {
    flex: 0.6,
  },
  modalButtonSendContainer: {
    height: '100%',
    borderRadius: 0,
    minHeight: 56,
  },
  modalButtonSendText: {
    fontSize: Typography.sizes.base,
  },
  textInput: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.sm,
    borderWidth: 1,
    padding: 12,
    borderRadius: 8,
    minHeight: 48,
  },
  textInputLight: {
    color: Colors.light.text,
    backgroundColor: Colors.light.background,
    borderColor: Colors.light.icon,
  },
  textInputDark: {
    color: Colors.dark.text,
    backgroundColor: Colors.dark.background,
    borderColor: Colors.dark.icon,
  },
  textInputFocused: {
    borderColor: Colors.light.tint,
    borderWidth: 2,
  },
  textInputError: {
    borderColor: Colors.semantic.error,
    borderWidth: 2,
  },
  errorText: {
    fontSize: Typography.sizes.xs,
    fontFamily: Typography.families.regular,
    color: Colors.semantic.error,
    marginTop: 4,
  },
  statusContainer: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 220,
  },
  statusTitle: {
    textAlign: 'center',
    marginBottom: 12,
    color: Colors.semantic.success,
  },
  statusTitleError: {
    textAlign: 'center',
    marginBottom: 12,
    color: Colors.semantic.error,
  },
  statusMessage: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.regular,
    textAlign: 'center',
    lineHeight: 20,
  },
  tryAgainButton: {
    marginTop: 20,
    minHeight: 48,
    width: '100%',
  },
  emailDisplay: {
    fontSize: Typography.sizes.base,
    fontFamily: Typography.families.bold,
    textAlign: 'center',
    marginBottom: 16,
  },
  spamHint: {
    fontSize: Typography.sizes.xs,
    fontFamily: Typography.families.regular,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 16,
  },
  gotItButton: {
    marginTop: 20,
    minHeight: 48,
    width: '100%',
  },
});
