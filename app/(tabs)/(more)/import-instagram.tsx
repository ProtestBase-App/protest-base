import React, { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, StyleSheet } from 'react-native';
import { Redirect, router, useIsFocused } from 'expo-router';

import CustomButton from '@/components/CustomButton';
import { FormScreenScaffold } from '@/components/FormScreenScaffold';
import { ImportDateStep } from '@/components/instagram-import/ImportDateStep';
import { ImportLinkStep } from '@/components/instagram-import/ImportLinkStep';
import { ImportMessageStep } from '@/components/instagram-import/ImportMessageStep';
import { ImportProgressStep } from '@/components/instagram-import/ImportProgressStep';
import { ThemedView } from '@/components/ThemedView';
import { Spacing } from '@/constants/DesignTokens';
import { Routes } from '@/constants/Routes';
import { useConnectivity } from '@/context/ConnectivityProvider';
import { useGlobalContext } from '@/context/GlobalProvider';
import { useUserFeatures } from '@/context/UserFeaturesProvider';
import { useUserOrganizations } from '@/context/UserOrganizationsProvider';
import { useColorScheme } from '@/hooks/useColorScheme';
import {
  useInstagramImport,
  type InstagramImportLinkError,
  type InstagramImportStep,
  type InstagramImportTrouble,
} from '@/hooks/useInstagramImport';
import { t } from '@/utils/i18n';
import { existingEventHref, extractPostLink, formatRetryTime } from '@/utils/instagramImport';
import { assertOnlineOrAlert } from '@/utils/offlineGuard';
import { getThemeColors } from '@/utils/themeColors';

const LINK_ERROR_KEYS: Record<InstagramImportLinkError, string> = {
  invalid_link: 'instagramImport.errorInvalidLink',
  only_posts: 'instagramImport.errorOnlyPosts',
  link_refused: 'instagramImport.errorLinkRefused',
  expired: 'instagramImport.expired',
};

const TROUBLE_KEYS: Record<InstagramImportTrouble, string> = {
  network: 'errors.network',
  timeout: 'errors.timeout',
  unknown: 'errors.generic',
};

function useHasPassed(time: number | null): boolean {
  const [passed, setPassed] = useState<number | null>(null);

  useEffect(() => {
    if (time === null) return;
    const timer = setTimeout(() => setPassed(time), Math.max(0, time - Date.now()));
    return () => clearTimeout(timer);
  }, [time]);

  return time !== null && passed === time;
}

export default function ImportInstagramScreen() {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const { loading, isLogged, userLanguage, eventsCache } = useGlobalContext();
  const { hasOrganizations, loading: userOrgsLoading } = useUserOrganizations();
  const { instagramImport } = useUserFeatures();
  const { isOffline } = useConnectivity();
  const focused = useIsFocused();
  const flow = useInstagramImport({ focused });

  const [link, setLink] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [deniedAtEntry] = useState(instagramImport === null);
  const [leftLinkStep, setLeftLinkStep] = useState(false);
  const handledRef = useRef<InstagramImportStep | null>(null);

  const step: InstagramImportStep =
    flow.step.name === 'link' && instagramImport === 'temporarily_unavailable'
      ? { name: 'unavailable' }
      : flow.step;
  const retryAt = step.name === 'rateLimited' ? step.retryAt : null;
  const canRetry = useHasPassed(retryAt);

  useEffect(() => {
    const current = flow.step;
    if (handledRef.current === current) return;
    if (current.name === 'ready') {
      handledRef.current = current;
      router.replace({
        pathname: Routes.CREATE_EVENT,
        params: {
          importId: current.importId,
          source: 'instagram',
          ...(current.occurrence === null ? {} : { occurrence: String(current.occurrence) }),
        },
      });
    } else if (current.name === 'revoked') {
      handledRef.current = current;
      Alert.alert(t('instagramImport.title'), t('instagramImport.revoked'));
      router.back();
    }
  }, [flow.step]);

  if (!loading && !isLogged) {
    return <Redirect href="/(tabs)/(more)/more" />;
  }

  if (!loading && !userOrgsLoading && isLogged && !hasOrganizations) {
    return <Redirect href="/(tabs)/(more)/become-organizer?from=create-event" />;
  }

  if (deniedAtEntry) {
    return <Redirect href="/(tabs)/(more)/create-event-options" />;
  }

  const report = (trouble: InstagramImportTrouble | null) => {
    if (trouble) Alert.alert(t('common.error'), t(TROUBLE_KEYS[trouble]));
  };

  const submit = async () => {
    if (!link.trim()) return;
    const cleaned = extractPostLink(link);
    if (!cleaned) {
      flow.refuseLink();
      return;
    }
    if (!assertOnlineOrAlert(isOffline)) return;
    Keyboard.dismiss();
    setLink(cleaned);
    setPicked(null);
    setLeftLinkStep(true);
    report(await flow.start(cleaned));
  };

  const retry = async () => {
    if (!assertOnlineOrAlert(isOffline)) return;
    setPicked(null);
    report(await flow.retry());
  };

  const checkAgain = async () => {
    if (!assertOnlineOrAlert(isOffline)) return;
    report(await flow.checkAgain());
  };

  const tryAnotherLink = () => {
    setLink('');
    flow.reset();
  };

  const changeLink = (next: string) => {
    setLink(next);
    if (flow.linkError) flow.clearLinkError();
  };

  const secondary = {
    containerStyles: [
      styles.secondary,
      {
        backgroundColor: themeColors.buttonSecondaryBackground,
        borderColor: themeColors.buttonSecondaryBorder,
      },
    ],
    textStyles: { color: themeColors.text },
  };

  const cancelButton = (
    <CustomButton
      testID="btn-import-cancel"
      title={t('common.cancel')}
      handlePress={flow.cancel}
      pill
      isLoading={false}
      accessibilityHint={t('a11y.hints.cancelImport')}
      {...secondary}
    />
  );

  const anotherLinkButton = (primary: boolean) => (
    <CustomButton
      testID="btn-import-another-link"
      title={t('instagramImport.tryAnotherLink')}
      handlePress={tryAnotherLink}
      pill
      isLoading={false}
      accessibilityHint={t('a11y.hints.tryAnotherImportLink')}
      {...(primary ? {} : secondary)}
    />
  );

  let content: React.ReactNode;
  let actions: React.ReactNode;

  switch (step.name) {
    case 'link':
      content = (
        <ImportLinkStep
          link={link}
          onChangeLink={changeLink}
          onPasteRefused={flow.refuseLink}
          onSubmit={submit}
          errorText={flow.linkError ? t(LINK_ERROR_KEYS[flow.linkError]) : undefined}
          focusOnShow={leftLinkStep}
        />
      );
      actions = (
        <CustomButton
          testID="btn-import-start"
          title={t('instagramImport.start')}
          handlePress={submit}
          pill
          isLoading={false}
          disabled={!link.trim()}
          accessibilityHint={t('a11y.hints.startImport')}
        />
      );
      break;

    case 'progress':
      content = <ImportProgressStep stage={step.stage} offline={isOffline} />;
      actions = cancelButton;
      break;

    case 'slow':
      content = (
        <ImportMessageStep
          key="import-step-slow"
          testID="import-step-slow"
          icon="clock"
          title={t('instagramImport.slowTitle')}
          body={t('instagramImport.slowBody')}
        />
      );
      actions = (
        <>
          <CustomButton
            testID="btn-import-check-again"
            title={t('instagramImport.checkAgain')}
            handlePress={checkAgain}
            pill
            isLoading={flow.checking}
            accessibilityHint={t('a11y.hints.checkImportAgain')}
          />
          {cancelButton}
        </>
      );
      break;

    case 'rateLimited': {
      const time = formatRetryTime(step.retryAt);
      const duringStart = step.during === 'start';
      content = (
        <ImportMessageStep
          key="import-step-rate-limited"
          testID="import-step-rate-limited"
          icon="clock"
          tone="warning"
          title={t('instagramImport.rateLimitedTitle')}
          body={t(
            duringStart
              ? 'instagramImport.rateLimitedStartBody'
              : 'instagramImport.rateLimitedBody',
            { time }
          )}
        />
      );
      actions = (
        <>
          <CustomButton
            testID={duringStart ? 'btn-import-retry' : 'btn-import-check-again'}
            title={duringStart ? t('common.tryAgain') : t('instagramImport.checkAgain')}
            handlePress={duringStart ? retry : checkAgain}
            pill
            isLoading={flow.checking}
            disabled={!canRetry}
            accessibilityHint={t(
              duringStart ? 'a11y.hints.startImport' : 'a11y.hints.checkImportAgain'
            )}
          />
          {cancelButton}
        </>
      );
      break;
    }

    case 'failed':
      if (step.reason === 'post_unavailable') {
        content = (
          <ImportMessageStep
            key="import-step-failed"
            testID="import-step-failed"
            icon="exclamationmark.circle"
            title={t('instagramImport.failedPostTitle')}
            body={t('instagramImport.failedPostBody')}
          />
        );
        actions = anotherLinkButton(true);
      } else {
        const tookTooLong = step.reason === 'timeout';
        content = (
          <ImportMessageStep
            key="import-step-failed-2"
            testID="import-step-failed"
            icon="exclamationmark.triangle"
            tone="warning"
            title={tookTooLong ? t('instagramImport.failedTimeoutTitle') : t('common.error')}
            body={tookTooLong ? t('instagramImport.failedTimeoutBody') : t('errors.generic')}
          />
        );
        actions = (
          <>
            <CustomButton
              testID="btn-import-retry"
              title={t('common.tryAgain')}
              handlePress={retry}
              pill
              isLoading={false}
              accessibilityHint={t('a11y.hints.startImport')}
            />
            {anotherLinkButton(false)}
          </>
        );
      }
      break;

    case 'unavailable':
      content = (
        <ImportMessageStep
          key="import-step-unavailable"
          testID="import-step-unavailable"
          icon="exclamationmark.triangle"
          tone="warning"
          title={t('instagramImport.unavailableTitle')}
          body={t('instagramImport.unavailableBody')}
        />
      );
      actions = (
        <CustomButton
          testID="btn-import-back"
          title={t('common.back')}
          handlePress={() => router.back()}
          pill
          isLoading={false}
          accessibilityHint={t('a11y.hints.goBack')}
        />
      );
      break;

    case 'existing': {
      const { hints } = step.result;
      const href = existingEventHref(hints, !!eventsCache[hints.existingEventId ?? '']);
      content = (
        <ImportMessageStep
          key="import-step-existing"
          testID="import-step-existing"
          icon="calendar.badge.checkmark"
          title={t('instagramImport.existingTitle')}
          body={t('instagramImport.existingBody')}
        />
      );
      actions = (
        <>
          <CustomButton
            testID="btn-import-view-existing"
            title={t('instagramImport.existingView')}
            handlePress={() => {
              if (href) router.push(href);
            }}
            pill
            isLoading={false}
            accessibilityHint={t('a11y.hints.viewExistingEvent')}
          />
          <CustomButton
            testID="btn-import-continue"
            title={t('instagramImport.existingContinue')}
            handlePress={flow.continueAnyway}
            pill
            isLoading={false}
            accessibilityHint={t('a11y.hints.continueImport')}
            {...secondary}
          />
        </>
      );
      break;
    }

    case 'pick':
      content = (
        <ImportDateStep
          occurrences={step.result.occurrences}
          selected={picked}
          onSelect={setPicked}
          userLanguage={userLanguage}
        />
      );
      actions = (
        <CustomButton
          testID="btn-import-continue"
          title={t('common.continue')}
          handlePress={() => {
            if (picked !== null) flow.pickOccurrence(picked);
          }}
          pill
          isLoading={false}
          disabled={picked === null}
          accessibilityHint={t('a11y.hints.continueImport')}
        />
      );
      break;

    default:
      content = <ImportProgressStep stage="reading" />;
      actions = null;
  }

  return (
    <FormScreenScaffold
      edges={['left', 'right']}
      footer={
        actions ? (
          <ThemedView style={[styles.footer, { borderTopColor: themeColors.border }]}>
            {actions}
          </ThemedView>
        ) : undefined
      }
    >
      {content}
    </FormScreenScaffold>
  );
}

const styles = StyleSheet.create({
  footer: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
  },
  secondary: {
    borderWidth: 1,
  },
});
