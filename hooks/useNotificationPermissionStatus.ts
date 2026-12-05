import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { logger } from '@/utils/logger';

interface NotificationPermissionState {
  permissionStatus: Notifications.NotificationPermissionsStatus | null;
  isDenied: boolean;
}

export function useNotificationPermissionStatus(): NotificationPermissionState {
  const [permissionStatus, setPermissionStatus] =
    useState<Notifications.NotificationPermissionsStatus | null>(null);

  useEffect(() => {
    let isMounted = true;

    const check = async () => {
      try {
        const status = await Notifications.getPermissionsAsync();
        if (isMounted) {
          setPermissionStatus((prev) =>
            prev &&
            prev.granted === status.granted &&
            prev.status === status.status &&
            prev.ios?.status === status.ios?.status
              ? prev
              : status
          );
        }
      } catch (error) {
        logger.warn('[useNotificationPermissionStatus] Permission check failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    };

    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void check();
      }
    });
    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  const isDenied = permissionStatus
    ? !permissionStatus.granted &&
      permissionStatus.status !== Notifications.PermissionStatus.UNDETERMINED &&
      permissionStatus.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL
    : false;

  return { permissionStatus, isDenied };
}
