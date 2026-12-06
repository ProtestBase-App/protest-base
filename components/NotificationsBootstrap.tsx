import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';

import { useGlobalContext } from '@/context/GlobalProvider';
import {
  ensureAndroidNotificationChannel,
  handleNotificationResponse,
  registerNotificationCategories,
} from '@/services/notifications.service';
import { logger } from '@/utils/logger';

export function NotificationsBootstrap() {
  const { userLanguage } = useGlobalContext();

  useEffect(() => {
    async function setup() {
      try {
        await ensureAndroidNotificationChannel(userLanguage);
        await registerNotificationCategories(userLanguage);
        logger.debug('[NotificationsBootstrap] Channel and categories registered', {
          language: userLanguage,
        });
      } catch (error) {
        logger.warn('[NotificationsBootstrap] Notification setup failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    void setup();
  }, [userLanguage]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationResponse(response, 'push');
    });
    return () => subscription.remove();
  }, []);

  return null;
}
