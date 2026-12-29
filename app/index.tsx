import { useCallback, useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';

import { BrandLoader } from '@/components/ui/loaders/BrandLoader';
import { ThemedView } from '@/components/ThemedView';
import { useGlobalContext } from '@/context/GlobalProvider';
import { useSavedEvents } from '@/context/SavedEventsProvider';
import { usePostalCodes } from '@/context/PostalCodeProvider';
import { clearPendingEnrollment, loadPendingEnrollment } from '@/services/mfa.service';
import { handleNotificationResponse } from '@/services/notifications.service';
import { parseEventDeepLink } from '@/utils/deepLinkValidation';
import { Routes, DynamicRoutes } from '@/constants/Routes';
import { logger } from '@/utils/logger';

export default function Index() {
  const { loading, isLogged } = useGlobalContext();
  const { loading: savedEventsLoading } = useSavedEvents();
  const { loading: postalCodesLoading } = usePostalCodes();
  const notificationHandledRef = useRef(false);
  const isLoggedRef = useRef(isLogged);
  useEffect(() => {
    isLoggedRef.current = isLogged;
  });

  useFocusEffect(
    useCallback(() => {
      if (notificationHandledRef.current) {
        router.replace(Routes.EXPLORE);
      }
    }, [])
  );

  useEffect(() => {
    const redirect = async () => {
      const notificationResponse = Notifications.getLastNotificationResponse();
      if (notificationResponse && handleNotificationResponse(notificationResponse, 'replace')) {
        Notifications.clearLastNotificationResponse();
        notificationHandledRef.current = true;
        return;
      }

      const initialUrl = await Linking.getInitialURL();

      if (initialUrl) {
        const { isValid, eventId, error } = parseEventDeepLink(initialUrl);

        if (isValid && eventId) {
          router.replace(DynamicRoutes.event(eventId));
          return;
        }

        logger.warn('[Security] Invalid deep link attempt:', {
          url: initialUrl,
          error,
          timestamp: new Date().toISOString(),
        });
      }

      try {
        const pendingEnrollment = await loadPendingEnrollment();
        if (pendingEnrollment && !isLoggedRef.current) {
          router.replace(Routes.EXPLORE);
          router.push(Routes.SIGN_IN);
          return;
        }
        if (pendingEnrollment) void clearPendingEnrollment();
      } catch (error) {
        logger.warn('[Launch] Pending setup check failed', {
          error: error instanceof Error ? error.name : typeof error,
        });
      }

      router.replace(Routes.EXPLORE);
    };

    const allDataLoaded = !loading && !savedEventsLoading && !postalCodesLoading;
    if (allDataLoaded) {
      redirect().catch((error: unknown) => {
        logger.warn('[Launch] Redirect failed', {
          error: error instanceof Error ? error.message : String(error),
        });
        router.replace(Routes.EXPLORE);
      });
    }
  }, [loading, savedEventsLoading, postalCodesLoading]);

  return (
    <ThemedView style={styles.splashContainer}>
      <BrandLoader />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
